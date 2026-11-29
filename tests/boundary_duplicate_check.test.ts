import assert from 'assert';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TEMPLATE_REGISTRY } from '../src/templates/registry';
import { calculateDocumentPagination, A4_DIMENSIONS } from '../src/services/paginationEngine';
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

// 2. Test Simulated Bullet-Level Boundary with TARGET_BULLET
console.log(`Test 2: Verifying Target Bullet "${TARGET_BULLET}"`);
{
  // Simulate DOM elements where TARGET_BULLET is positioned around 1040-1070px (near standard 1087px boundary)
  const headerTop = 200;
  const exp1HeaderTop = 500;
  const exp1HeaderBottom = 540;

  const b1Top = 550, b1Bottom = 590;
  const b2Top = 600, b2Bottom = 640;
  // TARGET_BULLET: ends right before boundary
  const bTargetTop = 1030, bTargetBottom = 1070;
  const bNextTop = 1085, bNextBottom = 1125;
  const b5Top = 1140, b5Bottom = 1180;

  const mockHeadingEl = {
    tagName: 'H2',
    textContent: 'Professional Experience',
    getBoundingClientRect: () => ({ top: 460, bottom: 490, left: 0, right: 800, width: 800, height: 30 }),
  };

  const mockTargetBulletEl = {
    tagName: 'DIV',
    className: 'flex items-start gap-1.5 leading-relaxed',
    textContent: TARGET_BULLET,
    getBoundingClientRect: () => ({ top: bTargetTop, bottom: bTargetBottom, left: 0, right: 800, width: 800, height: 40 }),
  };

  const mockNextBulletEl = {
    tagName: 'DIV',
    className: 'flex items-start gap-1.5 leading-relaxed',
    textContent: 'Automated monthly dashboard consolidation...',
    getBoundingClientRect: () => ({ top: bNextTop, bottom: bNextBottom, left: 0, right: 800, width: 800, height: 40 }),
  };

  const mockEntryEl = {
    tagName: 'DIV',
    className: 'space-y-3',
    firstElementChild: {
      getBoundingClientRect: () => ({ top: exp1HeaderTop, bottom: exp1HeaderBottom, left: 0, right: 800, width: 800, height: 40 }),
    },
    querySelector: (sel: string) => {
      if (sel === '.flex.justify-between') {
        return {
          getBoundingClientRect: () => ({ top: exp1HeaderTop, bottom: exp1HeaderBottom, left: 0, right: 800, width: 800, height: 40 }),
        };
      }
      return null;
    },
    querySelectorAll: (sel: string) => {
      if (sel.includes('flex.items-start') || sel.includes('data-bullet') || sel.includes('li')) {
        return [
          {
            getBoundingClientRect: () => ({ top: b1Top, bottom: b1Bottom, left: 0, right: 800, width: 800, height: 40 }),
          },
          {
            getBoundingClientRect: () => ({ top: b2Top, bottom: b2Bottom, left: 0, right: 800, width: 800, height: 40 }),
          },
          mockTargetBulletEl,
          mockNextBulletEl,
          {
            getBoundingClientRect: () => ({ top: b5Top, bottom: b5Bottom, left: 0, right: 800, width: 800, height: 40 }),
          },
        ];
      }
      return [];
    },
    getBoundingClientRect: () => ({ top: exp1HeaderTop, bottom: 1300, left: 0, right: 800, width: 800, height: 800 }),
  };

  const mockContainer = {
    scrollHeight: 1900,
    offsetHeight: 1900,
    getBoundingClientRect: () => ({ top: 0, bottom: 1900, left: 0, right: 800, width: 800, height: 1900 }),
    querySelectorAll: (selector: string) => {
      if (selector.includes('h1, h2, h3')) {
        return [mockHeadingEl];
      }
      if (selector.includes('space-y-3') || selector.includes('space-y-4')) {
        return [mockEntryEl];
      }
      return [];
    },
  } as unknown as HTMLElement;

  const result = calculateDocumentPagination(mockContainer);
  console.log(`  Pagination calculated: ${result.pageCount} pages`);
  const page1 = result.pageBreaks[0];
  const page2 = result.pageBreaks[1];

  console.log(`  Page 1 range: [${page1.startY}, ${page1.endY}]`);
  console.log(`  Page 2 range: [${page2.startY}, ${page2.endY}]`);
  console.log(`  Target bullet range: [${bTargetTop}, ${bTargetBottom}]`);
  console.log(`  Next bullet range: [${bNextTop}, ${bNextBottom}]`);

  // Target bullet must be fully included in Page 1
  assert.ok(
    bTargetBottom <= page1.endY,
    `Target bullet bottom (${bTargetBottom}) should be <= Page 1 endY (${page1.endY})`
  );

  // Target bullet must NOT be included in Page 2
  assert.ok(
    bTargetBottom <= page2.startY,
    `Target bullet bottom (${bTargetBottom}) should be <= Page 2 startY (${page2.startY}) to prevent Page 2 duplication`
  );

  // Next bullet must start at or after Page 2 startY
  assert.ok(
    bNextTop >= page2.startY - 10,
    `Next bullet top (${bNextTop}) should begin on Page 2`
  );

  console.log('✓ Passed: Target bullet appears exclusively on Page 1 and is never duplicated on Page 2.\n');
}

// 3. Test Across All 22 Resume Templates
console.log('Test 3: Rendering & Content Single-Appearance Audit Across All 22 Templates');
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
  assert.ok(html.includes('Rahul Deshmukh'), `Template ${t.id} missing personal name`);
  assert.ok(html.includes('Apex Global Financial Services'), `Template ${t.id} missing experience 1`);
  assert.ok(html.includes('Tata Consultancy Services'), `Template ${t.id} missing experience 2`);
  assert.ok(html.includes('Jamnalal Bajaj Institute'), `Template ${t.id} missing education`);

  console.log(`  [${index + 1}/22] Template '${t.id}' passed single-occurrence content & Present audit.`);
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
    getBoundingClientRect: () => ({ top: 960, bottom: 1200, left: 0, right: 794, width: 794, height: 240 }),
    querySelector: () => null,
    querySelectorAll: (selector: string) => (selector.includes('data-right-col') ? [mockRightCol] : []),
  };
  const mockContainer = {
    scrollHeight: 1600,
    offsetHeight: 1600,
    getBoundingClientRect: () => ({ top: 0, bottom: 1600, left: 0, right: 794, width: 794, height: 1600 }),
    querySelectorAll: (selector: string) => {
      if (selector.includes('data-entry')) return [mockAtomicEntry];
      return [];
    },
  } as unknown as HTMLElement;

  const result = calculateDocumentPagination(mockContainer);
  assert.strictEqual(entryStyle.breakInside, 'avoid', 'Atomic entry must have breakInside = avoid');
  assert.strictEqual(rightColStyle.flexShrink, '0', 'Right date/link column must enforce flexShrink = 0');
  assert.ok(result.pageCount >= 2, 'Expected 2 pages for 1600px container');
  assert.ok(
    result.pageBreaks[0].endY <= 960,
    `Atomic entry (top=960) crossing page boundary must move wholly to Page 2 (got page1.endY=${result.pageBreaks[0].endY})`
  );
  assert.ok(
    result.pageBreaks[1].startY >= result.pageBreaks[0].endY,
    'Page 2 startY must never overlap Page 1 endY'
  );
  console.log('✓ Passed: Atomic entry moved cleanly to Page 2 with break-inside: avoid and flex-shrink: 0.');
}

// 5. Test Zero Stray Separators (' | ', ' • ', ' - Present') When Optional Fields Are Empty
console.log('\nTest 5: Zero Stray Separators Audit Across All 22 Resume Templates');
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
console.log('✓ Passed: Zero stray separators or phantom Present strings across all 22 templates.');

// 6. Test 4+ Bullet Splitting (<580px), 3-Bullet Atomicity, Orphan/Widow & Lone Heading Control
console.log('\nTest 6: 4+ Bullet Splitting (<580px), 3-Bullet Atomicity & Orphan/Widow Control');
{
  const makeEntry = (opts: {
    top: number;
    headerBottom: number;
    bulletTops: Array<[number, number]>;
    bottom?: number;
  }) => {
    const bulletEls = opts.bulletTops.map(([t, b]) => ({
      tagName: 'DIV',
      getBoundingClientRect: () => ({ top: t, bottom: b, left: 0, right: 800, width: 800, height: b - t }),
    }));
    const entryBottom = opts.bottom ?? opts.bulletTops[opts.bulletTops.length - 1][1];
    return {
      tagName: 'DIV',
      style: {},
      hasAttribute: (attr: string) => attr === 'data-entry',
      firstElementChild: {
        getBoundingClientRect: () => ({
          top: opts.top,
          bottom: opts.headerBottom,
          left: 0,
          right: 800,
          width: 800,
          height: opts.headerBottom - opts.top,
        }),
      },
      querySelector: () => null,
      querySelectorAll: (sel: string) => {
        if (sel.includes('data-bullet')) return bulletEls;
        return [];
      },
      getBoundingClientRect: () => ({
        top: opts.top,
        bottom: entryBottom,
        left: 0,
        right: 800,
        width: 800,
        height: entryBottom - opts.top,
      }),
    };
  };

  const makeContainer = (
    totalHeight: number,
    entries: any[],
    headings: Array<{ top: number; bottom: number; text: string }> = []
  ) =>
    ({
      scrollHeight: totalHeight,
      offsetHeight: totalHeight,
      getBoundingClientRect: () => ({
        top: 0,
        bottom: totalHeight,
        left: 0,
        right: 800,
        width: 800,
        height: totalHeight,
      }),
      querySelectorAll: (sel: string) => {
        if (sel.includes('h1, h2, h3')) {
          return headings.map((h) => ({
            tagName: 'H2',
            textContent: h.text,
            getBoundingClientRect: () => ({
              top: h.top,
              bottom: h.bottom,
              left: 0,
              right: 800,
              width: 800,
              height: h.bottom - h.top,
            }),
          }));
        }
        if (sel.includes('[data-entry]')) return entries;
        return [];
      },
    }) as unknown as HTMLElement;

  // 6a: Job 2 with 12 bullets (~330px tall, < 580px) starting at y=830 -> must split between bullets on Page 1
  const job2Bullets: Array<[number, number]> = Array.from({ length: 12 }, (_, i) => {
    const t = 860 + i * 25;
    return [t, t + 20] as [number, number];
  }); // 860..1155, height = 325px (< 580px)
  const job2 = makeEntry({ top: 830, headerBottom: 854, bulletTops: job2Bullets });
  const res6a = calculateDocumentPagination(makeContainer(1600, [job2]));
  assert.ok(
    res6a.pageBreaks[0].endY >= 1030 && res6a.pageBreaks[0].endY <= 1087,
    `6a: Expected Job 2 (~325px, 12 bullets) to split near bottom of Page 1 (got endY=${res6a.pageBreaks[0].endY})`
  );
  assert.ok(
    1087 - res6a.pageBreaks[0].endY <= 60,
    `6a: Expected <= 60px blank at bottom of Page 1 (got ${1087 - res6a.pageBreaks[0].endY}px)`
  );
  assert.ok(
    res6a.pageBreaks[1].startY >= res6a.pageBreaks[0].endY,
    '6a: Page 2 startY must be >= Page 1 endY'
  );

  // 6b: Entry with 3 bullets crossing targetEndY=1087 stays atomic
  const threeBulletJob = makeEntry({
    top: 980,
    headerBottom: 1004,
    bulletTops: [
      [1010, 1035],
      [1040, 1065],
      [1070, 1100],
    ],
  });
  const res6b = calculateDocumentPagination(makeContainer(1600, [threeBulletJob]));
  assert.ok(
    res6b.pageBreaks[0].endY <= 980 && res6b.pageBreaks[1].startY === 980,
    `6b: 3-bullet entry must stay atomic and move wholly to Page 2 (got endY=${res6b.pageBreaks[0].endY}, startY=${res6b.pageBreaks[1].startY})`
  );

  // 6c: Head orphan guard — header + 2 bullets don't fit -> whole entry + preceding heading (< 50px) move to Page 2
  const orphanHeading = { top: 1015, bottom: 1035, text: 'Additional Experience' };
  const orphanJob = makeEntry({
    top: 1045,
    headerBottom: 1070,
    bulletTops: [
      [1074, 1086], // 1st bullet fits
      [1090, 1110], // 2nd bullet overflows 1087!
      [1114, 1134],
      [1138, 1158],
    ],
  });
  const res6c = calculateDocumentPagination(makeContainer(1600, [orphanJob], [orphanHeading]));
  assert.strictEqual(
    res6c.pageBreaks[1].startY,
    1015,
    `6c: Head orphan guard must move heading + entry together to Page 2 (got startY=${res6c.pageBreaks[1].startY})`
  );

  // 6d: Tail widow guard — only 1 bullet would remain on Page 2 -> move 1 more bullet down so 2 remain
  const widowJob = makeEntry({
    top: 950,
    headerBottom: 974,
    bulletTops: [
      [980, 1005],
      [1010, 1035],
      [1040, 1065],
      [1070, 1085], // fits <= 1087, leaving ONLY bullet 5 -> must pull bullet 4 to Page 2!
      [1090, 1115],
    ],
  });
  const res6d = calculateDocumentPagination(makeContainer(1600, [widowJob]));
  assert.ok(
    res6d.pageBreaks[0].endY <= 1070 && res6d.pageBreaks[1].startY === 1070,
    `6d: Tail widow guard must move bullet 4 to Page 2 so 2 bullets land on Page 2 (got endY=${res6d.pageBreaks[0].endY}, startY=${res6d.pageBreaks[1].startY})`
  );

  // 6e: 3-page continuation — long job starting on Page 1 continues across Page 2 onto Page 3 without repeating header
  const megaBullets: Array<[number, number]> = Array.from({ length: 45 }, (_, i) => {
    const t = 850 + i * 35;
    return [t, t + 28] as [number, number];
  }); // 850..2420
  const megaJob = makeEntry({ top: 820, headerBottom: 844, bulletTops: megaBullets });
  const res6e = calculateDocumentPagination(makeContainer(2600, [megaJob]));
  assert.ok(res6e.pageCount >= 3, `6e: Expected >= 3 pages (got ${res6e.pageCount})`);
  assert.ok(res6e.pageBreaks[1].startY > 844, '6e: Continuation page 2 must start at bullets, not repeat header');
  assert.ok(res6e.pageBreaks[2].startY > res6e.pageBreaks[1].endY - 1, '6e: Page 3 must not overlap Page 2');

  console.log('✓ Passed: All 4+ bullet splitting, 3-bullet atomicity, orphan/widow, and 3-page continuation checks.\n');
}

console.log('\n================================================================');
console.log('ALL VERIFICATION CHECKS PASSED: ZERO DUPLICATION CONFIRMED');
console.log('================================================================');
