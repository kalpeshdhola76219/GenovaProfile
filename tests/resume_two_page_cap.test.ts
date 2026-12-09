import assert from 'assert';
import fs from 'fs';
import http from 'http';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import puppeteer, { Browser, Page } from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { PDFDocument } from 'pdf-lib';
import { handleExportPdfRequest, closeSharedPdfBrowser } from '../server/pdfExporter';
import { db } from '../server/db';
import type { DocumentData } from '../src/types/document';

const OVERFULL_MESSAGE =
  'Overfull: your resume does not fit in 2 pages. Content beyond page 2 is not shown. Please shorten your summary, bullets or skills.';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildResumeFixture(options: {
  id: string;
  templateId: string;
  experienceCount: number;
  bulletsPerExperience: number;
  projectsCount: number;
}): DocumentData {
  const now = new Date().toISOString();
  const experience = Array.from({ length: options.experienceCount }, (_, i) => ({
    id: `exp-${i + 1}`,
    company: `Apex Global Consulting Group ${i + 1}`,
    jobTitle: `Principal Strategy & Cloud Architecture Director ${i + 1}`,
    location: 'Mumbai, India',
    startDate: `${2024 - i - 1}-01`,
    endDate: i === 0 ? 'Present' : `${2024 - i}-12`,
    currentlyWorking: i === 0,
    description: Array.from(
      { length: options.bulletsPerExperience },
      (__, bIdx) =>
        `• Delivered enterprise operating-model transformation program ${i + 1}.${bIdx + 1}, improving EBITDA margins by 18% across 14 regional business units while mentoring cross-functional engineering and strategy teams.`
    ).join('\n'),
    achievements: '',
  }));

  const projects = Array.from({ length: options.projectsCount }, (_, i) => ({
    id: `proj-${i + 1}`,
    name: `Multi-Region Modernization Initiative ${i + 1}`,
    technologies: 'TypeScript, Kubernetes, Terraform, Snowflake, AWS',
    link: `https://github.com/example/program-${i + 1}`,
    description:
      'Designed unified analytics and settlement pipeline processing 40M+ daily transactions with zero downtime across APAC and EMEA.',
  }));

  return {
    id: options.id,
    type: 'resume',
    title: 'Two-Page Cap Test Resume',
    templateId: options.templateId,
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    customization: {
      fontFamily: 'jakarta',
      fontSize: 'base',
      headingSize: 'lg',
      lineHeight: 'normal',
      margins: 'normal',
      sectionSpacing: 'normal',
      primaryColor: '#0f172a',
      accentColor: '#2563eb',
      showPhoto: false,
    },
    personal: {
      fullName: 'Aarav Deshmukh',
      professionalTitle: 'Principal Enterprise Architect & Strategy Lead',
    },
    contact: {
      email: 'aarav.deshmukh@example.com',
      phone: '+91 98200 11223',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      linkedin: 'linkedin.com/in/aarav-deshmukh',
      portfolio: 'aaravdeshmukh.in',
    },
    summary:
      'Seasoned Enterprise Architect and Strategy Advisor with 12+ years leading cloud modernization, operating-model turnarounds, and multi-market platform launches across Fortune 500 financial services and SaaS organizations.',
    experience,
    education: [
      {
        id: 'edu-1',
        degree: 'Master of Business Administration (Strategy & Finance)',
        institute: 'Indian Institute of Management, Ahmedabad',
        startYear: '2011',
        endYear: '2013',
        score: 'Dean List',
      },
      {
        id: 'edu-2',
        degree: 'B.Tech in Computer Science & Engineering',
        institute: 'Indian Institute of Technology, Bombay',
        startYear: '2007',
        endYear: '2011',
        score: '9.1 CGPA',
      },
    ],
    skills: [
      { id: 'sk-1', name: 'Enterprise Architecture', category: 'technical' },
      { id: 'sk-2', name: 'Corporate Strategy', category: 'technical' },
      { id: 'sk-3', name: 'Cloud Transformation', category: 'technical' },
      { id: 'sk-4', name: 'M&A Integration', category: 'technical' },
      { id: 'sk-5', name: 'Platform Engineering', category: 'technical' },
      { id: 'sk-6', name: 'Board Advisory', category: 'technical' },
      { id: 'sk-7', name: 'Operating Models', category: 'technical' },
      { id: 'sk-8', name: 'Cost Optimization', category: 'technical' },
    ],
    projects,
    certifications: [
      {
        id: 'cert-1',
        name: 'AWS Certified Solutions Architect – Professional',
        issuer: 'Amazon Web Services',
        issueDate: '2023',
      },
    ],
    achievements: [],
    family: {},
    marriage: {},
    customSections: [],
  };
}

async function launchBrowser(): Promise<Browser> {
  const localChromePath = (process.env.CHROME_PATH || '').trim();
  const useLocal = Boolean(localChromePath) && fs.existsSync(localChromePath);
  const executablePath = useLocal ? localChromePath : await chromium.executablePath();
  const args = useLocal
    ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
    : [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox'];

  return puppeteer.launch({
    executablePath,
    args,
    headless: useLocal ? true : 'shell',
    defaultViewport: { width: 1280, height: 1400, deviceScaleFactor: 1 },
  });
}

async function getPreviewMetrics(page: Page) {
  return page.evaluate(() => {
    const previewRoot = document.getElementById('document-preview-root');
    const sheets = previewRoot
      ? Array.from(previewRoot.querySelectorAll('.a4-page-sheet')).filter(
          (el) => !el.closest('[data-measure-container="true"]')
        )
      : [];
    const scopeRoot = previewRoot?.querySelector('[data-overfull]') as HTMLElement | null;
    const bannerEl = document.querySelector('[data-overfull-banner="true"]') as HTMLElement | null;
    const noticeEl = document.querySelector('[data-export-notice="true"]') as HTMLElement | null;
    return {
      sheetCount: sheets.length,
      isOverfullAttr: scopeRoot?.getAttribute('data-overfull') === 'true',
      autofitLevel: Number(scopeRoot?.getAttribute('data-autofit-level') || '0'),
      bannerText: bannerEl ? (bannerEl.textContent || '').trim() : null,
      noticeText: noticeEl ? (noticeEl.textContent || '').trim() : null,
    };
  });
}

async function clickButtonByText(page: Page, textMatch: string): Promise<void> {
  const clicked = await page.evaluate((needle: string) => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const target = buttons.find((btn) => (btn.textContent || '').includes(needle));
    if (!target) return false;
    target.click();
    return true;
  }, textMatch);
  assert.ok(clicked, `Expected to find button containing "${textMatch}"`);
}

async function main(): Promise<void> {
  const prevAppOrigin = process.env.APP_ORIGIN;
  let exportPdfCallCount = 0;
  let useRealPdfExporter = false;
  let lastExportedPayload: { documentId: string; templateId: string; doc: DocumentData } | null = null;
  const stubPdfBytes = Buffer.from(await (await PDFDocument.create()).save());

  const app = express();
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as any).rawBody = buf;
      },
    })
  );

  app.post('/api/session', async (req, res) => {
    const reqTok = String(req.body?.sessionToken || '');
    const existing = reqTok ? await db.getGuestSessionByToken(reqTok) : null;
    const session = existing || (await db.createGuestSession());
    res.json({ success: true, session: { id: session.id, sessionToken: session.sessionToken, mobile: session.mobile } });
  });

  app.post('/api/documents/sync', async (req, res) => {
    const token = String(req.headers['x-session-token'] || '');
    const session = token ? await db.getGuestSessionByToken(token) : null;
    if (!session) {
      res.status(401).json({ success: false, error: 'Invalid session' });
      return;
    }
    const { documentId, templateId, title, documentType, documentData, data } = req.body || {};
    await db.saveDocument({
      id: documentId,
      guestSessionId: session.id,
      templateId,
      title: title || 'Resume',
      type: documentType || 'resume',
      documentData: documentData || data || {},
    });
    res.json({ success: true, documentId });
  });

  app.get('/api/documents/:documentId/entitlement', async (req, res) => {
    const templateId = String(req.query.templateId || 'resume-prem-consultant');
    const paid = await db.hasPaidOrder(req.params.documentId, templateId, 40);
    res.json({ allowed: paid, priceINR: 40, isPaid: paid });
  });

  app.get('/api/payment/verify-order/:orderId', async (req, res) => {
    const order = await db.getOrderByCashfreeOrderId(req.params.orderId);
    if (!order) {
      res.status(404).json({ success: false, error: 'Order not found' });
      return;
    }
    res.json({
      success: true,
      isPaid: order.status === 'paid',
      status: order.status === 'paid' ? 'PAID' : order.status.toUpperCase(),
      orderId: order.cashfreeOrderId,
      documentId: order.documentId,
      templateId: order.templateId,
      amount: order.amount,
    });
  });

  app.get('/api/documents/:documentId/data', async (req, res) => {
    const doc = await db.getDocument(req.params.documentId);
    if (!doc) {
      res.status(404).json({ success: false, error: 'Document not found' });
      return;
    }
    res.json({
      success: true,
      document: {
        id: doc.id,
        templateId: doc.templateId,
        documentData: doc.documentData,
      },
    });
  });

  app.post('/api/export-pdf', async (req, res) => {
    exportPdfCallCount += 1;
    if (!useRealPdfExporter) {
      lastExportedPayload = req.body;
      res.status(200);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', String(stubPdfBytes.length));
      res.send(stubPdfBytes);
      return;
    }
    await handleExportPdfRequest(req, res);
  });

  const server = http.createServer(app);
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string', 'Ephemeral server failed to bind');
  const origin = `http://127.0.0.1:${addr.port}`;
  process.env.APP_ORIGIN = origin;

  let browser: Browser | null = null;
  let paidSessionId: string | null = null;
  const paidOrderId = `order_test_overfull_${Date.now()}`;
  const paidDocId = `doc_test_paid_overfull_${Date.now()}`;

  try {
    console.log('=== Resume 2-Page Cap & Overfull Guard Regression Test ===');
    browser = await launchBrowser();

    // -----------------------------------------------------------------------
    // 1. Overfull free resume: capped at 2 sheets, isOverfull=true, export blocked,
    //    then shorten in UI -> warning disappears & PDF export succeeds (2 pages)
    // -----------------------------------------------------------------------
    const overfullDoc = buildResumeFixture({
      id: `doc_overfull_${Date.now()}`,
      templateId: 'resume-ats-professional',
      experienceCount: 10,
      bulletsPerExperience: 6,
      projectsCount: 3,
    });

    const page = await browser.newPage();
    // Intercept window.print to confirm print is blocked while overfull
    await page.evaluateOnNewDocument((docPayload: DocumentData) => {
      (window as any).__PRINT_CALLED_COUNT__ = 0;
      window.print = () => {
        (window as any).__PRINT_CALLED_COUNT__ += 1;
      };
      localStorage.setItem('genovadoc_documents_v1', JSON.stringify([docPayload]));
    }, overfullDoc);

    await page.goto(`${origin}/builder`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
      timeout: 20000,
    });
    await page.evaluate(() => document.fonts.ready);
    await sleep(300);

    const overfullMetrics = await getPreviewMetrics(page);
    assert.strictEqual(overfullMetrics.sheetCount, 2, 'Overfull resume must render at most 2 sheets');
    assert.strictEqual(overfullMetrics.isOverfullAttr, true, 'Overfull resume must set isOverfull=true');
    // font-shrink disabled, only spacing Level 1
    assert.strictEqual(overfullMetrics.autofitLevel, 1, 'Resume font-shrink is disabled; must stop at spacing Level 1');
    assert.strictEqual(overfullMetrics.bannerText, OVERFULL_MESSAGE, 'Warning banner above preview must match exact copy');

    // Attempt Download PDF while overfull -> blocked, no /api/export-pdf call, export notice shows message
    exportPdfCallCount = 0;
    await clickButtonByText(page, 'Download PDF');
    await sleep(200);
    const blockedMetrics = await getPreviewMetrics(page);
    assert.strictEqual(exportPdfCallCount, 0, 'Server /api/export-pdf must NOT be called while isOverfull is true');
    assert.ok(
      blockedMetrics.noticeText?.includes(OVERFULL_MESSAGE),
      'Export notice must display the overfull message when Download PDF is blocked'
    );
    const printCalls = await page.evaluate(() => (window as any).__PRINT_CALLED_COUNT__);
    assert.strictEqual(printCalls, 0, 'window.print must not be triggered');

    // Also verify /print-export renders max 2 sheets for the same overfull resume
    const printPage = await browser.newPage();
    await printPage.evaluateOnNewDocument((docPayload: DocumentData) => {
      (window as any).__EXPORT_DOC__ = docPayload;
      (window as any).__EXPORT_PAID__ = true;
      (window as any).__EXPORT_READY__ = false;
    }, overfullDoc);
    await printPage.goto(`${origin}/print-export`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await printPage.waitForFunction(() => (window as any).__EXPORT_READY__ === true, { timeout: 20000 });
    const printExportState = await printPage.evaluate(() => {
      const sheets = Array.from(document.querySelectorAll('#print-export-root .a4-page-sheet')).filter(
        (el) => !el.closest('[data-measure-container="true"]')
      );
      return {
        sheetCount: sheets.length,
        exportPageCount: (window as any).__EXPORT_PAGE_COUNT__,
      };
    });
    await printPage.close();
    assert.strictEqual(printExportState.sheetCount, 2, '/print-export must render max 2 sheets for an overfull resume');
    assert.strictEqual(printExportState.exportPageCount, 2, '__EXPORT_PAGE_COUNT__ must be 2');

    // Now shorten the resume directly in the UI (switch to 3. Experience tab and remove 8 roles)
    await clickButtonByText(page, '3. Experience');
    await sleep(150);
    for (let removeIdx = 0; removeIdx < 8; removeIdx++) {
      const removed = await page.evaluate(() => {
        const trashBtn = document.querySelector('button[title="Delete Role"]') as HTMLButtonElement | null;
        if (!trashBtn) return false;
        trashBtn.click();
        return true;
      });
      assert.ok(removed, 'Expected Delete Role button to exist');
      await sleep(100);
    }
    await sleep(400);
    await page.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
      timeout: 20000,
    });
    await sleep(250);

    const shortenedMetrics = await getPreviewMetrics(page);
    assert.strictEqual(shortenedMetrics.isOverfullAttr, false, 'Shortened resume must fit within 2 pages (isOverfull=false)');
    assert.strictEqual(shortenedMetrics.bannerText, null, 'Warning banner must disappear automatically once content fits');
    assert.strictEqual(shortenedMetrics.noticeText, null, 'Overfull export notice must clear automatically once content fits');
    assert.ok(shortenedMetrics.sheetCount >= 1 && shortenedMetrics.sheetCount <= 2, 'Shortened resume renders 1..2 pages');

    // Download PDF now succeeds and hits /api/export-pdf
    exportPdfCallCount = 0;
    lastExportedPayload = null;
    await clickButtonByText(page, 'Download PDF');
    const waitStart = Date.now();
    while (Date.now() - waitStart < 10000 && !lastExportedPayload) {
      await sleep(100);
    }
    assert.strictEqual(exportPdfCallCount, 1, 'Server /api/export-pdf must be called once shortened resume fits');
    assert.ok(lastExportedPayload, 'Expected shortened resume export payload');
    const shortenedExportPayload = lastExportedPayload;
    await page.close();
    console.log(
      `✓ Overfull guard & UI recovery verified: 10-exp overfull capped at 2 sheets (blocked), shortened to ${shortenedMetrics.sheetCount}p (banner cleared & export unblocked).`
    );

    // -----------------------------------------------------------------------
    // 2. Paid user with overfull resume: post-payment background build blocked,
    //    paid state preserved, checkout does NOT reopen
    // -----------------------------------------------------------------------
    const session = await db.createGuestSession();
    paidSessionId = session.id;
    const paidOverfullDoc = buildResumeFixture({
      id: paidDocId,
      templateId: 'resume-prem-consultant',
      experienceCount: 10,
      bulletsPerExperience: 6,
      projectsCount: 5,
    });
    await db.saveDocument({
      id: paidDocId,
      guestSessionId: session.id,
      templateId: 'resume-prem-consultant',
      title: paidOverfullDoc.title,
      type: 'resume',
      status: 'paid',
      documentData: paidOverfullDoc as any,
    });
    await db.createOrder({
      cashfreeOrderId: paidOrderId,
      guestSessionId: session.id,
      documentId: paidDocId,
      templateId: 'resume-prem-consultant',
      mobile: '9999999999',
      amount: 40,
      currency: 'INR',
      status: 'paid',
    });

    const paidPage = await browser.newPage();
    await paidPage.evaluateOnNewDocument(
      (docPayload: DocumentData, sessionPayload: { id: string; sessionToken: string }) => {
        localStorage.setItem('genovadoc_client_session_v3', JSON.stringify(sessionPayload));
        localStorage.setItem('genovadoc_documents_v1', JSON.stringify([docPayload]));
      },
      paidOverfullDoc,
      { id: session.id, sessionToken: session.sessionToken }
    );
    exportPdfCallCount = 0;
    await paidPage.goto(`${origin}/payment-result?order_id=${encodeURIComponent(paidOrderId)}`, {
      waitUntil: 'domcontentloaded',
      timeout: 25000,
    });
    // Wait for automatic redirect into DocumentBuilder with paid=true
    await paidPage.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
      timeout: 20000,
    });
    await sleep(500);

    const paidOverfullState = await paidPage.evaluate(() => {
      const text = document.body.innerText || '';
      const hasPaidBadge = text.includes('Paid & Unlocked');
      const hasCheckoutModal = text.includes('Unlock Premium Export') || text.includes('Complete Payment');
      const bannerEl = document.querySelector('[data-overfull-banner="true"]') as HTMLElement | null;
      const noticeEl = document.querySelector('[data-export-notice="true"]') as HTMLElement | null;
      const sheets = Array.from(document.querySelectorAll('#document-preview-root .a4-page-sheet')).filter(
        (el) => !el.closest('[data-measure-container="true"]')
      );
      return {
        sheetCount: sheets.length,
        hasPaidBadge,
        hasCheckoutModal,
        bannerText: bannerEl ? (bannerEl.textContent || '').trim() : null,
        noticeText: noticeEl ? (noticeEl.textContent || '').trim() : null,
      };
    });

    assert.strictEqual(paidOverfullState.sheetCount, 2, 'Paid overfull resume must render max 2 sheets');
    assert.strictEqual(paidOverfullState.hasPaidBadge, true, 'Paid badge must remain intact when overfull');
    assert.strictEqual(paidOverfullState.hasCheckoutModal, false, 'Checkout modal must NOT reopen for paid user');
    assert.strictEqual(paidOverfullState.bannerText, OVERFULL_MESSAGE, 'Paid user must see overfull banner');
    assert.ok(
      paidOverfullState.noticeText?.includes(OVERFULL_MESSAGE),
      'Paid post-payment background build must show overfull message in notice'
    );
    assert.strictEqual(exportPdfCallCount, 0, 'Post-payment background build must NOT call /api/export-pdf while overfull');
    await paidPage.close();
    console.log('✓ Paid overfull background build check passed: blocked cleanly, paid state kept, checkout not reopened.');

    // -----------------------------------------------------------------------
    // 3. Normal 1-page and 2-page resumes remain unchanged and never blocked
    // -----------------------------------------------------------------------
    const normalCases = [
      {
        label: 'Normal 1-page resume',
        doc: buildResumeFixture({
          id: `doc_norm1_${Date.now()}`,
          templateId: 'resume-ats-professional',
          experienceCount: 1,
          bulletsPerExperience: 2,
          projectsCount: 1,
        }),
        expectedPages: 1,
      },
      {
        label: 'Normal 2-page resume',
        doc: buildResumeFixture({
          id: `doc_norm2_${Date.now()}`,
          templateId: 'resume-ats-professional',
          experienceCount: 3,
          bulletsPerExperience: 4,
          projectsCount: 2,
        }),
        expectedPages: 2,
      },
    ];

    const capturedNormalExports: Array<{
      label: string;
      expectedPages: number;
      payload: { documentId: string; templateId: string; doc: DocumentData };
    }> = [];

    for (const tc of normalCases) {
      const p = await browser.newPage();
      await p.evaluateOnNewDocument((docPayload: DocumentData) => {
        localStorage.setItem('genovadoc_documents_v1', JSON.stringify([docPayload]));
      }, tc.doc);
      await p.goto(`${origin}/builder`, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await p.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
        timeout: 20000,
      });
      await p.evaluate(() => document.fonts.ready);
      await sleep(300);

      const m = await getPreviewMetrics(p);
      assert.strictEqual(m.sheetCount, tc.expectedPages, `${tc.label}: unexpected sheet count`);
      assert.strictEqual(m.isOverfullAttr, false, `${tc.label}: must have isOverfull=false`);
      assert.strictEqual(m.bannerText, null, `${tc.label}: must not show warning banner`);

      exportPdfCallCount = 0;
      lastExportedPayload = null;
      await clickButtonByText(p, 'Download PDF');
      const startWait = Date.now();
      while (Date.now() - startWait < 10000 && !lastExportedPayload) {
        await sleep(100);
      }
      assert.strictEqual(exportPdfCallCount, 1, `${tc.label}: must export via /api/export-pdf`);
      assert.ok(lastExportedPayload, `${tc.label}: expected captured export payload`);
      capturedNormalExports.push({
        label: tc.label,
        expectedPages: tc.expectedPages,
        payload: lastExportedPayload,
      });
      await p.close();
      console.log(`✓ ${tc.label}: preview=${m.sheetCount}p, not blocked.`);
    }

    // Close preview browser BEFORE invoking real server Chromium PDF exporter (avoids 2 concurrent Chromium instances)
    await Promise.race([browser.close().catch(() => {}), sleep(2000)]);
    try {
      browser.process()?.kill('SIGKILL');
    } catch {}
    browser = null;

    // -----------------------------------------------------------------------
    // 4. Real server-side Chromium /api/export-pdf verification on shortened,
    //    normal 1-page, and normal 2-page resumes
    // -----------------------------------------------------------------------
    useRealPdfExporter = true;
    const realPdfChecks = [
      {
        label: 'Shortened resume (recovered from overfull)',
        expectedPages: shortenedMetrics.sheetCount,
        payload: shortenedExportPayload,
      },
      ...capturedNormalExports,
    ];

    for (const check of realPdfChecks) {
      const resp = await fetch(`${origin}/api/export-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(check.payload),
      });
      assert.strictEqual(resp.status, 200, `${check.label}: expected HTTP 200 from /api/export-pdf`);
      const pdfBuf = Buffer.from(await resp.arrayBuffer());
      assert.ok(pdfBuf.length > 1000, `${check.label}: expected non-empty real PDF`);
      const pdfPages = (await PDFDocument.load(pdfBuf)).getPageCount();
      assert.strictEqual(pdfPages, check.expectedPages, `${check.label}: PDF page count must equal preview`);
      console.log(`✓ Real /api/export-pdf verified for ${check.label}: ${pdfPages}p (${pdfBuf.length} bytes).`);
    }

    console.log('🎉 ALL RESUME 2-PAGE CAP REGRESSION TESTS PASSED!');
  } finally {
    if (browser) {
      await Promise.race([browser.close().catch(() => {}), sleep(2000)]);
      try {
        browser.process()?.kill('SIGKILL');
      } catch {}
    }
    await Promise.race([closeSharedPdfBrowser().catch(() => {}), sleep(2000)]);
    if (paidSessionId) {
      await db.deleteSessionData(paidSessionId).catch(() => {});
    }
    await Promise.race([vite.close().catch(() => {}), sleep(2000)]);
    server.closeAllConnections?.();
    await Promise.race([
      new Promise<void>((resolve) => server.close(() => resolve())),
      sleep(1000),
    ]);
    if (prevAppOrigin === undefined) {
      delete process.env.APP_ORIGIN;
    } else {
      process.env.APP_ORIGIN = prevAppOrigin;
    }
  }
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Resume 2-page cap regression test failed:', err);
    process.exit(1);
  });
