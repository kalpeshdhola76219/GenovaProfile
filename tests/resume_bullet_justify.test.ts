import assert from 'assert';
import fs from 'fs';
import http from 'http';
import crypto from 'crypto';
import express from 'express';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { createServer as createViteServer } from 'vite';
import { PDFDocument } from 'pdf-lib';
import { sampleResumeDocument } from '../src/data/sampleData';
import type { DocumentData } from '../src/types/document';
import { db } from '../server/db';
import { handleExportPdfRequest, closeSharedPdfBrowser } from '../server/pdfExporter';
import { getTemplatePriceINR } from '../src/config/templatesCatalog';

console.log('=== Resume Bullet Justification Preview & PDF Parity Verification ===\n');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TARGET_TEMPLATES: Array<{ id: string; label: string }> = [
  { id: 'resume-prem-international', label: 'International Global Lead' },
  { id: 'resume-monaco-sovereign', label: 'Monaco Sovereign Executive' },
  { id: 'resume-modern-corporate', label: 'Modern Corporate' },
  { id: 'resume-two-column', label: 'Modern Two Column' },
  { id: 'resume-prem-creative-lead', label: 'Creative Portfolio Director' },
];

function buildMultiLineBulletResume(templateId: string): DocumentData {
  const base = JSON.parse(JSON.stringify(sampleResumeDocument)) as DocumentData;
  return {
    ...base,
    id: `test_bullet_justify_${templateId}_${Date.now()}`,
    type: 'resume',
    title: `Bullet Justify Test (${templateId})`,
    templateId,
    customization: {
      ...base.customization,
      fontFamily: 'jakarta',
      fontSize: 'base',
      showPhoto: false,
    },
    summary:
      'Strategic technology and operations leader with 12+ years driving cross-regional transformation programs, global platform modernization, and measurable P&L performance across North America, Europe, and APAC markets.',
    experience: [
      {
        id: 'exp-bj-1',
        company: 'Meridian Global Technologies',
        jobTitle: 'Vice President, Global Delivery & Transformation',
        location: 'London, UK',
        startDate: '2021-01',
        endDate: 'Present',
        currentlyWorking: true,
        description: [
          '• Directed a cross-functional global transformation organization spanning 140 engineers, product managers, and regional delivery leads across five time zones, cutting enterprise release cycles by 42% while sustaining 99.98% platform uptime.',
          '• Architected a unified cloud governance and multi-region procurement program consolidating 18 legacy vendor contracts into a single strategic framework, generating $14.6M in verified annual run-rate savings.',
          '• Short single-line KPI bullet.',
        ].join('\n'),
        achievements:
          '• Awarded Executive Leadership Excellence Award for orchestrating the flagship European regulatory migration three months ahead of schedule without customer downtime.',
      },
      {
        id: 'exp-bj-2',
        company: 'Vanguard Enterprise Solutions',
        jobTitle: 'Senior Director, Product Operations',
        location: 'Singapore',
        startDate: '2017-06',
        endDate: '2020-12',
        currentlyWorking: false,
        description: [
          '• Spearheaded regional market entry across seven APAC jurisdictions by standardizing onboarding workflows, partner compliance checklists, and localized billing infrastructure for enterprise SaaS deployments.',
          '• Partnered closely with finance and commercial analytics teams to redesign tiered enterprise pricing models, lifting net dollar retention from 108% to 127% across strategic accounts.',
        ].join('\n'),
        achievements: '',
      },
    ],
    projects: [
      {
        id: 'proj-bj-1',
        name: 'Global Commerce Settlement Platform',
        role: 'Executive Sponsor',
        technologies: 'Kubernetes, Kafka, PostgreSQL, Terraform',
        link: 'meridian.example/settlement',
        description:
          'Led end-to-end redesign of multi-currency settlement pipelines processing over 1.8 million daily institutional transactions with automated reconciliation and real-time latency telemetry.',
      },
    ],
    certifications: [
      {
        id: 'cert-bj-1',
        name: 'AWS Certified Solutions Architect – Professional',
        issuer: 'Amazon Web Services',
        issueDate: '2023',
      },
      {
        id: 'cert-bj-2',
        name: 'Project Management Professional (PMP) Global Credential',
        issuer: 'Project Management Institute',
        issueDate: '2021',
      },
    ],
  };
}

interface BulletCheckSummary {
  pageCount: number;
  hasDocJustify: boolean;
  totalMainBullets: number;
  justifiedBullets: number;
  multiLineBulletsChecked: number;
  multiLineNonLastLinesFlush: boolean;
  maxMultiLineRightGapPx: number;
  shortBulletFound: boolean;
  shortBulletNotStretched: boolean;
  optOutCheckPassed: boolean;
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

async function inspectBulletsInPage(
  page: Page,
  rootSelector: string,
  checkOptOuts: boolean
): Promise<BulletCheckSummary> {
  return page.evaluate(
    (sel: string, runOptOuts: boolean) => {
      const root = document.querySelector(sel) as HTMLElement | null;
      if (!root) throw new Error(`Root selector not found: ${sel}`);

      const sheets = Array.from(root.querySelectorAll('.a4-page-sheet')).filter(
        (el) => !el.closest('[data-measure-container="true"]') && !el.closest('[aria-hidden="true"]')
      ) as HTMLElement[];

      const firstSheet = sheets[0];
      if (!firstSheet) throw new Error(`No visible .a4-page-sheet in ${sel}`);

      const hasDocJustify = Boolean(firstSheet.closest('.doc-justify') || root.closest('.doc-justify'));

      // Gather bullets on sheet 1 (visible copy) that are NOT inside opt-out containers
      const bulletSpans = Array.from(
        firstSheet.querySelectorAll('[data-bullet] > span:last-child')
      ) as HTMLElement[];

      let totalMainBullets = 0;
      let justifiedBullets = 0;
      let multiLineBulletsChecked = 0;
      let multiLineNonLastLinesFlush = true;
      let maxMultiLineRightGapPx = 0;
      let shortBulletFound = false;
      let shortBulletNotStretched = true;

      for (const span of bulletSpans) {
        if (
          span.closest('.no-justify') ||
          span.closest('.text-center') ||
          span.closest('.text-right')
        ) {
          continue;
        }
        totalMainBullets += 1;
        const cs = window.getComputedStyle(span);
        const isJustified = cs.textAlign === 'justify' && cs.textAlignLast === 'left';
        if (isJustified) {
          justifiedBullets += 1;
        }

        const spanRect = span.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(span);
        const rawRects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 1);

        // Group client rects into visual lines by vertical midpoint
        const lines: Array<{ top: number; left: number; right: number; width: number }> = [];
        for (const r of rawRects) {
          const midY = (r.top + r.bottom) / 2;
          const existing = lines.find((ln) => Math.abs(ln.top - midY) < Math.max(4, r.height * 0.5));
          if (existing) {
            existing.left = Math.min(existing.left, r.left);
            existing.right = Math.max(existing.right, r.right);
            existing.width = existing.right - existing.left;
          } else {
            lines.push({ top: midY, left: r.left, right: r.right, width: r.width });
          }
        }
        lines.sort((a, b) => a.top - b.top);

        const text = (span.textContent || '').trim();
        if (text.includes('Short single-line KPI bullet')) {
          shortBulletFound = true;
          // Single line must NOT be stretched across full width
          if (lines.length === 1 && spanRect.width > 0 && lines[0].width > spanRect.width * 0.85) {
            shortBulletNotStretched = false;
          }
        } else if (lines.length >= 2 && spanRect.width > 80) {
          multiLineBulletsChecked += 1;
          for (let i = 0; i < lines.length - 1; i++) {
            const gap = Math.max(0, spanRect.right - lines[i].right);
            if (gap > maxMultiLineRightGapPx) {
              maxMultiLineRightGapPx = Number(gap.toFixed(2));
            }
            if (gap > 3.5) {
              multiLineNonLastLinesFlush = false;
            }
          }
        }
      }

      let optOutCheckPassed = true;
      if (runOptOuts) {
        const host = firstSheet.closest('.doc-justify') as HTMLElement | null;
        if (!host) {
          optOutCheckPassed = false;
        } else {
          const probe = document.createElement('div');
          probe.style.position = 'fixed';
          probe.style.left = '-9999px';
          probe.style.width = '300px';
          probe.innerHTML = `
            <div class="no-justify"><div data-bullet="true"><span>•</span><span>Left opt-out bullet</span></div></div>
            <div class="text-center"><div data-bullet="true"><span>•</span><span>Center opt-out bullet</span></div></div>
            <div class="text-right"><div data-bullet="true"><span>•</span><span>Right opt-out bullet</span></div></div>
          `;
          host.appendChild(probe);
          const spans = Array.from(probe.querySelectorAll('[data-bullet] > span:last-child')) as HTMLElement[];
          const a0 = window.getComputedStyle(spans[0]);
          const a1 = window.getComputedStyle(spans[1]);
          const a2 = window.getComputedStyle(spans[2]);
          optOutCheckPassed =
            a0.textAlign === 'left' &&
            a1.textAlign === 'center' &&
            a1.textAlignLast === 'auto' &&
            a2.textAlign === 'right' &&
            a2.textAlignLast === 'auto';
          probe.remove();
        }
      }

      return {
        pageCount: sheets.length,
        hasDocJustify,
        totalMainBullets,
        justifiedBullets,
        multiLineBulletsChecked,
        multiLineNonLastLinesFlush,
        maxMultiLineRightGapPx,
        shortBulletFound,
        shortBulletNotStretched,
        optOutCheckPassed,
      };
    },
    rootSelector,
    checkOptOuts
  );
}

async function exportRealPdfPageCount(
  origin: string,
  guestSession: { id: string; sessionToken: string },
  doc: DocumentData
): Promise<{ pdfPageCount: number; headerPageCount: number; pdfBytesLen: number }> {
  await db.saveDocument({
    id: doc.id,
    guestSessionId: guestSession.id,
    templateId: doc.templateId,
    type: 'resume',
    title: doc.title,
    documentData: doc,
    status: 'paid',
  });
  await db.createOrder({
    cashfreeOrderId: `test_bj_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    documentId: doc.id,
    guestSessionId: guestSession.id,
    mobile: '9999999999',
    amount: Math.max(40, getTemplatePriceINR(doc.templateId)),
    currency: 'INR',
    status: 'paid',
    templateId: doc.templateId,
    documentTitle: doc.title,
  });

  const resp = await fetch(`${origin}/api/export-pdf`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-session-token': guestSession.sessionToken,
    },
    body: JSON.stringify({
      documentId: doc.id,
      templateId: doc.templateId,
      doc,
    }),
  });

  assert.strictEqual(
    resp.status,
    200,
    `[${doc.templateId}] Expected /api/export-pdf HTTP 200, got ${resp.status}: ${await resp.clone().text()}`
  );
  const bytes = Buffer.from(await resp.arrayBuffer());
  const pdfDoc = await PDFDocument.load(bytes);
  return {
    pdfPageCount: pdfDoc.getPageCount(),
    headerPageCount: Number(resp.headers.get('x-pdf-page-count') || '0'),
    pdfBytesLen: bytes.length,
  };
}

async function main(): Promise<void> {
  const prevAppOrigin = process.env.APP_ORIGIN;
  const app = express();
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as any).rawBody = buf;
      },
    })
  );
  app.post('/api/export-pdf', (req, res) => {
    void handleExportPdfRequest(req, res);
  });

  const server = http.createServer(app);
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: false, ws: false, cors: true, allowedHosts: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object', 'Failed to bind ephemeral server');
  const origin = `http://127.0.0.1:${addr.port}`;
  process.env.APP_ORIGIN = origin;

  const browser = await launchBrowser();
  const guestSession = await db.createGuestSession();

  try {
    for (let idx = 0; idx < TARGET_TEMPLATES.length; idx++) {
      const tpl = TARGET_TEMPLATES[idx];
      const doc = buildMultiLineBulletResume(tpl.id);

      // 1. Inspect Builder Preview
      const previewPage = await browser.newPage();
      await previewPage.evaluateOnNewDocument((docPayload: DocumentData) => {
        localStorage.setItem('genovadoc_documents_v1', JSON.stringify([docPayload]));
      }, doc);
      await previewPage.goto(`${origin}/builder`, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await previewPage.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
        timeout: 20000,
      });
      await previewPage.evaluate(() => document.fonts.ready);
      await sleep(250);

      const previewRes = await inspectBulletsInPage(previewPage, '#document-preview-root', idx === 0);
      await previewPage.close();

      // 2. Inspect /print-export under print media (exact DOM printed to PDF)
      const printPage = await browser.newPage();
      await printPage.evaluateOnNewDocument((docPayload: DocumentData) => {
        (window as any).__EXPORT_DOC__ = docPayload;
        (window as any).__EXPORT_PAID__ = true;
      }, doc);
      await printPage.goto(`${origin}/print-export`, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await printPage.waitForFunction(
        () => Boolean((window as any).__EXPORT_READY__ || (window as any).__EXPORT_ERROR__),
        { timeout: 25000 }
      );
      const exportErr = await printPage.evaluate(() => (window as any).__EXPORT_ERROR__ || null);
      assert.strictEqual(exportErr, null, `[${tpl.id}] /print-export error: ${exportErr}`);

      const printRes = await inspectBulletsInPage(printPage, '#print-export-root', idx === 0);
      await printPage.emulateMediaType('print');
      const printMediaJustified = await printPage.evaluate(() => {
        const root = document.getElementById('print-export-root');
        if (!root) return false;
        const firstSheet = Array.from(root.querySelectorAll('.a4-page-sheet')).find(
          (el) => !el.closest('[data-measure-container="true"]') && !el.closest('[aria-hidden="true"]')
        );
        if (!firstSheet) return false;
        const spans = Array.from(firstSheet.querySelectorAll('[data-bullet] > span:last-child')).filter(
          (s) => !s.closest('.no-justify') && !s.closest('.text-center') && !s.closest('.text-right')
        );
        return (
          spans.length > 0 &&
          spans.every((s) => {
            const cs = window.getComputedStyle(s);
            return cs.textAlign === 'justify' && cs.textAlignLast === 'left';
          })
        );
      });
      assert.strictEqual(printMediaJustified, true, `[${tpl.id}] Bullets must stay justified under @media print`);
      await printPage.close();

      // 3. Export real PDF via /api/export-pdf
      const pdfInfo = await exportRealPdfPageCount(origin, guestSession, doc);

      // Assertions
      assert.strictEqual(previewRes.hasDocJustify, true, `[${tpl.id}] Preview must have .doc-justify`);
      assert.strictEqual(printRes.hasDocJustify, true, `[${tpl.id}] /print-export must have .doc-justify`);
      assert.ok(previewRes.totalMainBullets >= 5, `[${tpl.id}] Expected >= 5 bullets in preview`);
      assert.strictEqual(
        previewRes.justifiedBullets,
        previewRes.totalMainBullets,
        `[${tpl.id}] All preview bullets must be justified (${previewRes.justifiedBullets}/${previewRes.totalMainBullets})`
      );
      assert.strictEqual(
        printRes.justifiedBullets,
        printRes.totalMainBullets,
        `[${tpl.id}] All /print-export bullets must be justified (${printRes.justifiedBullets}/${printRes.totalMainBullets})`
      );
      assert.ok(
        previewRes.multiLineBulletsChecked >= 4,
        `[${tpl.id}] Expected >= 4 multi-line bullets in preview`
      );
      assert.strictEqual(
        previewRes.multiLineNonLastLinesFlush,
        true,
        `[${tpl.id}] Preview multi-line bullets not flush right (max gap=${previewRes.maxMultiLineRightGapPx}px)`
      );
      assert.strictEqual(
        printRes.multiLineNonLastLinesFlush,
        true,
        `[${tpl.id}] /print-export multi-line bullets not flush right (max gap=${printRes.maxMultiLineRightGapPx}px)`
      );
      assert.strictEqual(previewRes.shortBulletFound, true, `[${tpl.id}] Short bullet missing in preview`);
      assert.strictEqual(
        previewRes.shortBulletNotStretched,
        true,
        `[${tpl.id}] Short single-line bullet was stretched in preview`
      );
      assert.strictEqual(
        printRes.shortBulletNotStretched,
        true,
        `[${tpl.id}] Short single-line bullet was stretched in /print-export`
      );
      if (idx === 0) {
        assert.strictEqual(previewRes.optOutCheckPassed, true, 'Opt-outs (.no-justify/.text-center/.text-right) failed in preview');
        assert.strictEqual(printRes.optOutCheckPassed, true, 'Opt-outs (.no-justify/.text-center/.text-right) failed in /print-export');
      }
      assert.strictEqual(
        pdfInfo.pdfPageCount,
        previewRes.pageCount,
        `[${tpl.id}] PDF page count (${pdfInfo.pdfPageCount}) != preview page count (${previewRes.pageCount})`
      );
      assert.strictEqual(
        printRes.pageCount,
        previewRes.pageCount,
        `[${tpl.id}] /print-export page count (${printRes.pageCount}) != preview page count (${previewRes.pageCount})`
      );

      console.log(
        `✓ ${tpl.label} (${tpl.id}): preview=${previewRes.pageCount}p, print-export=${printRes.pageCount}p, pdf=${pdfInfo.pdfPageCount}p (${Math.round(pdfInfo.pdfBytesLen / 1024)}KB) | bullets justified: preview ${previewRes.justifiedBullets}/${previewRes.totalMainBullets} (maxGap=${previewRes.maxMultiLineRightGapPx}px), print/PDF ${printRes.justifiedBullets}/${printRes.totalMainBullets} (maxGap=${printRes.maxMultiLineRightGapPx}px) | shortBulletUnstretched=YES`
      );
    }

    console.log('\n🎉 ALL 5 RESUME BULLET JUSTIFICATION & PDF PARITY CHECKS PASSED!');
  } finally {
    await db.deleteSessionData(guestSession.id).catch(() => {});
    await closeSharedPdfBrowser().catch(() => {});
    await browser.close().catch(() => {});
    await vite.close().catch(() => {});
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevAppOrigin === undefined) {
      delete process.env.APP_ORIGIN;
    } else {
      process.env.APP_ORIGIN = prevAppOrigin;
    }
  }
}

main().catch((err) => {
  console.error('❌ Resume bullet justification test failed:', err);
  process.exit(1);
});
