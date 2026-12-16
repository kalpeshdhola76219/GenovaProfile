import React from 'react';
import { DocumentData } from '../../types/document';
import { getFontFamilyCss, getStaticFontClass } from '../../utils/fontClassMap';
import {
  BULLET_LIST_STYLE,
  formatDateRange,
  formatEducationScore,
  formatResumeLocation,
  getValidCertifications,
  joinNonEmpty,
  ResumeBulletItem,
  ResumeDescriptionBlock,
  ResumeHeaderTable,
  ResumeSplitRow,
  sanitizeDocumentTextFields,
} from './resumeTemplateUtils';

const DEFAULT_SWISS_PRIMARY_COLORS = new Set([
  '',
  '#0f172a',
  '#1e3a8a',
  '#1d4ed8',
  '#1e40af',
  '#2563eb',
]);

/**
 * Swiss Minimalist — refined corporate blue hierarchy (with custom theme colour support),
 * strong black header rule, crisp 9.5pt ruled section headings, chip-style skills.
 */
const SectionHeading: React.FC<{
  children: React.ReactNode;
  color: string;
  fontSize: string;
}> = ({ children, color, fontSize }) => (
  <h2
    className="font-bold uppercase tracking-[0.17em] pb-1.5 mb-3 border-b border-slate-200 no-justify leading-tight"
    style={{ color, fontSize }}
  >
    {children}
  </h2>
);

export const MinimalResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const { personal, contact, summary, experience, education, skills, projects, certifications, customSections, customization } = sanitizeDocumentTextFields(data);
  const displayLocation = formatResumeLocation(contact);
  const validCertifications = getValidCertifications(certifications);
  const skillNames = skills.map((s) => s.name).filter(Boolean);

  const rawPrimary = (customization.primaryColor || '').trim();
  const isCustomColor =
    Boolean(rawPrimary) && !DEFAULT_SWISS_PRIMARY_COLORS.has(rawPrimary.toLowerCase());

  const designationColor = isCustomColor ? rawPrimary : '#1D4ED8';
  const headingColor = isCustomColor ? rawPrimary : '#1E40AF';
  const companyColor = isCustomColor ? rawPrimary : '#1D4ED8';
  const bulletColor = isCustomColor ? rawPrimary : '#2563EB';
  const linkColor = isCustomColor ? rawPrimary : '#1D4ED8';

  const sizeKey = customization.fontSize === 'sm' || customization.fontSize === 'lg' ? customization.fontSize : 'base';
  const rawSizes = {
    sm: { heading: '13.33px', jobTitle: '13.33px', body: '12.67px', designation: '11.5px', meta: '11.5px' },
    base: { heading: '14.67px', jobTitle: '14.67px', body: '14px', designation: '12.67px', meta: '12.67px' },
    lg: { heading: '16px', jobTitle: '16px', body: '15.33px', designation: '13.33px', meta: '13.33px' },
  }[sizeKey];

  const fs = {
    heading: `calc(${rawSizes.heading} * var(--resume-fit-scale, 1))`,
    jobTitle: `calc(${rawSizes.jobTitle} * var(--resume-fit-scale, 1))`,
    body: `calc(${rawSizes.body} * var(--resume-fit-scale, 1))`,
    designation: `calc(${rawSizes.designation} * var(--resume-fit-scale, 1))`,
    meta: `calc(${rawSizes.meta} * var(--resume-fit-scale, 1))`,
  };

  const fontClass = getStaticFontClass(customization.fontFamily, 'jakarta');
  const fontFamilyCss = getFontFamilyCss(customization.fontFamily, 'jakarta');

  const sheetStyle = {
    fontFamily: fontFamilyCss,
    fontSize: rawSizes.body,
    '--swiss-bullet': bulletColor,
  } as React.CSSProperties;

  return (
    <div
      className={`document-page-sheet p-10 ${fontClass} text-slate-800 bg-white min-h-[1123px]`}
      style={sheetStyle}
    >
      <div style={{ borderBottom: '2px solid #0f172a', paddingBottom: '9px', marginBottom: '24px' }}>
        <ResumeHeaderTable
          nowrapRight={false}
          left={
            <>
              <h1 className="text-[32px] leading-none font-extrabold tracking-tight text-slate-900 no-justify">
                {personal.fullName || 'Full Name'}
              </h1>
              <p
                className="font-semibold mt-2.5 uppercase tracking-[0.125em] no-justify leading-snug"
                style={{ color: designationColor, fontSize: fs.designation }}
              >
                {personal.professionalTitle || 'Software Engineer'}
              </p>
            </>
          }
          rightClassName="text-right leading-snug text-slate-600 no-justify"
          rightStyle={{ fontSize: fs.meta }}
          right={
            <div className="space-y-1 max-w-[270px] ml-auto [overflow-wrap:anywhere]">
              {contact.email && <div className="font-semibold text-slate-800">{contact.email}</div>}
              {contact.phone && <div>{contact.phone}</div>}
              {displayLocation && <div>{displayLocation}</div>}
              {contact.linkedin && <div>{contact.linkedin}</div>}
              {(contact.portfolio || contact.website) && <div>{contact.portfolio || contact.website}</div>}
            </div>
          }
        />
      </div>

      {summary && (
        <div className="mb-6 avoid-break">
          <p
            className="leading-[1.65] text-[#111111]"
            style={{ fontSize: fs.body }}
          >
            {summary}
          </p>
        </div>
      )}

      {experience.length > 0 && (
        <div className="mb-6">
          <SectionHeading color={headingColor} fontSize={fs.heading}>Experience</SectionHeading>
          <div className="space-y-[17px]">
            {experience.map((exp) => (
              <div key={exp.id} data-entry="true">
                <ResumeSplitRow
                  rightWidth="165px"
                  leftClassName="font-bold text-slate-900"
                  leftStyle={{ fontSize: fs.jobTitle }}
                  left={exp.jobTitle}
                  rightClassName="font-medium text-slate-600 text-right"
                  rightStyle={{ fontSize: fs.meta }}
                  right={formatDateRange(exp.startDate, exp.endDate, exp.currentlyWorking, ' – ')}
                />
                {exp.company && (
                  <div
                    className="font-semibold mt-0.5 no-justify"
                    style={{ color: companyColor, fontSize: fs.body }}
                  >
                    {exp.company}
                  </div>
                )}
                <div style={{ fontSize: fs.body }}>
                  <ResumeDescriptionBlock
                    text={exp.description}
                    preserveBlankLines={true}
                    markerClassName="text-[var(--swiss-bullet)]"
                    wrapperClassName="mt-2 space-y-1 text-[#111111]"
                    paragraphClassName="text-[#111111] mt-1 whitespace-pre-line leading-relaxed"
                  />
                  <ResumeDescriptionBlock
                    text={exp.achievements}
                    markerClassName="text-[var(--swiss-bullet)]"
                    wrapperClassName="mt-1 space-y-1 text-slate-600"
                    paragraphClassName="text-slate-600 mt-1 whitespace-pre-line leading-relaxed"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {education.length > 0 && (
        <div className="mb-6 no-justify">
          <SectionHeading color={headingColor} fontSize={fs.heading}>Education</SectionHeading>
          <div data-entry-list="education" className="space-y-2.5">
            {education.map((e) => {
              const institute = joinNonEmpty([e.institute], '');
              const meta = joinNonEmpty([e.endYear, formatEducationScore(e.score)], ' • ');
              return (
                <div key={e.id} data-entry="true" className="avoid-break">
                  <ResumeSplitRow
                    rightWidth="165px"
                    leftClassName="font-bold text-slate-900"
                    leftStyle={{ fontSize: fs.body }}
                    left={e.degree}
                    rightClassName="font-medium text-[#475569] text-right whitespace-nowrap"
                    rightStyle={{ fontSize: fs.meta }}
                    right={meta}
                  />
                  {institute && (
                    <div className="text-[#111111] mt-0.5" style={{ fontSize: fs.body }}>
                      {institute}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {skillNames.length > 0 && (
        <div className="mb-6 avoid-break no-justify">
          <SectionHeading color={headingColor} fontSize={fs.heading}>Skills</SectionHeading>
          <div className="flex flex-wrap gap-1.5">
            {skillNames.map((name, i) => (
              <span
                key={`${name}-${i}`}
                className="rounded bg-slate-100 px-2 py-[3px] leading-tight text-[#334155]"
                style={{ fontSize: fs.meta }}
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      )}

      {projects.length > 0 && (
        <div className="mb-6">
          <SectionHeading color={headingColor} fontSize={fs.heading}>Projects</SectionHeading>
          <div className="space-y-3">
            {projects.map((p) => (
              <div key={p.id} data-entry="true" className="avoid-break">
                <ResumeSplitRow
                  className="font-bold text-slate-900"
                  wrapRight
                  leftStyle={{ fontSize: fs.body }}
                  left={p.name}
                  rightClassName="font-medium text-right"
                  rightStyle={{ color: linkColor, fontSize: fs.meta }}
                  right={p.link}
                />
                {p.description && (
                  <p className="text-slate-600 mt-0.5 leading-relaxed" style={{ fontSize: fs.body }}>
                    {p.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {validCertifications.length > 0 && (
        <div className="mb-6 avoid-break">
          <SectionHeading color={headingColor} fontSize={fs.heading}>Certifications</SectionHeading>
          <div
            className="text-[#111111] space-y-1"
            style={{ ...BULLET_LIST_STYLE, fontSize: fs.body }}
          >
            {validCertifications.map((c) => (
              <ResumeBulletItem key={c.id} markerClassName="text-[var(--swiss-bullet)]">
                {joinNonEmpty([c.name ? `${c.name}${c.issuer ? ` (${c.issuer})` : ''}` : c.issuer, c.issueDate], ' • ')}
              </ResumeBulletItem>
            ))}
          </div>
        </div>
      )}

      {customSections.map((sec) => (
        <div key={sec.id} className="mb-5 avoid-break">
          <SectionHeading color={headingColor} fontSize={fs.heading}>{sec.title}</SectionHeading>
          {sec.items && sec.items.length > 0 ? (
            <div className="grid grid-cols-2 gap-1 text-slate-600" style={{ fontSize: fs.body }}>
              {sec.items.map((it) => (
                <div key={it.id}><span className="text-slate-800 font-semibold">{it.key}:</span> {it.value}</div>
              ))}
            </div>
          ) : (
            <p
              className="text-slate-600 whitespace-pre-line leading-relaxed"
              style={{ fontSize: fs.body }}
            >
              {sec.content}
            </p>
          )}
        </div>
      ))}
    </div>
  );
};
