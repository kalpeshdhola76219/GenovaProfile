import React from 'react';
import { DocumentData } from '../../types/document';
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

const formatDisplayUrl = (url?: string): string => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = sanitizeText(url).trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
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
  const cleaned = sanitizeText(value)
    .trim()
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—]+|[\s\-–—]+$/g, '')
    .trim();
  if (!cleaned) return '';

  // Matches "Feb-2021", "Feb 2021", "February 2021", "Feb. 2021", "Feb, 2021"
  const namedMatch = cleaned.match(
    /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?(?:[\s,-]+)(\d{4})$/i
  );
  if (namedMatch) {
    const abbr = MONTH_ABBR_BY_NAME[namedMatch[1].toLowerCase()];
    if (abbr) return `${abbr} ${namedMatch[2]}`;
  }

  // Matches "02/2021", "2/2021", "02-2021"
  const mmYyyyMatch = cleaned.match(/^(\d{1,2})[/-](\d{4})$/);
  if (mmYyyyMatch) {
    const monthNum = parseInt(mmYyyyMatch[1], 10);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${MONTH_ABBR_BY_NUM[monthNum - 1]} ${mmYyyyMatch[2]}`;
    }
  }

  // Matches "2021-02", "2021/02"
  const yyyyMmMatch = cleaned.match(/^(\d{4})[/-](\d{1,2})$/);
  if (yyyyMmMatch) {
    const monthNum = parseInt(yyyyMmMatch[2], 10);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${MONTH_ABBR_BY_NUM[monthNum - 1]} ${yyyyMmMatch[1]}`;
    }
  }

  return cleaned;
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

const toAccentTint = (color: string): string => {
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `${trimmed}14`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}14`;
  }
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
    return `${trimmed.slice(0, 7)}14`;
  }
  return 'rgba(6, 95, 70, 0.08)';
};

export const FinanceProfessionalResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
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

  const accent = customization?.primaryColor?.trim() || '#065f46';
  const accentBg = toAccentTint(accent);
  const sectionHeadingStyle: React.CSSProperties = {
    color: accent,
    backgroundColor: accentBg,
    borderLeftColor: accent,
  };

  const displayLocation = formatResumeLocation(contact);
  const displayLinkedin = formatDisplayUrl(contact.linkedin);
  const displayPortfolio = formatDisplayUrl(contact.portfolio || contact.website);

  const contactLineA = joinNonEmpty([contact.phone, contact.email], ' | ');
  const contactLineB = displayLocation;
  const contactLineC = joinNonEmpty([displayLinkedin, displayPortfolio], ' | ');

  const validCertifications = getValidCertifications(certifications);

  const seenSkills = new Set<string>();
  const displaySkills: string[] = [];
  for (const s of skills || []) {
    if (!s || typeof s.name !== 'string') continue;
    const trimmed = sanitizeText(s.name).trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seenSkills.has(key)) continue;
    seenSkills.add(key);
    displaySkills.push(trimmed.replace(/(?<=\S)\/(?=\S)/g, '\u2009/\u2009'));
  }

  return (
    <div
      className="document-page-sheet p-8 font-jakarta text-slate-900 bg-white min-h-[1123px]"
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
      <ResumeHeaderTable
        className="border-b-2 pb-3 mb-4"
        style={{ borderColor: accent }}
        nowrapRight
        rightWidth="55%"
        left={
          <>
            <h1 className="text-2xl font-black tracking-tight uppercase" style={{ color: accent }}>
              {personal.fullName || 'FULL NAME'}
            </h1>
            <p
              className="text-xs font-bold tracking-wider uppercase mt-0.5 no-justify"
              style={{ color: accent }}
            >
              {personal.professionalTitle || 'Finance & Investment Analyst / Quant'}
            </p>
          </>
        }
        rightClassName="text-right text-xs text-slate-600 font-mono space-y-0.5 no-justify"
        right={
          contactLineA || contactLineB || contactLineC ? (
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

      {summary && (
        <div className="mt-3 mb-5 avoid-break">
          <p className="text-xs leading-relaxed text-left text-slate-800">{summary}</p>
        </div>
      )}

      {experience.length > 0 && (
        <div className="mb-4">
          <h2
            className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 mb-2 border-l-4"
            style={sectionHeadingStyle}
          >
            Professional Experience & Quantitative Track Record
          </h2>
          <div className="space-y-3">
            {experience.map((exp) => {
              const titleText = typeof exp.jobTitle === 'string' ? exp.jobTitle.trim() : '';
              const companyText = typeof exp.company === 'string' ? exp.company.trim() : '';
              const locationText = typeof exp.location === 'string' ? exp.location.trim() : '';
              return (
                <div key={exp.id} data-entry="true">
                  <ResumeSplitRow
                    className="text-xs font-bold"
                    left={
                      <>
                        {titleText}
                        {titleText && companyText ? ', ' : ''}
                        {companyText && (
                          <span className="font-semibold" style={{ color: accent }}>
                            {companyText}
                          </span>
                        )}
                        {locationText && (
                          <span className="font-normal text-slate-600">
                            {titleText || companyText ? ', ' : ''}
                            {locationText}
                          </span>
                        )}
                      </>
                    }
                    rightClassName="font-mono text-[11px] text-slate-600"
                    right={formatDisplayDateRange(exp.startDate, exp.endDate, exp.currentlyWorking)}
                  />
                  <ResumeDescriptionBlock
                    text={exp.description}
                    preserveBlankLines={true}
                    wrapperClassName="mt-1 space-y-1 text-xs text-slate-700"
                    paragraphClassName="text-xs text-slate-700 mt-1 whitespace-pre-line leading-relaxed"
                  />
                  <ResumeDescriptionBlock
                    text={exp.achievements}
                    wrapperClassName="mt-0.5 space-y-1 text-xs text-slate-700 pl-2 border-l border-slate-300"
                    paragraphClassName="text-xs text-slate-700 mt-0.5 whitespace-pre-line leading-relaxed pl-2 border-l border-slate-300"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {projects && projects.length > 0 && (
        <div className="mb-4">
          <h2
            className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 mb-2 border-l-4"
            style={sectionHeadingStyle}
          >
            Key Financial Projects & Transactions
          </h2>
          <div className="space-y-2 text-xs">
            {projects.map((p) => {
              const name = typeof p.name === 'string' ? p.name.trim() : '';
              const displayLink = formatDisplayUrl(p.link);
              const technologies = typeof p.technologies === 'string' ? p.technologies.trim() : '';
              const description = typeof p.description === 'string' ? p.description.trim() : '';

              if (!name && !displayLink && !technologies && !description) return null;

              return (
                <div key={p.id} data-entry="true" className="avoid-break">
                  {(name || displayLink) && (
                    <ResumeSplitRow
                      className="text-xs"
                      style={{ tableLayout: 'auto' }}
                      wrapRight={false}
                      rightWidth="1%"
                      leftClassName="font-bold text-slate-900"
                      left={name}
                      rightClassName="font-normal text-slate-500 font-mono text-[11px]"
                      rightStyle={{ whiteSpace: 'nowrap', overflow: 'visible' }}
                      right={displayLink || undefined}
                    />
                  )}
                  {description && <p className="text-slate-700 mt-0.5 leading-relaxed">{description}</p>}
                  {technologies && (
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      <span className="font-semibold">Technologies:</span> {technologies}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(education.length > 0 || displaySkills.length > 0) && (
        <div className="grid grid-cols-2 gap-6 mb-4 no-justify">
          {education.length > 0 && (
            <div className="avoid-break min-w-0">
              <h2
                className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 mb-2 border-l-4"
                style={sectionHeadingStyle}
              >
                Education & Honors
              </h2>
              <div data-entry-list="education" className="text-xs">
                {education.map((e) => {
                  const degree = typeof e.degree === 'string' ? e.degree.trim() : '';
                  const institute = typeof e.institute === 'string' ? e.institute.trim() : '';
                  const yearText = formatDisplayDateRange(e.startYear, e.endYear);
                  const metaLine = joinNonEmpty([yearText, formatEducationScore(e.score)], ' • ');
                  if (!degree && !institute && !metaLine) return null;
                  return (
                    <div key={e.id} data-entry="true">
                      {(degree || institute) && (
                        <div>
                          {degree && <span className="font-bold text-slate-900">{degree}</span>}
                          {degree && institute ? <span className="text-slate-600"> — </span> : null}
                          {institute && <span className="font-normal text-slate-700">{institute}</span>}
                        </div>
                      )}
                      {metaLine && <div className="text-slate-500 font-mono text-[11px]">{metaLine}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {displaySkills.length > 0 && (
            <div className="avoid-break no-justify min-w-0">
              <h2
                className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 mb-2 border-l-4"
                style={sectionHeadingStyle}
              >
                Financial Modeling & Skills
              </h2>
              <p
                className="text-xs text-slate-800 leading-relaxed no-justify"
                style={{ overflowWrap: 'anywhere' }}
              >
                {displaySkills.join(' • ')}
              </p>
            </div>
          )}
        </div>
      )}

      {validCertifications.length > 0 && (
        <div className="mb-3 avoid-break">
          <h2
            className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 mb-1.5 border-l-4"
            style={sectionHeadingStyle}
          >
            Certifications (CFA / FRM / Licensures)
          </h2>
          <div className="text-xs space-y-1 text-slate-800" style={BULLET_LIST_STYLE}>
            {validCertifications.map((c) => {
              const certDate = normalizeDisplayDate(c.issueDate);
              return (
                <ResumeBulletItem key={c.id} markerClassName="text-slate-500">
                  {c.name && <strong>{c.name}</strong>}
                  {c.name && c.issuer ? <> &bull; </> : ''}
                  {c.issuer}
                  {certDate ? ` (${certDate})` : ''}
                </ResumeBulletItem>
              );
            })}
          </div>
        </div>
      )}

      {customSections.map((sec) => (
        <div key={sec.id} className="mb-2 avoid-break">
          <h2
            className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 mb-1 border-l-4"
            style={sectionHeadingStyle}
          >
            {sec.title}
          </h2>
          {sec.items && sec.items.length > 0 ? (
            <div className="grid grid-cols-2 gap-1 text-xs text-slate-700">
              {sec.items.map((it) => (
                <div key={it.id}>
                  <span className="font-semibold text-slate-900">{it.key}:</span> {it.value}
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

