const INHERITED_PRIMARY = ['#991b1b', '#881337'];
const INHERITED_ACCENT = ['#b45309'];
const isInherited = (value: string | undefined, list: string[]) =>
  !value || list.includes(value.trim().toLowerCase());
export const resolvePrimaryColor = (
  value: string | undefined,
  fallback: string,
  colorsCustomized?: boolean
): string => (!colorsCustomized && isInherited(value, INHERITED_PRIMARY) ? fallback : (value || fallback));
export const resolveAccentColor = (
  value: string | undefined,
  fallback: string,
  colorsCustomized?: boolean
): string => (!colorsCustomized && isInherited(value, INHERITED_ACCENT) ? fallback : (value || fallback));
