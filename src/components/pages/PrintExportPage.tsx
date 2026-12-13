import React, { useEffect, useRef, useState } from 'react';
import { DocumentData } from '../../types/document';
import { TemplateRenderer } from '../preview/TemplateRenderer';
import { CoverLetterPreviewProvider } from '../../templates/coverletter/CoverLetterTemplateHelpers';
import { EXPORT_A4_WIDTH_PX, EXPORT_A4_HEIGHT_PX } from '../../services/paginationEngine';

declare global {
  interface Window {
    __EXPORT_DOC__?: DocumentData;
    __EXPORT_PAID__?: boolean;
    __EXPORT_READY__?: boolean;
    __EXPORT_PAGE_COUNT__?: number;
    __EXPORT_ERROR__?: string;
  }
}

class PrintExportErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    if (typeof window !== 'undefined') {
      window.__EXPORT_ERROR__ = error?.message || 'Print template render error';
      window.__EXPORT_PAGE_COUNT__ = 1;
      window.__EXPORT_READY__ = true;
    }
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const KNOWN_TEMPLATE_FONTS = [
  'Plus Jakarta Sans',
  'Inter',
  'Manrope',
  'Poppins',
  'Playfair Display',
  'Cormorant Garamond',
  'Cinzel',
  'JetBrains Mono',
  'Caveat',
  'Rozha One',
  'Yatra One',
  'Noto Sans Gujarati',
  'Noto Sans Devanagari',
];

const GENERIC_FONT_FAMILIES = new Set([
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  '-apple-system',
  'blinkmacsystemfont',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'inherit',
]);

const GUJARATI_CHAR_REGEX = /[\u0A80-\u0AFF]/;
const DEVANAGARI_CHAR_REGEX = /[\u0900-\u097F]/;
const RUPEE_CHAR_REGEX = /\u20B9/;

async function ensureFontsReady(container: HTMLElement): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;

  const fontRequests = new Set<string>();
  const textContent = container.textContent || '';

  if (GUJARATI_CHAR_REGEX.test(textContent)) {
    fontRequests.add('normal 400 16px "Noto Sans Gujarati"');
    fontRequests.add('normal 500 16px "Noto Sans Gujarati"');
    fontRequests.add('normal 600 16px "Noto Sans Gujarati"');
    fontRequests.add('normal 700 16px "Noto Sans Gujarati"');
  }
  if (DEVANAGARI_CHAR_REGEX.test(textContent)) {
    fontRequests.add('normal 400 16px "Noto Sans Devanagari"');
    fontRequests.add('normal 500 16px "Noto Sans Devanagari"');
    fontRequests.add('normal 600 16px "Noto Sans Devanagari"');
    fontRequests.add('normal 700 16px "Noto Sans Devanagari"');
  }
  if (RUPEE_CHAR_REGEX.test(textContent)) {
    fontRequests.add('normal 400 16px "Noto Sans Gujarati"');
    fontRequests.add('normal 600 16px "Noto Sans Gujarati"');
    fontRequests.add('normal 400 16px "Noto Sans Devanagari"');
  }

  const nodes = [container, ...Array.from(container.querySelectorAll('*'))] as HTMLElement[];
  for (const node of nodes) {
    try {
      const style = window.getComputedStyle(node);
      const familyAttr = style.fontFamily || '';
      const weight = style.fontWeight || '400';
      const fontStyle = style.fontStyle === 'italic' ? 'italic' : 'normal';
      const declaredFamilies = familyAttr
        .split(',')
        .map((f) => f.trim().replace(/^['"]|['"]$/g, ''))
        .filter((f) => Boolean(f) && !GENERIC_FONT_FAMILIES.has(f.toLowerCase()));

      for (const fam of declaredFamilies) {
        if (
          fam === 'Noto Sans Gujarati' &&
          !GUJARATI_CHAR_REGEX.test(textContent) &&
          !RUPEE_CHAR_REGEX.test(textContent) &&
          declaredFamilies[0] !== 'Noto Sans Gujarati'
        ) {
          continue;
        }
        if (
          fam === 'Noto Sans Devanagari' &&
          !DEVANAGARI_CHAR_REGEX.test(textContent) &&
          !RUPEE_CHAR_REGEX.test(textContent) &&
          declaredFamilies[0] !== 'Noto Sans Devanagari'
        ) {
          continue;
        }
        fontRequests.add(`${fontStyle} ${weight} 16px "${fam}"`);
      }

      for (const knownFont of KNOWN_TEMPLATE_FONTS) {
        if (
          (knownFont === 'Noto Sans Gujarati' &&
            !GUJARATI_CHAR_REGEX.test(textContent) &&
            declaredFamilies[0] !== 'Noto Sans Gujarati') ||
          (knownFont === 'Noto Sans Devanagari' &&
            !DEVANAGARI_CHAR_REGEX.test(textContent) &&
            declaredFamilies[0] !== 'Noto Sans Devanagari')
        ) {
          continue;
        }
        if (familyAttr.includes(knownFont)) {
          fontRequests.add(`${fontStyle} ${weight} 16px "${knownFont}"`);
          fontRequests.add(`normal 400 16px "${knownFont}"`);
          fontRequests.add(`normal 500 16px "${knownFont}"`);
          fontRequests.add(`normal 600 16px "${knownFont}"`);
          fontRequests.add(`normal 700 16px "${knownFont}"`);
        }
      }
    } catch {}
  }

  if (fontRequests.size > 0) {
    await Promise.race([
      Promise.allSettled(Array.from(fontRequests).map((d) => document.fonts.load(d).catch(() => []))),
      new Promise<void>((resolve) => setTimeout(resolve, 8000)),
    ]);
  }

  await Promise.race([
    document.fonts.ready,
    new Promise<void>((resolve) => setTimeout(resolve, 8000)),
  ]);
}

async function waitForAllImages(container: HTMLElement): Promise<void> {
  const images = Array.from(container.querySelectorAll('img')).filter(
    (img) => !img.closest('[aria-hidden="true"]') && !img.closest('[data-measure-container="true"]')
  );
  if (images.length === 0) return;

  await Promise.all(
    images.map(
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

          let done = false;
          const cleanup = () => {
            img.removeEventListener('load', onEvent);
            img.removeEventListener('error', onEvent);
          };
          const onEvent = () => {
            if (!done) {
              done = true;
              cleanup();
              void finish();
            }
          };

          img.addEventListener('load', onEvent);
          img.addEventListener('error', onEvent);
          setTimeout(() => {
            if (!done) {
              done = true;
              cleanup();
              resolve();
            }
          }, 10000);
        })
    )
  );
}

async function waitForLayoutSettlement(container: HTMLElement): Promise<void> {
  const start = Date.now();
  const maxWaitMs = 6000;

  while (Date.now() - start < maxWaitMs) {
    const unsettled = container.querySelector(
      '[data-pagination-settled="false"], [data-fit-settled="false"]'
    );
    const settled = container.querySelector(
      '[data-pagination-settled="true"], [data-fit-settled="true"]'
    );
    if (!unsettled && settled) {
      break;
    }
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function getVisibleSheets(container: HTMLElement): HTMLElement[] {
  const raw = Array.from(container.querySelectorAll('.a4-page-sheet')) as HTMLElement[];
  return raw.filter(
    (sheet) =>
      !sheet.closest('[aria-hidden="true"]') &&
      !sheet.closest('[data-measure-container="true"]') &&
      sheet.getAttribute('aria-hidden') !== 'true'
  );
}

function sheetHasVisibleContent(sheet: HTMLElement): boolean {
  const sRect = sheet.getBoundingClientRect();
  if (sRect.height <= 0 || sRect.width <= 0) return false;
  const nodes = Array.from(
    sheet.querySelectorAll('h1, h2, h3, p, div, li, span, td, th, a, strong, em, img')
  ) as HTMLElement[];
  for (const el of nodes) {
    if (el.closest('[aria-hidden="true"]') || el.closest('.no-export-when-paid')) continue;
    const tag = (el.tagName || '').toUpperCase();
    const isImg = tag === 'IMG';
    const text = (el.textContent || '').trim();
    if (!isImg && !text) continue;
    if (!isImg) {
      const childCount = el.children ? el.children.length : 0;
      if (childCount > 0) {
        const hasDirectText = Array.from(el.childNodes).some(
          (n) => n.nodeType === 3 && (n.textContent || '').trim().length > 0
        );
        if (!hasDirectText) continue;
      }
    }
    const r = el.getBoundingClientRect();
    if (r.height <= 0 || r.width <= 0) continue;
    if (r.bottom > sRect.top + 1 && r.top < sRect.bottom - 1) {
      return true;
    }
  }
  return false;
}

function prepareSheetsForPrint(container: HTMLElement, docType: DocumentData['type']): number {
  const allSheets = getVisibleSheets(container);
  let activeSheets = [...allSheets];
  while (activeSheets.length > 1 && !sheetHasVisibleContent(activeSheets[activeSheets.length - 1])) {
    const emptySheet = activeSheets.pop()!;
    const emptyWrapper = (emptySheet.closest('.group\\/page') as HTMLElement | null) || emptySheet;
    emptyWrapper.style.display = 'none';
  }
  const sheets = activeSheets;
  const count = Math.max(1, sheets.length);

  sheets.forEach((sheet, idx) => {
    const isLast = idx === sheets.length - 1;
    const isBiodata =
      docType === 'biodata' ||
      sheet.getAttribute('data-document-type') === 'biodata' ||
      (sheet.hasAttribute('data-one-page-fit') &&
        sheet.getAttribute('data-document-type') !== 'cover-letter');
    const isCoverLetter =
      docType === 'cover-letter' || sheet.getAttribute('data-document-type') === 'cover-letter';

    // Exact 794x1123px A4 sheet with overflow: hidden
    sheet.style.width = `${EXPORT_A4_WIDTH_PX}px`;
    sheet.style.minWidth = `${EXPORT_A4_WIDTH_PX}px`;
    sheet.style.maxWidth = `${EXPORT_A4_WIDTH_PX}px`;
    sheet.style.height = `${EXPORT_A4_HEIGHT_PX}px`;
    sheet.style.minHeight = `${EXPORT_A4_HEIGHT_PX}px`;
    sheet.style.maxHeight = `${EXPORT_A4_HEIGHT_PX}px`;
    sheet.style.overflow = 'hidden';
    sheet.style.margin = '0';
    sheet.style.border = 'none';
    sheet.style.borderRadius = '0';
    sheet.style.boxShadow = 'none';
    sheet.style.boxSizing = 'border-box';

    // Scale 800x1131 OnePageFit / CoverLetter stages cleanly to exact 794x1123
    if (isCoverLetter) {
      const clStage = sheet.querySelector('.cl-one-page-stage') as HTMLElement | null;
      if (clStage) {
        clStage.style.transform = `scale(${EXPORT_A4_WIDTH_PX / 800})`;
        clStage.style.transformOrigin = 'top left';
      }
    } else if (isBiodata) {
      const stage = sheet.querySelector('.one-page-stage') as HTMLElement | null;
      if (stage) {
        const liveScaleAttr = Number(sheet.getAttribute('data-scale') || '1');
        const liveScale = Number.isFinite(liveScaleAttr) && liveScaleAttr > 0 ? liveScaleAttr : 1;
        stage.style.transform = `scale(${liveScale * (EXPORT_A4_WIDTH_PX / 800)})`;
        stage.style.transformOrigin = 'top left';
      }
    }

    // Tag sheet and its immediate page-group wrapper for explicit break-after control
    const pageBreakContainer = sheet.closest('.group\\/page') as HTMLElement | null;
    const targetBreakEl = pageBreakContainer || sheet;
    targetBreakEl.setAttribute('data-print-sheet-wrapper', 'true');
    targetBreakEl.setAttribute('data-is-last-sheet', isLast ? 'true' : 'false');
    targetBreakEl.style.margin = '0';
    targetBreakEl.style.padding = '0';
    targetBreakEl.style.width = `${EXPORT_A4_WIDTH_PX}px`;
    targetBreakEl.style.height = `${EXPORT_A4_HEIGHT_PX}px`;
    targetBreakEl.style.overflow = 'hidden';
    targetBreakEl.style.breakInside = 'avoid';
    (targetBreakEl.style as any).pageBreakInside = 'avoid';

    if (isLast) {
      targetBreakEl.style.breakAfter = 'avoid';
      (targetBreakEl.style as any).pageBreakAfter = 'avoid';
    } else {
      targetBreakEl.style.breakAfter = 'page';
      (targetBreakEl.style as any).pageBreakAfter = 'always';
    }
  });

  return count;
}

export const PrintExportPage: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pageCount, setPageCount] = useState<number>(1);
  const [doc, setDoc] = useState<DocumentData | null>(() => {
    if (typeof window !== 'undefined' && window.__EXPORT_DOC__) {
      return window.__EXPORT_DOC__;
    }
    return null;
  });

  // Server-decided paid flag only (never trust fields inside doc)
  const isPaid = typeof window !== 'undefined' ? Boolean(window.__EXPORT_PAID__) : false;
  const isUnpaidPremium = !isPaid;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!doc && window.__EXPORT_DOC__) {
      setDoc(window.__EXPORT_DOC__);
      return;
    }
    if (!doc && !window.__EXPORT_DOC__) {
      window.__EXPORT_ERROR__ = 'Missing __EXPORT_DOC__ payload';
      window.__EXPORT_PAGE_COUNT__ = 1;
      window.__EXPORT_READY__ = true;
    }
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    let active = true;

    window.__EXPORT_READY__ = false;

    const finalizeForPrint = async () => {
      try {
        const container = containerRef.current;
        if (!container) return;

        // 1. Wait for self-hosted fonts to load for every rendered node & style
        await ensureFontsReady(container);
        if (!active) return;

        // 2. Trigger layout re-measurement after fonts are ready & wait for settlement
        window.dispatchEvent(new CustomEvent('genova:fonts-ready'));
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        if (!active) return;
        await waitForLayoutSettlement(container);
        if (!active) return;

        // 3. Wait for all images inside visible sheets to finish loading & decoding
        await waitForAllImages(container);
        if (!active) return;

        // 4. Re-confirm layout settled after images decoded + two paint frames
        await waitForLayoutSettlement(container);
        if (!active) return;

        // 5. Lock exact 794x1123 sheet dimensions, stage scaling, and break-after rules
        const resolvedCount = prepareSheetsForPrint(container, doc.type);
        if (!active) return;

        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve());
          });
        });
        if (!active) return;

        window.__EXPORT_PAGE_COUNT__ = resolvedCount;
        window.__EXPORT_READY__ = true;
      } catch (err: any) {
        if (active) {
          window.__EXPORT_ERROR__ = err?.message || 'Print layout preparation failed';
          window.__EXPORT_PAGE_COUNT__ = Math.max(1, pageCount);
          window.__EXPORT_READY__ = true;
        }
      }
    };

    void finalizeForPrint();

    return () => {
      active = false;
    };
  }, [doc, pageCount]);

  if (!doc) {
    return (
      <div
        id="print-export-empty"
        style={{
          width: `${EXPORT_A4_WIDTH_PX}px`,
          minHeight: `${EXPORT_A4_HEIGHT_PX}px`,
          margin: 0,
          padding: 0,
          backgroundColor: '#ffffff',
        }}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      id="print-export-root"
      className={`print-export-root${doc.type === 'resume' ? ' doc-justify' : ''}`}
      data-paid={isPaid ? 'true' : 'false'}
      style={{
        width: `${EXPORT_A4_WIDTH_PX}px`,
        margin: 0,
        padding: 0,
        backgroundColor: '#ffffff',
      }}
    >
      <style>{`
        @page {
          size: A4;
          margin: 0;
        }
        html, body, #root {
          margin: 0 !important;
          padding: 0 !important;
          width: 794px !important;
          min-height: 0 !important;
          background: #ffffff !important;
          overflow: visible !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
        }
        .print-export-root {
          margin: 0 !important;
          padding: 0 !important;
          width: 794px !important;
          background: #ffffff !important;
        }
        .print-export-root .space-y-8 > :not(:last-child) {
          margin-bottom: 0 !important;
          margin-block-end: 0 !important;
        }
        .print-export-root .print\\:hidden {
          display: none !important;
        }
        .print-export-root .a4-page-sheet {
          width: 794px !important;
          min-width: 794px !important;
          max-width: 794px !important;
          height: 1123px !important;
          min-height: 1123px !important;
          max-height: 1123px !important;
          overflow: hidden !important;
          margin: 0 !important;
          border: none !important;
          border-radius: 0 !important;
          box-shadow: none !important;
        }
        @media print {
          /* Hide offscreen measurement DOM so it never creates extra print pages */
          .print-export-root [data-measure-container="true"] {
            display: none !important;
          }
          /* Neutralize global index.css 210mm/297mm and blanket break-after overrides */
          .print-export-root [data-print-sheet-wrapper="true"] {
            width: 794px !important;
            height: 1122px !important;
            max-height: 1122px !important;
            overflow: hidden !important;
            margin: 0 !important;
            padding: 0 !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .print-export-root [data-print-sheet-wrapper="true"][data-is-last-sheet="false"] {
            break-after: page !important;
            page-break-after: always !important;
          }
          .print-export-root [data-print-sheet-wrapper="true"][data-is-last-sheet="true"] {
            break-after: avoid !important;
            page-break-after: avoid !important;
          }
          .print-export-root .a4-page-sheet {
            width: 794px !important;
            min-width: 794px !important;
            max-width: 794px !important;
            height: 1122px !important;
            min-height: 1122px !important;
            max-height: 1122px !important;
            margin: 0 !important;
            overflow: hidden !important;
            break-after: auto !important;
            page-break-after: auto !important;
          }
          .print-export-root [data-document-type="cover-letter"] .cl-one-page-stage {
            width: 800px !important;
            height: 1131px !important;
            transform: scale(0.9925) !important;
            transform-origin: top left !important;
          }
        }
      `}</style>

      <PrintExportErrorBoundary>
        {doc.type === 'cover-letter' ? (
          <CoverLetterPreviewProvider isExportMode={true}>
            <TemplateRenderer
              data={doc}
              isUnpaidPremium={isUnpaidPremium}
              onPageCountChange={setPageCount}
            />
          </CoverLetterPreviewProvider>
        ) : (
          <TemplateRenderer
            data={doc}
            isUnpaidPremium={isUnpaidPremium}
            onPageCountChange={setPageCount}
          />
        )}
      </PrintExportErrorBoundary>
    </div>
  );
};
