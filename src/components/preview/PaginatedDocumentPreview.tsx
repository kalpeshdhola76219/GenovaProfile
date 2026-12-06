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
  SINGLE_COLUMN_AUTO_FIT_TEMPLATES,
  SIDEBAR_COLUMN_TEMPLATES,
  deduplicateSkillsForSingleColumn,
  deduplicateSkillsForSidebar,
} from '../../services/paginationEngine';
import { sanitizeDocumentTextFields } from '../../utils/textSanitizer';
import { OnePageFit } from './OnePageFit';

interface PaginatedDocumentPreviewProps {
  data: DocumentData;
  TemplateComponent: React.ComponentType<{ data: DocumentData }>;
  isUnpaidPremium?: boolean;
  onPageCountChange?: (count: number) => void;
  onOverfullChange?: (isOverfull: boolean) => void;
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

const MAX_COMPACTION_LEVEL = 4;
const ONE_PAGE_PDF_SAFE_BOTTOM_PX = 1112;
const MAX_RESUME_PAGES = 2;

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

/* Level 1: gentle section & padding compaction */
[data-autofit-scope="true"][data-autofit-level="1"] .document-page-sheet {
  padding: 24px 30px !important;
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

/* Level 3: spacing compaction + 11px body font */
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet p,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet li,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet [data-bullet],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet [data-bullet] span,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-xs,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-sm,
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[11px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[11\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[12px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[13px\\],
[data-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[14\\.5px\\],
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
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[11px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[11\\.5px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[12px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[13px\\],
[data-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[14\\.5px\\],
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

/* Level 1: gentle section & column padding compaction */
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .document-page-sheet.p-10,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] .document-page-sheet.p-8 {
  padding: 24px 30px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] [data-column].p-7,
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] [data-column].p-6 {
  padding: 20px !important;
}
[data-sidebar-autofit-scope="true"][data-autofit-level="1"] [data-header-block="true"].p-8 {
  padding: 22px 26px !important;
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

/* Level 3: spacing compaction + 11px body font */
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet p,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet li,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet [data-bullet],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet [data-bullet] span,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-xs,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-sm,
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[11px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[11\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[12px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="3"] .document-page-sheet .text-\\[13px\\],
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
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[11px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[11\\.5px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[12px\\],
[data-sidebar-autofit-scope="true"][data-autofit-level="4"] .document-page-sheet .text-\\[13px\\],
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
}) => {
  const isResume = rawData.type === 'resume';
  const isSingleColumnResume =
    isResume && SINGLE_COLUMN_AUTO_FIT_TEMPLATES.has(rawData.templateId);
  const isSidebarResume =
    isResume && SIDEBAR_COLUMN_TEMPLATES.has(rawData.templateId);
  const isAutoFitResume = isSingleColumnResume || isSidebarResume;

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
  const [autofitLevel, setAutofitLevel] = useState<number>(0);
  const [isOverfull, setIsOverfull] = useState<boolean>(false);
  const [isPaginationSettled, setIsPaginationSettled] = useState<boolean>(false);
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

    isMeasuringRef.current = true;
    try {
      const flowRoot =
        (measureEl.querySelector('.document-page-sheet') as HTMLElement | null) || measureEl;
      const scopeEl = measureEl.querySelector(
        '[data-autofit-scope="true"], [data-sidebar-autofit-scope="true"]'
      ) as HTMLElement | null;

      const measureShared = (): DocumentPaginationResult =>
        layoutPaginatedDocument(flowRoot, {
          pageHeight: EXPORT_A4_HEIGHT_PX,
          topPadding: EXPORT_PAGE_TOP_MARGIN_PX,
          bottomPadding: EXPORT_PAGE_BOTTOM_MARGIN_PX,
          applySpacers: true,
          isResume,
        });

      if (!isAutoFitResume || !scopeEl) {
        if (scopeEl) {
          scopeEl.setAttribute('data-autofit-level', '0');
          void scopeEl.offsetHeight;
        }
        const rawResult = measureShared();
        const overfull = isResume && rawResult.pageCount > MAX_RESUME_PAGES;
        const finalResult = overfull ? clampResumePaginationToTwoPages(rawResult) : rawResult;
        setAutofitLevel(0);
        setIsOverfull(overfull);
        setPagination(finalResult);
        onOverfullChange?.(overfull);
        onPageCountChange?.(finalResult.pageCount);
        return;
      }

      const measureAtLevel = (lvl: number): DocumentPaginationResult => {
        scopeEl.setAttribute('data-autofit-level', String(lvl));
        void scopeEl.offsetHeight;
        return measureShared();
      };

      const result0 = measureAtLevel(0);
      let chosenLevel = 0;
      let chosenResult = result0;
      const measuredBottom0 = result0.contentBottom ?? result0.naturalHeight ?? result0.totalHeight;

      if (result0.pageCount === 1 && measuredBottom0 > ONE_PAGE_PDF_SAFE_BOTTOM_PX) {
        for (let lvl = 1; lvl <= MAX_COMPACTION_LEVEL; lvl++) {
          const candidate = measureAtLevel(lvl);
          const candidateBottom =
            candidate.contentBottom ?? candidate.naturalHeight ?? candidate.totalHeight;
          if (candidate.pageCount === 1 && candidateBottom <= ONE_PAGE_PDF_SAFE_BOTTOM_PX) {
            chosenLevel = lvl;
            chosenResult = candidate;
            break;
          }
        }
      } else if (
        result0.pageCount === 2 &&
        measuredBottom0 <= Math.round(EXPORT_A4_HEIGHT_PX * 1.12)
      ) {
        // Medium overflow <= ~12% of a page: compact spacing first, then font (min 10px) to fit 1 page
        for (let lvl = 1; lvl <= MAX_COMPACTION_LEVEL; lvl++) {
          const candidate = measureAtLevel(lvl);
          const candidateBottom =
            candidate.contentBottom ?? candidate.naturalHeight ?? candidate.totalHeight;
          if (candidate.pageCount === 1 && candidateBottom <= ONE_PAGE_PDF_SAFE_BOTTOM_PX) {
            chosenLevel = lvl;
            chosenResult = candidate;
            break;
          }
        }
      } else if (
        result0.pageCount === 2 &&
        (result0.lastPageLineCount ?? 99) < 3
      ) {
        // 2-page resume with < 3 lines on page 2: compact to pull trailing lines back to 1 page
        for (let lvl = 1; lvl <= MAX_COMPACTION_LEVEL; lvl++) {
          const candidate = measureAtLevel(lvl);
          if (candidate.pageCount < result0.pageCount) {
            chosenLevel = lvl;
            chosenResult = candidate;
            break;
          }
        }
      } else if (isResume && result0.pageCount > MAX_RESUME_PAGES) {
        // Resume exceeds 2 pages: try autofit compaction levels 1..4 to fit in 2 pages before capping
        for (let lvl = 1; lvl <= MAX_COMPACTION_LEVEL; lvl++) {
          const candidate = measureAtLevel(lvl);
          chosenLevel = lvl;
          chosenResult = candidate;
          if (candidate.pageCount <= MAX_RESUME_PAGES) {
            break;
          }
        }
      } else if (
        !isResume &&
        result0.pageCount >= 2 &&
        result0.pageCount <= 4 &&
        (result0.lastPageLineCount ?? 99) < 3
      ) {
        for (let lvl = 1; lvl <= MAX_COMPACTION_LEVEL; lvl++) {
          const candidate = measureAtLevel(lvl);
          if (candidate.pageCount < result0.pageCount) {
            chosenLevel = lvl;
            chosenResult = candidate;
            break;
          }
        }
      }

      // Restore chosen level and its exact spacers on measure DOM
      if (scopeEl.getAttribute('data-autofit-level') !== String(chosenLevel)) {
        chosenResult = measureAtLevel(chosenLevel);
      }

      const overfull = isResume && chosenResult.pageCount > MAX_RESUME_PAGES;
      const finalResult = overfull ? clampResumePaginationToTwoPages(chosenResult) : chosenResult;

      setAutofitLevel((prev) => (prev === chosenLevel ? prev : chosenLevel));
      setIsOverfull((prev) => (prev === overfull ? prev : overfull));
      setPagination(finalResult);
      onOverfullChange?.(overfull);
      onPageCountChange?.(finalResult.pageCount);
    } finally {
      isMeasuringRef.current = false;
    }
  }, [isAutoFitResume, isResume, onOverfullChange, onPageCountChange]);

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
  }, [pageCount, spacers, autofitLevel, data]);

  const renderScopedTemplate = () => {
    if (isSingleColumnResume) {
      return (
        <div data-autofit-scope="true" data-autofit-level={String(autofitLevel)}>
          <style>{SINGLE_COLUMN_AUTOFIT_CSS}</style>
          <TemplateComponent data={data} />
        </div>
      );
    }
    if (isSidebarResume) {
      return (
        <div data-sidebar-autofit-scope="true" data-autofit-level={String(autofitLevel)}>
          <style>{SIDEBAR_AUTOFIT_CSS}</style>
          <TemplateComponent data={data} />
        </div>
      );
    }
    return (
      <div data-autofit-scope="false" data-autofit-level="0">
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
      data-overfull={isResume && isOverfull ? 'true' : 'false'}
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
