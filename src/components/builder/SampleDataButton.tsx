import React from 'react';
import { Sparkles, Check } from 'lucide-react';

interface SampleDataButtonProps {
  visible: boolean;
  active: boolean;
  onClick: () => void;
  className?: string;
}

export const SampleDataButton: React.FC<SampleDataButtonProps> = ({
  visible,
  active,
  onClick,
  className = '',
}) => {
  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label="Sample data"
      data-sample-data-btn="true"
      title={
        active
          ? 'Click to remove sample data and reset to empty'
          : 'Fill this document with sample data'
      }
      className={`h-10 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 w-10 min-[360px]:w-auto min-[360px]:px-3 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] focus-visible:ring-offset-1 ${
        active
          ? 'bg-[#0066FF] hover:bg-[#0055D6] text-white border border-[#0066FF]'
          : 'text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300'
      } ${className}`}
    >
      {active ? (
        <>
          <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
          <span className="hidden min-[360px]:inline">Sample data on</span>
        </>
      ) : (
        <>
          <Sparkles className="w-3.5 h-3.5 text-[#0066FF] shrink-0" />
          <span className="hidden min-[360px]:inline">Sample data</span>
        </>
      )}
    </button>
  );
};
