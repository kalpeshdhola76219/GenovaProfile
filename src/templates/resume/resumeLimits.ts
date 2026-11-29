/**
 * Single source of truth for Resume form hard character & count limits.
 * Used by ResumeForm.tsx for input enforcement and live counters, and verified against demo resumes.
 */
export const RESUME_LIMITS = {
  fullName: 40,
  professionalTitle: 60,
  email: 60,
  phone: 35,
  city: 25,
  state: 25,
  country: 25,
  linkedin: 65,
  portfolio: 65,
  jobTitle: 60,
  company: 50,
  jobLocation: 30,
  degree: 70,
  institute: 60,
  gpa: 12,
  projectName: 50,
  projectLink: 60,
  technologies: 80,
  certificationName: 30,
  issuer: 45,
  certificationYear: 10,
  skill: 35,
  metricValue: 8,
  metricLabel: 20,
  skillsMax: 20,
} as const;

export type ResumeLimitKey = keyof typeof RESUME_LIMITS;

/**
 * Counts Unicode code points (so Gujarati/Hindi letters count consistently with Array.from).
 */
export function countResumeChars(value?: string | null): number {
  if (!value) return 0;
  return Array.from(value).length;
}

/**
 * Slices a string to the specified hard limit using Unicode code points.
 */
export function sliceResumeField(value: string, key: ResumeLimitKey): string {
  const limit = RESUME_LIMITS[key];
  return Array.from(value).slice(0, limit).join('');
}
