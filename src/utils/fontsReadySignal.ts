export const GENOVA_FONTS_READY_EVENT = 'genova:fonts-ready';
const DEFAULT_DEBOUNCE_MS = 100;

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

const GUJARATI_CHAR_REGEX = /[\u0A80-\u0AFF]/;
const DEVANAGARI_CHAR_REGEX = /[\u0900-\u097F]/;
const RUPEE_CHAR_REGEX = /\u20B9/;

let isInitialized = false;
let lastDispatchedSignature = '';
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let activeDebounceMs = DEFAULT_DEBOUNCE_MS;
let teardownActiveSignal: (() => void) | null = null;

/**
 * Canonical sorted snapshot of all currently loaded FontFace descriptors.
 * Used as a loop guard so genova:fonts-ready is only dispatched when
 * the set of loaded FontFaces has actually changed.
 */
export function getLoadedFontFacesSignature(
  fontSet: FontFaceSet | Iterable<FontFace> | undefined = typeof document !== 'undefined'
    ? document.fonts
    : undefined
): string {
  if (!fontSet) return '';
  const loadedKeys: string[] = [];

  const collect = (face: FontFace) => {
    if (!face || face.status !== 'loaded') return;
    loadedKeys.push(
      `${face.family}|${face.weight}|${face.style}|${face.stretch || ''}|${face.unicodeRange || ''}`
    );
  };

  if (typeof (fontSet as FontFaceSet).forEach === 'function') {
    (fontSet as FontFaceSet).forEach(collect);
  } else {
    for (const face of fontSet as Iterable<FontFace>) {
      collect(face);
    }
  }

  loadedKeys.sort();
  return loadedKeys.join(';;');
}

function clearPendingTimer(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

/**
 * Dispatches genova:fonts-ready only if the set of loaded FontFaces
 * has changed since the last dispatch.
 */
export function dispatchFontsReadyIfChanged(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return false;
  }

  clearPendingTimer();
  const nextSignature = getLoadedFontFacesSignature(document.fonts);
  if (!nextSignature || nextSignature === lastDispatchedSignature) {
    return false;
  }

  lastDispatchedSignature = nextSignature;
  window.dispatchEvent(new CustomEvent(GENOVA_FONTS_READY_EVENT));
  return true;
}

function scheduleFontsReadyDispatch(delayMs: number = activeDebounceMs): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return;
  }
  clearPendingTimer();
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    dispatchFontsReadyIfChanged();
  }, delayMs);
}

/**
 * Registers a single app-wide listener on document.fonts 'loadingdone' and
 * document.fonts.ready, debounced by ~100ms, dispatching genova:fonts-ready
 * only when the set of loaded FontFaces actually changed.
 */
export function initFontsReadySignal(options?: { debounceMs?: number }): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return () => {};
  }

  // PrintExportPage explicitly runs ensureFontsReady() and dispatches genova:fonts-ready itself
  if (window.location?.pathname === '/print-export') {
    return () => {};
  }

  if (isInitialized && teardownActiveSignal) {
    return teardownActiveSignal;
  }

  isInitialized = true;
  activeDebounceMs =
    typeof options?.debounceMs === 'number' && options.debounceMs >= 0
      ? options.debounceMs
      : DEFAULT_DEBOUNCE_MS;

  let disposed = false;
  const onLoadingDone = () => {
    if (!disposed) {
      scheduleFontsReadyDispatch(activeDebounceMs);
    }
  };

  document.fonts.addEventListener('loadingdone', onLoadingDone);

  if (document.fonts.ready && typeof document.fonts.ready.then === 'function') {
    void document.fonts.ready
      .then(() => {
        if (!disposed) {
          scheduleFontsReadyDispatch(activeDebounceMs);
        }
      })
      .catch(() => {});
  }

  const cleanup = () => {
    disposed = true;
    clearPendingTimer();
    document.fonts.removeEventListener('loadingdone', onLoadingDone);
    if (teardownActiveSignal === cleanup) {
      isInitialized = false;
      teardownActiveSignal = null;
    }
  };

  teardownActiveSignal = cleanup;
  return cleanup;
}

function collectFontDescriptorsForContainer(container: HTMLElement): string[] {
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

  const visibleSheets = Array.from(container.querySelectorAll('.a4-page-sheet')).filter(
    (el) => !el.closest('[data-measure-container="true"]') && !el.closest('[aria-hidden="true"]')
  ) as HTMLElement[];

  const scanRoots = visibleSheets.length > 0 ? visibleSheets : [container];
  const nodes: HTMLElement[] = [];
  for (const root of scanRoots) {
    nodes.push(root);
    const descendants = root.querySelectorAll('*');
    for (let i = 0; i < descendants.length; i++) {
      const el = descendants[i] as HTMLElement;
      if (el.closest('[data-measure-container="true"]')) continue;
      if (el.classList?.contains('no-export-when-paid')) continue;
      nodes.push(el);
    }
  }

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
        }
      }
    } catch {
      // Ignore detached/inaccessible nodes
    }
  }

  return Array.from(fontRequests);
}

/**
 * Call after a template, fontFamily, or fontSize change commits to the DOM.
 * Explicitly triggers document.fonts.load() for the fonts now in use and
 * dispatches genova:fonts-ready only if new FontFaces transitioned to loaded.
 */
export async function loadFontsForPreviewAndNotify(
  container?: HTMLElement | null
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return false;
  }

  const target =
    container ||
    document.getElementById('document-preview-root') ||
    document.body;

  if (target) {
    const descriptors = collectFontDescriptorsForContainer(target);
    if (descriptors.length > 0 && typeof document.fonts.load === 'function') {
      await Promise.race([
        Promise.allSettled(
          descriptors.map((desc) => document.fonts.load(desc).catch(() => []))
        ),
        new Promise<void>((resolve) => setTimeout(resolve, 6000)),
      ]);
    }
  }

  if (document.fonts.ready && typeof document.fonts.ready.then === 'function') {
    await Promise.race([
      document.fonts.ready.catch(() => {}),
      new Promise<void>((resolve) => setTimeout(resolve, 6000)),
    ]);
  }

  return dispatchFontsReadyIfChanged();
}

export function resetFontsReadySignalForTests(): void {
  if (teardownActiveSignal) {
    teardownActiveSignal();
  }
  clearPendingTimer();
  isInitialized = false;
  lastDispatchedSignature = '';
  activeDebounceMs = DEFAULT_DEBOUNCE_MS;
  teardownActiveSignal = null;
}
