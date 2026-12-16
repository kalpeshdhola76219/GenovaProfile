import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DocumentData } from '../../types/document';
import {
  layoutPaginatedDocument,
  replayPaginationSpacers,
  DocumentPaginationResult,
  EXPORT_A4_WIDTH_PX,
  EXPORT_A4_HEIGHT_PX,
  EXPORT_PAGE_TOP_MARGIN_PX,
  EXPORT_PAGE_BOTTOM_MARGIN_PX,
  resolvePageBottomMarginPx,
  resolveResumeTopMarginPx,
  SINGLE_COLUMN_AUTO_FIT_TEMPLATES,
  SIDEBAR_COLUMN_TEMPLATES,
  deduplicateSkillsForSingleColumn,
  deduplicateSkillsForSidebar,
} from '../../services/paginationEngine';
import { sanitizeDocumentTextFields } from '../../utils/textSanitizer';
import { RESUME_FONT_SIZE_SCALE, resolveResumeFontSizeKey } from '../../templates/resume/resumeTemplateUtils';
import { OnePageFit } from './OnePageFit';

export const FIT_ONE_PAGE_MAX_PAGE2_LINES = 30;
export const FIT_ONE_PAGE_MIN_BODY_PX = 11.5;
export const FIT_ONE_PAGE_FONT_STEP_PX = 0.25;

export interface FitOnePageStatus {
  eligible: boolean;
  active: boolean;
  bodyPx: number;
  fitScale: number;
  usedSpacingCompaction: boolean;
  baselinePage2Lines: number;
  autoTurnedOff: boolean;
}

interface PaginatedDocumentPreviewProps {
  data: DocumentData;
  TemplateComponent: React.ComponentType<{ data: DocumentData }>;
  isUnpaidPremium?: boolean;
  onPageCountChange?: (count: number) => void;
  onOverfullChange?: (isOverfull: boolean) => void;
  onFitOnePageStatusChange?: (status: FitOnePageStatus) => void;
}

export const PaginatedDocumentPreview: React.FC<PaginatedDocumentPreviewProps> = (props) => {
  if (props.data.type === 'biodata') {
    return (
      <OnePageFit
        data={props.data}
        TemplateComponent={props.TemplateComponent}
        isUnpaidPremium={props.isUnpaidPremium}
        onPageCountChange={props.onPageCountChange}
      />
    );
  }

  return <MultiPagePaginatedDocumentPreview {...props} />;
};

const GUJARATI_CHAR_REGEX = /[\u0A80-\u0AFF]/;

export const RESUME_FONT_SHRINK_ENABLED = false;
const MAX_COMPACTION_LEVEL = 4;
const MAX_SPACING_BOOST_PX = 0;
const ONE_PAGE_PDF_SAFE_BOTTOM_PX = 1112;
const MAX_RESUME_PAGES = 2;

const SPACING_BOOST_SKIP_TEMPLATES = new Set<string>([
  'resume-two-column',
  'resume-monaco-sovereign',
  'resume-prem-creative-lead',
  'resume-prem-international',
  'resume-modern-corporate',
  'resume-photo-euro-cv',
  'resume-photo-executive-sidebar',
  'resume-photo-creative-portrait',
]);

interface SpacingBoostLayoutSnapshot {
  page2FirstBlockIdx: number | null;
  brokenAtomicCount: number;
  page1BottomPx: number;
  page2BottomPx: number;
}

function inspectSpacingBoostLayout(
  flowRoot: HTMLElement,
  bottomMarginPx: number = EXPORT_PAGE_BOTTOM_MARGIN_PX
): SpacingBoostLayoutSnapshot {
  void flowRoot.offsetHeight;
  const rootRect = flowRoot.getBoundingClientRect();
  const layoutWidth = flowRoot.offsetWidth || flowRoot.clientWidth;
  const measuredScale =
    layoutWidth > 0 && rootRect.width > 0 ? rootRect.width / layoutWidth : 1;
  const domScale = measuredScale > 0.05 && Number.isFinite(measuredScale) ? measuredScale : 1;
  const rootTop = rootRect.top;

  const getRect = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const top = Math.round((r.top - rootTop) / domScale);
    const bottom = Math.ceil((r.bottom - rootTop) / domScale);
    return { top, bottom, height: bottom - top };
  };

  const allDomNodes = Array.from(flowRoot.querySelectorAll('*')) as HTMLElement[];
  const domIndexMap = new Map<HTMLElement, number>();
  allDomNodes.forEach((n, idx) => domIndexMap.set(n, idx));

  const pageHeight = EXPORT_A4_HEIGHT_PX;
  const page1SafeBottom = pageHeight - bottomMarginPx;

  // 1. Identify exact Page 2 first semantic block (heading / entry / split bullet / paragraph)
  const blockNodes = Array.from(
    flowRoot.querySelectorAll(
      'h1, h2, h3, [data-heading], [data-section-title], [data-entry], [data-bullet], li, p'
    )
  ) as HTMLElement[];

  let minPage2Top = Infinity;
  const page2Candidates: Array<{ idx: number; top: number }> = [];
  for (const el of blockNodes) {
    if ((el.textContent || '').trim().length === 0) continue;
    const rect = getRect(el);
    if (rect.height < 6) continue;
    if (rect.top >= pageHeight - 4 && rect.top < 2 * pageHeight) {
      const idx = domIndexMap.get(el);
      if (idx === undefined) continue;
      if (rect.top < minPage2Top) minPage2Top = rect.top;
      page2Candidates.push({ idx, top: rect.top });
    }
  }

  let page2FirstBlockIdx: number | null = null;
  if (page2Candidates.length > 0) {
    let bestIdx = Infinity;
    for (const c of page2Candidates) {
      if (c.top <= minPage2Top + 2 && c.idx < bestIdx) {
        bestIdx = c.idx;
      }
    }
    if (Number.isFinite(bestIdx)) {
      page2FirstBlockIdx = bestIdx;
    }
  }

  let brokenAtomicCount = 0;

  // 2. Verify no atomic [data-entry] breaks across Page 1->2 or Page 2->3
  const entryNodes = Array.from(flowRoot.querySelectorAll('[data-entry]')) as HTMLElement[];
  for (const entry of entryNodes) {
    const rect = getRect(entry);
    if (rect.height < 6) continue;
    const bulletCount = entry.querySelectorAll('[data-bullet], li').length;
    const isAtomic = entry.classList.contains('avoid-break') || bulletCount < 4;
    if (!isAtomic) continue;
    let effectiveBottom = rect.bottom;
    const blankAfterEls = Array.from(entry.querySelectorAll('[data-blank-after]')) as HTMLElement[];
    if (blankAfterEls.length > 0) {
      const lastBa = blankAfterEls[blankAfterEls.length - 1];
      const baMb = parseFloat(window.getComputedStyle(lastBa).marginBottom || '0') || 0;
      const baBottom = getRect(lastBa).bottom;
      if (baMb > 0 && effectiveBottom > baBottom && effectiveBottom - baBottom <= baMb + 14) {
        effectiveBottom = baBottom;
      }
    }
    if (
      (rect.top < pageHeight - 2 && effectiveBottom > pageHeight + 2) ||
      (rect.top < 2 * pageHeight - 2 && effectiveBottom > 2 * pageHeight + 2)
    ) {
      brokenAtomicCount += 1;
    }
  }

  // 3. Verify no compact multi-column row (<= 320px) breaks across page boundaries
  const gridNodes = Array.from(flowRoot.querySelectorAll('.grid')) as HTMLElement[];
  for (const grid of gridNodes) {
    const classes = Array.from(grid.classList);
    if (classes.includes('grid-cols-12') || classes.includes('grid-cols-1')) continue;
    const isMultiCol = classes.some((c) => /^grid-cols-[2-9]$/.test(c));
    if (!isMultiCol) continue;
    const rect = getRect(grid);
    if (rect.height < 6 || rect.height > 320) continue;
    if (
      (rect.top < pageHeight - 2 && rect.bottom > pageHeight + 2) ||
      (rect.top < 2 * pageHeight - 2 && rect.bottom > 2 * pageHeight + 2)
    ) {
      brokenAtomicCount += 1;
    }
  }

  // 4. Measure leaves for page 1/2 bottoms, sliced leaves, and orphan heading check
  const leafEls = Array.from(
    flowRoot.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, img')
  ) as HTMLElement[];
  const page1Leaves: Array<{ el: HTMLElement; top: number; bottom: number }> = [];
  let page1BottomPx = 0;
  let page2BottomPx = 0;

  for (const el of leafEls) {
    const hasDirectText = Array.from(el.childNodes).some(
      (n) => n.nodeType === 3 && (n.textContent || '').trim().length > 0
    );
    const isLeaf =
      (el.children.length === 0 && (el.textContent || '').trim().length > 0) ||
      (hasDirectText && /^(H1|H2|H3|P|LI|SPAN|TD|TH)$/.test(el.tagName)) ||
      el.tagName === 'IMG';
    if (!isLeaf) continue;
    const rect = getRect(el);
    if (rect.height <= 0) continue;
    if (rect.top < pageHeight - 2 && rect.bottom > pageHeight + 2) {
      brokenAtomicCount += 1;
    }
    if (rect.top >= 0 && rect.top < pageHeight) {
      page1Leaves.push({ el, top: rect.top, bottom: rect.bottom });
      if (rect.bottom > page1BottomPx) page1BottomPx = rect.bottom;
    } else if (rect.top >= pageHeight && rect.top < 2 * pageHeight) {
      const relBottom = rect.bottom - pageHeight;
      if (relBottom > page2BottomPx) page2BottomPx = relBottom;
    }
  }

  // 5. Verify no heading is orphaned at the bottom of Page 1
  const headingNodes = Array.from(
    flowRoot.querySelectorAll('h1, h2, h3, [data-heading], [data-section-title]')
  ) as HTMLElement[];
  for (const h of headingNodes) {
    if ((h.textContent || '').trim().length === 0) continue;
    const rect = getRect(h);
    if (rect.height < 6 || rect.top >= pageHeight) continue;
    if (rect.bottom > page1SafeBottom + 2) {
      brokenAtomicCount += 1;
      continue;
    }
    const hasFollowerOnPage1 = page1Leaves.some(
      (leaf) =>
        !h.contains(leaf.el) &&
        leaf.el !== h &&
        leaf.top >= rect.bottom - 4 &&
        leaf.bottom <= pageHeight
    );
    if (!hasFollowerOnPage1) {
      brokenAtomicCount += 1;
    }
  }

  return {
    page2FirstBlockIdx,
    brokenAtomicCount,
    page1BottomPx,
    page2BottomPx,
  };
}

function clampResumePaginationToTwoPages(result: DocumentPaginationResult): DocumentPaginationResult {
  if (result.pageCount <= MAX_RESUME_PAGES) {
    return result;
  }
  const limitedBreaks = result.pageBreaks.slice(0, MAX_RESUME_PAGES).map((pb, idx, arr) => ({
    ...pb,
    isLastPage: idx === arr.length - 1,
  }));
  const limitedMetrics = result.pageMetrics
    ? result.pageMetrics.slice(0, MAX_RESUME_PAGES)
    : undefined;
  return {
    ...result,
    pageCount: MAX_RESUME_PAGES,
    pageBreaks: limitedBreaks,
    totalHeight: MAX_RESUME_PAGES * EXPORT_A4_HEIGHT_PX,
    isMultiPage: true,
    pageMetrics: limitedMetrics,
  };
}

const MEASURE_RESET_CSS = `
[data-measure-container="true"] .document-page-sheet {
  min-height: 0 !important;
  height: auto !important;
}
`;

const SINGLE_COLUMN_AUTOFIT_CSS = `
[data-autofit-scope="true"] .no-justify,
[data-autofit-scope="true"] .no-justify p,
[data-autofit-scope="true"] .flex.flex-wrap > span,
[data-autofit-scope="true"] [data-bullet] > span:last-child {
  overflow-wrap: anywhere;
  word-break: normal;
}
[data-autofit-scope="true"] .flex.flex-wrap > span {
  max-width: 100%;
}
[data-autofit-scope="true"] [data-right-col],
[data-autofit-scope="true"] [data-right-col] * {
  overflow-wrap: normal;
}
[data-measure-container="true"] [data-autofit-scope="true"] .document-page-sheet {
  min-height: 0 !important;
  height: auto !important;
}

/* Level 1: gentle section & padding compaction (never reduces top margin below --resume-page-top-margin;
   in opt-in fit-one-page mode left/right margins stay unchanged) */
[data-autofit-scope="true"][data-autofit-level="1"]:not([data-fit-one-page="true"]) .document-page-sheet {
  padding: var(--resume-page-top-margin, 36px) 30px 24px 30px !important;
}
[data-autofit-scope="true"][data-autofit-level="1"] .document-page-sheet[data-full-bleed-header="true"] {
  padding: 0 0 24px 0 !important;
}
[data-autofit-scope="true"][data-autofit-level="1"]:not([data-fit-one-page="true"]) .document-page-sheet[data-full-bleed-header="true"] > :not([data-header-block="true"]) {
  padding-left: 30px !important;
  padding-right: 30px !important;
}
[data-autofit-scope="true"][data-autofit-level="1"] .mb-6,
[data-autofit-scope="true"][data-autofit-level="1"] .mb-5,
[data-autofit-scope="true"][data-autofit-level="1"] .mb-4 {
  margin-bottom: 10px !important;
}
[data-autofit-scope="true"][data-autofit-level="1"] .mb-3,
[data-autofit-scope="true"][data-autofit-level="1"] .mb-2\\.5 {
  margin-bottom: 6px !important;
}
[data-autofit-scope="true"][data-autofit-level="1"] .pb-5,
[data-autofit-scope="true"][data-autofit-level="1"] .pb-4 {
  padding-bottom: 10px !important;
}
[data-autofit-scope="true"][data-autofit-level="1"] .space-y-6 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="1"] .space-y-5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="1"] .space-y-4 > :not(:last-child) {
  margin-block-end: 8px !important;
  margin-bottom: 8px !important;
}
[data-autofit-scope="true"][data-autofit-level="1"] .space-y-3 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="1"] .space-y-2\\.5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="1"] .space-y-2 > :not(:last-child) {
  margin-block-end: 5px !important;
  margin-bottom: 5px !important;
}
[data-autofit-scope="true"][data-autofit-level="1"] [data-bullet],
[data-autofit-scope="true"][data-autofit-level="1"] [data-bullet] span,
[data-autofit-scope="true"][data-autofit-level="1"] .leading-relaxed {
  line-height: 1.38 !important;
}

/* Level 2: tighter spacing compaction before font scaling */
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet {
  padding: 18px 26px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .mb-6,
[data-autofit-scope="true"][data-autofit-level="2"] .mb-5,
[data-autofit-scope="true"][data-autofit-level="2"] .mb-4,
[data-autofit-scope="true"][data-autofit-level="2"] .mb-3,
[data-autofit-scope="true"][data-autofit-level="3"] .mb-6,
[data-autofit-scope="true"][data-autofit-level="3"] .mb-5,
[data-autofit-scope="true"][data-autofit-level="3"] .mb-4,
[data-autofit-scope="true"][data-autofit-level="3"] .mb-3 {
  margin-bottom: 7px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .mb-2\\.5,
[data-autofit-scope="true"][data-autofit-level="2"] .mb-2,
[data-autofit-scope="true"][data-autofit-level="3"] .mb-2\\.5,
[data-autofit-scope="true"][data-autofit-level="3"] .mb-2 {
  margin-bottom: 4px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .pb-5,
[data-autofit-scope="true"][data-autofit-level="2"] .pb-4,
[data-autofit-scope="true"][data-autofit-level="2"] .pb-3,
[data-autofit-scope="true"][data-autofit-level="3"] .pb-5,
[data-autofit-scope="true"][data-autofit-level="3"] .pb-4,
[data-autofit-scope="true"][data-autofit-level="3"] .pb-3 {
  padding-bottom: 6px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .space-y-6 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="2"] .space-y-5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="2"] .space-y-4 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="2"] .space-y-3 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="3"] .space-y-6 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="3"] .space-y-5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="3"] .space-y-4 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="3"] .space-y-3 > :not(:last-child) {
  margin-block-end: 5px !important;
  margin-bottom: 5px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .space-y-2\\.5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="2"] .space-y-2 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="2"] .space-y-1\\.5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="2"] .space-y-1 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="3"] .space-y-2\\.5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="3"] .space-y-2 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="3"] .space-y-1\\.5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="3"] .space-y-1 > :not(:last-child) {
  margin-block-end: 3px !important;
  margin-bottom: 3px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] [data-bullet],
[data-autofit-scope="true"][data-autofit-level="2"] [data-bullet] span,
[data-autofit-scope="true"][data-autofit-level="2"] .leading-relaxed,
[data-autofit-scope="true"][data-autofit-level="2"] p {
  line-height: 1.32 !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet,
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet p,
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet li,
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet [data-bullet],
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet [data-bullet] span,
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-xs,
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[12px\\],
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[13px\\],
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[14\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[15px\\],
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet td {
  font-size: 12px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[11px\\],
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[11\\.5px\\] {
  font-size: 11px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[10px\\],
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[10\\.5px\\] {
  font-size: 10px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-sm {
  font-size: 14px !important;
}
[data-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet h1 {
  font-size: 24px !important;
}

/* Level 3: spacing compaction + 11px body font */
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet p,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet li,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet [data-bullet],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet [data-bullet] span,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-xs,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-sm,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[10px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[10\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[11px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[11\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[12px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[13px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[14\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[15px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet td {
  font-size: 11px !important;
  line-height: 1.3 !important;
}
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet h1 {
  font-size: 20px !important;
  line-height: 1.15 !important;
}
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet h2 {
  font-size: 10.5px !important;
}

/* Level 4: max safe compaction (10px minimum body font) */
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet {
  padding: 16px 24px !important;
}
[data-autofit-scope="true"][data-autofit-level="4"] .mb-6,
[data-autofit-scope="true"][data-autofit-level="4"] .mb-5,
[data-autofit-scope="true"][data-autofit-level="4"] .mb-4,
[data-autofit-scope="true"][data-autofit-level="4"] .mb-3,
[data-autofit-scope="true"][data-autofit-level="4"] .mb-2\\.5,
[data-autofit-scope="true"][data-autofit-level="4"] .mb-2 {
  margin-bottom: 5px !important;
}
[data-autofit-scope="true"][data-autofit-level="4"] .pb-5,
[data-autofit-scope="true"][data-autofit-level="4"] .pb-4,
[data-autofit-scope="true"][data-autofit-level="4"] .pb-3 {
  padding-bottom: 5px !important;
}
[data-autofit-scope="true"][data-autofit-level="4"] .space-y-6 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="4"] .space-y-5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="4"] .space-y-4 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="4"] .space-y-3 > :not(:last-child) {
  margin-block-end: 4px !important;
  margin-bottom: 4px !important;
}
[data-autofit-scope="true"][data-autofit-level="4"] .space-y-2\\.5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="4"] .space-y-2 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="4"] .space-y-1\\.5 > :not(:last-child),
[data-autofit-scope="true"][data-autofit-level="4"] .space-y-1 > :not(:last-child) {
  margin-block-end: 2px !important;
  margin-bottom: 2px !important;
}
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet,
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet p,
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet li,
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet [data-bullet],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet [data-bullet] span,
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .flex.flex-wrap > span,
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-xs,
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-sm,
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[10px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[10\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[11px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[11\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[12px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[13px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[14\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[15px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet td {
  font-size: 10px !important;
  line-height: 1.26 !important;
}
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet h1 {
  font-size: 18px !important;
  line-height: 1.15 !important;
}
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet h2 {
  font-size: 10px !important;
}
`;

const SIDEBAR_AUTOFIT_CSS = `
[data-sidebar-autofit-scope="true"] .no-justify,
[data-sidebar-autofit-scope="true"] .no-justify p,
[data-sidebar-autofit-scope="true"] .flex.flex-wrap > span,
[data-sidebar-autofit-scope="true"] [data-bullet] > span:last-child {
  overflow-wrap: anywhere;
  word-break: normal;
}
[data-sidebar-autofit-scope="true"] .flex.flex-wrap > span {
  max-width: 100%;
}
[data-sidebar-autofit-scope="true"] [data-right-col],
[data-sidebar-autofit-scope="true"] [data-right-col] * {
  overflow-wrap: normal;
}
[data-measure-container="true"] [data-sidebar-autofit-scope="true"] .document-page-sheet {
  min-height: 0 !important;
}

/* Level 1: gentle section & column padding compaction (never reduces top margin below --resume-page-top-margin;
   in opt-in fit-one-page mode left/right margins stay unchanged) */
[data-sidebar-autofit-scope="true"][data-autofit-level="1"]:not([data-fit-one-page="true"]) .document-page-sheet.p-10,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"]:not([data-fit-one-page="true"]) .document-page-sheet.p-8 {
  padding: var(--resume-page-top-margin, 36px) 30px 24px 30px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"]:not([data-fit-one-page="true"]) .document-page-sheet > [data-column].p-7 {
  padding: var(--resume-page-top-margin, 36px) 20px 20px 20px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"]:not([data-fit-one-page="true"]) [data-column].p-6 {
  padding: 20px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"]:not([data-fit-one-page="true"]) .document-page-sheet > [data-header-block="true"].p-8 {
  padding: var(--resume-page-top-margin, 36px) 26px 22px 26px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .mb-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .mb-5,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .mb-4 {
  margin-bottom: 10px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .mb-3,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .mb-2\\.5 {
  margin-bottom: 6px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .pb-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .pb-5,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .pb-4 {
  padding-bottom: 10px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .space-y-6 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .space-y-5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .space-y-4 > :not(:last-child) {
  margin-block-end: 8px !important;
  margin-bottom: 8px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .space-y-3\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .space-y-3 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .space-y-2\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .space-y-2 > :not(:last-child) {
  margin-block-end: 5px !important;
  margin-bottom: 5px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] [data-bullet],
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] [data-bullet] span,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .leading-relaxed {
  line-height: 1.38 !important;
}

/* Level 2: tighter spacing compaction before font scaling */
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet.p-10,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet.p-8,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet.p-10,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet.p-8 {
  padding: 18px 26px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] [data-column].p-7,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] [data-column].p-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] [data-column].p-7,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] [data-column].p-6 {
  padding: 16px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] [data-header-block="true"].p-8,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] [data-header-block="true"].p-8 {
  padding: 16px 24px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] [data-header-block="true"] .p-4,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] [data-header-block="true"] .p-4 {
  padding: 10px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .mb-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .mb-5,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .mb-4,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .mb-3,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .mb-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .mb-5,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .mb-4,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .mb-3 {
  margin-bottom: 7px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .mb-2\\.5,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .mb-2,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .mb-2\\.5,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .mb-2 {
  margin-bottom: 4px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .pb-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .pb-5,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .pb-4,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .pb-3,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .pb-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .pb-5,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .pb-4,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .pb-3 {
  padding-bottom: 6px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-6 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-4 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-3\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-3 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-6 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-4 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-3\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-3 > :not(:last-child) {
  margin-block-end: 5px !important;
  margin-bottom: 5px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-2\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-2 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-1\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .space-y-1 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-2\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-2 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-1\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .space-y-1 > :not(:last-child) {
  margin-block-end: 3px !important;
  margin-bottom: 3px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] [data-bullet],
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] [data-bullet] span,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .leading-relaxed,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] p {
  line-height: 1.32 !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet p,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet li,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet [data-bullet],
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet [data-bullet] span,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-xs,
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[12px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[13px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[14\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[15px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet td {
  font-size: 12px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[11px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[11\\.5px\\] {
  font-size: 11px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[10px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-\\[10\\.5px\\] {
  font-size: 10px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet .text-sm {
  font-size: 14px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="2"] .document-page-sheet h1 {
  font-size: 24px !important;
}

/* Level 3: spacing compaction + 11px body font */
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet p,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet li,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet [data-bullet],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet [data-bullet] span,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-xs,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-sm,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[10px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[10\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[11px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[11\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[12px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[13px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[14\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[15px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet td {
  font-size: 11px !important;
  line-height: 1.3 !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet h1 {
  font-size: 20px !important;
  line-height: 1.15 !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet h2 {
  font-size: 10.5px !important;
}

/* Level 4: max safe compaction (10px minimum body font) */
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet.p-10,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet.p-8 {
  padding: 16px 24px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] [data-column].p-7,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] [data-column].p-6 {
  padding: 14px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] [data-header-block="true"].p-8 {
  padding: 14px 22px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] [data-header-block="true"] .p-4 {
  padding: 8px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .mb-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .mb-5,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .mb-4,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .mb-3,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .mb-2\\.5,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .mb-2 {
  margin-bottom: 5px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .pb-6,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .pb-5,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .pb-4,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .pb-3 {
  padding-bottom: 5px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-6 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-4 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-3\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-3 > :not(:last-child) {
  margin-block-end: 4px !important;
  margin-bottom: 4px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-2\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-2 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-1\\.5 > :not(:last-child),
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .space-y-1 > :not(:last-child) {
  margin-block-end: 2px !important;
  margin-bottom: 2px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet p,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet li,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet [data-bullet],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet [data-bullet] span,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .flex.flex-wrap > span,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-xs,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-sm,
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[10px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[10\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[11px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[11\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[12px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[13px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[14\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[15px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet td {
  font-size: 10px !important;
  line-height: 1.26 !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet h1 {
  font-size: 18px !important;
  line-height: 1.15 !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet h2 {
  font-size: 10px !important;
}
`;

const MultiPagePaginatedDocumentPreview: React.FC<PaginatedDocumentPreviewProps> = ({
  data: rawData,
  TemplateComponent,
  isUnpaidPremium = false,
  onPageCountChange,
  onOverfullChange,
  onFitOnePageStatusChange,
}) => {
  const isResume = rawData.type === 'resume';
  const isSingleColumnResume =
    isResume && SINGLE_COLUMN_AUTO_FIT_TEMPLATES.has(rawData.templateId);
  const isSidebarResume =
    isResume && SIDEBAR_COLUMN_TEMPLATES.has(rawData.templateId);
  const isAutoFitResume = isSingleColumnResume || isSidebarResume;
  const resumeFontScale = isResume
    ? resolveResumeFontSizeKey(rawData.customization?.fontSize)
    : undefined;
  const fitOnePageRequested = isResume && Boolean(rawData.customization?.fitOnePage);
  const baseBodyPx = useMemo(
    () => parseFloat(RESUME_FONT_SIZE_SCALE[resumeFontScale ?? 'base'].body) || 13.3,
    [resumeFontScale]
  );

  const data = useMemo(() => {
    const sanitized = sanitizeDocumentTextFields(rawData);
    return isSingleColumnResume
      ? deduplicateSkillsForSingleColumn(sanitized)
      : isSidebarResume
      ? deduplicateSkillsForSidebar(sanitized)
      : sanitized;
  }, [rawData, isSingleColumnResume, isSidebarResume]);

  const rootRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const visiblePagesRef = useRef<HTMLDivElement>(null);
  const isMeasuringRef = useRef<boolean>(false);
  const prevFitRequestedRef = useRef<boolean>(fitOnePageRequested);
  const hasRunInitialSimRef = useRef<boolean>(false);
  const lastReportedFitStatusRef = useRef<FitOnePageStatus | null>(null);
  const emitFitOnePageStatus = useCallback(
    (status: FitOnePageStatus) => {
      const prev = lastReportedFitStatusRef.current;
      if (
        !status.autoTurnedOff &&
        prev &&
        prev.eligible === status.eligible &&
        prev.active === status.active &&
        prev.bodyPx === status.bodyPx &&
        prev.fitScale === status.fitScale &&
        prev.usedSpacingCompaction === status.usedSpacingCompaction &&
        prev.baselinePage2Lines === status.baselinePage2Lines &&
        prev.autoTurnedOff === status.autoTurnedOff
      ) {
        return;
      }
      lastReportedFitStatusRef.current = status;
      onFitOnePageStatusChange?.(status);
    },
    [onFitOnePageStatusChange]
  );
  const [autofitLevel, setAutofitLevel] = useState<number>(0);
  const [spacingCompactExtra, setSpacingCompactExtra] = useState<boolean>(false);
  const [spacingBoostPx, setSpacingBoostPx] = useState<number>(0);
  const [spacingBoostSkipped, setSpacingBoostSkipped] = useState<boolean>(false);
  const [page1BlankBeforeBoostPx, setPage1BlankBeforeBoostPx] = useState<number>(0);
  const [page1BlankAfterBoostPx, setPage1BlankAfterBoostPx] = useState<number>(0);
  const [isOverfull, setIsOverfull] = useState<boolean>(false);
  const [isPaginationSettled, setIsPaginationSettled] = useState<boolean>(false);
  const [fitOnePageActive, setFitOnePageActive] = useState<boolean>(false);
  const [fitOnePageScale, setFitOnePageScale] = useState<number>(1);
  const [fitOnePageBodyPx, setFitOnePageBodyPx] = useState<number>(baseBodyPx);
  const [fitOnePageEligible, setFitOnePageEligible] = useState<boolean>(false);
  const [baselinePage2Lines, setBaselinePage2Lines] = useState<number>(0);
  const [pagination, setPagination] = useState<DocumentPaginationResult>({
    pageCount: 1,
    pageBreaks: [
      {
        pageIndex: 0,
        startY: 0,
        endY: EXPORT_A4_HEIGHT_PX,
        contentHeight: EXPORT_A4_HEIGHT_PX,
        isLastPage: true,
      },
    ],
    totalHeight: EXPORT_A4_HEIGHT_PX,
    isMultiPage: false,
    spacers: [],
  });

  // Re-calculate pages using the shared export + preview pagination engine (794×1123, 36/40 margins)
  const runPaginationCalculation = useCallback(() => {
    const measureEl = measureRef.current;
    if (!measureEl || isMeasuringRef.current) return;
    if (typeof window !== 'undefined' && measureEl.getBoundingClientRect().width < 10) return;

    isMeasuringRef.current = true;
    try {
      const flowRoot =
        (measureEl.querySelector('.document-page-sheet') as HTMLElement | null) || measureEl;
      const scopeEl = measureEl.querySelector(
        '[data-autofit-scope="true"], [data-sidebar-autofit-scope="true"]'
      ) as HTMLElement | null;

      const effectiveTopMargin = isResume
        ? resolveResumeTopMarginPx(flowRoot)
        : EXPORT_PAGE_TOP_MARGIN_PX;
      const effectiveBottomMargin = resolvePageBottomMarginPx(data.type);

      const measureShared = (): DocumentPaginationResult =>
        layoutPaginatedDocument(flowRoot, {
          pageHeight: EXPORT_A4_HEIGHT_PX,
          topPadding: effectiveTopMargin,
          bottomPadding: effectiveBottomMargin,
          applySpacers: true,
          documentType: data.type,
          isResume,
        });

      const applyBoostToScope = (boostPx: number) => {
        if (!scopeEl) return;
        if (boostPx > 0) {
          scopeEl.setAttribute('data-spacing-boost', 'true');
          scopeEl.style.setProperty('--autofit-boost', `${boostPx}px`);
        } else {
          scopeEl.removeAttribute('data-spacing-boost');
          scopeEl.style.removeProperty('--autofit-boost');
        }
      };

      const applyExtraCompactToScope = (enabled: boolean) => {
        if (!scopeEl) return;
        if (enabled) {
          scopeEl.setAttribute('data-spacing-compact-extra', 'true');
        } else {
          scopeEl.removeAttribute('data-spacing-compact-extra');
        }
      };

      const applyFitOnePageToScope = (enabled: boolean, scale: number) => {
        if (!scopeEl) return;
        if (enabled) {
          scopeEl.setAttribute('data-fit-one-page', 'true');
          scopeEl.style.setProperty('--resume-fit-scale', String(Number(scale.toFixed(6))));
        } else {
          scopeEl.removeAttribute('data-fit-one-page');
          scopeEl.style.removeProperty('--resume-fit-scale');
        }
      };

      const isCleanOnePageFit = (res: DocumentPaginationResult): boolean => {
        const bottom = res.contentBottom ?? res.naturalHeight ?? res.totalHeight;
        return res.pageCount === 1 && bottom <= EXPORT_A4_HEIGHT_PX - effectiveBottomMargin - 1;
      };

      // Always reset boost, extra spacing compaction, and fit-one-page before measuring baseline pagination
      applyBoostToScope(0);
      applyExtraCompactToScope(false);
      applyFitOnePageToScope(false, 1);

      if (!isAutoFitResume || !scopeEl) {
        if (scopeEl) {
          scopeEl.setAttribute('data-autofit-level', '0');
          void scopeEl.offsetHeight;
        }
        const rawResult = measureShared();
        const overfull = isResume && rawResult.pageCount > MAX_RESUME_PAGES;
        const finalResult = overfull ? clampResumePaginationToTwoPages(rawResult) : rawResult;
        const p1Blank = finalResult.pageMetrics?.[0]?.bottomBlankPx ?? 0;
        setAutofitLevel(0);
        setSpacingCompactExtra(false);
        setSpacingBoostPx(0);
        setSpacingBoostSkipped(false);
        setPage1BlankBeforeBoostPx(p1Blank);
        setPage1BlankAfterBoostPx(p1Blank);
        setIsOverfull(overfull);
        setFitOnePageActive(false);
        setFitOnePageScale(1);
        setFitOnePageBodyPx(baseBodyPx);
        setFitOnePageEligible(false);
        setBaselinePage2Lines(finalResult.pageCount === 2 ? finalResult.lastPageLineCount ?? 0 : 0);
        setPagination(finalResult);
        onOverfullChange?.(overfull);
        onPageCountChange?.(finalResult.pageCount);
        emitFitOnePageStatus({
          eligible: false,
          active: false,
          bodyPx: baseBodyPx,
          fitScale: 1,
          usedSpacingCompaction: false,
          baselinePage2Lines: finalResult.pageCount === 2 ? finalResult.lastPageLineCount ?? 0 : 0,
          autoTurnedOff: false,
        });
        return;
      }

      const maxAllowedCompactionLevel =
        isResume && !RESUME_FONT_SHRINK_ENABLED ? 1 : MAX_COMPACTION_LEVEL;

      const measureAtLevel = (lvl: number, extraCompact = false): DocumentPaginationResult => {
        applyBoostToScope(0);
        applyExtraCompactToScope(extraCompact);
        applyFitOnePageToScope(false, 1);
        scopeEl.setAttribute('data-autofit-level', String(lvl));
        void scopeEl.offsetHeight;
        return measureShared();
      };

      const measureAtFitStep = (
        useLevel1Spacing: boolean,
        targetBodyPx: number
      ): { result: DocumentPaginationResult; scale: number; bodyPx: number } => {
        const clampedTarget = Math.max(FIT_ONE_PAGE_MIN_BODY_PX, Math.min(baseBodyPx, targetBodyPx));
        const scale = baseBodyPx > 0 ? Math.min(1, clampedTarget / baseBodyPx) : 1;
        applyBoostToScope(0);
        applyExtraCompactToScope(false);
        applyFitOnePageToScope(true, scale);
        scopeEl.setAttribute('data-autofit-level', useLevel1Spacing ? '1' : '0');
        void scopeEl.offsetHeight;
        return {
          result: measureShared(),
          scale: Number(scale.toFixed(6)),
          bodyPx: Number(clampedTarget.toFixed(2)),
        };
      };

      const result0 = measureAtLevel(0, false);
      const p2LinesBaseline = result0.pageCount === 2 ? result0.lastPageLineCount ?? 0 : 0;

      // Explicit opt-in "Fit to 1 page" path (only runs when user enabled doc.customization.fitOnePage)
      let fitAutoTurnedOff = false;
      if (isResume && fitOnePageRequested) {
        // Already fits cleanly on 1 page at normal size/spacing: keep button ON without shrinking unnecessarily
        if (isCleanOnePageFit(result0)) {
          const p1Blank = result0.pageMetrics?.[0]?.bottomBlankPx ?? 0;
          setAutofitLevel(0);
          setSpacingCompactExtra(false);
          setSpacingBoostPx(0);
          setSpacingBoostSkipped(true);
          setPage1BlankBeforeBoostPx(p1Blank);
          setPage1BlankAfterBoostPx(p1Blank);
          setIsOverfull(false);
          setFitOnePageActive(true);
          setFitOnePageScale(1);
          setFitOnePageBodyPx(baseBodyPx);
          setFitOnePageEligible(true);
          setBaselinePage2Lines(0);
          setPagination(result0);
          onOverfullChange?.(false);
          onPageCountChange?.(1);
          emitFitOnePageStatus({
            eligible: true,
            active: true,
            bodyPx: baseBodyPx,
            fitScale: 1,
            usedSpacingCompaction: false,
            baselinePage2Lines: 0,
            autoTurnedOff: false,
          });
          return;
        }

        // Quick floor check first: if even at the 12px floor + Level 1 spacing it doesn't fit on 1 page, auto-off
        const floorTarget = Math.min(baseBodyPx, FIT_ONE_PAGE_MIN_BODY_PX);
        const floorProbe = measureAtFitStep(true, floorTarget);
        if (isCleanOnePageFit(floorProbe.result)) {
          // Step 1: try Level 1 spacing-only compaction at baseBodyPx (no font shrink)
          let chosenFit = measureAtFitStep(true, baseBodyPx);
          if (!isCleanOnePageFit(chosenFit.result)) {
            // Step 2: step down body font in 0.25px increments and stop at the smallest reduction that fits
            let found = false;
            for (
              let px = Number((baseBodyPx - FIT_ONE_PAGE_FONT_STEP_PX).toFixed(2));
              px > floorTarget + 0.001;
              px = Number((px - FIT_ONE_PAGE_FONT_STEP_PX).toFixed(2))
            ) {
              const stepProbe = measureAtFitStep(true, px);
              if (isCleanOnePageFit(stepProbe.result)) {
                chosenFit = stepProbe;
                found = true;
                break;
              }
            }
            if (!found) {
              // Floor itself is the minimal fit; re-measure at floor so measure DOM spacers match exact floor
              chosenFit = measureAtFitStep(true, floorTarget);
            }
          }

          const p1Blank = chosenFit.result.pageMetrics?.[0]?.bottomBlankPx ?? 0;
          setAutofitLevel(1);
          setSpacingCompactExtra(false);
          setSpacingBoostPx(0);
          setSpacingBoostSkipped(true);
          setPage1BlankBeforeBoostPx(p1Blank);
          setPage1BlankAfterBoostPx(p1Blank);
          setIsOverfull(false);
          setFitOnePageActive(true);
          setFitOnePageScale(chosenFit.scale);
          setFitOnePageBodyPx(chosenFit.bodyPx);
          setFitOnePageEligible(true);
          setBaselinePage2Lines(p2LinesBaseline);
          setPagination(chosenFit.result);
          onOverfullChange?.(false);
          onPageCountChange?.(1);
          emitFitOnePageStatus({
            eligible: true,
            active: true,
            bodyPx: chosenFit.bodyPx,
            fitScale: chosenFit.scale,
            usedSpacingCompaction: true,
            baselinePage2Lines: p2LinesBaseline,
            autoTurnedOff: false,
          });
          return;
        }

        // Content grew beyond what fits on 1 page at the floor: reset fit mode & restore normal layout
        fitAutoTurnedOff = true;
        applyFitOnePageToScope(false, 1);
      }

      let chosenLevel = 0;
      let chosenExtraCompact = false;
      let recoveredFromOverfull = false;
      let chosenResult = result0;
      const measuredBottom0 = result0.contentBottom ?? result0.naturalHeight ?? result0.totalHeight;
      const naturalHeight0 = result0.naturalHeight ?? measuredBottom0;
      const onePageAutofitMaxHeight = Math.round(
        EXPORT_A4_HEIGHT_PX *
          (resumeFontScale === 'lg' ? 1.25 : resumeFontScale === 'base' ? 1.19 : 1.12)
      );

      if (result0.pageCount === 1 && measuredBottom0 > ONE_PAGE_PDF_SAFE_BOTTOM_PX) {
        // Near-edge 1-page resume: try spacing-only compaction (Level 1 when RESUME_FONT_SHRINK_ENABLED=false).
        // If Level 1 still does not fit safely, stay on Level 0.
        for (let lvl = 1; lvl <= maxAllowedCompactionLevel; lvl++) {
          const candidate = measureAtLevel(lvl, false);
          const candidateBottom =
            candidate.contentBottom ?? candidate.naturalHeight ?? candidate.totalHeight;
          if (candidate.pageCount === 1 && candidateBottom <= ONE_PAGE_PDF_SAFE_BOTTOM_PX) {
            chosenLevel = lvl;
            chosenResult = candidate;
            break;
          }
        }
      } else if (
        (!isResume || RESUME_FONT_SHRINK_ENABLED) &&
        result0.pageCount === 2 &&
        naturalHeight0 <= onePageAutofitMaxHeight
      ) {
        // Medium overflow above 1 page (disabled for resumes when RESUME_FONT_SHRINK_ENABLED=false)
        for (let lvl = 1; lvl <= maxAllowedCompactionLevel; lvl++) {
          const candidate = measureAtLevel(lvl, false);
          const candidateBottom =
            candidate.contentBottom ?? candidate.naturalHeight ?? candidate.totalHeight;
          if (candidate.pageCount === 1 && candidateBottom <= ONE_PAGE_PDF_SAFE_BOTTOM_PX) {
            chosenLevel = lvl;
            chosenResult = candidate;
            break;
          }
        }
      } else if (
        (!isResume || RESUME_FONT_SHRINK_ENABLED) &&
        result0.pageCount === 2 &&
        (result0.lastPageLineCount ?? 99) < 3
      ) {
        // 2-page resume with < 3 lines on page 2 (disabled for resumes when RESUME_FONT_SHRINK_ENABLED=false)
        for (let lvl = 1; lvl <= maxAllowedCompactionLevel; lvl++) {
          const candidate = measureAtLevel(lvl, false);
          if (candidate.pageCount < result0.pageCount) {
            chosenLevel = lvl;
            chosenResult = candidate;
            break;
          }
        }
      } else if (isResume && result0.pageCount > MAX_RESUME_PAGES) {
        // Resume exceeds 2 pages: try spacing-only compaction up to maxAllowedCompactionLevel
        // (Level 1 only when font shrink is disabled; top margins stay locked at 36px).
        for (let lvl = 1; lvl <= maxAllowedCompactionLevel; lvl++) {
          const candidate = measureAtLevel(lvl, false);
          chosenLevel = lvl;
          chosenResult = candidate;
          if (candidate.pageCount <= MAX_RESUME_PAGES) {
            recoveredFromOverfull = true;
            break;
          }
        }
        // If Level 1 still exceeds 2 pages, try extra section-gap compaction (spacing-only; never shrinks fonts or top margins).
        if (chosenResult.pageCount > MAX_RESUME_PAGES) {
          const extraCandidate = measureAtLevel(maxAllowedCompactionLevel, true);
          if (extraCandidate.pageCount <= MAX_RESUME_PAGES) {
            chosenLevel = maxAllowedCompactionLevel;
            chosenExtraCompact = true;
            chosenResult = extraCandidate;
            recoveredFromOverfull = true;
          }
        }
      } else if (
        !isResume &&
        result0.pageCount >= 2 &&
        result0.pageCount <= 4 &&
        (result0.lastPageLineCount ?? 99) < 3
      ) {
        for (let lvl = 1; lvl <= MAX_COMPACTION_LEVEL; lvl++) {
          const candidate = measureAtLevel(lvl, false);
          if (candidate.pageCount < result0.pageCount) {
            chosenLevel = lvl;
            chosenResult = candidate;
            break;
          }
        }
      }

      // Restore chosen level + extraCompact (at boost 0) and its exact spacers on measure DOM
      const currentExtraAttr = scopeEl.getAttribute('data-spacing-compact-extra') === 'true';
      if (
        scopeEl.getAttribute('data-autofit-level') !== String(chosenLevel) ||
        currentExtraAttr !== chosenExtraCompact
      ) {
        chosenResult = measureAtLevel(chosenLevel, chosenExtraCompact);
      }

      const baselineP1BlankPx = chosenResult.pageMetrics?.[0]?.bottomBlankPx ?? 0;
      let chosenBoostPx = 0;
      let boostSkipped = false;

      // Spacing Boost for 2-page resumes (Level 0/1 only; never on 1-page, overfull, or spacing-recovered resumes; skip sidebar/2-col layouts)
      if (isResume && chosenResult.pageCount === 2) {
        const hasFullPageMultiColumn =
          SPACING_BOOST_SKIP_TEMPLATES.has(data.templateId) ||
          Boolean(flowRoot.querySelector('[data-column], .grid-cols-12'));

        if (hasFullPageMultiColumn || recoveredFromOverfull) {
          boostSkipped = true;
        } else if (baselineP1BlankPx > effectiveBottomMargin + 2) {
          const baselineSnap = inspectSpacingBoostLayout(flowRoot, effectiveBottomMargin);
          const baselineP1BottomLimit = Math.max(
            EXPORT_A4_HEIGHT_PX - effectiveBottomMargin,
            baselineSnap.page1BottomPx
          );
          const baselineP2BottomLimit = Math.min(
            EXPORT_A4_HEIGHT_PX - 12,
            Math.max(
              EXPORT_A4_HEIGHT_PX - effectiveBottomMargin + 2,
              baselineSnap.page2BottomPx + 2
            )
          );

          if (baselineSnap.page2FirstBlockIdx !== null) {
            const measureAtBoost = (boostPx: number): DocumentPaginationResult => {
              applyBoostToScope(boostPx);
              void scopeEl.offsetHeight;
              return measureShared();
            };

            let lo = 1;
            let hi = MAX_SPACING_BOOST_PX;
            let bestBoost = 0;
            let bestResult = chosenResult;
            let bestP1Blank = baselineP1BlankPx;

            while (lo <= hi) {
              const mid = Math.floor((lo + hi) / 2);
              const candidate = measureAtBoost(mid);
              const candSnap = inspectSpacingBoostLayout(flowRoot, effectiveBottomMargin);
              const candBottom =
                candidate.contentBottom ?? candidate.naturalHeight ?? candidate.totalHeight;
              const candP1Blank = candidate.pageMetrics?.[0]?.bottomBlankPx ?? baselineP1BlankPx;

              const isValidBoost =
                candidate.pageCount === 2 &&
                candSnap.page2FirstBlockIdx === baselineSnap.page2FirstBlockIdx &&
                candBottom <= 2 * EXPORT_A4_HEIGHT_PX - 12 &&
                candSnap.page2BottomPx <= baselineP2BottomLimit &&
                candSnap.page1BottomPx <= baselineP1BottomLimit &&
                candSnap.page1BottomPx < EXPORT_A4_HEIGHT_PX - 4 &&
                candSnap.brokenAtomicCount <= baselineSnap.brokenAtomicCount;

              if (isValidBoost) {
                if (candP1Blank < bestP1Blank || (candP1Blank <= bestP1Blank && mid > bestBoost)) {
                  bestBoost = mid;
                  bestResult = candidate;
                  bestP1Blank = candP1Blank;
                }
                lo = mid + 1;
              } else {
                hi = mid - 1;
              }
            }

            // Only keep boost if it actually reduced Page 1 bottom blank
            if (bestBoost > 0 && bestP1Blank < baselineP1BlankPx) {
              chosenBoostPx = bestBoost;
              chosenResult = bestResult;
            } else {
              chosenBoostPx = 0;
            }

            // Ensure measure DOM matches chosenBoostPx with exact spacers
            const currentBoostAttr = scopeEl.getAttribute('data-spacing-boost') === 'true';
            const currentBoostVal = parseInt(
              scopeEl.style.getPropertyValue('--autofit-boost') || '0',
              10
            );
            if (
              (chosenBoostPx > 0 && (!currentBoostAttr || currentBoostVal !== chosenBoostPx)) ||
              (chosenBoostPx === 0 && currentBoostAttr)
            ) {
              chosenResult = measureAtBoost(chosenBoostPx);
            }
          }
        }
      }

      const finalP1BlankPx = chosenResult.pageMetrics?.[0]?.bottomBlankPx ?? baselineP1BlankPx;
      const overfull = isResume && chosenResult.pageCount > MAX_RESUME_PAGES;
      const finalResult = overfull ? clampResumePaginationToTwoPages(chosenResult) : chosenResult;

      setAutofitLevel((prev) => (prev === chosenLevel ? prev : chosenLevel));
      setSpacingCompactExtra((prev) => (prev === chosenExtraCompact ? prev : chosenExtraCompact));
      setSpacingBoostPx((prev) => (prev === chosenBoostPx ? prev : chosenBoostPx));
      setSpacingBoostSkipped((prev) => (prev === boostSkipped ? prev : boostSkipped));
      setPage1BlankBeforeBoostPx((prev) => (prev === baselineP1BlankPx ? prev : baselineP1BlankPx));
      setPage1BlankAfterBoostPx((prev) => (prev === finalP1BlankPx ? prev : finalP1BlankPx));
      setIsOverfull((prev) => (prev === overfull ? prev : overfull));
      setFitOnePageActive(false);
      setFitOnePageScale(1);
      setFitOnePageBodyPx(baseBodyPx);
      setBaselinePage2Lines(finalResult.pageCount === 2 && !overfull ? p2LinesBaseline : 0);
      if (fitAutoTurnedOff || !isResume || finalResult.pageCount !== 2 || overfull || p2LinesBaseline > FIT_ONE_PAGE_MAX_PAGE2_LINES) {
        setFitOnePageEligible(false);
      }
      setPagination(finalResult);
      onOverfullChange?.(overfull);
      onPageCountChange?.(finalResult.pageCount);
      if (fitAutoTurnedOff) {
        emitFitOnePageStatus({
          eligible: false,
          active: false,
          bodyPx: baseBodyPx,
          fitScale: 1,
          usedSpacingCompaction: false,
          baselinePage2Lines: p2LinesBaseline,
          autoTurnedOff: true,
        });
      } else if (!isResume || finalResult.pageCount !== 2 || overfull || p2LinesBaseline > FIT_ONE_PAGE_MAX_PAGE2_LINES) {
        emitFitOnePageStatus({
          eligible: false,
          active: false,
          bodyPx: baseBodyPx,
          fitScale: 1,
          usedSpacingCompaction: false,
          baselinePage2Lines: finalResult.pageCount === 2 && !overfull ? p2LinesBaseline : 0,
          autoTurnedOff: false,
        });
      }
    } finally {
      isMeasuringRef.current = false;
    }
  }, [
    isAutoFitResume,
    isResume,
    resumeFontScale,
    baseBodyPx,
    fitOnePageRequested,
    data.templateId,
    onOverfullChange,
    onPageCountChange,
    emitFitOnePageStatus,
  ]);

  useLayoutEffect(() => {
    setIsPaginationSettled(false);
    runPaginationCalculation();
  }, [
    data.templateId,
    data.type,
    data.customization.fontFamily,
    data.customization.fontSize,
    data.customization.headingSize,
    data.customization.lineHeight,
    data.customization.margins,
    data.customization.sectionSpacing,
    data.customization.fitOnePage,
    data.experience,
    data.education,
    data.skills,
    data.projects,
    data.certifications,
    data.achievements,
    data.customSections,
    data.executiveMetrics,
    data.showExecutiveMetrics,
    data.summary,
    data.personal,
    data.contact,
    runPaginationCalculation,
  ]);

  // Debounced offscreen floor simulation (runs ONLY when Fit to 1 page is OFF and resume is 2 pages, not overfull, <= 30 lines on page 2)
  useEffect(() => {
    const justTurnedOff = prevFitRequestedRef.current && !fitOnePageRequested;
    prevFitRequestedRef.current = fitOnePageRequested;

    if (!isResume || !isAutoFitResume || fitOnePageRequested) {
      return;
    }
    if (
      pagination.pageCount !== 2 ||
      isOverfull ||
      baselinePage2Lines <= 0 ||
      baselinePage2Lines > FIT_ONE_PAGE_MAX_PAGE2_LINES
    ) {
      setFitOnePageEligible(false);
      emitFitOnePageStatus({
        eligible: false,
        active: false,
        bodyPx: baseBodyPx,
        fitScale: 1,
        usedSpacingCompaction: false,
        baselinePage2Lines,
        autoTurnedOff: false,
      });
      return;
    }

    let cancelled = false;
    const delayMs = justTurnedOff || !hasRunInitialSimRef.current ? 0 : 180;
    const timer = setTimeout(() => {
      if (cancelled || isMeasuringRef.current) return;
      const measureEl = measureRef.current;
      if (!measureEl) return;
      if (typeof window !== 'undefined' && measureEl.getBoundingClientRect().width < 10) return;
      const flowRoot =
        (measureEl.querySelector('.document-page-sheet') as HTMLElement | null) || measureEl;
      const scopeEl = measureEl.querySelector(
        '[data-autofit-scope="true"], [data-sidebar-autofit-scope="true"]'
      ) as HTMLElement | null;
      if (!scopeEl) return;

      isMeasuringRef.current = true;
      const prevLevel = scopeEl.getAttribute('data-autofit-level') ?? '0';
      const prevExtra = scopeEl.getAttribute('data-spacing-compact-extra');
      const prevBoost = scopeEl.getAttribute('data-spacing-boost');
      const prevBoostVal = scopeEl.style.getPropertyValue('--autofit-boost');
      const prevFitAttr = scopeEl.getAttribute('data-fit-one-page');
      const prevFitScaleVal = scopeEl.style.getPropertyValue('--resume-fit-scale');

      let fitsAtFloor = false;
      try {
        const floorTarget = Math.min(baseBodyPx, FIT_ONE_PAGE_MIN_BODY_PX);
        const floorScale = baseBodyPx > 0 ? Math.min(1, floorTarget / baseBodyPx) : 1;
        scopeEl.removeAttribute('data-spacing-boost');
        scopeEl.style.removeProperty('--autofit-boost');
        scopeEl.removeAttribute('data-spacing-compact-extra');
        scopeEl.setAttribute('data-autofit-level', '1');
        scopeEl.setAttribute('data-fit-one-page', 'true');
        scopeEl.style.setProperty('--resume-fit-scale', String(Number(floorScale.toFixed(6))));
        void scopeEl.offsetHeight;

        const effectiveTopMargin = resolveResumeTopMarginPx(flowRoot);
        const effectiveBottomMargin = resolvePageBottomMarginPx(data.type);
        const probe = layoutPaginatedDocument(flowRoot, {
          pageHeight: EXPORT_A4_HEIGHT_PX,
          topPadding: effectiveTopMargin,
          bottomPadding: effectiveBottomMargin,
          applySpacers: false,
          documentType: data.type,
          isResume: true,
        });
        const bottom = probe.contentBottom ?? probe.naturalHeight ?? probe.totalHeight;
        fitsAtFloor =
          probe.pageCount === 1 && bottom <= EXPORT_A4_HEIGHT_PX - effectiveBottomMargin - 1;
      } finally {
        scopeEl.setAttribute('data-autofit-level', prevLevel);
        if (prevExtra) scopeEl.setAttribute('data-spacing-compact-extra', prevExtra);
        else scopeEl.removeAttribute('data-spacing-compact-extra');
        if (prevBoost) scopeEl.setAttribute('data-spacing-boost', prevBoost);
        else scopeEl.removeAttribute('data-spacing-boost');
        if (prevBoostVal) scopeEl.style.setProperty('--autofit-boost', prevBoostVal);
        else scopeEl.style.removeProperty('--autofit-boost');
        if (prevFitAttr) scopeEl.setAttribute('data-fit-one-page', prevFitAttr);
        else scopeEl.removeAttribute('data-fit-one-page');
        if (prevFitScaleVal) scopeEl.style.setProperty('--resume-fit-scale', prevFitScaleVal);
        else scopeEl.style.removeProperty('--resume-fit-scale');
        isMeasuringRef.current = false;
      }

      if (cancelled) return;
      hasRunInitialSimRef.current = true;
      setFitOnePageEligible(fitsAtFloor);
      emitFitOnePageStatus({
        eligible: fitsAtFloor,
        active: false,
        bodyPx: baseBodyPx,
        fitScale: 1,
        usedSpacingCompaction: false,
        baselinePage2Lines,
        autoTurnedOff: false,
      });
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    isResume,
    isAutoFitResume,
    fitOnePageRequested,
    pagination.pageCount,
    pagination.contentBottom,
    isOverfull,
    baselinePage2Lines,
    baseBodyPx,
    isPaginationSettled,
    emitFitOnePageStatus,
  ]);

  // Recalculate reliably after fonts, images, and resize settle
  useEffect(() => {
    let active = true;
    const cleanups: Array<() => void> = [];
    let rafId1 = 0;
    let rafId2 = 0;

    const scheduleCalculation = () => {
      if (!active) return;
      runPaginationCalculation();
    };

    const timer = setTimeout(scheduleCalculation, 150);
    cleanups.push(() => clearTimeout(timer));

    const measureEl = measureRef.current;
    const rootEl = rootRef.current;

    // Watch ResizeObserver on offscreen measurement container and parent wrapper width
    if (typeof ResizeObserver !== 'undefined' && (measureEl || rootEl)) {
      let roTimer: ReturnType<typeof setTimeout> | null = null;
      const ro = new ResizeObserver(() => {
        if (!active || isMeasuringRef.current) return;
        if (roTimer) clearTimeout(roTimer);
        roTimer = setTimeout(() => {
          if (active) runPaginationCalculation();
        }, 40);
      });
      if (measureEl) ro.observe(measureEl);
      if (rootEl) ro.observe(rootEl);
      cleanups.push(() => {
        ro.disconnect();
        if (roTimer) clearTimeout(roTimer);
      });
    }

    if (typeof window !== 'undefined') {
      let resizeTimer: ReturnType<typeof setTimeout> | null = null;
      const onWindowResize = () => {
        if (!active) return;
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (active) runPaginationCalculation();
        }, 60);
      };
      window.addEventListener('resize', onWindowResize);
      cleanups.push(() => {
        window.removeEventListener('resize', onWindowResize);
        if (resizeTimer) clearTimeout(resizeTimer);
      });
    }

    // Wait for fonts (plus Noto Sans Gujarati / Devanagari if present) and images
    const waitForResourcesAndSettle = async () => {
      try {
        if (typeof document !== 'undefined' && document.fonts) {
          const textContent = measureEl?.textContent || '';
          const extraLoads: Array<Promise<FontFace[]>> = [];
          if (GUJARATI_CHAR_REGEX.test(textContent)) {
            extraLoads.push(
              document.fonts.load('400 14px "Noto Sans Gujarati"'),
              document.fonts.load('600 14px "Noto Sans Gujarati"')
            );
          }
          if (/[\u0900-\u097F]/.test(textContent)) {
            extraLoads.push(
              document.fonts.load('400 14px "Noto Sans Devanagari"'),
              document.fonts.load('600 14px "Noto Sans Devanagari"')
            );
          }
          if (extraLoads.length > 0) {
            await Promise.allSettled(extraLoads);
          }
          await document.fonts.ready;
        }
      } catch {}

      if (measureEl) {
        const imgs = Array.from(measureEl.querySelectorAll('img'));
        await Promise.all(
          imgs.map(
            (img) =>
              new Promise<void>((resolve) => {
                const finish = async () => {
                  try {
                    if (img.complete && img.naturalWidth > 0 && typeof img.decode === 'function') {
                      await img.decode();
                    }
                  } catch {}
                  resolve();
                };
                if (img.complete) {
                  void finish();
                  return;
                }
                const onLoadOrError = () => {
                  img.removeEventListener('load', onLoadOrError);
                  img.removeEventListener('error', onLoadOrError);
                  void finish();
                };
                img.addEventListener('load', onLoadOrError);
                img.addEventListener('error', onLoadOrError);
                cleanups.push(() => {
                  img.removeEventListener('load', onLoadOrError);
                  img.removeEventListener('error', onLoadOrError);
                });
              })
          )
        );
      }

      if (!active) return;
      runPaginationCalculation();
      rafId1 = requestAnimationFrame(() => {
        if (!active) return;
        runPaginationCalculation();
        rafId2 = requestAnimationFrame(() => {
          if (active) setIsPaginationSettled(true);
        });
      });
    };

    let fontRafId1 = 0;
    let fontRafId2 = 0;

    if (typeof window !== 'undefined') {
      const onGenovaFontsReady = () => {
        if (!active || isMeasuringRef.current) return;
        if (fontRafId1) cancelAnimationFrame(fontRafId1);
        if (fontRafId2) cancelAnimationFrame(fontRafId2);
        setIsPaginationSettled(false);
        runPaginationCalculation();
        fontRafId1 = requestAnimationFrame(() => {
          if (!active) return;
          runPaginationCalculation();
          fontRafId2 = requestAnimationFrame(() => {
            if (active) setIsPaginationSettled(true);
          });
        });
      };
      window.addEventListener('genova:fonts-ready', onGenovaFontsReady);
      cleanups.push(() => {
        window.removeEventListener('genova:fonts-ready', onGenovaFontsReady);
      });
    }

    void waitForResourcesAndSettle();

    return () => {
      active = false;
      if (rafId1) cancelAnimationFrame(rafId1);
      if (rafId2) cancelAnimationFrame(rafId2);
      if (fontRafId1) cancelAnimationFrame(fontRafId1);
      if (fontRafId2) cancelAnimationFrame(fontRafId2);
      cleanups.forEach((fn) => fn());
    };
  }, [data, runPaginationCalculation]);

  const {
    pageBreaks,
    pageCount,
    isMultiPage,
    spacers,
  } = pagination;

  // Replay exact marginTop pagination spacers onto every visible preview sheet so Preview == PDF pixel-for-pixel
  useLayoutEffect(() => {
    const container = visiblePagesRef.current;
    if (!container) return;
    const sheets = Array.from(container.querySelectorAll('.a4-page-sheet')) as HTMLElement[];
    const totalHeightPx = `${pageCount * EXPORT_A4_HEIGHT_PX}px`;
    for (const sheet of sheets) {
      const flowRoot = (sheet.querySelector('.document-page-sheet') as HTMLElement | null) || sheet;
      replayPaginationSpacers(flowRoot, spacers);
      flowRoot.style.height = totalHeightPx;
      flowRoot.style.minHeight = totalHeightPx;
    }
  }, [pageCount, spacers, autofitLevel, spacingCompactExtra, spacingBoostPx, fitOnePageActive, fitOnePageScale, data]);

  const renderScopedTemplate = () => {
    const boostAttr = spacingBoostPx > 0 ? 'true' : undefined;
    const extraCompactAttr = spacingCompactExtra ? 'true' : undefined;
    const fitOnePageAttr = fitOnePageActive ? 'true' : undefined;
    const scopeStyle: React.CSSProperties | undefined =
      spacingBoostPx > 0 || fitOnePageActive
        ? ({
            ...(spacingBoostPx > 0 ? { '--autofit-boost': `${spacingBoostPx}px` } : {}),
            ...(fitOnePageActive ? { '--resume-fit-scale': String(fitOnePageScale) } : {}),
          } as React.CSSProperties)
        : undefined;

    if (isSingleColumnResume) {
      return (
        <div
          data-autofit-scope="true"
          data-autofit-level={String(autofitLevel)}
          data-resume-font-scale={resumeFontScale}
          data-spacing-compact-extra={extraCompactAttr}
          data-spacing-boost={boostAttr}
          data-fit-one-page={fitOnePageAttr}
          style={scopeStyle}
        >
          <style>{SINGLE_COLUMN_AUTOFIT_CSS}</style>
          <TemplateComponent data={data} />
        </div>
      );
    }
    if (isSidebarResume) {
      return (
        <div
          data-sidebar-autofit-scope="true"
          data-autofit-level={String(autofitLevel)}
          data-resume-font-scale={resumeFontScale}
          data-spacing-compact-extra={extraCompactAttr}
          data-spacing-boost={boostAttr}
          data-fit-one-page={fitOnePageAttr}
          style={scopeStyle}
        >
          <style>{SIDEBAR_AUTOFIT_CSS}</style>
          <TemplateComponent data={data} />
        </div>
      );
    }
    return (
      <div
        data-autofit-scope="false"
        data-autofit-level="0"
        data-resume-font-scale={resumeFontScale}
      >
        <TemplateComponent data={data} />
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      className="w-full flex flex-col items-center"
      data-pagination-settled={isPaginationSettled ? 'true' : 'false'}
      data-autofit-active={isAutoFitResume && autofitLevel > 0 ? 'true' : 'false'}
      data-autofit-level={isAutoFitResume ? autofitLevel : 0}
      data-spacing-boost-px={isResume ? spacingBoostPx : 0}
      data-spacing-boost-skipped={isResume && spacingBoostSkipped ? 'true' : 'false'}
      data-p1-blank-before-boost={isResume ? page1BlankBeforeBoostPx : 0}
      data-p1-blank-after-boost={isResume ? page1BlankAfterBoostPx : 0}
      data-overfull={isResume && isOverfull ? 'true' : 'false'}
      data-fit-one-page-active={isResume && fitOnePageActive ? 'true' : 'false'}
      data-fit-one-page-eligible={isResume && (fitOnePageActive || fitOnePageEligible) ? 'true' : 'false'}
      data-fit-one-page-body-px={isResume ? fitOnePageBodyPx : 0}
      data-fit-one-page-scale={isResume ? fitOnePageScale : 1}
      data-page2-lines={isResume ? baselinePage2Lines : 0}
    >
      {/* Hidden measurement container rendered offscreen at exact 794px A4 width */}
      <div
        ref={measureRef}
        data-measure-container="true"
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '-9999px',
          top: 0,
          width: `${EXPORT_A4_WIDTH_PX}px`,
          backgroundColor: '#ffffff',
          boxSizing: 'border-box',
          visibility: 'hidden',
          pointerEvents: 'none',
          zIndex: -99,
        }}
      >
        <style>{MEASURE_RESET_CSS}</style>
        {renderScopedTemplate()}
      </div>

      {/* Visible Multi-Page Preview */}
      <div
        ref={visiblePagesRef}
        className="w-full flex flex-col items-center space-y-8 print:space-y-0"
      >
        {pageBreaks.map((page, idx) => {
          const isFirstPage = idx === 0;
          const isLastPage = page.isLastPage;
          const isUnclippedSinglePage = isFirstPage && isLastPage;

          return (
            <div
              key={`page-${idx}-${data.templateId}`}
              className="flex flex-col items-center w-full group/page"
            >
              {/* Floating Page Indicator Badge */}
              <div className="text-xs font-medium text-slate-500 mb-2.5 print:hidden flex items-center gap-2 select-none">
                <span className="bg-white/90 backdrop-blur-xs px-3 py-1 rounded-full border border-slate-200/90 shadow-2xs font-mono text-[11px] text-slate-600 font-semibold group-hover/page:border-indigo-300 group-hover/page:text-[#5B4BDB] transition-colors">
                  Page {idx + 1} of {pageCount}
                </span>
                {isMultiPage && (
                  <span className="text-[10px] text-slate-400">
                    {isFirstPage ? '• Starts' : isLastPage ? '• Concludes' : '• Continued'}
                  </span>
                )}
              </div>

              {/* Single A4 Page Sheet (exact 794×1123 matching PDF export) */}
              <div
                id={`a4-sheet-${idx}`}
                className="document-page-sheet a4-page-sheet bg-white shadow-xl hover:shadow-2xl transition-all border border-slate-200/80 rounded-xs relative print:shadow-none print:border-none"
                data-document-page={idx + 1}
                data-page-index={idx}
                data-document-type={data.type}
                style={{
                  width: `${EXPORT_A4_WIDTH_PX}px`,
                  height: `${EXPORT_A4_HEIGHT_PX}px`,
                  overflow: isUnclippedSinglePage ? 'visible' : 'hidden',
                  position: 'relative',
                  backgroundColor: '#ffffff',
                  wordBreak: 'normal',
                  overflowWrap: 'break-word',
                  hyphens: 'none',
                }}
              >
                {/* Content Viewport Window (exact 1123px slice, zero preview-only marginTop) */}
                <div
                  data-page-viewport="true"
                  style={{
                    position: 'relative',
                    overflow: isUnclippedSinglePage ? 'visible' : 'hidden',
                    marginTop: '0px',
                    height: `${EXPORT_A4_HEIGHT_PX}px`,
                    padding: 0,
                  }}
                >
                  <div
                    data-page-flow="true"
                    style={{
                      position: 'relative',
                      transform: idx > 0 ? `translateY(-${idx * EXPORT_A4_HEIGHT_PX}px)` : 'none',
                      width: '100%',
                    }}
                  >
                    {renderScopedTemplate()}
                  </div>
                </div>

                {/* Diagonal PREVIEW Watermark Overlay for Unpaid Premium Templates */}
                {isUnpaidPremium && (
                  <div
                    className="no-export-when-paid absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-30 select-none"
                    aria-hidden="true"
                  >
                    <div className="transform -rotate-45 text-rose-500/25 border-4 border-dashed border-rose-500/30 rounded-3xl px-12 py-5 text-6xl sm:text-7xl font-black tracking-[0.25em] uppercase font-sans print:text-slate-500/40 print:border-slate-500/40">
                      PREVIEW
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
