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
  'resume-photo-clean-header',
  'resume-photo-creative-portrait',
]);

export const SIDEBAR_COLUMN_TEMPLATES = new Set<string>([
  'resume-two-column',
  'resume-monaco-sovereign',
  'resume-prem-creative-lead',
  'resume-prem-international',
  'resume-creative',
  'resume-photo-euro-cv',
  'resume-photo-executive-sidebar',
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
  skipMarginTop?: boolean;
  marginBottomPx?: number;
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
  /** Enable resume-only section splitting between entries and non-last page gap balancing (default true). */
  isResume?: boolean;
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
  const pushedMb = Array.from(flowRoot.querySelectorAll('[data-pagination-mb-spacer]')) as HTMLElement[];
  for (const el of pushedMb) {
    const origMb = typeof el.getAttribute === 'function' ? el.getAttribute('data-orig-mb') ?? '' : '';
    if (el.style) {
      el.style.marginBottom = origMb;
    }
    if (typeof el.removeAttribute === 'function') {
      el.removeAttribute('data-pagination-mb-spacer');
      el.removeAttribute('data-orig-mb');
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
    if (!s.skipMarginTop) {
      if (typeof target.hasAttribute === 'function' && !target.hasAttribute('data-pagination-spacer')) {
        if (typeof target.setAttribute === 'function') {
          target.setAttribute('data-orig-mt', target.style.marginTop || '');
          target.setAttribute('data-pagination-spacer', 'true');
        }
      }
      target.style.marginTop = `${s.marginTopPx}px`;
    }
    if (s.marginBottomPx !== undefined) {
      if (typeof target.hasAttribute === 'function' && !target.hasAttribute('data-pagination-mb-spacer')) {
        if (typeof target.setAttribute === 'function') {
          target.setAttribute('data-orig-mb', target.style.marginBottom || '');
          target.setAttribute('data-pagination-mb-spacer', 'true');
        }
      }
      target.style.marginBottom = `${s.marginBottomPx}px`;
    }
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
export function resolveResumeTopMarginPx(root: HTMLElement | null): number {
  if (!root) return EXPORT_PAGE_TOP_MARGIN_PX;
  const doc = (root as { ownerDocument?: Document }).ownerDocument;
  const view = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (view && typeof view.getComputedStyle === 'function') {
    try {
      const raw =
        view.getComputedStyle(root).getPropertyValue('--resume-page-top-margin').trim() ||
        (doc?.documentElement
          ? view.getComputedStyle(doc.documentElement).getPropertyValue('--resume-page-top-margin').trim()
          : '');
      const parsed = parseFloat(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    } catch {
      // Ignore non-Element mocks
    }
  }
  return EXPORT_PAGE_TOP_MARGIN_PX;
}

export function layoutPaginatedDocument(
  flowRoot: HTMLElement | null,
  options?: SharedPaginationOptions
): DocumentPaginationResult {
  const pageHeight = options?.pageHeight ?? EXPORT_A4_HEIGHT_PX;
  const enableResumeEnhancements = options?.isResume ?? true;
  const topMargin =
    options?.topPadding ??
    (enableResumeEnhancements ? resolveResumeTopMarginPx(flowRoot) : EXPORT_PAGE_TOP_MARGIN_PX);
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

  const getExactRelTop = (el: HTMLElement): number => {
    const rootTop = flowRoot.getBoundingClientRect().top;
    const r = el.getBoundingClientRect();
    return (r.top - rootTop) / domScale;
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

  const isVisibleLeafElement = (el: HTMLElement): boolean => {
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    if (tag === 'IMG') return true;
    const text = (el.textContent || '').trim();
    if (!text) return false;
    const childCount = el.children ? el.children.length : 0;
    if (childCount === 0) return true;
    const childNodes = (el as { childNodes?: ArrayLike<{ nodeType?: number; textContent?: string | null }> }).childNodes;
    const hasDirectText = childNodes
      ? Array.from(childNodes).some((n) => n.nodeType === 3 && (n.textContent || '').trim().length > 0)
      : false;
    if (!hasDirectText) return false;
    if (/^(H1|H2|H3|P|LI|SPAN|TD|TH|A|STRONG|EM|B|I)$/.test(tag)) return true;
    if (tag === 'DIV') {
      const children = Array.from(el.children || []) as HTMLElement[];
      const hasBlockChild = children.some((c) =>
        /^(DIV|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|TABLE|UL|OL)$/.test((c.tagName || '').toUpperCase())
      );
      return !hasBlockChild;
    }
    return false;
  };

  const measureLeafMetrics = (): {
    maxLeafBottom: number;
    hasMeasuredLeaves: boolean;
    fallbackScrollHeight: number;
  } => {
    void flowRoot.offsetHeight;
    const rootTop = flowRoot.getBoundingClientRect().top;
    let maxLeafBottom = 0;
    let hasMeasuredLeaves = false;
    const allEls =
      typeof flowRoot.querySelectorAll === 'function'
        ? (Array.from(
            flowRoot.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, a, strong, em, img')
          ) as HTMLElement[])
        : [];
    for (const el of allEls) {
      if (!isVisibleLeafElement(el)) continue;
      const r = el.getBoundingClientRect();
      const rawTop = Math.round((r.top - rootTop) / domScale);
      const rawBottom = Math.round((r.bottom - rootTop) / domScale);
      if (rawBottom <= rawTop) continue;
      const shift = mockShifts.length > 0 ? getVirtualShift(rawTop, el) : 0;
      const b = rawBottom + shift;
      hasMeasuredLeaves = true;
      if (b > maxLeafBottom) maxLeafBottom = b;
    }
    const maxShift = mockShifts.reduce((acc, s) => acc + s.delta, 0);
    const fallbackScrollHeight = (flowRoot.scrollHeight || flowRoot.offsetHeight || 0) + maxShift;
    return { maxLeafBottom, hasMeasuredLeaves, fallbackScrollHeight };
  };

  const measureContentBottom = (): number => {
    const { maxLeafBottom, hasMeasuredLeaves, fallbackScrollHeight } = measureLeafMetrics();
    if (hasMeasuredLeaves) {
      return maxLeafBottom + bottomMargin;
    }
    return fallbackScrollHeight;
  };

  const allDomNodes =
    typeof flowRoot.querySelectorAll === 'function'
      ? (Array.from(flowRoot.querySelectorAll('*')) as HTMLElement[])
      : [];
  const domIndexMap = new Map<HTMLElement, number>();
  allDomNodes.forEach((n, idx) => domIndexMap.set(n, idx));

  const spacers: AppliedPaginationSpacer[] = [];
  const initialPreSpacerMarginMap = new Map<HTMLElement, number>();
  const spacerElementMap = new Map<number, HTMLElement>();

  const getComputedMarginPx = (el: HTMLElement, prop: 'marginTop' | 'marginBottom'): number => {
    const doc = flowRoot.ownerDocument;
    const view = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
    if (view && typeof view.getComputedStyle === 'function') {
      try {
        return parseFloat(view.getComputedStyle(el)[prop]) || 0;
      } catch {
        // Ignore non-Element mocks
      }
    }
    return parseFloat(el.style?.[prop] || '0') || 0;
  };

  const setElementSpacerMarginTop = (el: HTMLElement, newMarginTopPx: number, virtualDelta?: number) => {
    if (!initialPreSpacerMarginMap.has(el)) {
      initialPreSpacerMarginMap.set(el, getComputedMarginPx(el, 'marginTop'));
    }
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
    const roundedMargin = Math.round(newMarginTopPx * 100) / 100;
    el.style.marginTop = `${roundedMargin}px`;
    void flowRoot.offsetHeight;
    const rawAfterTop = Math.round((el.getBoundingClientRect().top - flowRoot.getBoundingClientRect().top) / domScale);

    // Detect static mock DOM (where inline style.marginTop does not trigger browser reflow)
    if (virtualDelta !== undefined && virtualDelta !== 0 && Math.abs(rawAfterTop - rawBeforeTop) < 1) {
      mockShifts.push({ origTop: rawBeforeTop, delta: virtualDelta, el });
    }

    const elIdx = domIndexMap.get(el);
    if (elIdx !== undefined) {
      spacerElementMap.set(elIdx, el);
      const prevEntry = spacers.find((s) => s.elementIndex === elIdx);
      if (prevEntry) {
        prevEntry.marginTopPx = roundedMargin;
        prevEntry.skipMarginTop = false;
      } else {
        spacers.push({ elementIndex: elIdx, marginTopPx: roundedMargin });
      }
    }
  };

  const setElementSpacerMarginBottom = (el: HTMLElement, newMarginBottomPx: number) => {
    if (!el.style) {
      (el as unknown as { style: Record<string, string> }).style = {};
    }
    if (typeof el.hasAttribute === 'function' && !el.hasAttribute('data-pagination-mb-spacer')) {
      if (typeof el.setAttribute === 'function') {
        el.setAttribute('data-orig-mb', el.style.marginBottom || '');
        el.setAttribute('data-pagination-mb-spacer', 'true');
      }
    }
    const roundedMb = Math.round(newMarginBottomPx * 100) / 100;
    el.style.marginBottom = `${roundedMb}px`;
    void flowRoot.offsetHeight;

    const elIdx = domIndexMap.get(el);
    if (elIdx !== undefined) {
      const prevEntry = spacers.find((s) => s.elementIndex === elIdx);
      if (prevEntry) {
        prevEntry.marginBottomPx = roundedMb;
      } else {
        spacers.push({
          elementIndex: elIdx,
          marginTopPx: 0,
          skipMarginTop: true,
          marginBottomPx: roundedMb,
        });
      }
    }
  };

  // Strip trailing [data-blank-after] margin-bottom when measuring whether an entry/section crosses pageEnd
  // (trailing blank lines at the end of a page or resume are pure whitespace, never visible content).
  const getEffectiveVisualBottom = (el: HTMLElement, rectBottom: number): number => {
    if (typeof el.querySelectorAll !== 'function') return rectBottom;
    const blankAfterEls = Array.from(el.querySelectorAll('[data-blank-after]')) as HTMLElement[];
    if (blankAfterEls.length === 0) return rectBottom;
    const lastBa = blankAfterEls[blankAfterEls.length - 1];
    const baMb = getComputedMarginPx(lastBa, 'marginBottom');
    if (baMb <= 0) return rectBottom;
    const baBottom = getRelRect(lastBa).bottom;
    if (rectBottom > baBottom && rectBottom - baBottom <= baMb + 14) {
      return baBottom;
    }
    return rectBottom;
  };

  const alignElementToTargetTop = (el: HTMLElement, targetTop: number, allowPullUp = false) => {
    const curRect = getRelRect(el);
    const delta = allowPullUp ? targetTop - curRect.top : Math.ceil(targetTop - curRect.top);
    if (delta > 0 || (allowPullUp && delta < -0.5)) {
      const existingMargin = getComputedMarginPx(el, 'marginTop');
      let appliedMt = Math.max(0, existingMargin + delta);
      setElementSpacerMarginTop(el, appliedMt, delta);
      // Prevent CSS vertical margin collapsing with preceding sibling/ancestor margin-bottom and
      // subpixel rounding from shifting the top margin: verify exact rendered top in real DOM and compensate.
      if (mockShifts.length === 0) {
        const afterTop = getExactRelTop(el);
        const shortfall = targetTop - afterTop;
        if (Math.abs(shortfall) > 0.05 && shortfall >= -260 && shortfall <= 260) {
          appliedMt = Math.max(0, appliedMt + shortfall);
          setElementSpacerMarginTop(el, appliedMt);
          const verifyTop = getExactRelTop(el);
          const verifyDiff = targetTop - verifyTop;
          if (Math.abs(verifyDiff) > 0.05 && Math.abs(verifyDiff) <= 40) {
            setElementSpacerMarginTop(el, Math.max(0, appliedMt + verifyDiff));
          }
        }
      }
    }
  };

  const pushToNextPage = (el: HTMLElement, pageIdx: number) => {
    const targetTop = (pageIdx + 1) * pageHeight + topMargin;
    alignElementToTargetTop(el, targetTop);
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

      // Page 2+ top-margin zone guard: if a block naturally landed inside [pageStart, pageStart + topMargin)
      // (without having crossed the previous page's pageEnd), align it to pageStart + topMargin.
      if (
        enableResumeEnhancements &&
        pageIdx >= 1 &&
        topMargin > 0 &&
        rect.top >= pageIdx * pageHeight - 1 &&
        rect.top < pageIdx * pageHeight + topMargin - 1 &&
        (isHeading || hasAttr('data-entry') || hasAttr('data-atomic') || isMultiColRow || hasClass('avoid-break')) &&
        !hasStrictAncestor(el, tallMultiColumnRows)
      ) {
        alignElementToTargetTop(el, pageIdx * pageHeight + topMargin);
        pushedElements.add(el);
        continue;
      }

      const effectiveRectBottom = getEffectiveVisualBottom(el, rect.bottom);

      // Resume section split between entries:
      // When a non-tiny .avoid-break section wrapper (with an h2 and 2+ [data-entry] children,
      // not a multi-column row) crosses pageEnd, keep heading + first entry on the current page
      // if they fit and let the remaining entries break cleanly to the next page.
      if (
        enableResumeEnhancements &&
        !isHeading &&
        !isMultiColRow &&
        hasClass('avoid-break') &&
        !hasAttr('data-entry') &&
        !hasAttr('data-atomic') &&
        !hasStrictAncestor(el, multiColumnRowSet) &&
        rect.height > 110 &&
        effectiveRectBottom > pageEnd
      ) {
        const sectionHeading =
          typeof el.querySelector === 'function'
            ? (el.querySelector('h2, [data-heading], [data-section-title]') as HTMLElement | null)
            : null;
        const validHeading =
          sectionHeading && !hasStrictAncestor(sectionHeading, multiColumnRowSet) ? sectionHeading : null;
        const sectionEntries =
          typeof el.querySelectorAll === 'function'
            ? (Array.from(el.querySelectorAll('[data-entry]')) as HTMLElement[]).filter(
                (entry) =>
                  !hasStrictAncestor(entry, multiColumnRowSet) && getRelRect(entry).height >= 6
              )
            : [];

        if (validHeading && sectionEntries.length >= 2) {
          const firstEntry = sectionEntries[0];
          const hRect = getRelRect(validHeading);
          const fRect = getRelRect(firstEntry);
          const fEffectiveBottom = getEffectiveVisualBottom(firstEntry, fRect.bottom);
          const fBullets =
            typeof firstEntry.querySelectorAll === 'function'
              ? (Array.from(firstEntry.querySelectorAll('[data-bullet], li')) as HTMLElement[])
              : [];
          const firstEntrySplittable =
            !hasElClass(firstEntry, 'avoid-break') && fBullets.length >= 4;
          const headingAndFirstFit =
            hRect.bottom <= pageEnd &&
            (firstEntrySplittable
              ? getRelRect(fBullets[1]).bottom <= pageEnd
              : fEffectiveBottom <= pageEnd);

          if (headingAndFirstFit) {
            // Unwrap this section wrapper so h2 + first entry stay on current page
            // and subsequent entries push cleanly to the next page.
            continue;
          }
        }
      }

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
            // Skip non-explicit container wrappers (e.g. nested .space-y-* wrappers) to inspect the actual first entry
            if (
              !multiColumnRowSet.has(candidate) &&
              !hasElAttr(candidate, 'data-entry') &&
              !hasElAttr(candidate, 'data-atomic') &&
              !hasElClass(candidate, 'avoid-break') &&
              typeof candidate.querySelector === 'function' &&
              candidate.querySelector('[data-entry]')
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
              } else if (getEffectiveVisualBottom(candidate, cRect.bottom) > pageEnd && cRect.height < pageHeight - 120) {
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

      if (effectiveRectBottom <= pageEnd) continue;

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

    // Pass 2b (Blank-Line Page-Break Guard): active ONLY when intentional experience blank-line gaps exist.
    // Ensures blank-before or blank-after gaps falling right across a page break never add extra space at
    // the top of Page 2+ (exact 36px top margin) and never leave a blank gap dangling into the next page.
    if (
      enableResumeEnhancements &&
      mockShifts.length === 0 &&
      typeof flowRoot.querySelector === 'function' &&
      Boolean(flowRoot.querySelector('[data-blank-before], [data-blank-after]'))
    ) {
      const colScopes =
        typeof flowRoot.querySelectorAll === 'function'
          ? (Array.from(flowRoot.querySelectorAll('[data-column]')) as HTMLElement[])
          : [];
      const guardScopes = colScopes.length > 0 ? colScopes : [flowRoot];

      for (const scope of guardScopes) {
        for (let p = 1; p <= 3; p++) {
          const pageStart = p * pageHeight;
          const targetTop = pageStart + topMargin;
          const pageBottomLimit = (p + 1) * pageHeight;

          // 1. Check if any [data-blank-after] on page p-1 has trailing marginBottom spilling across pageStart
          const blankAfters = Array.from(scope.querySelectorAll('[data-blank-after]')) as HTMLElement[];
          let zeroedTrailingSpill = false;
          for (const baEl of blankAfters) {
            const baRect = getRelRect(baEl);
            const baMb = getComputedMarginPx(baEl, 'marginBottom');
            if (
              baMb > 0 &&
              baRect.bottom > (p - 1) * pageHeight &&
              baRect.bottom <= pageStart + 2 &&
              baRect.bottom + baMb > pageStart - 2
            ) {
              setElementSpacerMarginBottom(baEl, 0);
              zeroedTrailingSpill = true;
            }
          }

          if (zeroedTrailingSpill) {
            // Re-push any immediate follower that was pulled back across pageEnd after zeroing the spilled marginBottom
            const followerBlocks = Array.from(
              scope.querySelectorAll('h2, h3, [data-heading], [data-section-title], [data-entry], [data-bullet], p')
            ) as HTMLElement[];
            for (const fb of followerBlocks) {
              if ((fb.textContent || '').trim().length === 0) continue;
              const fr = getRelRect(fb);
              if (fr.height < 4) continue;
              const fEffBottom = getEffectiveVisualBottom(fb, fr.bottom);
              if (fr.top < pageStart && fEffBottom > pageStart - bottomMargin) {
                // Only push atomic/heading/leaf followers (splittable entries break at their bullets)
                const isSplit =
                  hasElAttr(fb, 'data-entry') &&
                  !hasElClass(fb, 'avoid-break') &&
                  fb.querySelectorAll('[data-bullet], li').length >= 4;
                if (!isSplit) {
                  alignElementToTargetTop(fb, targetTop);
                  break;
                }
              }
            }
          }

          // 2. Inspect the very first visible content element on page p
          const pageCandidates = Array.from(
            scope.querySelectorAll('h1, h2, h3, [data-heading], [data-section-title], [data-bullet], p, td, th, img')
          ) as HTMLElement[];
          let firstVisible: HTMLElement | null = null;
          let minTop = Infinity;
          for (const cand of pageCandidates) {
            if (!isVisibleLeafElement(cand) && !hasElAttr(cand, 'data-bullet')) continue;
            const cr = getRelRect(cand);
            if (cr.height < 4) continue;
            if (cr.top >= pageStart - 2 && cr.top < pageBottomLimit) {
              if (cr.top < minTop - 0.5) {
                minTop = cr.top;
                firstVisible = cand;
              }
            }
          }
          if (!firstVisible) break;

          // Resolve the spacing carrier if firstVisible carries data-blank-before (directly or via its parent bullet-list)
          let blankCarrier: HTMLElement | null = null;
          if (hasElAttr(firstVisible, 'data-blank-before')) {
            blankCarrier = firstVisible;
          } else {
            const closestBullet =
              typeof firstVisible.closest === 'function'
                ? (firstVisible.closest('[data-bullet]') as HTMLElement | null)
                : null;
            if (closestBullet && scope.contains(closestBullet)) {
              if (hasElAttr(closestBullet, 'data-blank-before')) {
                blankCarrier = closestBullet;
              } else {
                const parentList = closestBullet.parentElement;
                if (
                  parentList &&
                  parentList.firstElementChild === closestBullet &&
                  hasElAttr(parentList, 'data-blank-before')
                ) {
                  blankCarrier = parentList;
                }
              }
            }
          }

          if (blankCarrier) {
            const curTop = getExactRelTop(blankCarrier);
            if (Math.abs(curTop - targetTop) > 0.5) {
              alignElementToTargetTop(blankCarrier, targetTop, true);
            }
          } else if (minTop >= pageStart - 2 && minTop < targetTop - 1) {
            // If zeroing a spilled trailing margin left the first Page 2 block inside [pageStart, targetTop), align to targetTop
            const alignTarget =
              (typeof firstVisible.closest === 'function'
                ? (firstVisible.closest('[data-entry], h2, h3, [data-heading], [data-section-title], [data-bullet], p') as HTMLElement | null)
                : null) || firstVisible;
            if (scope.contains(alignTarget) && getRelRect(alignTarget).top >= pageStart - 2) {
              alignElementToTargetTop(alignTarget, targetTop);
            }
          }
        }
      }
    }
  }

  // Helper to measure per-page leaf bottom offsets, visible-leaf presence, & last-page line counts
  const measurePageDistribution = (pageTotal: number) => {
    void flowRoot.offsetHeight;
    const rootTopNow = flowRoot.getBoundingClientRect().top;
    const leafEls =
      typeof flowRoot.querySelectorAll === 'function'
        ? (Array.from(
            flowRoot.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, a, strong, em, img')
          ) as HTMLElement[])
        : [];

    const pageBottomMaxArr = Array.from({ length: pageTotal }, () => 0);
    const pageHasVisibleLeafArr = Array.from({ length: pageTotal }, () => false);
    const lastPageStartY = (pageTotal - 1) * pageHeight;
    const lastPageEndY = pageTotal * pageHeight;
    const lastPageBands: Array<{ top: number; weight: number }> = [];
    const docObjForRange = (flowRoot as { ownerDocument?: Document }).ownerDocument;

    const isSectionHeadingNode = (el: HTMLElement): boolean => {
      const tag = (el.tagName || '').toUpperCase();
      if (tag === 'H2' || tag === 'H3') return true;
      if (typeof el.hasAttribute === 'function') {
        if (el.hasAttribute('data-heading') || el.hasAttribute('data-section-title')) return true;
      }
      if (typeof el.closest === 'function') {
        const headingAncestor = el.closest('h2, h3, [data-heading], [data-section-title]');
        if (headingAncestor && flowRoot.contains(headingAncestor)) return true;
      }
      return false;
    };

    const addLastPageLineBand = (bandTop: number, weight: number) => {
      const existing = lastPageBands.find((b) => Math.abs(b.top - bandTop) <= 8);
      if (existing) {
        if (weight > existing.weight) existing.weight = weight;
      } else {
        lastPageBands.push({ top: bandTop, weight });
      }
    };

    for (const node of leafEls) {
      if (!isVisibleLeafElement(node)) continue;

      const r = node.getBoundingClientRect();
      const rawTop = Math.round((r.top - rootTopNow) / domScale);
      const rawBottom = Math.round((r.bottom - rootTopNow) / domScale);
      const shift = mockShifts.length > 0 ? getVirtualShift(rawTop, node) : 0;
      const top = rawTop + shift;
      const bottom = rawBottom + shift;
      const height = bottom - top;
      if (height <= 0) continue;

      const pIdx = Math.min(pageTotal - 1, Math.max(0, Math.floor(Math.max(0, top) / pageHeight)));
      const relBottom = Math.min(pageHeight, Math.max(0, bottom - pIdx * pageHeight));
      if (relBottom > pageBottomMaxArr[pIdx]) {
        pageBottomMaxArr[pIdx] = relBottom;
      }

      for (let p = 0; p < pageTotal; p++) {
        const pStart = p * pageHeight;
        const pEnd = (p + 1) * pageHeight;
        if (bottom > pStart + 1 && top < pEnd - 1) {
          pageHasVisibleLeafArr[p] = true;
        }
      }

      if (bottom > lastPageStartY + 1 && top < lastPageEndY - 1) {
        const isHeading = isSectionHeadingNode(node);
        if (isHeading) {
          addLastPageLineBand(top, 2);
        } else if (
          mockShifts.length === 0 &&
          docObjForRange &&
          typeof docObjForRange.createRange === 'function' &&
          node.tagName !== 'IMG'
        ) {
          const textLineTops: number[] = [];
          try {
            const childNodes = Array.from(node.childNodes);
            for (const cn of childNodes) {
              if (cn.nodeType !== 3 || !(cn.textContent || '').trim()) continue;
              const range = docObjForRange.createRange();
              range.selectNodeContents(cn);
              const rects = Array.from(range.getClientRects());
              for (const cr of rects) {
                if (cr.width < 0.5 || cr.height < 0.5) continue;
                const lineTop = Math.round((cr.top - rootTopNow) / domScale);
                const lineBottom = Math.round((cr.bottom - rootTopNow) / domScale);
                if (lineBottom > lastPageStartY + 1 && lineTop < lastPageEndY - 1) {
                  if (!textLineTops.some((t) => Math.abs(t - lineTop) <= 6)) {
                    textLineTops.push(lineTop);
                  }
                }
              }
            }
          } catch {
            // Fallback below if Range is unavailable
          }
          if (textLineTops.length > 0) {
            for (const lt of textLineTops) {
              addLastPageLineBand(lt, 1);
            }
          } else {
            const estLines = height > 28 ? Math.max(1, Math.round(height / 20)) : 1;
            const step = estLines > 1 ? Math.round(height / estLines) : 0;
            for (let k = 0; k < estLines; k++) {
              addLastPageLineBand(top + k * step, 1);
            }
          }
        } else {
          const estLines = height > 28 ? Math.max(1, Math.round(height / 20)) : 1;
          const step = estLines > 1 ? Math.round(height / estLines) : 0;
          for (let k = 0; k < estLines; k++) {
            addLastPageLineBand(top + k * step, 1);
          }
        }
      }
    }

    const weightedLastPageLines = lastPageBands.reduce((sum, b) => sum + b.weight, 0);

    return {
      pageBottomMax: pageBottomMaxArr,
      pageHasVisibleLeaf: pageHasVisibleLeafArr,
      lastPageLineBands: lastPageBands,
      weightedLastPageLines,
    };
  };

  // Post-layout balancing pass (resumes only, non-last pages only, multi-page documents only)
  const initialLeafMetrics = measureLeafMetrics();
  let initialTotalPages = initialLeafMetrics.hasMeasuredLeaves
    ? initialLeafMetrics.maxLeafBottom + bottomMargin <= pageHeight
      ? 1
      : Math.max(1, Math.ceil((initialLeafMetrics.maxLeafBottom + bottomMargin) / pageHeight))
    : initialLeafMetrics.fallbackScrollHeight <= pageHeight
      ? 1
      : Math.max(1, Math.ceil((initialLeafMetrics.fallbackScrollHeight + 12) / pageHeight));

  if (initialLeafMetrics.hasMeasuredLeaves && initialTotalPages > 1) {
    const initialDist = measurePageDistribution(initialTotalPages);
    while (initialTotalPages > 1 && !initialDist.pageHasVisibleLeaf[initialTotalPages - 1]) {
      initialTotalPages -= 1;
    }
  }

  if (enableResumeEnhancements && initialTotalPages > 1 && spacers.length > 0) {
    const MAX_SECTION_GAP_ADD_PX = 14;
    const MAX_ENTRY_GAP_ADD_PX = 6;
    const MAX_BLANK_FILL_RATIO = 0.7;

    const docObj = (flowRoot as { ownerDocument?: Document }).ownerDocument;
    const viewWin = docObj?.defaultView || (typeof window !== 'undefined' ? window : null);

    const isInsideColumn = (el: HTMLElement): HTMLElement | null => {
      if (typeof el.closest === 'function') {
        const col = el.closest('[data-column]') as HTMLElement | null;
        if (col && flowRoot.contains(col)) return col;
      }
      return null;
    };

    const isInsideMultiColumnGrid = (el: HTMLElement, rootScope: HTMLElement): boolean => {
      let cur = (el as { parentElement?: HTMLElement | null }).parentElement ?? null;
      while (cur && cur !== rootScope && cur !== flowRoot) {
        const classes =
          cur.classList && typeof cur.classList[Symbol.iterator] === 'function'
            ? Array.from(cur.classList)
            : typeof cur.className === 'string'
              ? cur.className.trim().split(/\s+/)
              : [];
        if (
          !classes.includes('grid-cols-12') &&
          !classes.includes('grid-cols-1') &&
          classes.some((c) => /^grid-cols-[2-9]$/.test(c))
        ) {
          return true;
        }
        if (viewWin && typeof viewWin.getComputedStyle === 'function') {
          try {
            const cs = viewWin.getComputedStyle(cur);
            if (cs.display === 'grid' || cs.display === 'inline-grid') {
              const tracks = (cs.gridTemplateColumns || '')
                .trim()
                .replace(/\([^)]*\)/g, 'x')
                .split(/\s+/)
                .filter(Boolean);
              if (tracks.length >= 2 && !classes.includes('grid-cols-12')) {
                return true;
              }
            }
          } catch {
            // Ignore mocks
          }
        }
        cur = (cur as { parentElement?: HTMLElement | null }).parentElement ?? null;
      }
      return false;
    };

    const getTopLevelSections = (container: HTMLElement): HTMLElement[] => {
      let cur = container;
      while (cur.children && cur.children.length === 1) {
        const only = cur.children[0] as HTMLElement;
        if (only && only.children && only.children.length >= 2) {
          cur = only;
        } else {
          break;
        }
      }
      const direct = cur.children ? (Array.from(cur.children) as HTMLElement[]) : [];
      if (direct.length === 2) {
        const second = direct[1];
        const h2Count =
          typeof second.querySelectorAll === 'function'
            ? second.querySelectorAll('h2, [data-heading], [data-section-title]').length
            : 0;
        if (h2Count >= 2 && second.children && second.children.length >= 2) {
          return [direct[0], ...(Array.from(second.children) as HTMLElement[])];
        }
      }
      return direct;
    };

    const getPrevVisibleSibling = (el: HTMLElement): HTMLElement | null => {
      let sib = (el as { previousElementSibling?: HTMLElement | null }).previousElementSibling ?? null;
      while (sib) {
        if (getRelRect(sib).height >= 4) return sib;
        sib = (sib as { previousElementSibling?: HTMLElement | null }).previousElementSibling ?? null;
      }
      return null;
    };

    const parentUsesMarginCollapse = (el: HTMLElement): boolean => {
      const parent = (el as { parentElement?: HTMLElement | null }).parentElement ?? null;
      if (!parent) return false;
      if (viewWin && typeof viewWin.getComputedStyle === 'function') {
        try {
          const display = viewWin.getComputedStyle(parent).display || 'block';
          return display === 'block' || display === 'flow-root' || display === 'list-item';
        } catch {
          return true;
        }
      }
      return true;
    };

    const applyVisualGapAddition = (el: HTMLElement, addPx: number): number => {
      if (addPx <= 0) return 0;
      const beforeTop = getRelRect(el).top;
      const existingMt = getComputedMarginPx(el, 'marginTop');
      let effectiveBase = existingMt;
      if (parentUsesMarginCollapse(el)) {
        const prevSib = getPrevVisibleSibling(el);
        if (prevSib) {
          const prevMb = getComputedMarginPx(prevSib, 'marginBottom');
          if (prevMb > effectiveBase) {
            effectiveBase = prevMb;
          }
        }
      }
      let targetMt = effectiveBase + addPx;
      setElementSpacerMarginTop(el, targetMt, addPx);

      const afterTop = getRelRect(el).top;
      const actualMoved = afterTop - beforeTop;
      // Fine-tune if margin collapsing behaved differently than estimated
      if (actualMoved !== addPx && Math.abs(actualMoved - addPx) <= 40 && mockShifts.length === 0) {
        const correction = addPx - actualMoved;
        targetMt = Math.max(existingMt, targetMt + correction);
        setElementSpacerMarginTop(el, targetMt);
        return getRelRect(el).top - beforeTop;
      }
      return actualMoved;
    };

    const measureColumnPageBottom = (scope: HTMLElement, pIdx: number): number => {
      void flowRoot.offsetHeight;
      const rootTopNow = flowRoot.getBoundingClientRect().top;
      const pageStart = pIdx * pageHeight;
      const pageLimit = (pIdx + 1) * pageHeight;
      const nodes =
        typeof scope.querySelectorAll === 'function'
          ? (Array.from(scope.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, img')) as HTMLElement[])
          : [];
      let maxRelBottom = 0;
      for (const node of nodes) {
        const childCount = node.children ? node.children.length : 0;
        const isLeaf = (childCount === 0 && (node.textContent || '').trim().length > 0) || node.tagName === 'IMG';
        if (!isLeaf) continue;
        const r = node.getBoundingClientRect();
        const rawTop = Math.round((r.top - rootTopNow) / domScale);
        const rawBottom = Math.round((r.bottom - rootTopNow) / domScale);
        const shift = mockShifts.length > 0 ? getVirtualShift(rawTop, node) : 0;
        const top = rawTop + shift;
        const bottom = rawBottom + shift;
        if (bottom <= top) continue;
        if (top >= pageStart && top < pageLimit) {
          const relBottom = Math.min(pageHeight, Math.max(0, bottom - pageStart));
          if (relBottom > maxRelBottom) maxRelBottom = relBottom;
        }
      }
      return maxRelBottom;
    };

    // Process each non-last page (0 .. initialTotalPages - 2)
    for (let p = 0; p < initialTotalPages - 1; p++) {
      const pageStart = p * pageHeight;
      const pageEnd = (p + 1) * pageHeight - bottomMargin;
      const nextPageStart = (p + 1) * pageHeight;

      // Find the earliest pushed boundary element sitting at the top of page p + 1
      let boundaryEl: HTMLElement | null = null;
      let boundaryDomIdx = Infinity;
      for (const sp of spacers) {
        const cand = spacerElementMap.get(sp.elementIndex);
        if (!cand) continue;
        const cTop = getRelRect(cand).top;
        if (cTop >= nextPageStart - 4 && cTop <= nextPageStart + topMargin + 28) {
          if (sp.elementIndex < boundaryDomIdx) {
            boundaryDomIdx = sp.elementIndex;
            boundaryEl = cand;
          }
        }
      }
      if (!boundaryEl) continue;

      const boundaryCol = isInsideColumn(boundaryEl);
      const scopeRoot = boundaryCol || flowRoot;

      const contentBottomOffset = measureColumnPageBottom(scopeRoot, p);
      if (contentBottomOffset <= 0) continue;

      const bottomBlankPx = Math.max(0, pageHeight - contentBottomOffset);
      if (bottomBlankPx <= 40) continue;

      const excessBlankPx = Math.max(0, pageEnd - contentBottomOffset);
      if (excessBlankPx <= 0) continue;

      const boundaryCurrentMt = getComputedMarginPx(boundaryEl, 'marginTop');
      const boundaryOrigMt = initialPreSpacerMarginMap.get(boundaryEl) ?? 0;
      const getCollapsingPrevMarginBottom = (node: HTMLElement): number => {
        let maxPrevMb = 0;
        let cur: HTMLElement | null = node;
        while (cur && cur !== scopeRoot && cur !== flowRoot) {
          if (parentUsesMarginCollapse(cur)) {
            const prevSib = getPrevVisibleSibling(cur);
            if (prevSib) {
              const mb = getComputedMarginPx(prevSib, 'marginBottom');
              if (mb > maxPrevMb) maxPrevMb = mb;
              break;
            }
          }
          const par: HTMLElement | null = (cur as { parentElement?: HTMLElement | null }).parentElement ?? null;
          if (!par || par === scopeRoot || par === flowRoot) break;
          if (viewWin && typeof viewWin.getComputedStyle === 'function') {
            try {
              const pcs = viewWin.getComputedStyle(par);
              if (parseFloat(pcs.paddingTop) > 0 || parseFloat(pcs.borderTopWidth) > 0) break;
            } catch {
              break;
            }
          }
          cur = par;
        }
        return maxPrevMb;
      };
      const boundaryCollapseFloor = getCollapsingPrevMarginBottom(boundaryEl);
      const effectiveBoundaryFloor = Math.max(boundaryOrigMt, boundaryCollapseFloor);
      const absorbablePx = Math.max(0, boundaryCurrentMt - effectiveBoundaryFloor);
      if (absorbablePx <= 0) continue;

      // Never distribute more than 70% of the blank or overflow bottomMargin or exhaust boundary spacer
      const budget = Math.min(
        Math.floor(excessBlankPx * MAX_BLANK_FILL_RATIO),
        Math.floor(bottomBlankPx * MAX_BLANK_FILL_RATIO),
        Math.floor(absorbablePx)
      );
      if (budget <= 0) continue;

      // Collect top-level section gap targets and between-entry gap targets strictly on page p before boundaryEl
      const targets: Array<{ el: HTMLElement; cap: number; kind: 'section' | 'entry'; add: number }> = [];
      const targetSet = new Set<HTMLElement>();

      const topSections = getTopLevelSections(scopeRoot);
      let seenVisibleSectionOnPage = false;
      for (const sec of topSections) {
        const sIdx = domIndexMap.get(sec);
        if (sIdx === undefined || sIdx >= boundaryDomIdx) continue;
        const sRect = getRelRect(sec);
        if (sRect.height < 6) continue;
        if (sRect.top < pageStart || sRect.top >= pageEnd) continue;

        if (!seenVisibleSectionOnPage) {
          // Never push down the very first block at the top of the page
          seenVisibleSectionOnPage = true;
          continue;
        }
        if (typeof sec.hasAttribute === 'function' && sec.hasAttribute('data-pagination-spacer')) {
          continue;
        }
        targets.push({ el: sec, cap: MAX_SECTION_GAP_ADD_PX, kind: 'section', add: 0 });
        targetSet.add(sec);
      }

      // Collect between-entry gap targets on page p (2nd+ [data-entry] sibling inside the same parent)
      const allScopeEntries =
        typeof scopeRoot.querySelectorAll === 'function'
          ? (Array.from(scopeRoot.querySelectorAll('[data-entry]')) as HTMLElement[])
          : [];
      const seenEntryParentsOnPage = new Set<HTMLElement>();
      for (const entry of allScopeEntries) {
        const eIdx = domIndexMap.get(entry);
        if (eIdx === undefined || eIdx >= boundaryDomIdx) continue;
        if (targetSet.has(entry)) continue;
        if (isInsideMultiColumnGrid(entry, scopeRoot)) continue;
        const eRect = getRelRect(entry);
        if (eRect.height < 6) continue;
        if (eRect.top < pageStart || eRect.top >= pageEnd) continue;

        const parent = (entry as { parentElement?: HTMLElement | null }).parentElement ?? null;
        if (!parent) continue;
        if (typeof parent.getAttribute === 'function' && parent.getAttribute('data-entry-list') === 'education') {
          continue;
        }
        if (!seenEntryParentsOnPage.has(parent)) {
          // First entry in this section on this page: gap above it belongs to the heading, not between entries
          seenEntryParentsOnPage.add(parent);
          continue;
        }
        if (typeof entry.hasAttribute === 'function' && entry.hasAttribute('data-pagination-spacer')) {
          continue;
        }
        targets.push({ el: entry, cap: MAX_ENTRY_GAP_ADD_PX, kind: 'entry', add: 0 });
        targetSet.add(entry);
      }

      const totalCap = targets.reduce((sum, t) => sum + t.cap, 0);
      if (totalCap <= 0) continue;

      const targetTotalAdd = Math.min(budget, totalCap);
      if (targetTotalAdd <= 0) continue;

      // Distribute targetTotalAdd across targets respecting +14px/section and +6px/entry caps
      if (targetTotalAdd >= totalCap) {
        for (const t of targets) t.add = t.cap;
      } else {
        const ratio = targetTotalAdd / totalCap;
        let allocated = 0;
        for (const t of targets) {
          const share = Math.min(t.cap, Math.floor(t.cap * ratio));
          t.add = share;
          allocated += share;
        }
        let remainder = targetTotalAdd - allocated;
        // Distribute integer remainder round-robin (sections first, then entries)
        const orderedForRem = [
          ...targets.filter((t) => t.kind === 'section'),
          ...targets.filter((t) => t.kind === 'entry'),
        ];
        while (remainder > 0) {
          let progressed = false;
          for (const t of orderedForRem) {
            if (remainder <= 0) break;
            if (t.add < t.cap) {
              t.add += 1;
              remainder -= 1;
              progressed = true;
            }
          }
          if (!progressed) break;
        }
      }

      const origBoundaryTop = getRelRect(boundaryEl).top;
      const exactOrigBoundaryTop = mockShifts.length === 0 ? getExactRelTop(boundaryEl) : origBoundaryTop;
      const appliedHistory: Array<{ el: HTMLElement; appliedPx: number; preMt: number }> = [];

      for (const t of targets) {
        if (t.add <= 0) continue;
        const preMt = getComputedMarginPx(t.el, 'marginTop');
        const moved = applyVisualGapAddition(t.el, t.add);
        appliedHistory.push({ el: t.el, appliedPx: moved, preMt });
      }

      // Compensate the Page p+1 boundary spacer so Page p+1 (and the last page) stays completely stationary
      const shiftOnBoundary = getRelRect(boundaryEl).top - origBoundaryTop;
      if (shiftOnBoundary !== 0 || (mockShifts.length === 0 && Math.abs(getExactRelTop(boundaryEl) - exactOrigBoundaryTop) > 0.05)) {
        const curBoundaryMt = getComputedMarginPx(boundaryEl, 'marginTop');
        let compensatedMt = Math.max(boundaryOrigMt, curBoundaryMt - shiftOnBoundary);
        setElementSpacerMarginTop(boundaryEl, compensatedMt, -shiftOnBoundary);
        if (mockShifts.length === 0) {
          const postCompDiff = exactOrigBoundaryTop - getExactRelTop(boundaryEl);
          if (Math.abs(postCompDiff) > 0.05 && Math.abs(postCompDiff) <= 60) {
            compensatedMt = Math.max(boundaryOrigMt, compensatedMt + postCompDiff);
            setElementSpacerMarginTop(boundaryEl, compensatedMt);
          }
        }
      }

      // Hard safety invariant: verify no content on page p overflowed pageEnd (pageHeight - bottomMargin)
      const postBalanceBottom = measureColumnPageBottom(scopeRoot, p);
      if (postBalanceBottom > pageEnd - pageStart && appliedHistory.length > 0) {
        let excess = postBalanceBottom - (pageEnd - pageStart);
        for (let hi = appliedHistory.length - 1; hi >= 0 && excess > 0; hi--) {
          const item = appliedHistory[hi];
          const curMt = getComputedMarginPx(item.el, 'marginTop');
          const trim = Math.min(excess, Math.max(0, curMt - item.preMt));
          if (trim > 0) {
            setElementSpacerMarginTop(item.el, curMt - trim);
            excess -= trim;
          }
        }
        // Re-align boundaryEl to its exact original top after trimming
        const postTrimShift = getRelRect(boundaryEl).top - origBoundaryTop;
        if (postTrimShift !== 0 || (mockShifts.length === 0 && Math.abs(getExactRelTop(boundaryEl) - exactOrigBoundaryTop) > 0.05)) {
          const curBoundaryMt = getComputedMarginPx(boundaryEl, 'marginTop');
          let reAlignedMt = Math.max(boundaryOrigMt, curBoundaryMt - postTrimShift);
          setElementSpacerMarginTop(boundaryEl, reAlignedMt);
          if (mockShifts.length === 0) {
            const postReAlignDiff = exactOrigBoundaryTop - getExactRelTop(boundaryEl);
            if (Math.abs(postReAlignDiff) > 0.05 && Math.abs(postReAlignDiff) <= 60) {
              setElementSpacerMarginTop(boundaryEl, Math.max(boundaryOrigMt, reAlignedMt + postReAlignDiff));
            }
          }
        }
      }
    }
  }

  // Final post-spacer measurements (after both pagination passes and non-last page balancing)
  const finalLeafMetrics = measureLeafMetrics();
  const maxBottom = finalLeafMetrics.hasMeasuredLeaves
    ? finalLeafMetrics.maxLeafBottom
    : finalLeafMetrics.fallbackScrollHeight;
  let totalPages = finalLeafMetrics.hasMeasuredLeaves
    ? finalLeafMetrics.maxLeafBottom + bottomMargin <= pageHeight
      ? 1
      : Math.max(1, Math.ceil((finalLeafMetrics.maxLeafBottom + bottomMargin) / pageHeight))
    : finalLeafMetrics.fallbackScrollHeight <= pageHeight
      ? 1
      : Math.max(1, Math.ceil((finalLeafMetrics.fallbackScrollHeight + 12) / pageHeight));

  let distribution = measurePageDistribution(totalPages);
  // Safety check: never emit an empty trailing page with zero visible leaf nodes
  if (finalLeafMetrics.hasMeasuredLeaves && totalPages > 1) {
    let trimmed = false;
    while (totalPages > 1 && !distribution.pageHasVisibleLeaf[totalPages - 1]) {
      totalPages -= 1;
      trimmed = true;
    }
    if (trimmed) {
      distribution = measurePageDistribution(totalPages);
    }
  }

  const { pageBottomMax, lastPageLineBands, weightedLastPageLines } = distribution;
  const lastPageStart = (totalPages - 1) * pageHeight;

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
      ? weightedLastPageLines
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

