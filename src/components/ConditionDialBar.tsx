import { useState } from 'react';
import { motion } from 'motion/react';
import { useAccessibility } from '../context/AccessibilityContext';
import { CONDITION_GRADE_META } from '../lib/conditionSystem';
import type { ClothConditionGrade } from '../types/marketplace';
import { ConditionBadge } from './ConditionBadge';

const DIAL_STOPS: readonly (ClothConditionGrade | 'All')[] = [
  'All',
  'Thrift',
  'Worn',
  'Slight use',
  'Minted',
] as const;

const ASCENDING_GRADES: readonly ClothConditionGrade[] = [
  'Thrift',
  'Worn',
  'Slight use',
  'Minted',
] as const;

type DialMode = 'exact' | 'atLeast';

interface ConditionDialBarProps {
  selectedConditions: ClothConditionGrade[];
  conditionCounts: Record<ClothConditionGrade, number>;
  totalCount: number;
  onChangeConditions: (next: ClothConditionGrade[]) => void;
}

const STOP_ACCENT_TOKEN: Record<ClothConditionGrade | 'All', string> = {
  All: 'var(--th-primary)',
  Thrift: 'var(--th-accent-terracotta)',
  Worn: 'var(--th-accent-amber)',
  'Slight use': 'var(--th-accent-blue)',
  Minted: 'var(--th-accent-emerald)',
};

function inferDialState(selected: ClothConditionGrade[]): {
  index: number;
  mode: DialMode;
  isCustomMulti: boolean;
} {
  if (selected.length === 0) {
    return { index: 0, mode: 'exact', isCustomMulti: false };
  }
  if (selected.length === 1) {
    const idx = DIAL_STOPS.indexOf(selected[0]);
    return { index: idx >= 0 ? idx : 0, mode: 'exact', isCustomMulti: false };
  }
  // Check if selected matches a contiguous upper range ("this grade or better")
  const indices = selected
    .map((g) => ASCENDING_GRADES.indexOf(g))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);
  const minIdx = indices[0];
  const isContiguousToTop =
    indices.length === ASCENDING_GRADES.length - minIdx &&
    indices[indices.length - 1] === ASCENDING_GRADES.length - 1;

  if (isContiguousToTop) {
    return { index: minIdx + 1, mode: 'atLeast', isCustomMulti: false };
  }
  return { index: indices[0] + 1, mode: 'exact', isCustomMulti: true };
}

export function ConditionDialBar({
  selectedConditions,
  conditionCounts,
  totalCount,
  onChangeConditions,
}: ConditionDialBarProps) {
  const { preferences } = useAccessibility();
  const inferred = inferDialState(selectedConditions);
  const [preferredMode, setPreferredMode] = useState<DialMode>(inferred.mode);
  const [isDragging, setIsDragging] = useState(false);

  const prefersReducedMotion =
    preferences.reduceMotion ||
    (typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const activeIndex = inferred.index;
  const activeMode: DialMode =
    selectedConditions.length > 1 && !inferred.isCustomMulti
      ? 'atLeast'
      : selectedConditions.length === 1 && selectedConditions[0] !== 'Minted'
        ? 'exact'
        : preferredMode;

  const activeStop = DIAL_STOPS[activeIndex];
  const activeMeta = activeStop === 'All' ? null : CONDITION_GRADE_META[activeStop];
  const percent = (activeIndex / (DIAL_STOPS.length - 1)) * 100;
  const accentColor = STOP_ACCENT_TOKEN[activeStop];

  const applyStop = (nextIndex: number, mode: DialMode) => {
    const stop = DIAL_STOPS[nextIndex];
    if (!stop || stop === 'All') {
      onChangeConditions([]);
      return;
    }
    if (mode === 'atLeast') {
      const startIdx = ASCENDING_GRADES.indexOf(stop);
      onChangeConditions(ASCENDING_GRADES.slice(startIdx));
      return;
    }
    onChangeConditions([stop]);
  };

  const handleModeToggle = (nextMode: DialMode) => {
    setPreferredMode(nextMode);
    if (activeIndex > 0) {
      applyStop(activeIndex, nextMode);
    }
  };

  const matchingCount =
    selectedConditions.length === 0
      ? totalCount
      : selectedConditions.reduce((sum, g) => sum + (conditionCounts[g] ?? 0), 0);

  const fillLeft =
    activeIndex === 0 ? 0 : activeMode === 'atLeast' ? percent : 0;
  const fillWidth =
    activeIndex === 0 ? 0 : activeMode === 'atLeast' ? 100 - percent : percent;

  const ariaValueText =
    activeStop === 'All'
      ? `All condition grades, ${totalCount} pieces`
      : activeMode === 'atLeast' && activeStop !== 'Minted'
        ? `${activeStop} or better, ${matchingCount} pieces`
        : `${activeStop} (${activeMeta?.stampCode}) — ${activeMeta?.shortTag}, ${matchingCount} pieces`;

  return (
    <div className="rounded-xl bg-brand-surface border-2 border-brand-border-strong shadow-[var(--th-shadow-sm)] px-3.5 py-2.5 sm:px-4 sm:py-3 space-y-2">
      {/* Header Row: Selected Grade Live Readout + Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <h2 className="font-sans font-bold text-xs sm:text-[13px] text-brand-ink leading-tight">
            Cloth condition
          </h2>
          {inferred.isCustomMulti ? (
            <span className="text-xs font-medium text-brand-green">
              {selectedConditions.length} grades selected
            </span>
          ) : activeMeta ? (
            <div className="inline-flex items-center gap-1.5">
              <ConditionBadge grade={activeMeta.grade} size="xs" />
              {activeMode === 'atLeast' && activeMeta.grade !== 'Minted' && (
                <span className="text-xs font-medium text-brand-muted">&amp; better</span>
              )}
            </div>
          ) : (
            <span className="text-xs text-brand-muted">All grades</span>
          )}
          <span className="text-xs font-mono text-brand-muted tabular-nums">
            · {matchingCount} {matchingCount === 1 ? 'piece' : 'pieces'}
          </span>
          {activeMeta && (
            <span className="hidden md:inline text-xs text-brand-muted truncate">
              — {activeMeta.shortTag}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
          {/* Exact vs Or better segmented switch */}
          <div
            role="group"
            aria-label="Condition matching mode"
            className="inline-flex items-center p-0.5 rounded-[0.5rem] bg-brand-surface-alt border-[1.5px] border-brand-border"
          >
            <button
              type="button"
              aria-pressed={activeMode === 'exact'}
              onClick={() => handleModeToggle('exact')}
              className={`min-h-[30px] px-2.5 py-0.5 rounded-[0.375rem] text-[11px] font-semibold transition-colors cursor-pointer ${
                activeMode === 'exact'
                  ? 'bg-brand-surface text-brand-ink border border-brand-border-strong/25'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              Exact
            </button>
            <button
              type="button"
              aria-pressed={activeMode === 'atLeast'}
              onClick={() => handleModeToggle('atLeast')}
              className={`min-h-[30px] px-2.5 py-0.5 rounded-[0.375rem] text-[11px] font-semibold transition-colors cursor-pointer ${
                activeMode === 'atLeast'
                  ? 'bg-brand-surface text-brand-ink border border-brand-border-strong/25'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              Or better
            </button>
          </div>

          {selectedConditions.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeConditions([])}
              className="min-h-[30px] px-1 text-xs font-semibold text-brand-terracotta hover:underline cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Tactile Dial Track */}
      <div className="select-none">
        <div className="relative h-7 flex items-center">
          {/* Rail anchored to centers of the 5 equal label columns (10% .. 90%) */}
          <div className="relative w-[80%] mx-auto h-1.5 rounded-full bg-brand-stone">
            {/* Solid Active Fill Segment (zero gradient) */}
            <motion.div
              className="absolute top-0 bottom-0 rounded-full"
              style={{ backgroundColor: accentColor }}
              initial={false}
              animate={{
                left: `${fillLeft}%`,
                width: `${fillWidth}%`,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 420, damping: 34 }
              }
            />

            {/* Precision Notch Detents */}
            {DIAL_STOPS.map((stop, idx) => {
              const stopPct = (idx / (DIAL_STOPS.length - 1)) * 100;
              const isIncluded =
                stop !== 'All' && selectedConditions.includes(stop);
              const isCurrent = idx === activeIndex;
              return (
                <span
                  key={`notch-${stop}`}
                  aria-hidden="true"
                  style={{
                    left: `${stopPct}%`,
                    backgroundColor:
                      isIncluded && !isCurrent ? accentColor : undefined,
                  }}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors ${
                    isCurrent
                      ? 'w-2 h-2 opacity-0'
                      : isIncluded
                        ? 'w-2.5 h-2.5 ring-2 ring-brand-surface'
                        : 'w-2 h-2 bg-brand-border'
                  }`}
                />
              );
            })}

            {/* Physical-Style Draggable Dial Knob */}
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-brand-surface border-[2.5px] flex items-center justify-center gap-[2px] shadow-[var(--th-shadow-sm)]"
              style={{ borderColor: accentColor }}
              initial={false}
              animate={{
                left: `${percent}%`,
                scale: isDragging && !prefersReducedMotion ? 1.12 : 1,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 440, damping: 30 }
              }
            >
              <span
                className="w-[1.5px] h-2 rounded-full opacity-55"
                style={{ backgroundColor: accentColor }}
              />
              <span
                className="w-[1.5px] h-2.5 rounded-full"
                style={{ backgroundColor: accentColor }}
              />
              <span
                className="w-[1.5px] h-2 rounded-full opacity-55"
                style={{ backgroundColor: accentColor }}
              />
            </motion.div>

            {/* Native Range Input for Smooth Mouse, Touch & Keyboard Control */}
            <input
              type="range"
              min={0}
              max={DIAL_STOPS.length - 1}
              step={1}
              value={activeIndex}
              aria-label="Select cloth condition grade"
              aria-valuetext={ariaValueText}
              onPointerDown={() => setIsDragging(true)}
              onPointerUp={() => setIsDragging(false)}
              onPointerCancel={() => setIsDragging(false)}
              onBlur={() => setIsDragging(false)}
              onChange={(e) => {
                const next = Number(e.target.value);
                applyStop(next, activeMode);
              }}
              className="absolute -inset-x-4 -top-4 h-10 w-[calc(100%+2rem)] opacity-0 cursor-grab active:cursor-grabbing z-10 m-0"
            />
          </div>
        </div>

        {/* 5 Clickable Stop Labels Aligned Dead-Center Below Each Notch */}
        <div className="grid grid-cols-5">
          {DIAL_STOPS.map((stop, idx) => {
            const isSelected = idx === activeIndex && !inferred.isCustomMulti;
            const isIncluded =
              stop !== 'All' && selectedConditions.includes(stop);
            const count =
              stop === 'All' ? totalCount : (conditionCounts[stop] ?? 0);
            const code =
              stop === 'All' ? null : CONDITION_GRADE_META[stop].stampCode;

            return (
              <button
                key={`label-${stop}`}
                type="button"
                onClick={() => applyStop(idx, activeMode)}
                aria-pressed={isSelected}
                className="group flex flex-col items-center gap-0.5 min-h-[38px] justify-center py-1 rounded-[0.5rem] text-center cursor-pointer transition-colors"
              >
                <span
                  className={`text-[11px] leading-tight transition-colors ${
                    isSelected
                      ? 'font-bold text-brand-ink'
                      : isIncluded
                        ? 'font-semibold text-brand-ink/85'
                        : 'font-medium text-brand-muted group-hover:text-brand-ink'
                  }`}
                >
                  {stop}
                </span>
                <span className="text-[10px] font-mono text-brand-muted tabular-nums leading-none">
                  {code ? `${code} · ${count}` : count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
