export type EducationScoreType = 'GPA' | 'CGPA' | 'Percentage' | 'Grade' | 'Other';

export const EDUCATION_SCORE_TYPES: ReadonlyArray<{
  value: EducationScoreType;
  label: string;
  placeholder: string;
  numeric: boolean;
}> = [
  { value: 'GPA', label: 'GPA', placeholder: '3.8', numeric: true },
  { value: 'CGPA', label: 'CGPA', placeholder: '8.5', numeric: true },
  { value: 'Percentage', label: 'Percent', placeholder: '85', numeric: true },
  { value: 'Grade', label: 'Grade', placeholder: 'A+', numeric: false },
  { value: 'Other', label: 'Other', placeholder: 'First Class', numeric: false },
];

export interface ParsedEducationScore {
  type: EducationScoreType;
  value: string;
}

const canonical = (label: string): EducationScoreType =>
  /^cgpa$/i.test(label) ? 'CGPA' : /^gpa$/i.test(label) ? 'GPA' : 'Grade';

export function parseEducationScore(stored?: string | null): ParsedEducationScore {
  const raw = typeof stored === 'string' ? stored : '';
  const s = raw.trim();
  if (!s) return { type: 'GPA', value: '' };

  let m = s.match(/^(GPA|CGPA|Grade)\s*:\s*(.*)$/i);
  if (m) return { type: canonical(m[1]), value: m[2] };

  m = s.match(/^percentage\s*:\s*(.*)$/i);
  if (m) return { type: 'Percentage', value: m[1].replace(/\s*%+\s*$/, '') };

  m = s.match(/^(\d+(?:\.\d+)?)\s*%$/);
  if (m) return { type: 'Percentage', value: m[1] };

  // Older saved values such as "3.95 GPA" or "9.4/10 CGPA"
  m = s.match(/^([\d.]+(?:\s*\/\s*[\d.]+)?)\s*(GPA|CGPA)$/i);
  if (m) return { type: canonical(m[2]), value: m[1] };

  // A bare number has always been shown by the templates as "GPA: <n>"
  if (/^[0-9./\s]+$/.test(s)) return { type: 'GPA', value: s };

  return { type: 'Other', value: raw };
}

export function composeEducationScore(type: EducationScoreType, value: string): string {
  if (!value || !value.trim()) return '';
  switch (type) {
    case 'GPA':
      return `GPA: ${value}`;
    case 'CGPA':
      return `CGPA: ${value}`;
    case 'Percentage':
      return `${value.replace(/\s*%+\s*$/, '')}%`;
    case 'Grade':
      return `Grade: ${value}`;
    default:
      return value;
  }
}

/** Keep numeric score types to digits, dot and slash (e.g. 9.4/10). */
export function cleanScoreValue(type: EducationScoreType, value: string): string {
  const meta = EDUCATION_SCORE_TYPES.find((t) => t.value === type);
  return meta?.numeric ? value.replace(/[^0-9./]/g, '') : value;
}
