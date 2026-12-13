import React from 'react';
import { DocumentData } from '../../types/document';
import { getFontFamilyCss, getStaticFontClass } from '../../utils/fontClassMap';
import {
  CONTACT_ROW_STYLE,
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

export const CleanHeaderPhotoResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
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

  const primary = customization.primaryColor || '#1e3a8a';
  const fontClass = getStaticFontClass(customization.fontFamily, 'inter');
  const fontFamilyCss = getFontFamilyCss(customization.fontFamily, 'inter');
  const baseFontSize =
    customization.fontSize === 'sm'
      ? 'text-[12px]'
      : customization.fontSize === 'lg'
        ? 'text-[15px]'
        : 'text-[13px]';

  const displayLocation = formatResumeLocation(contact);
  const validCertifications = getValidCertifications(certifications);
  const displayWebsite = formatDisplayUrl(contact.portfolio || contact.website);
  const displayLinkedin = formatDisplayUrl(contact.linkedin);

  const contactNodes: React.ReactNode[] = [];
  if (contact.email) contactNodes.push(renderBreakableEmail(contact.email));
  if (contact.phone) contactNodes.push(contact.phone);
  if (displayLocation) contactNodes.push(displayLocation);
  if (displayLinkedin) contactNodes.push(displayLinkedin);
  if (displayWebsite) contactNodes.push(displayWebsite);

  return (
    <div
      className={`document-page-sheet min-h-[1123px] pt-9 px-8 pb-10 bg-white text-slate-800 ${fontClass} ${baseFontSize}`}
      style={{ fontFamily: fontFamilyCss }}
    >
      {/* Header: Left name/title/contact, Right 112x132 rounded-square photo, full-width 2px primary bottom border */}
      <div
        data-header-block="true"
        className="border-b-2 pb-3 mb-3.5"
        style={{ borderColor: primary }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
            minHeight: '132px',
          }}
        >
          <tbody>
            <tr>
              <td
                style={{
                  verticalAlign: 'top',
                  paddingTop: '2px',
                  paddingRight: '20px',
                  wordBreak: 'normal',
                  overflowWrap: 'break-word',
                }}
              >
                <h1 className="text-[28px] font-extrabold tracking-tight text-slate-900 leading-tight">
                  {personal.fullName || 'Full Name'}
                </h1>
                {personal.professionalTitle && (
                  <p
                    className="text-xs font-bold uppercase tracking-[0.08em] mt-1.5 no-justify"
                    style={{ color: primary }}
                  >
                    {personal.professionalTitle}
                  </p>
                )}
                {contactNodes.length > 0 && (
                  <div
                    className="text-[11.5px] text-slate-600 mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 no-justify"
                    style={CONTACT_ROW_STYLE}
                  >
                    {contactNodes.map((node, idx) => (
                      <React.Fragment key={idx}>
                        {idx > 0 && (
                          <span className="text-slate-400 select-none" aria-hidden="true">
                            &middot;
                          </span>
                        )}
                        <span>{node}</span>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </td>
              <td
                style={{
                  width: '112px',
                  verticalAlign: 'top',
                  textAlign: 'right',
                }}
              >
                <ResumePhotoFrame
                  photo={personal.profilePhoto}
                  fullName={personal.fullName}
                  widthPx={112}
                  heightPx={132}
                  shape="rounded-rect"
                  borderClassName="border border-slate-200 shadow-2xs"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Professional Summary */}
      {summary && (
        <div className="mb-3 avoid-break">
          <h2
            className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-0.5 mb-1.5"
            style={{ color: primary }}
          >
            Professional Summary
          </h2>
          <p className="text-xs leading-relaxed text-slate-700">{summary}</p>
        </div>
      )}

      {/* Professional Experience */}
      {experience.length > 0 && (
        <div className="mb-3">
          <h2
            className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-0.5 mb-2"
            style={{ color: primary }}
          >
            Professional Experience
          </h2>
          <div className="space-y-2.5">
            {experience.map((exp) => {
              const companyLine = joinNonEmpty([exp.company, exp.location], ' · ');
              return (
                <div key={exp.id} data-entry="true">
                  <ResumeSplitRow
                    className="text-xs"
                    leftClassName="font-bold text-slate-900"
                    left={exp.jobTitle}
                    rightClassName="text-[11px] font-medium text-slate-500"
                    right={formatDateRange(exp.startDate, exp.endDate, exp.currentlyWorking, ' – ')}
                  />
                  {companyLine && (
                    <div className="text-xs font-semibold text-slate-600 mt-0.5 no-justify">
                      {companyLine}
                    </div>
                  )}
                  <ResumeDescriptionBlock
                    text={exp.description}
                    preserveBlankLines={true}
                    wrapperClassName="mt-1 space-y-0.5 text-xs text-slate-700"
                    paragraphClassName="text-xs text-slate-700 mt-1 whitespace-pre-line leading-relaxed"
                  />
                  {exp.achievements && (
                    <ResumeDescriptionBlock
                      text={exp.achievements}
                      wrapperClassName="mt-1 space-y-0.5 text-xs text-slate-700"
                      paragraphClassName="text-xs text-slate-700 mt-0.5 whitespace-pre-line leading-relaxed"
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
        <div className="mb-3">
          <h2
            className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-0.5 mb-1.5"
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
                  {subline && <div className="text-slate-600 mt-0.5 no-justify">{subline}</div>}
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

      {/* Skills */}
      {skills.length > 0 && (
        <div className="mb-3 avoid-break no-justify">
          <h2
            className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-0.5 mb-1.5"
            style={{ color: primary }}
          >
            Skills
          </h2>
          <div className="flex flex-wrap gap-1.5 no-justify">
            {skills.map((sk) => (
              <span
                key={sk.id}
                className="text-[11px] font-medium text-slate-800 bg-slate-50 border border-slate-200 px-2.5 py-0.5 rounded"
              >
                {sk.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Projects */}
      {projects.length > 0 && (
        <div className="mb-3">
          <h2
            className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-0.5 mb-1.5"
            style={{ color: primary }}
          >
            Projects
          </h2>
          <div className="space-y-2 text-xs">
            {projects.map((proj) => {
              const name = typeof proj.name === 'string' ? proj.name.trim() : '';
              const link = formatDisplayUrl(proj.link);
              const tech = typeof proj.technologies === 'string' ? proj.technologies.trim() : '';
              const desc = typeof proj.description === 'string' ? proj.description.trim() : '';
              if (!name && !link && !tech && !desc) return null;
              return (
                <div key={proj.id} data-entry="true" className="avoid-break">
                  <ResumeSplitRow
                    wrapRight
                    leftClassName="font-bold text-slate-900"
                    left={name}
                    rightClassName="text-[11px] text-slate-500 font-mono"
                    right={link}
                  />
                  {tech && (
                    <div className="text-[11px] font-medium text-slate-600 mt-0.5 no-justify">
                      <span className="font-semibold text-slate-700">Technologies:</span> {tech}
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
            className="text-xs font-bold uppercase tracking-[0.08em] border-b border-slate-200 pb-0.5 mb-1.5"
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
                      {cert.issuer ? <span className="text-slate-600"> · {cert.issuer}</span> : null}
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
            <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{sec.content}</p>
          )}
        </div>
      ))}
    </div>
  );
};
