import React from 'react';
import { DocumentData } from '../../types/document';
import {
  BIODATA_HEADER_LEFT_STYLE,
  BIODATA_HEADER_RIGHT_STYLE,
  BIODATA_HEADER_ROW_STYLE,
  BIODATA_LEFT_STYLE,
  BIODATA_RIGHT_STYLE,
  BIODATA_ROW_STYLE,
  getBiodataSections,
  sanitizeDocumentTextFields,
} from './biodataFields';

export const MinimalProfessionalBiodataTemplate: React.FC<{ data: DocumentData }> = ({ data: rawData }) => {
  const data = sanitizeDocumentTextFields(rawData);
  const { personal, customSections, customization } = data;
  const primary = customization.primaryColor || '#0f172a';
  const accent = customization.accentColor || '#475569';
  const sections = getBiodataSections(data);

  return (
    <div
      className="document-page-sheet p-8 font-jakarta text-slate-800 bg-white"
      style={{
        fontSize: customization.fontSize === 'sm' ? '13px' : customization.fontSize === 'lg' ? '16px' : '14px',
      }}
    >
      <div className="border-b-2 pb-4 mb-6" style={{ borderColor: primary }}>
        <div style={BIODATA_HEADER_ROW_STYLE}>
        <div style={BIODATA_HEADER_LEFT_STYLE}>
          <span
            className="text-[11px] font-bold tracking-widest uppercase text-blue-600"
            style={customization.colorsCustomized ? { color: primary } : undefined}
          >
            Matrimonial Profile
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight mt-0.5 font-matrimonial-heading" style={{ color: primary }}>
            {personal.fullName || 'Full Name'}
          </h1>
          {personal.professionalTitle && (
            <p className="text-sm font-semibold" style={{ color: accent }}>{personal.professionalTitle}</p>
          )}
        </div>
        {customization.showPhoto !== false && personal.profilePhoto && (
          <div style={{ ...BIODATA_HEADER_RIGHT_STYLE, width: '104px' }}>
            <img
              src={personal.profilePhoto}
              alt={personal.fullName}
              crossOrigin="anonymous"
              referrerPolicy="no-referrer"
              className="w-24 h-28 object-cover object-top rounded-lg shadow-sm border border-slate-200 inline-block"
            />
          </div>
        )}
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-5 space-y-4">
          {sections.personal.length > 0 && (
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider mb-2 border-b pb-1 font-matrimonial-heading" style={{ color: primary, borderColor: `${primary}28` }}>
                Personal Details
              </h2>
              <div className="space-y-1.5 text-xs">
                {sections.personal.map((item) => (
                  <div key={item.key} style={BIODATA_ROW_STYLE}>
                    <span className="text-slate-500" style={{ ...BIODATA_LEFT_STYLE, width: '44%' }}>{item.label}:</span>
                    <span className="font-semibold text-slate-900" style={{ ...BIODATA_RIGHT_STYLE, width: '56%' }}>{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sections.astrology.length > 0 && (
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider mb-2 border-b pb-1 font-matrimonial-heading" style={{ color: primary, borderColor: `${primary}28` }}>
                Horoscope Details
              </h2>
              <div className="space-y-1.5 text-xs">
                {sections.astrology.map((item) => (
                  <div key={item.key} style={BIODATA_ROW_STYLE}>
                    <span className="text-slate-500" style={{ ...BIODATA_LEFT_STYLE, width: '44%' }}>{item.label}:</span>
                    <span className="font-semibold text-slate-900" style={{ ...BIODATA_RIGHT_STYLE, width: '56%' }}>{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sections.contact.length > 0 && (
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider mb-2 border-b pb-1 font-matrimonial-heading" style={{ color: primary, borderColor: `${primary}28` }}>
                Contact & Address
              </h2>
              <div className="space-y-1.5 text-xs">
                {sections.contact.map((item) => (
                  <div key={item.key}>
                    <strong className="text-slate-700">{item.label}:</strong> {item.value}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="col-span-7 space-y-4">
          {sections.careerEducation.length > 0 && (
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider mb-2 border-b pb-1 font-matrimonial-heading" style={{ color: primary, borderColor: `${primary}28` }}>
                Education & Experience
              </h2>
              <div className="space-y-1.5 text-xs">
                {sections.careerEducation.map((item) => (
                  <div key={item.key}>
                    <strong className="text-slate-700">{item.label}:</strong> {item.value}
                  </div>
                ))}
              </div>
            </div>
          )}

          {sections.family.length > 0 && (
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider mb-2 border-b pb-1 font-matrimonial-heading" style={{ color: primary, borderColor: `${primary}28` }}>
                Family Details
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {sections.family.map((item) => (
                  <div key={item.key}>
                    <span className="text-slate-500">{item.label}:</span> {item.value}
                  </div>
                ))}
              </div>
            </div>
          )}

          {sections.aboutAndInterests.length > 0 && (
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider mb-2 border-b pb-1 font-matrimonial-heading" style={{ color: primary, borderColor: `${primary}28` }}>
                About & Lifestyle
              </h2>
              <div className="space-y-1 text-xs text-slate-700">
                {sections.aboutAndInterests.map((item) => (
                  <div key={item.key}>
                    <strong>{item.label}:</strong> {item.value}
                  </div>
                ))}
              </div>
            </div>
          )}

          {sections.expectations.length > 0 && (
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider mb-2 border-b pb-1 font-matrimonial-heading" style={{ color: primary, borderColor: `${primary}28` }}>
                Partner Preferences
              </h2>
              <div className="space-y-1 text-xs text-slate-700">
                {sections.expectations.map((item) => (
                  <div key={item.key}>
                    <strong>{item.label}:</strong> {item.value}
                  </div>
                ))}
              </div>
            </div>
          )}

          {customSections && customSections.length > 0 && (
            <>
              {customSections.map((sec) => (
                <div key={sec.id} className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <h2 className="text-xs font-bold uppercase tracking-wider mb-2 font-matrimonial-heading" style={{ color: primary }}>{sec.title}</h2>
                  {sec.items ? (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {sec.items.map((i) => (
                        <div key={i.id}>
                          <span className="text-slate-500">{i.key}:</span> {i.value}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-700">{sec.content}</p>
                  )}
                </div>
              ))}
            </>
          )}

          {personal.extraPhotos && personal.extraPhotos.length > 0 && (
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider mb-2 border-b pb-1 font-matrimonial-heading" style={{ color: primary, borderColor: `${primary}28` }}>
                Additional Photos
              </h2>
              <div className="flex gap-3">
                {personal.extraPhotos.map((photo, idx) => (
                  <img
                    key={idx}
                    src={photo}
                    alt={`Photo ${idx + 1}`}
                    crossOrigin="anonymous"
                    referrerPolicy="no-referrer"
                    className="w-20 h-24 object-cover rounded border border-slate-200"
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
