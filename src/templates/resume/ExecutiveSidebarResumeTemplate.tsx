import React from 'react';
import { DocumentData } from '../../types/document';
import { getFontFamilyCss, getStaticFontClass } from '../../utils/fontClassMap';
import {
  formatDateRange,
  formatEducationScore,
  formatResumeLocation,
  getValidCertifications,
  joinNonEmpty,
  renderBreakableEmail,
  ResumeDescriptionBlock,
  ResumeSplitRow,
  sanitizeDocumentTextFields,
  sanitizeText,
} from './resumeTemplateUtils';
import { ResumePhotoFrame } from './ResumePhotoFrame';

const formatDisplayUrl = (url?: string): string => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = sanitizeText(url).trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
};

export const ExecutiveSidebarResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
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

  const sidebarBg = customization.primaryColor || '#0f1f3d';
  const fontClass = getStaticFontClass(customization.fontFamily, 'jakarta');
  const fontFamilyCss = getFontFamilyCss(customization.fontFamily, 'jakarta');
  const baseFontSize =
    customization.fontSize === 'sm'
      ? 'text-[12px]'
      : customization.fontSize === 'lg'
        ? 'text-[15px]'
        : 'text-[13px]';

  const displayLocation = formatResumeLocation(contact);
  const displayLinkedin = formatDisplayUrl(contact.linkedin);
  const displayWebsite = formatDisplayUrl(contact.portfolio || contact.website);
  const validCertifications = getValidCertifications(certifications);

  const hasContact = Boolean(
    contact.email || contact.phone || displayLocation || displayLinkedin || displayWebsite
  );

  return (
    <div
      className={`document-page-sheet min-h-[1123px] flex bg-white text-slate-800 ${fontClass} ${baseFontSize}`}
      style={{
        fontFamily: fontFamilyCss,
        background: `linear-gradient(to right, ${sidebarBg} 0px, ${sidebarBg} 270px, #ffffff 270px, #ffffff 100%)`,
      }}
    >
      {/* Left Sidebar (270px, dark navy full-bleed across all pages via container gradient) */}
      <div
        data-column="sidebar"
        className="w-[270px] shrink-0 p-7 pb-10 text-white no-justify"
      >
        <div data-page-viewport="true" data-col-viewport="sidebar">
          <div data-page-flow="true" data-col-flow="sidebar" className="space-y-5">
            {/* Circular Photo (140x140px) with 4px white ring */}
            <div className="flex justify-center avoid-break">
              <ResumePhotoFrame
                photo={personal.profilePhoto}
                fullName={personal.fullName}
                widthPx={140}
                heightPx={140}
                shape="circle"
                borderClassName="border-4 border-white shadow-md"
                placeholderTheme="dark"
              />
            </div>

            {/* Contact */}
            {hasContact && (
              <div className="avoid-break">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/95 border-b border-white/20 pb-1 mb-2.5">
                  Contact
                </h2>
                <div className="space-y-1.5 text-[11px] leading-snug text-slate-100">
                  {contact.email && <div>{renderBreakableEmail(contact.email)}</div>}
                  {contact.phone && <div>{contact.phone}</div>}
                  {displayLocation && <div>{displayLocation}</div>}
                  {displayLinkedin && <div className="break-words">{displayLinkedin}</div>}
                  {displayWebsite && <div className="break-words">{displayWebsite}</div>}
                </div>
              </div>
            )}

            {/* Skills */}
            {skills.length > 0 && (
              <div className="avoid-break">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/95 border-b border-white/20 pb-1 mb-2.5">
                  Skills
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {skills.map((sk) => (
                    <span
                      key={sk.id}
                      className="text-[11px] font-medium text-white bg-white/12 border border-white/20 px-2 py-0.5 rounded"
                    >
                      {sk.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Education */}
            {education.length > 0 && (
              <div>
                <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/95 border-b border-white/20 pb-1 mb-2.5">
                  Education
                </h2>
                <div data-entry-list="education" className="text-[11px]">
                  {education.map((edu) => {
                    const years = joinNonEmpty([edu.startYear, edu.endYear], ' – ');
                    const meta = joinNonEmpty([years, formatEducationScore(edu.score)], ' · ');
                    return (
                      <div key={edu.id} data-entry="true">
                        <div className="font-bold text-white leading-snug">{edu.degree}</div>
                        {edu.institute && (
                          <div className="text-slate-200 mt-0.5 leading-snug">{edu.institute}</div>
                        )}
                        {meta && <div className="text-slate-300 text-[10.5px] mt-0.5">{meta}</div>}
                        {edu.description && (
                          <p className="text-slate-300 text-[10.5px] mt-0.5 leading-snug">
                            {edu.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Main Column */}
      <div data-column="main" className="flex-1 min-w-0 p-7 pb-10">
        <div data-page-viewport="true" data-col-viewport="main">
          <div data-page-flow="true" data-col-flow="main">
            {/* Header */}
            <div
              data-header-block="true"
              className="border-b-2 pb-3 mb-4"
              style={{ borderColor: sidebarBg }}
            >
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 leading-tight">
                {personal.fullName || 'Full Name'}
              </h1>
              {personal.professionalTitle && (
                <p
                  className="text-xs font-bold uppercase tracking-[0.09em] mt-1.5 no-justify"
                  style={{ color: sidebarBg }}
                >
                  {personal.professionalTitle}
                </p>
              )}
            </div>

            {/* Profile */}
            {summary && (
              <div className="mb-4 avoid-break">
                <h2
                  className="text-xs font-bold uppercase tracking-[0.09em] border-b border-slate-200 pb-1 mb-2"
                  style={{ color: sidebarBg }}
                >
                  Profile
                </h2>
                <p className="text-xs leading-relaxed text-slate-700">{summary}</p>
              </div>
            )}

            {/* Experience */}
            {experience.length > 0 && (
              <div className="mb-4">
                <h2
                  className="text-xs font-bold uppercase tracking-[0.09em] border-b border-slate-200 pb-1 mb-2.5"
                  style={{ color: sidebarBg }}
                >
                  Experience
                </h2>
                <div className="space-y-3.5">
                  {experience.map((exp) => {
                    const companyLine = joinNonEmpty([exp.company, exp.location], ' · ');
                    return (
                      <div key={exp.id} data-entry="true">
                        <ResumeSplitRow
                          className="text-xs"
                          leftClassName="font-bold text-slate-900"
                          left={exp.jobTitle}
                          rightClassName="text-[11px] font-medium text-slate-500"
                          right={formatDateRange(
                            exp.startDate,
                            exp.endDate,
                            exp.currentlyWorking,
                            ' – '
                          )}
                        />
                        {companyLine && (
                          <div
                            className="text-xs font-semibold mt-0.5 no-justify"
                            style={{ color: sidebarBg }}
                          >
                            {companyLine}
                          </div>
                        )}
                        <ResumeDescriptionBlock
                          text={exp.description}
                          preserveBlankLines={true}
                          wrapperClassName="mt-1 space-y-1 text-xs text-slate-700"
                          paragraphClassName="text-xs text-slate-700 mt-1 whitespace-pre-line leading-relaxed"
                        />
                        {exp.achievements && (
                          <ResumeDescriptionBlock
                            text={exp.achievements}
                            wrapperClassName="mt-1 space-y-1 text-xs text-slate-700"
                            paragraphClassName="text-xs text-slate-700 mt-0.5 whitespace-pre-line leading-relaxed"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Projects */}
            {projects.length > 0 && (
              <div className="mb-4">
                <h2
                  className="text-xs font-bold uppercase tracking-[0.09em] border-b border-slate-200 pb-1 mb-2"
                  style={{ color: sidebarBg }}
                >
                  Projects
                </h2>
                <div className="space-y-2.5 text-xs">
                  {projects.map((proj) => {
                    const name = typeof proj.name === 'string' ? proj.name.trim() : '';
                    const link = formatDisplayUrl(proj.link);
                    const tech = typeof proj.technologies === 'string' ? proj.technologies.trim() : '';
                    const desc = typeof proj.description === 'string' ? proj.description.trim() : '';
                    if (!name && !link && !tech && !desc) return null;
                    return (
                      <div key={proj.id} data-entry="true" className="avoid-break">
                        {name && <div className="font-bold text-slate-900 no-justify">{name}</div>}
                        {(tech || link) && (
                          <div className="text-[11px] font-medium text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-1.5 no-justify">
                            {tech && <span>{tech}</span>}
                            {tech && link && <span className="text-slate-400">&middot;</span>}
                            {link && <span className="text-slate-500 font-mono">{link}</span>}
                          </div>
                        )}
                        {desc && <p className="text-slate-700 mt-0.5 leading-relaxed">{desc}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Certifications */}
            {validCertifications.length > 0 && (
              <div className="mb-3">
                <h2
                  className="text-xs font-bold uppercase tracking-[0.09em] border-b border-slate-200 pb-1 mb-2"
                  style={{ color: sidebarBg }}
                >
                  Certifications
                </h2>
                <div className="space-y-1.5 text-xs">
                  {validCertifications.map((cert) => (
                    <div key={cert.id} data-entry="true" className="avoid-break">
                      <ResumeSplitRow
                        leftClassName="text-slate-800"
                        left={
                          <>
                            <span className="font-bold text-slate-900">{cert.name}</span>
                            {cert.issuer ? (
                              <span className="text-slate-600"> · {cert.issuer}</span>
                            ) : null}
                          </>
                        }
                        rightClassName="text-[11px] text-slate-500 font-medium"
                        right={cert.issueDate}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Custom Sections */}
            {customSections.map((sec) => (
              <div key={sec.id} className="mb-3 avoid-break">
                <h2
                  className="text-xs font-bold uppercase tracking-[0.09em] border-b border-slate-200 pb-1 mb-1.5"
                  style={{ color: sidebarBg }}
                >
                  {sec.title}
                </h2>
                {sec.items && sec.items.length > 0 ? (
                  <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-700 no-justify">
                    {sec.items.map((it) => (
                      <div key={it.id}>
                        <span className="font-bold text-slate-900">{it.key}:</span> {it.value}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                    {sec.content}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
