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

export const CreativePortraitResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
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

  const primary = customization.primaryColor || '#0f766e';
  const secondary = customization.secondaryColor || '#115e59';
  const accent = customization.accentColor || '#0d9488';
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

  const contactNodes: React.ReactNode[] = [];
  if (contact.email) contactNodes.push(renderBreakableEmail(contact.email));
  if (contact.phone) contactNodes.push(contact.phone);
  if (displayLocation) contactNodes.push(displayLocation);
  if (displayLinkedin) contactNodes.push(displayLinkedin);
  if (displayWebsite) contactNodes.push(displayWebsite);

  const renderSectionChip = (label: string) => (
    <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] mb-1.5 no-justify">
      <span
        className="inline-block px-3 py-0.5 rounded-full text-white"
        style={{ backgroundColor: primary }}
      >
        {label}
      </span>
    </h2>
  );

  return (
    <div
      data-full-bleed-header="true"
      className={`document-page-sheet min-h-[1123px] pb-10 bg-white text-slate-800 ${fontClass} ${baseFontSize}`}
      style={{ fontFamily: fontFamilyCss }}
    >
      {/* Full-width colored header band (196px high, fixed 222px total header height with 200x200 circular overlapping photo) */}
      <div
        data-header-block="true"
        style={{
          position: 'relative',
          width: '100%',
          height: '222px',
          minHeight: '222px',
          maxHeight: '222px',
          marginBottom: '6px',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            width: '100%',
            height: '196px',
            background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 62%, ${accent} 100%)`,
            padding: '36px 32px 18px 32px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              maxWidth: '492px',
              paddingRight: '16px',
              wordBreak: 'normal',
              overflowWrap: 'break-word',
            }}
          >
            <h1 className="text-[28px] font-extrabold tracking-tight text-white leading-tight">
              {personal.fullName || 'Full Name'}
            </h1>
            {personal.professionalTitle && (
              <p className="text-sm font-semibold text-teal-100 mt-1.5 no-justify leading-snug">
                {personal.professionalTitle}
              </p>
            )}
            {contactNodes.length > 0 && (
              <div
                className="text-[11.5px] text-white/90 mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 no-justify"
                style={CONTACT_ROW_STYLE}
              >
                {contactNodes.map((node, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && (
                      <span className="text-white/50 select-none" aria-hidden="true">
                        &middot;
                      </span>
                    )}
                    <span>{node}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Circular 200x200px photo with 6px white border and soft shadow overlapping bottom edge of band */}
        <div
          style={{
            position: 'absolute',
            right: '32px',
            top: '22px',
            zIndex: 2,
          }}
        >
          <ResumePhotoFrame
            photo={personal.profilePhoto}
            fullName={personal.fullName}
            widthPx={200}
            heightPx={200}
            shape="circle"
            borderClassName="border-[6px] border-white shadow-lg"
          />
        </div>
      </div>

      {/* Profile */}
      {summary && (
        <div className="px-8 mb-2 avoid-break">
          {renderSectionChip('Profile')}
          <p className="text-xs leading-relaxed text-slate-700">{summary}</p>
        </div>
      )}

      {/* Experience */}
      {experience.length > 0 && (
        <div className="px-8 mb-2">
          {renderSectionChip('Experience')}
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
                      style={{ color: primary }}
                    >
                      {companyLine}
                    </div>
                  )}
                  <ResumeDescriptionBlock
                    text={exp.description}
                    preserveBlankLines={true}
                    wrapperClassName="mt-0.5 space-y-0.5 text-xs text-slate-700"
                    paragraphClassName="text-xs text-slate-700 mt-0.5 whitespace-pre-line leading-relaxed"
                  />
                  {exp.achievements && (
                    <ResumeDescriptionBlock
                      text={exp.achievements}
                      wrapperClassName="mt-0.5 space-y-0.5 text-xs text-slate-700"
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
        <div className="px-8 mb-2.5">
          {renderSectionChip('Education')}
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
        <div className="px-8 mb-2.5 avoid-break no-justify">
          {renderSectionChip('Skills')}
          <div className="flex flex-wrap gap-1.5 no-justify">
            {skills.map((sk) => (
              <span
                key={sk.id}
                className="text-[11px] font-medium text-slate-800 bg-slate-50 border border-slate-200 px-2.5 py-0.5 rounded-full"
              >
                {sk.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Projects */}
      {projects.length > 0 && (
        <div className="px-8 mb-2.5">
          {renderSectionChip('Projects')}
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
                    <div
                      className="text-[11px] font-semibold mt-0.5 no-justify"
                      style={{ color: primary }}
                    >
                      {tech}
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
        <div className="px-8 mb-2.5">
          {renderSectionChip('Certifications')}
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
        <div key={sec.id} className="px-8 mb-3 avoid-break">
          {renderSectionChip(sec.title)}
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
  );
};
