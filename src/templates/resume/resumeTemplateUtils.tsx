// LOCKED EXPORT & PAGINATION ENGINE — DO NOT MODIFY UNLESS EXPLICITLY REQUESTED
import React from 'react';
import { sanitizeDocumentTextFields, sanitizeText } from '../../utils/textSanitizer';

export { sanitizeDocumentTextFields, sanitizeText };

export type ResumeFontSizeKey = 'sm' | 'base' | 'lg';

export interface ResumeFontSizeTokens {
  body: string;
  secondary: string;
  micro: string;
  subtitle: string;
  baseLead: string;
  h2: string;
  nameXl: string;
  name2xl: string;
  name28: string;
  name3xl: string;
  name4xl: string;
}

/**
 * Central resume typography scale shared across all 21 resume templates,
 * live preview, gallery previews, and /print-export PDF generation.
 * - 'sm': compact (matches prior 'base': 12px/9pt body, 11px secondary, 24px/18pt name)
 * - 'base': new default (13.3px/10pt body, 12px/9pt secondary, 26.7px/20pt name)
 * - 'lg': large (14.6px/11pt body, 13.3px/10pt secondary, 29.3px/22pt name)
 */
export const RESUME_FONT_SIZE_SCALE: Record<ResumeFontSizeKey, ResumeFontSizeTokens> = {
  sm: {
    body: '12px',
    secondary: '11px',
    micro: '10px',
    subtitle: '14px',
    baseLead: '16px',
    h2: '12px',
    nameXl: '20px',
    name2xl: '24px',
    name28: '28px',
    name3xl: '30px',
    name4xl: '36px',
  },
  base: {
    body: '13.3px',
    secondary: '12px',
    micro: '11px',
    subtitle: '15.5px',
    baseLead: '17.5px',
    h2: '13.3px',
    nameXl: '22.2px',
    name2xl: '26.7px',
    name28: '31px',
    name3xl: '32px',
    name4xl: '38px',
  },
  lg: {
    body: '14.6px',
    secondary: '13.3px',
    micro: '12px',
    subtitle: '17px',
    baseLead: '19px',
    h2: '14.6px',
    nameXl: '24.5px',
    name2xl: '29.3px',
    name28: '34px',
    name3xl: '35px',
    name4xl: '40px',
  },
};

export const resolveResumeFontSizeKey = (fontSize?: string | null): ResumeFontSizeKey => {
  if (fontSize === 'sm' || fontSize === 'lg') return fontSize;
  return 'base';
};

export const joinNonEmpty = (
  parts: Array<string | undefined | null>,
  separator = ' • '
): string =>
  parts
    .map((part) => (typeof part === 'string' ? sanitizeText(part).trim() : ''))
    .filter(Boolean)
    .join(separator);

export const formatEducationScore = (score?: string): string => {
  if (!score || typeof score !== 'string') return '';
  const trimmed = sanitizeText(score).trim();
  if (!trimmed) return '';
  return /^[0-9./\s]+$/.test(trimmed) ? `GPA: ${trimmed}` : trimmed;
};

export const formatDateRange = (
  startDate?: string,
  endDate?: string,
  currentlyWorking?: boolean,
  separator = ' – '
): string => {
  const start = typeof startDate === 'string' ? sanitizeText(startDate).trim() : '';
  const rawEnd = typeof endDate === 'string' ? sanitizeText(endDate).trim() : '';
  const end =
    currentlyWorking && (!rawEnd || rawEnd.toLowerCase() === 'present')
      ? 'Present'
      : rawEnd;
  if (start && end) return `${start}${separator}${end}`;
  return start || end || '';
};

export const formatResumeLocation = (
  contact?: { city?: string; state?: string; country?: string },
  separator = ', '
): string => {
  if (!contact) return '';
  return joinNonEmpty([contact.city, contact.state, contact.country], separator);
};

export const renderBreakableEmail = (email?: string): React.ReactNode => {
  if (!email) return null;
  const safe = sanitizeText(email).trim();
  if (!safe) return null;
  const parts = safe.split(/(?<=[@.])/);
  if (parts.length <= 1) return safe;
  return parts.map((part, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 && <wbr />}
      {part}
    </React.Fragment>
  ));
};

export const getValidCertifications = <
  T extends { name?: string; issuer?: string; issueDate?: string }
>(
  certifications?: T[]
): T[] => {
  if (!Array.isArray(certifications)) return [];
  return certifications.filter((c) => {
    if (!c) return false;
    const name = typeof c.name === 'string' ? sanitizeText(c.name).trim() : '';
    const issuer = typeof c.issuer === 'string' ? sanitizeText(c.issuer).trim() : '';
    return Boolean(name || issuer);
  });
};

export const METADATA_ROW_STYLE: React.CSSProperties = {
  display: 'table',
  width: '100%',
  tableLayout: 'fixed',
  borderCollapse: 'collapse',
};

export const METADATA_LEFT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'left',
  paddingRight: '12px',
};

export const METADATA_RIGHT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'right',
  width: '145px',
  whiteSpace: 'nowrap',
  wordBreak: 'normal',
  overflowWrap: 'normal',
};

export const METADATA_WIDE_RIGHT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'right',
  width: '40%',
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
};

export const HEADER_ROW_STYLE: React.CSSProperties = {
  display: 'table',
  width: '100%',
  borderCollapse: 'collapse',
};

export const HEADER_LEFT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'left',
  paddingRight: '16px',
};

export const HEADER_RIGHT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'right',
  whiteSpace: 'nowrap',
};

export const CONTACT_ROW_STYLE: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: '14px',
  rowGap: '4px',
};

export const CONTACT_CENTER_ROW_STYLE: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'center',
  columnGap: '14px',
  rowGap: '4px',
};

export const BULLET_LIST_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  rowGap: '4px',
};

export const BULLET_ITEM_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  columnGap: '8px',
  lineHeight: '1.5',
};

export const BULLET_MARKER_STYLE: React.CSSProperties = {
  flexShrink: 0,
  userSelect: 'none',
  lineHeight: '1.5',
};

export const BULLET_TEXT_STYLE: React.CSSProperties = {
  flex: '1 1 0%',
  minWidth: 0,
};

export const isBulletedOrMultiline = (text?: string): boolean => {
  if (!text) return false;
  const trimmed = sanitizeText(text).trim();
  return (
    text.includes('\n') ||
    trimmed.startsWith('-') ||
    trimmed.startsWith('•') ||
    trimmed.startsWith('*')
  );
};

export const parseBulletLines = (text?: string): string[] => {
  if (!text) return [];
  return sanitizeText(text)
    .split('\n')
    .map((line) => line.trim().replace(/^[-•*]\s*/, ''))
    .filter(Boolean);
};

const MAX_RENDERED_CONSECUTIVE_BLANK_LINES = 10;

const formatBlankCountAttr = (count?: number): string | undefined => {
  if (!count || count <= 0) return undefined;
  return String(Math.min(count, MAX_RENDERED_CONSECUTIVE_BLANK_LINES));
};

export const ResumeBulletItem: React.FC<{
  children: React.ReactNode;
  className?: string;
  markerClassName?: string;
  marker?: string;
  blankBeforeCount?: number;
  blankAfterCount?: number;
}> = ({
  children,
  className = 'leading-relaxed',
  markerClassName = 'text-slate-400',
  marker = '•',
  blankBeforeCount = 0,
  blankAfterCount = 0,
}) => (
  <div
    data-bullet="true"
    data-blank-before={formatBlankCountAttr(blankBeforeCount)}
    data-blank-after={formatBlankCountAttr(blankAfterCount)}
    className={`flex items-start gap-2 ${className}`}
    style={BULLET_ITEM_STYLE}
  >
    <span
      className={`select-none shrink-0 ${markerClassName}`}
      style={BULLET_MARKER_STYLE}
      aria-hidden="true"
    >
      {marker}
    </span>
    <span style={BULLET_TEXT_STYLE}>{children}</span>
  </div>
);

export const ResumeSplitRow: React.FC<{
  left: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  leftClassName?: string;
  leftStyle?: React.CSSProperties;
  rightClassName?: string;
  rightStyle?: React.CSSProperties;
  rightWidth?: string;
  wrapRight?: boolean;
  verticalAlign?: 'top' | 'middle' | 'bottom' | 'baseline';
}> = ({
  left,
  right,
  className,
  style,
  leftClassName,
  leftStyle,
  rightClassName,
  rightStyle,
  rightWidth,
  wrapRight = false,
  verticalAlign = 'top',
}) => {
  const hasRight = right !== undefined && right !== null && right !== false && right !== '';
  return (
    <table
      className={className}
      style={{
        width: '100%',
        borderCollapse: 'collapse',
        tableLayout: 'fixed',
        margin: 0,
        padding: 0,
        border: 'none',
        ...style,
      }}
    >
      <tbody>
        <tr>
          <td
            className={leftClassName}
            style={{
              width: 'auto',
              verticalAlign,
              textAlign: 'left',
              padding: 0,
              paddingRight: hasRight ? '12px' : 0,
              border: 'none',
              background: 'transparent',
              overflow: 'visible',
              wordBreak: 'break-word',
              overflowWrap: 'break-word',
              ...leftStyle,
            }}
          >
            {left}
          </td>
          {hasRight && (
            <td
              data-right-col="true"
              className={`shrink-0 ${rightClassName || ''}`.trim()}
              style={{
                verticalAlign,
                textAlign: 'right',
                padding: 0,
                border: 'none',
                background: 'transparent',
                flexShrink: 0,
                overflow: 'visible',
                width: rightWidth ?? (wrapRight ? '40%' : '145px'),
                whiteSpace: wrapRight ? 'normal' : 'nowrap',
                wordBreak: wrapRight ? 'break-word' : 'normal',
                overflowWrap: wrapRight ? 'anywhere' : 'normal',
                ...rightStyle,
              }}
            >
              {right}
            </td>
          )}
        </tr>
      </tbody>
    </table>
  );
};

export const ResumeHeaderTable: React.FC<{
  left: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  leftClassName?: string;
  leftStyle?: React.CSSProperties;
  rightClassName?: string;
  rightStyle?: React.CSSProperties;
  rightWidth?: string;
  nowrapRight?: boolean;
  verticalAlign?: 'top' | 'middle' | 'bottom';
}> = ({
  left,
  right,
  className,
  style,
  leftClassName,
  leftStyle,
  rightClassName,
  rightStyle,
  rightWidth,
  nowrapRight = true,
  verticalAlign = 'top',
}) => {
  const hasRight = right !== undefined && right !== null && right !== false && right !== '';
  return (
    <table
      className={className}
      style={{
        width: '100%',
        borderCollapse: 'collapse',
        margin: 0,
        padding: 0,
        border: 'none',
        ...style,
      }}
    >
      <tbody>
        <tr>
          <td
            className={leftClassName}
            style={{
              verticalAlign,
              textAlign: 'left',
              padding: 0,
              paddingRight: hasRight ? '16px' : 0,
              border: 'none',
              background: 'transparent',
              overflow: 'visible',
              wordBreak: 'break-word',
              overflowWrap: 'break-word',
              ...leftStyle,
            }}
          >
            {left}
          </td>
          {hasRight && (
            <td
              data-right-col="true"
              className={`shrink-0 ${rightClassName || ''}`.trim()}
              style={{
                verticalAlign,
                textAlign: 'right',
                padding: 0,
                border: 'none',
                background: 'transparent',
                flexShrink: 0,
                overflow: 'visible',
                width: rightWidth ?? (nowrapRight ? '1%' : '44%'),
                whiteSpace: nowrapRight ? 'nowrap' : 'normal',
                ...rightStyle,
              }}
            >
              {right}
            </td>
          )}
        </tr>
      </tbody>
    </table>
  );
};

const DESCRIPTION_BULLET_LIST_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
};

const stripSpaceYClasses = (className: string): string =>
  className
    .split(/\s+/)
    .filter((token) => token && !/^space-y-/.test(token))
    .join(' ');

const hasBulletMarkerPrefix = (line: string): boolean => /^[-•*]/.test(line.trim());

interface ParsedDescriptionLine {
  raw: string;
  isBullet: boolean;
  cleaned: string;
  blankBeforeCount: number;
}

interface ParsedDescriptionResult {
  items: ParsedDescriptionLine[];
  trailingBlankCount: number;
}

const capBlankLineCount = (count: number): number =>
  Math.min(Math.max(0, count), MAX_RENDERED_CONSECUTIVE_BLANK_LINES);

const parseDescriptionLinesWithBlankGaps = (text: string): ParsedDescriptionResult => {
  const rawLines = text.split(/\r?\n/);
  const items: ParsedDescriptionLine[] = [];
  let pendingBlankCount = 0;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      pendingBlankCount += 1;
      continue;
    }
    const isBullet = hasBulletMarkerPrefix(trimmed);
    const cleaned = isBullet ? trimmed.replace(/^[-•*]\s*/, '').trim() : trimmed;
    if (!cleaned) {
      continue;
    }
    items.push({
      raw: trimmed,
      isBullet,
      cleaned,
      blankBeforeCount: capBlankLineCount(pendingBlankCount),
    });
    pendingBlankCount = 0;
  }

  if (items.length === 0) {
    return { items: [], trailingBlankCount: 0 };
  }

  return {
    items,
    trailingBlankCount: capBlankLineCount(pendingBlankCount),
  };
};

export const ResumeDescriptionBlock: React.FC<{
  text?: string;
  wrapperClassName?: string;
  itemClassName?: string;
  markerClassName?: string;
  paragraphClassName?: string;
  preserveBlankLines?: boolean;
}> = ({
  text,
  wrapperClassName = 'mt-1 text-xs text-slate-700',
  itemClassName = 'leading-relaxed',
  markerClassName = 'text-slate-400',
  paragraphClassName = 'text-xs text-slate-700 mt-1 whitespace-pre-line leading-relaxed',
  preserveBlankLines = false,
}) => {
  const safe = text ? sanitizeText(text) : '';
  if (!safe) return null;

  const cleanedWrapperClass = stripSpaceYClasses(wrapperClassName);

  if (preserveBlankLines) {
    const { items: parsedItems, trailingBlankCount } = parseDescriptionLinesWithBlankGaps(safe);
    if (parsedItems.length === 0) return null;

    const hasAnyBullet = parsedItems.some((item) => item.isBullet);
    const hasAnyNonBullet = parsedItems.some((item) => !item.isBullet);

    // Mixed text (paragraph lines + bulleted lines):
    // preserve exact leading, middle, and trailing blank-line counts via data-blank-before / data-blank-after.
    if (hasAnyBullet && hasAnyNonBullet) {
      type MixedSegment =
        | {
            kind: 'paragraph';
            blankBeforeCount: number;
            isLeading: boolean;
            lines: string[];
            blankAfterCount: number;
          }
        | {
            kind: 'bullets';
            blankBeforeCount: number;
            items: Array<{ text: string; blankBeforeCount: number; blankAfterCount: number }>;
          };

      const segments: MixedSegment[] = [];
      for (const item of parsedItems) {
        const last = segments[segments.length - 1];
        if (!item.isBullet) {
          if (last && last.kind === 'paragraph' && item.blankBeforeCount === 0) {
            last.lines.push(item.cleaned);
          } else {
            segments.push({
              kind: 'paragraph',
              blankBeforeCount: item.blankBeforeCount,
              isLeading: segments.length === 0,
              lines: [item.cleaned],
              blankAfterCount: 0,
            });
          }
        } else {
          if (last && last.kind === 'bullets') {
            last.items.push({
              text: item.cleaned,
              blankBeforeCount: item.blankBeforeCount,
              blankAfterCount: 0,
            });
          } else {
            const isFirstSegment = segments.length === 0;
            // Leading blanks on the very first bullet list attach to its first bullet item so the
            // list wrapper preserves its template header-to-description margin (e.g. mt-1).
            segments.push({
              kind: 'bullets',
              blankBeforeCount: isFirstSegment ? 0 : item.blankBeforeCount,
              items: [
                {
                  text: item.cleaned,
                  blankBeforeCount: isFirstSegment ? item.blankBeforeCount : 0,
                  blankAfterCount: 0,
                },
              ],
            });
          }
        }
      }

      if (segments.length === 0) return null;
      if (trailingBlankCount > 0) {
        const lastSeg = segments[segments.length - 1];
        if (lastSeg.kind === 'paragraph') {
          lastSeg.blankAfterCount = trailingBlankCount;
        } else if (lastSeg.items.length > 0) {
          lastSeg.items[lastSeg.items.length - 1].blankAfterCount = trailingBlankCount;
        }
      }

      return (
        <>
          {segments.map((seg, segIdx) =>
            seg.kind === 'paragraph' ? (
              <p
                key={segIdx}
                data-blank-leading={seg.isLeading && seg.blankBeforeCount > 0 ? 'true' : undefined}
                data-blank-before={formatBlankCountAttr(seg.blankBeforeCount)}
                data-blank-after={formatBlankCountAttr(seg.blankAfterCount)}
                className={paragraphClassName}
              >
                {seg.lines.join('\n')}
              </p>
            ) : (
              <div
                key={segIdx}
                data-bullet-list="true"
                data-blank-before={formatBlankCountAttr(seg.blankBeforeCount)}
                className={cleanedWrapperClass}
                style={DESCRIPTION_BULLET_LIST_STYLE}
              >
                {seg.items.map((item, idx) => (
                  <ResumeBulletItem
                    key={idx}
                    blankBeforeCount={item.blankBeforeCount}
                    blankAfterCount={item.blankAfterCount}
                    className={itemClassName}
                    markerClassName={markerClassName}
                  >
                    {item.text}
                  </ResumeBulletItem>
                ))}
              </div>
            )
          )}
        </>
      );
    }

    // Single non-bullet paragraph (keep leading and trailing blank-line counts)
    if (parsedItems.length === 1 && !parsedItems[0].isBullet) {
      const onlyItem = parsedItems[0];
      return (
        <p
          data-blank-leading={onlyItem.blankBeforeCount > 0 ? 'true' : undefined}
          data-blank-before={formatBlankCountAttr(onlyItem.blankBeforeCount)}
          data-blank-after={formatBlankCountAttr(trailingBlankCount)}
          className={paragraphClassName}
        >
          {onlyItem.raw}
        </p>
      );
    }

    // Bulleted or multiline plain text
    return (
      <div
        data-bullet-list="true"
        className={cleanedWrapperClass}
        style={DESCRIPTION_BULLET_LIST_STYLE}
      >
        {parsedItems.map((item, idx) => (
          <ResumeBulletItem
            key={idx}
            blankBeforeCount={item.blankBeforeCount}
            blankAfterCount={idx === parsedItems.length - 1 ? trailingBlankCount : 0}
            className={itemClassName}
            markerClassName={markerClassName}
          >
            {item.cleaned}
          </ResumeBulletItem>
        ))}
      </div>
    );
  }

  const rawLines = safe
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (rawLines.length === 0) return null;

  const bulletFlags = rawLines.map(hasBulletMarkerPrefix);
  const hasAnyBullet = bulletFlags.some(Boolean);
  const hasAnyNonBullet = bulletFlags.some((flag) => !flag);

  // Mixed text (e.g. a leading non-bullet sentence followed by bulleted lines):
  // render non-bullet runs as paragraphs and bullet runs as bullet lists with identical spacing rules.
  if (hasAnyBullet && hasAnyNonBullet) {
    const segments: Array<{ kind: 'paragraph' | 'bullets'; lines: string[] }> = [];
    for (let i = 0; i < rawLines.length; i++) {
      const kind: 'paragraph' | 'bullets' = bulletFlags[i] ? 'bullets' : 'paragraph';
      const cleanedLine =
        kind === 'bullets' ? rawLines[i].replace(/^[-•*]\s*/, '').trim() : rawLines[i];
      if (!cleanedLine) continue;
      const last = segments[segments.length - 1];
      if (last && last.kind === kind) {
        last.lines.push(cleanedLine);
      } else {
        segments.push({ kind, lines: [cleanedLine] });
      }
    }
    if (segments.length === 0) return null;
    return (
      <>
        {segments.map((seg, segIdx) =>
          seg.kind === 'paragraph' ? (
            <p key={segIdx} className={paragraphClassName}>
              {seg.lines.join('\n')}
            </p>
          ) : (
            <div
              key={segIdx}
              data-bullet-list="true"
              className={cleanedWrapperClass}
              style={DESCRIPTION_BULLET_LIST_STYLE}
            >
              {seg.lines.map((line, idx) => (
                <ResumeBulletItem
                  key={idx}
                  className={itemClassName}
                  markerClassName={markerClassName}
                >
                  {line}
                </ResumeBulletItem>
              ))}
            </div>
          )
        )}
      </>
    );
  }

  if (isBulletedOrMultiline(safe)) {
    const lines = parseBulletLines(safe);
    if (lines.length === 0) return null;
    return (
      <div
        data-bullet-list="true"
        className={cleanedWrapperClass}
        style={DESCRIPTION_BULLET_LIST_STYLE}
      >
        {lines.map((line, idx) => (
          <ResumeBulletItem
            key={idx}
            className={itemClassName}
            markerClassName={markerClassName}
          >
            {line}
          </ResumeBulletItem>
        ))}
      </div>
    );
  }
  return <p className={paragraphClassName}>{safe}</p>;
};
