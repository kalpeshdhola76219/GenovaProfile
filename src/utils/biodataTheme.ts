import catalogJson from '../config/templatesCatalog.json';
import { DocumentData } from '../types/document';

export interface TemplateThemeColors {
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
}

const INHERITED_PRIMARY_DEFAULTS = new Set(['#991b1b', '#881337']);
const INHERITED_ACCENT_DEFAULTS = new Set(['#b45309']);

const normalizeHex = (value?: string): string => (value ? value.trim().toLowerCase() : '');

export function getTemplateThemeColors(templateId?: string): TemplateThemeColors {
  if (!templateId) return {};
  const catalog = catalogJson as Record<string, any>;
  const entry = catalog[templateId];
  if (!entry || entry.documentType !== 'biodata') return {};
  return {
    primaryColor: entry.primaryColor,
    secondaryColor: entry.secondaryColor,
    accentColor: entry.accentColor ?? entry.secondaryColor,
  };
}

export function applyBiodataTheme(data: DocumentData): DocumentData {
  if (!data || data.type !== 'biodata') return data;
  const customization = data.customization;
  if (!customization || customization.colorsCustomized) return data;

  const theme = getTemplateThemeColors(data.templateId);
  if (!theme.primaryColor && !theme.secondaryColor && !theme.accentColor) {
    return data;
  }

  const currentPrimary = normalizeHex(customization.primaryColor);
  const currentAccent = normalizeHex(customization.accentColor);
  const currentSecondary = normalizeHex(customization.secondaryColor);

  const nextPrimary =
    theme.primaryColor && (!currentPrimary || INHERITED_PRIMARY_DEFAULTS.has(currentPrimary))
      ? theme.primaryColor
      : customization.primaryColor;

  const nextAccent =
    theme.accentColor && (!currentAccent || INHERITED_ACCENT_DEFAULTS.has(currentAccent))
      ? theme.accentColor
      : customization.accentColor;

  const nextSecondary =
    theme.secondaryColor && !currentSecondary
      ? theme.secondaryColor
      : customization.secondaryColor;

  if (
    nextPrimary === customization.primaryColor &&
    nextAccent === customization.accentColor &&
    nextSecondary === customization.secondaryColor
  ) {
    return data;
  }

  return {
    ...data,
    customization: {
      ...customization,
      primaryColor: nextPrimary,
      accentColor: nextAccent,
      secondaryColor: nextSecondary,
    },
  };
}
