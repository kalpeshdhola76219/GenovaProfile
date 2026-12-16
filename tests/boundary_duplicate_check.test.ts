import assert from 'assert';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TEMPLATE_REGISTRY } from '../src/templates/registry';
import {
  calculateDocumentPagination,
  layoutPaginatedDocument,
  replayPaginationSpacers,
  EXPORT_A4_WIDTH_PX,
  EXPORT_A4_HEIGHT_PX,
  EXPORT_PAGE_TOP_MARGIN_PX,
  EXPORT_PAGE_BOTTOM_MARGIN_PX,
  EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX,
  resolvePageBottomMarginPx,
  SINGLE_COLUMN_AUTO_FIT_TEMPLATES,
  SIDEBAR_COLUMN_TEMPLATES,
  deduplicateSkillsForSingleColumn,
  deduplicateSkillsForSidebar,
} from '../src/services/paginationEngine';
import { DocumentData } from '../src/types/document';

console.log('================================================================');
console.log('DUPLICATE CONTENT & PAGE BOUNDARY SYNCHRONIZATION TEST SUITE');
console.log('================================================================\n');

// Specific bullet mentioned in user prompt
const TARGET_BULLET = 'Prepared MIS reports and supported reporting requirements.';

function createMockResumeWithTargetBullet(templateId: string): DocumentData {
  return {
    id: 'test-boundary-doc',
    type: 'resume',
    title: 'Financial Analyst Resume',
    templateId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    customization: {
      fontFamily: 'jakarta',
      fontSize: 'base',
      headingSize: 'lg',
      lineHeight: 'normal',
      margins: 'normal',
      sectionSpacing: 'normal',
      primaryColor: '#0f172a',
      accentColor: '#3b82f6',
      showPhoto: false,
    },
    personal: {
      fullName: 'Rahul Deshmukh',
      professionalTitle: 'Senior Financial Analyst',
    },
    contact: {
      email: 'rahul.deshmukh@example.com',
      phone: '+91 98200 12345',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
    },
    summary: 'Diligent Senior Financial Analyst with 7+ years of experience in corporate financial planning, variance analysis, MIS reporting, and capital budgeting.',
    experience: [
      {
        id: 'exp-1',
        company: 'Apex Global Financial Services',
        jobTitle: 'Senior Financial Analyst',
        location: 'Mumbai, India',
        startDate: '2021',
        endDate: 'Present',
        currentlyWorking: true,
        description: `• Spearheaded quarterly budget forecasting models for $120M annual portfolio.\n• Conducted detailed variance analysis across 14 operational business units.\n• ${TARGET_BULLET}\n• Automated monthly dashboard consolidation reducing manual effort by 22 hours per cycle.\n• Partnered with senior leadership to deliver executive briefing decks for board meetings.`,
        achievements: 'Ranked Best Performer in Corporate Finance division 2023',
      },
      {
        id: 'exp-2',
        company: 'Tata Consultancy Services',
        jobTitle: 'Financial Planning Associate',
        location: 'Pune, India',
        startDate: '2017',
        endDate: '2021',
        currentlyWorking: false,
        description: `• Managed general ledger accounts and balance sheet reconciliations.\n• Coordinated with statutory auditors for year-end compliance audits.\n• Generated weekly cash flow forecasting reports with 98% projection accuracy.\n• Streamlined vendor accounts payable workflow and invoice tracking.`,
        achievements: '',
      },
    ],
    education: [
      {
        id: 'edu-1',
        degree: 'Master of Business Administration (Finance)',
        institute: 'Jamnalal Bajaj Institute of Management Studies',
        location: 'Mumbai',
        startYear: '2015',
        endYear: '2017',
        score: 'CGPA: 8.8 / 10',
      },
      {
        id: 'edu-2',
        degree: 'Bachelor of Commerce (Accounting & Finance)',
        institute: 'University of Mumbai',
        location: 'Mumbai',
        startYear: '2012',
        endYear: '2015',
        score: 'First Class with Distinction',
      },
    ],
    skills: [
      { id: 's-1', name: 'Financial Modeling', category: 'technical' },
      { id: 's-2', name: 'MIS Reporting', category: 'technical' },
      { id: 's-3', name: 'Variance Analysis', category: 'technical' },
      { id: 's-4', name: 'SAP ERP', category: 'technical' },
      { id: 's-5', name: 'Advanced Excel & VBA', category: 'technical' },
      { id: 's-6', name: 'PowerBI Dashboards', category: 'technical' },
    ],
    projects: [
      {
        id: 'p-1',
        name: 'Automated Financial Dashboard Suite',
        role: 'Project Lead',
        technologies: 'PowerBI, SQL, Advanced Excel',
        description: 'Engineered unified financial performance tracking system connecting data across 5 enterprise accounting systems.',
      },
    ],
    certifications: [
      { id: 'c-1', name: 'Chartered Financial Analyst (CFA) Level II', issuer: 'CFA Institute', issueDate: '2020' },
    ],
    achievements: [],
    family: {},
    marriage: {},
    customSections: [],
  };
}

// 1. Test mathematical guarantee of non-overlapping page breaks
console.log('Test 1: Mathematical Non-Overlap Verification');
{
  const mockDOM = {
    scrollHeight: 1850,
    offsetHeight: 1850,
    getBoundingClientRect: () => ({ top: 0, bottom: 1850, left: 0, right: 800, width: 800, height: 1850 }),
    querySelectorAll: () => [],
  } as unknown as HTMLElement;

  const result = calculateDocumentPagination(mockDOM);
  assert.ok(result.pageCount >= 2, 'Expected 2 pages for 1850px height');

  for (let i = 0; i < result.pageBreaks.length - 1; i++) {
    const cur = result.pageBreaks[i];
    const nxt = result.pageBreaks[i + 1];

    console.log(`  Page ${i + 1}: startY=${cur.startY}, endY=${cur.endY}, height=${cur.contentHeight}`);
    console.log(`  Page ${i + 2}: startY=${nxt.startY}, endY=${nxt.endY}, height=${nxt.contentHeight}`);

    // Core invariant: Next page startY must be greater than or equal to current page endY
    assert.ok(
      nxt.startY >= cur.endY,
      `FATAL: Overlapping page boundary detected! Page ${i + 1} endY (${cur.endY}) is greater than Page ${i + 2} startY (${nxt.startY})`
    );
  }
  console.log('✓ Passed: Strictly zero overlap between all consecutive page boundaries.\n');
}

// 2. Test Simulated Bullet-Level Boundary with TARGET_BULLET (using shared 794x1123, 36/40 export pagination)
console.log(`Test 2: Verifying Target Bullet "${TARGET_BULLET}"`);
{
  const exp1HeaderTop = 500;
  const exp1HeaderBottom = 540;

  const b1Top = 550, b1Bottom = 590;
  const b2Top = 600, b2Bottom = 640;
  // TARGET_BULLET: ends at 1070 <= pageEnd (1123 - 40 = 1083), fits on Page 1
  const bTargetTop = 1030, bTargetBottom = 1070;
  // Next bullet: crosses pageEnd=1083 -> pushed via spacer to Page 2 (1123 + 36 = 1159)
  const bNextTop = 1085, bNextBottom = 1125;
  const b5Top = 1140, b5Bottom = 1180;

  const mkBullet = (top: number, bottom: number, text: string) => ({
    tagName: 'DIV',
    className: 'flex items-start gap-1.5 leading-relaxed',
    textContent: text,
    style: {} as Record<string, string>,
    children: [],
    hasAttribute: (a: string) => a === 'data-bullet',
    setAttribute: () => {},
    getBoundingClientRect: () => ({ top, bottom, left: 0, right: 794, width: 794, height: bottom - top }),
  });

  const mockHeadingEl = {
    tagName: 'H2',
    textContent: 'Professional Experience',
    style: {} as Record<string, string>,
    children: [],
    hasAttribute: () => false,
    setAttribute: () => {},
    getBoundingClientRect: () => ({ top: 460, bottom: 490, left: 0, right: 794, width: 794, height: 30 }),
  };

  const mockB1 = mkBullet(b1Top, b1Bottom, 'Bullet 1');
  const mockB2 = mkBullet(b2Top, b2Bottom, 'Bullet 2');
  const mockTargetBulletEl = mkBullet(bTargetTop, bTargetBottom, TARGET_BULLET);
  const mockNextBulletEl = mkBullet(bNextTop, bNextBottom, 'Automated monthly dashboard consolidation...');
  const mockB5 = mkBullet(b5Top, b5Bottom, 'Bullet 5');
  const bulletList = [mockB1, mockB2, mockTargetBulletEl, mockNextBulletEl, mockB5];

  const mockEntryEl = {
    tagName: 'DIV',
    className: 'space-y-3',
    style: {} as Record<string, string>,
    children: bulletList,
    hasAttribute: (a: string) => a === 'data-entry',
    setAttribute: () => {},
    contains: (c: any) => bulletList.includes(c),
    firstElementChild: {
      getBoundingClientRect: () => ({ top: exp1HeaderTop, bottom: exp1HeaderBottom, left: 0, right: 794, width: 794, height: 40 }),
    },
    querySelector: () => null,
    querySelectorAll: (sel: string) => {
      if (sel.includes('data-bullet') || sel.includes('li')) return bulletList;
      return [];
    },
    getBoundingClientRect: () => ({ top: exp1HeaderTop, bottom: 1300, left: 0, right: 794, width: 794, height: 800 }),
  };

  const allNodes = [mockHeadingEl, mockEntryEl, ...bulletList];
  const mockContainer = {
    scrollHeight: 1900,
    offsetHeight: 1900,
    getBoundingClientRect: () => ({ top: 0, bottom: 1900, left: 0, right: 794, width: 794, height: 1900 }),
    querySelectorAll: (selector: string) => {
      if (selector === '*') return allNodes;
      if (selector.includes('[data-entry]') && !selector.includes('h1')) return [mockEntryEl];
      if (selector.includes('h1, h2, h3') && selector.includes('[data-entry]')) return [mockHeadingEl, mockEntryEl];
      if (selector.includes('h1, h2, h3')) return [mockHeadingEl, ...bulletList];
      if (selector.includes('data-bullet') || selector.includes('li')) return bulletList;
      return [];
    },
  } as unknown as HTMLElement;

  const result = calculateDocumentPagination(mockContainer);
  console.log(`  Pagination calculated: ${result.pageCount} pages`);
  const page1 = result.pageBreaks[0];
  const page2 = result.pageBreaks[1];

  assert.ok(result.pageCount >= 2, 'Expected >= 2 pages');
  // Target bullet stays untouched on Page 1 (no marginTop spacer)
  assert.strictEqual(mockTargetBulletEl.style.marginTop || '', '', 'Target bullet must remain on Page 1 without spacer');
  assert.ok(
    bTargetBottom <= EXPORT_A4_HEIGHT_PX - EXPORT_PAGE_BOTTOM_MARGIN_PX && bTargetBottom <= page1.endY,
    `Target bullet bottom (${bTargetBottom}) must fit cleanly within Page 1 [0, ${page1.endY}]`
  );
  // Next bullet gets pushed by spacer to Page 2 top (1123 + 36 = 1159)
  const nextMargin = parseFloat(mockNextBulletEl.style.marginTop || '0');
  assert.ok(
    nextMargin > 0 && bNextTop + nextMargin >= page2.startY + EXPORT_PAGE_TOP_MARGIN_PX,
    `Next bullet must be pushed to Page 2 top margin (got marginTop=${nextMargin}, shiftedTop=${bNextTop + nextMargin})`
  );

  console.log('✓ Passed: Target bullet appears exclusively on Page 1 and next bullet shifts cleanly to Page 2.\n');
}

// 3. Test Across All 21 Resume Templates
console.log('Test 3: Rendering & Content Single-Appearance Audit Across All 21 Templates');
const resumeTemplates = TEMPLATE_REGISTRY.filter((t) => t.type === 'resume');

resumeTemplates.forEach((t, index) => {
  const doc = createMockResumeWithTargetBullet(t.id);
  const TemplateComp = t.component;

  const html = renderToStaticMarkup(React.createElement(TemplateComp, { data: doc }));

  // Verify target bullet exists in the rendered template
  const occurrences = (html.match(/Prepared MIS reports and supported reporting requirements\./g) || []).length;
  assert.strictEqual(
    occurrences,
    1,
    `Template ${t.id} rendered target bullet ${occurrences} times in single render (expected exactly 1)`
  );

  // Verify single occurrence of 'Present' (1 active role must never duplicate 'Present')
  const presentMatches = html.match(/\bPresent\b/g) || [];
  assert.strictEqual(
    presentMatches.length,
    1,
    `Template ${t.id} rendered 'Present' ${presentMatches.length} times (expected exactly 1)`
  );

  // Verify personal name and experience entries
  const plainText = html.replace(/<[^>]+>/g, '');
  assert.ok(plainText.includes('Rahul Deshmukh'), `Template ${t.id} missing personal name`);
  assert.ok(html.includes('Apex Global Financial Services'), `Template ${t.id} missing experience 1`);
  assert.ok(html.includes('Tata Consultancy Services'), `Template ${t.id} missing experience 2`);
  assert.ok(html.includes('Jamnalal Bajaj Institute'), `Template ${t.id} missing education`);

  console.log(`  [${index + 1}/${resumeTemplates.length}] Template '${t.id}' passed single-occurrence content & Present audit.`);
});

// 4. Test Atomic Entry Handling & flex-shrink-0 Protection at Page Boundary
console.log('\nTest 4: Atomic Entry (break-inside: avoid) & Right-Column flex-shrink-0 Lock');
{
  const entryStyle: Record<string, string> = {};
  const rightColStyle: Record<string, string> = {};
  const mockRightCol = {
    tagName: 'TD',
    style: rightColStyle,
    getBoundingClientRect: () => ({ top: 960, bottom: 980, left: 650, right: 794, width: 144, height: 20 }),
  };
  const mockAtomicEntry = {
    tagName: 'DIV',
    style: entryStyle,
    hasAttribute: (a: string) => a === 'data-entry',
    setAttribute: () => {},
    getBoundingClientRect: () => ({ top: 960, bottom: 1200, left: 0, right: 794, width: 794, height: 240 }),
    querySelector: () => null,
    querySelectorAll: (selector: string) => (selector.includes('data-right-col') ? [mockRightCol] : []),
  };
  const mockContainer = {
    scrollHeight: 1600,
    offsetHeight: 1600,
    getBoundingClientRect: () => ({ top: 0, bottom: 1600, left: 0, right: 794, width: 794, height: 1600 }),
    querySelectorAll: (selector: string) => {
      if (selector === '*') return [mockAtomicEntry];
      if (selector.includes('data-entry')) return [mockAtomicEntry];
      return [];
    },
  } as unknown as HTMLElement;

  const result = calculateDocumentPagination(mockContainer);
  assert.strictEqual(entryStyle.breakInside, 'avoid', 'Atomic entry must have breakInside = avoid');
  assert.strictEqual(rightColStyle.flexShrink, '0', 'Right date/link column must enforce flexShrink = 0');
  assert.ok(result.pageCount >= 2, 'Expected 2 pages for 1600px container');
  const pushedMt = parseFloat(entryStyle.marginTop || '0');
  assert.strictEqual(
    960 + pushedMt,
    EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX,
    `Atomic entry (top=960) crossing page boundary must be spaced to Page 2 top (${EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX})`
  );
  assert.ok(
    result.pageBreaks[1].startY >= result.pageBreaks[0].endY,
    'Page 2 startY must never overlap Page 1 endY'
  );
  console.log('✓ Passed: Atomic entry moved cleanly to Page 2 with break-inside: avoid and flex-shrink: 0.');
}

// 5. Test Zero Stray Separators (' | ', ' • ', ' - Present') When Optional Fields Are Empty
console.log('\nTest 5: Zero Stray Separators Audit Across All 21 Resume Templates');
resumeTemplates.forEach((t) => {
  const sparseDoc = createMockResumeWithTargetBullet(t.id);
  sparseDoc.personal.professionalTitle = '';
  sparseDoc.contact = {
    email: '',
    phone: '+91 98200 12345',
    city: '',
    state: '',
    country: '',
    linkedin: '',
    portfolio: '',
    website: '',
  };
  sparseDoc.experience = [
    {
      id: 'exp-sparse-1',
      company: '',
      jobTitle: 'Financial Analyst',
      location: '',
      startDate: '',
      endDate: '',
      currentlyWorking: false,
      description: 'Prepared quarterly variance analysis.',
      achievements: '',
    },
    {
      id: 'exp-sparse-2',
      company: 'Apex Corp',
      jobTitle: '',
      location: 'Surat',
      startDate: '',
      endDate: '',
      currentlyWorking: false,
      description: 'Supported reporting.',
      achievements: '',
    },
  ];
  sparseDoc.education = [
    {
      id: 'edu-sparse-1',
      degree: 'B.Com',
      institute: '',
      location: '',
      startYear: '',
      endYear: '',
      score: '',
    },
  ];
  sparseDoc.certifications = [];

  const html = renderToStaticMarkup(React.createElement(t.component, { data: sparseDoc }));
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&bull;/g, '•').replace(/&ndash;/g, '–').replace(/\s+/g, ' ');

  assert.ok(!/\|\s*$/.test(text) && !text.includes(' | '), `[${t.id}] Found stray ' | ' separator in sparse resume: ${text}`);
  assert.ok(!/\s•\s*\+91/.test(text), `[${t.id}] Found leading stray bullet before phone when email is empty`);
  assert.ok(!/Financial Analyst\s*[,•@|]\s*Prepared/.test(text), `[${t.id}] Found trailing separator after jobTitle when company is empty`);
  assert.ok(!/\bPresent\b/.test(text), `[${t.id}] Rendered 'Present' even though dates and currentlyWorking were empty`);
});
console.log('✓ Passed: Zero stray separators or phantom Present strings across all 21 templates.');

// 6. Test Unified Export Pagination Break Rules (Large >580px Bullet Split, Compact <=580px Atomicity, Orphan Heading Guard, 3-Page Flow)
console.log('\nTest 6: Unified Export Pagination Rules (>580px Bullet Split, Compact Atomicity & Orphan Guard)');
{
  const makeEntry = (opts: {
    top: number;
    headerBottom: number;
    bulletTops: Array<[number, number]>;
    bottom?: number;
  }) => {
    const bulletEls = opts.bulletTops.map(([t, b], idx) => ({
      tagName: 'DIV',
      textContent: `Bullet ${idx + 1}`,
      style: {} as Record<string, string>,
      children: [],
      hasAttribute: (attr: string) => attr === 'data-bullet',
      setAttribute: () => {},
      getBoundingClientRect: () => ({ top: t, bottom: b, left: 0, right: 794, width: 794, height: b - t }),
    }));
    const entryBottom = opts.bottom ?? opts.bulletTops[opts.bulletTops.length - 1][1];
    return {
      tagName: 'DIV',
      style: {} as Record<string, string>,
      children: bulletEls,
      hasAttribute: (attr: string) => attr === 'data-entry',
      setAttribute: () => {},
      contains: (c: any) => bulletEls.includes(c),
      firstElementChild: {
        getBoundingClientRect: () => ({
          top: opts.top,
          bottom: opts.headerBottom,
          left: 0,
          right: 794,
          width: 794,
          height: opts.headerBottom - opts.top,
        }),
      },
      querySelector: (sel: string) => (sel.includes('data-bullet') || sel.includes('li') ? bulletEls[0] || null : null),
      querySelectorAll: (sel: string) => {
        if (sel.includes('data-bullet') || sel.includes('li')) return bulletEls;
        return [];
      },
      getBoundingClientRect: () => ({
        top: opts.top,
        bottom: entryBottom,
        left: 0,
        right: 794,
        width: 794,
        height: entryBottom - opts.top,
      }),
      _bullets: bulletEls,
    };
  };

  const makeContainer = (
    totalHeight: number,
    entries: any[],
    headings: Array<{ top: number; bottom: number; text: string }> = []
  ) => {
    const headingEls = headings.map((h) => ({
      tagName: 'H2',
      textContent: h.text,
      style: {} as Record<string, string>,
      children: [],
      hasAttribute: () => false,
      setAttribute: () => {},
      contains: () => false,
      getBoundingClientRect: () => ({
        top: h.top,
        bottom: h.bottom,
        left: 0,
        right: 794,
        width: 794,
        height: h.bottom - h.top,
      }),
    }));
    const allBullets = entries.flatMap((e) => e._bullets || []);
    const allNodes = [...headingEls, ...entries, ...allBullets];
    return {
      scrollHeight: totalHeight,
      offsetHeight: totalHeight,
      getBoundingClientRect: () => ({
        top: 0,
        bottom: totalHeight,
        left: 0,
        right: 794,
        width: 794,
        height: totalHeight,
      }),
      querySelectorAll: (sel: string) => {
        if (sel === '*') return allNodes;
        if (sel.includes('[data-entry]') && sel.includes('h1, h2, h3')) return [...headingEls, ...entries];
        if (sel.includes('[data-entry]')) return entries;
        if (sel.includes('h1, h2, h3')) return [...headingEls, ...allBullets];
        if (sel.includes('[data-bullet]')) return allBullets;
        return [];
      },
      _headings: headingEls,
    } as unknown as HTMLElement & { _headings: any[] };
  };

  // 6a: Large entry (> 580px tall, >= 2 bullets) starting at y=550 -> splits cleanly between bullets near 1083
  const largeBullets: Array<[number, number]> = Array.from({ length: 18 }, (_, i) => {
    const t = 580 + i * 35;
    return [t, t + 28] as [number, number];
  }); // 580..1203, height = 653px (> 580px)
  const largeJob = makeEntry({ top: 550, headerBottom: 574, bulletTops: largeBullets });
  const res6a = calculateDocumentPagination(makeContainer(1600, [largeJob]));
  const pushedLargeBulletIdx = largeJob._bullets.findIndex((b) => parseFloat(b.style.marginTop || '0') > 0);
  assert.ok(
    pushedLargeBulletIdx > 0 && largeBullets[pushedLargeBulletIdx - 1][1] <= 1083,
    `6a: Expected large (>580px) entry to split between bullets near Page 1 bottom 1083 (pushedIdx=${pushedLargeBulletIdx})`
  );
  assert.strictEqual(largeJob.style.marginTop || '', '', '6a: Entry header + early bullets must stay on Page 1');
  assert.ok(res6a.pageBreaks[1].startY >= res6a.pageBreaks[0].endY, '6a: Page 2 startY must be >= Page 1 endY');

  // 6b: Compact entry (<= 580px tall) crossing pageEnd=1083 stays atomic and moves wholly to Page 2 (1159)
  const compactJob = makeEntry({
    top: 980,
    headerBottom: 1004,
    bulletTops: [
      [1010, 1035],
      [1040, 1065],
      [1070, 1100],
    ],
  });
  const res6b = calculateDocumentPagination(makeContainer(1600, [compactJob]));
  const compactMt = parseFloat(compactJob.style.marginTop || '0');
  assert.strictEqual(
    980 + compactMt,
    EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX,
    `6b: Compact entry (<=580px) must stay atomic and shift wholly to Page 2 top (${EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX})`
  );
  assert.ok(res6b.pageCount >= 2, '6b: Expected >= 2 pages');

  // 6c: Lone heading + compact entry guard — heading (< 50px above) + entry crossing 1083 move together
  const orphanHeading = { top: 1015, bottom: 1035, text: 'Additional Experience' };
  const orphanJob = makeEntry({
    top: 1045,
    headerBottom: 1070,
    bulletTops: [
      [1074, 1086],
      [1090, 1110],
    ],
  });
  const c6c = makeContainer(1600, [orphanJob], [orphanHeading]);
  calculateDocumentPagination(c6c);
  const headingMt = parseFloat(c6c._headings[0].style.marginTop || '0');
  assert.strictEqual(
    1015 + headingMt,
    EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX,
    `6c: Lone heading + entry must move together to Page 2 top (got ${1015 + headingMt})`
  );

  // 6d: Large (>580px) entry whose very first bullet already overflows pageEnd=1083 -> whole entry moves to Page 2
  const headOrphanJob = makeEntry({
    top: 1045,
    headerBottom: 1070,
    bulletTops: Array.from({ length: 20 }, (_, i) => [1075 + i * 32, 1100 + i * 32] as [number, number]),
  });
  calculateDocumentPagination(makeContainer(2200, [headOrphanJob]));
  const headOrphanMt = parseFloat(headOrphanJob.style.marginTop || '0');
  assert.strictEqual(
    1045 + headOrphanMt,
    EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX,
    `6d: Whole entry must move to Page 2 when first bullet does not fit (got ${1045 + headOrphanMt})`
  );

  // 6e: 3-page continuation — long job (> 580px) continues across Page 1, Page 2, and Page 3 without repeating header
  const megaBullets: Array<[number, number]> = Array.from({ length: 45 }, (_, i) => {
    const t = 850 + i * 35;
    return [t, t + 28] as [number, number];
  }); // 850..2420
  const megaJob = makeEntry({ top: 820, headerBottom: 844, bulletTops: megaBullets });
  const res6e = calculateDocumentPagination(makeContainer(2600, [megaJob]));
  assert.ok(res6e.pageCount >= 3, `6e: Expected >= 3 pages (got ${res6e.pageCount})`);
  assert.ok((res6e.spacers?.length || 0) >= 2, '6e: Expected spacers at both Page 1->2 and Page 2->3 boundaries');
  assert.ok(res6e.pageBreaks[2].startY >= res6e.pageBreaks[1].endY, '6e: Page 3 must not overlap Page 2');

  console.log('✓ Passed: Unified export pagination rules (>580px bullet split, compact atomicity, orphan guard, 3-page flow).\n');
}

// 7. Test Single-Column Auto-Fit Scope, Skills Deduplication, Compact Skills Atomic Protection & 5+ Page Hint
console.log('Test 7: Single-Column Auto-Fit Scope, Skills Dedup & Compact Block Protection');
{
  const expected17 = [
    'resume-ats-professional',
    'resume-ats-basic',
    'resume-ats',
    'resume-minimal',
    'resume-professional',
    'resume-executive',
    'resume-modern-corporate',
    'resume-clean',
    'resume-finance',
    'resume-fresh-graduate',
    'resume-it',
    'resume-prem-minimal-executive',
    'resume-prem-tech-lead',
    'resume-prem-consultant',
    'resume-executive-premium',
    'resume-photo-clean-header',
    'resume-photo-creative-portrait',
  ];
  const sidebar7 = [
    'resume-two-column',
    'resume-monaco-sovereign',
    'resume-prem-creative-lead',
    'resume-prem-international',
    'resume-creative',
    'resume-photo-euro-cv',
    'resume-photo-executive-sidebar',
  ];

  assert.strictEqual(SINGLE_COLUMN_AUTO_FIT_TEMPLATES.size, 17, 'Auto-fit scope must contain exactly 17 single-column templates');
  for (const id of expected17) {
    assert.ok(SINGLE_COLUMN_AUTO_FIT_TEMPLATES.has(id), `Expected ${id} in SINGLE_COLUMN_AUTO_FIT_TEMPLATES`);
  }
  for (const id of sidebar7) {
    assert.ok(!SINGLE_COLUMN_AUTO_FIT_TEMPLATES.has(id), `Sidebar template ${id} must NOT be in SINGLE_COLUMN_AUTO_FIT_TEMPLATES`);
  }

  // Case-insensitive skill deduplication on single-column templates only
  const docWithDupes = createMockResumeWithTargetBullet('resume-prem-minimal-executive');
  docWithDupes.skills = [
    { id: '1', name: 'TypeScript', category: 'technical' },
    { id: '2', name: 'typescript ', category: 'technical' },
    { id: '3', name: 'REACT', category: 'technical' },
    { id: '4', name: 'react', category: 'technical' },
    { id: '5', name: 'Docker', category: 'technical' },
  ];
  const dedupedSingle = deduplicateSkillsForSingleColumn(docWithDupes);
  assert.deepStrictEqual(
    dedupedSingle.skills.map((s) => s.name),
    ['TypeScript', 'REACT', 'Docker'],
    'Must remove duplicate skills case-insensitively while preserving first occurrence'
  );

  const sidebarDocWithDupes = { ...docWithDupes, templateId: 'resume-two-column' };
  const untouchedSidebar = deduplicateSkillsForSingleColumn(sidebarDocWithDupes);
  assert.strictEqual(untouchedSidebar.skills.length, 5, 'Sidebar templates must remain untouched by single-column dedup');

  // Compact .avoid-break Skills block (<= 320px) containing an H2 must stay atomic and shift to Page 2
  const mockSkillsHeading = {
    tagName: 'H2',
    textContent: 'Core Skills',
    style: {} as Record<string, string>,
    children: [],
    hasAttribute: () => false,
    setAttribute: () => {},
    contains: () => false,
    getBoundingClientRect: () => ({ top: 1020, bottom: 1040, left: 0, right: 794, width: 794, height: 20 }),
  };
  const mockSkillsParagraph = {
    tagName: 'P',
    textContent: 'TypeScript • React • Node.js • PostgreSQL • Kubernetes • Terraform',
    style: {} as Record<string, string>,
    children: [],
    hasAttribute: () => false,
    setAttribute: () => {},
    closest: () => null,
    getBoundingClientRect: () => ({ top: 1046, bottom: 1110, left: 0, right: 794, width: 794, height: 64 }),
  };
  const mockSkillsSection = {
    tagName: 'DIV',
    className: 'mb-4 avoid-break no-justify',
    style: {} as Record<string, string>,
    children: [mockSkillsHeading, mockSkillsParagraph],
    hasAttribute: () => false,
    setAttribute: () => {},
    contains: (c: any) => c === mockSkillsHeading || c === mockSkillsParagraph,
    querySelector: () => null,
    getBoundingClientRect: () => ({ top: 1020, bottom: 1110, left: 0, right: 794, width: 794, height: 90 }),
  };
  const allSkillNodes = [mockSkillsSection, mockSkillsHeading, mockSkillsParagraph];
  const mockSkillsContainer = {
    scrollHeight: 1350,
    offsetHeight: 1350,
    getBoundingClientRect: () => ({ top: 0, bottom: 1350, left: 0, right: 794, width: 794, height: 1350 }),
    querySelectorAll: (sel: string) => {
      if (sel === '*') return allSkillNodes;
      if (sel.includes('h1, h2, h3') && sel.includes('.avoid-break')) return [mockSkillsHeading, mockSkillsSection];
      if (sel.includes('h1, h2, h3')) return [mockSkillsHeading, mockSkillsParagraph];
      if (sel.includes('.avoid-break')) return [mockSkillsSection];
      if (sel === 'p') return [mockSkillsParagraph];
      return [];
    },
  } as unknown as HTMLElement;

  calculateDocumentPagination(mockSkillsContainer);
  const skillsHeadingMt = parseFloat(mockSkillsHeading.style.marginTop || '0');
  const skillsSecMt = parseFloat(mockSkillsSection.style.marginTop || '0');
  assert.ok(
    1020 + Math.max(skillsHeadingMt, skillsSecMt) >= EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX,
    `Compact Skills block crossing boundary must move whole to Page 2 top (headingMt=${skillsHeadingMt}, secMt=${skillsSecMt})`
  );

  // Verify PaginatedDocumentPreview & ResumeForm wiring invariants
  const previewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/preview/PaginatedDocumentPreview.tsx'), 'utf8');
  const formSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/forms/ResumeForm.tsx'), 'utf8');
  const builderSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/builder/DocumentBuilder.tsx'), 'utf8');

  assert.ok(previewSrc.includes('overflow-wrap: anywhere'), 'Preview must wrap long skill/bullet tokens cleanly');
  assert.ok(!previewSrc.includes('Math.min(1065'), 'Preview must not clip continuation viewport at 1065px');
  assert.ok(previewSrc.includes('font-size: 10px !important'), 'Minimum compacted body font must not go below 10px');
  assert.ok(
    formSrc.includes('Your resume is very long - 1 to 2 pages is best for ATS'),
    'ResumeForm must include soft 5+ page ATS length hint'
  );
  assert.ok(
    builderSrc.includes('pageCount={pageCount}'),
    'DocumentBuilder must pass pageCount to ResumeForm'
  );

  console.log('✓ Passed: Single-column scope, case-insensitive skills dedup, compact Skills protection, and 5+ page hint.\n');
}

// 8. Test Sidebar/Column Templates, Shared Preview/PDF Engine Wiring, and Spacer Replay Parity
console.log('Test 8: Unified Preview/PDF Pagination Parity & Spacer Replay Verification');
{
  const sidebar7 = [
    'resume-two-column',
    'resume-monaco-sovereign',
    'resume-prem-creative-lead',
    'resume-prem-international',
    'resume-creative',
    'resume-photo-euro-cv',
    'resume-photo-executive-sidebar',
  ];
  assert.strictEqual(SIDEBAR_COLUMN_TEMPLATES.size, 7, 'Sidebar auto-fit scope must contain exactly 7 templates');
  for (const id of sidebar7) {
    assert.ok(SIDEBAR_COLUMN_TEMPLATES.has(id), `Expected ${id} in SIDEBAR_COLUMN_TEMPLATES`);
    assert.ok(!SINGLE_COLUMN_AUTO_FIT_TEMPLATES.has(id), `${id} must not overlap SINGLE_COLUMN_AUTO_FIT_TEMPLATES`);
  }

  // Case-insensitive skill deduplication on sidebar templates
  const sidebarDocWithDupes = createMockResumeWithTargetBullet('resume-monaco-sovereign');
  sidebarDocWithDupes.skills = [
    { id: '1', name: 'M&A Strategy', category: 'technical' },
    { id: '2', name: 'm&a strategy ', category: 'technical' },
    { id: '3', name: 'Financial Modeling', category: 'technical' },
  ];
  const dedupedSidebar = deduplicateSkillsForSidebar(sidebarDocWithDupes);
  assert.deepStrictEqual(
    dedupedSidebar.skills.map((s) => s.name),
    ['M&A Strategy', 'Financial Modeling'],
    'Sidebar skill deduplication must remove duplicate skills case-insensitively'
  );

  // Verify markup contracts across all 7 sidebar templates
  const sixSplitCol = [
    'resume-two-column',
    'resume-monaco-sovereign',
    'resume-prem-creative-lead',
    'resume-prem-international',
    'resume-photo-euro-cv',
    'resume-photo-executive-sidebar',
  ];
  for (const id of sidebar7) {
    const reg = TEMPLATE_REGISTRY.find((t) => t.id === id);
    assert.ok(reg, `Template ${id} must exist in registry`);
    const html = renderToStaticMarkup(React.createElement(reg.component, { data: createMockResumeWithTargetBullet(id) }));
    assert.ok(html.includes('data-header-block="true"'), `${id} must mark its header block`);
    if (sixSplitCol.includes(id)) {
      assert.ok(html.includes('data-column="main"'), `${id} must mark data-column="main"`);
      assert.ok(html.includes('data-column="sidebar"'), `${id} must mark data-column="sidebar"`);
      assert.ok(html.includes('data-col-viewport="main"'), `${id} must render [data-col-viewport="main"]`);
      assert.ok(html.includes('data-col-viewport="sidebar"'), `${id} must render [data-col-viewport="sidebar"]`);
      assert.ok(html.includes('data-col-flow="main"'), `${id} must render [data-col-flow="main"]`);
      assert.ok(html.includes('data-col-flow="sidebar"'), `${id} must render [data-col-flow="sidebar"]`);
    }
  }

  // Verify layoutPaginatedDocument + replayPaginationSpacers produce identical spacer margins across Preview and Export
  const mkNode = (top: number, bottom: number, entry = false) => ({
    tagName: 'DIV',
    style: {} as Record<string, string>,
    children: [],
    hasAttribute: (a: string) => (entry ? a === 'data-entry' : false),
    setAttribute: () => {},
    removeAttribute: () => {},
    getAttribute: () => '',
    getBoundingClientRect: () => ({ top, bottom, left: 0, right: 794, width: 794, height: bottom - top }),
    querySelectorAll: () => [],
  });
  const e1 = mkNode(300, 500, true);
  const e2 = mkNode(1000, 1180, true); // crosses 1083 -> pushed to 1159
  const c1 = mkNode(300, 500, true);
  const c2 = mkNode(1000, 1180, true);
  const mkFlowMock = (nodes: any[]) =>
    ({
      scrollHeight: 1500,
      offsetHeight: 1500,
      getBoundingClientRect: () => ({ top: 0, bottom: 1500, left: 0, right: 794, width: 794, height: 1500 }),
      querySelectorAll: (sel: string) => {
        if (sel === '*') return nodes;
        if (sel.includes('data-entry')) return nodes;
        return [];
      },
    }) as unknown as HTMLElement;

  const measureResult = layoutPaginatedDocument(mkFlowMock([e1, e2]));
  assert.strictEqual(measureResult.pageCount, 2, 'Expected 2 pages');
  assert.strictEqual(measureResult.spacers?.length, 1, 'Expected 1 spacer for crossing entry');
  const previewClone = mkFlowMock([c1, c2]);
  replayPaginationSpacers(previewClone, measureResult.spacers);
  assert.strictEqual(
    c2.style.marginTop,
    e2.style.marginTop,
    'Replayed preview spacer marginTop must match export/measure spacer marginTop identically'
  );

  // Verify BOTH exportService.ts and PaginatedDocumentPreview.tsx call shared layoutPaginatedDocument with 794x1123 and 36/40 margins
  const previewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/preview/PaginatedDocumentPreview.tsx'), 'utf8');
  const exportSrc = fs.readFileSync(path.join(process.cwd(), 'src/services/exportService.ts'), 'utf8');

  assert.ok(!previewSrc.includes('data-html2canvas-ignore'), 'Preview-only data-html2canvas-ignore backdrops must be removed');
  assert.ok(!previewSrc.includes("marginTop: idx > 0 ? '32px'"), 'Preview-only 32px Page 2+ marginTop must be removed');
  assert.ok(previewSrc.includes('layoutPaginatedDocument'), 'Preview must call shared layoutPaginatedDocument');
  assert.ok(previewSrc.includes('replayPaginationSpacers'), 'Preview must replay exact spacers on visible sheets');
  assert.ok(previewSrc.includes('EXPORT_A4_WIDTH_PX'), 'Preview must use EXPORT_A4_WIDTH_PX (794px)');
  assert.ok(previewSrc.includes('EXPORT_A4_HEIGHT_PX'), 'Preview must use EXPORT_A4_HEIGHT_PX (1123px)');
  assert.ok(exportSrc.includes('layoutPaginatedDocument'), 'exportService.ts must call shared layoutPaginatedDocument');
  assert.ok(previewSrc.includes('SIDEBAR_AUTOFIT_CSS'), 'Sidebar auto-fit CSS must be wired');

  console.log('✓ Passed: Unified Preview == PDF parity, spacer replay, and 794x1123 shared geometry verified.\n');
}

// 9. Test Resume 24px Bottom Margin vs Non-Resume 40px Default Boundary Regression
console.log('Test 9: Resume 24px Bottom Margin & Non-Resume 40px Default Regression');
{
  // 9a: Centralized constants & explicit documentType resolver
  assert.strictEqual(EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX, 24, 'Resume bottom margin constant must be 24px');
  assert.strictEqual(EXPORT_PAGE_BOTTOM_MARGIN_PX, 40, 'Default non-resume bottom margin constant must remain 40px');
  assert.strictEqual(resolvePageBottomMarginPx('resume'), 24, 'resume must resolve to 24px bottom margin');
  assert.strictEqual(resolvePageBottomMarginPx('biodata'), 40, 'biodata must retain 40px bottom margin');
  assert.strictEqual(resolvePageBottomMarginPx('cover-letter'), 40, 'cover-letter must retain 40px bottom margin');
  assert.strictEqual(resolvePageBottomMarginPx('invitation'), 40, 'invitation must retain 40px bottom margin');
  assert.strictEqual(resolvePageBottomMarginPx(undefined), 40, 'undefined documentType must default safely to 40px');
  assert.strictEqual(resolvePageBottomMarginPx(null), 40, 'null documentType must default safely to 40px');
  assert.strictEqual(resolvePageBottomMarginPx(''), 40, 'empty documentType must default safely to 40px');

  const makeBoundaryMock = (entryTop: number, entryBottom: number) => {
    const entryNode = {
      tagName: 'DIV',
      className: 'avoid-break',
      textContent: 'Compact entry ending near page boundary',
      style: {} as Record<string, string>,
      children: [],
      hasAttribute: (a: string) => a === 'data-entry',
      setAttribute: () => {},
      removeAttribute: () => {},
      getAttribute: () => '',
      getBoundingClientRect: () => ({
        top: entryTop,
        bottom: entryBottom,
        left: 0,
        right: 794,
        width: 794,
        height: entryBottom - entryTop,
      }),
      querySelectorAll: () => [],
    };
    const totalHeight = Math.max(EXPORT_A4_HEIGHT_PX, entryBottom);
    const flowRoot = {
      scrollHeight: totalHeight,
      offsetHeight: totalHeight,
      getBoundingClientRect: () => ({
        top: 0,
        bottom: totalHeight,
        left: 0,
        right: 794,
        width: 794,
        height: totalHeight,
      }),
      querySelectorAll: (sel: string) => {
        if (sel === '*') return [entryNode];
        if (sel.includes('data-entry') || sel.includes('avoid-break') || sel.includes('div')) return [entryNode];
        return [];
      },
    } as unknown as HTMLElement;
    return { flowRoot, entryNode };
  };

  // 9b: Resume content ending at 1084px, 1092px, and 1099px MUST stay on Page 1
  const resumePageBottomLimit = EXPORT_A4_HEIGHT_PX - EXPORT_RESUME_PAGE_BOTTOM_MARGIN_PX; // 1099px
  assert.strictEqual(resumePageBottomLimit, 1099, 'Resume Page 1 bottom boundary must be 1099px');
  for (const bottomPx of [1084, 1092, 1099]) {
    const { flowRoot, entryNode } = makeBoundaryMock(bottomPx - 60, bottomPx);
    const res = layoutPaginatedDocument(flowRoot, {
      documentType: 'resume',
      applySpacers: true,
    });
    assert.strictEqual(
      res.pageCount,
      1,
      `Resume content ending at ${bottomPx}px (<= ${resumePageBottomLimit}px) must stay on Page 1 (got ${res.pageCount} pages)`
    );
    assert.strictEqual(
      entryNode.style.marginTop || '',
      '',
      `Resume content ending at ${bottomPx}px must not receive a page-break spacer`
    );
  }

  // 9c: Resume content exceeding 1099px (1100px, 1115px) MUST move cleanly to Page 2 (1123 + 36 = 1159px)
  for (const bottomPx of [1100, 1115]) {
    const entryTop = bottomPx - 60;
    const { flowRoot, entryNode } = makeBoundaryMock(entryTop, bottomPx);
    const res = layoutPaginatedDocument(flowRoot, {
      documentType: 'resume',
      applySpacers: true,
    });
    const pushedMt = parseFloat(entryNode.style.marginTop || '0');
    assert.strictEqual(
      res.pageCount,
      2,
      `Resume content ending at ${bottomPx}px (> ${resumePageBottomLimit}px) must move to Page 2 (got ${res.pageCount} pages)`
    );
    assert.strictEqual(
      entryTop + pushedMt,
      EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX,
      `Resume content ending at ${bottomPx}px must align cleanly to Page 2 top (${EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX}px, got ${entryTop + pushedMt}px)`
    );
  }

  // 9d: Non-resume & unknown document types MUST keep 40px bottom margin (boundary = 1083px)
  // Entry ending at 1090px (> 1083px, <= 1099px) must move to Page 2 for biodata, cover-letter, AND omitted options
  for (const labelAndOpts of [
    { label: 'biodata', opts: { documentType: 'biodata', applySpacers: true } },
    { label: 'cover-letter', opts: { documentType: 'cover-letter', applySpacers: true } },
    { label: 'unknown/default', opts: { applySpacers: true } },
  ]) {
    const entryTop = 1030;
    const { flowRoot, entryNode } = makeBoundaryMock(entryTop, 1090);
    const res = layoutPaginatedDocument(flowRoot, labelAndOpts.opts);
    const pushedMt = parseFloat(entryNode.style.marginTop || '0');
    assert.strictEqual(
      res.pageCount,
      2,
      `${labelAndOpts.label}: content ending at 1090px (> 1083px) must move to Page 2 under 40px default margin`
    );
    assert.strictEqual(
      entryTop + pushedMt,
      EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX,
      `${labelAndOpts.label}: pushed entry must align to Page 2 top (${EXPORT_A4_HEIGHT_PX + EXPORT_PAGE_TOP_MARGIN_PX}px)`
    );
  }

  // 9e: Preview and exportService both wire shared resolvePageBottomMarginPx and data-document-type
  const previewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/preview/PaginatedDocumentPreview.tsx'), 'utf8');
  const exportSrc = fs.readFileSync(path.join(process.cwd(), 'src/services/exportService.ts'), 'utf8');
  assert.ok(previewSrc.includes('resolvePageBottomMarginPx'), 'PaginatedDocumentPreview must use resolvePageBottomMarginPx');
  assert.ok(previewSrc.includes('data-document-type={data.type}'), 'PaginatedDocumentPreview must emit data-document-type on A4 sheets');
  assert.ok(exportSrc.includes('resolvePageBottomMarginPx'), 'exportService must use resolvePageBottomMarginPx');
  assert.ok(exportSrc.includes('data-document-type'), 'exportService must resolve documentType from sheet data-document-type');

  console.log('✓ Passed: Resume 24px bottom margin (1099px boundary) and non-resume/unknown 40px default verified.\n');
}

console.log('\n================================================================');
console.log('ALL VERIFICATION CHECKS PASSED: ZERO DUPLICATION CONFIRMED');
console.log('================================================================');
