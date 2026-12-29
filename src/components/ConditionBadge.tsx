import {
  CLOTH_CONDITION_GRADES,
  CONDITION_GRADE_META,
} from '../lib/conditionSystem';
import type { ClothConditionGrade } from '../types/marketplace';

/**
 * Clean archival condition tag showing a garment's grade (Minted, Slight use, Worn, Thrift)
 * with an optional 4-bar wear meter. No decorative dots or all-caps shouting.
 */
export function ConditionBadge({
  grade,
  showMeter = false,
  size = 'sm',
  className = '',
}: {
  grade: ClothConditionGrade;
  showMeter?: boolean;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const meta = CONDITION_GRADE_META[grade];
  const sizeClass =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10.5px] gap-1.5'
      : size === 'md'
        ? 'px-2.5 py-1 text-xs gap-2'
        : 'px-2 py-0.5 text-[11px] gap-1.5';

  return (
    <span
      title={`${meta.grade} (${meta.stampCode}) — ${meta.tagline}`}
      className={`inline-flex items-center rounded-md font-sans font-extrabold uppercase tracking-[0.06em] leading-none whitespace-nowrap ${sizeClass} ${meta.badgeClass} ${className}`}
    >
      <span>{meta.grade}</span>
      {showMeter && (
        <span className="inline-flex items-center gap-0.5" aria-hidden="true">
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={`w-1 h-2 rounded-[1px] ${
                step <= meta.level ? meta.dotColorClass : 'bg-current opacity-20'
              }`}
            />
          ))}
        </span>
      )}
    </span>
  );
}

/**
 * Full 4-tier visual garment condition scale for Product Detail & Seller guides.
 * Highlights where the current piece sits from Thrift (C) -> Worn (B) -> Slight use (A) -> Minted (A+).
 */
export function ConditionScaleCard({
  grade,
  defectNote,
}: {
  grade: ClothConditionGrade;
  defectNote?: string | null;
}) {
  const activeMeta = CONDITION_GRADE_META[grade];
  const orderedScale: ClothConditionGrade[] = ['Thrift', 'Worn', 'Slight use', 'Minted'];

  return (
    <div
      className={`rounded-xl border-[1.5px] p-4 space-y-3 ${activeMeta.borderActiveClass} ${activeMeta.surfaceTintClass}`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-2">
          <span className="text-xs font-medium text-brand-muted">
            Condition grade
          </span>
          <ConditionBadge grade={grade} size="sm" />
        </div>
        <span className="text-xs font-mono font-medium text-brand-ink tabular-nums">
          {activeMeta.stampCode} · {activeMeta.level}/4
        </span>
      </div>

      {/* 4-step segmented condition bar */}
      <div
        className="grid grid-cols-4 gap-2"
        role="img"
        aria-label={`Condition grade: ${grade}, ${activeMeta.level} out of 4`}
      >
        {orderedScale.map((stepGrade) => {
          const stepMeta = CONDITION_GRADE_META[stepGrade];
          const isCurrent = stepGrade === grade;
          const isFilled = stepMeta.level <= activeMeta.level;
          return (
            <div key={stepGrade} className="space-y-1.5">
              <div
                className={`h-1.5 rounded-xs transition-colors ${
                  isFilled ? activeMeta.dotColorClass : 'bg-brand-border'
                }`}
              />
              <p
                className={`text-[11px] text-center leading-tight truncate ${
                  isCurrent ? 'font-semibold text-brand-ink' : 'text-brand-muted'
                }`}
              >
                {stepGrade}
              </p>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-brand-ink/90 leading-relaxed">
        <strong className="font-semibold">{activeMeta.shortTag}:</strong> {activeMeta.description}
      </p>

      {defectNote && defectNote.trim().length > 0 && (
        <p className="text-xs text-brand-muted border-t border-brand-border/70 pt-2.5">
          <strong className="text-brand-ink font-semibold">Wear note:</strong> {defectNote}
        </p>
      )}
    </div>
  );
}

/**
 * Interactive 4-tier vintage cloth condition selector for Seller Add Listing & Admin forms.
 */
export function ConditionGradePicker({
  value,
  onChange,
  idPrefix = 'cond-grade',
}: {
  value: ClothConditionGrade;
  onChange: (next: ClothConditionGrade) => void;
  idPrefix?: string;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Cloth condition grade">
      {CLOTH_CONDITION_GRADES.map((grade) => {
        const meta = CONDITION_GRADE_META[grade];
        const selected = value === grade;
        return (
          <button
            key={`${idPrefix}-${grade}`}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(grade)}
            className={`text-left rounded-xl p-3.5 border-[1.5px] transition-[border-color,background-color,box-shadow,transform] duration-150 active:translate-y-[1px] cursor-pointer space-y-1.5 ${
              selected
                ? `${meta.borderActiveClass} ${meta.surfaceTintClass} shadow-[var(--th-shadow-sm)]`
                : 'border-brand-border bg-brand-surface hover:border-brand-border-strong'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <ConditionBadge grade={grade} showMeter size="sm" />
              <span className="text-[11px] font-mono font-medium text-brand-muted tabular-nums">
                {meta.stampCode}
              </span>
            </div>
            <p className="text-xs font-semibold text-brand-ink leading-snug">{meta.tagline}</p>
            <p className="text-[11px] text-brand-muted leading-snug line-clamp-2">
              {meta.shortTag}
            </p>
          </button>
        );
      })}
    </div>
  );
}
