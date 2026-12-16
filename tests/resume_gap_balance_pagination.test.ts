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
import {
  EXPORT_A4_HEIGHT_PX,
  EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX,
} from '../src/services/paginationEngine';

const RESUME_PAGE_BOTTOM_LIMIT = EXPORT_A4_HEIGHT_PX - EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX;

console.log('=== Resume Section Split & Non-Last Page Gap Balancing Test Suite ===\n');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const PARITY_TEMPLATES: Array<{ id: string; label: string }> = [
  { id: 'resume-ats-professional', label: 'ATS Professional' },
  { id: 'resume-finance', label: 'Finance Professional' },
  { id: 'resume-executive', label: 'Executive' },
  { id: 'resume-prem-consultant', label: 'Global Strategy Consultant' },
  { id: 'resume-clean', label: 'Clean Grid' },
];

/**
 * Case (a): Global Strategy Consultant where Key Client Engagements (2 entries, .avoid-break)
 * does NOT fit completely on page 1:
 *   - Old behavior (isResume: false): whole Key Client Engagements moves to page 2, leaving ~270px blank on page 1.
 *   - New behavior (isResume: true): heading + entry 1 stay on page 1, entry 2 moves to page 2, no orphan heading.
 */
function buildConsultantSectionSplitResume(templateId = 'resume-prem-consultant'): DocumentData {
  const base = JSON.parse(JSON.stringify(sampleResumeDocument)) as DocumentData;
  return {
    ...base,
    id: `test_gap_split_${templateId}_${Date.now()}`,
    type: 'resume',
    title: 'Global Strategy Consultant Split Case',
    templateId,
    customization: {
      ...base.customization,
      fontFamily: 'jakarta',
      fontSize: 'base',
      headingSize: 'lg',
      lineHeight: 'normal',
      margins: 'normal',
      sectionSpacing: 'normal',
      showPhoto: false,
    },
    personal: {
      ...base.personal,
      fullName: 'Ananya Deshmukh',
      professionalTitle: 'Principal Management & Strategy Consultant',
    },
    summary:
      'Principal Strategy Consultant with 10+ years advising Fortune 500 executives on enterprise transformation, operating model redesign, post-merger integration, commercial pricing strategy, and multi-market expansion across SaaS, financial services, and industrial verticals.',
    experience: [
      {
        id: 'exp-sp-1',
        company: 'Bain & Horizon Advisory Group',
        jobTitle: 'Engagement Manager, Corporate Strategy',
        location: 'Mumbai, India',
        startDate: '2021-04',
        endDate: 'Present',
        currentlyWorking: true,
        description: [
          '• Directed a 14-consultant transformation program for a $4.2B industrial conglomerate, unlocking $145M in recurring EBITDA improvement across procurement, plant utilization, and SKU rationalization.',
          '• Designed and operationalized a multi-tier commercial pricing architecture across 9 APAC markets, lifting net realized gross margin by 340 bps within two quarters of rollout.',
          '• Partnered directly with C-suite and board audit committees to structure a $680M cross-border carve-out, sequencing TSA milestones and Day-1 operating readiness across 18 legal entities.',
          '• Spearheaded global supply-chain footprint optimization across 6 manufacturing hubs, reducing working capital cycle by 19 days and delivering $34M in annual logistics savings.',
        ].join('\n'),
        achievements: '',
      },
      {
        id: 'exp-sp-2',
        company: 'Apex Strategic Partners',
        jobTitle: 'Senior Associate Consultant',
        location: 'Bengaluru, India',
        startDate: '2018-06',
        endDate: '2021-03',
        currentlyWorking: false,
        description: [
          '• Led commercial due diligence across 11 private equity buyout evaluations totaling $2.1B in enterprise value, building bottom-up TAM/SAM models and competitive win-loss diagnostics.',
          '• Restructured enterprise B2B sales coverage and channel incentive tiers for a pan-India fintech lender, accelerating enterprise net dollar retention from 106% to 124% year-over-year.',
          '• Built automated executive KPI governance cadences and zero-based SG&A cost baselines eliminating $28M in non-productive vendor spend across regional operating units.',
          '• Advised regional telecom leadership on 5G enterprise monetization tiers, designing bundled SLA packages that captured 14% incremental enterprise market share in 12 months.',
        ].join('\n'),
        achievements: '',
      },
    ],
    education: [
      {
        id: 'edu-sp-1',
        degree: 'MBA in Strategy & Finance',
        institute: 'Indian Institute of Management, Ahmedabad',
        location: 'Ahmedabad',
        startYear: '2016',
        endYear: '2018',
        score: 'Dean List • Top 5%',
      },
      {
        id: 'edu-sp-2',
        degree: 'B.Tech in Industrial Engineering',
        institute: 'Indian Institute of Technology, Delhi',
        location: 'New Delhi',
        startYear: '2012',
        endYear: '2016',
        score: '9.1 / 10 CGPA',
      },
    ],
    projects: [
      {
        id: 'proj-sp-1',
        name: 'Enterprise Post-Merger Value Capture Office',
        role: 'Program Architect',
        technologies: 'SAP S/4HANA, Anaplan, PowerBI, SQL',
        link: '',
        description:
          'Established a weekly synergy tracking war room coordinating 22 workstreams across finance, supply chain, and IT integration across 4 operating regions.',
      },
      {
        id: 'proj-sp-2',
        name: 'APAC Commercial Pricing Diagnostic Engine',
        role: 'Workstream Lead',
        technologies: 'Python, Snowflake, Tableau',
        link: '',
        description:
          'Built customer-level margin waterfall analytics identifying discounting leakage across 3,400 enterprise contracts, automating executive rebate governance, and standardizing quarterly price-realization reviews across all regional commercial teams.',
      },
    ],
    skills: [
      { id: 'sk-1', name: 'Corporate Strategy', category: 'technical' },
      { id: 'sk-2', name: 'M&A Due Diligence', category: 'technical' },
      { id: 'sk-3', name: 'Post-Merger Integration', category: 'technical' },
      { id: 'sk-4', name: 'Pricing Architecture', category: 'technical' },
      { id: 'sk-5', name: 'Operating Model Design', category: 'technical' },
      { id: 'sk-6', name: 'EBITDA Turnaround', category: 'technical' },
      { id: 'sk-7', name: 'Financial Modeling', category: 'technical' },
      { id: 'sk-8', name: 'Board Advisory', category: 'technical' },
      { id: 'sk-9', name: 'Go-To-Market Strategy', category: 'technical' },
      { id: 'sk-10', name: 'Capital Allocation', category: 'technical' },
    ],
    certifications: [
      {
        id: 'cert-sp-1',
        name: 'Chartered Financial Analyst (CFA)',
        issuer: 'CFA Institute',
        issueDate: '2020',
      },
      {
        id: 'cert-sp-2',
        name: 'Certified Management Consultant (CMC)',
        issuer: 'ICMCI Global',
        issueDate: '2022',
      },
    ],
    achievements: [],
    customSections: [
      {
        id: 'sec-lang-1',
        title: 'Languages',
        type: 'key-value',
        items: [{ id: 'lang-1', key: 'English', value: 'Fluent (Native Proficiency)' }],
        content: '',
      },
    ],
  };
}

/**
 * Case (b): Reduced content where the 2-column row (Functional Competencies | Certifications)
 * cannot fit on page 1, leaving a leftover blank gap (~200px) that gets balanced within caps.
 */
function buildLeftoverGapResume(templateId = 'resume-prem-consultant'): DocumentData {
  const doc = buildConsultantSectionSplitResume(templateId);
  doc.id = `test_gap_leftover_${templateId}_${Date.now()}`;
  doc.title = 'Global Strategy Consultant Leftover Gap Case';
  // 3 bullets in exp2 + 1 project so Key Client Engagements fits on P1 and the 2-col row moves to P2
  doc.experience[1].description = (doc.experience[1].description || '').split('\n').slice(0, 3).join('\n');
  doc.projects = [doc.projects[0]];
  return doc;
}

/**
 * Case (c): Multi-page resume that spans 2 pages across ALL 6 templates
 * (ATS Professional, Finance Professional, Classic, Executive, Global Strategy Consultant, Clean Grid).
 */
function buildTwoPageParityResume(templateId: string): DocumentData {
  const doc = buildConsultantSectionSplitResume(templateId);
  doc.id = `test_parity_${templateId}_${Date.now()}`;
  doc.title = `Two-Page Parity Resume (${templateId})`;
  doc.experience.push({
    id: 'exp-sp-3',
    company: 'Meridian Growth Advisory',
    jobTitle: 'Business Analyst, Strategy Practice',
    location: 'New Delhi, India',
    startDate: '2016-05',
    endDate: '2018-05',
    currentlyWorking: false,
    description: [
      '• Built market-sizing and cohort retention models for 6 enterprise software engagements across North America and India, supporting Series C and buyout investment theses.',
      '• Conducted pricing elasticity surveys and channel partner interviews across 180 distributors, informing a revised regional rebate schedule that lifted partner throughput by 22%.',
      '• Prepared board-ready financial benchmarks and sensitivity analyses covering unit economics, CAC payback, and working capital efficiency.',
    ].join('\n'),
    achievements: '',
  });
  return doc;
}

/**
 * Case (d): Clean 1-page resume that must remain completely untouched.
 */
function buildOnePageResume(templateId = 'resume-prem-consultant'): DocumentData {
  const base = JSON.parse(JSON.stringify(sampleResumeDocument)) as DocumentData;
  return {
    ...base,
    id: `test_onepage_${templateId}_${Date.now()}`,
    type: 'resume',
    title: 'Single Page Resume',
    templateId,
    customization: {
      ...base.customization,
      fontFamily: 'jakarta',
      fontSize: 'base',
      showPhoto: false,
    },
    experience: [base.experience[0]],
    education: [base.education[0]],
    projects: [],
    certifications: [],
    customSections: [],
  };
}

interface PageLayoutSnapshot {
  pageCount: number;
  bottomBlanks: number[];
  contentBottomOffsets: number[];
  sections: Array<{ title: string; page: number; top: number; bottom: number }>;
  entries: Array<{ text: string; page: number; top: number; bottom: number }>;
  spacerCount: number;
  spacerSummary: Array<{ elementIndex: number; marginTopPx: number }>;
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

async function inspectBuilderPreviewWithBeforeAfter(
  page: Page,
  origin: string,
  doc: DocumentData
): Promise<{ before: PageLayoutSnapshot; after: PageLayoutSnapshot }> {
  await page.evaluateOnNewDocument((docPayload: DocumentData) => {
    localStorage.setItem('genovadoc_documents_v1', JSON.stringify([docPayload]));
  }, doc);

  await page.goto(`${origin}/builder`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
    timeout: 20000,
  });
  await page.evaluate(() => document.fonts.ready);
  await sleep(300);

  return page.evaluate(async () => {
    const PAGE_HEIGHT = 1123;
    const enginePath: string = '/src/services/paginationEngine.ts';
    const engine = await import(/* @vite-ignore */ enginePath);

    const previewRoot = document.getElementById('document-preview-root');
    if (!previewRoot) throw new Error('#document-preview-root missing');

    const sheets = Array.from(previewRoot.querySelectorAll('.a4-page-sheet')).filter(
      (el) => !el.closest('[data-measure-container="true"]')
    );
    const visibleFlow =
      (sheets[0].querySelector('.document-page-sheet') as HTMLElement | null) ||
      (sheets[0] as HTMLElement);

    const measureContainer = previewRoot.querySelector('[data-measure-container="true"]') as HTMLElement | null;
    const measureFlow = measureContainer
      ? ((measureContainer.querySelector('.document-page-sheet') as HTMLElement | null) || measureContainer)
      : visibleFlow;

    const beforeRes = engine.layoutPaginatedDocument(measureFlow, {
      pageHeight: 1123,
      topPadding: 36,
      bottomPadding: engine.EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX,
      applySpacers: true,
      isResume: false,
    });

    const snapshots: PageLayoutSnapshot[] = [];
    const jobs: Array<{
      flowRoot: HTMLElement;
      pageCount: number;
      spacers: Array<{ elementIndex: number; marginTopPx: number }>;
      runAfterBeforeSnap?: boolean;
    }> = [
      {
        flowRoot: measureFlow,
        pageCount: beforeRes.pageCount,
        spacers: beforeRes.spacers || [],
        runAfterBeforeSnap: true,
      },
      {
        flowRoot: visibleFlow,
        pageCount: sheets.length,
        spacers: [],
      },
    ];

    for (let j = 0; j < jobs.length; j++) {
      const job = jobs[j];
      const flowRoot = job.flowRoot;
      const pageCount = job.pageCount;
      const rootTop = flowRoot.getBoundingClientRect().top;
      const rootWidth = flowRoot.offsetWidth || flowRoot.getBoundingClientRect().width;
      const scale = rootWidth > 0 ? flowRoot.getBoundingClientRect().width / rootWidth : 1;

      const pageBottomMax = Array.from({ length: pageCount }, () => 0);
      const leafEls = Array.from(
        flowRoot.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, img')
      ) as HTMLElement[];
      for (const el of leafEls) {
        const isLeaf =
          (el.children.length === 0 && (el.textContent || '').trim().length > 0) ||
          el.tagName === 'IMG';
        if (!isLeaf) continue;
        const r = el.getBoundingClientRect();
        const top = Math.round((r.top - rootTop) / scale);
        const bottom = Math.round((r.bottom - rootTop) / scale);
        if (bottom <= top) continue;
        const pIdx = Math.min(pageCount - 1, Math.max(0, Math.floor(Math.max(0, top) / PAGE_HEIGHT)));
        const relBottom = Math.min(PAGE_HEIGHT, Math.max(0, bottom - pIdx * PAGE_HEIGHT));
        if (relBottom > pageBottomMax[pIdx]) {
          pageBottomMax[pIdx] = relBottom;
        }
      }

      const sections = Array.from(flowRoot.querySelectorAll('h2')).map((h) => {
        const el = h as HTMLElement;
        const r = el.getBoundingClientRect();
        const top = Math.round((r.top - rootTop) / scale);
        const bottom = Math.round((r.bottom - rootTop) / scale);
        return {
          title: (el.textContent || '').trim(),
          page: Math.floor(Math.max(0, top) / PAGE_HEIGHT) + 1,
          top,
          bottom,
        };
      });

      const entries = Array.from(flowRoot.querySelectorAll('[data-entry]')).map((e) => {
        const el = e as HTMLElement;
        const r = el.getBoundingClientRect();
        const top = Math.round((r.top - rootTop) / scale);
        const bottom = Math.round((r.bottom - rootTop) / scale);
        return {
          text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48),
          page: Math.floor(Math.max(0, top) / PAGE_HEIGHT) + 1,
          top,
          bottom,
        };
      });

      let spacers = job.spacers;
      if (job.runAfterBeforeSnap) {
        const afterRes = engine.layoutPaginatedDocument(measureFlow, {
          pageHeight: 1123,
          topPadding: 36,
          bottomPadding: engine.EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX,
          applySpacers: true,
          documentType: 'resume',
          isResume: true,
        });
        jobs[1].spacers = afterRes.spacers || [];
      } else {
        spacers = job.spacers;
      }

      snapshots.push({
        pageCount,
        contentBottomOffsets: pageBottomMax,
        bottomBlanks: pageBottomMax.map((b) => Math.max(0, PAGE_HEIGHT - b)),
        sections,
        entries,
        spacerCount: spacers.length,
        spacerSummary: spacers,
      });
    }

    return { before: snapshots[0], after: snapshots[1] };
  });
}

async function inspectPrintExportRoute(
  page: Page,
  origin: string,
  doc: DocumentData
): Promise<PageLayoutSnapshot> {
  await page.evaluateOnNewDocument((docPayload: DocumentData) => {
    (window as any).__EXPORT_DOC__ = docPayload;
  }, doc);

  await page.goto(`${origin}/print-export`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForFunction(
    () => Boolean((window as any).__EXPORT_READY__ || (window as any).__EXPORT_ERROR__),
    { timeout: 25000 }
  );
  const exportErr = await page.evaluate(() => (window as any).__EXPORT_ERROR__ || null);
  assert.strictEqual(exportErr, null, `/print-export reported error: ${exportErr}`);

  return page.evaluate(() => {
    const PAGE_HEIGHT = 1123;
    const root = document.getElementById('print-export-root');
    if (!root) throw new Error('#print-export-root missing');

    const sheets = Array.from(root.querySelectorAll('.a4-page-sheet')).filter(
      (el) => !el.closest('[data-measure-container="true"]') && !el.closest('[aria-hidden="true"]')
    );
    const firstFlow =
      (sheets[0].querySelector('.document-page-sheet') as HTMLElement | null) ||
      (sheets[0] as HTMLElement);
    const rootTop = firstFlow.getBoundingClientRect().top;
    const rootWidth = firstFlow.offsetWidth || firstFlow.getBoundingClientRect().width;
    const scale = rootWidth > 0 ? firstFlow.getBoundingClientRect().width / rootWidth : 1;

    const pageBottomMax = Array.from({ length: sheets.length }, () => 0);
    const leafEls = Array.from(
      firstFlow.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, img')
    ) as HTMLElement[];
    for (const el of leafEls) {
      const isLeaf =
        (el.children.length === 0 && (el.textContent || '').trim().length > 0) ||
        el.tagName === 'IMG';
      if (!isLeaf) continue;
      const r = el.getBoundingClientRect();
      const top = Math.round((r.top - rootTop) / scale);
      const bottom = Math.round((r.bottom - rootTop) / scale);
      if (bottom <= top) continue;
      const pIdx = Math.min(sheets.length - 1, Math.max(0, Math.floor(Math.max(0, top) / PAGE_HEIGHT)));
      const relBottom = Math.min(PAGE_HEIGHT, Math.max(0, bottom - pIdx * PAGE_HEIGHT));
      if (relBottom > pageBottomMax[pIdx]) {
        pageBottomMax[pIdx] = relBottom;
      }
    }

    const sections = Array.from(firstFlow.querySelectorAll('h2')).map((h) => {
      const el = h as HTMLElement;
      const r = el.getBoundingClientRect();
      const top = Math.round((r.top - rootTop) / scale);
      const bottom = Math.round((r.bottom - rootTop) / scale);
      return {
        title: (el.textContent || '').trim(),
        page: Math.floor(Math.max(0, top) / PAGE_HEIGHT) + 1,
        top,
        bottom,
      };
    });

    const entries = Array.from(firstFlow.querySelectorAll('[data-entry]')).map((e) => {
      const el = e as HTMLElement;
      const r = el.getBoundingClientRect();
      const top = Math.round((r.top - rootTop) / scale);
      const bottom = Math.round((r.bottom - rootTop) / scale);
      return {
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48),
        page: Math.floor(Math.max(0, top) / PAGE_HEIGHT) + 1,
        top,
        bottom,
      };
    });

    return {
      pageCount: sheets.length,
      contentBottomOffsets: pageBottomMax,
      bottomBlanks: pageBottomMax.map((b) => Math.max(0, PAGE_HEIGHT - b)),
      sections,
      entries,
      spacerCount: firstFlow.querySelectorAll('[data-pagination-spacer]').length,
      spacerSummary: [],
    };
  });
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
    cashfreeOrderId: `test_ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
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
  assert.ok(
    (resp.headers.get('content-type') || '').includes('application/pdf'),
    `[${doc.templateId}] Expected application/pdf response`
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
    // -----------------------------------------------------------------------
    // TEST (a): Global Strategy Consultant section split between entries
    // -----------------------------------------------------------------------
    {
      const splitDoc = buildConsultantSectionSplitResume('resume-prem-consultant');
      const page = await browser.newPage();
      const { before, after } = await inspectBuilderPreviewWithBeforeAfter(page, origin, splitDoc);
      await page.close();

      const beforeKceHeading = before.sections.find((s) => /Key Client Engagements/i.test(s.title));
      const afterKceHeading = after.sections.find((s) => /Key Client Engagements/i.test(s.title));
      const beforeProj1 = before.entries.find((e) => /Enterprise Post-Merger/i.test(e.text));
      const beforeProj2 = before.entries.find((e) => /APAC Commercial Pricing/i.test(e.text));
      const afterProj1 = after.entries.find((e) => /Enterprise Post-Merger/i.test(e.text));
      const afterProj2 = after.entries.find((e) => /APAC Commercial Pricing/i.test(e.text));

      assert.ok(beforeKceHeading && afterKceHeading, 'Key Client Engagements heading must exist');
      assert.ok(beforeProj1 && beforeProj2 && afterProj1 && afterProj2, 'Both Key Client Engagements entries must exist');

      // Confirm fixture reproduces the bug BEFORE: whole section pushed to page 2 with large page 1 blank
      assert.strictEqual(
        beforeKceHeading.page,
        2,
        `Fixture must reproduce whole section moving to P2 before fix (got P${beforeKceHeading.page})`
      );
      // Without automatic spacing stretch, splitting Key Client Engagements between Entry 1 and Entry 2
      // must still strictly reduce Page 1 blank compared to moving the whole section to Page 2.
      assert.ok(
        after.bottomBlanks[0] < before.bottomBlanks[0],
        `Expected section split to shrink P1 blank vs whole-section push (before=${before.bottomBlanks[0]}px, after=${after.bottomBlanks[0]}px)`
      );

      // Verify AFTER fix: heading + entry 1 stay on P1, entry 2 moves to P2, no orphan heading, no overflow
      assert.strictEqual(after.pageCount, 2, 'Split case must stay 2 pages');
      assert.strictEqual(
        afterKceHeading.page,
        1,
        `Key Client Engagements heading must stay on P1 (got P${afterKceHeading.page})`
      );
      assert.strictEqual(
        afterProj1.page,
        1,
        `First Key Client Engagement entry must stay on P1 with heading (got P${afterProj1.page})`
      );
      assert.strictEqual(
        afterProj2.page,
        2,
        `Second Key Client Engagement entry must move to P2 (got P${afterProj2.page})`
      );
      // With tighter 2px bullet / 6px education gaps, 2-page spacing boost fills Page 1 up to
      // PaginatedDocumentPreview's baselineP1BottomLimit (EXPORT_A4_HEIGHT_PX - EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX + 2 = 1101px).
      assert.ok(
        afterProj1.bottom <= RESUME_PAGE_BOTTOM_LIMIT + 2,
        `First entry on P1 must not overflow bottom margin + 2px boost tolerance (bottom=${afterProj1.bottom}px > ${RESUME_PAGE_BOTTOM_LIMIT + 2}px)`
      );
      assert.ok(
        after.contentBottomOffsets[0] <= RESUME_PAGE_BOTTOM_LIMIT + 2,
        `P1 content bottom must not overflow ${EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX}px bottom margin + 2px boost tolerance (got ${after.contentBottomOffsets[0]}px)`
      );

      console.log('✓ TEST (a) Global Strategy Consultant Section Split Between Entries:');
      console.log(`    Pages: before=${before.pageCount}, after=${after.pageCount}`);
      console.log(`    Key Client Engagements heading: before=P${beforeKceHeading.page}, after=P${afterKceHeading.page}`);
      console.log(`    Entry 1: before=P${beforeProj1.page}, after=P${afterProj1.page} (y=${afterProj1.top}..${afterProj1.bottom}px)`);
      console.log(`    Entry 2: before=P${beforeProj2.page}, after=P${afterProj2.page} (y=${afterProj2.top}..${afterProj2.bottom}px)`);
      console.log(`    Bottom blank px per page: before=[${before.bottomBlanks.join(', ')}], after=[${after.bottomBlanks.join(', ')}]`);
    }

    // -----------------------------------------------------------------------
    // TEST (b): Leftover gap case (2-col Competencies|Certifications moves to P2)
    // -----------------------------------------------------------------------
    {
      const gapDoc = buildLeftoverGapResume('resume-prem-consultant');
      const page = await browser.newPage();
      const { before, after } = await inspectBuilderPreviewWithBeforeAfter(page, origin, gapDoc);
      await page.close();

      const compBefore = before.sections.find((s) => /Functional Competencies/i.test(s.title));
      const certBefore = before.sections.find((s) => /Certifications/i.test(s.title));
      const compAfter = after.sections.find((s) => /Functional Competencies/i.test(s.title));
      const certAfter = after.sections.find((s) => /Certifications/i.test(s.title));

      assert.ok(compBefore && certBefore && compAfter && certAfter, '2-col headings must exist');
      assert.strictEqual(compAfter.page, 2, 'Competencies 2-col row must stay on P2');
      assert.strictEqual(certAfter.page, 2, 'Certifications 2-col row must stay on P2');
      assert.strictEqual(compAfter.top, certAfter.top, '2-col row columns must stay aligned');

      // On 2-page resumes with a large Page 1 leftover blank (>70px), subtle equal Page 1 heading-only
      // balance (+1..6px max per heading, 0px on entries/bullets) gently trims the blank without
      // aggressive stretching, keeping bottom margin and Page 2 completely intact.
      assert.strictEqual(before.pageCount, 2, 'Leftover gap case must be 2 pages before');
      assert.strictEqual(after.pageCount, 2, 'Leftover gap case must remain 2 pages after');
      assert.ok(
        after.bottomBlanks[0] < before.bottomBlanks[0],
        `P1 heading-only balance should gently reduce large leftover blank (before=${before.bottomBlanks[0]}px, after=${after.bottomBlanks[0]}px)`
      );
      assert.ok(
        before.bottomBlanks[0] - after.bottomBlanks[0] <= 30,
        `P1 heading-only balance must stay subtle (delta=${before.bottomBlanks[0] - after.bottomBlanks[0]}px > 30px)`
      );
      assert.ok(
        after.contentBottomOffsets[0] <= RESUME_PAGE_BOTTOM_LIMIT,
        `P1 content must not overflow bottom margin (contentBottom=${after.contentBottomOffsets[0]}px > ${RESUME_PAGE_BOTTOM_LIMIT}px)`
      );
      assert.ok(
        Math.abs(after.bottomBlanks[1] - before.bottomBlanks[1]) <= 2,
        `Last page must remain untouched (before=${before.bottomBlanks[1]}px, after=${after.bottomBlanks[1]}px)`
      );

      console.log('\n✓ TEST (b) Leftover Gap Subtle Heading-Only Balance (Page 1 Multi-Page Only):');
      console.log(`    Pages: before=${before.pageCount}, after=${after.pageCount}`);
      console.log(`    2-col row (Competencies | Certifications): P${compAfter.page} (aligned y=${compAfter.top}px)`);
      console.log(`    Bottom blank px per page: before=[${before.bottomBlanks.join(', ')}], after=[${after.bottomBlanks.join(', ')}]`);
    }

    // -----------------------------------------------------------------------
    // TEST (c): Preview vs /print-export vs /api/export-pdf parity across all 6 templates
    // -----------------------------------------------------------------------
    console.log('\n✓ TEST (c) Preview vs PDF (/api/export-pdf) Parity Across 6 Templates:');
    for (const tpl of PARITY_TEMPLATES) {
      const parityDoc = buildTwoPageParityResume(tpl.id);

      const previewPage = await browser.newPage();
      const { before, after: previewSnap } = await inspectBuilderPreviewWithBeforeAfter(
        previewPage,
        origin,
        parityDoc
      );
      await previewPage.close();

      const printPage = await browser.newPage();
      const printSnap = await inspectPrintExportRoute(printPage, origin, parityDoc);
      await printPage.close();

      const pdfInfo = await exportRealPdfPageCount(origin, guestSession, parityDoc);

      assert.strictEqual(
        pdfInfo.pdfPageCount,
        previewSnap.pageCount,
        `[${tpl.id}] PDF pages (${pdfInfo.pdfPageCount}) must equal preview pages (${previewSnap.pageCount})`
      );
      assert.strictEqual(
        pdfInfo.headerPageCount,
        pdfInfo.pdfPageCount,
        `[${tpl.id}] X-PDF-Page-Count must equal PDF page count`
      );
      assert.strictEqual(
        printSnap.pageCount,
        previewSnap.pageCount,
        `[${tpl.id}] /print-export pages (${printSnap.pageCount}) must equal preview pages (${previewSnap.pageCount})`
      );

      // Compare every section start page between Preview and /print-export (which Chromium prints to PDF)
      assert.strictEqual(
        printSnap.sections.length,
        previewSnap.sections.length,
        `[${tpl.id}] Section count mismatch between preview and /print-export`
      );
      for (let si = 0; si < previewSnap.sections.length; si++) {
        assert.strictEqual(
          printSnap.sections[si].title,
          previewSnap.sections[si].title,
          `[${tpl.id}] Section #${si} title mismatch`
        );
        assert.strictEqual(
          printSnap.sections[si].page,
          previewSnap.sections[si].page,
          `[${tpl.id}] Section "${previewSnap.sections[si].title}" page mismatch: preview=P${previewSnap.sections[si].page}, print-export=P${printSnap.sections[si].page}`
        );
      }

      // Verify zero bottom-margin overflow on non-last pages and identical gap balancing between Preview & /print-export
      for (let p = 0; p < previewSnap.pageCount; p++) {
        assert.ok(
          Math.abs(printSnap.bottomBlanks[p] - previewSnap.bottomBlanks[p]) <= 2,
          `[${tpl.id}] Page ${p + 1} bottom blank mismatch between preview (${previewSnap.bottomBlanks[p]}px) and /print-export (${printSnap.bottomBlanks[p]}px)`
        );
      }
      for (let p = 0; p < previewSnap.pageCount - 1; p++) {
        assert.ok(
          previewSnap.contentBottomOffsets[p] <= RESUME_PAGE_BOTTOM_LIMIT,
          `[${tpl.id}] Non-last page ${p + 1} overflowed bottom margin (${previewSnap.contentBottomOffsets[p]}px > ${RESUME_PAGE_BOTTOM_LIMIT}px)`
        );
      }

      const sectionSummary = previewSnap.sections.map((s) => `${s.title}:P${s.page}`).join(', ');
      console.log(
        `    - ${tpl.label} (${tpl.id}): preview=${previewSnap.pageCount}p, pdf=${pdfInfo.pdfPageCount}p, agree=YES | blanks before=[${before.bottomBlanks.join(', ')}] -> after=[${previewSnap.bottomBlanks.join(', ')}] | sections: ${sectionSummary}`
      );
    }

    // -----------------------------------------------------------------------
    // TEST (d): 1-page resume completely unchanged
    // -----------------------------------------------------------------------
    {
      const onePageDoc = buildOnePageResume('resume-prem-consultant');
      const page = await browser.newPage();
      const { before, after } = await inspectBuilderPreviewWithBeforeAfter(page, origin, onePageDoc);
      await page.close();

      const pdfInfo = await exportRealPdfPageCount(origin, guestSession, onePageDoc);

      assert.strictEqual(before.pageCount, 1, '1-page resume must be 1 page before');
      assert.strictEqual(after.pageCount, 1, '1-page resume must remain 1 page after');
      assert.strictEqual(pdfInfo.pdfPageCount, 1, '1-page resume PDF must be 1 page');
      assert.strictEqual(
        after.bottomBlanks[0],
        before.bottomBlanks[0],
        `1-page resume bottom blank must be identical (before=${before.bottomBlanks[0]}px, after=${after.bottomBlanks[0]}px)`
      );
      assert.strictEqual(after.spacerCount, 0, '1-page resume must have 0 pagination spacers');

      console.log('\n✓ TEST (d) 1-Page Resume Unchanged:');
      console.log(`    Pages: before=${before.pageCount}, after=${after.pageCount}, pdf=${pdfInfo.pdfPageCount}`);
      console.log(`    Bottom blank px: before=[${before.bottomBlanks.join(', ')}], after=[${after.bottomBlanks.join(', ')}], spacers=${after.spacerCount}`);
    }

    console.log('\n🎉 ALL RESUME SECTION SPLIT & GAP BALANCING TESTS PASSED!');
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
  console.error('❌ Resume section split & gap balancing test failed:', err);
  process.exit(1);
});
