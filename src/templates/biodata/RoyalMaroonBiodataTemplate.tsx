import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DocumentData } from '../../types/document';
import { getStaticFontClass } from '../../utils/fontClassMap';
import { ToranArchPattern } from './decorativeAssets';
import { User } from 'lucide-react';
import { getBiodataSections } from './biodataFields';

type CompactLevel = 0 | 1 | 2 | 3;

export const RoyalMaroonBiodataTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const sections = getBiodataSections(data);
  const { personal, marriage, customization } = data;

  const bgMaroon = customization.primaryColor || '#450a0a'; // Rich Deep Royal Maroon
  const gold = customization.accentColor || '#fbbf24'; // Radiant Gold
  const fontClass = getStaticFontClass(customization.fontFamily, 'cormorant');
  const baseFontSize =
    customization.fontSize === 'sm' ? 'text-[11px]' : customization.fontSize === 'lg' ? 'text-[13px]' : 'text-[12px]';

  const personalItems = sections.personal;
  const astrologyItems = sections.astrology;
  const familyItems = sections.family;
  const careerItems = sections.careerEducation;
  const aboutItems = sections.aboutAndInterests;
  const expectationsItems = sections.expectations;
  const contactItems = sections.contact;

  const bodyRef = useRef<HTMLDivElement>(null);
  const [compactLevel, setCompactLevel] = useState<CompactLevel>(0);

  const contentSignature = useMemo(
    () =>
      JSON.stringify([
        sections,
        personal.profilePhoto || '',
        marriage?.additionalPhotos || [],
        customization.showPhoto !== false,
        customization.fontFamily || '',
        customization.fontSize || '',
      ]),
    [
      sections,
      personal.profilePhoto,
      marriage?.additionalPhotos,
      customization.showPhoto,
      customization.fontFamily,
      customization.fontSize,
    ]
  );

  const lastSignatureRef = useRef(contentSignature);

  // Measure body container synchronously before paint and step down up to 3 compaction levels
  // until content fits cleanly above the bottom toran without overflowing.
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

    if (el.scrollHeight > el.clientHeight + 1 && compactLevel < 3) {
      setCompactLevel((prev) => (prev < 3 ? ((prev + 1) as CompactLevel) : prev));
    }
  }, [contentSignature, compactLevel]);

  // Re-evaluate after web fonts settle and two animation frames so screen, PDF, and PNG
  // exports all capture the exact same compacted layout.
  useEffect(() => {
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;

    const scheduleCheck = () => {
      if (cancelled) return;
      raf1 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        raf2 = window.requestAnimationFrame(() => {
          if (cancelled) return;
          const el = bodyRef.current;
          if (!el || el.clientHeight <= 0) return;
          if (el.scrollHeight > el.clientHeight + 1) {
            setCompactLevel((prev) => (prev < 3 ? ((prev + 1) as CompactLevel) : prev));
          }
        });
      });
    };

    const fontsReady =
      typeof document !== 'undefined' && document.fonts && document.fonts.ready
        ? document.fonts.ready
        : Promise.resolve();

    fontsReady.then(scheduleCheck).catch(scheduleCheck);

    return () => {
      cancelled = true;
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [contentSignature]);

  // Level 0 (default): section gaps space-y-3, row gap-y-1 / space-y-1, body text 11.5px
  // Level 1: section gaps space-y-2, row gap-y-0.5 / space-y-0.5, body text 11.5px
  // Level 2: level 1 spacing + body text 10.5px
  // Level 3: level 1 spacing + body text 9.5px (never below 9.5px)
  const sectionSpaceClass = compactLevel === 0 ? 'space-y-3' : 'space-y-2';
  const rowSpaceClass = compactLevel === 0 ? 'space-y-1' : 'space-y-0.5';
  const gridGapYClass = compactLevel === 0 ? 'gap-y-1' : 'gap-y-0.5';
  const bodyFontSizePx = compactLevel <= 1 ? '11.5px' : compactLevel === 2 ? '10.5px' : '9.5px';
  const aboutLabelFontSizePx = compactLevel <= 1 ? '11px' : compactLevel === 2 ? '10px' : '9.5px';
  const headingClass =
    compactLevel >= 3
      ? 'text-[15px] font-bold tracking-wide font-serif pb-0.5 mb-1 border-b uppercase'
      : compactLevel === 2
        ? 'text-base font-bold tracking-wide font-serif pb-0.5 mb-1.5 border-b uppercase'
        : 'text-lg font-bold tracking-wide font-serif pb-1 mb-2 border-b uppercase';
  const aboutHeadingClass =
    compactLevel >= 3
      ? 'text-[15px] font-bold tracking-wide font-serif pb-0.5 mb-1 border-b uppercase'
      : compactLevel === 2
        ? 'text-base font-bold tracking-wide font-serif pb-0.5 mb-1 border-b uppercase'
        : 'text-lg font-bold tracking-wide font-serif pb-1 mb-1.5 border-b uppercase';
  const paragraphLeadingClass = compactLevel >= 2 ? 'leading-snug' : 'leading-relaxed';

  return (
    <div
      className={`document-page-sheet relative text-amber-50 shadow-sm flex flex-col justify-between overflow-hidden font-jakarta ${baseFontSize} ${fontClass}`}
      style={{
        boxSizing: 'border-box',
        width: '210mm',
        minHeight: '297mm',
        height: '297mm',
        backgroundColor: bgMaroon,
        padding: '0',
      }}
    >
      {/* Background Watermark Mandala Pattern */}
      <div className="absolute inset-0 pointer-events-none opacity-5 flex items-center justify-center">
        <svg viewBox="0 0 600 600" fill="none" className="w-[500px] h-[500px] stroke-amber-200 stroke-1">
          {Array.from({ length: 8 }).map((_, i) => (
            <circle key={i} cx="300" cy="300" r={i * 35 + 20} strokeDasharray="6 4" />
          ))}
          {Array.from({ length: 16 }).map((_, i) => (
            <line
              key={`spoke-${i}`}
              x1="300"
              y1="300"
              x2={300 + 280 * Math.cos((i * Math.PI) / 8)}
              y2={300 + 280 * Math.sin((i * Math.PI) / 8)}
            />
          ))}
        </svg>
      </div>

      {/* Top Toran Decorative Arch */}
      <div className="relative z-10 w-full pt-3 shrink-0">
        <ToranArchPattern color={gold} />
      </div>

      {/* Top Header Heading */}
      <div className="relative z-10 text-center py-1 shrink-0">
        <p
          className="text-xl md:text-2xl font-bold tracking-[0.16em] uppercase font-serif"
          style={{ color: '#fef08a' }}
        >
          ॥ श्री गणेशाय नमः ॥
        </p>
        <div className="flex items-center justify-center gap-2 mt-0.5">
          <div className="w-14 h-px" style={{ backgroundColor: gold }} />
          <div className="w-1.5 h-1.5 rotate-45" style={{ backgroundColor: gold }} />
          <span className="text-[10.5px] uppercase tracking-widest font-semibold text-amber-200">
            Shubh Matrimonial Profile
          </span>
          <div className="w-1.5 h-1.5 rotate-45" style={{ backgroundColor: gold }} />
          <div className="w-14 h-px" style={{ backgroundColor: gold }} />
        </div>
      </div>

      {/* Main Body Content */}
      <div
        ref={bodyRef}
        data-compact-level={compactLevel}
        className={`relative z-10 px-10 py-2 flex-1 flex flex-col justify-start ${sectionSpaceClass} min-h-0 overflow-hidden`}
      >
        {/* TOP SECTION: Personal Details + Candidate Photo */}
        <div className="flex gap-6 items-start">
          <div className="flex-1 min-w-0">
            {personalItems.length > 0 && (
              <>
                <h2
                  className={headingClass}
                  style={{ color: gold, borderColor: `${gold}55` }}
                >
                  Personal Details
                </h2>
                <div className={rowSpaceClass} style={{ fontSize: bodyFontSizePx }}>
                  {personalItems.map((item) => (
                    <div key={item.key} className="grid grid-cols-[140px_8px_1fr] items-baseline leading-tight min-w-0">
                      <span className="font-bold text-[#fde047] pr-2 break-words">{item.label}</span>
                      <span className="text-amber-200/80 font-bold">:</span>
                      <span className="text-amber-100 font-medium min-w-0 break-words">{item.value}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Profile Photo Frame */}
          {customization.showPhoto !== false && (
            <div className="shrink-0 w-36 pt-1">
              {personal.profilePhoto ? (
                <div
                  className="w-36 h-48 rounded-lg p-1.5 border-2 shadow-xl bg-amber-950/40 relative overflow-hidden"
                  style={{ borderColor: gold }}
                >
                  <div className="w-full h-full rounded overflow-hidden">
                    <img
                      src={personal.profilePhoto}
                      alt={personal.fullName || 'Candidate'}
                      crossOrigin="anonymous"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                </div>
              ) : (
                <div
                  className="w-36 h-48 rounded-lg border-2 border-dashed flex flex-col items-center justify-center text-amber-300 bg-amber-950/20"
                  style={{ borderColor: gold }}
                >
                  <User size={40} className="opacity-70 mb-1" />
                  <span className="text-[10px] uppercase font-serif">Profile Portrait</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* HOROSCOPE & KUNDALI */}
        {astrologyItems.length > 0 && (
          <div>
            <h2
              className={headingClass}
              style={{ color: gold, borderColor: `${gold}55` }}
            >
              Horoscope & Kundali
            </h2>
            <div className={`grid grid-cols-2 gap-x-6 ${gridGapYClass}`} style={{ fontSize: bodyFontSizePx }}>
              {astrologyItems.map((item) => (
                <div key={item.key} className="grid grid-cols-[140px_8px_1fr] items-baseline leading-tight min-w-0">
                  <span className="font-bold text-[#fde047] pr-2 break-words">{item.label}</span>
                  <span className="text-amber-200/80 font-bold">:</span>
                  <span className="text-amber-100 font-medium min-w-0 break-words">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* EDUCATION & CAREER */}
        {careerItems.length > 0 && (
          <div>
            <h2
              className={headingClass}
              style={{ color: gold, borderColor: `${gold}55` }}
            >
              Education & Career
            </h2>
            <div className={`grid grid-cols-2 gap-x-6 ${gridGapYClass}`} style={{ fontSize: bodyFontSizePx }}>
              {careerItems.map((item) => (
                <div key={item.key} className="grid grid-cols-[140px_8px_1fr] items-baseline leading-tight min-w-0">
                  <span className="font-bold text-[#fde047] pr-2 break-words">{item.label}</span>
                  <span className="text-amber-200/80 font-bold">:</span>
                  <span className="text-amber-100 font-medium min-w-0 break-words">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FAMILY DETAILS */}
        {familyItems.length > 0 && (
          <div>
            <h2
              className={headingClass}
              style={{ color: gold, borderColor: `${gold}55` }}
            >
              Family Details
            </h2>
            <div className={`grid grid-cols-2 gap-x-6 ${gridGapYClass}`} style={{ fontSize: bodyFontSizePx }}>
              {familyItems.map((item) => (
                <div key={item.key} className="grid grid-cols-[140px_8px_1fr] items-baseline leading-tight min-w-0">
                  <span className="font-bold text-[#fde047] pr-2 break-words">{item.label}</span>
                  <span className="text-amber-200/80 font-bold">:</span>
                  <span className="text-amber-100 font-medium min-w-0 break-words">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ABOUT & INTERESTS */}
        {aboutItems.length > 0 && (
          <div>
            <h2
              className={aboutHeadingClass}
              style={{ color: gold, borderColor: `${gold}55` }}
            >
              About & Interests
            </h2>
            <div className={rowSpaceClass} style={{ fontSize: bodyFontSizePx }}>
              {aboutItems.map((item) => (
                <div key={item.key} className="space-y-0.5">
                  <span
                    className="font-bold text-[#fde047] block"
                    style={{ fontSize: aboutLabelFontSizePx }}
                  >
                    {item.label}:
                  </span>
                  <p className={`text-amber-100/90 ${paragraphLeadingClass} text-left`}>{item.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PARTNER EXPECTATIONS */}
        {expectationsItems.length > 0 && (
          <div
            className={`${
              compactLevel >= 1 ? 'p-2' : 'p-2.5'
            } rounded border border-amber-500/30 bg-amber-950/40`}
          >
            <span className="font-bold text-[#fde047] block text-xs uppercase mb-0.5 font-serif">
              Partner Expectation:
            </span>
            <div className={rowSpaceClass}>
              {expectationsItems.map((item) => (
                <p
                  key={item.key}
                  className={`italic text-amber-100/90 ${paragraphLeadingClass}`}
                  style={{ fontSize: bodyFontSizePx }}
                >
                  "{item.value}"
                </p>
              ))}
            </div>
          </div>
        )}

        {/* CONTACT DETAILS */}
        {contactItems.length > 0 && (
          <div>
            <h2
              className={headingClass}
              style={{ color: gold, borderColor: `${gold}55` }}
            >
              Contact Details
            </h2>
            <div className={`grid grid-cols-2 gap-x-6 ${gridGapYClass}`} style={{ fontSize: bodyFontSizePx }}>
              {contactItems.map((item) => (
                <div
                  key={item.key}
                  className={`grid grid-cols-[140px_8px_1fr] items-baseline leading-tight min-w-0${
                    item.key === 'address' ? ' col-span-2' : ''
                  }`}
                >
                  <span className="font-bold text-[#fde047] pr-2 break-words">{item.label}</span>
                  <span className="text-amber-200/80 font-bold">:</span>
                  <span className="text-amber-100 font-medium min-w-0 break-words">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Additional Photos if present */}
        {marriage?.additionalPhotos && marriage.additionalPhotos.filter(Boolean).length > 0 && (
          <div className="pt-1">
            <div className="flex gap-2">
              {marriage.additionalPhotos.filter(Boolean).slice(0, 3).map((imgUrl, idx) => (
                <div key={idx} className="w-14 h-14 rounded-md overflow-hidden border border-amber-500/40 shadow-xs">
                  <img
                    src={imgUrl}
                    alt={`Photo ${idx + 1}`}
                    crossOrigin="anonymous"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Toran Decorative Arch */}
      <div className="relative z-10 w-full mt-2 pb-3 shrink-0">
        <ToranArchPattern color={gold} />
      </div>
    </div>
  );
};
