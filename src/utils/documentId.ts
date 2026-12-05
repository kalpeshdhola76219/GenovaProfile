const STATIC_SAMPLE_IDS = new Set([
  'demo_biodata_001',
  'demo_resume_001',
  'demo_coverletter_001',
  'doc_sample_resume',
  'preview_biodata',
  'preview_resume',
  'preview_coverletter',
]);

export function isSampleDocumentId(id?: string | null): boolean {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (!trimmed) return false;
  return (
    STATIC_SAMPLE_IDS.has(trimmed) ||
    trimmed.startsWith('demo_') ||
    trimmed.startsWith('preview_')
  );
}

export function generateUniqueDocumentId(): string {
  return `doc_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}
