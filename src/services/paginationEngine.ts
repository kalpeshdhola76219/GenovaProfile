// LOCKED EXPORT & PAGINATION ENGINE — DO NOT MODIFY UNLESS EXPLICITLY REQUESTED
/**
 * Universal Multi-Page Pagination Engine for Genova Profile
 * 
 * Accurately calculates page count, optimal section/item break boundaries,
 * and distributes resume/CV content across standard A4 pages (800px × 1131px @ 96 DPI / 210mm × 297mm).
 * 
 * Prevents duplicate text lines, orphan headings, cut bullet points, text clipping, and ensures 100% consistency
 * between live preview, PDF export, and physical printing.
 */

export const EXPORT_A4_WIDTH_PX = 794;
export const EXPORT_A4_HEIGHT_PX = 1123;
export const EXPORT_PAGE_TOP_MARGIN_PX = 36;
export const EXPORT_PAGE_BOTTOM_MARGIN_PX = 40;

export const A4_DIMENSIONS = {
  widthPx: EXPORT_A4_WIDTH_PX,
  heightPx: EXPORT_A4_HEIGHT_PX, // 794 * (297 / 210) ≈ 1122.9px
  aspectRatio: 297 / 210,
  defaultTopPaddingPx: EXPORT_PAGE_TOP_MARGIN_PX,
  defaultBottomPaddingPx: EXPORT_PAGE_BOTTOM_MARGIN_PX,
  minPageContentHeightPx: 280,
} as const;

import type { DocumentData } from '../types/document';

export const SINGLE_COLUMN_AUTO_FIT_TEMPLATES = new Set<string>([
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
  'resume-classic',
  'resume-prem-minimal-executive',
  'resume-prem-tech-lead',
  'resume-prem-consultant',
  'resume-executive-premium',
]);

export const SIDEBAR_COLUMN_TEMPLATES = new Set<string>([
  'resume-two-column',
  'resume-monaco-sovereign',
  'resume-prem-creative-lead',
  'resume-prem-international',
  'resume-creative',
]);

function deduplicateSkillsList(data: DocumentData): DocumentData {
  if (!Array.isArray(data.skills)) return data;
  const seen = new Set<string>();
  const dedupedSkills = data.skills.filter((skill) => {
    const normalized = (skill?.name || '').trim().toLowerCase();
    if (!normalized) return false;
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
  return {
    ...data,
    skills: dedupedSkills,
  };
}

export function deduplicateSkillsForSingleColumn(data: DocumentData): DocumentData {
  if (
    data.type !== 'resume' ||
    !SINGLE_COLUMN_AUTO_FIT_TEMPLATES.has(data.templateId) ||
    !Array.isArray(data.skills)
  ) {
    return data;
  }
  return deduplicateSkillsList(data);
}

export function deduplicateSkillsForSidebar(data: DocumentData): DocumentData {
  if (
    data.type !== 'resume' ||
    !SIDEBAR_COLUMN_TEMPLATES.has(data.templateId) ||
    !Array.isArray(data.skills)
  ) {
    return data;
  }
  return deduplicateSkillsList(data);
}

export interface PageBreakInfo {
  pageIndex: number;
  startY: number;        // Y coordinate in spaced document flow
  endY: number;          // Y coordinate where page ends in spaced document flow
  contentHeight: number; // endY - startY
  isLastPage: boolean;
}

export interface AppliedPaginationSpacer {
  elementIndex: number;
  marginTopPx: number;
}

export interface PageBottomMetric {
  pageIndex: number;
  contentBottomOffset: number; // relative to top of that page (0..pageHeight)
  bottomBlankPx: number;       // Math.max(0, pageHeight - contentBottomOffset)
}

export interface DocumentPaginationResult {
  pageCount: number;
  pageBreaks: PageBreakInfo[];
  totalHeight: number;
  naturalHeight?: number;
  isMultiPage: boolean;
  contentBottom?: number;
  lastPageLineCount?: number;
  spacers?: AppliedPaginationSpacer[];
  pageMetrics?: PageBottomMetric[];
}

export interface SharedPaginationOptions {
  pageHeight?: number;
  topPadding?: number;
  bottomPadding?: number;
  minPageHeight?: number;
  /** Keep applied marginTop spacers on flowRoot (default true). Set false to restore after measurement. */
  applySpacers?: boolean;
}

/**
 * Removes any previously applied marginTop pagination spacers on flowRoot
 * and restores original inline marginTop values.
 */
export function resetPaginationSpacers(flowRoot: HTMLElement | null): void {
  if (!flowRoot || typeof flowRoot.querySelectorAll !== 'function') return;
  const pushed = Array.from(flowRoot.querySelectorAll('[data-pagination-spacer]')) as HTMLElement[];
  for (const el of pushed) {
    const origMt = typeof el.getAttribute === 'function' ? el.getAttribute('data-orig-mt') ?? '' : '';
    if (el.style) {
      el.style.marginTop = origMt;
    }
    if (typeof el.removeAttribute === 'function') {
      el.removeAttribute('data-pagination-spacer');
      el.removeAttribute('data-orig-mt');
    }
  }
}

/**
 * Replays spacer marginTop offsets (from layoutPaginatedDocument) onto an identical
 * template DOM tree (used by visible preview page sheets so Preview == PDF pixel-for-pixel).
 */
export function replayPaginationSpacers(
  flowRoot: HTMLElement | null,
  spacers: AppliedPaginationSpacer[] | undefined
): void {
  if (!flowRoot) return;
  resetPaginationSpacers(flowRoot);
  if (!spacers || spacers.length === 0 || typeof flowRoot.querySelectorAll !== 'function') return;
  const allNodes = Array.from(flowRoot.querySelectorAll('*')) as HTMLElement[];
  for (const s of spacers) {
    const target = allNodes[s.elementIndex];
    if (!target || !target.style) continue;
    if (typeof target.hasAttribute === 'function' && !target.hasAttribute('data-pagination-spacer')) {
      if (typeof target.setAttribute === 'function') {
        target.setAttribute('data-orig-mt', target.style.marginTop || '');
        target.setAttribute('data-pagination-spacer', 'true');
      }
    }
    target.style.marginTop = `${s.marginTopPx}px`;
  }
}

/**
 * Shared Export + Preview Pagination Algorithm.
 * Executes the exact multi-page pagination pass used by PDF/PNG export:
 *   - Page height: 1123px (A4 @ 96 DPI at 794px width)
 *   - Page 2+ top margin: 36px, page bottom margin: 40px
 *   - Pass 1: Scans headings, [data-entry] items, compact .avoid-break blocks, and compact .space-y-* items.
 *             Splits [data-entry] experience entries between bullets when they have 4 or more bullets (any height),
 *             keeping header + first 2 bullets together on the starting page and preventing single-bullet tail widows
 *             on the next page; entries with 1-3 bullets as well as education, certification, and project entries
 *             stay atomic (pushing lone preceding headings together so no heading is orphaned).
 *   - Pass 2: Safety sweep over leaf paragraphs/bullets/tables/grid cells (4 < h <= 220px).
 *   - Computes pageCount, per-page bottom blank space, lastPageLineCount, and exact DOM spacers.
 */
export function layoutPaginatedDocument(
  flowRoot: HTMLElement | null,
  options?: SharedPaginationOptions
): DocumentPaginationResult {
  const pageHeight = options?.pageHeight ?? EXPORT_A4_HEIGHT_PX;
  const topMargin = options?.topPadding ?? EXPORT_PAGE_TOP_MARGIN_PX;
  const bottomMargin = options?.bottomPadding ?? EXPORT_PAGE_BOTTOM_MARGIN_PX;
  const keepSpacers = options?.applySpacers ?? true;

  if (!flowRoot) {
    return {
      pageCount: 1,
      pageBreaks: [
        {
          pageIndex: 0,
          startY: 0,
          endY: pageHeight,
          contentHeight: pageHeight,
          isLastPage: true,
        },
      ],
      totalHeight: pageHeight,
      naturalHeight: pageHeight,
      isMultiPage: false,
      contentBottom: pageHeight,
      lastPageLineCount: 1,
      spacers: [],
      pageMetrics: [{ pageIndex: 0, contentBottomOffset: pageHeight, bottomBlankPx: 0 }],
    };
  }

  // Always start from clean un-spaced state
  resetPaginationSpacers(flowRoot);

  // Measure scale factor if rendered inside a scaled container
  const rootRectInitial = flowRoot.getBoundingClientRect();
  const layoutWidth = flowRoot.offsetWidth || flowRoot.clientWidth;
  const measuredScale =
    layoutWidth > 0 && rootRectInitial.width > 0 ? rootRectInitial.width / layoutWidth : 1;
  const domScale = measuredScale > 0.05 && Number.isFinite(measuredScale) ? measuredScale : 1;

  // Track virtual vertical shifts only when running on static Node unit-test mocks without real CSS reflow
  const mockShifts: Array<{ origTop: number; delta: number; el: HTMLElement }> = [];
  const getVirtualShift = (origTop: number, el: HTMLElement): number => {
    let total = 0;
    for (const s of mockShifts) {
      if (el === s.el || origTop >= s.origTop - 1) {
        total += s.delta;
      }
    }
    return total;
  };

  const getRelRect = (el: HTMLElement) => {
    const rootTop = flowRoot.getBoundingClientRect().top;
    const r = el.getBoundingClientRect();
    const rawTop = Math.round((r.top - rootTop) / domScale);
    const rawBottom = Math.round((r.bottom - rootTop) / domScale);
    const shift = mockShifts.length > 0 ? getVirtualShift(rawTop, el) : 0;
    const top = rawTop + shift;
    const bottom = rawBottom + shift;
    return {
      top,
      bottom,
      height: bottom - top,
      width: Math.round(r.width / domScale),
    };
  };

  const measureContentBottom = (): number => {
    void flowRoot.offsetHeight;
    const rootTop = flowRoot.getBoundingClientRect().top;
    let maxLeafBottom = 0;
    const allEls =
      typeof flowRoot.querySelectorAll === 'function'
        ? (Array.from(
            flowRoot.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, img')
          ) as HTMLElement[])
        : [];
    for (const el of allEls) {
      const childCount = el.children ? el.children.length : 0;
      if ((childCount === 0 && (el.textContent || '').trim().length > 0) || el.tagName === 'IMG') {
        const rawTop = Math.round((el.getBoundingClientRect().top - rootTop) / domScale);
        const rawBottom = Math.round((el.getBoundingClientRect().bottom - rootTop) / domScale);
        const shift = mockShifts.length > 0 ? getVirtualShift(rawTop, el) : 0;
        const b = rawBottom + shift;
        if (b > maxLeafBottom) maxLeafBottom = b;
      }
    }
    const maxShift = mockShifts.reduce((acc, s) => acc + s.delta, 0);
    return Math.max(maxLeafBottom, (flowRoot.scrollHeight || flowRoot.offsetHeight || 0) + maxShift);
  };

  const allDomNodes =
    typeof flowRoot.querySelectorAll === 'function'
      ? (Array.from(flowRoot.querySelectorAll('*')) as HTMLElement[])
      : [];
  const domIndexMap = new Map<HTMLElement, number>();
  allDomNodes.forEach((n, idx) => domIndexMap.set(n, idx));

  const spacers: AppliedPaginationSpacer[] = [];

  const pushToNextPage = (el: HTMLElement, pageIdx: number) => {
    const curRect = getRelRect(el);
    const targetTop = (pageIdx + 1) * pageHeight + topMargin;
    const delta = Math.ceil(targetTop - curRect.top);
    if (delta > 0) {
      const doc = flowRoot.ownerDocument;
      const view = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
      const existingMargin =
        view && typeof view.getComputedStyle === 'function'
          ? parseFloat(view.getComputedStyle(el).marginTop) || 0
          : parseFloat(el.style?.marginTop || '0') || 0;

      if (!el.style) {
        (el as unknown as { style: Record<string, string> }).style = {};
      }
      if (typeof el.hasAttribute === 'function' && !el.hasAttribute('data-pagination-spacer')) {
        if (typeof el.setAttribute === 'function') {
          el.setAttribute('data-orig-mt', el.style.marginTop || '');
          el.setAttribute('data-pagination-spacer', 'true');
        }
      }

      const rawBeforeTop = Math.round((el.getBoundingClientRect().top - flowRoot.getBoundingClientRect().top) / domScale);
      const newMarginTopPx = Math.round((existingMargin + delta) * 100) / 100;
      el.style.marginTop = `${newMarginTopPx}px`;
      void flowRoot.offsetHeight;
      const rawAfterTop = Math.round((el.getBoundingClientRect().top - flowRoot.getBoundingClientRect().top) / domScale);

      // Detect static mock DOM (where inline style.marginTop does not trigger browser reflow)
      if (Math.abs(rawAfterTop - rawBeforeTop) < 1) {
        mockShifts.push({ origTop: rawBeforeTop, delta, el });
      }

      const elIdx = domIndexMap.get(el);
      if (elIdx !== undefined) {
        const prevEntry = spacers.find((s) => s.elementIndex === elIdx);
        if (prevEntry) {
          prevEntry.marginTopPx = newMarginTopPx;
        } else {
          spacers.push({ elementIndex: elIdx, marginTopPx: newMarginTopPx });
        }
      }
    }
  };

  // Enforce breakInside: avoid & flexShrink: 0 metadata column invariants on all entries
  const allEntriesForStyle =
    typeof flowRoot.querySelectorAll === 'function'
      ? (Array.from(flowRoot.querySelectorAll('[data-entry]')) as HTMLElement[])
      : [];
  for (const el of allEntriesForStyle) {
    if (el.style) {
      el.style.breakInside = 'avoid';
      (el.style as unknown as { pageBreakInside?: string }).pageBreakInside = 'avoid';
    }
    if (typeof el.querySelectorAll === 'function') {
      const rightCols = Array.from(
        el.querySelectorAll('[data-right-col], [data-date-col], [data-link-col], td:last-child, .whitespace-nowrap')
      ) as HTMLElement[];
      for (const col of rightCols) {
        if (col && col.style) {
          col.style.flexShrink = '0';
          col.style.overflow = 'visible';
        }
      }
    }
  }

  const totalNaturalHeight = measureContentBottom();
  if (totalNaturalHeight > pageHeight) {
    const pushedElements = new Set<HTMLElement>();
    const atomicMultiColumnRows = new Set<HTMLElement>();
    const tallMultiColumnRows = new Set<HTMLElement>();

    const getElClasses = (el: HTMLElement): string[] => {
      if (el.classList && typeof el.classList[Symbol.iterator] === 'function') {
        return Array.from(el.classList);
      }
      if (typeof el.className === 'string' && el.className.trim()) {
        return el.className.trim().split(/\s+/);
      }
      return [];
    };

    const hasElClass = (el: HTMLElement, cls: string): boolean => {
      if (el.classList && typeof el.classList.contains === 'function') {
        return el.classList.contains(cls);
      }
      return typeof el.className === 'string' && el.className.split(/\s+/).includes(cls);
    };

    const hasElAttr = (el: HTMLElement, attr: string): boolean =>
      typeof el.hasAttribute === 'function' ? el.hasAttribute(attr) : false;

    const hasStrictAncestor = (node: HTMLElement, ancestorSet: Set<HTMLElement>): boolean => {
      if (ancestorSet.size === 0) return false;
      let cur: HTMLElement | null =
        (node as { parentElement?: HTMLElement | null }).parentElement ?? null;
      if (cur) {
        while (cur && cur !== flowRoot) {
          if (ancestorSet.has(cur)) return true;
          cur = (cur as { parentElement?: HTMLElement | null }).parentElement ?? null;
        }
        return false;
      }
      for (const anc of ancestorSet) {
        if (anc !== node && typeof anc.contains === 'function' && anc.contains(node)) {
          return true;
        }
      }
      return false;
    };

    const docObj = (flowRoot as { ownerDocument?: Document }).ownerDocument;
    const viewWin = docObj?.defaultView || (typeof window !== 'undefined' ? window : null);

    const countCssGridTracks = (templateCols: string): number => {
      const trimmed = (templateCols || '').trim();
      if (!trimmed || trimmed === 'none' || trimmed === 'auto') return 0;
      const normalized = trimmed.replace(/\([^)]*\)/g, 'x');
      return normalized.split(/\s+/).filter(Boolean).length;
    };

    const isMultiColumnRow = (el: HTMLElement): boolean => {
      if (!el || el === flowRoot) return false;
      const tag = (el.tagName || '').toUpperCase();
      if (tag !== 'DIV' && tag !== 'SECTION' && tag !== 'ARTICLE' && tag !== 'ASIDE') {
        return false;
      }
      if (
        hasElAttr(el, 'data-bullet') ||
        hasElAttr(el, 'data-entry') ||
        hasElAttr(el, 'data-header-block') ||
        hasElAttr(el, 'data-page-viewport') ||
        hasElAttr(el, 'data-page-flow') ||
        hasElAttr(el, 'data-col-viewport') ||
        hasElAttr(el, 'data-col-flow') ||
        hasElAttr(el, 'data-column')
      ) {
        return false;
      }

      const children = el.children ? (Array.from(el.children) as HTMLElement[]) : [];
      if (children.length < 2) return false;

      // Never treat full-page sidebar + main layout containers as a single row
      if (children.some((c) => hasElAttr(c, 'data-column'))) return false;
      if (hasElClass(el, 'grid-cols-12') || hasElClass(el, 'grid-cols-1')) return false;

      const classes = getElClasses(el);
      const hasGridColsClass = classes.some((c) => /^grid-cols-[2-9]$/.test(c));
      const inlineGridCols = countCssGridTracks(el.style?.gridTemplateColumns || '');

      let computedDisplay = '';
      let computedGridCols = 0;
      let computedFlexDir = '';
      let computedFlexWrap = '';
      if (viewWin && typeof viewWin.getComputedStyle === 'function') {
        try {
          const cs = viewWin.getComputedStyle(el);
          computedDisplay = cs.display || '';
          computedGridCols = countCssGridTracks(cs.gridTemplateColumns || '');
          computedFlexDir = cs.flexDirection || '';
          computedFlexWrap = cs.flexWrap || '';
        } catch {
          // Ignore non-Element mocks
        }
      }

      const isGridMultiCol =
        hasGridColsClass ||
        inlineGridCols >= 2 ||
        ((computedDisplay === 'grid' || computedDisplay === 'inline-grid') && computedGridCols >= 2);

      if (isGridMultiCol) {
        return true;
      }

      const isFlexRowCandidate =
        hasElClass(el, 'flex-row') ||
        ((computedDisplay === 'flex' || computedDisplay === 'inline-flex') &&
          computedFlexDir === 'row' &&
          computedFlexWrap !== 'wrap' &&
          !hasElClass(el, 'flex-wrap'));

      if (isFlexRowCandidate) {
        const blockChildren = children.filter((c) => {
          const cTag = (c.tagName || '').toUpperCase();
          return cTag === 'DIV' || cTag === 'SECTION' || cTag === 'ARTICLE' || cTag === 'ASIDE';
        });
        if (blockChildren.length >= 2 && blockChildren.length === children.length) {
          const leftPositions = new Set<number>();
          for (const col of blockChildren) {
            if (typeof col.getBoundingClientRect === 'function') {
              const cr = col.getBoundingClientRect();
              if (cr.width > 0) {
                leftPositions.add(Math.round(cr.left / 10));
              }
            }
          }
          if (leftPositions.size >= 2 || leftPositions.size === 0) {
            return true;
          }
        }
      }

      return false;
    };

    const multiColumnRowSet = new Set<HTMLElement>(allDomNodes.filter(isMultiColumnRow));

    const shouldPushTallMultiColumnRow = (
      row: HTMLElement,
      rowPageIdx: number,
      rowPageEnd: number
    ): boolean => {
      const rowRect = getRelRect(row);
      if (rowRect.bottom <= rowPageEnd) return false;
      if (rowRect.top <= rowPageIdx * pageHeight + 120) return false;
      if (rowRect.height >= pageHeight - 120) return false;

      const cols = row.children ? (Array.from(row.children) as HTMLElement[]) : [];
      for (const col of cols) {
        const colRect = getRelRect(col);
        if (colRect.height < 6 || colRect.bottom <= rowPageEnd) continue;

        // If a column wrapper itself is <= 320px avoid-break (or a leaf card), pushing it alone would split columns
        if (colRect.height <= 320 && (hasElClass(col, 'avoid-break') || hasElAttr(col, 'data-entry'))) {
          return true;
        }

        // Check whether the column's heading or its immediate first block cannot stay together on this page
        const colChildren = col.children ? (Array.from(col.children) as HTMLElement[]) : [];
        const colHeading =
          colChildren.find(
            (c) =>
              /^(H1|H2|H3)$/.test(c.tagName) ||
              hasElAttr(c, 'data-heading') ||
              hasElAttr(c, 'data-section-title')
          ) ||
          (typeof col.querySelector === 'function'
            ? (col.querySelector('h1, h2, h3, [data-heading], [data-section-title]') as HTMLElement | null)
            : null);

        if (colHeading) {
          const hRect = getRelRect(colHeading);
          if (hRect.bottom > rowPageEnd) return true;

          // Inspect immediate content right after the column heading
          const firstEntry =
            typeof col.querySelector === 'function'
              ? (col.querySelector('[data-entry]') as HTMLElement | null)
              : null;
          const nextSibling = colChildren.find((c) => {
            if (c === colHeading) return false;
            const cr = getRelRect(c);
            return cr.height >= 6 && cr.top >= hRect.bottom - 2;
          });
          const firstTarget = firstEntry || nextSibling;
          if (firstTarget) {
            const ftRect = getRelRect(firstTarget);
            // Unwrap wrapper like <div class="space-y-1"> to inspect its very first item if it is tall
            let checkTarget = firstTarget;
            if (
              !hasElAttr(firstTarget, 'data-entry') &&
              ftRect.bottom > rowPageEnd &&
              firstTarget.children &&
              firstTarget.children.length > 1
            ) {
              const firstItem = firstTarget.children[0] as HTMLElement;
              if (firstItem && getRelRect(firstItem).height >= 6) {
                checkTarget = firstItem;
              }
            }
            const ctRect = getRelRect(checkTarget);
            const ctBullets =
              typeof checkTarget.querySelectorAll === 'function'
                ? (Array.from(checkTarget.querySelectorAll('[data-bullet], li')) as HTMLElement[])
                : [];
            const ctSplittable =
              hasElAttr(checkTarget, 'data-entry') &&
              !hasElClass(checkTarget, 'avoid-break') &&
              ctBullets.length >= 4;

            if (ctSplittable) {
              if (getRelRect(ctBullets[1]).bottom > rowPageEnd) return true;
            } else if (ctRect.bottom > rowPageEnd) {
              return true;
            }
          }
        }
      }
      return false;
    };

    // Pass 1: Scan entries, headings, multi-column rows, compact avoid-break sections, and compact space-y items in document order
    const blockSelector =
      'h1, h2, h3, [data-heading], [data-section-title], [data-entry], .avoid-break, [data-atomic], .space-y-1 > div, .space-y-1\\.5 > div, .space-y-2 > div, .space-y-2\\.5 > div, .space-y-3 > div, .space-y-4 > div';
    const rawBlocks =
      typeof flowRoot.querySelectorAll === 'function'
        ? (Array.from(flowRoot.querySelectorAll(blockSelector)) as HTMLElement[])
        : [];
    const mergedBlockSet = new Set<HTMLElement>(rawBlocks);
    for (const row of multiColumnRowSet) {
      mergedBlockSet.add(row);
    }
    const blocks = Array.from(mergedBlockSet).sort((a, b) => {
      const ia = domIndexMap.get(a);
      const ib = domIndexMap.get(b);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      return 0;
    });

    for (let i = 0; i < blocks.length; i++) {
      const el = blocks[i];
      if (pushedElements.has(el)) continue;
      if (hasStrictAncestor(el, atomicMultiColumnRows) || hasStrictAncestor(el, pushedElements)) {
        continue;
      }

      const rect = getRelRect(el);
      if (rect.height < 6) continue;

      const hasAttr = (a: string) => hasElAttr(el, a);
      const hasClass = (c: string) => hasElClass(el, c);
      const isMultiColRow = multiColumnRowSet.has(el);

      const isHeading =
        /^(H1|H2|H3)$/.test(el.tagName) || hasAttr('data-heading') || hasAttr('data-section-title');
      const isExplicitBlock =
        isHeading ||
        isMultiColRow ||
        hasAttr('data-entry') ||
        hasAttr('data-atomic') ||
        hasClass('avoid-break');

      // Skip direct column wrappers inside tall (> 320px) multi-column rows so one column never splits away from its sibling
      const parentEl = (el as { parentElement?: HTMLElement | null }).parentElement ?? null;
      if (parentEl && tallMultiColumnRows.has(parentEl) && !hasAttr('data-entry')) {
        continue;
      }

      // Skip large generic wrappers (e.g. outer section containers) matched via .space-y-* > div
      if (!isExplicitBlock) {
        if (
          rect.height > 320 ||
          (typeof el.querySelector === 'function' &&
            el.querySelector('h2, h3, [data-heading], [data-section-title], [data-entry]'))
        ) {
          continue;
        }
      }

      // Never treat an outer full-width multi-column wrapper (> 320px tall without data-entry) as atomic
      if (!isHeading && !isMultiColRow && hasClass('avoid-break') && !hasAttr('data-entry')) {
        if (rect.height > 320) continue;
      }

      const pageIdx = Math.floor(Math.max(0, rect.top) / pageHeight);
      const pageEnd = (pageIdx + 1) * pageHeight - bottomMargin;

      if (isMultiColRow) {
        if (rect.height <= 320) {
          // Treat multi-column row <= 320px as ONE atomic unit and skip all descendants
          atomicMultiColumnRows.add(el);
          if (rect.bottom <= pageEnd) continue;
        } else {
          // Multi-column row > 320px: keep sibling columns aligned; decide whole-row break once if column starts cannot fit
          tallMultiColumnRows.add(el);
          if (rect.bottom <= pageEnd) continue;

          if (shouldPushTallMultiColumnRow(el, pageIdx, pageEnd)) {
            let precedingHeading: HTMLElement | null = null;
            for (let k = i - 1; k >= 0; k--) {
              const prev = blocks[k];
              if (hasStrictAncestor(prev, atomicMultiColumnRows) || hasStrictAncestor(prev, tallMultiColumnRows)) {
                continue;
              }
              if (/^(H2|H3)$/.test(prev.tagName) || hasElAttr(prev, 'data-heading') || hasElAttr(prev, 'data-section-title')) {
                const pRect = getRelRect(prev);
                const prevParent = (prev as { parentElement?: HTMLElement | null }).parentElement ?? null;
                const sameParentSection =
                  !prevParent ||
                  (typeof prevParent.contains === 'function' && prevParent.contains(el));
                const hasBlockBetween = blocks
                  .slice(k + 1, i)
                  .some(
                    (mid) =>
                      !(typeof prev.contains === 'function' && prev.contains(mid)) &&
                      (hasElAttr(mid, 'data-entry') || multiColumnRowSet.has(mid))
                  );
                if (
                  sameParentSection &&
                  !hasBlockBetween &&
                  rect.top - pRect.bottom < 50 &&
                  pRect.top > pageIdx * pageHeight + 120
                ) {
                  precedingHeading = prev;
                }
                break;
              }
            }
            if (precedingHeading && !pushedElements.has(precedingHeading)) {
              pushToNextPage(precedingHeading, pageIdx);
              pushedElements.add(precedingHeading);
            } else {
              pushToNextPage(el, pageIdx);
            }
            pushedElements.add(el);
            atomicMultiColumnRows.add(el);
          }
          continue;
        }
      }

      if (isHeading) {
        // Never push a single column heading inside a tall multi-column row independently of its sibling column
        if (hasStrictAncestor(el, tallMultiColumnRows)) {
          continue;
        }

        // Check whether the heading itself crosses pageEnd or would be orphaned from its immediate next item
        let orphaned = rect.bottom > pageEnd;
        if (!orphaned) {
          for (let j = i + 1; j < blocks.length; j++) {
            const candidate = blocks[j];
            if (
              typeof el.contains === 'function' &&
              (el.contains(candidate) || (typeof candidate.contains === 'function' && candidate.contains(el)))
            ) {
              continue;
            }
            const cRect = getRelRect(candidate);
            if (cRect.top >= rect.bottom - 2 && cRect.top - rect.bottom <= 70) {
              if (multiColumnRowSet.has(candidate)) {
                if (cRect.height <= 320) {
                  if (cRect.bottom > pageEnd && cRect.height < pageHeight - 120) {
                    orphaned = true;
                  }
                } else if (shouldPushTallMultiColumnRow(candidate, pageIdx, pageEnd)) {
                  orphaned = true;
                }
                break;
              }

              const candHasAttr = (a: string) => hasElAttr(candidate, a);
              const candHasAvoid = hasElClass(candidate, 'avoid-break');
              const candBullets =
                typeof candidate.querySelectorAll === 'function'
                  ? (Array.from(candidate.querySelectorAll('[data-bullet], li')) as HTMLElement[])
                  : [];
              const candSplittable =
                candHasAttr('data-entry') && !candHasAvoid && candBullets.length >= 4;

              if (candSplittable) {
                if (getRelRect(candBullets[1]).bottom > pageEnd) {
                  orphaned = true;
                }
              } else if (cRect.bottom > pageEnd && cRect.height < pageHeight - 120) {
                orphaned = true;
              }
              break;
            }
          }
        }
        if (orphaned && rect.top > pageIdx * pageHeight + 120) {
          pushToNextPage(el, pageIdx);
          pushedElements.add(el);
        }
        continue;
      }

      if (rect.bottom <= pageEnd) continue;

      // Element crosses pageEnd.
      // Experience entries with 4+ bullets (any height, without avoid-break) are splittable between bullets;
      // entries with 1-3 bullets as well as education, certification, and project entries stay atomic.
      const bullets =
        !isMultiColRow && typeof el.querySelectorAll === 'function'
          ? (Array.from(el.querySelectorAll('[data-bullet], li')) as HTMLElement[])
          : [];
      const isSplittableEntry =
        hasAttr('data-entry') && !hasClass('avoid-break') && bullets.length >= 4;

      if (isSplittableEntry) {
        // Keep entry header + at least first 2 bullets together; if they do not fit, push whole entry
        const secondBulletRect = getRelRect(bullets[1]);
        if (secondBulletRect.bottom > pageEnd && rect.top > pageIdx * pageHeight + 120) {
          let precedingHeading: HTMLElement | null = null;
          for (let k = i - 1; k >= 0; k--) {
            const prev = blocks[k];
            if (/^(H2|H3)$/.test(prev.tagName) || hasElAttr(prev, 'data-heading') || hasElAttr(prev, 'data-section-title')) {
              const pRect = getRelRect(prev);
              const prevParent = (prev as { parentElement?: HTMLElement | null }).parentElement ?? null;
              const sameParentSection =
                !prevParent ||
                (typeof prevParent.contains === 'function' && prevParent.contains(el));
              const hasEntryBetween = blocks
                .slice(k + 1, i)
                .some(
                  (mid) =>
                    !(typeof prev.contains === 'function' && prev.contains(mid)) &&
                    (hasElAttr(mid, 'data-entry') || multiColumnRowSet.has(mid))
                );
              if (sameParentSection && !hasEntryBetween && rect.top - pRect.bottom < 50 && pRect.top > pageIdx * pageHeight + 120) {
                precedingHeading = prev;
              }
              break;
            }
          }
          if (precedingHeading && !pushedElements.has(precedingHeading)) {
            pushToNextPage(precedingHeading, pageIdx);
            pushedElements.add(precedingHeading);
          } else {
            pushToNextPage(el, pageIdx);
          }
          pushedElements.add(el);
        } else {
          for (let bi = 0; bi < bullets.length; bi++) {
            const b = bullets[bi];
            if (pushedElements.has(b)) continue;
            const bRect = getRelRect(b);
            const bPageIdx = Math.floor(Math.max(0, bRect.top) / pageHeight);
            const bPageEnd = (bPageIdx + 1) * pageHeight - bottomMargin;
            if (bRect.bottom > bPageEnd && bRect.height < pageHeight - 120) {
              // Tail widow guard: never leave a single orphan bullet on the next page
              const isLastBullet = bi === bullets.length - 1;
              const prevBullet = bi > 0 ? bullets[bi - 1] : null;
              const canPullPrev =
                isLastBullet &&
                prevBullet !== null &&
                !pushedElements.has(prevBullet) &&
                bi - 1 >= 2 &&
                Math.floor(Math.max(0, getRelRect(prevBullet).top) / pageHeight) === bPageIdx;

              if (canPullPrev && prevBullet) {
                const prevPrevBullet = bi - 2 >= 0 ? bullets[bi - 2] : null;
                const prevPageCountAfterPull =
                  bPageIdx === pageIdx
                    ? bi - 1
                    : prevPrevBullet &&
                        Math.floor(Math.max(0, getRelRect(prevPrevBullet).top) / pageHeight) === bPageIdx
                      ? 2
                      : 0;
                if (prevPageCountAfterPull >= 2 || bPageIdx === pageIdx) {
                  pushToNextPage(prevBullet, bPageIdx);
                  pushedElements.add(prevBullet);
                  pushedElements.add(b);
                  continue;
                }
              }

              pushToNextPage(b, bPageIdx);
              pushedElements.add(b);
            }
          }
        }
      } else {
        // Compact entry (e.g. Featured Project, Education, Certification), atomic multi-column row, or compact avoid-break block: move whole block
        // If a heading sits immediately above this block with no siblings before it, push the heading too
        let precedingHeading: HTMLElement | null = null;
        if (!hasStrictAncestor(el, tallMultiColumnRows)) {
          for (let k = i - 1; k >= 0; k--) {
            const prev = blocks[k];
            if (hasStrictAncestor(prev, atomicMultiColumnRows) || hasStrictAncestor(prev, tallMultiColumnRows)) {
              continue;
            }
            if (/^(H2|H3)$/.test(prev.tagName) || hasElAttr(prev, 'data-heading') || hasElAttr(prev, 'data-section-title')) {
              const pRect = getRelRect(prev);
              const prevParent = (prev as { parentElement?: HTMLElement | null }).parentElement ?? null;
              const sameParentSection =
                !prevParent ||
                (typeof prevParent.contains === 'function' && prevParent.contains(el));
              const hasEntryBetween = blocks
                .slice(k + 1, i)
                .some(
                  (mid) =>
                    !(typeof prev.contains === 'function' && prev.contains(mid)) &&
                    (hasElAttr(mid, 'data-entry') || multiColumnRowSet.has(mid))
                );
              if (sameParentSection && !hasEntryBetween && rect.top - pRect.bottom < 50 && pRect.top > pageIdx * pageHeight + 120) {
                precedingHeading = prev;
              }
              break;
            }
          }
        }
        if (precedingHeading && !pushedElements.has(precedingHeading)) {
          pushToNextPage(precedingHeading, pageIdx);
          pushedElements.add(precedingHeading);
          pushedElements.add(el);
        } else if (rect.top > pageIdx * pageHeight + 80 && rect.height < pageHeight - 120) {
          pushToNextPage(el, pageIdx);
          pushedElements.add(el);
        }
      }
    }

    // Pass 2: Safety sweep over leaf paragraphs/bullets/tables/grid cells so no single line gets sliced by pageHeight
    const leafCandidates =
      typeof flowRoot.querySelectorAll === 'function'
        ? (Array.from(flowRoot.querySelectorAll('[data-bullet], li, p, table, .grid > div')) as HTMLElement[])
        : [];
    for (const leaf of leafCandidates) {
      if (pushedElements.has(leaf)) continue;
      if (hasStrictAncestor(leaf, atomicMultiColumnRows) || hasStrictAncestor(leaf, pushedElements)) {
        continue;
      }
      const leafParent = (leaf as { parentElement?: HTMLElement | null }).parentElement ?? null;
      if (leafParent && tallMultiColumnRows.has(leafParent)) {
        continue;
      }
      const lRect = getRelRect(leaf);
      if (lRect.height <= 4 || lRect.height > 220) continue;
      if (
        leafParent?.classList?.contains('grid') &&
        lRect.height > 80
      ) {
        continue;
      }
      const lPageIdx = Math.floor(Math.max(0, lRect.top) / pageHeight);
      const lPageEnd = (lPageIdx + 1) * pageHeight - bottomMargin;
      if (lRect.bottom > lPageEnd && lRect.top > lPageIdx * pageHeight + 80) {
        pushToNextPage(leaf, lPageIdx);
        pushedElements.add(leaf);
      }
    }
  }

  // Final post-spacer measurements
  const maxBottom = measureContentBottom();
  const totalPages =
    maxBottom <= pageHeight
      ? 1
      : Math.max(1, Math.ceil((maxBottom + 12) / pageHeight));

  // Measure per-page leaf bottom offsets & last-page line count
  const rootTopFinal = flowRoot.getBoundingClientRect().top;
  const leafElsFinal =
    typeof flowRoot.querySelectorAll === 'function'
      ? (Array.from(
          flowRoot.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, img')
        ) as HTMLElement[])
      : [];

  const pageBottomMax = Array.from({ length: totalPages }, () => 0);
  const lastPageStart = (totalPages - 1) * pageHeight;
  const lastPageEnd = totalPages * pageHeight;
  const lastPageLineBands: number[] = [];
  let extraWrappedLines = 0;

  for (const node of leafElsFinal) {
    const childCount = node.children ? node.children.length : 0;
    const isTextLeaf = childCount === 0 && (node.textContent || '').trim().length > 0;
    const isImg = node.tagName === 'IMG';
    if (!isTextLeaf && !isImg) continue;

    const r = node.getBoundingClientRect();
    const rawTop = Math.round((r.top - rootTopFinal) / domScale);
    const rawBottom = Math.round((r.bottom - rootTopFinal) / domScale);
    const shift = mockShifts.length > 0 ? getVirtualShift(rawTop, node) : 0;
    const top = rawTop + shift;
    const bottom = rawBottom + shift;
    const height = bottom - top;
    if (height <= 0) continue;

    const pIdx = Math.min(totalPages - 1, Math.max(0, Math.floor(Math.max(0, top) / pageHeight)));
    const relBottom = Math.min(pageHeight, Math.max(0, bottom - pIdx * pageHeight));
    if (relBottom > pageBottomMax[pIdx]) {
      pageBottomMax[pIdx] = relBottom;
    }

    if (bottom > lastPageStart + 1 && top < lastPageEnd - 1) {
      const alreadyInBand = lastPageLineBands.some((bandTop) => Math.abs(bandTop - top) <= 6);
      if (!alreadyInBand) {
        lastPageLineBands.push(top);
        if (height > 28) {
          extraWrappedLines += Math.max(0, Math.round(height / 18) - 1);
        }
      }
    }
  }

  const pageMetrics: PageBottomMetric[] = Array.from({ length: totalPages }, (_, idx) => {
    const fallbackBottom =
      idx === totalPages - 1 ? Math.max(0, maxBottom - idx * pageHeight) : pageHeight - bottomMargin;
    const contentBottomOffset = pageBottomMax[idx] > 0 ? pageBottomMax[idx] : Math.min(pageHeight, fallbackBottom);
    return {
      pageIndex: idx,
      contentBottomOffset,
      bottomBlankPx: Math.max(0, pageHeight - contentBottomOffset),
    };
  });

  const pageBreaks: PageBreakInfo[] = Array.from({ length: totalPages }, (_, idx) => {
    const startY = idx * pageHeight;
    const isLast = idx === totalPages - 1;
    const endY = isLast ? Math.max(startY + pageMetrics[idx].contentBottomOffset, maxBottom) : (idx + 1) * pageHeight;
    return {
      pageIndex: idx,
      startY,
      endY,
      contentHeight: Math.max(0, endY - startY),
      isLastPage: isLast,
    };
  });

  const lastPageLineCount =
    lastPageLineBands.length > 0
      ? lastPageLineBands.length + extraWrappedLines
      : Math.max(1, Math.round(Math.max(0, maxBottom - lastPageStart) / 20));

  if (!keepSpacers) {
    resetPaginationSpacers(flowRoot);
  }

  return {
    pageCount: totalPages,
    pageBreaks,
    totalHeight: totalPages * pageHeight,
    naturalHeight: totalNaturalHeight,
    isMultiPage: totalPages > 1,
    contentBottom: maxBottom,
    lastPageLineCount,
    spacers,
    pageMetrics,
  };
}

/**
 * Unified pagination entry point used by both Preview and tests.
 * Delegates directly to layoutPaginatedDocument so preview and download
 * share the exact same break logic, margins, and page counts.
 */
export function calculateDocumentPagination(
  container: HTMLElement | null,
  options?: SharedPaginationOptions
): DocumentPaginationResult {
  if (!container) {
    return layoutPaginatedDocument(null, options);
  }
  const sheet =
    typeof container.querySelector === 'function'
      ? (container.querySelector('.document-page-sheet') as HTMLElement | null) || container
      : container;
  return layoutPaginatedDocument(sheet, options);
}

