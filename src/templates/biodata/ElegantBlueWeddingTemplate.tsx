import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DocumentData } from '../../types/document';
import { getStaticFontClass } from '../../utils/fontClassMap';
import {
  GaneshaVector,
  WeddingRingsVector,
  CornerFiligreeVector,
} from './decorativeAssets';
import {
  User,
  Heart,
  Users,
  Phone,
  Sparkles,
  GraduationCap,
} from 'lucide-react';
import { calculateAge, getBiodataSections } from './biodataFields';
import { resolvePrimaryColor } from './biodataPalette';

type CompactLevel = 0 | 1 | 2 | 3;

export const ElegantBlueWeddingTemplate: React.FC<{ data: DocumentData }> = ({ data }) => {
  const sections = getBiodataSections(data);
  const { personal, marriage, customization } = data;

  const royalNavy = resolvePrimaryColor(customization.primaryColor, '#0c4a6e', customization.colorsCustomized);
  const gold = customization.accentColor || '#b45309';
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

  // Filter out fullName from personalItems for section rendering since it's in the header
  const personalDetails = personalItems.filter((item) => item.key !== 'fullName');
  const resolvedAge = (personal.age || '').trim() || calculateAge(personal.dateOfBirth);
  const hasHighlightStats = Boolean(
    personal.dateOfBirth?.trim() ||
    resolvedAge ||
    personal.height?.trim() ||
    personal.religion?.trim() ||
    personal.caste?.trim()
  );

  // 3-step auto-compaction on bodyRef (min font 10.5px) so max-data fits inside border & above footer rings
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

  useEffect(() => {
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;

    const checkOverflow = () => {
      if (cancelled) return;
      const el = bodyRef.current;
      if (!el || el.clientHeight <= 0) return;
      if (el.scrollHeight > el.clientHeight + 1) {
        setCompactLevel((prev) => (prev < 3 ? ((prev + 1) as CompactLevel) : prev));
      }
    };

    const scheduleCheck = () => {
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

    fontsReady.then(scheduleCheck).catch(scheduleCheck);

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

  const bodyFontSizePx = compactLevel >= 3 ? '10.5px' : compactLevel === 2 ? '10.75px' : '11px';
  const cardPadClass = compactLevel >= 2 ? 'px-2 py-1.5' : compactLevel === 1 ? 'p-2' : 'p-2.5';
  const colSpaceClass = compactLevel >= 2 ? 'space-y-1.5' : 'space-y-2';
  const cardInnerSpaceClass = compactLevel >= 2 ? 'space-y-0.5' : 'space-y-1';
  const headerBottomClass = compactLevel >= 2 ? 'mb-1' : 'mb-2';
  const highlightPadClass = compactLevel >= 2 ? 'px-2.5 py-2 mb-1.5' : 'p-3 mb-2';
  const photoBoxClass = compactLevel >= 2 ? 'w-20 h-20' : 'w-24 h-24';
  const ganeshaSize = compactLevel >= 2 ? 30 : 38;
  const ringsSize = compactLevel >= 2 ? 34 : 42;

  return (
    <div
      data-compact-level={compactLevel}
      className={`document-page-sheet relative bg-gradient-to-b from-[#f0f9ff] via-[#e0f2fe] to-[#e6f4f8] text-zinc-900 shadow-sm flex flex-col justify-between overflow-hidden font-jakarta ${baseFontSize} ${fontClass}`}
      style={{
        boxSizing: 'border-box',
        width: '210mm',
        minHeight: '297mm',
        height: '297mm',
        padding: '10mm 11mm 8mm 11mm',
      }}
    >
      {/* Decorative Border & Corner Filigrees */}
      <div className="absolute inset-3 border-2 pointer-events-none" style={{ borderColor: `${gold}99` }} />
      <div className="absolute inset-4 border pointer-events-none" style={{ borderColor: `${gold}55` }} />
      <CornerFiligreeVector position="top-left" size={55} color={gold} className="absolute top-3 left-3 pointer-events-none" />
      <CornerFiligreeVector position="top-right" size={55} color={gold} className="absolute top-3 right-3 pointer-events-none" />
      <CornerFiligreeVector position="bottom-left" size={55} color={gold} className="absolute bottom-3 left-3 pointer-events-none" />
      <CornerFiligreeVector position="bottom-right" size={55} color={gold} className="absolute bottom-3 right-3 pointer-events-none" />

      {/* Header Banner */}
      <div className={`relative z-10 text-center shrink-0 ${headerBottomClass}`}>
        <div className="flex justify-center mb-0.5">
          <div className="p-1 rounded-full bg-white/70 border border-amber-300/80 shadow-xs">
            <GaneshaVector size={ganeshaSize} color={gold} variant="gold" />
          </div>
        </div>
        <p className="text-[11px] font-bold tracking-[0.25em] uppercase font-serif" style={{ color: gold }}>
          ॥ श्री गणेशाय नमः ॥
        </p>
        <h1 className="text-2xl md:text-3xl font-bold tracking-[0.12em] uppercase font-serif break-words" style={{ color: royalNavy }}>
          {personal.fullName || 'MARRIAGE BIODATA'}
        </h1>
        <div className="flex items-center justify-center gap-2 mt-0.5">
          <div className="w-12 h-px bg-amber-400/80" />
          <span className="text-[10.5px] font-semibold tracking-widest uppercase italic text-amber-800">
            Shubh Vivah • Sacred Matrimonial Union
          </span>
          <div className="w-12 h-px bg-amber-400/80" />
        </div>
      </div>

      {/* Candidate Profile Highlight Card */}
      <div className={`relative z-10 shrink-0 bg-white/90 backdrop-blur-xs rounded-xl ${highlightPadClass} border border-sky-200/90 shadow-xs flex items-center gap-4`}>
        {customization.showPhoto !== false && (
          <div className={`relative shrink-0 ${photoBoxClass}`}>
            {personal.profilePhoto ? (
              <div className="relative w-full h-full">
                <div className="absolute inset-0 rounded-full border-2" style={{ borderColor: gold }} />
                <div className={`${photoBoxClass} rounded-full overflow-hidden p-0.5 bg-white shadow-sm`}>
                  <img
                    src={personal.profilePhoto}
                    alt={personal.fullName || 'Candidate'}
                    crossOrigin="anonymous"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top rounded-full"
                  />
                </div>
              </div>
            ) : (
              <div
                className={`${photoBoxClass} rounded-full border-2 border-dashed flex items-center justify-center text-sky-800 bg-sky-50`}
                style={{ borderColor: gold }}
              >
                <User size={30} />
              </div>
            )}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-bold font-serif tracking-wide truncate" style={{ color: royalNavy }}>
            {personal.fullName || 'Matrimonial Profile'}
          </h2>
          <p className="text-xs font-semibold text-amber-800 uppercase tracking-wider mb-1.5 truncate">
            {[
              personal.occupation || personal.professionalTitle,
              personal.education,
              personal.caste || personal.religion,
            ]
              .filter(Boolean)
              .join(' • ')}
          </p>
          {hasHighlightStats && (
            <div className="grid grid-cols-4 gap-2 pt-1.5 border-t border-sky-100 text-[11px]">
              <div className="min-w-0">
                <span className="text-zinc-500 block text-[9.5px] uppercase font-bold">DOB / Age</span>
                <span className="font-semibold text-zinc-900 truncate block">
                  {personal.dateOfBirth || '-'}{resolvedAge ? ` (${resolvedAge} Yrs)` : ''}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-zinc-500 block text-[9.5px] uppercase font-bold">Height</span>
                <span className="font-semibold text-zinc-900 truncate block">{personal.height || '-'}</span>
              </div>
              <div className="min-w-0">
                <span className="text-zinc-500 block text-[9.5px] uppercase font-bold">Religion</span>
                <span className="font-semibold text-zinc-900 truncate block">{personal.religion || '-'}</span>
              </div>
              <div className="min-w-0">
                <span className="text-zinc-500 block text-[9.5px] uppercase font-bold">Caste</span>
                <span className="font-semibold text-zinc-900 truncate block">{personal.caste || '-'}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Two Columns */}
      <div
        ref={bodyRef}
        className="relative z-10 grid grid-cols-2 gap-2.5 flex-1 min-h-0 overflow-hidden mb-1"
      >
        {/* LEFT COLUMN */}
        <div className={`${colSpaceClass} flex flex-col justify-start min-w-0`}>
          {/* Personal Information */}
          {personalDetails.length > 0 && (
            <div className={`bg-white/90 backdrop-blur-xs rounded-xl ${cardPadClass} border border-sky-200/80 shadow-xs ${cardInnerSpaceClass}`}>
              <div className="flex items-center gap-1.5 pb-1 border-b border-sky-100">
                <User size={13} style={{ color: gold }} />
                <h3 className="text-xs font-bold uppercase tracking-wider font-serif" style={{ color: royalNavy }}>
                  Personal Details
                </h3>
              </div>
              <div className="space-y-0.5" style={{ fontSize: bodyFontSizePx }}>
                {personalDetails.map((item) => (
                  <div key={item.key} className="grid grid-cols-[100px_10px_1fr] items-baseline leading-tight min-w-0">
                    <span className="text-zinc-600 font-medium pr-2 break-words min-w-0">{item.label}</span>
                    <span className="text-zinc-400 font-bold">:</span>
                    <span className="font-semibold text-zinc-900 min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Horoscope & Astrology */}
          {astrologyItems.length > 0 && (
            <div className={`bg-white/90 backdrop-blur-xs rounded-xl ${cardPadClass} border border-sky-200/80 shadow-xs ${cardInnerSpaceClass}`}>
              <div className="flex items-center gap-1.5 pb-1 border-b border-sky-100">
                <Sparkles size={13} style={{ color: gold }} />
                <h3 className="text-xs font-bold uppercase tracking-wider font-serif" style={{ color: royalNavy }}>
                  Kundali & Astrology
                </h3>
              </div>
              <div className="space-y-0.5" style={{ fontSize: bodyFontSizePx }}>
                {astrologyItems.map((item) => (
                  <div key={item.key} className="grid grid-cols-[100px_10px_1fr] items-baseline leading-tight min-w-0">
                    <span className="text-zinc-600 font-medium pr-2 break-words min-w-0">{item.label}</span>
                    <span className="text-zinc-400 font-bold">:</span>
                    <span className="font-semibold text-zinc-900 min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* About & Lifestyle */}
          {aboutItems.length > 0 && (
            <div className={`bg-white/90 backdrop-blur-xs rounded-xl ${cardPadClass} border border-sky-200/80 shadow-xs ${cardInnerSpaceClass}`}>
              <div className="flex items-center gap-1.5 pb-1 border-b border-sky-100">
                <Heart size={13} style={{ color: gold }} />
                <h3 className="text-xs font-bold uppercase tracking-wider font-serif" style={{ color: royalNavy }}>
                  About & Interests
                </h3>
              </div>
              <div className="space-y-1" style={{ fontSize: bodyFontSizePx }}>
                {aboutItems.map((item) => (
                  <div key={item.key} className="space-y-0.5 min-w-0">
                    <span className="font-bold text-amber-900 text-[10.5px] block">{item.label}:</span>
                    <p className="text-zinc-800 leading-snug break-words">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <div className={`${colSpaceClass} flex flex-col justify-start min-w-0`}>
          {/* Education & Career */}
          {careerItems.length > 0 && (
            <div className={`bg-white/90 backdrop-blur-xs rounded-xl ${cardPadClass} border border-sky-200/80 shadow-xs ${cardInnerSpaceClass}`}>
              <div className="flex items-center gap-1.5 pb-1 border-b border-sky-100">
                <GraduationCap size={13} style={{ color: gold }} />
                <h3 className="text-xs font-bold uppercase tracking-wider font-serif" style={{ color: royalNavy }}>
                  Education & Career
                </h3>
              </div>
              <div className="space-y-0.5" style={{ fontSize: bodyFontSizePx }}>
                {careerItems.map((item) => (
                  <div key={item.key} className="grid grid-cols-[115px_10px_1fr] items-baseline leading-tight min-w-0">
                    <span className="text-zinc-600 font-medium pr-2 break-words min-w-0">{item.label}</span>
                    <span className="text-zinc-400 font-bold">:</span>
                    <span className="font-semibold text-zinc-900 min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Family Details */}
          {familyItems.length > 0 && (
            <div className={`bg-white/90 backdrop-blur-xs rounded-xl ${cardPadClass} border border-sky-200/80 shadow-xs ${cardInnerSpaceClass}`}>
              <div className="flex items-center gap-1.5 pb-1 border-b border-sky-100">
                <Users size={13} style={{ color: gold }} />
                <h3 className="text-xs font-bold uppercase tracking-wider font-serif" style={{ color: royalNavy }}>
                  Family Details
                </h3>
              </div>
              <div className="space-y-0.5" style={{ fontSize: bodyFontSizePx }}>
                {familyItems.map((item) => (
                  <div key={item.key} className="grid grid-cols-[115px_10px_1fr] items-baseline leading-tight min-w-0">
                    <span className="text-zinc-600 font-medium pr-2 break-words min-w-0">{item.label}</span>
                    <span className="text-zinc-400 font-bold">:</span>
                    <span className="font-semibold text-zinc-900 min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Partner Preferences */}
          {expectationsItems.length > 0 && (
            <div className={`bg-white/90 backdrop-blur-xs rounded-xl ${cardPadClass} border border-sky-200/80 shadow-xs ${cardInnerSpaceClass}`}>
              <div className="flex items-center gap-1.5 pb-1 border-b border-sky-100">
                <Heart size={13} style={{ color: gold }} />
                <h3 className="text-xs font-bold uppercase tracking-wider font-serif" style={{ color: royalNavy }}>
                  Partner Preference
                </h3>
              </div>
              <div className="space-y-0.5">
                {expectationsItems.map((item) => (
                  <p key={item.key} className="text-zinc-800 leading-snug italic break-words" style={{ fontSize: bodyFontSizePx }}>
                    "{item.value}"
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Contact Information */}
          {contactItems.length > 0 && (
            <div className={`bg-white/90 backdrop-blur-xs rounded-xl ${cardPadClass} border border-sky-200/80 shadow-xs ${cardInnerSpaceClass}`}>
              <div className="flex items-center gap-1.5 pb-1 border-b border-sky-100">
                <Phone size={13} style={{ color: gold }} />
                <h3 className="text-xs font-bold uppercase tracking-wider font-serif" style={{ color: royalNavy }}>
                  Contact Information
                </h3>
              </div>
              <div className="space-y-0.5" style={{ fontSize: bodyFontSizePx }}>
                {contactItems.map((item) => (
                  <div key={item.key} className="grid grid-cols-[115px_10px_1fr] items-baseline leading-tight min-w-0">
                    <span className="text-zinc-600 font-medium pr-2 break-words min-w-0">{item.label}</span>
                    <span className="text-zinc-400 font-bold">:</span>
                    <span className="font-semibold text-zinc-900 min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Additional Photos if present */}
          {marriage?.additionalPhotos && marriage.additionalPhotos.filter(Boolean).length > 0 && (
            <div className="pt-1">
              <div className="flex gap-2 justify-center">
                {marriage.additionalPhotos.filter(Boolean).slice(0, 3).map((imgUrl, idx) => (
                  <div key={idx} className="w-14 h-14 rounded-md overflow-hidden border border-sky-200 shadow-xs">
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
      </div>

      {/* Bottom Footer Decoration */}
      <div className="relative z-10 shrink-0 flex justify-center my-0.5 pointer-events-none">
        <WeddingRingsVector size={ringsSize} goldColor={gold} />
      </div>
    </div>
  );
};
