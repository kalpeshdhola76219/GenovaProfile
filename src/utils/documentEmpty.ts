import { DocumentData, DocumentType } from '../types/document';
import {
  createEmptyDocument,
  getSampleDataForType,
  sampleBiodataDocument,
  sampleCoverLetterDocument,
  sampleInternationalResumeDocument,
  sampleMinimalExecutiveResumeDocument,
  sampleModernCorporateResumeDocument,
  sampleMonacoSovereignResumeDocument,
  sampleResumeDocument,
  DEFAULT_MALE_AVATAR,
} from '../data/sampleData';
import { sanitizeDocument } from '../services/storageService';
import catalogJson from '../config/templatesCatalog.json';

const COVER_LETTER_DEFAULT_ONLY_KEYS = new Set([
  'coverLetterType',
  'dateFormat',
  'letterDate',
  'signOff',
]);

function hasText(val: unknown): boolean {
  return typeof val === 'string' && val.trim().length > 0;
}

function recordHasNonEmptyString(
  obj: Record<string, unknown> | undefined | null,
  ignoreKeys?: Set<string>
): boolean {
  if (!obj || typeof obj !== 'object') return false;
  for (const [key, value] of Object.entries(obj)) {
    if (ignoreKeys?.has(key)) continue;
    if (hasText(value)) return true;
  }
  return false;
}

/**
 * Returns true when the user has not entered any content into the document yet.
 * Ignores structural defaults (title, customization, templateId, cover-letter date/signOff/type).
 */
export function isDocumentEmpty(doc: DocumentData | null | undefined): boolean {
  if (!doc) return true;

  if (recordHasNonEmptyString(doc.personal as unknown as Record<string, unknown>)) {
    return false;
  }
  if (Array.isArray(doc.personal?.extraPhotos) && doc.personal.extraPhotos.some((p) => hasText(p))) {
    return false;
  }
  if (recordHasNonEmptyString(doc.contact as unknown as Record<string, unknown>)) {
    return false;
  }
  if (hasText(doc.summary)) {
    return false;
  }
  if (
    Array.isArray(doc.education) &&
    doc.education.some(
      (item) =>
        hasText(item.degree) ||
        hasText(item.institute) ||
        hasText(item.location) ||
        hasText(item.startYear) ||
        hasText(item.endYear) ||
        hasText(item.score) ||
        hasText(item.description)
    )
  ) {
    return false;
  }
  if (
    Array.isArray(doc.experience) &&
    doc.experience.some(
      (item) =>
        hasText(item.jobTitle) ||
        hasText(item.company) ||
        hasText(item.startDate) ||
        hasText(item.endDate) ||
        hasText(item.location) ||
        hasText(item.description) ||
        hasText(item.achievements)
    )
  ) {
    return false;
  }
  if (Array.isArray(doc.skills) && doc.skills.some((item) => hasText(item.name))) {
    return false;
  }
  if (
    Array.isArray(doc.projects) &&
    doc.projects.some(
      (item) =>
        hasText(item.name) ||
        hasText(item.role) ||
        hasText(item.technologies) ||
        hasText(item.description) ||
        hasText(item.link)
    )
  ) {
    return false;
  }
  if (
    Array.isArray(doc.certifications) &&
    doc.certifications.some(
      (item) =>
        hasText(item.name) ||
        hasText(item.issuer) ||
        hasText(item.issueDate) ||
        hasText(item.credentialId) ||
        hasText(item.credentialUrl)
    )
  ) {
    return false;
  }
  if (
    Array.isArray(doc.achievements) &&
    doc.achievements.some(
      (item) => hasText(item.title) || hasText(item.description) || hasText(item.date)
    )
  ) {
    return false;
  }
  if (recordHasNonEmptyString(doc.family as unknown as Record<string, unknown>)) {
    return false;
  }
  if (
    Array.isArray(doc.family?.additionalMembers) &&
    doc.family.additionalMembers.some(
      (m) => hasText(m.relation) || hasText(m.name) || hasText(m.occupation)
    )
  ) {
    return false;
  }
  if (recordHasNonEmptyString(doc.marriage as unknown as Record<string, unknown>)) {
    return false;
  }
  if (
    Array.isArray(doc.customSections) &&
    doc.customSections.some(
      (item) =>
        hasText(item.title) ||
        hasText(item.content) ||
        (Array.isArray(item.items) && item.items.some((kv) => hasText(kv.key) || hasText(kv.value)))
    )
  ) {
    return false;
  }
  if (
    Array.isArray(doc.executiveMetrics) &&
    doc.executiveMetrics.some((item) => hasText(item.value) || hasText(item.label))
  ) {
    return false;
  }
  if (
    doc.type === 'cover-letter' &&
    recordHasNonEmptyString(
      doc.coverLetter as unknown as Record<string, unknown>,
      COVER_LETTER_DEFAULT_ONLY_KEYS
    )
  ) {
    return false;
  }

  return true;
}

/**
 * Populates the current document with sample data for its type/template while
 * preserving its id, templateId, customization, title, and createdAt timestamp,
 * and sets sampleDataActive = true.
 */
export function buildSampleFilledDocument(currentDoc: DocumentData): DocumentData {
  const sample = getSampleDataForType(currentDoc.type, currentDoc.templateId);
  const nowIso = new Date().toISOString();
  const updatedAt =
    nowIso === currentDoc.createdAt ? new Date(Date.now() + 1).toISOString() : nowIso;
  const filled = sanitizeDocument({
    ...sample,
    id: currentDoc.id,
    type: currentDoc.type,
    templateId: currentDoc.templateId,
    title: currentDoc.title,
    customization: { ...currentDoc.customization },
    createdAt: currentDoc.createdAt,
    updatedAt,
    status: currentDoc.status || 'draft',
    sampleDataActive: true,
  });
  if (filled.type === 'resume') {
    filled.achievements = [];
  }
  return filled;
}

/**
 * Resets all user-entered content fields back to an empty document for its type,
 * while preserving id, templateId, customization, title, and createdAt,
 * and clearing sampleDataActive.
 */
export function clearToEmptyDocument(currentDoc: DocumentData): DocumentData {
  const empty = createEmptyDocument(currentDoc.type, currentDoc.templateId);
  const nowIso = new Date().toISOString();
  const updatedAt =
    nowIso === currentDoc.createdAt ? new Date(Date.now() + 1).toISOString() : nowIso;
  const cleared = sanitizeDocument({
    ...empty,
    id: currentDoc.id,
    type: currentDoc.type,
    templateId: currentDoc.templateId,
    title: currentDoc.title,
    customization: { ...currentDoc.customization },
    createdAt: currentDoc.createdAt,
    updatedAt,
    status: currentDoc.status || 'draft',
  });
  delete cleared.sampleDataActive;
  return cleared;
}

function getContentFingerprint(doc: DocumentData): string {
  const sanitized = sanitizeDocument(doc);
  const coverLetterCopy = sanitized.coverLetter ? { ...sanitized.coverLetter } : undefined;
  if (coverLetterCopy) {
    // Ignore auto-generated date so reloading on another day does not count as an edit
    delete coverLetterCopy.letterDate;
  }
  return JSON.stringify({
    personal: sanitized.personal,
    contact: sanitized.contact,
    education: sanitized.education,
    experience: sanitized.experience,
    skills: sanitized.skills,
    projects: sanitized.projects,
    certifications: sanitized.certifications,
    achievements: sanitized.type === 'resume' ? [] : sanitized.achievements,
    family: sanitized.family,
    marriage: sanitized.marriage,
    summary: sanitized.summary || '',
    executiveMetrics: sanitized.executiveMetrics || [],
    showExecutiveMetrics: Boolean(sanitized.showExecutiveMetrics),
    coverLetter: sanitized.type === 'cover-letter' ? coverLetterCopy : undefined,
    customSections: sanitized.customSections,
  });
}

function getSampleBaselinesForType(type: DocumentType, templateId?: string): DocumentData[] {
  if (type === 'resume') {
    const baseList = [
      sampleResumeDocument,
      sampleInternationalResumeDocument,
      sampleModernCorporateResumeDocument,
      sampleMonacoSovereignResumeDocument,
      sampleMinimalExecutiveResumeDocument,
    ];
    if (
      templateId &&
      Boolean((catalogJson as Record<string, { supportsPhoto?: boolean }>)[templateId]?.supportsPhoto)
    ) {
      return [
        ...baseList,
        ...baseList.map((b) => ({
          ...b,
          personal: {
            ...b.personal,
            profilePhoto: DEFAULT_MALE_AVATAR,
          },
        })),
      ];
    }
    return baseList;
  }
  if (type === 'cover-letter') {
    return [sampleCoverLetterDocument];
  }
  return [sampleBiodataDocument];
}

/**
 * Returns true if the user has modified any content field after filling sample data.
 * Compares against canonical sample baselines for the document type so no extra
 * persisted fields are needed on DocumentData (even across refreshes or template switches).
 */
export function hasUserEditedSampleData(doc: DocumentData): boolean {
  if (!doc.sampleDataActive) return false;
  const currentFp = getContentFingerprint(doc);
  const baselines = getSampleBaselinesForType(doc.type, doc.templateId);
  return !baselines.some((base) => getContentFingerprint({ ...base, type: doc.type }) === currentFp);
}
