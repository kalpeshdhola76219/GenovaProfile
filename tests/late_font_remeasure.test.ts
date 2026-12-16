import assert from 'assert';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express from 'express';
import puppeteer, { type Browser, type HTTPRequest, type Page } from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { createServer as createViteServer } from 'vite';
import { sampleResumeDocument } from '../src/data/sampleData';
import type { DocumentData } from '../src/types/document';
import {
  GENOVA_FONTS_READY_EVENT,
  dispatchFontsReadyIfChanged,
  getLoadedFontFacesSignature,
  initFontsReadySignal,
  loadFontsForPreviewAndNotify,
  resetFontsReadySignalForTests,
} from '../src/utils/fontsReadySignal';

console.log('=== Late-Loading Font Re-Measure & Loop Guard Tests ===\n');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// PART 1: Unit Tests for src/utils/fontsReadySignal.ts (debounce & loop guard)
// ---------------------------------------------------------------------------
async function runFontsReadyUnitTests(): Promise<void> {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevCustomEvent = (globalThis as any).CustomEvent;

  type Listener = (evt: any) => void;
  const windowListeners = new Map<string, Set<Listener>>();
  const fontListeners = new Map<string, Set<Listener>>();
  const mockFaces: Array<{
    family: string;
    weight: string;
    style: string;
    stretch: string;
    unicodeRange: string;
    status: 'unloaded' | 'loading' | 'loaded' | 'error';
  }> = [
    {
      family: 'Plus Jakarta Sans',
      weight: '400',
      style: 'normal',
      stretch: 'normal',
      unicodeRange: 'U+0-FF',
      status: 'loaded',
    },
  ];

  const loadCalls: string[] = [];

  const mockWindow = {
    location: { pathname: '/builder' },
    addEventListener: (type: string, cb: Listener) => {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(cb);
    },
    removeEventListener: (type: string, cb: Listener) => {
      windowListeners.get(type)?.delete(cb);
    },
    dispatchEvent: (evt: { type: string }) => {
      const set = windowListeners.get(evt.type);
      if (set) {
        for (const cb of Array.from(set)) cb(evt);
      }
      return true;
    },
    getComputedStyle: (el: any) => el.__computedStyle || {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontWeight: '400',
      fontStyle: 'normal',
    },
  };

  let resolveFontsReady!: () => void;
  const readyPromise = new Promise<void>((res) => {
    resolveFontsReady = res;
  });

  const mockFontSet = {
    ready: readyPromise,
    forEach: (cb: (face: any) => void) => {
      for (const f of mockFaces) cb(f);
    },
    addEventListener: (type: string, cb: Listener) => {
      if (!fontListeners.has(type)) fontListeners.set(type, new Set());
      fontListeners.get(type)!.add(cb);
    },
    removeEventListener: (type: string, cb: Listener) => {
      fontListeners.get(type)?.delete(cb);
    },
    load: async (descriptor: string) => {
      loadCalls.push(descriptor);
      if (descriptor.includes('Playfair Display')) {
        const existing = mockFaces.find(
          (f) => f.family === 'Playfair Display' && f.weight === '700'
        );
        if (!existing) {
          mockFaces.push({
            family: 'Playfair Display',
            weight: '700',
            style: 'normal',
            stretch: 'normal',
            unicodeRange: 'U+0-FF',
            status: 'loaded',
          });
        }
      }
      return [];
    },
  };

  const emitLoadingDone = () => {
    const set = fontListeners.get('loadingdone');
    if (set) {
      for (const cb of Array.from(set)) cb({ type: 'loadingdone' });
    }
  };

  try {
    (globalThis as any).CustomEvent = class MockCustomEvent {
      type: string;
      detail: any;
      constructor(type: string, init?: { detail?: any }) {
        this.type = type;
        this.detail = init?.detail;
      }
    };
    (globalThis as any).window = mockWindow;
    (globalThis as any).document = {
      fonts: mockFontSet,
      getElementById: () => null,
      body: null,
    };

    resetFontsReadySignalForTests();

    let dispatchedCount = 0;
    mockWindow.addEventListener(GENOVA_FONTS_READY_EVENT, () => {
      dispatchedCount += 1;
    });

    // Test 1a: Burst of loadingdone + document.fonts.ready within debounce window produces 1 event
    const teardown = initFontsReadySignal({ debounceMs: 60 });
    emitLoadingDone();
    emitLoadingDone();
    emitLoadingDone();
    resolveFontsReady();
    emitLoadingDone();
    assert.strictEqual(dispatchedCount, 0, 'Should debounce burst before 60ms expires');
    await sleep(140);
    assert.strictEqual(dispatchedCount, 1, 'Burst of loadingdone events should dispatch exactly 1 event');

    // Test 1b: Loop guard — unchanged loaded FontFace set must NOT re-dispatch
    const sigBefore = getLoadedFontFacesSignature(mockFontSet as unknown as FontFaceSet);
    emitLoadingDone();
    emitLoadingDone();
    await sleep(120);
    assert.strictEqual(dispatchedCount, 1, 'Loop guard: repeated loadingdone with same loaded FontFaces must emit 0 events');
    assert.strictEqual(dispatchFontsReadyIfChanged(), false, 'dispatchFontsReadyIfChanged must return false when signature unchanged');

    // Pending/loading status must not trigger dispatch
    mockFaces.push({
      family: 'Poppins',
      weight: '400',
      style: 'normal',
      stretch: 'normal',
      unicodeRange: 'U+0-FF',
      status: 'loading',
    });
    assert.strictEqual(getLoadedFontFacesSignature(mockFontSet as unknown as FontFaceSet), sigBefore);
    assert.strictEqual(dispatchFontsReadyIfChanged(), false, 'Loading FontFace must not change loaded signature');

    // Test 1c: Late FontFace transitions to loaded -> emits once
    mockFaces[mockFaces.length - 1].status = 'loaded';
    emitLoadingDone();
    await sleep(120);
    assert.strictEqual(dispatchedCount, 2, 'Late loaded FontFace must dispatch once');
    emitLoadingDone();
    await sleep(120);
    assert.strictEqual(dispatchedCount, 2, 'Loop guard must block second dispatch after late font settles');

    // Test 1d: loadFontsForPreviewAndNotify loads active template fonts and guards re-calls
    const mockContainer = {
      textContent: 'Lead Product Engineer',
      __computedStyle: {
        fontFamily: '"Playfair Display", serif',
        fontWeight: '700',
        fontStyle: 'normal',
      },
      querySelectorAll: () => [],
      closest: () => null,
      classList: { contains: () => false },
    } as unknown as HTMLElement;

    const firstChanged = await loadFontsForPreviewAndNotify(mockContainer);
    assert.strictEqual(firstChanged, true, 'loadFontsForPreviewAndNotify should report new font loaded');
    assert.ok(
      loadCalls.some((c) => c.includes('Playfair Display')),
      'loadFontsForPreviewAndNotify should call document.fonts.load for Playfair Display'
    );
    assert.strictEqual(dispatchedCount, 3, 'Should dispatch once when Playfair Display loads');

    const secondChanged = await loadFontsForPreviewAndNotify(mockContainer);
    assert.strictEqual(secondChanged, false, 'Repeated loadFontsForPreviewAndNotify with no new fonts must not re-dispatch');
    assert.strictEqual(dispatchedCount, 3, 'Loop guard must keep event count at 3');

    teardown();
    resetFontsReadySignalForTests();
    console.log('✓ Unit tests passed: 100ms debounce, signature loop guard, late load, and template/font change load.');
  } finally {
    resetFontsReadySignalForTests();
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).CustomEvent = prevCustomEvent;
  }
}

// ---------------------------------------------------------------------------
// PART 2: Real Browser Test — Late-Loading Font Re-Pagination & Parity
// ---------------------------------------------------------------------------
async function launchHeadlessChromium(): Promise<Browser> {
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

async function resolveTestServerOrigin(): Promise<{ origin: string; close: () => Promise<void> }> {
  const existingOrigin = 'http://localhost:3000';
  try {
    const probe = await fetch(`${existingOrigin}/fonts/fonts.css`, {
      signal: AbortSignal.timeout(1500),
    });
    if (probe.ok) {
      return { origin: existingOrigin, close: async () => {} };
    }
  } catch {
    // Dev server not running -> start an ephemeral Express + Vite server on loopback port 0
  }

  const app = express();
  const server = http.createServer(app);
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: false },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object', 'Failed to bind ephemeral Vite test server');
  const origin = `http://127.0.0.1:${addr.port}`;

  return {
    origin,
    close: async () => {
      await vite.close().catch(() => {});
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

function buildBorderlineCormorantResume(): DocumentData {
  const base = JSON.parse(JSON.stringify(sampleResumeDocument)) as DocumentData;
  const uid = `test_late_font_${Date.now()}`;
  return {
    ...base,
    id: uid,
    title: 'Late Font Borderline Resume',
    templateId: 'resume-executive',
    customization: {
      ...base.customization,
      fontFamily: 'cormorant',
      fontSize: 'base',
      lineHeight: 'normal',
      sectionSpacing: 'normal',
      margins: 'normal',
    },
    summary:
      'Principal Infrastructure & Platform Architect driving high-throughput distributed services, multi-region Kubernetes orchestration, developer observability tooling, and global checkout reliability across fintech teams.',
    experience: [
      {
        id: 'exp-1',
        company: 'FinScale Cloud Payments',
        jobTitle: 'Principal Platform Architect',
        location: 'Bengaluru, India',
        startDate: '2022-03',
        endDate: 'Present',
        currentlyWorking: true,
        description: [
          'Architected active-active settlement pipelines handling 85,000+ transactions per second with 99.99% uptime SLAs across multi-region clusters.',
          'Consolidated 24 legacy settlement daemons into a single deterministic Go/TypeScript orchestrator reducing p99 latency by 48%.',
          'Mentored 18 senior engineers on fault-injection testing, automated rollback playbooks, and zero-downtime schema rollouts.',
          'Led quarterly capacity forecasting with SRE leadership cutting annual cloud compute overhead by 31% across production accounts.',
        ].join('\n'),
        achievements: '',
      },
      {
        id: 'exp-2',
        company: 'Velocity Commerce Systems',
        jobTitle: 'Staff Distributed Systems Engineer',
        location: 'Hyderabad, India',
        startDate: '2019-06',
        endDate: '2022-02',
        currentlyWorking: false,
        description: [
          'Designed multi-tenant inventory ledger supporting peak festive flash sales exceeding 4.2M concurrent checkout sessions.',
          'Built real-time CDC synchronization bridges between PostgreSQL shards and analytical ClickHouse clusters with sub-second freshness.',
          'Authored internal service-mesh resilience standards eliminating cascading timeout storms during downstream gateway degradation.',
          'Established structured architectural RFC governance adopted across six international product engineering tribes.',
        ].join('\n'),
        achievements: '',
      },
      {
        id: 'exp-3',
        company: 'Indus Digital Infrastructure',
        jobTitle: 'Senior Backend Engineer',
        location: 'Pune, India',
        startDate: '2017-01',
        endDate: '2019-05',
        currentlyWorking: false,
        description: [
          'Engineered high-concurrency invoicing microservices and webhook dispatch pipelines serving 14,000+ enterprise merchant accounts.',
          'Implemented Redis cluster rate-limiting and idempotency guards preventing duplicate ledger postings under mobile network retries.',
          'Automated Blue/Green Kubernetes deployments and Prometheus SLO burn alerts cutting mean-time-to-recovery below 6 minutes.',
          'Partnered with security auditors to implement envelope encryption and automated credential rotation across production databases.',
        ].join('\n'),
        achievements: '',
      },
      {
        id: 'exp-4',
        company: 'Apex Cloud Works',
        jobTitle: 'Software Engineer',
        location: 'Chennai, India',
        startDate: '2015-05',
        endDate: '2016-12',
        currentlyWorking: false,
        description: [
          'Built RESTful onboarding APIs, automated PDF statement workers, and reconciliation batch pipelines in TypeScript and PostgreSQL.',
          'Reduced CI integration suite runtime from 28 minutes to 4 minutes via containerized test sharding and schema caching.',
          'Refactored synchronous billing export jobs into resilient worker queues eliminating memory pressure spikes during month-end close.',
        ].join('\n'),
        achievements: '',
      },
      {
        id: 'exp-5',
        company: 'Nimbus Core Systems',
        jobTitle: 'Systems Developer',
        location: 'Noida, India',
        startDate: '2013-07',
        endDate: '2015-04',
        currentlyWorking: false,
        description: [
          'Developed automated telemetry ingestion agents and structured audit log processors across multi-node Linux clusters.',
          'Designed indexed reporting tables and query batching helpers improving merchant dashboard responsiveness by 3x.',
          'Maintained high-availability message brokers and automated schema verification hooks across staging and production clusters.',
        ].join('\n'),
        achievements: '',
      },
      {
        id: 'exp-6',
        company: 'Vertex Platform Engineering',
        jobTitle: 'Junior Backend Developer',
        location: 'Ahmedabad, India',
        startDate: '2012-01',
        endDate: '2013-06',
        currentlyWorking: false,
        description: [
          'Implemented high-throughput REST endpoints, background email dispatch queues, and unit test suites in TypeScript and SQL.',
          'Collaborated with frontend engineers to reduce API payload sizes by 42% through selective projection and gzip compression.',
          'Documented internal deployment runbooks and monitored nightly batch reconciliation tasks for finance stakeholders.',
        ].join('\n'),
        achievements: '',
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'Distributed Idempotency Mesh',
        role: 'Creator & Lead Maintainer',
        technologies: 'TypeScript, Go, Redis, PostgreSQL',
        link: '',
        description:
          'Open-source consensus-backed request deduplication layer preventing double billing under partial network partitions.',
      },
      {
        id: 'proj-2',
        name: 'Real-Time Latency Profiler',
        role: 'Core Architect',
        technologies: 'eBPF, ClickHouse, React',
        link: '',
        description:
          'Low-overhead distributed trace collector identifying tail-latency bottlenecks across containerized microservices in production.',
      },
    ],
  };
}

interface PreviewMeasureSnapshot {
  pageCount: number;
  spacerOffsets: number[];
  autofitLevel: string | null;
  settled: string | null;
  fontsReadyEvents: number;
  targetFontLoadedCount: number;
}

async function readPreviewSnapshot(page: Page): Promise<PreviewMeasureSnapshot> {
  return page.evaluate(() => {
    const previewRoot = document.getElementById('document-preview-root');
    if (!previewRoot) {
      throw new Error('#document-preview-root not found');
    }
    const sheets = Array.from(previewRoot.querySelectorAll('.a4-page-sheet')).filter(
      (el) => !el.closest('[data-measure-container="true"]')
    );
    const firstSheet = sheets[0] as HTMLElement | undefined;
    const spacerNodes = firstSheet
      ? (Array.from(firstSheet.querySelectorAll('[data-pagination-spacer="true"]')) as HTMLElement[])
      : [];
    const spacerOffsets = spacerNodes.map((n) => Math.round(parseFloat(n.style.marginTop || '0') || 0));
    const settledHost = previewRoot.querySelector('[data-pagination-settled]') as HTMLElement | null;
    const targetFontLoadedCount = Array.from(document.fonts).filter(
      (f) => f.family.replace(/['"]/g, '') === 'Cormorant Garamond' && f.status === 'loaded'
    ).length;

    return {
      pageCount: sheets.length,
      spacerOffsets,
      autofitLevel: settledHost?.getAttribute('data-autofit-level') ?? null,
      settled: settledHost?.getAttribute('data-pagination-settled') ?? null,
      fontsReadyEvents: Number((window as any).__TEST_FONTS_READY_COUNT__ || 0),
      targetFontLoadedCount,
    };
  });
}

async function runBrowserLateFontIntegrationTest(): Promise<void> {
  const { origin, close: closeServer } = await resolveTestServerOrigin();
  const browser = await launchHeadlessChromium();

  try {
    const doc = buildBorderlineCormorantResume();

    // 1. Control Run (unconstrained font loading — post-fonts-ready baseline)
    const controlPage = await browser.newPage();
    await controlPage.evaluateOnNewDocument((docPayload: DocumentData) => {
      localStorage.setItem('genovadoc_documents_v1', JSON.stringify([docPayload]));
      (window as any).__TEST_FONTS_READY_COUNT__ = 0;
      window.addEventListener('genova:fonts-ready', () => {
        (window as any).__TEST_FONTS_READY_COUNT__ += 1;
      });
    }, doc);

    await controlPage.goto(`${origin}/builder`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await controlPage.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
      timeout: 20000,
    });
    await controlPage.evaluate(() => document.fonts.ready);
    await sleep(400);

    const controlSnapshot = await readPreviewSnapshot(controlPage);
    assert.ok(
      controlSnapshot.targetFontLoadedCount > 0,
      'Control run must have Cormorant Garamond font loaded'
    );
    await controlPage.close();

    // 2. Delayed Font Run — hold cormorant-garamond-*.woff2 until after first measure completes
    const delayedPage = await browser.newPage();
    const heldFontRequests: HTTPRequest[] = [];
    let holdTargetFonts = true;

    await delayedPage.setRequestInterception(true);
    delayedPage.on('request', (req) => {
      const reqUrl = req.url();
      if (holdTargetFonts && reqUrl.includes('/fonts/cormorant-garamond-') && reqUrl.endsWith('.woff2')) {
        heldFontRequests.push(req);
        return;
      }
      if (
        reqUrl.startsWith(origin) ||
        reqUrl.startsWith('data:') ||
        reqUrl.startsWith('blob:')
      ) {
        void req.continue().catch(() => {});
        return;
      }
      void req.abort('blockedbyclient').catch(() => {});
    });

    await delayedPage.evaluateOnNewDocument((docPayload: DocumentData) => {
      localStorage.setItem('genovadoc_documents_v1', JSON.stringify([docPayload]));
      (window as any).__TEST_FONTS_READY_COUNT__ = 0;
      window.addEventListener('genova:fonts-ready', () => {
        (window as any).__TEST_FONTS_READY_COUNT__ += 1;
      });
    }, doc);

    await delayedPage.goto(`${origin}/builder`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await delayedPage.waitForSelector('#document-preview-root .a4-page-sheet', { timeout: 20000 });

    // Wait long enough for initial layoutPaginatedDocument + 150ms safety measure using fallback font metrics,
    // while Cormorant Garamond woff2 requests remain held in flight.
    await sleep(500);
    assert.ok(
      heldFontRequests.length > 0,
      'Expected Cormorant Garamond .woff2 font requests to be intercepted while held'
    );

    const beforeFontSnapshot = await readPreviewSnapshot(delayedPage);
    assert.strictEqual(
      beforeFontSnapshot.targetFontLoadedCount,
      0,
      'Cormorant Garamond should not yet be loaded while requests are held'
    );

    // Release delayed Cormorant Garamond font responses now
    holdTargetFonts = false;
    for (const req of heldFontRequests.splice(0, heldFontRequests.length)) {
      void req.continue().catch(() => {});
    }

    // Wait for late fonts to finish loading + debounced genova:fonts-ready + 2 rAF settle
    await delayedPage.waitForFunction(
      (prevCount: number) =>
        Array.from(document.fonts).some(
          (f) => f.family.replace(/['"]/g, '') === 'Cormorant Garamond' && f.status === 'loaded'
        ) && Number((window as any).__TEST_FONTS_READY_COUNT__ || 0) > prevCount,
      { timeout: 15000 },
      beforeFontSnapshot.fontsReadyEvents
    );
    await delayedPage.waitForSelector('#document-preview-root [data-pagination-settled="true"]', {
      timeout: 15000,
    });
    await sleep(300);

    const afterFontSnapshot = await readPreviewSnapshot(delayedPage);

    // Wait another 500ms to assert zero infinite re-measure / dispatch loop
    await sleep(500);
    const settledLaterSnapshot = await readPreviewSnapshot(delayedPage);

    await delayedPage.close();

    console.log(
      `  Control (fonts ready upfront): pages=${controlSnapshot.pageCount}, autofitLevel=${controlSnapshot.autofitLevel}, spacers=${JSON.stringify(controlSnapshot.spacerOffsets)}, events=${controlSnapshot.fontsReadyEvents}`
    );
    console.log(
      `  Delayed (before font load):    pages=${beforeFontSnapshot.pageCount}, autofitLevel=${beforeFontSnapshot.autofitLevel}, spacers=${JSON.stringify(beforeFontSnapshot.spacerOffsets)}, events=${beforeFontSnapshot.fontsReadyEvents}`
    );
    console.log(
      `  Delayed (after font load):     pages=${afterFontSnapshot.pageCount}, autofitLevel=${afterFontSnapshot.autofitLevel}, spacers=${JSON.stringify(afterFontSnapshot.spacerOffsets)}, events=${afterFontSnapshot.fontsReadyEvents}`
    );

    // Assertions:
    assert.ok(
      afterFontSnapshot.fontsReadyEvents > beforeFontSnapshot.fontsReadyEvents,
      `Expected genova:fonts-ready to fire after delayed font loaded (before=${beforeFontSnapshot.fontsReadyEvents}, after=${afterFontSnapshot.fontsReadyEvents})`
    );
    assert.strictEqual(
      settledLaterSnapshot.fontsReadyEvents,
      afterFontSnapshot.fontsReadyEvents,
      `Loop guard failed: genova:fonts-ready kept firing (${afterFontSnapshot.fontsReadyEvents} -> ${settledLaterSnapshot.fontsReadyEvents})`
    );
    assert.strictEqual(
      afterFontSnapshot.pageCount,
      controlSnapshot.pageCount,
      `Final page count (${afterFontSnapshot.pageCount}) must match upfront fonts-ready baseline (${controlSnapshot.pageCount})`
    );
    assert.deepStrictEqual(
      afterFontSnapshot.spacerOffsets,
      controlSnapshot.spacerOffsets,
      `Final page break spacers (${JSON.stringify(afterFontSnapshot.spacerOffsets)}) must match baseline (${JSON.stringify(controlSnapshot.spacerOffsets)})`
    );
    assert.strictEqual(
      afterFontSnapshot.autofitLevel,
      controlSnapshot.autofitLevel,
      `Final autofit level (${afterFontSnapshot.autofitLevel}) must match baseline (${controlSnapshot.autofitLevel})`
    );

    const breaksShifted =
      beforeFontSnapshot.pageCount !== afterFontSnapshot.pageCount ||
      JSON.stringify(beforeFontSnapshot.spacerOffsets) !==
        JSON.stringify(afterFontSnapshot.spacerOffsets);
    assert.ok(
      breaksShifted,
      `Expected late font arrival to re-paginate breaks/page count (before=${JSON.stringify(beforeFontSnapshot.spacerOffsets)}, after=${JSON.stringify(afterFontSnapshot.spacerOffsets)})`
    );
    console.log(
      `  Re-pagination delta detected on late font arrival: YES (spacers ${JSON.stringify(beforeFontSnapshot.spacerOffsets)} -> ${JSON.stringify(afterFontSnapshot.spacerOffsets)})`
    );
    console.log('✓ Browser integration test passed: late font triggered bounded re-measure and matched baseline 1:1.');
  } finally {
    await browser.close().catch(() => {});
    await closeServer();
  }
}

async function main(): Promise<void> {
  await runFontsReadyUnitTests();
  await runBrowserLateFontIntegrationTest();
  console.log('\n🎉 ALL LATE-FONT RE-MEASURE & LOOP GUARD TESTS PASSED!');
}

main().catch((err) => {
  console.error('❌ Late-font re-measure test failed:', err);
  process.exit(1);
});
