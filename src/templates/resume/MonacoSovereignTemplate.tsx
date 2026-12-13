import React from 'react';
import { DocumentData } from '../../types/document';
import { FONT_FAMILY_CSS_MAP } from '../../utils/fontClassMap';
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
} from './resumeTemplateUtils';

export const MonacoSovereignTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const { personal, contact, summary, experience, education, skills, projects, certifications, customSections, customization, executiveMetrics, showExecutiveMetrics } = sanitizeDocumentTextFields(data);
  const displayLocation = formatResumeLocation(contact, ' • ');
  const validCertifications = getValidCertifications(certifications);
  const primary = customization.primaryColor || '#0a0a0c'; // Sovereign Obsidian
  const gold = customization.accentColor || '#c5a059'; // Monaco Champagne Gold

  // Executive Scorecard Metrics (user editable with Monaco Sovereign defaults)
  const metricsToDisplay =
    executiveMetrics && executiveMetrics.length > 0
      ? executiveMetrics
      : [
          { id: 'm1', value: '12+', label: 'Years Experience' },
          { id: 'm2', value: '$180M+', label: 'Portfolio Managed' },
          { id: 'm3', value: '18', label: 'Global Markets' },
          { id: 'm4', value: '99.99%', label: 'Delivery Rigor' },
        ];

  return (
    <div
      className="document-page-sheet min-h-[1123px] p-10 font-jakarta text-slate-800 bg-[#fdfdfd] relative"
      style={{
        fontFamily: FONT_FAMILY_CSS_MAP.jakarta,
        fontSize: customization.fontSize === 'sm' ? '12px' : customization.fontSize === 'lg' ? '15px' : '13px',
      }}
    >
      <div data-header-block="true">
        {/* Top Luxury Gold Accent Hairline */}
        <div className="h-1 w-full bg-gradient-to-r from-transparent via-[#c5a059] to-transparent mb-6"></div>

      {/* Hero Header */}
      <ResumeHeaderTable
        className="border-b border-slate-200/80 pb-6 mb-6"
        left={
          <>
            <span className="text-[10px] uppercase tracking-[0.06em] font-extrabold block mb-1" style={{ color: gold }}>
              Global Leadership Dossier
            </span>
            <h1 className="text-3xl font-black tracking-tight uppercase font-cinzel" style={{ color: primary, fontFamily: FONT_FAMILY_CSS_MAP.cinzel }}>
              {personal.fullName || 'ALEXANDER STERLING'}
            </h1>
            {personal.professionalTitle && (
              <p className="text-xs font-semibold text-slate-600 mt-1 tracking-[0.02em] font-playfair italic text-sm no-justify" style={{ fontFamily: FONT_FAMILY_CSS_MAP.playfair }}>
                {personal.professionalTitle}
              </p>
            )}
          </>
        }
        rightClassName="text-right text-xs text-slate-500 space-y-1 font-sans no-justify"
        right={
          <>
            {contact.email && <div className="font-medium text-slate-800">{contact.email}</div>}
            {contact.phone && <div>{contact.phone}</div>}
            {displayLocation && <div>{displayLocation}</div>}
            {contact.linkedin && <div className="text-[#c5a059] font-medium">{contact.linkedin}</div>}
            {(contact.portfolio || contact.website) && <div className="text-[#c5a059]">{contact.portfolio || contact.website}</div>}
          </>
        }
      />

      {/* Executive Scorecard Metric Strip */}
      {showExecutiveMetrics !== false && metricsToDisplay.length > 0 && (
        <div
          className={`grid ${
            metricsToDisplay.length === 1
              ? 'grid-cols-1'
              : metricsToDisplay.length === 2
              ? 'grid-cols-2'
              : metricsToDisplay.length === 3
              ? 'grid-cols-3'
              : 'grid-cols-4'
          } gap-3 bg-slate-900 text-white rounded-xl p-4 mb-6 shadow-sm avoid-break`}
        >
          {metricsToDisplay.map((metric, idx) => (
            <div
              key={metric.id || idx}
              className={`text-center px-2 ${idx < metricsToDisplay.length - 1 ? 'border-r border-slate-800' : ''}`}
            >
              <div className="text-lg font-black tracking-tight" style={{ color: gold }}>{metric.value}</div>
              <div className="text-[9px] uppercase tracking-wider text-slate-400 mt-0.5 leading-tight">{metric.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Executive Summary */}
      {summary && (
        <div className="mb-6 avoid-break bg-amber-50/30 border-l-2 p-4 rounded-r-xl" style={{ borderColor: gold }}>
          <h2 className="text-[10px] font-black uppercase tracking-[0.2em] mb-1.5 font-sans" style={{ color: gold }}>
            Executive Summary
          </h2>
          <p className="text-xs leading-relaxed text-slate-700 text-justify">{summary}</p>
        </div>
      )}
      </div>

      {/* Main Two-Column Structure */}
      <div className="grid grid-cols-12 gap-8">
        {/* Left Main Experience Column (8 cols) */}
        <div data-column="main" className="col-span-8">
          <div data-page-viewport="true" data-col-viewport="main">
            <div data-page-flow="true" data-col-flow="main" className="space-y-6">
          {experience.length > 0 && (
            <div>
              <h2 className="text-xs font-black uppercase tracking-[0.18em] border-b border-slate-200 pb-1.5 mb-3" style={{ color: primary }}>
                <ResumeSplitRow
                  left="Executive Experience"
                  right={<span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: gold }} />}
                  rightWidth="16px"
                  verticalAlign="middle"
                />
              </h2>
              <div className="space-y-4">
                {experience.map((exp) => (
                  <div key={exp.id} data-entry="true" className="relative pl-3 border-l border-slate-200">
                    <ResumeSplitRow
                      leftClassName="font-extrabold text-slate-900 text-xs"
                      left={exp.jobTitle}
                      rightClassName="text-[10px] font-semibold text-slate-400 font-mono"
                      right={formatDateRange(exp.startDate, exp.endDate, exp.currentlyWorking, ' – ')}
                    />
                    {joinNonEmpty([exp.company, exp.location], ' • ') && (
                      <div className="text-xs font-semibold mb-1" style={{ color: gold }}>
                        {joinNonEmpty([exp.company, exp.location], ' • ')}
                      </div>
                    )}
                    <ResumeDescriptionBlock
                      text={exp.description}
                      preserveBlankLines={true}
                      wrapperClassName="mt-1 space-y-1 text-xs text-slate-700"
                      markerClassName="text-slate-400"
                      paragraphClassName="text-xs text-slate-700 mt-1 whitespace-pre-line leading-relaxed"
                    />
                    {exp.achievements && (
                      <div className="text-xs text-slate-700 mt-1.5 bg-slate-50 p-2 rounded-lg border border-slate-100 font-medium">
                        <ResumeDescriptionBlock
                          text={exp.achievements}
                          wrapperClassName="space-y-1 text-xs text-slate-700"
                          markerClassName="text-slate-500"
                          paragraphClassName="text-xs text-slate-700 whitespace-pre-line leading-relaxed"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Strategic Projects / Engagements */}
          {projects.length > 0 && (
            <div>
              <h2 className="text-xs font-black uppercase tracking-[0.18em] border-b border-slate-200 pb-1.5 mb-3" style={{ color: primary }}>
                <ResumeSplitRow
                  left="Key Engagements & Board Advisory"
                  right={<span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: gold }} />}
                  rightWidth="16px"
                  verticalAlign="middle"
                />
              </h2>
              <div className="space-y-3">
                {projects.map((p) => (
                  <div key={p.id} data-entry="true" className="text-xs avoid-break">
                    <ResumeSplitRow
                      className="font-bold text-slate-900"
                      wrapRight
                      left={p.name}
                      rightStyle={{ color: gold }}
                      rightClassName="font-normal text-[11px]"
                      right={p.link}
                    />
                    {p.technologies && <div className="text-[10px] text-slate-400 italic">Domain: {p.technologies}</div>}
                    <p className="text-slate-600 mt-0.5">{p.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
            </div>
          </div>
        </div>

        {/* Right Sidebar Column (4 cols) */}
        <div data-column="sidebar" className="col-span-4 no-justify">
          <div data-page-viewport="true" data-col-viewport="sidebar">
            <div data-page-flow="true" data-col-flow="sidebar" className="space-y-6">
              {skills.length > 0 && (
                <div className="avoid-break">
                  <h2 className="text-xs font-black uppercase tracking-[0.18em] border-b border-slate-200 pb-1.5 mb-3" style={{ color: primary }}>
                    Strategic Toolkit
                  </h2>
                  <div className="flex flex-wrap gap-1.5 no-justify">
                    {skills.map((s) => (
                      <span
                        key={s.id}
                        className="text-[10px] bg-slate-100 text-slate-800 border border-slate-200/80 px-2.5 py-1 rounded-md font-semibold"
                      >
                        {s.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {education.length > 0 && (
                <div>
                  <h2 className="text-xs font-black uppercase tracking-[0.18em] border-b border-slate-200 pb-1.5 mb-3" style={{ color: primary }}>
                    Academic Pedigree
                  </h2>
              <div data-entry-list="education" className="text-xs">
                {education.map((e) => {
                  const metaLine = joinNonEmpty([e.endYear, formatEducationScore(e.score)], ' • ');
                  return (
                    <div key={e.id} data-entry="true" className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      <div className="font-bold text-slate-900">{e.degree}</div>
                      {e.institute && <div className="text-slate-600 text-[11px]">{e.institute}</div>}
                      {metaLine && <div className="text-slate-400 text-[10px] font-mono mt-0.5">{metaLine}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {validCertifications.length > 0 && (
            <div>
              <h2 className="text-xs font-black uppercase tracking-[0.18em] border-b border-slate-200 pb-1.5 mb-3" style={{ color: primary }}>
                Credentials
              </h2>
              <div className="space-y-1.5 text-xs text-slate-700">
                {validCertifications.map((c) => (
                  <div key={c.id} data-entry="true" className="text-[11px]">
                    <span className="font-bold text-slate-900">{c.name}</span>
                    {(c.issuer || c.issueDate) && (
                      <span className="text-slate-500 block text-[10px]">
                        {c.issuer}{c.issuer && c.issueDate ? ' ' : ''}{c.issueDate ? `(${c.issueDate})` : ''}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {customSections.map((sec) => (
            <div key={sec.id} className="avoid-break">
              <h2 className="text-xs font-black uppercase tracking-[0.18em] border-b border-slate-200 pb-1.5 mb-2" style={{ color: primary }}>
                {sec.title}
              </h2>
              {sec.items && sec.items.length > 0 ? (
                <div className="space-y-1 text-[11px]">
                  {sec.items.map((it) => (
                    <div key={it.id}>
                      <ResumeSplitRow
                        wrapRight
                        leftClassName="text-slate-500 font-medium"
                        left={`${it.key}:`}
                        rightClassName="text-slate-800 font-semibold"
                        right={it.value}
                        rightWidth="52%"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-600 whitespace-pre-line leading-relaxed">{sec.content}</p>
              )}
            </div>
          ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
