import { useEffect, useMemo, useState, type JSX } from 'react';
import { CalendarClock, Flame, SlidersHorizontal, TrendingDown, X } from 'lucide-react';
import type { CutSummary, UserConfig } from '../types';
import { simulateWhatIf } from '../engine/metrics';
import { formatShortDate } from '../utils/dates';

export interface WhatIfModalProps {
  isOpen: boolean;
  summary: CutSummary;
  config: UserConfig;
  onClose: () => void;
}

const DEFAULT_DELTA_KCAL = 1000;
const SLIDER_MIN = -1500;
const SLIDER_MAX = 2500;
const SLIDER_STEP = 50;
const MAX_ABS_KCAL = 10000;

export function WhatIfModal({
  isOpen,
  summary,
  config,
  onClose,
}: WhatIfModalProps): JSX.Element | null {
  const [deltaKcal, setDeltaKcal] = useState<number>(DEFAULT_DELTA_KCAL);
  const [sign, setSign] = useState<1 | -1>(1);
  const [magnitudeInput, setMagnitudeInput] = useState<string>(String(DEFAULT_DELTA_KCAL));

  // Reset to +1000 kcal each time the simulator sheet opens
  useEffect(() => {
    if (isOpen) {
      setDeltaKcal(DEFAULT_DELTA_KCAL);
      setSign(1);
      setMagnitudeInput(String(DEFAULT_DELTA_KCAL));
    }
  }, [isOpen]);

  // Lock background scroll & support Escape key dismiss
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const simulation = useMemo(
    () => simulateWhatIf(summary, deltaKcal),
    [summary, deltaKcal]
  );

  if (!isOpen) return null;

  const padelPresetBurn = -Math.abs(config.activities.padel15hKcal || 600);
  const quickChips = [
    { delta: padelPresetBurn, label: '+1.5h Padel' },
    { delta: 500, label: 'Extra Meal' },
    { delta: 1000, label: 'Social Dinner' },
    { delta: 1500, label: 'Big Night' },
  ];

  const applyDelta = (next: number): void => {
    const clamped = Math.max(-MAX_ABS_KCAL, Math.min(MAX_ABS_KCAL, Math.round(next)));
    setDeltaKcal(clamped);
    setSign(clamped < 0 ? -1 : 1);
    setMagnitudeInput(String(Math.abs(clamped)));
  };

  const handleFlipSign = (): void => {
    const nextSign: 1 | -1 = sign === 1 ? -1 : 1;
    setSign(nextSign);
    const digits = magnitudeInput.replace(/\D/g, '');
    const mag = digits ? Math.min(MAX_ABS_KCAL, Number.parseInt(digits, 10)) : 0;
    setDeltaKcal(mag === 0 ? 0 : nextSign * mag);
  };

  const handleMagnitudeChange = (raw: string): void => {
    const digits = raw.replace(/\D/g, '').slice(0, 5);
    if (!digits) {
      setMagnitudeInput('');
      setDeltaKcal(0);
      return;
    }
    const parsed = Math.min(MAX_ABS_KCAL, Number.parseInt(digits, 10));
    setMagnitudeInput(String(parsed));
    setDeltaKcal(parsed === 0 ? 0 : sign * parsed);
  };

  const sliderValue = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, deltaKcal));

  const isSurplusDelta = deltaKcal > 0;
  const isDeficitDelta = deltaKcal < 0;

  const deltaDays = simulation.deltaDaysExact;
  let dayBadgeText = '0.0 days';
  let dayBadgeClass = 'bg-zinc-800/90 border-zinc-700/70 text-zinc-300';
  if (deltaDays !== null && deltaDays > 0) {
    dayBadgeText = `+${deltaDays.toFixed(1)} days`;
    dayBadgeClass = 'bg-rose-500/15 border-rose-500/35 text-rose-300';
  } else if (deltaDays !== null && deltaDays < 0) {
    dayBadgeText = `${deltaDays.toFixed(1)} days`;
    dayBadgeClass = 'bg-teal-500/15 border-teal-500/35 text-teal-300';
  }

  let finishComparisonText: string;
  if (simulation.baselineFinishDate && simulation.simulatedFinishDate) {
    finishComparisonText = `${formatShortDate(simulation.baselineFinishDate)} → ${formatShortDate(
      simulation.simulatedFinishDate
    )}`;
  } else if (simulation.simulatedRemainingDebtKcal <= 0) {
    finishComparisonText = 'Debt cleared';
  } else {
    const baseLabel =
      simulation.baselineDaysRemaining !== null
        ? `${simulation.baselineDaysRemaining}d`
        : '> 1 yr';
    const simLabel =
      simulation.simulatedDaysRemaining !== null
        ? `${simulation.simulatedDaysRemaining}d`
        : '> 1 yr';
    finishComparisonText = `${baseLabel} → ${simLabel}`;
  }

  let neutralizationText = 'Baseline pace unchanged';
  if (deltaKcal > 0) {
    neutralizationText = `Hold -${simulation.neutralize3DayDailyDeficitKcal.toLocaleString()} kcal/day for 3 days (+${Math.abs(
      simulation.neutralize3DayExtraPerDayKcal
    ).toLocaleString()}/day tighter) to erase the impact`;
  } else if (deltaKcal < 0) {
    neutralizationText = `Banks ${Math.abs(deltaKcal).toLocaleString()} kcal ahead — adds +${Math.abs(
      simulation.neutralize3DayExtraPerDayKcal
    ).toLocaleString()} kcal/day buffer over 3 days`;
  }

  const paceSourceLabel =
    simulation.paceSource === 'rolling7d' ? '7d pace' : 'planned pace';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="what-if-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md mx-auto bg-[#121216] border-t sm:border border-[#23232B] rounded-t-3xl sm:rounded-3xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Centered Top Drag-Handle Cue */}
        <div className="flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        {/* Sticky Sheet Header */}
        <div className="flex items-center justify-between gap-2.5 px-4 pt-1 pb-3 border-b border-[#23232B] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-teal-500/12 border border-teal-500/30 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4 text-teal-300" />
            </div>
            <div className="min-w-0">
              <h2
                id="what-if-modal-title"
                className="text-base font-semibold tracking-tight text-zinc-100 leading-tight truncate"
              >
                What-If Simulator
              </h2>
              <p className="text-[11px] text-zinc-400 leading-tight mt-0.5 truncate">
                Zero-mutation impact preview
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close What-If Simulator"
            className="shrink-0 w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl bg-zinc-900 border border-[#23232B] flex items-center justify-center text-zinc-400 hover:text-zinc-100 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="overflow-y-auto overscroll-contain px-4 pt-3.5 pb-5 safe-bottom space-y-4 flex-1">
          {/* Quick-Select Chips */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500">
              Quick Scenarios
            </span>
            <div className="grid grid-cols-2 min-[380px]:grid-cols-4 gap-1.5">
              {quickChips.map((chip) => {
                const isSelected = deltaKcal === chip.delta;
                const isNeg = chip.delta < 0;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => applyDelta(chip.delta)}
                    className={`min-h-[48px] min-w-0 px-1.5 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform ${
                      isSelected
                        ? isNeg
                          ? 'bg-teal-500/15 border-teal-500/55 text-teal-200'
                          : 'bg-rose-500/15 border-rose-500/55 text-rose-200'
                        : 'bg-[#16161C] border-[#252530] text-zinc-300 hover:bg-[#1C1C24]'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold tabular-nums leading-tight ${
                        isSelected
                          ? ''
                          : isNeg
                            ? 'text-teal-300'
                            : 'text-rose-300'
                      }`}
                    >
                      {chip.delta > 0
                        ? `+${chip.delta.toLocaleString()}`
                        : chip.delta.toLocaleString()}
                    </span>
                    <span className="text-[10px] leading-tight text-zinc-400 truncate max-w-full">
                      {chip.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Signed Numeric Input + Range Slider */}
          <div className="rounded-2xl bg-[#0D0D11] border border-[#22222C] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="what-if-kcal-input"
                className="text-xs font-medium text-zinc-400"
              >
                Calorie Delta
              </label>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  isSurplusDelta
                    ? 'text-rose-400'
                    : isDeficitDelta
                      ? 'text-teal-400'
                      : 'text-zinc-400'
                }`}
              >
                {deltaKcal > 0
                  ? `+${deltaKcal.toLocaleString()} kcal intake`
                  : deltaKcal < 0
                    ? `${deltaKcal.toLocaleString()} kcal burn`
                    : '±0 kcal'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleFlipSign}
                aria-label={`Toggle calorie delta sign (currently ${sign === 1 ? 'plus surplus' : 'minus burn'})`}
                className={`min-h-[44px] min-w-[52px] px-2.5 rounded-xl border text-sm font-semibold tabular-nums active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform shrink-0 ${
                  sign === 1
                    ? 'bg-rose-500/12 border-rose-500/40 text-rose-300'
                    : 'bg-teal-500/12 border-teal-500/40 text-teal-300'
                }`}
              >
                {sign === 1 ? '+ / −' : '− / +'}
              </button>

              <div className="flex-1 min-w-0 h-[44px] rounded-xl bg-[#121216] border border-[#272732] focus-within:border-teal-500/60 px-3 flex items-center gap-1.5 transition">
                <span
                  aria-hidden="true"
                  className={`text-base font-semibold tabular-nums shrink-0 ${
                    deltaKcal === 0
                      ? 'text-zinc-500'
                      : sign === 1
                        ? 'text-rose-400'
                        : 'text-teal-400'
                  }`}
                >
                  {deltaKcal === 0 ? '±' : sign === 1 ? '+' : '−'}
                </span>
                <input
                  id="what-if-kcal-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  value={magnitudeInput}
                  onChange={(e) => handleMagnitudeChange(e.target.value)}
                  placeholder="0"
                  className="w-full min-w-0 bg-transparent text-base font-semibold tabular-nums text-zinc-50 placeholder:text-zinc-600 outline-none"
                />
                <span className="text-xs font-medium text-zinc-500 shrink-0">kcal</span>
              </div>
            </div>

            {/* Smooth Range Slider (-1500 to +2500, step 50) */}
            <div className="pt-0.5">
              <input
                type="range"
                aria-label="Calorie delta slider"
                min={SLIDER_MIN}
                max={SLIDER_MAX}
                step={SLIDER_STEP}
                value={sliderValue}
                onChange={(e) => applyDelta(Number(e.target.value))}
                className="w-full h-11 accent-teal-400 cursor-pointer"
              />
              <div className="flex items-center justify-between text-[10px] font-medium text-zinc-500 tabular-nums -mt-1.5">
                <span>-1,500</span>
                <span>0</span>
                <span>+2,500 kcal</span>
              </div>
            </div>
          </div>

          {/* Live Readouts (Zero Mutation) */}
          <div className="space-y-2.5">
            {/* 1. Projected Finish Impact */}
            <div className="rounded-2xl bg-[#0D0D11] border border-[#22222C] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CalendarClock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400 truncate">
                    Finish Impact
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${dayBadgeClass}`}
                >
                  {dayBadgeText}
                </span>
              </div>

              <div className="text-lg font-semibold text-zinc-50 tabular-nums tracking-tight">
                {finishComparisonText}
              </div>

              <div className="text-[11px] text-zinc-500 tabular-nums">
                At {paceSourceLabel} (-{Math.round(simulation.paceUsedKcalPerDay).toLocaleString()}{' '}
                kcal/day)
              </div>
            </div>

            {/* 2. Updated Remaining Debt */}
            <div className="rounded-2xl bg-[#0D0D11] border border-[#22222C] p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
                  <Flame className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span className="truncate">Updated Remaining Debt</span>
                </div>
                <div className="text-sm font-semibold text-zinc-100 tabular-nums mt-1">
                  {Math.round(simulation.baselineRemainingDebtKcal).toLocaleString()} →{' '}
                  <span
                    className={
                      isSurplusDelta
                        ? 'text-rose-300'
                        : isDeficitDelta
                          ? 'text-teal-300'
                          : 'text-zinc-100'
                    }
                  >
                    {Math.round(simulation.simulatedRemainingDebtKcal).toLocaleString()} kcal
                  </span>
                </div>
              </div>
            </div>

            {/* 3. 3-Day Neutralization Plan */}
            <div
              className={`rounded-2xl border p-3.5 space-y-1 ${
                isSurplusDelta
                  ? 'bg-amber-500/[0.07] border-amber-500/25'
                  : isDeficitDelta
                    ? 'bg-teal-500/[0.07] border-teal-500/25'
                    : 'bg-[#0D0D11] border-[#22222C]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-300">
                <TrendingDown
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isSurplusDelta
                      ? 'text-amber-400'
                      : isDeficitDelta
                        ? 'text-teal-400'
                        : 'text-zinc-400'
                  }`}
                />
                <span>3-Day Neutralization Plan</span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-200 tabular-nums">
                {neutralizationText}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-center text-zinc-500">
            Preview only — nothing is saved to your CutLedger log.
          </p>
        </div>
      </div>
    </div>
  );
}
