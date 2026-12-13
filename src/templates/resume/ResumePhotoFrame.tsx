import React, { useEffect, useState } from 'react';

export interface ResumePhotoFrameProps {
  photo?: string;
  fullName?: string;
  widthPx: number;
  heightPx: number;
  shape: 'rounded-rect' | 'rect' | 'circle';
  borderClassName?: string;
  placeholderTheme?: 'light' | 'dark';
  className?: string;
  style?: React.CSSProperties;
}

export const ResumePhotoFrame: React.FC<ResumePhotoFrameProps> = ({
  photo,
  fullName,
  widthPx,
  heightPx,
  shape,
  borderClassName = '',
  placeholderTheme = 'light',
  className = '',
  style,
}) => {
  const trimmed = typeof photo === 'string' ? photo.trim() : '';
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [trimmed]);

  const shapeClass =
    shape === 'circle'
      ? 'rounded-full'
      : shape === 'rounded-rect'
        ? 'rounded-lg'
        : 'rounded-xs';

  const hasValidPhoto = trimmed.length > 0 && !imgError;

  const placeholderBgClass =
    placeholderTheme === 'dark'
      ? 'bg-slate-800/80 text-slate-200'
      : 'bg-slate-100 text-slate-500';

  return (
    <div
      data-resume-photo-frame="true"
      data-has-photo={hasValidPhoto ? 'true' : 'false'}
      className={`overflow-hidden shrink-0 select-none no-justify ${shapeClass} ${borderClassName} ${
        hasValidPhoto ? 'bg-slate-100' : placeholderBgClass
      } ${className}`}
      style={{
        width: `${widthPx}px`,
        height: `${heightPx}px`,
        minWidth: `${widthPx}px`,
        minHeight: `${heightPx}px`,
        maxWidth: `${widthPx}px`,
        maxHeight: `${heightPx}px`,
        boxSizing: 'border-box',
        ...style,
      }}
    >
      {hasValidPhoto ? (
        <img
          src={trimmed}
          alt={`${fullName || 'Candidate'} profile photo`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center top',
            display: 'block',
          }}
        />
      ) : (
        <div
          className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-2 text-center no-justify"
          aria-label="Add photo placeholder"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ width: '26px', height: '26px', opacity: 0.7 }}
            aria-hidden="true"
          >
            <path d="M20 21a8 8 0 0 0-16 0" />
            <circle cx="12" cy="8" r="4" />
          </svg>
          <span
            className="font-semibold uppercase tracking-wider leading-tight no-justify"
            style={{ fontSize: '10px', opacity: 0.85 }}
          >
            Add photo
          </span>
        </div>
      )}
    </div>
  );
};
