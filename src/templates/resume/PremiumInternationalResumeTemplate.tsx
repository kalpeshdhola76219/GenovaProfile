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

export const PremiumInternationalResumeTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const { personal, contact, summary, experience = [], education = [], skills = [], projects = [], certifications = [], customSections = [], customization } = sanitizeDocumentTextFields(data);
  const validCertifications = getValidCertifications(certifications);
  const primary = customization.primaryColor || '#1e3a8a';
  const fontClass = getStaticFontClass(customization.fontFamily, 'jakarta');
  const fontFamilyCss = getFontFamilyCss(customization.fontFamily, 'jakarta');
  const baseFontSize = customization.fontSize === 'sm' ? 'text-[12px]' : customization.fontSize === 'lg' ? 'text-[15px]' : 'text-[13px]';

  const displayFullName = personal.fullName || '';
  const displayTitle = personal.professionalTitle || '';
  const displayEmail = contact.email || '';
  const displayPhone = contact.phone || '';
  const displayLocation = formatResumeLocation(contact);
  const displayLinkedin = contact.linkedin || '';
  const displaySummary = summary || '';

  return (
    <div
      className={`document-page-sheet min-h-[1123px] bg-white text-slate-800 shadow-sm flex flex-col ${baseFontSize}`}
      style={{
        fontFamily: FONT_FAMILY_CSS_MAP.jakarta,
        background: 'linear-gradient(to right, #f8fafc 0%, #f8fafc 33.333333%, #ffffff 33.333333%, #ffffff 100%)',
      }}
    >
      {/* Header Banner */}
      <div data-header-block="true" className="p-8 text-white" style={{ backgroundColor: primary }}>
        <ResumeHeaderTable
          verticalAlign="middle"
          left={
            <>
              <h1 className={`text-2xl font-extrabold uppercase tracking-[0.025em] text-white ${fontClass}`} style={{ fontFamily: fontFamilyCss }}>
                {displayFullName || 'FULL NAME'}
              </h1>
              {displayTitle && (
                <p className="text-xs font-semibold text-blue-100 uppercase tracking-[0.04em] mt-0.5 no-justify">
                  {displayTitle}
                </p>
              )}
            </>
          }
          rightClassName="text-right text-xs text-blue-100 space-y-1 no-justify"
          right={
            <>
              {displayEmail && <div>✉ {displayEmail}</div>}
              {displayPhone && <div>✆ {displayPhone}</div>}
              {displayLocation && <div>📍 {displayLocation}</div>}
              {displayLinkedin && <div>🔗 {displayLinkedin}</div>}
              {(contact.portfolio || contact.website) && <div>🌐 {contact.portfolio || contact.website}</div>}
            </>
          }
        />
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-12 flex-1">
        {/* Left Sidebar (4 cols) */}
        <div data-column="sidebar" className="col-span-4 bg-slate-50 p-6 border-r border-slate-200 no-justify">
          <div data-page-viewport="true" data-col-viewport="sidebar">
            <div data-page-flow="true" data-col-flow="sidebar" className="space-y-6">
              {skills.length > 0 && (
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-2.5">
                Core Competencies
              </h2>
              <div className="space-y-1.5 text-xs">
                {skills.map((s) => (
                  <ResumeSplitRow
                    key={s.id}
                    wrapRight
                    leftClassName="font-medium text-slate-700"
                    left={s.name}
                    rightClassName="text-[10px] text-slate-400 capitalize"
                    right={s.level || 'Expert'}
                    rightWidth="68px"
                  />
                ))}
              </div>
            </div>
          )}

          {education.length > 0 && (
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-2.5">
                Education & Degrees
              </h2>
              <div data-entry-list="education" className="text-xs">
                {education.map((e) => {
                  const metaLine = joinNonEmpty([e.endYear, formatEducationScore(e.score)], ' • ');
                  return (
                    <div key={e.id} data-entry="true">
                      <div className="font-bold text-slate-900">{e.degree}</div>
                      {e.institute && <div className="text-slate-600">{e.institute}</div>}
                      {metaLine && <div className="text-[11px] text-slate-400">{metaLine}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {validCertifications.length > 0 && (
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-2.5">
                Accreditations
              </h2>
              <div className="space-y-2 text-xs">
                {validCertifications.map((c) => (
                  <div key={c.id} data-entry="true">
                    <div className="font-semibold text-slate-900">{c.name}</div>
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
          </div>
        </div>

        {/* Right Main Content (8 cols) */}
        <div data-column="main" className="col-span-8 p-7">
          <div data-page-viewport="true" data-col-viewport="main">
            <div data-page-flow="true" data-col-flow="main" className="space-y-6">
          {displaySummary && (
            <div className="avoid-break">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1 mb-2">
                Executive Profile
              </h2>
              <p className="text-xs text-slate-700 leading-relaxed">{displaySummary}</p>
            </div>
          )}

          {experience.length > 0 && (
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1 mb-3">
                Professional Experience
              </h2>
              <div className="space-y-4">
                {experience.map((exp) => {
                  const hasBody = Boolean(
                    (typeof exp.description === 'string' && exp.description.trim()) ||
                      (typeof exp.achievements === 'string' && exp.achievements.trim())
                  );
                  return (
                    <div
                      key={exp.id}
                      data-entry="true"
                      data-entry-accent-rail="true"
                      className="relative"
                      style={{ '--entry-rail-color': primary } as React.CSSProperties}
                    >
                      <div
                        data-entry-rail-seg="header"
                        className={`relative pl-[18px]${hasBody ? ' pb-1' : ''}`}
                      >
                        <ResumeSplitRow
                          leftClassName="font-bold text-sm text-slate-900"
                          left={exp.jobTitle}
                          rightClassName="text-xs text-slate-500 font-medium"
                          right={formatDateRange(exp.startDate, exp.endDate, exp.currentlyWorking, ' – ')}
                        />
                        {joinNonEmpty([exp.company, exp.location], ' • ') && (
                          <div className="text-xs font-semibold text-slate-600">
                            {joinNonEmpty([exp.company, exp.location], ' • ')}
                          </div>
                        )}
                      </div>
                      <ResumeDescriptionBlock
                        text={exp.description}
                        preserveBlankLines={true}
                        wrapperClassName={`space-y-1 text-xs text-slate-700${exp.achievements ? ' pb-1' : ''}`}
                        itemClassName="leading-relaxed relative pl-[18px]"
                        markerClassName="text-slate-400"
                        paragraphClassName="text-xs text-slate-700 whitespace-pre-line leading-relaxed relative pl-[18px]"
                      />
                      {exp.achievements && (
                        <ResumeDescriptionBlock
                          text={exp.achievements}
                          wrapperClassName="space-y-1 text-xs text-slate-800"
                          itemClassName="leading-relaxed relative pl-[18px]"
                          markerClassName="text-slate-500"
                          paragraphClassName="text-xs text-slate-800 whitespace-pre-line leading-relaxed relative pl-[18px]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {projects.length > 0 && (
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1 mb-3">
                Key Initiatives & Projects
              </h2>
              <div className="space-y-2.5 text-xs">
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
                          rightClassName="font-normal text-slate-500 text-[11px]"
                          rightStyle={{ whiteSpace: 'nowrap', overflow: 'visible' }}
                          right={displayLink || undefined}
                        />
                      )}
                      {technologies && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-semibold">Technologies:</span> {technologies}
                        </div>
                      )}
                      {description && <p className="text-slate-600 mt-0.5">{description}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {customSections.length > 0 && (
            <div className="space-y-4">
              {customSections.map((sec) => (
                <div key={sec.id} className="avoid-break">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1 mb-2">
                    {sec.title}
                  </h2>
                  {sec.items && sec.items.length > 0 ? (
                    <div className="grid grid-cols-2 gap-1 text-xs text-slate-700">
                      {sec.items.map((it) => (
                        <div key={it.id}>
                          <span className="font-semibold">{it.key}:</span> {it.value}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{sec.content}</p>
                  )}
                </div>
              ))}
            </div>
          )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
