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

export const A4_DIMENSIONS = {
  widthPx: 800,
  heightPx: 1131, // 800 * (297 / 210) ≈ 1131.43px
  aspectRatio: 297 / 210,
  defaultTopPaddingPx: 32,
  defaultBottomPaddingPx: 44,
  minPageContentHeightPx: 280,
} as const;

export interface PageBreakInfo {
  pageIndex: number;
  startY: number;        // Y coordinate in unpaginated source document
  endY: number;          // Y coordinate where page ends in source document
  contentHeight: number; // endY - startY
  isLastPage: boolean;
}

export interface DocumentPaginationResult {
  pageCount: number;
  pageBreaks: PageBreakInfo[];
  totalHeight: number;
  isMultiPage: boolean;
}

interface BulletNode {
  element: HTMLElement;
  top: number;
  bottom: number;
  height: number;
  index: number;
}

interface EntryNode {
  element: HTMLElement;
  top: number;
  bottom: number;
  height: number;
  headerBottom: number;
  bullets: BulletNode[];
  headingBefore: HeadingNode | null;
}

interface HeadingNode {
  element: HTMLElement;
  top: number;
  bottom: number;
  height: number;
}

interface AtomicBlockNode {
  element: HTMLElement;
  top: number;
  bottom: number;
  height: number;
}

/**
 * Scans a rendered DOM container to detect optimal break points that avoid
 * splitting individual jobs, degrees, projects, bullet points, or section headings.
 * Guarantees zero duplicate content across page boundaries.
 */
export function calculateDocumentPagination(
  container: HTMLElement | null,
  options?: {
    pageHeight?: number;
    topPadding?: number;
    bottomPadding?: number;
    minPageHeight?: number;
  }
): DocumentPaginationResult {
  if (!container) {
    return {
      pageCount: 1,
      pageBreaks: [
        {
          pageIndex: 0,
          startY: 0,
          endY: A4_DIMENSIONS.heightPx,
          contentHeight: A4_DIMENSIONS.heightPx,
          isLastPage: true,
        },
      ],
      totalHeight: A4_DIMENSIONS.heightPx,
      isMultiPage: false,
    };
  }

  const pageHeight = options?.pageHeight ?? A4_DIMENSIONS.heightPx;
  const bottomPadding = options?.bottomPadding ?? A4_DIMENSIONS.defaultBottomPaddingPx;
  const topPadding = options?.topPadding ?? A4_DIMENSIONS.defaultTopPaddingPx;
  const minPageHeight = options?.minPageHeight ?? A4_DIMENSIONS.minPageContentHeightPx;

  // Measure actual rendered scroll height
  const totalHeight = Math.max(container.scrollHeight, container.offsetHeight);

  // If content fits within standard A4 height with bottom padding, it is 1 page
  if (totalHeight <= pageHeight) {
    return {
      pageCount: 1,
      pageBreaks: [
        {
          pageIndex: 0,
          startY: 0,
          endY: totalHeight,
          contentHeight: totalHeight,
          isLastPage: true,
        },
      ],
      totalHeight,
      isMultiPage: false,
    };
  }

  const containerRect = container.getBoundingClientRect();
  const layoutWidth = container.offsetWidth || container.clientWidth;
  const measuredScale = layoutWidth > 0 && containerRect.width > 0 ? containerRect.width / layoutWidth : 1;
  const domScale = measuredScale > 0.05 && Number.isFinite(measuredScale) ? measuredScale : 1;

  // Helper to get element coordinates relative to container (normalized for CSS transform scale and rounded to integer pixels)
  const getRelativeRect = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const top = Math.round((rect.top - containerRect.top) / domScale);
    const bottom = Math.round((rect.bottom - containerRect.top) / domScale);
    return { top, bottom, height: bottom - top };
  };

  // 1. Find all Section Headings (h1, h2, h3, [data-heading])
  const headingElements = Array.from(
    container.querySelectorAll('h1, h2, h3, [data-heading], [data-section-title]')
  ) as HTMLElement[];

  const headings: HeadingNode[] = [];
  for (const h of headingElements) {
    const r = getRelativeRect(h);
    if (r.height > 0 && (h.textContent || '').trim().length > 0) {
      headings.push({
        element: h,
        top: r.top,
        bottom: r.bottom,
        height: r.height,
      });
    }
  }
  headings.sort((a, b) => a.top - b.top);

  // 2. Find all entries (e.g. individual job items, education items, project items)
  const entrySelectors = [
    '[data-entry]',
    '.space-y-1 > div',
    '.space-y-1\\.5 > div',
    '.space-y-2 > div',
    '.space-y-2\\.5 > div',
    '.space-y-3 > div',
    '.space-y-3\\.5 > div',
    '.space-y-4 > div',
    '.space-y-5 > div',
    '.space-y-6 > div',
  ];
  const rawEntryElements = Array.from(
    container.querySelectorAll(entrySelectors.join(','))
  ) as HTMLElement[];

  const entries: EntryNode[] = [];
  const seenEntries = new Set<HTMLElement>();

  for (const el of rawEntryElements) {
    if (seenEntries.has(el)) continue;
    // Skip if it is a heading
    const tag = el.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2' || tag === 'h3') continue;

    const isExplicitEntry =
      typeof el.hasAttribute === 'function' && el.hasAttribute('data-entry');

    if (!isExplicitEntry) {
      // Skip individual bullet rows matched via .space-y-1 > div
      if (typeof el.hasAttribute === 'function' && el.hasAttribute('data-bullet')) {
        continue;
      }
      // Skip child divs nested inside an explicit [data-entry]
      if (typeof el.closest === 'function') {
        const parentEntry = el.closest('[data-entry]');
        if (parentEntry && parentEntry !== el) {
          continue;
        }
      }
      // Skip outer multi-section / column wrappers matched via .space-y-* > div
      if (
        typeof el.querySelector === 'function' &&
        el.querySelector('h1, h2, h3, [data-heading], [data-section-title], [data-entry]')
      ) {
        continue;
      }
    }

    const r = getRelativeRect(el);
    if (r.height < 15) continue; // Skip zero/tiny elements
    seenEntries.add(el);

    // Enforce atomic break-inside: avoid on every individual entry (experience, education, project, certification)
    if (el.style) {
      el.style.breakInside = 'avoid';
      (el.style as unknown as { pageBreakInside?: string }).pageBreakInside = 'avoid';
    }

    // Apply flex-shrink: 0 to date/link right columns inside entries so dates & URLs never clip or detach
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

    // Find the immediately preceding section heading (if within 90px)
    let closestHeading: HeadingNode | null = null;
    for (let hIdx = headings.length - 1; hIdx >= 0; hIdx--) {
      const h = headings[hIdx];
      if (h.bottom <= r.top + 5) {
        if (r.top - h.bottom < 90) {
          closestHeading = h;
        }
        break;
      }
    }

    // Find header elements (title, company, dates) vs bullet points
    // Header is usually the first row (.flex.justify-between, table, or first div)
    const headerRow = (el.querySelector('.flex.justify-between') || el.firstElementChild) as HTMLElement | null;
    let headerBottom = r.top + 30;
    if (headerRow) {
      const hr = getRelativeRect(headerRow);
      headerBottom = Math.max(headerBottom, hr.bottom);
    }

    // Find bullet points / responsibility items inside this entry
    const bulletSelectors = [
      '[data-bullet]',
      '.flex.items-start',
      '.space-y-1 > div',
      '.space-y-1\\.5 > div',
      '.space-y-0\\.5 > div',
      '.space-y-1 > p',
      'li',
    ];
    const rawBullets = Array.from(el.querySelectorAll(bulletSelectors.join(','))) as HTMLElement[];
    const bullets: BulletNode[] = [];
    const seenBullets = new Set<HTMLElement>();

    for (const b of rawBullets) {
      if (seenBullets.has(b)) continue;
      // Avoid collecting inner elements nested inside an already collected bullet
      const insideExistingBullet = bullets.some(
        (existing) =>
          typeof existing.element.contains === 'function' && existing.element.contains(b)
      );
      if (insideExistingBullet) continue;
      seenBullets.add(b);
      const br = getRelativeRect(b);
      if (br.height >= 8 && br.top >= r.top) {
        bullets.push({
          element: b,
          top: br.top,
          bottom: br.bottom,
          height: br.height,
          index: bullets.length,
        });
      }
    }
    bullets.sort((a, b) => a.top - b.top);
    for (let idx = 0; idx < bullets.length; idx++) {
      bullets[idx].index = idx;
    }

    // Ensure optional subheader line (e.g. location/company right below title row) stays in headerBottom
    if (bullets.length > 0 && bullets[0].top > r.top + 10 && bullets[0].top - r.top <= 110) {
      headerBottom = Math.max(headerBottom, bullets[0].top - 1);
    }

    // If no bullet items found, check if there is a description paragraph
    if (bullets.length === 0) {
      const p = el.querySelector('p');
      if (p) {
        const pr = getRelativeRect(p);
        if (pr.height >= 12) {
          bullets.push({
            element: p,
            top: pr.top,
            bottom: pr.bottom,
            height: pr.height,
            index: 0,
          });
        }
      }
    }

    // Entries with 4 or more bullets are splittable between bullets (regardless of height).
    // Entries with 1-3 bullets (and compact project/education/certification entries) stay atomic.
    const hasSplittableBullets = bullets.length >= 4;
    const entryBullets = hasSplittableBullets ? bullets : [];

    entries.push({
      element: el,
      top: r.top,
      bottom: r.bottom,
      height: r.height,
      headerBottom,
      bullets: entryBullets,
      headingBefore: closestHeading,
    });
  }
  entries.sort((a, b) => a.top - b.top);

  const isFirstEntryAfterHeading = (entry: EntryNode, heading: HeadingNode): boolean => {
    for (const other of entries) {
      if (other === entry) continue;
      if (other.top >= heading.bottom - 2 && other.bottom <= entry.top + 2) {
        return false;
      }
    }
    return true;
  };

  // 3. Find atomic blocks that must not be split (e.g. photos, compact cards, single certifications)
  const atomicBlocks: AtomicBlockNode[] = [];
  const rawAtomic = Array.from(
    container.querySelectorAll('.avoid-break, img, [data-atomic]')
  ) as HTMLElement[];

  for (const a of rawAtomic) {
    const r = getRelativeRect(a);
    // Ignore avoid-break if it's a huge container (> 260px) or contains section headings
    if (
      r.height > 260 ||
      (typeof a.querySelector === 'function' && a.querySelector('h1, h2, h3'))
    ) {
      continue;
    }
    if (r.height > 0) {
      atomicBlocks.push({
        element: a,
        top: r.top,
        bottom: r.bottom,
        height: r.height,
      });
    }
  }

  // All individual leaf atomic units for collision prevention (never sliced horizontally)
  const headingLeafUnits: Array<{ top: number; bottom: number }> = headings.map((h) => ({
    top: h.top,
    bottom: h.bottom,
  }));
  const contentLeafUnits: Array<{ top: number; bottom: number }> = [];

  for (const e of entries) {
    if (e.bullets.length === 0) {
      contentLeafUnits.push({ top: e.top, bottom: e.bottom });
    } else {
      // Header unit
      contentLeafUnits.push({ top: e.top, bottom: e.headerBottom });
      // Each bullet
      for (const b of e.bullets) {
        contentLeafUnits.push({ top: b.top, bottom: b.bottom });
      }
      // Also protect any trailing paragraph inside the entry (e.g. single-line achievements)
      if (typeof e.element.querySelectorAll === 'function') {
        const trailingParagraphs = Array.from(e.element.querySelectorAll('p')) as HTMLElement[];
        const lastBulletBottom = e.bullets[e.bullets.length - 1].bottom;
        for (const p of trailingParagraphs) {
          const pr = getRelativeRect(p);
          if (pr.height >= 8 && pr.top >= lastBulletBottom - 2) {
            contentLeafUnits.push({ top: pr.top, bottom: pr.bottom });
          }
        }
      }
    }
  }
  for (const a of atomicBlocks) {
    contentLeafUnits.push({ top: a.top, bottom: a.bottom });
  }
  const paragraphs = Array.from(container.querySelectorAll('p')) as HTMLElement[];
  for (const p of paragraphs) {
    if (typeof p.closest === 'function' && p.closest('[data-entry]')) continue;
    const pr = getRelativeRect(p);
    if (pr.height >= 10 && pr.height <= 260) {
      contentLeafUnits.push({ top: pr.top, bottom: pr.bottom });
    }
  }

  const allLeafUnits: Array<{ top: number; bottom: number }> = [
    ...headingLeafUnits,
    ...contentLeafUnits,
  ];

  // Pagination loop across pages
  const pageBreaks: PageBreakInfo[] = [];
  let currentStartY = 0;
  let pageIndex = 0;
  const maxPages = 15;

  while (currentStartY < totalHeight && pageIndex < maxPages) {
    const usablePageHeight =
      pageIndex === 0
        ? pageHeight - bottomPadding
        : pageHeight - topPadding - bottomPadding;

    const targetEndY = currentStartY + usablePageHeight;

    // If remaining content comfortably fits on the current page, conclude
    if (totalHeight <= targetEndY + 12) {
      pageBreaks.push({
        pageIndex,
        startY: currentStartY,
        endY: totalHeight,
        contentHeight: totalHeight - currentStartY,
        isLastPage: true,
      });
      break;
    }

    let cutY: number | null = null;
    let nextStartY: number | null = null;

    // Check 1: Did an entry span across targetEndY?
    // Find the entry that starts before targetEndY and ends after targetEndY
    const intersectingEntry = entries.find(
      (e) => e.top < targetEndY && e.bottom > targetEndY
    );

    if (intersectingEntry) {
      const e = intersectingEntry;
      const bullets = e.bullets;

      if (bullets.length >= 4) {
        const startsOnCurrentPage = e.top >= currentStartY - 2;

        if (startsOnCurrentPage) {
          // Orphan control: keep job header + at least its first 2 bullets together on the starting page
          const minStartUnitBottom = Math.max(e.headerBottom, bullets[1].bottom);

          if (minStartUnitBottom > targetEndY) {
            // Header + first 2 bullets cannot fit on this page: move entire entry (and preceding heading if close)
            if (
              e.headingBefore &&
              e.headingBefore.top >= currentStartY + minPageHeight &&
              e.top - e.headingBefore.bottom < 50 &&
              isFirstEntryAfterHeading(e, e.headingBefore)
            ) {
              cutY = e.headingBefore.top - 4;
              nextStartY = e.headingBefore.top;
            } else {
              cutY = e.top - 4;
              nextStartY = e.top;
            }
          } else {
            // Header + at least 2 bullets fit: find the last bullet fitting before targetEndY
            let lastFittingIdx = -1;
            for (let b = 0; b < bullets.length; b++) {
              if (bullets[b].bottom <= targetEndY) {
                lastFittingIdx = b;
              } else {
                break;
              }
            }

            if (lastFittingIdx === bullets.length - 1) {
              // All bullets fit, but entry bottom exceeds targetEndY (e.g. trailing achievements paragraph)
              if (e.bottom > targetEndY && e.bottom - bullets[lastFittingIdx].bottom > 10) {
                // Pull the last bullet down so it joins the trailing paragraph cleanly on next page
                lastFittingIdx = bullets.length - 2;
              } else {
                cutY = Math.min(targetEndY, bullets[lastFittingIdx].bottom + 2);
                nextStartY = Math.max(cutY, e.bottom);
              }
            }

            if (cutY === null && lastFittingIdx >= 1 && lastFittingIdx < bullets.length - 1) {
              // Widow control: never leave fewer than 2 bullets on the next page
              const remainingAfter = bullets.length - 1 - lastFittingIdx;
              if (remainingAfter < 2) {
                lastFittingIdx = bullets.length - 3;
              }

              if (lastFittingIdx < 1) {
                // Cannot satisfy both >=2 bullets with header and >=2 bullets on next page -> move whole entry
                if (
                  e.headingBefore &&
                  e.headingBefore.top >= currentStartY + minPageHeight &&
                  e.top - e.headingBefore.bottom < 50 &&
                  isFirstEntryAfterHeading(e, e.headingBefore)
                ) {
                  cutY = e.headingBefore.top - 4;
                  nextStartY = e.headingBefore.top;
                } else {
                  cutY = e.top - 4;
                  nextStartY = e.top;
                }
              } else {
                const lastBullet = bullets[lastFittingIdx];
                const nextBullet = bullets[lastFittingIdx + 1];
                cutY =
                  lastBullet.bottom < nextBullet.top
                    ? Math.round((lastBullet.bottom + nextBullet.top) / 2)
                    : lastBullet.bottom;
                nextStartY = Math.max(nextBullet.top, cutY);
              }
            }
          }
        } else {
          // Continuation page (entry started on an earlier page): do not repeat header; continue bullets
          let firstVisibleIdx = 0;
          for (let b = 0; b < bullets.length; b++) {
            if (bullets[b].top >= currentStartY - 2) {
              firstVisibleIdx = b;
              break;
            }
          }

          let lastFittingIdx = -1;
          for (let b = firstVisibleIdx; b < bullets.length; b++) {
            if (bullets[b].bottom <= targetEndY) {
              lastFittingIdx = b;
            } else {
              break;
            }
          }

          if (lastFittingIdx === bullets.length - 1) {
            if (
              e.bottom > targetEndY &&
              e.bottom - bullets[lastFittingIdx].bottom > 10 &&
              lastFittingIdx - 1 >= firstVisibleIdx
            ) {
              lastFittingIdx = bullets.length - 2;
            } else {
              cutY = Math.min(targetEndY, bullets[lastFittingIdx].bottom + 2);
              nextStartY = Math.max(cutY, e.bottom);
            }
          }

          if (cutY === null && lastFittingIdx >= firstVisibleIdx && lastFittingIdx < bullets.length - 1) {
            // Widow control for continuation page -> next page
            const remainingAfter = bullets.length - 1 - lastFittingIdx;
            if (remainingAfter < 2 && lastFittingIdx - 1 >= firstVisibleIdx) {
              lastFittingIdx = lastFittingIdx - 1;
            }
            const lastBullet = bullets[lastFittingIdx];
            const nextBullet = bullets[lastFittingIdx + 1];
            cutY =
              lastBullet.bottom < nextBullet.top
                ? Math.round((lastBullet.bottom + nextBullet.top) / 2)
                : lastBullet.bottom;
            nextStartY = Math.max(nextBullet.top, cutY);
          }
        }
      } else {
        // Entry is compact/atomic (1-3 bullets, Featured Project, Education, Certification): move entire entry cleanly
        if (
          e.headingBefore &&
          e.headingBefore.top >= currentStartY + minPageHeight &&
          e.top - e.headingBefore.bottom < 50 &&
          isFirstEntryAfterHeading(e, e.headingBefore)
        ) {
          cutY = e.headingBefore.top - 4;
          nextStartY = e.headingBefore.top;
        } else {
          cutY = e.top - 4;
          nextStartY = e.top;
        }
      }
    }

    // Check 2: If no intersecting entry or cutY still null, check headings near targetEndY
    if (cutY === null) {
      for (const h of headings) {
        if (h.top < targetEndY && h.top > currentStartY + minPageHeight) {
          if (h.bottom > targetEndY || targetEndY - h.top < 60) {
            cutY = h.top - 4;
            nextStartY = h.top;
            break;
          }
        }
      }
    }

    // Check 3: Find the last unit that cleanly completed before targetEndY
    if (cutY === null) {
      let bestBottom = currentStartY + minPageHeight;
      let matchingUnitTop: number | null = null;

      for (const unit of allLeafUnits) {
        if (unit.bottom <= targetEndY && unit.bottom > bestBottom) {
          bestBottom = unit.bottom + 2;
        }
      }

      for (const unit of allLeafUnits) {
        if (unit.top >= bestBottom) {
          if (matchingUnitTop === null || unit.top < matchingUnitTop) {
            matchingUnitTop = unit.top;
          }
        }
      }

      if (bestBottom > currentStartY + minPageHeight) {
        if (matchingUnitTop !== null && matchingUnitTop > bestBottom) {
          const midpoint = Math.round((bestBottom + matchingUnitTop) / 2);
          cutY = Math.min(targetEndY, midpoint);
          nextStartY = matchingUnitTop - 1;
        } else {
          cutY = Math.min(targetEndY, bestBottom);
          nextStartY = cutY;
        }
      }
    }

    // Fallback: targetEndY
    if (cutY === null || cutY <= currentStartY + minPageHeight) {
      cutY = targetEndY;
      nextStartY = targetEndY;
    }

    if (nextStartY === null || nextStartY < cutY) {
      nextStartY = cutY;
    }

    // Collision Check: Ensure cutY does not slice through ANY unit horizontally
    for (let c = 0; c < 5; c++) {
      let collided = false;
      for (const unit of allLeafUnits) {
        if (cutY > unit.top + 2 && cutY < unit.bottom - 2) {
          cutY = unit.top - 4;
          nextStartY = unit.top;
          collided = true;
          break;
        }
      }
      if (!collided) break;
    }

    // Orphan Heading Guard: Never leave a section heading alone at the bottom of a page
    for (let hIdx = headings.length - 1; hIdx >= 0; hIdx--) {
      const h = headings[hIdx];
      const resolvedCutY = cutY;
      if (h.top >= currentStartY + minPageHeight && h.bottom <= resolvedCutY) {
        const hasContentAfterHeadingOnPage = contentLeafUnits.some(
          (unit) => unit.top >= h.bottom - 2 && unit.bottom <= resolvedCutY + 2
        );
        if (!hasContentAfterHeadingOnPage) {
          cutY = h.top - 4;
          nextStartY = h.top;
        }
      }
    }

    // Enforce bounds and forward progress
    cutY = Math.max(cutY, currentStartY + minPageHeight);
    cutY = Math.min(cutY, targetEndY);
    nextStartY = Math.max(nextStartY, cutY);

    pageBreaks.push({
      pageIndex,
      startY: currentStartY,
      endY: cutY,
      contentHeight: cutY - currentStartY,
      isLastPage: false,
    });

    currentStartY = nextStartY;
    pageIndex++;
  }

  if (pageBreaks.length > 0) {
    pageBreaks[pageBreaks.length - 1].isLastPage = true;
  }

  return {
    pageCount: pageBreaks.length,
    pageBreaks,
    totalHeight,
    isMultiPage: pageBreaks.length > 1,
  };
}
