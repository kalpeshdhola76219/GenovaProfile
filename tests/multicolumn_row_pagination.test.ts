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

console.log('=== Multi-Column Row Pagination Regression Test Suite ===\n');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TARGET_TEMPLATES: Array<{ id: string; label: string }> = [
  { id: 'resume-prem-consultant', label: 'Global Strategy Consultant' },
  { id: 'resume-ats-professional', label: 'ATS Professional' },
  { id: 'resume-finance', label: 'Finance Professional' },
  { id: 'resume-executive', label: 'Executive' },
  { id: 'resume-it', label: 'IT Professional' },
  { id: 'resume-fresh-graduate', label: 'Fresh Graduate' },
  { id: 'resume-two-column', label: 'Two Column' },
];

function buildPromptSpecResume(templateId: string): DocumentData {
  const base = JSON.parse(JSON.stringify(sampleResumeDocument)) as DocumentData;
  return {
    ...base,
    id: `test_multicol_${templateId}_${Date.now()}`,
    type: 'resume',
    title: 'Strategy Consultant Regression Resume',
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
    // 2 experience entries with 3 bullets each
    experience: [
      {
        id: 'exp-mc-1',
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
        ].join('\n'),
        achievements: '',
      },
      {
        id: 'exp-mc-2',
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
        ].join('\n'),
        achievements: '',
      },
    ],
    // 3 education rows
    education: [
      {
        id: 'edu-mc-1',
        degree: 'MBA in Strategy & Finance',
        institute: 'Indian Institute of Management, Ahmedabad',
        location: 'Ahmedabad',
        startYear: '2016',
        endYear: '2018',
        score: 'Dean List • Top 5%',
      },
      {
        id: 'edu-mc-2',
        degree: 'B.Tech in Industrial Engineering',
        institute: 'Indian Institute of Technology, Delhi',
        location: 'New Delhi',
        startYear: '2012',
        endYear: '2016',
        score: '9.1 / 10 CGPA',
      },
      {
        id: 'edu-mc-3',
        degree: 'Executive Certificate in Corporate Valuation',
        institute: 'Wharton Executive Education',
        location: 'Philadelphia',
        startYear: '2020',
        endYear: '2020',
        score: 'Distinction',
      },
    ],
    // 2 projects
    projects: [
      {
        id: 'proj-mc-1',
        name: 'Enterprise Post-Merger Value Capture Office',
        role: 'Program Architect',
        technologies: 'SAP S/4HANA, Anaplan, PowerBI, SQL',
        link: '',
        description:
          'Established a weekly synergy tracking war room coordinating 22 workstreams across finance, supply chain, and IT integration.',
      },
      {
        id: 'proj-mc-2',
        name: 'APAC Commercial Pricing Diagnostic Engine',
        role: 'Workstream Lead',
        technologies: 'Python, Snowflake, Tableau',
        link: '',
        description:
          'Built customer-level margin waterfall analytics identifying discounting leakage across 3,400 enterprise contracts.',
      },
    ],
    // 8+ skills (10 skills)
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
    // 2 certifications
    certifications: [
      {
        id: 'cert-mc-1',
        name: 'Chartered Financial Analyst (CFA)',
        issuer: 'CFA Institute',
        issueDate: '2020',
      },
      {
        id: 'cert-mc-2',
        name: 'Certified Management Consultant (CMC)',
        issuer: 'ICMCI Global',
        issueDate: '2022',
      },
    ],
    achievements: [],
    // 1 language custom section
    customSections: [
      {
        id: 'sec-lang-1',
        title: 'Languages',
        type: 'key-value',
        items: [
          {
            id: 'lang-1',
            key: 'English',
            value: 'Fluent (Native Proficiency)',
          },
        ],
        content: '',
      },
    ],
  };
}

interface SectionLocation {
  title: string;
  page: number;
  top: number;
  bottom: number;
}

interface GridColumnCheck {
  gridIndex: number;
  rowTop: number;
  rowBottom: number;
  rowHeight: number;
  startPage: number;
  endPage: number;
  columnStarts: Array<{
    heading: string;
    startPage: number;
    endPage: number;
    top: number;
    bottom: number;
    entryPages: number[];
  }>;
}

interface PreviewInspection {
  pageCount: number;
  sections: SectionLocation[];
  gridRows: GridColumnCheck[];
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

async function inspectBuilderPreview(
  page: Page,
  origin: string,
  doc: DocumentData
): Promise<PreviewInspection> {
  await page.evaluateOnNewDocument((docPayload: DocumentData) => {
    localStorage.setItem('genovadoc_documents_v1', JSON.stringify([docPayload]));
  }, doc);

  await page.goto(`${origin}/builder`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
    timeout: 20000,
  });
  await page.evaluate(() => document.fonts.ready);
  await sleep(300);

  return page.evaluate(() => {
    const PAGE_HEIGHT = 1123;
    const previewRoot = document.getElementById('document-preview-root');
    if (!previewRoot) throw new Error('#document-preview-root missing');

    const sheets = Array.from(previewRoot.querySelectorAll('.a4-page-sheet')).filter(
      (el) => !el.closest('[data-measure-container="true"]')
    );
    const firstSheet = sheets[0] as HTMLElement | undefined;
    if (!firstSheet) throw new Error('First visible sheet missing');

    const flowRoot = (firstSheet.querySelector('.document-page-sheet') as HTMLElement | null) || firstSheet;
    const rootTop = flowRoot.getBoundingClientRect().top;
    const rootWidth = flowRoot.offsetWidth || flowRoot.getBoundingClientRect().width;
    const scale = rootWidth > 0 ? flowRoot.getBoundingClientRect().width / rootWidth : 1;

    const sections: SectionLocation[] = Array.from(flowRoot.querySelectorAll('h2')).map((h2) => {
      const h = h2 as HTMLElement;
      const r = h.getBoundingClientRect();
      const top = Math.round((r.top - rootTop) / scale);
      const bottom = Math.round((r.bottom - rootTop) / scale);
      return {
        title: (h.textContent || '').trim(),
        page: Math.floor(Math.max(0, top) / PAGE_HEIGHT) + 1,
        top,
        bottom,
      };
    });

    const allDivs = Array.from(flowRoot.querySelectorAll('div')) as HTMLElement[];
    const gridCandidates = allDivs.filter((div) => {
      if (div.classList.contains('grid-cols-12')) return false;
      const children = Array.from(div.children) as HTMLElement[];
      if (children.length < 2) return false;
      if (children.some((c) => c.hasAttribute('data-column'))) return false;
      const cs = window.getComputedStyle(div);
      const tracks = (cs.gridTemplateColumns || '').trim().replace(/\([^)]*\)/g, 'x').split(/\s+/).filter(Boolean);
      const isGridMulti = (cs.display === 'grid' || cs.display === 'inline-grid') && tracks.length >= 2;
      const isFlexRowMulti =
        (div.classList.contains('flex-row') ||
          ((cs.display === 'flex' || cs.display === 'inline-flex') &&
            cs.flexDirection === 'row' &&
            cs.flexWrap !== 'wrap' &&
            !div.classList.contains('flex-wrap'))) &&
        children.every((c) => c.tagName === 'DIV');
      return isGridMulti || isFlexRowMulti;
    });

    const gridRows: GridColumnCheck[] = gridCandidates.map((grid, idx) => {
      const gr = grid.getBoundingClientRect();
      const gTop = Math.round((gr.top - rootTop) / scale);
      const gBottom = Math.round((gr.bottom - rootTop) / scale);
      const cols = Array.from(grid.children) as HTMLElement[];
      const columnStarts = cols.map((col) => {
        const cr = col.getBoundingClientRect();
        const cTop = Math.round((cr.top - rootTop) / scale);
        const cBottom = Math.round((cr.bottom - rootTop) / scale);
        const headingEl = col.querySelector('h2, h3') as HTMLElement | null;
        const entryEls = Array.from(col.querySelectorAll('[data-entry]')) as HTMLElement[];
        return {
          heading: headingEl ? (headingEl.textContent || '').trim() : (col.textContent || '').trim().slice(0, 40),
          startPage: Math.floor(Math.max(0, cTop) / PAGE_HEIGHT) + 1,
          endPage: Math.floor(Math.max(0, cBottom - 2) / PAGE_HEIGHT) + 1,
          top: cTop,
          bottom: cBottom,
          entryPages: entryEls.map((e) => {
            const er = e.getBoundingClientRect();
            const eTop = Math.round((er.top - rootTop) / scale);
            return Math.floor(Math.max(0, eTop) / PAGE_HEIGHT) + 1;
          }),
        };
      });
      return {
        gridIndex: idx,
        rowTop: gTop,
        rowBottom: gBottom,
        rowHeight: gBottom - gTop,
        startPage: Math.floor(Math.max(0, gTop) / PAGE_HEIGHT) + 1,
        endPage: Math.floor(Math.max(0, gBottom - 2) / PAGE_HEIGHT) + 1,
        columnStarts,
      };
    });

    return {
      pageCount: sheets.length,
      sections,
      gridRows,
    };
  });
}

async function runSyntheticTallAndFlexRowChecks(browser: Browser, origin: string): Promise<void> {
  // Verify synthetic flex-row <= 320px and synthetic tall > 320px multi-column rows on real Chromium layout
  const page = await browser.newPage();
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  const results = await page.evaluate(async () => {
    const engineModulePath: string = '/src/services/paginationEngine.ts';
    const engine = await import(/* @vite-ignore */ engineModulePath);
    const host = document.createElement('div');
    host.style.width = '794px';
    host.style.padding = '32px';
    host.style.boxSizing = 'border-box';
    host.style.background = '#fff';
    host.className = 'document-page-sheet';

    // Top spacer pushing rows to bottom of page 1 (resume pageEnd = 1123 - 24 = 1099)
    const filler = document.createElement('div');
    filler.style.height = '930px';
    host.appendChild(filler);

    // 1. Flex-row <= 320px crossing 1099px (row from 962..1112)
    const flexRow = document.createElement('div');
    flexRow.style.display = 'flex';
    flexRow.style.flexDirection = 'row';
    flexRow.style.gap = '24px';
    flexRow.innerHTML = `
      <div class="avoid-break" style="flex:1;height:140px;">
        <h2>Flex Column One</h2>
        <div>Skills content</div>
      </div>
      <div class="avoid-break" style="flex:1;height:150px;">
        <h2>Flex Column Two</h2>
        <div data-entry="true" style="height:50px;">Item 1</div>
        <div data-entry="true" style="height:50px;">Item 2</div>
      </div>
    `;
    host.appendChild(flexRow);

    // Tall > 320px two-column grid on page 2 starting near bottom of page 2
    const filler2 = document.createElement('div');
    filler2.style.height = '820px';
    host.appendChild(filler2);

    const tallGrid = document.createElement('div');
    tallGrid.style.display = 'grid';
    tallGrid.style.gridTemplateColumns = '1fr 1fr';
    tallGrid.style.gap = '24px';
    tallGrid.innerHTML = `
      <div class="avoid-break" style="height:180px;">
        <h2>Tall Grid Left</h2>
        <div style="height:120px;">Compact left column</div>
      </div>
      <div class="avoid-break" style="height:360px;">
        <h2>Tall Grid Right</h2>
        <div data-entry="true" style="height:100px;">Right Entry 1</div>
        <div data-entry="true" style="height:100px;">Right Entry 2</div>
        <div data-entry="true" style="height:100px;">Right Entry 3</div>
      </div>
    `;
    host.appendChild(tallGrid);

    document.body.appendChild(host);
    const pagination = engine.layoutPaginatedDocument(host, {
      pageHeight: 1123,
      topPadding: 36,
      bottomPadding: engine.EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX,
      documentType: 'resume',
      applySpacers: true,
    });

    const rootTop = host.getBoundingClientRect().top;
    const flexCols = Array.from(flexRow.children).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        startPage: Math.floor((r.top - rootTop) / 1123) + 1,
        endPage: Math.floor((r.bottom - rootTop - 2) / 1123) + 1,
      };
    });
    const flexEntries = Array.from(flexRow.querySelectorAll('[data-entry]')).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        startPage: Math.floor((r.top - rootTop) / 1123) + 1,
        endPage: Math.floor((r.bottom - rootTop - 2) / 1123) + 1,
      };
    });
    const tallCols = Array.from(tallGrid.children).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        startPage: Math.floor((r.top - rootTop) / 1123) + 1,
        endPage: Math.floor((r.bottom - rootTop - 2) / 1123) + 1,
      };
    });

    document.body.removeChild(host);
    return { pageCount: pagination.pageCount, flexCols, flexEntries, tallCols };
  });
  await page.close();

  assert.strictEqual(
    results.flexCols[0].startPage,
    results.flexCols[1].startPage,
    'Flex-row columns must start on the exact same page'
  );
  assert.strictEqual(
    results.flexCols[0].startPage,
    results.flexCols[0].endPage,
    'Flex-row <= 320px column 1 must not split across pages'
  );
  assert.strictEqual(
    results.flexCols[1].startPage,
    results.flexCols[1].endPage,
    'Flex-row <= 320px column 2 must not split across pages'
  );
  assert.ok(
    results.flexEntries.every((e) => e.startPage === results.flexCols[0].startPage),
    'All entries inside flex-row <= 320px must stay on the same page'
  );
  assert.strictEqual(
    results.tallCols[0].startPage,
    results.tallCols[1].startPage,
    'Tall > 320px multi-column row must never push a single column away from its sibling column'
  );
  console.log('✓ Synthetic checks passed: flex-row (<=320px) atomic & tall grid (>320px) sibling-column lock.');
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
    server: { middlewareMode: true, hmr: false, ws: false },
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
  let testSessionId: string | null = null;

  try {
    // 1. Run across all 8 templates with exact prompt data
    let consultantReport: {
      doc: DocumentData;
      preview: PreviewInspection;
    } | null = null;

    for (const tpl of TARGET_TEMPLATES) {
      const doc = buildPromptSpecResume(tpl.id);
      const page = await browser.newPage();
      const inspection = await inspectBuilderPreview(page, origin, doc);
      await page.close();

      // Verify every non-12-col multi-column grid row keeps sibling columns aligned and <=320px rows unsplit
      for (const row of inspection.gridRows) {
        if (row.columnStarts.length >= 2) {
          const pagesSet = new Set(row.columnStarts.map((c) => c.startPage));
          assert.strictEqual(
            pagesSet.size,
            1,
            `[${tpl.id}] Grid row #${row.gridIndex} split columns across start pages: ${JSON.stringify(row.columnStarts)}`
          );

          if (row.rowHeight <= 320) {
            assert.strictEqual(
              row.startPage,
              row.endPage,
              `[${tpl.id}] Atomic grid row #${row.gridIndex} (h=${row.rowHeight}px) spanned page ${row.startPage}->${row.endPage}`
            );
            for (const col of row.columnStarts) {
              assert.strictEqual(
                col.startPage,
                col.endPage,
                `[${tpl.id}] Column "${col.heading}" split across pages ${col.startPage}->${col.endPage}`
              );
              for (const ep of col.entryPages) {
                assert.strictEqual(
                  ep,
                  row.startPage,
                  `[${tpl.id}] Entry in "${col.heading}" landed on page ${ep} instead of row page ${row.startPage}`
                );
              }
            }
          }
        }
      }

      if (tpl.id === 'resume-prem-consultant') {
        // Specific Global Strategy Consultant assertion: Competencies & Certifications row must be intact on the same page
        assert.ok(inspection.pageCount >= 2, 'Global Strategy Consultant prompt fixture should span >= 2 pages');
        const compCertGrid = inspection.gridRows.find((g) =>
          g.columnStarts.some((c) => /Functional Competencies/i.test(c.heading)) &&
          g.columnStarts.some((c) => /Certifications/i.test(c.heading))
        );
        assert.ok(compCertGrid, 'Competencies | Certifications 2-col grid must exist in Global Strategy Consultant');
        assert.strictEqual(
          compCertGrid.startPage,
          compCertGrid.endPage,
          `Competencies | Certifications row must never split across pages (start=${compCertGrid.startPage}, end=${compCertGrid.endPage})`
        );
        assert.strictEqual(
          compCertGrid.columnStarts[0].startPage,
          compCertGrid.columnStarts[1].startPage,
          'Competencies and Certifications blocks must start on the exact same page'
        );
        assert.strictEqual(
          compCertGrid.columnStarts[0].endPage,
          compCertGrid.columnStarts[1].endPage,
          'Competencies and Certifications blocks must end on the exact same page'
        );
        consultantReport = { doc, preview: inspection };
      }

      const sectionSummary = inspection.sections
        .map((s) => `${s.title} -> P${s.page}`)
        .join(', ');
      console.log(
        `✓ [${tpl.label} | ${tpl.id}] pages=${inspection.pageCount}, gridRows=${inspection.gridRows.length} | Sections: ${sectionSummary}`
      );
    }

    assert.ok(consultantReport, 'Global Strategy Consultant report missing');

    // 2. Synthetic checks for flex-row & tall (> 320px) multi-column row
    await runSyntheticTallAndFlexRowChecks(browser, origin);

    // 3. Export Global Strategy Consultant through real /api/export-pdf
    const guestSession = await db.createGuestSession();
    testSessionId = guestSession.id;
    await db.saveDocument({
      id: consultantReport.doc.id,
      guestSessionId: guestSession.id,
      templateId: consultantReport.doc.templateId,
      type: 'resume',
      title: consultantReport.doc.title,
      documentData: consultantReport.doc,
      status: 'paid',
    });
    await db.createOrder({
      cashfreeOrderId: `test_ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      documentId: consultantReport.doc.id,
      guestSessionId: guestSession.id,
      mobile: '9999999999',
      amount: 40,
      currency: 'INR',
      status: 'paid',
      templateId: consultantReport.doc.templateId,
      documentTitle: consultantReport.doc.title,
    });

    const exportResp = await fetch(`${origin}/api/export-pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-session-token': guestSession.sessionToken,
      },
      body: JSON.stringify({
        documentId: consultantReport.doc.id,
        templateId: consultantReport.doc.templateId,
        doc: consultantReport.doc,
      }),
    });

    assert.strictEqual(
      exportResp.status,
      200,
      `Expected /api/export-pdf HTTP 200, got ${exportResp.status}: ${await exportResp.clone().text()}`
    );
    assert.ok(
      (exportResp.headers.get('content-type') || '').includes('application/pdf'),
      'Expected application/pdf Content-Type'
    );
    const pdfBytes = Buffer.from(await exportResp.arrayBuffer());
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const pdfPageCount = pdfDoc.getPageCount();
    const headerPageCount = Number(exportResp.headers.get('x-pdf-page-count') || '0');

    assert.strictEqual(
      pdfPageCount,
      consultantReport.preview.pageCount,
      `PDF page count (${pdfPageCount}) must equal preview page count (${consultantReport.preview.pageCount})`
    );
    assert.strictEqual(headerPageCount, pdfPageCount, 'X-PDF-Page-Count must match PDF pages');

    const compCertGrid = consultantReport.preview.gridRows.find(
      (g) =>
        g.columnStarts.some((c) => /Functional Competencies/i.test(c.heading)) &&
        g.columnStarts.some((c) => /Certifications/i.test(c.heading))
    );

    console.log('\n=== Global Strategy Consultant Export Summary ===');
    console.log(`  Preview pages: ${consultantReport.preview.pageCount}`);
    console.log(`  PDF pages:     ${pdfPageCount} (${pdfBytes.length} bytes)`);
    if (compCertGrid) {
      console.log(
        `  Competencies | Certifications row: Page ${compCertGrid.startPage}->${compCertGrid.endPage} (y=${compCertGrid.rowTop}..${compCertGrid.rowBottom}px, height=${compCertGrid.rowHeight}px)`
      );
    }
    console.log('  Section start pages:');
    for (const s of consultantReport.preview.sections) {
      console.log(`    - ${s.title}: Page ${s.page} (y=${s.top}..${s.bottom}px)`);
    }

    console.log('\n🎉 ALL MULTI-COLUMN ROW PAGINATION REGRESSION TESTS PASSED!');
  } finally {
    if (testSessionId) {
      await db.deleteSessionData(testSessionId).catch(() => {});
    }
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
  console.error('❌ Multi-column row pagination regression test failed:', err);
  process.exit(1);
});
