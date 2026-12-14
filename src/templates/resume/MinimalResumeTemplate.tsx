import React from 'react';
import { DocumentData } from '../../types/document';
import { FONT_FAMILY_CSS_MAP } from '../../utils/fontClassMap';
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

/**
 * Swiss Minimalist — one accent colour (blue), strong black header rule,
 * clear heading hierarchy, ruled section titles, chip-style skills.
 */
const SectionHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-blue-700 pb-1.5 mb-3 border-b border-slate-200 no-justify">
    {children}
  </h2>
);

export const MinimalResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const { personal, contact, summary, experience, education, skills, projects, certifications, customSections, customization } = sanitizeDocumentTextFields(data);
  const displayLocation = formatResumeLocation(contact);
  const validCertifications = getValidCertifications(certifications);
  const skillNames = skills.map((s) => s.name).filter(Boolean);

  return (
    <div
      className="document-page-sheet p-10 font-jakarta text-slate-800 bg-white min-h-[1123px]"
      style={{
        fontFamily: FONT_FAMILY_CSS_MAP.jakarta,
        fontSize: customization.fontSize === 'sm' ? '12px' : customization.fontSize === 'lg' ? '15px' : '13px',
      }}
    >
      <ResumeHeaderTable
        style={{ borderBottom: '2px solid #0f172a', paddingBottom: '20px', marginBottom: '24px' }}
        left={
          <>
            <h1 className="text-[32px] leading-none font-extrabold tracking-tight text-slate-900 no-justify">
              {personal.fullName || 'Full Name'}
            </h1>
            <p className="text-[11px] font-semibold text-blue-700 mt-2.5 uppercase tracking-[0.14em] no-justify">
              {personal.professionalTitle || 'Software Engineer'}
            </p>
          </>
        }
        rightClassName="text-right text-[11px] leading-snug text-slate-600 space-y-1 no-justify"
        right={
          <>
            {contact.email && <div className="font-semibold text-slate-800">{contact.email}</div>}
            {contact.phone && <div>{contact.phone}</div>}
            {displayLocation && <div>{displayLocation}</div>}
            {contact.linkedin && <div>{contact.linkedin}</div>}
            {(contact.portfolio || contact.website) && <div>{contact.portfolio || contact.website}</div>}
          </>
        }
      />

      {summary && (
        <div className="mb-6 avoid-break">
          <p className="text-[12.5px] leading-[1.65] text-slate-700 text-left no-justify">{summary}</p>
        </div>
      )}

      {experience.length > 0 && (
        <div className="mb-6">
          <SectionHeading>Experience</SectionHeading>
          <div className="space-y-5">
            {experience.map((exp) => (
              <div key={exp.id} data-entry="true">
                <ResumeSplitRow
                  className="text-[13px]"
                  leftClassName="font-bold text-slate-900"
                  left={exp.jobTitle}
                  rightClassName="text-[11px] font-medium text-slate-500 text-right"
                  right={formatDateRange(exp.startDate, exp.endDate, exp.currentlyWorking, ' – ')}
                />
                {exp.company && (
                  <div className="text-[12px] font-semibold text-blue-700 mt-0.5 no-justify">{exp.company}</div>
                )}
                <ResumeDescriptionBlock
                  text={exp.description}
                  preserveBlankLines={true}
                  markerClassName="text-blue-700"
                  wrapperClassName="mt-2 space-y-1 text-[12px] text-slate-700"
                  paragraphClassName="text-[12px] text-slate-700 mt-1 whitespace-pre-line leading-relaxed"
                />
                <ResumeDescriptionBlock
                  text={exp.achievements}
                  markerClassName="text-blue-700"
                  wrapperClassName="mt-1 space-y-1 text-[12px] text-slate-600"
                  paragraphClassName="text-[12px] text-slate-600 mt-1 whitespace-pre-line"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {(education.length > 0 || skillNames.length > 0) && (
        <div className="grid grid-cols-[1.1fr_1fr] gap-10 mb-6 no-justify">
          {education.length > 0 && (
            <div className="avoid-break">
              <SectionHeading>Education</SectionHeading>
              <div data-entry-list="education" className="space-y-3">
                {education.map((e) => {
                  const institute = joinNonEmpty([e.institute], '');
                  const meta = joinNonEmpty([e.endYear, formatEducationScore(e.score)], ' • ');
                  return (
                    <div key={e.id} data-entry="true">
                      <div className="text-[12.5px] font-bold text-slate-900">{e.degree}</div>
                      {institute && <div className="text-[12px] text-slate-600 mt-0.5">{institute}</div>}
                      {meta && <div className="text-[11px] text-slate-400 mt-0.5 whitespace-nowrap">{meta}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {skillNames.length > 0 && (
            <div className="avoid-break no-justify">
              <SectionHeading>Skills</SectionHeading>
              <div className="flex flex-wrap gap-1.5">
                {skillNames.map((name, i) => (
                  <span
                    key={`${name}-${i}`}
                    className="rounded bg-slate-100 px-2 py-[3px] text-[11px] leading-tight text-slate-700"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {projects.length > 0 && (
        <div className="mb-6">
          <SectionHeading>Projects</SectionHeading>
          <div className="space-y-3">
            {projects.map((p) => (
              <div key={p.id} data-entry="true" className="avoid-break">
                <ResumeSplitRow
                  className="text-[12.5px] font-bold text-slate-900"
                  wrapRight
                  left={p.name}
                  rightClassName="text-[11px] text-blue-700 font-medium text-right"
                  right={p.link}
                />
                {p.description && <p className="text-[12px] text-slate-600 mt-0.5 leading-relaxed">{p.description}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {validCertifications.length > 0 && (
        <div className="mb-6 avoid-break">
          <SectionHeading>Certifications</SectionHeading>
          <div className="text-[12px] text-slate-700 space-y-1" style={BULLET_LIST_STYLE}>
            {validCertifications.map((c) => (
              <ResumeBulletItem key={c.id} markerClassName="text-blue-700">
                {joinNonEmpty([c.name ? `${c.name}${c.issuer ? ` (${c.issuer})` : ''}` : c.issuer, c.issueDate], ' • ')}
              </ResumeBulletItem>
            ))}
          </div>
        </div>
      )}

      {customSections.map((sec) => (
        <div key={sec.id} className="mb-5 avoid-break">
          <SectionHeading>{sec.title}</SectionHeading>
          {sec.items && sec.items.length > 0 ? (
            <div className="grid grid-cols-2 gap-1 text-[12px] text-slate-600">
              {sec.items.map((it) => (
                <div key={it.id}><span className="text-slate-800 font-semibold">{it.key}:</span> {it.value}</div>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-slate-600 whitespace-pre-line leading-relaxed">{sec.content}</p>
          )}
        </div>
      ))}
    </div>
  );
};
