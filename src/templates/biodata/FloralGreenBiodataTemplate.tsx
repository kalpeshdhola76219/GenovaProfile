import React from 'react';
import { DocumentData } from '../../types/document';
import { getBiodataSections } from './biodataFields';

export const FloralGreenBiodataTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const { personal, customSections, customization } = data;
  const primary = customization.primaryColor || '#064e3b';
  const accent = customization.accentColor || '#34d399';
  const sections = getBiodataSections(data);

  const personalItems = sections.personal.filter(
    (item) => item.key !== 'fullName' && item.key !== 'religion' && item.key !== 'caste' && item.key !== 'subCaste'
  );

  return (
    <div
      className="document-page-sheet p-8 font-jakarta text-stone-900 border-8 relative bg-[#fbfdfa]"
      style={{
        borderColor: `${primary}24`,
        fontSize: customization.fontSize === 'sm' ? '14px' : customization.fontSize === 'lg' ? '17px' : '15px',
      }}
    >
      <div className="absolute top-2 left-2 text-2xl opacity-70">🌿</div>
      <div className="absolute top-2 right-2 text-2xl opacity-70">🌿</div>
      <div className="absolute bottom-2 left-2 text-2xl opacity-70">🌿</div>
      <div className="absolute bottom-2 right-2 text-2xl opacity-70">🌿</div>

      <div className="text-center pb-4 border-b mb-6" style={{ borderColor: `${primary}38` }}>
        <span className="text-xs uppercase tracking-widest font-sans font-semibold" style={{ color: primary }}>Biodata For Marriage</span>
        <h1 className="text-3xl font-bold mt-1 font-playfair" style={{ color: primary }}>
          {personal.fullName || 'Rahul Sharma'}
        </h1>
        {(personal.religion || personal.caste) && (
          <p className="text-xs mt-1 font-sans" style={{ color: primary }}>
            {[personal.religion, personal.caste, personal.subCaste ? `(${personal.subCaste})` : null].filter(Boolean).join(' • ')}
          </p>
        )}
      </div>

      <div className="flex gap-6 mb-6 items-center">
        {customization.showPhoto !== false && personal.profilePhoto && (
          <div className="w-36 h-42 rounded-2xl overflow-hidden border-2 shadow-xs shrink-0 p-1 bg-white" style={{ borderColor: `${accent}88` }}>
            <img
              src={personal.profilePhoto}
              alt={personal.fullName}
              crossOrigin="anonymous"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top rounded-xl"
            />
          </div>
        )}
        {personalItems.length > 0 && (
          <div className="flex-1 bg-white/80 p-4 rounded-2xl border border-emerald-100">
            <h2 className="text-xs font-bold uppercase tracking-wider mb-2 font-playfair" style={{ color: primary }}>Personal Profile</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              {personalItems.map((item) => (
                <div key={item.key}>
                  <span className="font-semibold" style={{ color: primary }}>{item.label}:</span> {item.value}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {sections.astrology.length > 0 && (
        <div className="mb-5 avoid-break">
          <h2 className="text-xs font-bold uppercase tracking-wider border-b pb-1 mb-2 font-playfair" style={{ color: primary, borderColor: `${primary}38` }}>
            Astrology Details
          </h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs bg-white/80 p-3.5 rounded-2xl border border-emerald-100">
            {sections.astrology.map((item) => (
              <div key={item.key}>
                <span className="font-semibold" style={{ color: primary }}>{item.label}:</span> {item.value}
              </div>
            ))}
          </div>
        </div>
      )}

      {sections.careerEducation.length > 0 && (
        <div className="mb-5 avoid-break">
          <h2 className="text-xs font-bold uppercase tracking-wider border-b pb-1 mb-2 font-playfair" style={{ color: primary, borderColor: `${primary}38` }}>
            Education & Profession
          </h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {sections.careerEducation.map((item) => (
              <div key={item.key} className="p-2.5 rounded-xl bg-white border border-emerald-100">
                <span className="font-bold" style={{ color: primary }}>{item.label}:</span>{' '}
                <span className="text-stone-700">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sections.family.length > 0 && (
        <div className="mb-5 avoid-break">
          <h2 className="text-xs font-bold uppercase tracking-wider border-b pb-1 mb-2 font-playfair" style={{ color: primary, borderColor: `${primary}38` }}>
            Family Background
          </h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs bg-white/80 p-3.5 rounded-2xl border border-emerald-100">
            {sections.family.map((item) => (
              <div key={item.key}>
                <span className="font-semibold" style={{ color: primary }}>{item.label}:</span> {item.value}
              </div>
            ))}
          </div>
        </div>
      )}

      {sections.aboutAndInterests.length > 0 && (
        <div className="mb-4 avoid-break">
          <h2 className="text-xs font-bold uppercase tracking-wider border-b pb-1 mb-1 font-playfair" style={{ color: primary, borderColor: `${primary}38` }}>
            About & Lifestyle
          </h2>
          <div className="space-y-1 text-xs text-stone-800">
            {sections.aboutAndInterests.map((item) => (
              <div key={item.key}>
                <span className="font-semibold" style={{ color: primary }}>{item.label}:</span> {item.value}
              </div>
            ))}
          </div>
        </div>
      )}

      {sections.expectations.length > 0 && (
        <div className="mb-4 avoid-break">
          <h2 className="text-xs font-bold uppercase tracking-wider border-b pb-1 mb-1 font-playfair" style={{ color: primary, borderColor: `${primary}38` }}>
            Partner Expectations
          </h2>
          <div className="space-y-1 text-xs text-stone-800">
            {sections.expectations.map((item) => (
              <div key={item.key}>
                <span className="font-semibold" style={{ color: primary }}>{item.label}:</span> {item.value}
              </div>
            ))}
          </div>
        </div>
      )}

      {customSections && customSections.length > 0 && (
        <>
          {customSections.map((sec) => (
            <div key={sec.id} className="mb-3 avoid-break">
              <h2 className="text-xs font-bold uppercase tracking-wider border-b pb-1 mb-1 font-playfair" style={{ color: primary, borderColor: `${primary}38` }}>
                {sec.title}
              </h2>
              {sec.items ? (
                <div className="grid grid-cols-2 gap-2 text-xs bg-white p-2 rounded-xl">
                  {sec.items.map((i) => (
                    <div key={i.id}>
                      <span className="font-semibold text-stone-700">{i.key}:</span> {i.value}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-stone-700">{sec.content}</p>
              )}
            </div>
          ))}
        </>
      )}

      {personal.extraPhotos && personal.extraPhotos.length > 0 && (
        <div className="mb-5 avoid-break">
          <h2 className="text-xs font-bold uppercase tracking-wider border-b pb-1 mb-2 font-playfair" style={{ color: primary, borderColor: `${primary}38` }}>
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
                className="w-24 h-28 object-cover rounded border border-emerald-200"
              />
            ))}
          </div>
        </div>
      )}

      {sections.contact.length > 0 && (
        <div className="mt-5 pt-3 border-t text-center text-xs avoid-break font-sans" style={{ borderColor: `${primary}38`, color: primary }}>
          <div className="flex justify-center flex-wrap gap-4">
            {sections.contact.map((item) => (
              <span key={item.key}>
                <strong style={{ color: primary }}>{item.label}:</strong> {item.value}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
