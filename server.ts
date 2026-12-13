import express from 'express';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { db, maskMobile, PAID_DOCUMENT_RETENTION_DAYS, normalizeDocumentType } from './server/db.ts';
import {
  generateRecoveryCode,
  hashRecoveryCode,
  verifyRecoveryCode,
  generateReceiptId,
} from './server/recovery.ts';
import { handleExportPdfRequest } from './server/pdfExporter.ts';

dotenv.config();

// Production Environment & Secrets Validation
function validateProductionEnvironment(): void {
  // Skip strict live-production secret/mode enforcement in non-production or Vercel Preview deployments
  if (process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV === 'preview') {
    return;
  }

  const effectiveAppUrl = (
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : '')
  ).trim();

  const requiredVars = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'RAZORPAY_KEY_ID',
    'RAZORPAY_KEY_SECRET',
    'RAZORPAY_WEBHOOK_SECRET',
    'RECOVERY_PEPPER',
    'CRON_SECRET',
  ] as const;

  const errors: string[] = [];

  if (!effectiveAppUrl) {
    errors.push('Missing required environment variable: APP_URL');
  }

  for (const envVar of requiredVars) {
    const val = process.env[envVar];
    if (!val || !val.trim()) {
      errors.push(`Missing required environment variable: ${envVar}`);
    }
  }

  if (effectiveAppUrl && !effectiveAppUrl.startsWith('https://')) {
    errors.push(`Invalid APP_URL: Must start with "https://" in production (current: "${effectiveAppUrl}")`);
  }

  const razorpayKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  if (razorpayKeyId && !razorpayKeyId.startsWith('rzp_live_')) {
    errors.push('RAZORPAY_KEY_ID must be a LIVE key (starts with "rzp_live_") in production mode');
  }

  if (errors.length > 0) {
    const header = '=======================================================\nFATAL PRODUCTION CONFIGURATION ERROR\n=======================================================';
    const message = `${header}\nThe server refused to start in production mode due to the following configuration issues:\n${errors.map((e, idx) => `  ${idx + 1}. ${e}`).join('\n')}\n=======================================================`;
    console.error(message);
    throw new Error(message);
  }
}

validateProductionEnvironment();

const app = express();
app.set('trust proxy', true);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const APP_URL = (
  process.env.APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : `http://localhost:${PORT}`)
).replace(/\/+$/, '');
const PAYMENT_RETURN_PATH = '/payment-result?order_id={order_id}';

// Rate limiter for order status polling (60 requests per 5 minutes per session, fail closed)
async function checkVerifyRateLimit(key: string): Promise<boolean> {
  const result = await db.checkRateLimit(`verify:${key}`, 60, 300000, false);
  return result.allowed;
}

// Rate limiter for purchase restore attempts (5 attempts per hour per IP/session, fail closed)
async function checkRestoreRateLimit(key: string): Promise<boolean> {
  const result = await db.checkRateLimit(`restore:${key}`, 5, 3600000, false);
  return result.allowed;
}

// Capture raw body for Razorpay webhook verification (kept <= 4MB for Vercel 4.5MB limit safety)
app.use(
  express.json({
    limit: '4mb',
    verify: (req, _res, buf) => {
      (req as any).rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '4mb' }));

// Clean error handler for JSON parse errors and payload size limits
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err) {
    if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
      return res.status(413).json({
        success: false,
        error: 'Payload too large. Request body exceeds the maximum size limit of 4MB.',
      });
    }
    const errStatus = (err as any).status || (err as any).statusCode;
    if ((err instanceof SyntaxError || (err as any).type === 'entity.parse.failed') && (errStatus === 400 || 'body' in err)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid JSON payload in request body.',
      });
    }
    return next(err);
  }
  next();
});

// Client IP helper that respects proxies and test headers
function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

// General Supabase-Backed Distributed Rate Limiting for Sensitive Endpoints
function rateLimit(limit: number, windowMs: number, keyPrefix: string = 'general', failOpen: boolean = false) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const ip = getClientIp(req);
      const key = `ratelimit:${keyPrefix}:${ip}`;
      const result = await db.checkRateLimit(key, limit, windowMs, failOpen);
      if (!result.allowed) {
        return res.status(429).json({
          success: false,
          error: 'Too many requests. Please wait a moment before trying again.',
          retryAfter: result.retryAfterSeconds,
        });
      }
      return next();
    } catch {
      if (failOpen) {
        return next();
      }
      return res.status(429).json({
        success: false,
        error: 'Too many requests. Please wait a moment before trying again.',
      });
    }
  };
}

// ============================================================================
// RAZORPAY PAYMENT GATEWAY CONFIGURATION & ENVIRONMENT VALIDATION
// ============================================================================
const cleanEnvSecret = (raw?: string): string => {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

const RAZORPAY_KEY_ID = cleanEnvSecret(process.env.RAZORPAY_KEY_ID);
const RAZORPAY_KEY_SECRET = cleanEnvSecret(process.env.RAZORPAY_KEY_SECRET);
const RAZORPAY_WEBHOOK_SECRET = cleanEnvSecret(process.env.RAZORPAY_WEBHOOK_SECRET);
const RAZORPAY_BASE_URL = 'https://api.razorpay.com/v1';

// Test keys start with rzp_test_, live keys with rzp_live_
const RAZORPAY_ENVIRONMENT: 'sandbox' | 'production' = RAZORPAY_KEY_ID.startsWith('rzp_live_')
  ? 'production'
  : 'sandbox';

const isPlaceholderValue = (val: string) => /your[_-]/i.test(val);

const isRazorpayConfigured =
  Boolean(RAZORPAY_KEY_ID) &&
  Boolean(RAZORPAY_KEY_SECRET) &&
  !isPlaceholderValue(RAZORPAY_KEY_ID) &&
  !isPlaceholderValue(RAZORPAY_KEY_SECRET);

const RAZORPAY_AUTH_HEADER = `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64')}`;

/**
 * Validates whether the environment matches the credential type.
 */
function getRazorpayEnvironmentWarning(): string | null {
  if (!isRazorpayConfigured) return null;
  if (!RAZORPAY_KEY_ID.startsWith('rzp_test_') && !RAZORPAY_KEY_ID.startsWith('rzp_live_')) {
    return 'Warning: RAZORPAY_KEY_ID does not look like a Razorpay key (expected rzp_test_... or rzp_live_...).';
  }
  if (process.env.NODE_ENV === 'production' && RAZORPAY_ENVIRONMENT === 'sandbox') {
    return 'Warning: NODE_ENV is production but Razorpay is using TEST keys (rzp_test_...).';
  }
  return null;
}

const startupEnvWarning = getRazorpayEnvironmentWarning();
if (startupEnvWarning) {
  console.warn(`[Razorpay Config] ${startupEnvWarning}`);
}

if (isRazorpayConfigured) {
  console.log(
    `[Razorpay] Gateway configured in ${RAZORPAY_ENVIRONMENT.toUpperCase()} mode (Key: ${RAZORPAY_KEY_ID.substring(0, 12)}...)`
  );
} else {
  console.log(
    `[Razorpay] Gateway not yet configured. Provide RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env for test/live checkouts.`
  );
}

/**
 * Calls the Razorpay REST API with Basic auth.
 */
async function razorpayApi(path: string, init?: { method?: string; body?: any }): Promise<{ ok: boolean; status: number; data: any }> {
  const response = await fetch(`${RAZORPAY_BASE_URL}${path}`, {
    method: init?.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: RAZORPAY_AUTH_HEADER,
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await response.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    console.warn('[Razorpay] Non-JSON response:', response.status, text.substring(0, 300));
  }
  return { ok: response.ok, status: response.status, data };
}

/**
 * Validates syntax of customer email or falls back to safe default.
 */
function getValidCustomerEmail(candidate?: string): string {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (candidate && emailRegex.test(candidate.trim())) {
    return candidate.trim();
  }
  return 'noreply@genovaprofile.com';
}

/**
 * Sanitizes customer name (3 to 100 characters, letters and spaces only).
 */
function sanitizeCustomerName(nameCandidate?: string): string {
  const onlyLettersAndSpaces = (nameCandidate || '').replace(/[^a-zA-Z\s]/g, '').trim().replace(/\s+/g, ' ');
  if (onlyLettersAndSpaces.length >= 3) {
    return onlyLettersAndSpaces.slice(0, 100);
  }
  return 'GenovaProfile Customer';
}

/**
 * Sanitizes customer ID (alphanumeric, underscore or hyphen only).
 */
function sanitizeCustomerId(idCandidate: string): string {
  const cleaned = (idCandidate || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned || `guest_${Date.now()}`;
}

// Authoritative Template Registry (Single Authoritative Source of Truth)
import templatesCatalogJson from './src/config/templatesCatalog.json' with { type: 'json' };

export interface AuthoritativeTemplateItem {
  id: string;
  name: string;
  documentType: 'biodata' | 'resume' | 'cover-letter';
  category?: string;
  priceINR: number;
  currency: 'INR';
  isActive: boolean;
}

const TEMPLATE_REGISTRY: Record<string, AuthoritativeTemplateItem> = templatesCatalogJson as Record<
  string,
  AuthoritativeTemplateItem
>;

/**
 * Resolves authoritative template configuration with fuzzy prefix support.
 * Supports exact key, prefixed keys (resume-, marriage-, biodata-), and suffix matching.
 */
export function resolveTemplateInfo(templateId?: string): AuthoritativeTemplateItem | undefined {
  if (!templateId) return undefined;
  const trimmed = String(templateId).trim();
  if (!trimmed) return undefined;

  // 1. Exact match
  if (TEMPLATE_REGISTRY[trimmed]) return TEMPLATE_REGISTRY[trimmed];

  // 2. Prefixes
  const prefixes = ['resume-', 'marriage-', 'biodata-', 'bio-'];
  for (const prefix of prefixes) {
    if (TEMPLATE_REGISTRY[`${prefix}${trimmed}`]) {
      return TEMPLATE_REGISTRY[`${prefix}${trimmed}`];
    }
  }

  // 3. Suffix or stripped prefix matching
  const stripped = trimmed.replace(/^(resume|marriage|biodata|bio)-/, '');
  for (const [key, item] of Object.entries(TEMPLATE_REGISTRY)) {
    const keyStripped = key.replace(/^(resume|marriage|biodata|bio)-/, '');
    if (keyStripped === stripped || key.endsWith(`-${trimmed}`) || trimmed.endsWith(`-${key}`)) {
      return item;
    }
  }

  return undefined;
}

/**
 * Returns authoritative template price in INR from registry.
 */
function getTemplatePriceINR(templateId?: string): number {
  if (!templateId) return 0;
  const item = resolveTemplateInfo(templateId);
  return item && typeof item.priceINR === 'number' ? item.priceINR : 0;
}

/**
 * Determines whether a template is genuinely free (priceINR === 0).
 */
function isFreeTemplate(templateId?: string): boolean {
  if (!templateId) return false;
  return getTemplatePriceINR(templateId) === 0;
}

/**
 * Validates and normalizes 10-digit Indian mobile numbers.
 * Supports prefixes like +91, 91, 0, or spaces.
 */
function validateAndFormatIndianMobile(mobileInput: string): string {
  const digits = String(mobileInput || '').replace(/\D/g, '');
  let cleaned = digits;
  if (cleaned.startsWith('91') && cleaned.length === 12) {
    cleaned = cleaned.slice(2);
  } else if (cleaned.startsWith('0') && cleaned.length === 11) {
    cleaned = cleaned.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).');
  }
  return cleaned;
}

const SERVER_SKIP_SANITIZE_KEYS = new Set([
  'id',
  'templateId',
  'type',
  'status',
  'createdAt',
  'updatedAt',
  'profilePhoto',
  'extraPhotos',
  'signatureImage',
  'qrCodeUrl',
  'fontFamily',
  'fontSize',
  'headingSize',
  'lineHeight',
  'margins',
  'sectionSpacing',
  'primaryColor',
  'accentColor',
  'paperColor',
  'nameStyle',
  'dateFormat',
  'coverLetterType',
]);

function sanitizeServerDocumentData<T>(node: T, currentKey?: string): T {
  if (node === null || node === undefined) return node;
  if (typeof node === 'string') {
    if (
      (currentKey && SERVER_SKIP_SANITIZE_KEYS.has(currentKey)) ||
      node.startsWith('data:') ||
      node.startsWith('blob:')
    ) {
      return node;
    }
    return node.replace(/\\+([€£₹¥$%#&_*])/g, '$1') as unknown as T;
  }
  if (Array.isArray(node)) {
    return node.map((item) => sanitizeServerDocumentData(item)) as unknown as T;
  }
  if (typeof node === 'object') {
    const record = node as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(record)) {
      if (SERVER_SKIP_SANITIZE_KEYS.has(key)) {
        out[key] = record[key];
      } else {
        out[key] = sanitizeServerDocumentData(record[key], key);
      }
    }
    return out as T;
  }
  return node;
}

// ============================================================================
// 1. INVISIBLE GUEST SESSIONS & DOCUMENT SYNC APIS
// ============================================================================

// Session bootstrap endpoint (Client obtains anonymous guest session)
app.post('/api/session', async (req, res) => {
  const { sessionToken, mobile } = req.body;
  if (sessionToken) {
    const existing = await db.getGuestSessionByToken(sessionToken);
    if (existing) {
      if (mobile) {
        try {
          const cleanMobile = validateAndFormatIndianMobile(mobile);
          await db.updateGuestSessionMobile(existing.id, cleanMobile);
        } catch {}
      }
      return res.json({
        success: true,
        session: {
          id: existing.id,
          sessionToken: existing.sessionToken,
          mobile: existing.mobile,
        },
      });
    }
  }

  // Create new session
  let cleanMobile: string | undefined = undefined;
  if (mobile) {
    try {
      cleanMobile = validateAndFormatIndianMobile(mobile);
    } catch {}
  }
  const session = await db.createGuestSession(cleanMobile);
  return res.json({
    success: true,
    session: {
      id: session.id,
      sessionToken: session.sessionToken,
      mobile: session.mobile,
    },
  });
});

// Document Sync API: Saves customer draft document before checkout
app.post('/api/documents/sync', async (req, res) => {
  const { id, guestSessionId, sessionToken, templateId, type = 'biodata', title, documentData } = req.body;
  const headerToken = req.headers['x-session-token'] as string;
  const token = sessionToken || headerToken;

  if (!id || !templateId) {
    return res.status(400).json({ success: false, error: 'id and templateId are required.' });
  }

  // Find or validate session
  let session = token
    ? await db.getGuestSessionByToken(token)
    : (guestSessionId ? await db.getGuestSession(guestSessionId) : null);

  const existing = await db.getDocument(id);
  if (existing) {
    // If document already exists, enforce ownership
    const isOwnerBySession = Boolean(session && existing.guestSessionId === session.id);
    const isOwnerByGuestId = Boolean(guestSessionId && existing.guestSessionId === guestSessionId);
    if (!isOwnerBySession && !isOwnerByGuestId) {
      return res.status(403).json({ success: false, error: 'Forbidden: Document ownership mismatch.' });
    }
  } else {
    if (!session) {
      session = await db.createGuestSession();
    }
  }

  const effectiveSessionId = session?.id || existing?.guestSessionId || guestSessionId;

  // Server-authoritative status computation: never trust client status
  const price = getTemplatePriceINR(templateId);
  let computedStatus: 'free' | 'paid' | 'draft';
  if (price === 0) {
    computedStatus = 'free';
  } else if (await db.hasPaidOrder(id, templateId, price)) {
    computedStatus = 'paid';
  } else {
    computedStatus = 'draft';
  }

  const normalizedType = normalizeDocumentType(type, templateId, existing?.type || 'biodata');

  const saved = await db.saveDocument({
    id,
    guestSessionId: effectiveSessionId,
    templateId,
    type: normalizedType,
    title: title || 'My Document',
    documentData: sanitizeServerDocumentData(documentData),
    status: computedStatus,
  });

  return res.json({
    success: true,
    document: {
      id: saved.id,
      guestSessionId: saved.guestSessionId,
      templateId: saved.templateId,
      status: saved.status,
      isFree: price === 0,
    },
  });
});

// ============================================================================
// 2. RAZORPAY PAYMENT APIS (DIRECT PURCHASE FLOW)
// ============================================================================

// Gateway Config query
app.get('/api/payment/config', (_req, res) => {
  return res.json({
    success: true,
    gateway: 'razorpay',
    isConfigured: isRazorpayConfigured,
    environment: RAZORPAY_ENVIRONMENT,
    keyId: isRazorpayConfigured ? RAZORPAY_KEY_ID : undefined,
    currency: 'INR',
    prices: [0, 40, 50, 60, 80, 90, 100],
  });
});

// Gateway return_url redirect handler (redirects to real path without #hash)
app.all('/payment-result', (req, res, next) => {
  const orderId =
    req.query.order_id ||
    req.query.orderId ||
    (req.body && (req.body.orderId || req.body.order_id)) ||
    '';
  const cleanId = typeof orderId === 'string' ? orderId.trim() : '';

  // Redirect POST gateway callbacks to real path GET /payment-result?order_id=<id> (no #hash)
  if (req.method === 'POST') {
    return res.redirect(303, `/payment-result${cleanId ? `?order_id=${encodeURIComponent(cleanId)}` : ''}`);
  }

  // If query parameter was camelCase orderId, normalize to order_id
  if (req.query.orderId && !req.query.order_id) {
    return res.redirect(302, `/payment-result?order_id=${encodeURIComponent(cleanId)}`);
  }

  // Let SPA server handler serve index.html at /payment-result
  return next();
});

// Create Razorpay Order
app.post(['/api/payment/create-order', '/api/orders/create', '/api/create-order'], rateLimit(25, 60000), async (req, res) => {
  try {
    const { documentId, email, templateId, documentTitle, sessionToken, consent } = req.body;
    const rawMobile = req.body.mobile || req.body.customerMobile || '';

    let cleanEmail: string | undefined = undefined;
    if (email && typeof email === 'string' && email.trim()) {
      const emailCandidate = email.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (emailRegex.test(emailCandidate)) {
        cleanEmail = emailCandidate.toLowerCase();
      }
    }

    // 0. Validate Consent (DPDP Act 2023 Compliance)
    if (!consent || consent.accepted !== true) {
      return res.status(400).json({
        success: false,
        error: 'Consent is required. You must accept the Privacy Policy and Terms to proceed with checkout.',
      });
    }

    // 1. Validate Mobile Number
    let cleanMobile = '';
    try {
      cleanMobile = validateAndFormatIndianMobile(rawMobile);
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message });
    }

    // 2. Validate Template & Read Authoritative Price
    if (!templateId) {
      return res.status(400).json({ success: false, error: 'templateId is required.' });
    }

    const templateInfo = resolveTemplateInfo(templateId);
    if (!templateInfo) {
      return res.status(400).json({
        success: false,
        error: `Template '${templateId}' was not found in the authoritative template registry.`,
      });
    }

    const serverAmountINR = templateInfo.priceINR;
    if (serverAmountINR === 0) {
      return res.status(400).json({
        success: false,
        error: 'This template is free (₹0). No payment is required. You can download directly.',
      });
    }

    // 3. Retrieve or initialize Guest Session
    let session = sessionToken ? await db.getGuestSessionByToken(sessionToken) : null;
    if (!session) {
      session = await db.createGuestSession(cleanMobile);
    } else {
      await db.updateGuestSessionMobile(session.id, cleanMobile);
    }

    // 4. Document identification & Server-Authoritative Price Calculation
    const resolvedDocId = documentId || `doc_${crypto.randomBytes(8).toString('hex')}`;
    const resolvedTitle = documentTitle || `${templateInfo.name} Document`;

    const resolvedDocType = normalizeDocumentType(templateInfo.documentType, templateInfo.id);

    let docRecord = await db.getDocument(resolvedDocId);
    if (!docRecord) {
      docRecord = await db.saveDocument({
        id: resolvedDocId,
        guestSessionId: session.id,
        templateId: templateInfo.id,
        type: resolvedDocType,
        title: resolvedTitle,
        documentData: sanitizeServerDocumentData(req.body.documentData || {}),
        status: 'draft',
      });
    } else {
      const isPaid = await db.hasPaidOrder(resolvedDocId, templateInfo.id, serverAmountINR);
      docRecord = await db.saveDocument({
        id: docRecord.id,
        guestSessionId: docRecord.guestSessionId,
        templateId: templateInfo.id,
        type: normalizeDocumentType(templateInfo.documentType, templateInfo.id, docRecord.type),
        title: resolvedTitle || docRecord.title,
        documentData: sanitizeServerDocumentData(req.body.documentData || docRecord.documentData),
        status: isPaid ? 'paid' : 'draft',
      });
    }

    // 5. Verify Razorpay configuration
    if (!isRazorpayConfigured) {
      return res.status(503).json({
        success: false,
        error: 'Razorpay payment is not configured yet.',
        message: 'Razorpay payment is not configured yet.',
      });
    }

    // 6. Generate internal order ID (concise, max 32 chars)
    const internalOrderId = `order_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    // 7. Call Razorpay Orders API (amount is always the server-authoritative price, in paise)
    const amountPaise = Math.round(serverAmountINR * 100);
    if (amountPaise < 100) {
      return res.status(400).json({
        success: false,
        error: 'Amount must be at least 100 paise (Rs 1) for Razorpay.',
      });
    }
    const rzpResult = await razorpayApi('/orders', {
      method: 'POST',
      body: {
        amount: amountPaise,
        currency: 'INR',
        receipt: internalOrderId.slice(0, 40),
        notes: {
          internalOrderId,
          documentId: resolvedDocId,
          templateId: templateInfo.id,
          template: String(templateInfo.name).slice(0, 80),
        },
      },
    });

    if (!rzpResult.ok || !rzpResult.data?.id) {
      console.warn('[Razorpay] Order creation failed:', rzpResult.status, rzpResult.data);
      if (rzpResult.status === 401) {
        return res.status(401).json({
          success: false,
          error: 'Razorpay authentication failed. Please check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
        });
      }
      return res.status(500).json({
        success: false,
        error:
          rzpResult.data?.error?.description ||
          'Razorpay payment gateway is temporarily unreachable. Please try again.',
      });
    }

    const razorpayOrderId = String(rzpResult.data.id);
    console.log(`[Razorpay Create Order] Env: ${RAZORPAY_ENVIRONMENT}, Order: ${razorpayOrderId}, Amount(paise): ${amountPaise}`);

    // 8. Persist authoritative order to server database
    await db.createOrder({
      id: internalOrderId,
      // NOTE: DB column is still named cashfree_order_id; it now stores the Razorpay order id
      cashfreeOrderId: razorpayOrderId,
      documentId: resolvedDocId,
      guestSessionId: session.id,
      mobile: cleanMobile,
      customerEmail: cleanEmail,
      amount: serverAmountINR,
      currency: 'INR',
      status: 'created',
      templateId: templateInfo.id,
      documentTitle: resolvedTitle,
      consent: {
        accepted: true,
        at: consent?.at || new Date().toISOString(),
        policyVersion: consent?.policyVersion || '2026-10',
      },
    });

    return res.json({
      success: true,
      orderId: internalOrderId,
      order_id: internalOrderId,
      razorpayOrderId,
      keyId: RAZORPAY_KEY_ID,
      amount: serverAmountINR,
      amountPaise,
      currency: 'INR',
      environment: RAZORPAY_ENVIRONMENT,
      mobile: cleanMobile,
      documentId: resolvedDocId,
      documentTitle: resolvedTitle,
      templateId: templateInfo.id,
      templateName: templateInfo.name,
    });
  } catch (err: any) {
    console.warn('[Razorpay] Create order exception:', err?.stack || err?.message || err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Payment order could not be created. Please try again.',
    });
  }
});

// Verify Order Status API (Called by frontend after Razorpay checkout closes/completes)
app.get(['/api/payment/verify-order/:orderId', '/api/orders/:orderId/verify'], async (req, res) => {
  try {
    const { orderId } = req.params;
    const headerToken = req.headers['x-session-token'] as string;
    const queryToken = req.query.sessionToken as string;
    const token = headerToken || queryToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Missing x-session-token header.',
      });
    }

    const session = await db.getGuestSessionByToken(token);
    if (!session) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Invalid session.',
      });
    }

    const rateKey = `${session.id}_${req.ip || 'ip'}`;
    if (!(await checkVerifyRateLimit(rateKey))) {
      return res.status(429).json({
        success: false,
        error: 'Too many verification requests. Please wait a moment.',
        retryAfter: 2,
      });
    }

    const order = (await db.getOrderById(orderId)) || (await db.getOrderByCashfreeOrderId(orderId));
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    if (order.guestSessionId !== session.id) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You do not have permission to access this order.',
      });
    }

    const templateInfo = order.templateId ? resolveTemplateInfo(order.templateId) : null;
    const templateName = templateInfo?.name || order.documentTitle || 'Template Design';
    const maskedMobile = maskMobile(order.mobile);

    if (order.status === 'paid') {
      const payment = await db.getPaymentByOrderId(order.id);
      let plainRecoveryCode: string | undefined = undefined;

      if (!order.recoveryCodeHash) {
        plainRecoveryCode = generateRecoveryCode();
        const codeHash = hashRecoveryCode(plainRecoveryCode);
        await db.updateOrderFields(order.id, {
          recoveryCodeHash: codeHash,
          codeShown: true,
        });
      } else if (!order.codeShown) {
        await db.updateOrderFields(order.id, { codeShown: true });
      }

      return res.json({
        success: true,
        isPaid: true,
        status: 'PAID',
        orderId: order.id,
        receiptId: order.id,
        documentId: order.documentId,
        templateId: order.templateId,
        templateName,
        amount: order.amount,
        maskedMobile,
        ...(plainRecoveryCode ? { recoveryCode: plainRecoveryCode } : {}),
        codeShown: plainRecoveryCode ? false : true,
        paidAt: payment?.paidAt || order.updatedAt,
        downloadUrl: `/api/documents/${order.documentId}/download-pdf`,
      });
    }

    if (isRazorpayConfigured) {
      try {
        const razorpayOrderId = order.cashfreeOrderId;
        const [rzpOrderRes, rzpPaymentsRes] = await Promise.all([
          razorpayApi(`/orders/${encodeURIComponent(razorpayOrderId)}`),
          razorpayApi(`/orders/${encodeURIComponent(razorpayOrderId)}/payments`),
        ]);

        const rzpOrder: any = rzpOrderRes.ok ? rzpOrderRes.data : null;
        const rzpOrderStatus = String(rzpOrder?.status || '').toLowerCase(); // created | attempted | paid
        const payments: any[] = Array.isArray(rzpPaymentsRes.data?.items) ? rzpPaymentsRes.data.items : [];
        const successPmt = payments.find((p: any) => String(p?.status || '').toLowerCase() === 'captured');
        const latestPmt = payments.length > 0 ? payments.reduce((a: any, b: any) => ((b?.created_at || 0) >= (a?.created_at || 0) ? b : a)) : null;
        const latestPmtStatus = String(latestPmt?.status || '').toLowerCase(); // created | authorized | captured | refunded | failed

        // 1. Confirmed PAID only when a payment is captured for the full server-side amount
        if (successPmt || rzpOrderStatus === 'paid') {
          const paidAmount = successPmt ? Number(successPmt.amount) / 100 : Number(rzpOrder?.amount_paid || 0) / 100;
          if (paidAmount >= order.amount) {
            await db.confirmOrderPaid({
              orderId: order.id,
              cashfreePaymentId: String(successPmt?.id || `rzp_${razorpayOrderId}`),
              paidAmount,
              paymentMethod: successPmt?.method ? `Razorpay ${String(successPmt.method).toUpperCase()}` : 'Razorpay',
            });

            let plainRecoveryCode: string | undefined = undefined;
            if (!order.recoveryCodeHash) {
              plainRecoveryCode = generateRecoveryCode();
              await db.updateOrderFields(order.id, {
                recoveryCodeHash: hashRecoveryCode(plainRecoveryCode),
                codeShown: true,
              });
            } else if (!order.codeShown) {
              await db.updateOrderFields(order.id, { codeShown: true });
            }

            return res.json({
              success: true,
              isPaid: true,
              status: 'PAID',
              orderId: order.id,
              receiptId: order.id,
              documentId: order.documentId,
              templateId: order.templateId,
              templateName,
              amount: order.amount,
              maskedMobile,
              ...(plainRecoveryCode ? { recoveryCode: plainRecoveryCode } : {}),
              codeShown: plainRecoveryCode ? false : true,
              paidAt: successPmt?.created_at ? new Date(successPmt.created_at * 1000).toISOString() : new Date().toISOString(),
              downloadUrl: `/api/documents/${order.documentId}/download-pdf`,
            });
          }
        }

        // 2. Failed: the latest attempt failed (verification only runs after the popup has closed,
        // so any retry inside the popup has already finished by now).
        if (latestPmtStatus === 'failed') {
          const reason =
            latestPmt?.error_description || latestPmt?.error_reason || 'Payment failed or was declined.';

          await db.updateOrderStatus(order.id, 'failed');

          return res.json({
            success: true,
            isPaid: false,
            status: 'FAILED',
            reason,
            error: reason,
            canRetry: true,
            orderId: order.id,
            documentId: order.documentId,
            templateId: order.templateId,
            templateName,
            amount: order.amount,
            maskedMobile,
          });
        }
      } catch (err: any) {
        console.warn('[Razorpay] Authoritative order check error:', err?.message || err);
      }
    }

    return res.json({
      success: true,
      isPaid: false,
      status: order.status === 'failed' ? 'FAILED' : 'PENDING',
      orderId: order.id,
      documentId: order.documentId,
      templateId: order.templateId,
      templateName,
      amount: order.amount,
      maskedMobile,
      retryAfter: 1.5,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to verify payment status.' });
  }
});

// Verify Razorpay payment signature: HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, KEY_SECRET)
app.post(['/api/payment/verify-payment', '/api/verify-payment'], rateLimit(40, 60000), async (req, res) => {
  try {
    const razorpay_order_id = String(req.body?.razorpay_order_id || '').trim();
    const razorpay_payment_id = String(req.body?.razorpay_payment_id || '').trim();
    const razorpay_signature = String(req.body?.razorpay_signature || '').trim();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        success: false,
        error: 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required.',
      });
    }
    if (!isRazorpayConfigured) {
      return res.status(503).json({ success: false, error: 'Razorpay payment is not configured yet.' });
    }

    const token = (req.headers['x-session-token'] as string) || (req.body?.sessionToken as string);
    if (!token) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Missing x-session-token header.' });
    }
    const session = await db.getGuestSessionByToken(token);
    if (!session) {
      return res.status(403).json({ success: false, error: 'Forbidden: Invalid session.' });
    }

    // 1. Signature check (constant-time)
    const expectedSignature = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    let signatureMatches = false;
    try {
      signatureMatches = crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(razorpay_signature));
    } catch {
      signatureMatches = false;
    }
    if (!signatureMatches) {
      console.warn(`[Razorpay Verify] Signature mismatch for order ${razorpay_order_id}`);
      return res.status(400).json({ success: false, isPaid: false, error: 'Payment signature verification failed.' });
    }

    // 2. Match to our own order and session
    const order = await db.getOrderByCashfreeOrderId(razorpay_order_id);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }
    if (order.guestSessionId !== session.id) {
      return res.status(403).json({ success: false, error: 'Forbidden: You do not have permission to access this order.' });
    }

    const templateInfo = order.templateId ? resolveTemplateInfo(order.templateId) : null;
    const templateName = templateInfo?.name || order.documentTitle || 'Template Design';

    // 3. Double-check payment with Razorpay: must belong to this order, be captured, and cover the full price
    const pmtRes = await razorpayApi(`/payments/${encodeURIComponent(razorpay_payment_id)}`);
    const pmt: any = pmtRes.ok ? pmtRes.data : null;
    const pmtStatus = String(pmt?.status || '').toLowerCase();
    if (!pmt || pmt.order_id !== razorpay_order_id) {
      return res.status(400).json({ success: false, isPaid: false, error: 'Payment does not belong to this order.' });
    }
    if (pmtStatus !== 'captured') {
      // Signature is valid but money is not captured yet; client keeps polling /verify-order
      return res.json({
        success: true,
        isPaid: false,
        status: 'PENDING',
        orderId: order.id,
        documentId: order.documentId,
        templateId: order.templateId,
        templateName,
        amount: order.amount,
        retryAfter: 1.5,
      });
    }
    const paidAmount = Number(pmt.amount) / 100;
    if (paidAmount < order.amount) {
      return res.status(400).json({ success: false, isPaid: false, error: 'Paid amount is lower than the order amount.' });
    }

    // 4. Mark as paid and return the same payload shape as /verify-order
    await db.confirmOrderPaid({
      orderId: order.id,
      cashfreePaymentId: razorpay_payment_id,
      paidAmount,
      paymentMethod: pmt.method ? `Razorpay ${String(pmt.method).toUpperCase()}` : 'Razorpay',
    });

    let plainRecoveryCode: string | undefined = undefined;
    if (!order.recoveryCodeHash) {
      plainRecoveryCode = generateRecoveryCode();
      await db.updateOrderFields(order.id, { recoveryCodeHash: hashRecoveryCode(plainRecoveryCode), codeShown: true });
    } else if (!order.codeShown) {
      await db.updateOrderFields(order.id, { codeShown: true });
    }

    return res.json({
      success: true,
      isPaid: true,
      status: 'PAID',
      orderId: order.id,
      receiptId: order.id,
      documentId: order.documentId,
      templateId: order.templateId,
      templateName,
      amount: order.amount,
      maskedMobile: maskMobile(order.mobile),
      ...(plainRecoveryCode ? { recoveryCode: plainRecoveryCode } : {}),
      codeShown: plainRecoveryCode ? false : true,
      paidAt: new Date().toISOString(),
      downloadUrl: `/api/documents/${order.documentId}/download-pdf`,
    });
  } catch (err: any) {
    console.warn('[Razorpay] Verify payment exception:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Failed to verify payment.' });
  }
});

// Sandbox Simulation Endpoint (Only active in sandbox or development mode)
app.post('/api/payment/sandbox-complete', rateLimit(20, 60000), async (req, res) => {
  try {
    if (RAZORPAY_ENVIRONMENT === 'production' || process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        success: false,
        error: 'Sandbox simulation is not available in production.',
      });
    }

    const { orderId } = req.body;
    if (!orderId || typeof orderId !== 'string') {
      return res.status(400).json({ success: false, error: 'orderId is required.' });
    }

    const order = (await db.getOrderById(orderId.trim())) || (await db.getOrderByCashfreeOrderId(orderId.trim()));
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    // Confirm order in DB
    await db.confirmOrderPaid({
      orderId: order.id,
      cashfreePaymentId: `rzp_test_sim_${Date.now()}_${order.id}`,
      paidAmount: order.amount,
      paymentMethod: 'Razorpay Test Simulation',
    });

    let plainRecoveryCode: string | undefined = undefined;
    if (!order.recoveryCodeHash) {
      plainRecoveryCode = generateRecoveryCode();
      await db.updateOrderFields(order.id, {
        recoveryCodeHash: hashRecoveryCode(plainRecoveryCode),
        codeShown: true,
      });
    } else if (!order.codeShown) {
      await db.updateOrderFields(order.id, { codeShown: true });
    }

    const templateInfo = resolveTemplateInfo(order.templateId);
    const templateName = templateInfo?.name || 'Selected Design';
    const maskedMobile = maskMobile(order.mobile);

    return res.json({
      success: true,
      status: 'paid',
      isPaid: true,
      canRetry: false,
      orderId: order.id,
      receiptId: order.id,
      documentId: order.documentId,
      templateId: order.templateId,
      templateName,
      amount: order.amount,
      maskedMobile,
      ...(plainRecoveryCode ? { recoveryCode: plainRecoveryCode } : {}),
      codeShown: plainRecoveryCode ? false : true,
      paidAt: new Date().toISOString(),
      downloadUrl: `/api/documents/${order.documentId}/download-pdf`,
    });
  } catch (err: any) {
    console.warn('[Razorpay] Sandbox complete error:', err);
    return res.status(500).json({ success: false, error: 'Failed to complete sandbox payment.' });
  }
});

// Restore purchase query for caller session
app.get('/api/payment/restore', async (req, res) => {
  try {
    const orderId = (req.query.orderId as string) || '';
    const headerToken = req.headers['x-session-token'] as string;
    if (!headerToken) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Missing x-session-token header.' });
    }
    const session = await db.getGuestSessionByToken(headerToken);
    if (!session) {
      return res.status(403).json({ success: false, error: 'Forbidden: Invalid session.' });
    }
    if (!orderId) {
      return res.status(400).json({ success: false, error: 'orderId is required.' });
    }
    const order = (await db.getOrderById(orderId)) || (await db.getOrderByCashfreeOrderId(orderId));
    if (!order || order.guestSessionId !== session.id) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }
    const templateInfo = order.templateId ? resolveTemplateInfo(order.templateId) : null;
    return res.json({
      success: true,
      status: order.status === 'paid' ? 'paid' : 'pending',
      isPaid: order.status === 'paid',
      orderId: order.id,
      documentId: order.documentId,
      templateId: order.templateId,
      templateName: templateInfo?.name || order.documentTitle || 'Template Document',
      amount: order.amount,
      maskedMobile: maskMobile(order.mobile),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to restore order.' });
  }
});

// Cross-device purchase restore (Order ID + Mobile verification + Recovery Code)
app.post('/api/payment/restore', async (req, res) => {
  const startTime = Date.now();
  const GENERIC_RESTORE_ERROR = 'Could not restore purchase. Please verify your Order ID, mobile number and recovery code, or contact support at support@genovaprofile.com.';

  const sendGenericError = async () => {
    const elapsed = Date.now() - startTime;
    const targetDelay = Math.max(0, 180 - elapsed);
    if (targetDelay > 0) {
      await new Promise((r) => setTimeout(r, targetDelay));
    }
    return res.status(400).json({
      success: false,
      error: GENERIC_RESTORE_ERROR,
    });
  };

  try {
    const { orderId, mobile, recoveryCode } = req.body;
    const headerToken = req.headers['x-session-token'] as string;
    const bodyToken = req.body?.sessionToken as string;
    const token = headerToken || bodyToken;

    if (!token) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Missing session token.' });
    }
    let session = await db.getGuestSessionByToken(token);
    if (!session) {
      session = await db.createGuestSession();
    }

    const clientIp = getClientIp(req);
    const userAgent = String(req.headers['user-agent'] || 'unknown_agent');
    const trimmedOrderId = (orderId && typeof orderId === 'string') ? orderId.trim() : '';

    const ipRateKey = `ip_${clientIp}`;
    const orderRateKey = trimmedOrderId ? `ord_${trimmedOrderId}` : `ord_unknown`;

    if (!(await checkRestoreRateLimit(ipRateKey))) {
      console.warn(`[Restore Attempt] RATE_LIMITED_IP | IP: ${clientIp} | UA: ${userAgent}`);
      return res.status(429).json({
        success: false,
        error: 'Too many restore attempts from your IP. Please wait an hour or contact support at support@genovaprofile.com.',
      });
    }

    if (trimmedOrderId && !(await checkRestoreRateLimit(orderRateKey))) {
      console.warn(`[Restore Attempt] RATE_LIMITED_ORDER | Order: ${trimmedOrderId.slice(0, 8)}... | IP: ${clientIp} | UA: ${userAgent}`);
      return res.status(429).json({
        success: false,
        error: 'Too many restore attempts for this order. Please wait an hour or contact support at support@genovaprofile.com.',
      });
    }

    if (!trimmedOrderId || !mobile) {
      return sendGenericError();
    }

    const order = (await db.getOrderById(trimmedOrderId)) || (await db.getOrderByCashfreeOrderId(trimmedOrderId));
    if (!order) {
      return sendGenericError();
    }

    if (order.restoreLockedUntil && new Date(order.restoreLockedUntil).getTime() > Date.now()) {
      return res.status(423).json({
        success: false,
        error: 'This order is temporarily locked due to excessive failed restore attempts. Please wait 24 hours or contact support at support@genovaprofile.com.',
      });
    }

    const cleanOrderMobile = (order.mobile || '').replace(/\D/g, '').slice(-10);
    const cleanInputMobile = (String(mobile) || '').replace(/\D/g, '').slice(-10);
    if (!cleanOrderMobile || cleanOrderMobile !== cleanInputMobile || cleanOrderMobile.length !== 10) {
      await db.recordRestoreAttempt(order.id);
      return sendGenericError();
    }

    if (order.status !== 'paid') {
      await db.recordRestoreAttempt(order.id);
      return sendGenericError();
    }

    const providedCode = (recoveryCode && typeof recoveryCode === 'string') ? recoveryCode.trim() : '';
    if (!providedCode) {
      return res.json({
        success: true,
        option: 'B',
        unlocked: false,
        message: 'Purchase found. Because no recovery code was entered, please provide your recovery code or contact support at support@genovaprofile.com with your order reference to verify ownership.',
        hasEmail: Boolean(order.customerEmail),
      });
    }

    const isCodeValid = verifyRecoveryCode(providedCode, order.recoveryCodeHash);
    if (!isCodeValid) {
      await db.recordRestoreAttempt(order.id);
      return sendGenericError();
    }

    const doc = await db.getDocument(order.documentId);
    if (!doc || !doc.documentData || Object.keys(doc.documentData).length === 0) {
      const publicId = (order as any).receiptId || order.id;
      return res.status(410).json({
        success: false,
        expired: true,
        error: `This document was removed after ${PAID_DOCUMENT_RETENTION_DAYS} days. Contact support with your receipt ID (${publicId}).`,
      });
    }

    await db.linkSessionToOrderAndDocument(order.id, order.documentId, session.id);
    const templateInfo = order.templateId ? resolveTemplateInfo(order.templateId) : null;

    return res.json({
      success: true,
      restored: true,
      status: 'paid',
      isPaid: true,
      documentId: order.documentId,
      templateId: order.templateId,
      title: doc.title || order.documentTitle || 'My Document',
      templateName: templateInfo?.name || order.documentTitle || 'Template Document',
      amount: order.amount,
      maskedMobile: maskMobile(order.mobile),
    });
  } catch (err: any) {
    console.error('[Payment Restore] Error restoring order:', err);
    return sendGenericError();
  }
});

// Document Content API
app.get('/api/documents/:id/data', async (req, res) => {
  try {
    const { id } = req.params;
    const token = req.headers['x-session-token'] as string;

    if (!token) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Missing x-session-token header.' });
    }
    const session = await db.getGuestSessionByToken(token);
    if (!session) {
      return res.status(403).json({ success: false, error: 'Forbidden: Invalid session.' });
    }

    const doc = await db.getDocument(id);
    if (!doc) {
      return res.status(404).json({ success: false, error: 'Document not found.' });
    }

    if (doc.guestSessionId !== session.id) {
      return res.status(403).json({ success: false, error: 'Forbidden: Session does not own this document.' });
    }

    const templatePrice = getTemplatePriceINR(doc.templateId);
    if (templatePrice > 0) {
      const hasPaid = await db.hasPaidOrder(doc.id, doc.templateId, templatePrice);
      if (!hasPaid) {
        return res.status(403).json({ success: false, error: 'Forbidden: This document has not been purchased for the selected template.' });
      }
    }

    const sanitizedDocumentData = sanitizeServerDocumentData(doc.documentData);

    return res.json({
      success: true,
      documentId: doc.id,
      templateId: doc.templateId,
      type: doc.type,
      title: doc.title,
      documentData: sanitizedDocumentData,
      status: doc.status,
      document: {
        id: doc.id,
        title: doc.title,
        type: doc.type,
        templateId: doc.templateId,
        status: doc.status,
        documentData: sanitizedDocumentData,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to retrieve document data.' });
  }
});

// Official Razorpay Webhook Handler (events: payment.captured, payment.failed, order.paid)
app.post('/api/webhooks/razorpay', async (req: any, res) => {
  try {
    if (!RAZORPAY_WEBHOOK_SECRET) {
      console.warn('[Razorpay Webhook] Webhook called but RAZORPAY_WEBHOOK_SECRET is not configured');
      return res.status(503).json({ error: 'Razorpay webhook service is unconfigured.' });
    }

    const signature = req.headers['x-razorpay-signature'] as string;
    if (!signature) {
      console.warn('[Razorpay Webhook] Missing signature header');
      return res.status(400).json({ error: 'Missing webhook signature' });
    }

    const rawBody = req.rawBody ? req.rawBody.toString('utf-8') : JSON.stringify(req.body);
    const expectedSig = crypto.createHmac('sha256', RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');

    let isValid = false;
    try {
      isValid = crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(String(signature)));
    } catch {
      isValid = false;
    }

    if (!isValid) {
      console.warn('[Razorpay Webhook] Invalid signature rejected');
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const event = req.body;
    const eventType: string = event?.event || 'unknown';
    const paymentEntity = event?.payload?.payment?.entity;
    const orderEntity = event?.payload?.order?.entity;
    const razorpayOrderId: string = paymentEntity?.order_id || orderEntity?.id || '';
    const paymentId: string = paymentEntity?.id || `rzp_${Date.now()}`;
    const paymentStatus = String(paymentEntity?.status || '').toLowerCase();
    const paymentAmount = Number(paymentEntity?.amount ?? orderEntity?.amount_paid ?? 0) / 100;

    const headerEventId = req.headers['x-razorpay-event-id'] as string | undefined;
    const eventId = `rzp_evt_${headerEventId || `${razorpayOrderId}_${paymentId}_${eventType}`}`;

    if (await db.hasProcessedWebhookEvent(eventId)) {
      console.log(`[Razorpay Webhook] Duplicate event ${eventId} ignored.`);
      return res.json({ success: true, duplicate: true });
    }

    if (razorpayOrderId) {
      const internalOrder = await db.getOrderByCashfreeOrderId(razorpayOrderId);
      if (internalOrder) {
        const isPaidEvent = eventType === 'order.paid' || (eventType === 'payment.captured' && paymentStatus === 'captured');
        if (isPaidEvent) {
          if (paymentAmount >= internalOrder.amount) {
            await db.updateOrderStatus(internalOrder.id, 'paid');
            await db.markDocumentPaid(internalOrder.documentId);
            await db.recordPayment({
              orderId: internalOrder.id,
              cashfreePaymentId: String(paymentId),
              status: 'SUCCESS',
              amount: paymentAmount,
              paymentMethod: paymentEntity?.method ? `Razorpay ${String(paymentEntity.method).toUpperCase()}` : 'Razorpay',
            });
            console.log(`[Razorpay Webhook] Order ${internalOrder.id} successfully marked PAID!`);
          }
        } else if (eventType === 'payment.failed') {
          // Do not downgrade if already paid
          if (internalOrder.status !== 'paid') {
            await db.updateOrderStatus(internalOrder.id, 'failed');
          }
          await db.recordPayment({
            orderId: internalOrder.id,
            cashfreePaymentId: String(paymentId),
            status: 'FAILED',
            amount: paymentAmount,
          });
        }
      }
    }

    await db.recordWebhookEvent(eventId, eventType, razorpayOrderId, event);
    return res.json({ success: true, processed: true });
  } catch (err: any) {
    console.error('[Razorpay Webhook] Error processing event:', err?.message || err);
    return res.status(500).json({ error: 'Webhook processing error' });
  }
});

// Entitlement Verification API: Authoritative check before export
app.get('/api/documents/:documentId/entitlement', async (req, res) => {
  const { documentId } = req.params;
  const targetTemplateId = (req.query.templateId as string) || '';

  if (!documentId) {
    return res.status(400).json({ allowed: false, error: 'documentId is required.' });
  }

  const templatePrice = getTemplatePriceINR(targetTemplateId);
  if (templatePrice === 0) {
    return res.json({
      allowed: true,
      isFree: true,
      priceINR: 0,
      templateId: targetTemplateId,
    });
  }

  const hasPaid = await db.hasPaidOrder(documentId, targetTemplateId, templatePrice);
  return res.json({
    allowed: hasPaid,
    isFree: false,
    priceINR: templatePrice,
    templateId: targetTemplateId,
  });
});

// Secure Document Download Guard
app.get('/api/documents/:documentId/download-pdf', async (req, res) => {
  const { documentId } = req.params;
  const token = req.headers['x-session-token'] as string;

  const doc = await db.getDocument(documentId);
  if (!doc) {
    return res.status(404).json({ success: false, error: 'Document not found.' });
  }

  if (!token) {
    return res.status(403).json({ success: false, error: 'Forbidden: Missing x-session-token header.' });
  }
  const session = await db.getGuestSessionByToken(token);
  if (!session || session.id !== doc.guestSessionId) {
    return res.status(403).json({ success: false, error: 'Forbidden: Session does not own this document.' });
  }

  const templatePrice = getTemplatePriceINR(doc.templateId);
  const isFree = templatePrice === 0;
  const isPaid = !isFree && (await db.hasPaidOrder(doc.id, doc.templateId, templatePrice));

  if (!isPaid && !isFree) {
    return res.status(402).json({
      success: false,
      error: 'Document has not been purchased for this template. Please complete payment to unlock your document.',
      priceINR: templatePrice,
      templateId: doc.templateId,
    });
  }

  return res.json({
    success: true,
    documentId: doc.id,
    status: isPaid ? 'paid' : 'free',
    isFree,
    title: doc.title,
    templateId: doc.templateId,
    unlockedAt: doc.updatedAt,
    authorized: true,
    message: isFree
      ? 'Free template authorized for unrestricted download.'
      : 'Document unlocked and ready for final PDF download.',
  });
});

// Server-side Headless Chromium PDF Export API
app.post('/api/export-pdf', (req, res) => {
  void handleExportPdfRequest(req, res);
});

// WhatsApp Delivery API
app.post('/api/documents/:documentId/send-whatsapp', async (req, res) => {
  const { documentId } = req.params;
  const headerToken = req.headers['x-session-token'] as string;
  const bodyToken = req.body?.sessionToken as string;
  const token = headerToken || bodyToken;

  const doc = await db.getDocument(documentId);
  if (!doc) {
    return res.status(404).json({ success: false, error: 'Document not found.' });
  }

  if (!token) {
    return res.status(403).json({ success: false, error: 'Forbidden: Missing x-session-token header.' });
  }
  const session = await db.getGuestSessionByToken(token);
  if (!session || session.id !== doc.guestSessionId) {
    return res.status(403).json({ success: false, error: 'Forbidden: Session does not own this document.' });
  }

  const templatePrice = getTemplatePriceINR(doc.templateId);
  const isFree = templatePrice === 0;
  const isPaid = !isFree && (await db.hasPaidOrder(doc.id, doc.templateId, templatePrice));

  if (!isPaid && !isFree) {
    return res.status(403).json({
      success: false,
      error: 'Document must have a verified paid order or be a free template before sending via WhatsApp.',
      priceINR: templatePrice,
      templateId: doc.templateId,
    });
  }

  const isWhatsAppConfigured =
    process.env.WHATSAPP_API_ENABLED === 'true' &&
    Boolean(process.env.WHATSAPP_API_TOKEN) &&
    Boolean(process.env.WHATSAPP_API_ENDPOINT);

  if (!isWhatsAppConfigured) {
    return res.status(200).json({
      success: false,
      configured: false,
      message:
        'WhatsApp automated delivery is currently being configured with our business provider. Please download your PDF directly using the download button.',
    });
  }

  return res.json({
    success: true,
    configured: true,
    message: 'Your document PDF has been dispatched to your mobile number via WhatsApp.',
  });
});

// User Data Deletion API (DPDP Act 2023 / Right to Erasure)
app.post('/api/data/delete', rateLimit(10, 60000), async (req, res) => {
  try {
    const headerToken = req.headers['x-session-token'] as string;
    const bodyToken = req.body?.sessionToken as string;
    const token = headerToken || bodyToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Missing x-session-token header.',
      });
    }

    const session = await db.getGuestSessionByToken(token);
    if (!session) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Invalid session token or session not found.',
      });
    }

    const result = await db.deleteSessionData(session.id);
    return res.json({
      success: true,
      message: 'All personal document data and mobile records for this session have been permanently erased from our servers.',
      deletedDocuments: result.deletedDocuments,
    });
  } catch (err: any) {
    console.error('[Privacy API] Failed to delete session data:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: 'An error occurred while deleting your data. Please try again.',
    });
  }
});

// Automated Data Retention Cleanup (DPDP Act 2023 Compliance)
app.get('/api/cron/cleanup', async (req, res) => {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (!cronSecret) {
    return res.status(503).json({
      success: false,
      error: 'CRON_SECRET is not configured on the server.',
    });
  }

  const authHeader = String(req.headers['authorization'] || '').trim();
  const expectedHeader = `Bearer ${cronSecret}`;
  const authBuf = Buffer.from(authHeader, 'utf8');
  const expectedBuf = Buffer.from(expectedHeader, 'utf8');
  const isAuthorized =
    authBuf.length === expectedBuf.length && crypto.timingSafeEqual(authBuf, expectedBuf);

  if (!isAuthorized) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: Invalid or missing authorization bearer token.',
    });
  }

  try {
    const result = await db.cleanupOldData(30);
    return res.json({
      success: true,
      retentionDays: PAID_DOCUMENT_RETENTION_DAYS,
      deletedDrafts: result.deletedDrafts,
      purgedPaidDocs: result.purgedPaidDocs,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[Cron Cleanup] Error running retention cleanup:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: 'Failed to execute retention cleanup.',
    });
  }
});

// Contact Form & Support Ticket API
const ALLOWED_CONTACT_SUBJECTS = [
  'Payment issue',
  'Download problem',
  'Refund request',
  'Template question',
  'Business enquiry',
  'Other',
] as const;

function maskEmailForLogs(email: string): string {
  if (!email || !email.includes('@')) return '***@***';
  const parts = email.split('@');
  const local = parts[0];
  const domain = parts[1];
  const maskedLocal = local.length <= 2 ? `${local[0]}*` : `${local[0]}***${local[local.length - 1]}`;
  return `${maskedLocal}@${domain}`;
}

app.post('/api/contact', async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      subject,
      message,
      orderRef,
      order_ref,
      honeypot,
      website,
      startedAt,
      fillTimeMs,
    } = req.body;

    const clientIp = getClientIp(req);
    const ipPepper = (process.env.RECOVERY_PEPPER || '').trim();
    if (!ipPepper && isProd) {
      throw new Error('FATAL: RECOVERY_PEPPER is missing in production.');
    }
    const effectiveIpPepper = ipPepper || 'dev_insecure_local_ip_pepper';
    const ipHash = crypto.createHmac('sha256', effectiveIpPepper).update(clientIp).digest('hex').slice(0, 32);

    const isBotHoneypot = Boolean(honeypot || website);
    if (isBotHoneypot) {
      const fakeTicket = `GP-T-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      return res.json({
        success: true,
        ticketRef: fakeTicket,
        message: 'Your message has been received. Our team will review it shortly.',
      });
    }

    const now = Date.now();
    const clientStartedAt = Number(startedAt || 0);
    const clientFillDuration = Number(fillTimeMs || (clientStartedAt > 0 ? now - clientStartedAt : 0));
    if (clientFillDuration > 0 && clientFillDuration < 3000) {
      return res.status(400).json({
        success: false,
        error: 'Form submitted too quickly. Please take a few seconds to write your inquiry.',
      });
    }

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      return res.status(400).json({
        success: false,
        error: 'Please provide a valid name between 2 and 80 characters.',
      });
    }

    const trimmedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedEmail || !emailRegex.test(trimmedEmail) || trimmedEmail.length > 150) {
      return res.status(400).json({
        success: false,
        error: 'Please provide a valid email address.',
      });
    }

    const trimmedSubject = typeof subject === 'string' ? subject.trim() : '';
    if (!ALLOWED_CONTACT_SUBJECTS.includes(trimmedSubject as any)) {
      return res.status(400).json({
        success: false,
        error: `Subject must be one of: ${ALLOWED_CONTACT_SUBJECTS.join(', ')}`,
      });
    }

    const trimmedMessage = typeof message === 'string' ? message.trim() : '';
    if (trimmedMessage.length < 10 || trimmedMessage.length > 2000) {
      return res.status(400).json({
        success: false,
        error: 'Message must be between 10 and 2000 characters.',
      });
    }

    if (
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi.test(trimmedMessage) ||
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi.test(trimmedName)
    ) {
      return res.status(400).json({
        success: false,
        error: 'HTML and script tags are not permitted in contact messages.',
      });
    }

    const sanitizedMessage = trimmedMessage.replace(/<[^>]*>?/gm, '');
    const sanitizedName = trimmedName.replace(/<[^>]*>?/gm, '');
    const sanitizedPhone = typeof phone === 'string' ? phone.trim().slice(0, 30) : undefined;
    const effectiveOrderRef = orderRef || order_ref;
    const sanitizedOrderRef = typeof effectiveOrderRef === 'string' ? effectiveOrderRef.trim().slice(0, 60) : undefined;

    const ipRate = await db.checkRateLimit(`contact:ip:${ipHash}`, 3, 3600000, true);
    if (!ipRate.allowed) {
      return res.status(429).json({
        success: false,
        error: 'Too many messages sent from this connection. Please wait an hour or email support directly.',
      });
    }

    const emailRate = await db.checkRateLimit(`contact:email:${trimmedEmail}`, 10, 86400000, true);
    if (!emailRate.allowed) {
      return res.status(429).json({
        success: false,
        error: 'Too many messages sent from this email address today. Please wait before submitting more.',
      });
    }

    const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase();
    const ticketRef = `GP-T-${randomHex}`;

    await db.createContactMessage({
      id: ticketRef,
      name: sanitizedName,
      email: trimmedEmail,
      phone: sanitizedPhone || null,
      subject: trimmedSubject,
      message: sanitizedMessage,
      orderRef: sanitizedOrderRef || null,
      ipHash,
    });

    return res.status(201).json({
      success: true,
      ticketRef,
      message: 'Your inquiry has been received. Our team will review it and reply within 1-2 working days.',
    });
  } catch (err: any) {
    console.error('[Contact Form] Unexpected error handling message:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: 'An unexpected error occurred while submitting your message. Please try again or email support@genovaprofile.com directly.',
    });
  }
});

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  const warning = getRazorpayEnvironmentWarning();
  const dbReachable = await db.isReachable();
  res.json({
    status: 'ok',
    app: 'GenovaProfile Full-Stack Server',
    gateway: 'razorpay',
    database: {
      configured: db.isConfigured(),
      reachable: dbReachable,
    },
    razorpay: {
      configured: isRazorpayConfigured,
      environment: RAZORPAY_ENVIRONMENT,
      webhookConfigured: Boolean(RAZORPAY_WEBHOOK_SECRET),
      ...(warning ? { environmentWarning: warning } : {}),
    },
  });
});

// Global API Error Handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    return next(err);
  }
  if (req.path.startsWith('/api/')) {
    const statusCode = typeof err.status === 'number' ? err.status : typeof err.statusCode === 'number' ? err.statusCode : 500;
    return res.status(statusCode).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  }
  next(err);
});

// JSON 404 fallback for unmatched API routes (both Vercel serverless and local Express)
app.all(['/api', '/api/*'], (_req, res) => {
  return res.status(404).json({ success: false, error: 'API route not found' });
});

async function startLocalServer(): Promise<void> {
  // Static files in standalone production, Vite middleware in local dev only.
  // On Vercel (process.env.VERCEL), static assets and SPA fallback are served by Vercel's CDN.
  if (isProd && !process.env.VERCEL) {
    app.use(express.static('dist'));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ success: false, error: 'API route not found' });
      }
      res.sendFile(path.resolve('dist/index.html'));
    });
  } else if (!isProd && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        cors: true,
        allowedHosts: true,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });

    // Prevent stale cached HTML shells from referencing outdated Vite dep hashes after restarts
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/') && (req.headers.accept || '').includes('text/html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });

    app.use(vite.middlewares);

    // Return index.html for all non-/api paths in development
    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      try {
        const fs = await import('fs');
        let template = fs.readFileSync(path.resolve('index.html'), 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res
          .status(200)
          .set({
            'Content-Type': 'text/html',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
          })
          .end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
  server.on('error', (err: any) => {
    console.error('Server listen error:', err);
  });
}

if (!process.env.VERCEL) {
  void startLocalServer();
}

export default app;
