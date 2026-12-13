import React from 'react';
import { DocumentData, SkillItem } from '../../types/document';
import { FONT_FAMILY_CSS_MAP } from '../../utils/fontClassMap';
import {
  BULLET_LIST_STYLE,
  formatEducationScore,
  formatResumeLocation,
  getValidCertifications,
  joinNonEmpty,
  ResumeBulletItem,
  ResumeDescriptionBlock,
  ResumeHeaderTable,
  ResumeSplitRow,
  sanitizeDocumentTextFields,
  sanitizeText,
} from './resumeTemplateUtils';

const formatDisplayPhone = (phone?: string): string => {
  if (!phone || typeof phone !== 'string') return '';
  const trimmed = sanitizeText(phone).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+91')) {
    const rest = trimmed.slice(3);
    if (/^[\d\s-]+$/.test(rest)) {
      const digits = rest.replace(/[\s-]+/g, '');
      if (digits.length === 10) {
        return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
      }
    }
  }
  return trimmed;
};

const MONTH_ABBR_BY_NUM = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_ABBR_BY_NAME: Record<string, string> = {
  jan: 'Jan',
  january: 'Jan',
  feb: 'Feb',
  february: 'Feb',
  mar: 'Mar',
  march: 'Mar',
  apr: 'Apr',
  april: 'Apr',
  may: 'May',
  jun: 'Jun',
  june: 'Jun',
  jul: 'Jul',
  july: 'Jul',
  aug: 'Aug',
  august: 'Aug',
  sep: 'Sep',
  sept: 'Sep',
  september: 'Sep',
  oct: 'Oct',
  october: 'Oct',
  nov: 'Nov',
  november: 'Nov',
  dec: 'Dec',
  december: 'Dec',
};

const normalizeDisplayDate = (value?: string): string => {
  if (!value || typeof value !== 'string') return '';
  const trimmed = sanitizeText(value).trim();
  if (!trimmed) return '';

  // Matches "Feb-2021", "Feb 2021", "February 2021", "Feb. 2021", "Feb, 2021"
  const namedMatch = trimmed.match(
    /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?(?:[\s,-]+)(\d{4})$/i
  );
  if (namedMatch) {
    const abbr = MONTH_ABBR_BY_NAME[namedMatch[1].toLowerCase()];
    if (abbr) return `${abbr} ${namedMatch[2]}`;
  }

  // Matches "02/2021", "2/2021", "02-2021"
  const mmYyyyMatch = trimmed.match(/^(\d{1,2})[/-](\d{4})$/);
  if (mmYyyyMatch) {
    const monthNum = parseInt(mmYyyyMatch[1], 10);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${MONTH_ABBR_BY_NUM[monthNum - 1]} ${mmYyyyMatch[2]}`;
    }
  }

  // Matches "2021-02", "2021/02"
  const yyyyMmMatch = trimmed.match(/^(\d{4})[/-](\d{1,2})$/);
  if (yyyyMmMatch) {
    const monthNum = parseInt(yyyyMmMatch[2], 10);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${MONTH_ABBR_BY_NUM[monthNum - 1]} ${yyyyMmMatch[1]}`;
    }
  }

  return trimmed;
};

const formatDisplayDateRange = (
  startDate?: string,
  endDate?: string,
  currentlyWorking?: boolean
): string => {
  const start = normalizeDisplayDate(startDate);
  const end = currentlyWorking ? 'Present' : normalizeDisplayDate(endDate);
  if (start && end) return `${start} – ${end}`;
  return start || end || '';
};

const formatDisplayUrl = (url?: string): string => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = sanitizeText(url).trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
};

const SKILL_CATEGORY_LABELS: Record<string, string> = {
  technical: 'Technical',
  tool: 'Tools',
  soft: 'Soft Skills',
  language: 'Languages',
};

const formatCategoryLabel = (raw: string): string => {
  const key = raw.trim().toLowerCase();
  if (SKILL_CATEGORY_LABELS[key]) return SKILL_CATEGORY_LABELS[key];
  return raw.trim().charAt(0).toUpperCase() + raw.trim().slice(1);
};

interface NormalizedSkillGroup {
  category: string;
  items: string[];
}

const getDeduplicatedSkills = (
  skills: SkillItem[]
): { flat: string[]; grouped: NormalizedSkillGroup[] | null } => {
  const seen = new Set<string>();
  const unique: Array<{ name: string; rawCategory: string }> = [];

  for (const skill of skills || []) {
    if (!skill || typeof skill.name !== 'string') continue;
    const cleanName = sanitizeText(skill.name).trim();
    if (!cleanName) continue;
    const lower = cleanName.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);

    const rawCategory =
      typeof (skill as SkillItem & { group?: string }).group === 'string' &&
      (skill as SkillItem & { group?: string }).group!.trim()
        ? sanitizeText((skill as SkillItem & { group?: string }).group!).trim()
        : typeof skill.category === 'string'
          ? sanitizeText(skill.category).trim()
          : '';

    unique.push({ name: cleanName, rawCategory });
  }

  const flat = unique.map((s) => s.name);
  if (unique.length === 0) return { flat, grouped: null };

  const distinctNonEmpty = new Set(
    unique.map((s) => s.rawCategory.toLowerCase()).filter(Boolean)
  );
  // ResumeForm assigns category='technical' by default to all added skills.
  // Only render grouped "Category: a, b, c" lines when multiple groups exist
  // or a non-default explicit category is present.
  const hasExplicitGrouping =
    distinctNonEmpty.size > 1 ||
    (distinctNonEmpty.size === 1 && !distinctNonEmpty.has('technical'));

  if (!hasExplicitGrouping) {
    return { flat, grouped: null };
  }

  const groupMap = new Map<string, string[]>();
  for (const item of unique) {
    const label = item.rawCategory ? formatCategoryLabel(item.rawCategory) : 'Other';
    const existing = groupMap.get(label);
    if (existing) {
      existing.push(item.name);
    } else {
      groupMap.set(label, [item.name]);
    }
  }

  const grouped: NormalizedSkillGroup[] = Array.from(groupMap.entries()).map(
    ([category, items]) => ({ category, items })
  );

  return { flat, grouped };
};

export const CleanResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const safeData = sanitizeDocumentTextFields(data);
  const {
    personal = {} as DocumentData['personal'],
    contact = {} as DocumentData['contact'],
    summary = '',
    experience = [],
    education = [],
    skills = [],
    projects = [],
    certifications = [],
    customSections = [],
    customization = {} as DocumentData['customization'],
  } = safeData || {};

  const primary = customization?.primaryColor?.trim() || '#1e3a8a';
  const displayPhone = formatDisplayPhone(contact.phone);
  const displayLocation = formatResumeLocation(contact);
  const displayLinkedin = formatDisplayUrl(contact.linkedin);
  const displayPortfolio = formatDisplayUrl(contact.portfolio || contact.website);

  const contactLineA = joinNonEmpty([contact.email, displayPhone], ' • ');
  const contactLineB = displayLocation;
  const contactLineC = joinNonEmpty([displayLinkedin, displayPortfolio], ' • ');

  const validCertifications = getValidCertifications(certifications);
  const { flat: dedupedSkillNames, grouped: groupedSkills } = getDeduplicatedSkills(skills);

  const headingStyle: React.CSSProperties = {
    color: primary,
    borderColor: primary,
  };

  return (
    <div
      className="document-page-sheet p-8 font-jakarta text-slate-800 bg-white min-h-[1123px]"
      style={{
        fontFamily: FONT_FAMILY_CSS_MAP.jakarta,
        fontSize:
          customization?.fontSize === 'sm'
            ? '12px'
            : customization?.fontSize === 'lg'
              ? '15px'
              : '13px',
      }}
    >
      <div className="border-b-2 pb-3 mb-3" style={{ borderColor: primary }}>
        <ResumeHeaderTable
          nowrapRight
          left={
            <>
              <h1 className="text-[28px] font-bold tracking-tight text-slate-900 leading-tight">
                {personal.fullName || 'Full Name'}
              </h1>
              <p className="mt-1 text-xs font-semibold text-slate-600 uppercase tracking-wider no-justify">
                {personal.professionalTitle || 'Software Engineer'}
              </p>
            </>
          }
          rightClassName="text-right text-xs text-slate-600 space-y-0.5 no-justify"
          right={
            (contactLineA || contactLineB || contactLineC) ? (
              <>
                {contactLineA && (
                  <div className="no-justify" style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>
                    {contactLineA}
                  </div>
                )}
                {contactLineB && (
                  <div className="no-justify" style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>
                    {contactLineB}
                  </div>
                )}
                {contactLineC && (
                  <div className="no-justify" style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>
                    {contactLineC}
                  </div>
                )}
              </>
            ) : undefined
          }
        />
      </div>

      {summary && (
        <div className="mt-3 mb-5 avoid-break">
          <p className="text-xs leading-relaxed text-slate-700">{summary}</p>
        </div>
      )}

      {experience.length > 0 && (
        <div className="mb-4">
          <h2
            className="text-xs font-bold uppercase tracking-wider border-b pb-0.5 mb-2.5"
            style={headingStyle}
          >
            Experience
          </h2>
          <div className="space-y-3">
            {experience.map((exp) => (
              <div key={exp.id} data-entry="true">
                <ResumeSplitRow
                  className="text-xs"
                  leftClassName="font-bold text-slate-900"
                  left={joinNonEmpty([exp.jobTitle, exp.company, exp.location], ', ')}
                  rightClassName="text-slate-600 text-[11.5px]"
                  right={formatDisplayDateRange(exp.startDate, exp.endDate, exp.currentlyWorking)}
                />
                <ResumeDescriptionBlock
                  text={exp.description}
                  preserveBlankLines={true}
                  wrapperClassName="mt-1 space-y-1 text-xs text-slate-700"
                  markerClassName="text-slate-400"
                  paragraphClassName="text-xs text-slate-700 mt-1 whitespace-pre-line leading-relaxed"
                />
                <ResumeDescriptionBlock
                  text={exp.achievements}
                  wrapperClassName="mt-1 space-y-1 text-xs text-slate-700"
                  markerClassName="text-slate-400"
                  paragraphClassName="text-xs text-slate-700 mt-0.5 whitespace-pre-line leading-relaxed"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {education.length > 0 && (
        <div className="mb-4 avoid-break">
          <h2
            className="text-xs font-bold uppercase tracking-wider border-b pb-0.5 mb-2"
            style={headingStyle}
          >
            Education
          </h2>
          <div data-entry-list="education" className="text-xs text-slate-700">
            {education.map((e) => {
              const degree = e.degree ? sanitizeText(e.degree).trim() : '';
              const institute = e.institute ? sanitizeText(e.institute).trim() : '';
              const yearText = formatDisplayDateRange(e.startYear, e.endYear);
              const scoreText = formatEducationScore(e.score);

              if (!degree && !institute && !yearText && !scoreText) return null;

              const hasLeftContext = Boolean(degree || institute || yearText);

              return (
                <div key={e.id} data-entry="true" className="leading-relaxed no-justify">
                  {degree && <span className="font-bold text-slate-900">{degree}</span>}
                  {institute && (
                    <span>
                      {degree ? ' — ' : ''}
                      {institute}
                    </span>
                  )}
                  {yearText && <span>{degree || institute ? ` (${yearText})` : `(${yearText})`}</span>}
                  {scoreText && (
                    <span>
                      {hasLeftContext ? ' · ' : ''}
                      {scoreText}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {dedupedSkillNames.length > 0 && (
        <div className="mb-4 avoid-break no-justify">
          <h2
            className="text-xs font-bold uppercase tracking-wider border-b pb-0.5 mb-2"
            style={headingStyle}
          >
            Skills
          </h2>
          {groupedSkills ? (
            <div className="space-y-1 text-xs text-slate-700 leading-relaxed no-justify">
              {groupedSkills.map((group) => (
                <div key={group.category} className="no-justify">
                  <span className="font-semibold text-slate-900">{group.category}:</span>{' '}
                  {group.items.join(', ')}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-700 leading-relaxed no-justify">
              {dedupedSkillNames.join(' • ')}
            </p>
          )}
        </div>
      )}

      {projects.length > 0 && (
        <div className="mb-4">
          <h2
            className="text-xs font-bold uppercase tracking-wider border-b pb-0.5 mb-2"
            style={headingStyle}
          >
            Projects
          </h2>
          <div className="space-y-1.5 text-xs">
            {projects.map((p) => (
              <div key={p.id} data-entry="true" className="avoid-break">
                <ResumeSplitRow
                  className="font-bold text-slate-900"
                  wrapRight
                  left={p.name}
                  rightClassName="font-normal text-slate-600"
                  right={p.link}
                />
                {p.description && <p className="text-slate-700">{p.description}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {validCertifications.length > 0 && (
        <div className="mb-3 avoid-break">
          <h2
            className="text-xs font-bold uppercase tracking-wider border-b pb-0.5 mb-1.5"
            style={headingStyle}
          >
            Certifications
          </h2>
          <div className="text-xs text-slate-700 space-y-0.5" style={BULLET_LIST_STYLE}>
            {validCertifications.map((c) => (
              <ResumeBulletItem key={c.id} markerClassName="text-slate-400">
                {joinNonEmpty(
                  [
                    c.name ? `${c.name}${c.issuer ? ` (${c.issuer})` : ''}` : c.issuer,
                    normalizeDisplayDate(c.issueDate),
                  ],
                  ' • '
                )}
              </ResumeBulletItem>
            ))}
          </div>
        </div>
      )}

      {customSections.map((sec) => (
        <div key={sec.id} className="mb-2 avoid-break">
          <h2
            className="text-xs font-bold uppercase tracking-wider border-b pb-0.5 mb-1"
            style={headingStyle}
          >
            {sec.title}
          </h2>
          {sec.items && sec.items.length > 0 ? (
            <div className="space-y-1 text-xs text-slate-700">
              {sec.items.map((it) => (
                <div key={it.id}>
                  <span className="font-bold text-slate-900">{it.key}:</span> {it.value}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-700 whitespace-pre-line">{sec.content}</p>
          )}
        </div>
      ))}
    </div>
  );
};

