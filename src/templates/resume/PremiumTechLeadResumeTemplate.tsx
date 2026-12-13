import React from 'react';
import { DocumentData } from '../../types/document';
import { getStaticFontClass, getFontFamilyCss, FONT_FAMILY_CSS_MAP } from '../../utils/fontClassMap';
import {
  formatDateRange,
  formatEducationScore,
  formatResumeLocation,
  getValidCertifications,
  joinNonEmpty,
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

export const PremiumTechLeadResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const {
    personal,
    contact,
    summary,
    experience = [],
    education = [],
    skills = [],
    projects = [],
    certifications = [],
    customSections = [],
    customization,
  } = sanitizeDocumentTextFields(data);
  const validCertifications = getValidCertifications(certifications);

  const fontClass = getStaticFontClass(customization.fontFamily, 'jakarta');
  const fontFamilyCss = getFontFamilyCss(customization.fontFamily, 'jakarta');
  const baseFontSize =
    customization.fontSize === 'sm' ? 'text-[12px]' : customization.fontSize === 'lg' ? 'text-[14.5px]' : 'text-[13px]';

  return (
    <div
      className={`document-page-sheet p-9 bg-white text-slate-900 min-h-[1123px] shadow-sm ${baseFontSize}`}
      style={{ fontFamily: FONT_FAMILY_CSS_MAP.jakarta }}
    >
      {/* Header */}
      <ResumeHeaderTable
        className="pb-5 mb-5 border-b-2 border-slate-900"
        left={
          <>
            <h1 className={`text-3xl font-black uppercase tracking-tight text-slate-950 ${fontClass}`} style={{ fontFamily: fontFamilyCss }}>
              {personal.fullName || 'ENGINEERING ARCHITECT'}
            </h1>
            <p className="text-sm font-semibold text-indigo-900 font-mono mt-0.5 no-justify">
              {personal.professionalTitle || 'Staff Software Engineer & Distributed Systems Lead'}
            </p>
          </>
        }
        rightClassName="text-right text-xs font-mono text-slate-600 space-y-0.5 no-justify"
        right={
          <>
            {contact.email && <div>{contact.email}</div>}
            {contact.phone && <div>{contact.phone}</div>}
            {(contact.portfolio || contact.website || contact.github) && (
              <div className="text-indigo-600 font-semibold">{contact.portfolio || contact.website || contact.github}</div>
            )}
            {contact.linkedin && <div>{contact.linkedin}</div>}
            {formatResumeLocation(contact) && (
              <div>{formatResumeLocation(contact)}</div>
            )}
          </>
        }
      />

      {/* Summary */}
      {summary && (
        <div className="mb-5 avoid-break bg-slate-50 p-3.5 rounded border border-slate-200">
          <p className="text-xs text-slate-800 leading-relaxed">{summary}</p>
        </div>
      )}

      {/* Skills */}
      {skills && skills.length > 0 && (
        <div className="mb-5 avoid-break no-justify">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 font-mono">
            // Core Technical Proficiencies & Infrastructure
          </h2>
          <div className="flex flex-wrap gap-1.5 font-mono text-xs no-justify">
            {skills.map((s) => (
              <span
                key={s.id}
                className="px-2 py-0.5 bg-indigo-50 text-indigo-900 border border-indigo-200 rounded font-medium"
              >
                {s.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Experience */}
      {experience && experience.length > 0 && (
        <div className="mb-5">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3 pb-1 border-b border-slate-200 font-mono">
            // Engineering Experience & Architectural Impact
          </h2>
          <div className="space-y-4">
            {experience.map((exp) => (
              <div key={exp.id} data-entry="true">
                <ResumeSplitRow
                  leftClassName="font-bold text-sm text-slate-950"
                  left={
                    <>
                      {exp.jobTitle}
                      {exp.jobTitle && exp.company ? <> <span className="font-normal text-slate-400">@</span> </> : ''}
                      {exp.company && <span className="text-indigo-900 font-semibold">{exp.company}</span>}
                    </>
                  }
                  rightClassName="text-xs font-mono text-slate-500"
                  right={formatDateRange(exp.startDate, exp.endDate, exp.currentlyWorking, ' – ')}
                />
                <ResumeDescriptionBlock
                  text={exp.description}
                  preserveBlankLines={true}
                  wrapperClassName="mt-1 space-y-1 text-xs text-slate-700"
                  markerClassName="text-slate-400"
                  paragraphClassName="text-xs text-slate-700 mt-1 whitespace-pre-line leading-relaxed"
                />
                {exp.achievements && (
                  <div className="text-xs text-slate-800 mt-1 pl-3 border-l-2 border-indigo-400 whitespace-pre-line leading-relaxed">
                    <ResumeDescriptionBlock
                      text={exp.achievements}
                      wrapperClassName="space-y-1 text-xs text-slate-800"
                      markerClassName="text-indigo-400"
                      paragraphClassName="text-xs text-slate-800 whitespace-pre-line leading-relaxed"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Projects */}
      {projects && projects.length > 0 && (
        <div className="mb-5">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5 pb-1 border-b border-slate-200 font-mono">
            // Key Systems & Open Source Projects
          </h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            {projects.map((p) => {
              const name = typeof p.name === 'string' ? p.name.trim() : '';
              const displayLink = formatDisplayUrl(p.link);
              const technologies = typeof p.technologies === 'string' ? p.technologies.trim() : '';
              const description = typeof p.description === 'string' ? p.description.trim() : '';

              if (!name && !displayLink && !technologies && !description) return null;

              return (
                <div key={p.id} data-entry="true" className="p-2.5 rounded bg-slate-50 border border-slate-200 avoid-break">
                  {name && <div className="font-bold text-slate-900 font-mono">{name}</div>}
                  {displayLink && (
                    <div
                      className="text-[10px] text-slate-500 mt-0.5 no-justify"
                      style={{ whiteSpace: 'nowrap', overflow: 'visible' }}
                    >
                      {displayLink}
                    </div>
                  )}
                  {technologies && (
                    <div className="text-[11px] text-indigo-700 font-mono mt-0.5">
                      <span className="font-semibold">Technologies:</span> {technologies}
                    </div>
                  )}
                  {description && <p className="text-slate-600 text-[11.5px] mt-1">{description}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Education & Certifications */}
      {(education.length > 0 || validCertifications.length > 0) && (
        <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-6 mb-5 no-justify">
          {education.length > 0 && (
            <div className="avoid-break">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 font-mono">
                // Education
              </h2>
              <div data-entry-list="education" className="text-xs">
                {education.map((e) => {
                  const subline = joinNonEmpty([e.institute, e.endYear, formatEducationScore(e.score)], ' • ');
                  return (
                    <div key={e.id} data-entry="true">
                      <div className="font-bold text-slate-900">{e.degree}</div>
                      {subline && <div className="text-slate-500">{subline}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {validCertifications.length > 0 && (
            <div className="avoid-break">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 font-mono">
                // Cloud & Security Accreditations
              </h2>
              <div className="space-y-1.5 text-xs">
                {validCertifications.map((c) => (
                  <div key={c.id} data-entry="true">
                    <strong className="text-slate-900">{c.name}</strong>
                    {joinNonEmpty([c.issuer, c.issueDate], ' • ') && (
                      <div className="text-slate-500 text-[11px]">
                        {joinNonEmpty([c.issuer, c.issueDate], ' • ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Custom Sections */}
      {customSections && customSections.length > 0 && (
        <div className="space-y-4 mb-2">
          {customSections.map((sec) => (
            <div key={sec.id} className="avoid-break">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 pb-1 border-b border-slate-200 font-mono">
                // {sec.title ? sec.title.toUpperCase() : 'ADDITIONAL DETAILS'}
              </h2>
              {sec.items && sec.items.length > 0 ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  {sec.items.map((i) => (
                    <div key={i.id} className="py-0.5 border-b border-slate-100 font-mono">
                      <ResumeSplitRow
                        wrapRight
                        leftClassName="text-slate-500 text-[11px]"
                        left={`${i.key}:`}
                        rightClassName="font-medium text-slate-900"
                        right={i.value}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                sec.content && <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{sec.content}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
