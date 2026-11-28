import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { DocumentData } from '../../types/document';
import { getStaticFontClass } from '../../utils/fontClassMap';
import { GaneshaVector, ToranArchPattern } from './decorativeAssets';
import { User, Phone, Mail, MapPin, Heart } from 'lucide-react';
import {
  BIODATA_HEADER_LEFT_STYLE,
  BIODATA_HEADER_RIGHT_STYLE,
  BIODATA_HEADER_ROW_STYLE,
  MAX_ADDITIONAL_FAMILY_MEMBERS,
  applyBiodataLimitsForRender,
  calculateAge,
  sanitizeDocumentTextFields,
} from './biodataFields';

type CompactLevel = 0 | 1 | 2 | 3 | 4 | 5;

const QR_QUIET_ZONE = 2;

export const RoyalVedicQRTemplate: React.FC<{ data: DocumentData }> = ({ data: rawData }) => {
  const data = applyBiodataLimitsForRender(sanitizeDocumentTextFields(rawData));
  const { personal, contact, education, experience, family, marriage, customization } = data;
  const bgCream = '#fffcf7';
  const deepMaroon = customization.primaryColor || '#6b1111';
  const saffron = customization.secondaryColor || '#b45309';
  const gold = customization.accentColor || '#c29b38';
  const fontClass = getStaticFontClass(customization.fontFamily, 'cormorant');
  const baseFontSize =
    customization.fontSize === 'sm' ? 'text-[11.5px]' : customization.fontSize === 'lg' ? 'text-[13.5px]' : 'text-[12.5px]';

  const resolvedAge = (personal.age || '').trim() || calculateAge(personal.dateOfBirth);
  // Display personal.gender strictly as entered; never default to "Other"; hide row if empty
  const resolvedGender = typeof personal.gender === 'string' ? personal.gender.trim() : '';

  // Personal Details (3-column grid -> 4 compact rows instead of 6, placed before Kundali)
  const personalItems: { label: string; value: string }[] = [
    { label: 'Gender', value: resolvedGender },
    { label: 'Age', value: resolvedAge },
    { label: 'Date of Birth', value: (personal.dateOfBirth || '').trim() },
    { label: 'Height', value: (personal.height || '').trim() },
    { label: 'Weight', value: (personal.weight || '').trim() },
    { label: 'Complexion', value: (personal.complexion || '').trim() },
    { label: 'Blood Group', value: (personal.bloodGroup || '').trim() },
    { label: 'Marital Status', value: (personal.maritalStatus || '').trim() },
    { label: 'Diet', value: (personal.diet || '').trim() },
    { label: 'Religion', value: (personal.religion || '').trim() },
    { label: 'Caste', value: (personal.caste || '').trim() },
    { label: 'Sub-Caste', value: (personal.subCaste || '').trim() },
    { label: 'Mother Tongue', value: (personal.motherTongue || '').trim() },
  ].filter((item) => item.value !== '');

  // Kundali keeps strictly astrological details
  const kundaliItems: { label: string; value: string }[] = [
    { label: 'Time of Birth', value: (personal.timeOfBirth || '').trim() },
    { label: 'Place of Birth', value: (personal.placeOfBirth || '').trim() },
    { label: 'Rashi / Moon Sign', value: (personal.rashi || '').trim() },
    { label: 'Nakshatra', value: (personal.nakshatra || '').trim() },
    { label: 'Gotra', value: (personal.gotra || '').trim() },
    { label: 'Manglik Status', value: (personal.manglik || '').trim() },
  ].filter((item) => item.value !== '');

  const hobbiesValue = (marriage.hobbies || '').trim();

  // Clean filtered Education and Career lists
  const validEducation = useMemo(
    () =>
      (Array.isArray(education) ? education : []).filter(
        (edu) => edu && (edu.degree?.trim() || edu.institute?.trim() || edu.endYear?.trim() || edu.score?.trim())
      ),
    [education]
  );

  const validExperience = useMemo(
    () =>
      (Array.isArray(experience) ? experience : []).filter(
        (exp) => exp && (exp.jobTitle?.trim() || exp.company?.trim() || exp.location?.trim() || exp.achievements?.trim())
      ),
    [experience]
  );

  const primaryCareer = validExperience[0];

  // Header subtitle = job title (+ " at " company if both exist) ONLY — never dangling " at "
  const subtitleJobTitle = (personal.professionalTitle || primaryCareer?.jobTitle || personal.occupation || '').trim();
  const subtitleCompany = (personal.companyName || primaryCareer?.company || '').trim();
  const headerSubtitle = subtitleJobTitle
    ? subtitleCompany
      ? `${subtitleJobTitle} at ${subtitleCompany}`
      : subtitleJobTitle
    : subtitleCompany;

  const companyName = (personal.companyName || '').trim();
  const workLocation = (personal.workLocation || '').trim();
  const annualIncome = (personal.annualIncome || '').trim();
  const hasEducationBlock = validEducation.length > 0 || Boolean((personal.education || '').trim());
  const hasCareerBlock =
    validExperience.length > 0 ||
    Boolean((personal.occupation || '').trim()) ||
    Boolean((personal.professionalTitle || '').trim()) ||
    Boolean(companyName) ||
    Boolean(workLocation) ||
    Boolean(annualIncome);

  const validAdditionalFamilyMembers = useMemo(
    () =>
      (Array.isArray(family.additionalMembers) ? family.additionalMembers : [])
        .slice(0, MAX_ADDITIONAL_FAMILY_MEMBERS)
        .map((member) => {
          if (!member) return null;
          const label = (member.relation || '').trim();
          if (!label) return null;
          const name = (member.name || '').trim();
          const occ = (member.occupation || '').trim();
          const value = name ? (occ ? `${name} (${occ})` : name) : '';
          return { id: member.id, label, value };
        })
        .filter((item): item is { id: string; label: string; value: string } => item !== null),
    [family.additionalMembers]
  );

  const hasFamilySection = Boolean(
    family.fatherName?.trim() ||
      family.fatherOccupation?.trim() ||
      family.motherName?.trim() ||
      family.motherOccupation?.trim() ||
      family.brothersCount?.trim() ||
      family.sistersCount?.trim() ||
      family.nativePlace?.trim() ||
      family.familyType?.trim() ||
      family.familyStatus?.trim() ||
      validAdditionalFamilyMembers.length > 0
  );

  const hasProfileExpectations = Boolean(
    marriage.aboutMe?.trim() || hobbiesValue || marriage.partnerExpectations?.trim()
  );

  // Real scannable WhatsApp QR code generated synchronously from contact.phone
  const rawPhone = rawData?.contact?.phone || '';
  const whatsappUrl = useMemo(() => {
    const digits = rawPhone.replace(/\D/g, '');
    if (!digits) return '';
    const waDigits = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${waDigits}`;
  }, [rawPhone]);

  const qrMatrix = useMemo(() => {
    if (!whatsappUrl) return null;
    try {
      const qr = QRCode.create(whatsappUrl, { errorCorrectionLevel: 'Q' });
      const size = qr.modules.size;
      const cells: { x: number; y: number }[] = [];
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          if (qr.modules.get(row, col)) {
            cells.push({ x: col, y: row });
          }
        }
      }
      return { size, cells };
    } catch {
      return null;
    }
  }, [whatsappUrl]);

  // 5-step auto-compaction on bodyRef (measured synchronously in useLayoutEffect + after document.fonts.ready)
  // Step 0: default (mb-5, gap-y-1.5, photo w-32 h-44, default font, Kundali 2-col)
  // Step 1: section gap mb-5 -> mb-3
  // Step 2: row spacing smaller + photo w-28 h-40
  // Step 3: base font -1px (min 10.5px)
  // Step 4: base font -2px (min 10.5px)
  // Step 5: merge Kundali into a single compact 3-column grid
  const bodyRef = useRef<HTMLDivElement>(null);
  const [compactLevel, setCompactLevel] = useState<CompactLevel>(0);

  const contentSignature = useMemo(
    () =>
      JSON.stringify([
        personalItems,
        kundaliItems,
        validEducation,
        validExperience,
        personal.education || '',
        personal.occupation || '',
        personal.professionalTitle || '',
        personal.companyName || '',
        workLocation,
        annualIncome,
        family,
        marriage.aboutMe || '',
        hobbiesValue,
        marriage.partnerExpectations || '',
        contact,
        personal.profilePhoto || '',
        customization.showPhoto !== false,
        customization.fontFamily || '',
        customization.fontSize || '',
      ]),
    [
      personalItems,
      kundaliItems,
      validEducation,
      validExperience,
      personal.education,
      personal.occupation,
      personal.professionalTitle,
      personal.companyName,
      workLocation,
      annualIncome,
      family,
      marriage.aboutMe,
      hobbiesValue,
      marriage.partnerExpectations,
      contact,
      personal.profilePhoto,
      customization.showPhoto,
      customization.fontFamily,
      customization.fontSize,
    ]
  );

  const lastSignatureRef = useRef(contentSignature);

  useLayoutEffect(() => {
    if (lastSignatureRef.current !== contentSignature) {
      lastSignatureRef.current = contentSignature;
      if (compactLevel !== 0) {
        setCompactLevel(0);
        return;
      }
    }

    const el = bodyRef.current;
    if (!el || el.clientHeight <= 0) return;

    if (el.scrollHeight > el.clientHeight + 1 && compactLevel < 5) {
      setCompactLevel((prev) => (prev < 5 ? ((prev + 1) as CompactLevel) : prev));
    }
  }, [contentSignature, compactLevel]);

  useEffect(() => {
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;

    const checkOverflow = () => {
      if (cancelled) return;
      const el = bodyRef.current;
      if (!el || el.clientHeight <= 0) return;
      if (el.scrollHeight > el.clientHeight + 1) {
        setCompactLevel((prev) => (prev < 5 ? ((prev + 1) as CompactLevel) : prev));
      }
    };

    const scheduleRecheck = () => {
      if (cancelled) return;
      raf1 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        raf2 = window.requestAnimationFrame(checkOverflow);
      });
    };

    const fontsReady =
      typeof document !== 'undefined' && document.fonts && document.fonts.ready
        ? document.fonts.ready
        : Promise.resolve();

    fontsReady.then(scheduleRecheck).catch(scheduleRecheck);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && bodyRef.current) {
      observer = new ResizeObserver(checkOverflow);
      observer.observe(bodyRef.current);
    }

    return () => {
      cancelled = true;
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (observer) observer.disconnect();
    };
  }, [contentSignature]);

  const defaultBodyPx = customization.fontSize === 'sm' ? 11.5 : customization.fontSize === 'lg' ? 13 : 12;
  const bodyFontPx =
    compactLevel <= 2
      ? defaultBodyPx
      : compactLevel === 3
        ? Math.max(10.5, defaultBodyPx - 1)
        : Math.max(10.5, defaultBodyPx - 2);
  const bodyFontSize = `${bodyFontPx}px`;
  const noteFontSize = `${Math.max(10.5, bodyFontPx - 0.5)}px`;

  const sectionMarginClass =
    compactLevel === 0 ? 'mb-5' : compactLevel <= 2 ? 'mb-3' : compactLevel === 3 ? 'mb-2.5' : 'mb-2';
  const headingMarginClass =
    compactLevel >= 4 ? 'pb-0.5 mb-1' : compactLevel >= 2 ? 'pb-0.5 mb-1.5' : 'pb-1 mb-2';
  const headingTextClass =
    compactLevel >= 4
      ? 'text-[13px] font-extrabold uppercase tracking-wider font-serif'
      : 'text-sm font-extrabold uppercase tracking-wider font-serif';
  const gridGapYClass = compactLevel >= 2 ? 'gap-y-0.5' : 'gap-y-1.5';
  const cardPaddingClass = compactLevel >= 4 ? 'px-2 py-1' : compactLevel >= 2 ? 'px-2 py-1.5' : 'p-2';
  const boxPaddingClass = compactLevel >= 4 ? 'px-2 py-1' : compactLevel >= 2 ? 'px-2.5 py-1.5' : 'p-2.5';
  const paragraphLeadingClass = compactLevel >= 2 ? 'leading-snug' : 'leading-relaxed';

  const photoSizeClass = compactLevel >= 2 ? 'w-28 h-40' : 'w-32 h-44';
  const photoColWidth = compactLevel >= 2 ? '120px' : '136px';
  const useCompactKundali = compactLevel >= 5;

  const qrTotalSize = qrMatrix ? qrMatrix.size + QR_QUIET_ZONE * 2 : 0;
  const qrCenter = qrTotalSize / 2;

  return (
    <div
      className={`document-page-sheet relative shadow-md flex flex-col overflow-hidden text-slate-800 font-jakarta ${baseFontSize} ${fontClass}`}
      style={{
        boxSizing: 'border-box',
        width: '210mm',
        minHeight: '297mm',
        height: '297mm',
        maxWidth: '210mm',
        backgroundColor: bgCream,
        padding: '6mm 8mm',
      }}
    >
      {/* Strict flex column inside border frame: [header shrink-0] [body flex-1 min-h-0 overflow-hidden] [contact+QR footer shrink-0] */}
      <div
        className="w-full flex-1 min-h-0 flex flex-col justify-start relative px-4 py-3 rounded-lg"
        style={{
          border: `2px solid ${gold}`,
          outline: `1px solid ${deepMaroon}33`,
          outlineOffset: '-5px',
          backgroundColor: '#fffdfa',
        }}
      >
        <div className="absolute top-1 left-1 w-6 h-6 border-t-2 border-l-2 pointer-events-none" style={{ borderColor: deepMaroon }} />
        <div className="absolute top-1 right-1 w-6 h-6 border-t-2 border-r-2 pointer-events-none" style={{ borderColor: deepMaroon }} />
        <div className="absolute bottom-1 left-1 w-6 h-6 border-b-2 border-l-2 pointer-events-none" style={{ borderColor: deepMaroon }} />
        <div className="absolute bottom-1 right-1 w-6 h-6 border-b-2 border-r-2 pointer-events-none" style={{ borderColor: deepMaroon }} />

        {/* HEADER BLOCK (shrink-0): Ornament Header + Name/Subtitle/Photo */}
        <div className="shrink-0">
          {/* Ornament Header */}
          <div className="relative text-center pb-1 border-b" style={{ borderColor: `${gold}55` }}>
            <div className="w-full flex justify-center opacity-85">
              <ToranArchPattern color={gold} />
            </div>
            <div className="flex items-center justify-center gap-2.5 -mt-0.5">
              <GaneshaVector size={32} color={deepMaroon} variant="maroon" />
              <div>
                <p
                  className="text-lg sm:text-xl font-black tracking-[0.18em] uppercase font-serif leading-tight"
                  style={{ color: deepMaroon }}
                >
                  ॥ श्री गणेशाय नमः ॥
                </p>
                <div className="flex items-center justify-center gap-2">
                  <span className="w-8 h-px" style={{ backgroundColor: gold }} />
                  <span className="text-[10px] uppercase tracking-widest font-bold font-serif" style={{ color: saffron }}>
                    शुभ विवाह Shubh Vivah Biodata
                  </span>
                  <span className="w-8 h-px" style={{ backgroundColor: gold }} />
                </div>
              </div>
            </div>
          </div>

          {/* Name, Subtitle & Photo Header (tight spacing directly below ornament header) */}
          <div className="mt-1 mb-1.5 px-1.5" style={{ overflow: 'visible' }}>
            <div style={{ ...BIODATA_HEADER_ROW_STYLE, overflow: 'visible' }}>
              <div
                style={{
                  ...BIODATA_HEADER_LEFT_STYLE,
                  verticalAlign: 'middle',
                  overflow: 'visible',
                  wordBreak: 'break-word',
                }}
              >
                <div
                  className="inline-block px-2.5 py-0.5 rounded-sm text-[10px] uppercase font-bold tracking-wider mb-1"
                  style={{ backgroundColor: `${deepMaroon}12`, color: deepMaroon }}
                >
                  {[
                    personal.caste?.trim() || personal.religion?.trim(),
                    personal.gotra?.trim() ? `Gotra: ${personal.gotra.trim()}` : 'Matrimonial Profile',
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </div>
                <h1
                  className="text-2xl sm:text-3xl font-black font-serif tracking-wide leading-tight"
                  style={{
                    color: deepMaroon,
                    overflow: 'visible',
                    wordBreak: 'break-word',
                    overflowWrap: 'break-word',
                  }}
                >
                  {personal.fullName || 'Candidate Name'}
                </h1>
                {headerSubtitle && (
                  <p
                    className="text-sm font-semibold mt-0.5 leading-snug"
                    style={{
                      color: saffron,
                      overflow: 'visible',
                      wordBreak: 'break-word',
                      overflowWrap: 'break-word',
                    }}
                  >
                    {headerSubtitle}
                  </p>
                )}
              </div>
              {customization.showPhoto !== false && (
                <div style={{ ...BIODATA_HEADER_RIGHT_STYLE, verticalAlign: 'middle', width: photoColWidth }}>
                  {personal.profilePhoto ? (
                    <div
                      className={`${photoSizeClass} rounded-md p-1 shadow-md relative overflow-hidden inline-block`}
                      style={{
                        backgroundColor: '#fff',
                        border: `2px solid ${gold}`,
                        outline: `1px solid ${deepMaroon}40`,
                      }}
                    >
                      <img
                        src={personal.profilePhoto}
                        alt={personal.fullName}
                        crossOrigin="anonymous"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top rounded-sm"
                      />
                    </div>
                  ) : (
                    <div
                      className={`${photoSizeClass} rounded-md inline-flex flex-col items-center justify-center text-slate-400 bg-amber-50/60`}
                      style={{ border: `1.5px dashed ${gold}` }}
                    >
                      <User size={36} className="opacity-60 mb-1" style={{ color: deepMaroon }} />
                      <span className="text-[10px] font-serif uppercase tracking-wider text-slate-500">Photo</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* BODY BLOCK (flex-1 min-h-0 overflow-hidden): auto-compacts across 5 steps so content fits strictly above contact footer */}
        <div
          ref={bodyRef}
          data-compact-level={compactLevel}
          className="flex-1 min-h-0 overflow-hidden px-1"
        >
          {/* Personal Details (3 columns -> 4 compact rows) */}
          {personalItems.length > 0 && (
            <div className={`avoid-break ${sectionMarginClass}`}>
              <div className={`flex items-center gap-2 ${headingMarginClass} border-b`} style={{ borderColor: `${gold}66` }}>
                <span className="w-1.5 h-1.5 rotate-45 shrink-0" style={{ backgroundColor: deepMaroon }} />
                <h2 className={headingTextClass} style={{ color: deepMaroon }}>
                  Personal Details (व्यक्तिगत विवरण)
                </h2>
              </div>
              <div className={`grid grid-cols-3 gap-x-3 ${gridGapYClass}`} style={{ fontSize: bodyFontSize }}>
                {personalItems.map((item, idx) => (
                  <div key={idx} className="flex items-baseline gap-1 leading-tight min-w-0">
                    <span className="font-bold text-slate-700 shrink-0">{item.label}:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Kundali & Astrological Details (2-col default; merges into 3-col at Step 5) */}
          {kundaliItems.length > 0 && (
            <div className={`avoid-break ${sectionMarginClass}`}>
              <div className={`flex items-center gap-2 ${headingMarginClass} border-b`} style={{ borderColor: `${gold}66` }}>
                <span className="w-1.5 h-1.5 rotate-45 shrink-0" style={{ backgroundColor: deepMaroon }} />
                <h2 className={headingTextClass} style={{ color: deepMaroon }}>
                  Kundali & Astrological Details (कुंडली विवरण)
                </h2>
              </div>
              {useCompactKundali ? (
                <div className={`grid grid-cols-3 gap-x-3 ${gridGapYClass}`} style={{ fontSize: bodyFontSize }}>
                  {kundaliItems.map((item, idx) => (
                    <div key={idx} className="flex items-baseline gap-1 leading-tight min-w-0">
                      <span className="font-bold text-slate-700 shrink-0">{item.label}:</span>
                      <span className="font-semibold text-slate-900 min-w-0 break-words">{item.value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`grid grid-cols-2 gap-x-6 ${gridGapYClass}`} style={{ fontSize: bodyFontSize }}>
                  {kundaliItems.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                      <span className="font-bold text-slate-700 pr-2 break-words">{item.label}:</span>
                      <span className="font-semibold text-slate-900 min-w-0 break-words">{item.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Education & Profession (Hindi heading, separated Education and Career sub-blocks) */}
          {(hasEducationBlock || hasCareerBlock) && (
            <div className={`avoid-break ${sectionMarginClass}`}>
              <div className={`flex items-center gap-2 ${headingMarginClass} border-b`} style={{ borderColor: `${gold}66` }}>
                <span className="w-1.5 h-1.5 rotate-45 shrink-0" style={{ backgroundColor: deepMaroon }} />
                <h2 className={headingTextClass} style={{ color: deepMaroon }}>
                  Education & Profession (शैक्षिक एवं व्यावसायिक विवरण)
                </h2>
              </div>

              <div className={compactLevel >= 2 ? 'space-y-1' : 'space-y-2'} style={{ fontSize: bodyFontSize }}>
                {hasEducationBlock && (
                  <div>
                    <h3
                      className="text-[10.5px] font-bold uppercase tracking-wider mb-0.5"
                      style={{ color: saffron }}
                    >
                      Education
                    </h3>
                    <div className={`grid grid-cols-2 gap-x-4 ${compactLevel >= 2 ? 'gap-y-1' : 'gap-y-1.5'}`}>
                      {validEducation.length > 0 ? (
                        validEducation.map((edu, idx) => {
                          const subline = [
                            edu.institute?.trim(),
                            edu.endYear?.trim() ? `(${edu.endYear.trim()})` : '',
                            edu.score?.trim() ? `[${edu.score.trim()}]` : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          return (
                            <div
                              key={idx}
                              className={`bg-amber-50/40 ${cardPaddingClass} rounded border border-amber-200/50 min-w-0`}
                            >
                              {edu.degree?.trim() && (
                                <div className="font-bold text-slate-900 break-words leading-snug">{edu.degree.trim()}</div>
                              )}
                              {subline && (
                                <div className="text-slate-700 font-medium break-words leading-snug">{subline}</div>
                              )}
                            </div>
                          );
                        })
                      ) : (
                        <div className={`bg-amber-50/40 ${cardPaddingClass} rounded border border-amber-200/50 min-w-0`}>
                          <div className="font-bold text-slate-900 break-words leading-snug">
                            {personal.education?.trim()}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {hasCareerBlock && (
                  <div>
                    <h3
                      className="text-[10.5px] font-bold uppercase tracking-wider mb-0.5"
                      style={{ color: saffron }}
                    >
                      Career
                    </h3>
                    {(validExperience.length > 0 ||
                      personal.occupation?.trim() ||
                      personal.professionalTitle?.trim()) && (
                      <div className={`grid grid-cols-2 gap-x-4 ${compactLevel >= 2 ? 'gap-y-1' : 'gap-y-1.5'}`}>
                        {validExperience.length > 0 ? (
                          validExperience.map((exp, idx) => {
                            const companyLine = [exp.company?.trim(), exp.location?.trim()].filter(Boolean).join(' • ');
                            return (
                              <div
                                key={idx}
                                className={`bg-amber-50/40 ${cardPaddingClass} rounded border border-amber-200/50 min-w-0`}
                              >
                                {exp.jobTitle?.trim() && (
                                  <div className="font-bold text-slate-900 break-words leading-snug">
                                    {exp.jobTitle.trim()}
                                  </div>
                                )}
                                {companyLine && (
                                  <div className="text-slate-700 font-medium break-words leading-snug">{companyLine}</div>
                                )}
                                {exp.achievements?.trim() && (
                                  <div
                                    className="font-medium text-amber-900/90 mt-0.5 break-words leading-snug"
                                    style={{ fontSize: noteFontSize }}
                                  >
                                    {exp.achievements.trim()}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <div className={`bg-amber-50/40 ${cardPaddingClass} rounded border border-amber-200/50 min-w-0`}>
                            {(personal.occupation?.trim() || personal.professionalTitle?.trim()) && (
                              <div className="font-bold text-slate-900 break-words leading-snug">
                                {personal.occupation?.trim() || personal.professionalTitle?.trim()}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    {(companyName || workLocation || annualIncome) && (
                      <div className="mt-1 grid grid-cols-2 gap-x-6 gap-y-0.5">
                        {companyName && (
                          <div className="grid grid-cols-[145px_1fr] items-baseline leading-tight min-w-0">
                            <span className="font-bold text-slate-700 pr-2 break-words">Company / Organization:</span>
                            <span className="font-semibold text-slate-900 min-w-0 break-words">{companyName}</span>
                          </div>
                        )}
                        {workLocation && (
                          <div className="grid grid-cols-[120px_1fr] items-baseline leading-tight min-w-0">
                            <span className="font-bold text-slate-700 pr-2 break-words">Work Location:</span>
                            <span className="font-semibold text-slate-900 min-w-0 break-words">{workLocation}</span>
                          </div>
                        )}
                        {annualIncome && (
                          <div className="grid grid-cols-[120px_1fr] items-baseline leading-tight min-w-0">
                            <span className="font-bold text-slate-700 pr-2 break-words">Annual Income:</span>
                            <span className="font-semibold text-slate-900 min-w-0 break-words">{annualIncome}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Family Details (Hindi heading) */}
          {hasFamilySection && (
            <div className={`avoid-break ${sectionMarginClass}`}>
              <div className={`flex items-center gap-2 ${headingMarginClass} border-b`} style={{ borderColor: `${gold}66` }}>
                <span className="w-1.5 h-1.5 rotate-45 shrink-0" style={{ backgroundColor: deepMaroon }} />
                <h2 className={headingTextClass} style={{ color: deepMaroon }}>
                  Family Details (पारिवारिक विवरण)
                </h2>
              </div>
              <div className={`grid grid-cols-2 gap-x-6 ${gridGapYClass}`} style={{ fontSize: bodyFontSize }}>
                {family.fatherName?.trim() && (
                  <div className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">Father's Name:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{family.fatherName}</span>
                  </div>
                )}
                {family.fatherOccupation?.trim() && (
                  <div className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">Father's Occupation:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{family.fatherOccupation}</span>
                  </div>
                )}
                {family.motherName?.trim() && (
                  <div className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">Mother's Name:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{family.motherName}</span>
                  </div>
                )}
                {family.motherOccupation?.trim() && (
                  <div className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">Mother's Occupation:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{family.motherOccupation}</span>
                  </div>
                )}
                {(family.brothersCount?.trim() || family.sistersCount?.trim()) && (
                  <div className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">Siblings:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">
                      {[
                        family.brothersCount?.trim() ? `${family.brothersCount.trim()} Brother(s)` : null,
                        family.sistersCount?.trim() ? `${family.sistersCount.trim()} Sister(s)` : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </div>
                )}
                {family.nativePlace?.trim() && (
                  <div className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">Native Place:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{family.nativePlace}</span>
                  </div>
                )}
                {family.familyType?.trim() && (
                  <div className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">Family Type:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{family.familyType}</span>
                  </div>
                )}
                {family.familyStatus?.trim() && (
                  <div className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">Family Status:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{family.familyStatus}</span>
                  </div>
                )}
                {validAdditionalFamilyMembers.map((member, idx) => (
                  <div key={member.id || idx} className="grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0">
                    <span className="font-bold text-slate-700 pr-2 break-words">{member.label}:</span>
                    <span className="font-semibold text-slate-900 min-w-0 break-words">{member.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Profile & Expectations (Hindi heading; Hobbies, About Myself, Partner Expectation) */}
          {hasProfileExpectations && (
            <div className="avoid-break">
              <div className={`flex items-center gap-2 ${headingMarginClass} border-b`} style={{ borderColor: `${gold}66` }}>
                <span className="w-1.5 h-1.5 rotate-45 shrink-0" style={{ backgroundColor: deepMaroon }} />
                <h2 className={headingTextClass} style={{ color: deepMaroon }}>
                  Profile & Expectations (अपेक्षाएँ)
                </h2>
              </div>
              {hobbiesValue && (
                <div
                  className={`${compactLevel >= 2 ? 'mb-1' : 'mb-1.5'} grid grid-cols-[150px_1fr] items-baseline leading-tight min-w-0`}
                  style={{ fontSize: bodyFontSize }}
                >
                  <span className="font-bold text-slate-700 pr-2 break-words">Hobbies:</span>
                  <span className="font-semibold text-slate-900 min-w-0 break-words">{hobbiesValue}</span>
                </div>
              )}
              {marriage.aboutMe?.trim() && (
                <div className={`${compactLevel >= 2 ? 'mb-1' : 'mb-1.5'} bg-amber-50/40 ${boxPaddingClass} rounded border border-amber-200/60`}>
                  <span className="text-[10.5px] font-bold uppercase tracking-wider block mb-0.5" style={{ color: deepMaroon }}>
                    About Myself:
                  </span>
                  <p className={`text-slate-700 ${paragraphLeadingClass}`} style={{ fontSize: bodyFontSize }}>
                    {marriage.aboutMe}
                  </p>
                </div>
              )}
              {marriage.partnerExpectations?.trim() && (
                <div className={`bg-amber-50/60 ${boxPaddingClass} rounded border border-amber-200/80`}>
                  <span className="text-[10.5px] font-bold uppercase tracking-wider block mb-0.5" style={{ color: deepMaroon }}>
                    Partner Expectation:
                  </span>
                  <p className={`italic text-slate-700 ${paragraphLeadingClass}`} style={{ fontSize: bodyFontSize }}>
                    "{marriage.partnerExpectations}"
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* FOOTER BLOCK (shrink-0, non-overlapping): Contact & Residence + Real Scannable WhatsApp QR + Brand Line */}
        <div className="shrink-0 mt-1.5">
          {(contact.phone?.trim() ||
            contact.email?.trim() ||
            contact.address?.trim() ||
            family.familyAddress?.trim() ||
            contact.city?.trim() ||
            contact.state?.trim() ||
            qrMatrix) && (
            <div
              className="avoid-break pt-2 border-t-2 bg-gradient-to-r from-amber-50/70 via-white to-amber-50/70 px-2.5 py-2 rounded-lg"
              style={{ borderColor: gold }}
            >
              <div style={BIODATA_HEADER_ROW_STYLE}>
                <div className="space-y-1 text-xs" style={{ ...BIODATA_HEADER_LEFT_STYLE, verticalAlign: 'middle' }}>
                  <div
                    className="flex items-center gap-1.5 font-bold uppercase tracking-wider font-serif text-[11px]"
                    style={{ color: deepMaroon }}
                  >
                    <Heart className="w-3.5 h-3.5 fill-current" />
                    <span>Contact & Residence (संपर्क एवं निवास)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-slate-800">
                    {contact.phone?.trim() && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Phone className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span className="font-bold break-words">{contact.phone}</span>
                      </div>
                    )}
                    {contact.email?.trim() && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Mail className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span className="break-words">{contact.email}</span>
                      </div>
                    )}
                    {(contact.address?.trim() || family.familyAddress?.trim() || contact.city?.trim() || contact.state?.trim()) && (
                      <div className="flex items-start gap-1.5 sm:col-span-2 mt-0.5 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                        <span className="text-[11.5px] leading-snug break-words">
                          {[contact.address?.trim() || family.familyAddress?.trim(), contact.city?.trim(), contact.state?.trim()]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {qrMatrix && (
                  <div style={{ ...BIODATA_HEADER_RIGHT_STYLE, verticalAlign: 'middle', width: '116px' }}>
                    <div
                      className="inline-flex flex-col items-center text-center p-1.5 rounded-lg bg-white border shadow-xs"
                      style={{ borderColor: `${gold}99` }}
                    >
                      <div className="w-[68px] h-[68px] p-0.5 relative flex items-center justify-center bg-white">
                        <svg
                          viewBox={`0 0 ${qrTotalSize} ${qrTotalSize}`}
                          shapeRendering="crispEdges"
                          role="img"
                          aria-label={`WhatsApp QR code for ${whatsappUrl}`}
                          data-qr-url={whatsappUrl}
                          className="w-full h-full"
                        >
                          <rect x={0} y={0} width={qrTotalSize} height={qrTotalSize} fill="#ffffff" />
                          {qrMatrix.cells.map((cell) => (
                            <rect
                              key={`${cell.x}-${cell.y}`}
                              x={cell.x + QR_QUIET_ZONE}
                              y={cell.y + QR_QUIET_ZONE}
                              width={1}
                              height={1}
                              fill={deepMaroon}
                            />
                          ))}
                          <circle
                            cx={qrCenter}
                            cy={qrCenter}
                            r={qrMatrix.size * 0.09}
                            fill="#ffffff"
                            stroke={gold}
                            strokeWidth={0.45}
                          />
                          <circle cx={qrCenter} cy={qrCenter} r={qrMatrix.size * 0.052} fill={saffron} />
                        </svg>
                      </div>
                      <div className="mt-0.5 text-[8.5px] font-bold text-slate-700 leading-tight max-w-[96px]">
                        Scan to chat on WhatsApp
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="pt-1 text-center text-[10px] text-slate-500 font-serif flex items-center justify-center gap-3">
            <span>卐</span>
            <span className="text-amber-600 font-bold">शुभं भवतु</span>
            <span className="text-[9px] opacity-60">GenovaProfile Royal Matrimonial Record</span>
          </div>
        </div>
      </div>
    </div>
  );
};
