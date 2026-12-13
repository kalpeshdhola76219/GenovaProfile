import type { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { PDFDocument } from 'pdf-lib';
import { db } from './db.ts';
import templatesCatalogJson from '../src/config/templatesCatalog.json' with { type: 'json' };

const MAX_EXPORT_BODY_BYTES = 1024 * 1024; // 1 MB hard limit
const EXPORT_RATE_LIMIT_MAX = 10;
const EXPORT_RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const EXPORT_READY_TIMEOUT_MS = 20_000;
const A4_VIEWPORT_WIDTH = 794;
const A4_VIEWPORT_HEIGHT = 1123;

interface CatalogTemplateItem {
  id: string;
  name: string;
  documentType: 'biodata' | 'resume' | 'cover-letter';
  priceINR: number;
  currency: 'INR';
  isActive: boolean;
  supportsPhoto?: boolean;
  photoRequired?: boolean;
}

const TEMPLATE_CATALOG: Record<string, CatalogTemplateItem> = templatesCatalogJson as Record<
  string,
  CatalogTemplateItem
>;

function resolveCatalogTemplate(templateId?: string): CatalogTemplateItem | undefined {
  if (!templateId) return undefined;
  const trimmed = String(templateId).trim();
  if (!trimmed) return undefined;

  if (TEMPLATE_CATALOG[trimmed]) return TEMPLATE_CATALOG[trimmed];

  const prefixes = ['resume-', 'marriage-', 'biodata-', 'bio-'];
  for (const prefix of prefixes) {
    if (TEMPLATE_CATALOG[`${prefix}${trimmed}`]) {
      return TEMPLATE_CATALOG[`${prefix}${trimmed}`];
    }
  }

  const stripped = trimmed.replace(/^(resume|marriage|biodata|bio)-/, '');
  for (const [key, item] of Object.entries(TEMPLATE_CATALOG)) {
    const keyStripped = key.replace(/^(resume|marriage|biodata|bio)-/, '');
    if (keyStripped === stripped || key.endsWith(`-${trimmed}`) || trimmed.endsWith(`-${key}`)) {
      return item;
    }
  }

  return undefined;
}

function getServerTemplatePriceINR(templateInfo: CatalogTemplateItem): number {
  return typeof templateInfo.priceINR === 'number' && Number.isFinite(templateInfo.priceINR)
    ? Math.max(0, templateInfo.priceINR)
    : 0;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isLoopbackHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

function resolveTrustedAppOrigin(): string {
  const port = Number(process.env.PORT) || 3000;
  const isLocalDevServer = !process.env.VERCEL && process.env.NODE_ENV !== 'production';

  if (isLocalDevServer) {
    const envOrigin = (process.env.APP_ORIGIN || '').trim();
    if (envOrigin) {
      try {
        const parsedEnv = new URL(envOrigin);
        if (
          (parsedEnv.protocol === 'http:' || parsedEnv.protocol === 'https:') &&
          isLoopbackHostname(parsedEnv.hostname)
        ) {
          return parsedEnv.origin;
        }
        console.warn(
          `[PDF Export] Ignoring remote APP_ORIGIN (${parsedEnv.origin}) in local development; using http://localhost:${port}`
        );
      } catch {
        // Invalid env origin -> fall back to local dev server
      }
    }
    return `http://localhost:${port}`;
  }

  const raw = (
    process.env.APP_ORIGIN ||
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : `http://localhost:${port}`)
  ).trim();

  const parsed = new URL(raw);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('APP_ORIGIN must use http or https protocol');
  }
  return parsed.origin;
}

let sharedBrowser: Browser | null = null;
let browserLaunchPromise: Promise<Browser> | null = null;

async function getChromiumBrowser(): Promise<Browser> {
  if (sharedBrowser && sharedBrowser.connected) {
    return sharedBrowser;
  }
  if (browserLaunchPromise) {
    return browserLaunchPromise;
  }

  browserLaunchPromise = (async () => {
    const localChromePath = (process.env.CHROME_PATH || '').trim();
    const useLocalChrome = Boolean(localChromePath) && fs.existsSync(localChromePath);

    let executablePath: string;
    let args: string[];
    let headless: boolean | 'shell';

    if (useLocalChrome) {
      executablePath = localChromePath;
      args = [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ];
      headless = true;
    } else {
      executablePath = await chromium.executablePath();
      args = [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox'];
      headless = 'shell';
    }

    const browser = await puppeteer.launch({
      executablePath,
      args,
      headless,
      defaultViewport: {
        width: A4_VIEWPORT_WIDTH,
        height: A4_VIEWPORT_HEIGHT,
        deviceScaleFactor: 2,
      },
    });

    browser.on('disconnected', () => {
      if (sharedBrowser === browser) {
        sharedBrowser = null;
      }
    });

    sharedBrowser = browser;
    return browser;
  })();

  try {
    return await browserLaunchPromise;
  } finally {
    browserLaunchPromise = null;
  }
}

export async function closeSharedPdfBrowser(): Promise<void> {
  if (sharedBrowser) {
    const target = sharedBrowser;
    sharedBrowser = null;
    await target.close().catch(() => {});
  }
}

function validateAndExtractPayload(req: Request):
  | { ok: true; documentId: string; templateId: string; templateInfo: CatalogTemplateItem; doc: Record<string, unknown> }
  | { ok: false; status: number; error: string } {
  const rawBody: Buffer | undefined = (req as any).rawBody;
  if (rawBody && rawBody.length > MAX_EXPORT_BODY_BYTES) {
    return { ok: false, status: 400, error: 'Request payload exceeds the 1MB size limit.' };
  }

  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, error: 'Invalid request body. Expected a JSON object.' };
  }

  if (!rawBody) {
    let serializedBytes = 0;
    try {
      serializedBytes = Buffer.byteLength(JSON.stringify(body), 'utf8');
    } catch {
      return { ok: false, status: 400, error: 'Request body could not be serialized.' };
    }
    if (serializedBytes > MAX_EXPORT_BODY_BYTES) {
      return { ok: false, status: 400, error: 'Request payload exceeds the 1MB size limit.' };
    }
  }

  const { documentId, templateId, doc } = body as Record<string, unknown>;

  if (typeof documentId !== 'string' || !documentId.trim() || documentId.trim().length > 128) {
    return { ok: false, status: 400, error: 'Invalid or missing documentId.' };
  }
  if (typeof templateId !== 'string' || !templateId.trim() || templateId.trim().length > 128) {
    return { ok: false, status: 400, error: 'Invalid or missing templateId.' };
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return { ok: false, status: 400, error: 'Invalid or missing doc payload.' };
  }

  const templateInfo = resolveCatalogTemplate(templateId.trim());
  if (!templateInfo) {
    return { ok: false, status: 400, error: 'Unknown templateId.' };
  }

  return {
    ok: true,
    documentId: documentId.trim(),
    templateId: templateId.trim(),
    templateInfo,
    doc: doc as Record<string, unknown>,
  };
}

export async function handleExportPdfRequest(req: Request, res: Response): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ success: false, error: 'Method not allowed.' });
    return;
  }

  // 1. Validate request payload size (<= 1MB) and structure
  const validated = validateAndExtractPayload(req);
  if (!validated.ok) {
    res.status(validated.status).json({ success: false, error: validated.error });
    return;
  }

  const { documentId, templateId, templateInfo, doc } = validated;
  const canonicalTemplateId = templateInfo.id;

  // 2. Rate limiting: 10 requests/min per session token (or IP if no token)
  const rawTokenHeader = req.headers['x-session-token'];
  const sessionToken =
    typeof rawTokenHeader === 'string' ? rawTokenHeader.trim() : '';
  const rateIdentity = sessionToken
    ? `tok:${crypto.createHash('sha256').update(sessionToken).digest('hex').slice(0, 24)}`
    : `ip:${getClientIp(req)}`;

  try {
    const rate = await db.checkRateLimit(
      `export-pdf:${rateIdentity}`,
      EXPORT_RATE_LIMIT_MAX,
      EXPORT_RATE_LIMIT_WINDOW_MS,
      false
    );
    if (!rate.allowed) {
      res.status(429).json({
        success: false,
        error: 'Too many PDF export requests. Please wait a minute and try again.',
        retryAfter: rate.retryAfterSeconds,
      });
      return;
    }
  } catch {
    res.status(429).json({
      success: false,
      error: 'Too many PDF export requests. Please wait a minute and try again.',
    });
    return;
  }

  // 3. Server-side payment & watermark enforcement (never trust client isPaid/watermark flags)
  const templatePriceINR = getServerTemplatePriceINR(templateInfo);
  let serverDecidedPaid = false;

  if (templatePriceINR === 0) {
    serverDecidedPaid = true;
  } else {
    if (!sessionToken) {
      const reason = 'no_session_token' as const;
      console.warn(`[PDF Export] 402 payment_required reason=${reason} template=${canonicalTemplateId}`);
      res.status(402).json({
        success: false,
        error: 'payment_required',
        reason,
        priceINR: templatePriceINR,
        templateId: canonicalTemplateId,
      });
      return;
    }

    const session = await db.getGuestSessionByToken(sessionToken);
    if (!session) {
      const reason = 'session_not_found' as const;
      console.warn(`[PDF Export] 402 payment_required reason=${reason} template=${canonicalTemplateId}`);
      res.status(402).json({
        success: false,
        error: 'payment_required',
        reason,
        priceINR: templatePriceINR,
        templateId: canonicalTemplateId,
      });
      return;
    }

    // Enforce document session ownership when document record exists in DB
    const storedDoc = await db.getDocument(documentId);
    if (storedDoc && storedDoc.guestSessionId !== session.id) {
      const reason = 'document_owner_mismatch' as const;
      console.warn(
        `[PDF Export] 402 payment_required reason=${reason} template=${canonicalTemplateId} docId=${documentId}`
      );
      res.status(402).json({
        success: false,
        error: 'payment_required',
        reason,
        priceINR: templatePriceINR,
        templateId: canonicalTemplateId,
      });
      return;
    }

    const hasPaidCanonical = await db.hasPaidOrder(
      documentId,
      canonicalTemplateId,
      templatePriceINR
    );
    const hasPaidRaw =
      !hasPaidCanonical && templateId !== canonicalTemplateId
        ? await db.hasPaidOrder(documentId, templateId, templatePriceINR)
        : false;

    if (!hasPaidCanonical && !hasPaidRaw) {
      const reason = 'no_paid_order' as const;
      console.warn(
        `[PDF Export] 402 payment_required reason=${reason} template=${canonicalTemplateId} docId=${documentId}`
      );
      res.status(402).json({
        success: false,
        error: 'payment_required',
        reason,
        priceINR: templatePriceINR,
        templateId: canonicalTemplateId,
      });
      return;
    }

    serverDecidedPaid = true;
  }

  // 3b. Mandatory profile photo check for photoRequired templates (never affects other templates)
  if (templateInfo.photoRequired === true) {
    const personal =
      doc && typeof doc.personal === 'object' && doc.personal !== null && !Array.isArray(doc.personal)
        ? (doc.personal as Record<string, unknown>)
        : undefined;
    const rawPhoto = typeof personal?.profilePhoto === 'string' ? personal.profilePhoto.trim() : '';
    if (!rawPhoto) {
      res.status(400).json({
        success: false,
        error: 'photo_required',
        code: 'PHOTO_REQUIRED',
        message: 'Please add your photo for this template',
        templateId: canonicalTemplateId,
      });
      return;
    }
  }

  // Build safe document payload for print route: strip any client payment flags & lock templateId
  const safeDocForPrint: Record<string, unknown> = { ...doc };
  delete safeDocForPrint.isPaid;
  delete safeDocForPrint.paid;
  delete safeDocForPrint.watermark;
  delete safeDocForPrint.isUnpaidPremium;
  safeDocForPrint.id = documentId;
  safeDocForPrint.templateId = canonicalTemplateId;
  safeDocForPrint.type = templateInfo.documentType;

  // 4. Render via headless Chromium strictly against trusted APP_ORIGIN/print-export
  let allowedOrigin: string;
  try {
    allowedOrigin = resolveTrustedAppOrigin();
  } catch {
    res.status(500).json({ success: false, error: 'PDF export origin is misconfigured.' });
    return;
  }

  let page: Page | null = null;
  try {
    const browser = await getChromiumBrowser();
    page = await browser.newPage();

    await page.setViewport({
      width: A4_VIEWPORT_WIDTH,
      height: A4_VIEWPORT_HEIGHT,
      deviceScaleFactor: 2,
    });

    const targetUrl = `${allowedOrigin}/print-export`;
    const isProd = process.env.NODE_ENV === 'production';

    // Attach diagnostic event listeners (never log document content)
    page.on('console', (msg) => {
      const msgType = msg.type();
      if (msgType === 'error' || msgType === 'warn' || !isProd) {
        console.log(`[PDF Export] console.${msgType}: ${msg.text().slice(0, 300)}`);
      }
    });
    page.on('pageerror', (err) => {
      console.error(`[PDF Export] pageerror: ${(err as Error)?.message || String(err)}`);
    });
    page.on('requestfailed', (failedReq) => {
      const failureText = failedReq.failure()?.errorText || 'unknown';
      console.warn(
        `[PDF Export] requestfailed: ${failedReq.method()} ${failedReq.url()} (${failureText})`
      );
    });
    page.on('response', (resp) => {
      if (resp.status() >= 400) {
        console.warn(`[PDF Export] response >=400: ${resp.status()} ${resp.url()}`);
      }
    });

    // Block all third-party/external network requests; allow only APP_ORIGIN and inline data/blob URLs
    await page.setRequestInterception(true);
    page.on('request', (interceptedReq) => {
      const reqUrl = interceptedReq.url();
      if (
        reqUrl === 'about:blank' ||
        reqUrl.startsWith('data:') ||
        reqUrl.startsWith('blob:')
      ) {
        void interceptedReq.continue().catch(() => {});
        return;
      }
      try {
        const parsed = new URL(reqUrl);
        if (parsed.origin === allowedOrigin) {
          void interceptedReq.continue().catch(() => {});
          return;
        }
        // Fulfill external Google Fonts CSS requests in-memory with empty CSS (no outbound network call)
        // so Chromium uses our self-hosted /fonts/fonts.css without emitting ERR_BLOCKED_BY_CLIENT errors.
        if (
          parsed.hostname === 'fonts.googleapis.com' &&
          interceptedReq.resourceType() === 'stylesheet'
        ) {
          void interceptedReq
            .respond({
              status: 200,
              contentType: 'text/css; charset=utf-8',
              body: '',
            })
            .catch(() => {});
          return;
        }
      } catch {
        // Invalid URL -> block below
      }
      void interceptedReq.abort('blockedbyclient').catch(() => {});
    });

    // Inject document payload and server-decided paid flag before page scripts run
    await page.evaluateOnNewDocument(
      (docPayload: Record<string, unknown>, paidFlag: boolean) => {
        (window as any).__EXPORT_DOC__ = docPayload;
        (window as any).__EXPORT_PAID__ = Boolean(paidFlag);
        (window as any).__EXPORT_READY__ = false;
        (window as any).__EXPORT_ERROR__ = '';
      },
      safeDocForPrint,
      serverDecidedPaid
    );

    console.log(`[PDF Export] Navigating to ${targetUrl} (template=${canonicalTemplateId})`);
    const navResponse = await page.goto(targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: EXPORT_READY_TIMEOUT_MS,
    });
    const navStatus = navResponse ? navResponse.status() : 'null';
    const finalUrl = page.url();
    console.log(
      `[PDF Export] Navigation settled: status=${navStatus}, finalUrl=${finalUrl}`
    );

    const preWaitState = await page.evaluate((includePreviewText: boolean) => {
      const hasDoc = Boolean((window as any).__EXPORT_DOC__);
      const hasRoot = Boolean(document.getElementById('print-export-root'));
      const rawText = (document.body?.innerText || '').trim();
      return {
        hasExportDoc: hasDoc,
        title: document.title || '',
        bodyTextPreview: includePreviewText && !hasRoot ? rawText.slice(0, 200) : '',
        bodyTextLength: rawText.length,
        exportReadyType: typeof (window as any).__EXPORT_READY__,
      };
    }, !isProd);
    console.log(
      `[PDF Export] Pre-wait state: hasExportDoc=${preWaitState.hasExportDoc}, title=${JSON.stringify(preWaitState.title)}, bodyTextLen=${preWaitState.bodyTextLength}${
        !isProd ? `, bodyTextPreview=${JSON.stringify(preWaitState.bodyTextPreview)}` : ''
      }`
    );

    try {
      await page.waitForFunction(
        () =>
          (window as any).__EXPORT_READY__ === true ||
          Boolean((window as any).__EXPORT_ERROR__),
        { timeout: EXPORT_READY_TIMEOUT_MS }
      );
    } catch (waitErr: any) {
      const timeoutDiag = await page
        .evaluate(() => ({
          exportReady: (window as any).__EXPORT_READY__,
          exportReadyType: typeof (window as any).__EXPORT_READY__,
          exportError: (window as any).__EXPORT_ERROR__ || '',
          finalUrl: window.location.href,
          title: document.title || '',
          hasPrintRoot: Boolean(document.getElementById('print-export-root')),
          rootChildCount: document.getElementById('root')?.children.length ?? 0,
        }))
        .catch(() => null);
      const htmlLength = await page
        .content()
        .then((c) => c.length)
        .catch(() => -1);
      console.error(
        `[PDF Export] Wait timeout diagnostics: ready=${String(timeoutDiag?.exportReady)} (type=${timeoutDiag?.exportReadyType}), error=${JSON.stringify(timeoutDiag?.exportError || '')}, url=${timeoutDiag?.finalUrl}, hasPrintRoot=${timeoutDiag?.hasPrintRoot}, rootChildCount=${timeoutDiag?.rootChildCount}, htmlLen=${htmlLength}`
      );
      throw waitErr;
    }

    const exportError = await page.evaluate(() => String((window as any).__EXPORT_ERROR__ || ''));
    if (exportError) {
      console.error(
        `[PDF Export] PrintExportPage reported error for template ${canonicalTemplateId}: ${exportError}`
      );
      res.status(500).json({
        success: false,
        error: 'Server-side PDF layout failed.',
      });
      return;
    }

    // CDP font diagnostics (never log document content / PII)
    try {
      const fontSummary = await page.evaluate(() => {
        const rootEl = document.getElementById('print-export-root');
        const text = rootEl?.textContent || '';
        const loaded = Array.from(document.fonts)
          .filter((f) => f.status === 'loaded')
          .map((f) => ({ family: f.family, weight: f.weight, style: f.style, status: f.status }));
        const deduped = Array.from(
          new Map(loaded.map((f) => [`${f.family}|${f.weight}|${f.style}`, f])).values()
        );
        return {
          loadedFonts: deduped,
          hasGujarati: /[\u0A80-\u0AFF]/.test(text),
          hasDevanagari: /[\u0900-\u097F]/.test(text),
          hasRupee: /\u20B9/.test(text),
        };
      });

      const cdp = await page.createCDPSession();
      try {
        await cdp.send('DOM.enable');
        await cdp.send('CSS.enable');
        const { root } = await cdp.send('DOM.getDocument', { depth: 1 });
        const probeSelectors: Array<{ role: string; selector: string }> = [
          { role: 'name', selector: '#print-export-root [data-print-sheet-wrapper="true"] h1' },
          { role: 'heading', selector: '#print-export-root [data-print-sheet-wrapper="true"] h2' },
          { role: 'body', selector: '#print-export-root [data-print-sheet-wrapper="true"] p' },
          { role: 'bullet', selector: '#print-export-root [data-print-sheet-wrapper="true"] [data-bullet]' },
          { role: 'date', selector: '#print-export-root [data-print-sheet-wrapper="true"] [data-right-col]' },
        ];

        const resolvedNodes: Record<string, Array<{ familyName: string; postScriptName: string; isCustomFont: boolean; glyphCount: number }>> = {};
        const fallbackHits: Array<{ role: string; familyName: string; isCustomFont: boolean }> = [];

        for (const probe of probeSelectors) {
          const { nodeId } = await cdp.send('DOM.querySelector', {
            nodeId: root.nodeId,
            selector: probe.selector,
          });
          if (!nodeId) continue;
          const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
          resolvedNodes[probe.role] = fonts.map((f) => ({
            familyName: f.familyName,
            postScriptName: f.postScriptName,
            isCustomFont: f.isCustomFont,
            glyphCount: f.glyphCount,
          }));
          for (const f of fonts) {
            const famLower = f.familyName.toLowerCase();
            const isSystemFallback =
              !f.isCustomFont ||
              famLower.includes('dejavu') ||
              famLower.includes('liberation') ||
              famLower === 'arial' ||
              famLower === 'times new roman' ||
              famLower === 'courier new';
            const isUnexpectedNoto =
              (famLower.includes('noto sans') &&
                !famLower.includes('gujarati') &&
                !famLower.includes('devanagari')) ||
              (famLower.includes('noto sans gujarati') &&
                !fontSummary.hasGujarati &&
                !fontSummary.hasRupee) ||
              (famLower.includes('noto sans devanagari') &&
                !fontSummary.hasDevanagari &&
                !fontSummary.hasRupee);
            if (isSystemFallback || isUnexpectedNoto) {
              fallbackHits.push({
                role: probe.role,
                familyName: f.familyName,
                isCustomFont: f.isCustomFont,
              });
            }
          }
        }

        console.log(
          `[PDF Export] Font diagnostics (template=${canonicalTemplateId}): loaded=${JSON.stringify(
            fontSummary.loadedFonts
          )}, platformFonts=${JSON.stringify(resolvedNodes)}`
        );
        if (fallbackHits.length > 0) {
          console.error(
            `[PDF Export] FALLBACK FONT DETECTED for template=${canonicalTemplateId}: ${JSON.stringify(
              fallbackHits
            )}`
          );
        }
      } finally {
        await cdp.detach().catch(() => {});
      }
    } catch (cdpErr: any) {
      console.warn(
        `[PDF Export] CDP font diagnostics skipped for template=${canonicalTemplateId}: ${
          cdpErr?.message || 'unknown error'
        }`
      );
    }

    const expectedPageCount = await page.evaluate(() => {
      const raw = Number((window as any).__EXPORT_PAGE_COUNT__);
      if (!Number.isFinite(raw) || raw < 1) return 1;
      return Math.min(20, Math.floor(raw));
    });

    const pdfOptions = {
      format: 'A4' as const,
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      preferCSSPageSize: true,
      pageRanges: `1-${expectedPageCount}`,
    };

    let pdfBytes = await page.pdf(pdfOptions);
    let actualPageCount = (await PDFDocument.load(pdfBytes)).getPageCount();

    if (actualPageCount > expectedPageCount) {
      pdfBytes = await page.pdf({
        ...pdfOptions,
        pageRanges: `1-${expectedPageCount}`,
      });
      actualPageCount = (await PDFDocument.load(pdfBytes)).getPageCount();
    }

    if (actualPageCount !== expectedPageCount) {
      console.error(
        `[PDF Export] Page count mismatch for template ${canonicalTemplateId}: expected=${expectedPageCount}, actual=${actualPageCount}`
      );
      res.status(500).json({
        success: false,
        error: 'PDF page count verification failed.',
      });
      return;
    }

    const pdfBuffer = Buffer.from(pdfBytes);
    res.status(200);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="document.pdf"');
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-PDF-Page-Count', String(actualPageCount));
    res.send(pdfBuffer);
  } catch (err: any) {
    // Never log document content (PII); log only templateId and high-level error message
    console.error(
      `[PDF Export] Chromium generation failed for template ${canonicalTemplateId}:`,
      err?.message || 'Unknown error'
    );
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: 'Server-side PDF generation failed.',
      });
    }
  } finally {
    if (page) {
      await page.close().catch(() => {});
    }
  }
}
