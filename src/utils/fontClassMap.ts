/**
 * Static Tailwind CSS v4 class mappings & explicit inline CSS font-family fallbacks.
 * Replaces dynamic template-literal classes like `font-${fontFamily}` which are stripped
 * by @tailwindcss/vite during production builds (`vite build`).
 */
export const STATIC_FONT_CLASS_MAP = {
  jakarta: 'font-jakarta',
  inter: 'font-inter',
  poppins: 'font-poppins',
  playfair: 'font-playfair',
  cormorant: 'font-cormorant',
  cinzel: 'font-cinzel',
  rozha: 'font-rozha',
  yatra: 'font-yatra',
  jetbrains: 'font-jetbrains',
  gujarati: 'font-gujarati',
  sans: 'font-sans',
  serif: 'font-serif',
  mono: 'font-mono',
} as const;

export const FONT_FAMILY_CSS_MAP = {
  jakarta: "'Plus Jakarta Sans', 'Noto Sans Gujarati', 'Noto Sans Devanagari', sans-serif",
  inter: "'Inter', 'Noto Sans Gujarati', 'Noto Sans Devanagari', sans-serif",
  poppins: "'Poppins', 'Noto Sans Gujarati', 'Noto Sans Devanagari', sans-serif",
  playfair: "'Playfair Display', 'Noto Sans Gujarati', 'Noto Sans Devanagari', serif",
  cormorant: "'Cormorant Garamond', 'Noto Sans Gujarati', 'Noto Sans Devanagari', serif",
  cinzel: "'Cinzel', 'Noto Sans Gujarati', 'Noto Sans Devanagari', serif",
  rozha: "'Rozha One', 'Noto Sans Gujarati', 'Noto Sans Devanagari', serif",
  yatra: "'Yatra One', 'Noto Sans Gujarati', 'Noto Sans Devanagari', cursive",
  jetbrains: "'JetBrains Mono', 'Noto Sans Gujarati', 'Noto Sans Devanagari', monospace",
  gujarati: "'Noto Sans Gujarati', 'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif",
  sans: "'Plus Jakarta Sans', 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif",
  serif: "'Playfair Display', 'Noto Sans Gujarati', 'Noto Sans Devanagari', Georgia, serif",
  mono: "'JetBrains Mono', 'Noto Sans Gujarati', 'Noto Sans Devanagari', monospace",
} as const;

export type StaticFontKey = keyof typeof STATIC_FONT_CLASS_MAP;

export function getStaticFontClass(
  fontFamily?: string,
  fallback: StaticFontKey = 'jakarta'
): string {
  if (fontFamily && fontFamily in STATIC_FONT_CLASS_MAP) {
    return STATIC_FONT_CLASS_MAP[fontFamily as StaticFontKey];
  }
  return STATIC_FONT_CLASS_MAP[fallback];
}

export function getFontFamilyCss(
  fontFamily?: string,
  fallback: StaticFontKey = 'jakarta'
): string {
  if (fontFamily && fontFamily in FONT_FAMILY_CSS_MAP) {
    return FONT_FAMILY_CSS_MAP[fontFamily as StaticFontKey];
  }
  return FONT_FAMILY_CSS_MAP[fallback];
}
