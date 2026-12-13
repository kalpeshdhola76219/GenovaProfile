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

function splitFirstAndLastName(rawName?: string): { firstPart: string; lastPart: string } {
  const cleaned = (rawName || '').trim() || 'Full Name';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstPart: '', lastPart: cleaned };
  }
  return {
    firstPart: parts.slice(0, -1).join(' '),
    lastPart: parts[parts.length - 1],
  };
}

export const EuroCVResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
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

  const primary = customization.primaryColor || '#0f172a';
  const accent = customization.accentColor || '#0284c7';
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

  const coreSkills = skills.filter((s) => s.category !== 'language');
  const languageSkills = skills.filter((s) => s.category === 'language');
  const motherTongue = typeof personal.motherTongue === 'string' ? personal.motherTongue.trim() : '';
  const dob = typeof personal.dateOfBirth === 'string' ? personal.dateOfBirth.trim() : '';

  const { firstPart, lastPart } = splitFirstAndLastName(personal.fullName);

  const hasPersonalDetails = Boolean(
    contact.email ||
      contact.phone ||
      displayLocation ||
      displayLinkedin ||
      displayWebsite ||
      dob
  );

  return (
    <div
      className={`document-page-sheet min-h-[1123px] flex bg-white text-slate-800 ${fontClass} ${baseFontSize}`}
      style={{
        fontFamily: fontFamilyCss,
        background:
          'linear-gradient(to right, #f1f5f9 0px, #f1f5f9 249px, #cbd5e1 249px, #cbd5e1 250px, #ffffff 250px, #ffffff 100%)',
      }}
    >
      {/* Left Sidebar (250px, #f1f5f9 full-bleed across all pages via container gradient) */}
      <div
        data-column="sidebar"
        className="w-[250px] shrink-0 p-7 pb-10 text-slate-800 no-justify"
      >
        <div data-page-viewport="true" data-col-viewport="sidebar">
          <div data-page-flow="true" data-col-flow="sidebar" className="space-y-5">
            {/* Passport-style Vertical Photo (150x200px) */}
            <div className="flex justify-center avoid-break">
              <ResumePhotoFrame
                photo={personal.profilePhoto}
                fullName={personal.fullName}
                widthPx={150}
                heightPx={200}
                shape="rect"
                borderClassName="border border-slate-300 bg-white shadow-2xs"
              />
            </div>

            {/* Personal Details */}
            {hasPersonalDetails && (
              <div className="avoid-break">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-900 border-b border-slate-300 pb-1 mb-2.5">
                  Personal Details
                </h2>
                <div className="space-y-2 text-[11px] leading-snug text-slate-700">
                  {contact.email && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Email
                      </div>
                      <div className="text-slate-800">{renderBreakableEmail(contact.email)}</div>
                    </div>
                  )}
                  {contact.phone && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Phone
                      </div>
                      <div className="text-slate-800">{contact.phone}</div>
                    </div>
                  )}
                  {displayLocation && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Location
                      </div>
                      <div className="text-slate-800">{displayLocation}</div>
                    </div>
                  )}
                  {dob && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Date of Birth
                      </div>
                      <div className="text-slate-800">{dob}</div>
                    </div>
                  )}
                  {displayLinkedin && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        LinkedIn
                      </div>
                      <div className="text-slate-800 break-words">{displayLinkedin}</div>
                    </div>
                  )}
                  {displayWebsite && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Portfolio
                      </div>
                      <div className="text-slate-800 break-words">{displayWebsite}</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Skills */}
            {coreSkills.length > 0 && (
              <div className="avoid-break">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-900 border-b border-slate-300 pb-1 mb-2.5">
                  Skills
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {coreSkills.map((sk) => (
                    <span
                      key={sk.id}
                      className="text-[11px] font-medium text-slate-800 bg-white border border-slate-200/90 px-2 py-0.5 rounded"
                    >
                      {sk.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Languages */}
            {(languageSkills.length > 0 || motherTongue) && (
              <div className="avoid-break">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-900 border-b border-slate-300 pb-1 mb-2">
                  Languages
                </h2>
                <div className="space-y-1 text-[11px] text-slate-700">
                  {motherTongue && languageSkills.length === 0 && (
                    <div className="font-medium text-slate-800">{motherTongue}</div>
                  )}
                  {languageSkills.map((lang) => (
                    <div key={lang.id} className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-slate-800">{lang.name}</span>
                      {lang.level && (
                        <span className="text-[10px] text-slate-500 capitalize">
                          {lang.level}
                        </span>
                      )}
                    </div>
                  ))}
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
              style={{ borderColor: primary }}
            >
              <h1 className="text-[28px] tracking-tight leading-tight text-slate-900">
                {firstPart ? (
                  <>
                    <span className="font-light text-slate-700">{firstPart} </span>
                    <span className="font-extrabold text-slate-950">{lastPart}</span>
                  </>
                ) : (
                  <span className="font-extrabold text-slate-950">{lastPart}</span>
                )}
              </h1>
              {personal.professionalTitle && (
                <p
                  className="text-xs font-bold uppercase tracking-[0.08em] mt-1 no-justify"
                  style={{ color: accent }}
                >
                  {personal.professionalTitle}
                </p>
              )}
            </div>

            {/* Profile */}
            {summary && (
              <div className="mb-4 avoid-break">
                <h2
                  className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-1 mb-2"
                  style={{ color: primary }}
                >
                  Profile
                </h2>
                <p className="text-xs leading-relaxed text-slate-700">{summary}</p>
              </div>
            )}

            {/* Work Experience on thin vertical timeline rail */}
            {experience.length > 0 && (
              <div className="mb-4">
                <h2
                  className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-1 mb-2.5"
                  style={{ color: primary }}
                >
                  Work Experience
                </h2>
                <div className="space-y-3.5">
                  {experience.map((exp) => {
                    const hasBody = Boolean(
                      (typeof exp.description === 'string' && exp.description.trim()) ||
                        (typeof exp.achievements === 'string' && exp.achievements.trim())
                    );
                    const companyLine = joinNonEmpty([exp.company, exp.location], ' · ');
                    return (
                      <div
                        key={exp.id}
                        data-entry="true"
                        data-entry-accent-rail="true"
                        className="relative"
                        style={{ '--entry-rail-color': '#cbd5e1' } as React.CSSProperties}
                      >
                        <div
                          data-entry-rail-seg="header"
                          className={`relative pl-[16px]${hasBody ? ' pb-1' : ''}`}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              left: '-2.5px',
                              top: '4px',
                              width: '7px',
                              height: '7px',
                              borderRadius: '9999px',
                              backgroundColor: accent,
                              display: 'block',
                            }}
                          />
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
                              style={{ color: accent }}
                            >
                              {companyLine}
                            </div>
                          )}
                        </div>
                        <ResumeDescriptionBlock
                          text={exp.description}
                          preserveBlankLines={true}
                          wrapperClassName={`space-y-1 text-xs text-slate-700${exp.achievements ? ' pb-1' : ''}`}
                          itemClassName="leading-relaxed relative pl-[16px]"
                          markerClassName="text-slate-400"
                          paragraphClassName="text-xs text-slate-700 whitespace-pre-line leading-relaxed relative pl-[16px]"
                        />
                        {exp.achievements && (
                          <ResumeDescriptionBlock
                            text={exp.achievements}
                            wrapperClassName="space-y-1 text-xs text-slate-700"
                            itemClassName="leading-relaxed relative pl-[16px]"
                            markerClassName="text-slate-400"
                            paragraphClassName="text-xs text-slate-700 whitespace-pre-line leading-relaxed relative pl-[16px]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Education */}
            {education.length > 0 && (
              <div className="mb-4">
                <h2
                  className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-1 mb-2"
                  style={{ color: primary }}
                >
                  Education
                </h2>
                <div data-entry-list="education" className="text-xs">
                  {education.map((edu) => {
                    const years = joinNonEmpty([edu.startYear, edu.endYear], ' – ');
                    const subline = joinNonEmpty(
                      [edu.institute, edu.location, formatEducationScore(edu.score)],
                      ' · '
                    );
                    return (
                      <div key={edu.id} data-entry="true">
                        <ResumeSplitRow
                          leftClassName="font-bold text-slate-900"
                          left={edu.degree}
                          rightClassName="text-[11px] font-medium text-slate-500"
                          right={years}
                        />
                        {subline && (
                          <div className="text-slate-600 mt-0.5 no-justify">{subline}</div>
                        )}
                        {edu.description && (
                          <p className="text-slate-600 text-[11.5px] mt-0.5 leading-relaxed">
                            {edu.description}
                          </p>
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
                  className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-1 mb-2"
                  style={{ color: primary }}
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
                  className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-1 mb-2"
                  style={{ color: primary }}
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
                  className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-1 mb-1.5"
                  style={{ color: primary }}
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
