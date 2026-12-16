import React, { useState } from 'react';
import {
  EDUCATION_SCORE_TYPES,
  EducationScoreType,
  cleanScoreValue,
  composeEducationScore,
  parseEducationScore,
} from '../../utils/educationScore';

interface EducationScoreInputProps {
  /** The stored education[].score string. */
  value?: string;
  onChange: (storedScore: string) => void;
  maxLength: number;
}

export const EducationScoreInput: React.FC<EducationScoreInputProps> = ({ value, onChange, maxLength }) => {
  const parsed = parseEducationScore(value);
  const hasStoredValue = Boolean(value && value.trim());
  const [emptyType, setEmptyType] = useState<EducationScoreType>(parsed.type);
  const type: EducationScoreType = hasStoredValue ? parsed.type : emptyType;
  const scoreValue = parsed.value;
  const meta = EDUCATION_SCORE_TYPES.find((t) => t.value === type) ?? EDUCATION_SCORE_TYPES[0];
  const tooLong = scoreValue.length > maxLength;

  return (
    <div
      className={`flex w-full rounded-lg border bg-white overflow-hidden focus-within:border-slate-900 focus-within:ring-1 focus-within:ring-slate-900 ${
        tooLong ? 'border-rose-400' : 'border-slate-300'
      }`}
    >
      <select
        aria-label="Score type"
        value={type}
        onChange={(e) => {
          const nextType = e.target.value as EducationScoreType;
          setEmptyType(nextType);
          onChange(composeEducationScore(nextType, cleanScoreValue(nextType, scoreValue)));
        }}
        className="shrink-0 w-[76px] bg-slate-50 border-0 border-r border-slate-300 pl-2 pr-0.5 py-1.5 font-medium text-slate-700 outline-none cursor-pointer"
      >
        {EDUCATION_SCORE_TYPES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
      <input
        type="text"
        inputMode={meta.numeric ? 'decimal' : 'text'}
        maxLength={maxLength}
        value={scoreValue}
        onChange={(e) => {
          const cleaned = cleanScoreValue(type, e.target.value).slice(0, maxLength);
          onChange(composeEducationScore(type, cleaned));
        }}
        placeholder={meta.placeholder}
        aria-label="Score value"
        className="min-w-0 flex-1 border-0 bg-transparent px-2.5 py-1.5 outline-none"
      />
    </div>
  );
};
