import { useEffect, useMemo, useState, type JSX } from 'react';
import { motion } from 'framer-motion';
import { CalendarClock, Flame, SlidersHorizontal, TrendingDown, X } from 'lucide-react';
import type { CutSummary, UserConfig } from '../types';
import { simulateWhatIf } from '../engine/metrics';
import { formatShortDate } from '../utils/dates';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { GlassBottomSheet } from '../ui/GlassBottomSheet';
import { useMotionPresets } from '../ui/motion';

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
  const { snappy, tap } = useMotionPresets();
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

  const simulation = useMemo(
    () => simulateWhatIf(summary, deltaKcal),
    [summary, deltaKcal]
  );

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
  let dayBadgeClass = 'bg-[#EDEAE3] border-[#1C1917]/[0.08] text-[#57534E]';
  if (deltaDays !== null && deltaDays > 0) {
    dayBadgeText = `+${deltaDays.toFixed(1)} days`;
    dayBadgeClass = 'bg-[#A85549]/[0.10] border-[#A85549]/25 text-[#96463B]';
  } else if (deltaDays !== null && deltaDays < 0) {
    dayBadgeText = `${deltaDays.toFixed(1)} days`;
    dayBadgeClass = 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445]';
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

  const sheetHeader = (
    <div className="flex items-center justify-between gap-2.5 px-5 pt-1 pb-3.5 border-b border-[#1C1917]/[0.07]">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-full revolut-pill-well flex items-center justify-center shrink-0">
          <SlidersHorizontal className="w-4 h-4 text-[#4A6B82]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold tracking-tight text-[#1C1917] leading-tight truncate">
            What-If Simulator
          </h2>
          <p className="text-[11px] text-[#78716C] leading-tight mt-0.5 truncate">
            Zero-mutation impact preview
          </p>
        </div>
      </div>

      <motion.button
        type="button"
        whileTap={tap}
        transition={snappy}
        onClick={onClose}
        aria-label="Close What-If Simulator"
        className="shrink-0 w-11 h-11 min-h-[44px] min-w-[44px] rounded-full revolut-pill-well flex items-center justify-center text-[#57534E] hover:text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50"
      >
        <X className="w-5 h-5" />
      </motion.button>
    </div>
  );

  return (
    <GlassBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="What-If Simulator"
      header={sheetHeader}
    >
      <div className="px-5 pt-4 pb-6 space-y-4">
        {/* Quick-Select Scenario Chips */}
        <div className="space-y-2">
          <span className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#78716C]">
            Quick Scenarios
          </span>
          <div className="grid grid-cols-2 min-[380px]:grid-cols-4 gap-2">
            {quickChips.map((chip) => {
              const isSelected = deltaKcal === chip.delta;
              const isNeg = chip.delta < 0;
              return (
                <motion.button
                  key={chip.label}
                  type="button"
                  whileTap={tap}
                  transition={snappy}
                  aria-pressed={isSelected}
                  onClick={() => applyDelta(chip.delta)}
                  className={`min-h-[50px] min-w-0 px-2 py-1.5 rounded-[18px] border flex flex-col items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                    isSelected
                      ? isNeg
                        ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/35 text-[#2F5445] shadow-sm'
                        : 'bg-[#A85549]/[0.11] border-[#A85549]/35 text-[#96463B] shadow-sm'
                      : 'bg-white/75 border-[#1C1917]/[0.09] text-[#1C1917] hover:bg-white'
                  }`}
                >
                  <span
                    className={`text-xs font-semibold tabular-nums leading-tight ${
                      isSelected
                        ? ''
                        : isNeg
                          ? 'text-[#2F5445]'
                          : 'text-[#96463B]'
                    }`}
                  >
                    {chip.delta > 0
                      ? `+${chip.delta.toLocaleString()}`
                      : chip.delta.toLocaleString()}
                  </span>
                  <span className="text-[10px] leading-tight text-[#78716C] truncate max-w-full">
                    {chip.label}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Signed Numeric Input + Range Slider */}
        <div className="revolut-tile p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="what-if-kcal-input"
              className="text-xs font-medium text-[#57534E]"
            >
              Calorie Delta
            </label>
            <span
              className={`text-xs font-semibold tabular-nums ${
                isSurplusDelta
                  ? 'text-[#96463B]'
                  : isDeficitDelta
                    ? 'text-[#2F5445]'
                    : 'text-[#57534E]'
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
            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={handleFlipSign}
              aria-label={`Toggle calorie delta sign (currently ${sign === 1 ? 'plus surplus' : 'minus burn'})`}
              className={`min-h-[44px] min-w-[54px] px-3 rounded-full border text-sm font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 shrink-0 transition-colors ${
                sign === 1
                  ? 'bg-[#A85549]/[0.10] border-[#A85549]/30 text-[#96463B]'
                  : 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/30 text-[#2F5445]'
              }`}
            >
              {sign === 1 ? '+ / −' : '− / +'}
            </motion.button>

            <div className="flex-1 min-w-0 h-[44px] rounded-2xl bg-white/80 border border-[#1C1917]/[0.10] focus-within:border-[#3F6A58]/55 px-3 flex items-center gap-1.5 transition-colors">
              <span
                aria-hidden="true"
                className={`text-base font-semibold tabular-nums shrink-0 ${
                  deltaKcal === 0
                    ? 'text-[#78716C]'
                    : sign === 1
                      ? 'text-[#96463B]'
                      : 'text-[#2F5445]'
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
                className="w-full min-w-0 bg-transparent text-base font-semibold tabular-nums text-[#1C1917] placeholder:text-[#A8A29E] outline-none"
              />
              <span className="text-xs font-medium text-[#78716C] shrink-0">kcal</span>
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
              className="w-full h-11 accent-[#2F5445] cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] font-medium text-[#78716C] tabular-nums -mt-1.5">
              <span>-1,500</span>
              <span>0</span>
              <span>+2,500 kcal</span>
            </div>
          </div>
        </div>

        {/* Live Readouts (Zero Mutation) */}
        <div className="space-y-2.5">
          {/* 1. Finish Impact */}
          <div className="revolut-tile p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <CalendarClock className="w-3.5 h-3.5 text-[#4A6B82] shrink-0" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] truncate">
                  Finish Impact
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${dayBadgeClass}`}
              >
                {dayBadgeText}
              </span>
            </div>

            <div className="text-lg font-bold text-[#1C1917] tabular-nums tracking-tight">
              {finishComparisonText}
            </div>

            <div className="text-[11px] text-[#78716C] tabular-nums">
              At {paceSourceLabel} (-{Math.round(simulation.paceUsedKcalPerDay).toLocaleString()}{' '}
              kcal/day)
            </div>
          </div>

          {/* 2. Updated Remaining Debt */}
          <div className="revolut-tile p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E]">
                <Flame className="w-3.5 h-3.5 text-[#3F6A58] shrink-0" />
                <span className="truncate">Updated Remaining Debt</span>
              </div>
              <div className="text-[15px] font-semibold text-[#1C1917] tabular-nums mt-1">
                {Math.round(simulation.baselineRemainingDebtKcal).toLocaleString()} →{' '}
                <span
                  className={
                    isSurplusDelta
                      ? 'text-[#96463B]'
                      : isDeficitDelta
                        ? 'text-[#2F5445]'
                        : 'text-[#1C1917]'
                  }
                >
                  <AnimatedNumber value={Math.round(simulation.simulatedRemainingDebtKcal)} /> kcal
                </span>
              </div>
            </div>
          </div>

          {/* 3. 3-Day Neutralization Plan */}
          <div
            className={`rounded-[20px] border p-4 space-y-1 ${
              isSurplusDelta
                ? 'bg-[#B07D48]/[0.11] border-[#B07D48]/25'
                : isDeficitDelta
                  ? 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25'
                  : 'revolut-tile'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E]">
              <TrendingDown
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSurplusDelta
                    ? 'text-[#8F6334]'
                    : isDeficitDelta
                      ? 'text-[#2F5445]'
                      : 'text-[#78716C]'
                }`}
              />
              <span>3-Day Neutralization Plan</span>
            </div>
            <p className="text-xs leading-relaxed text-[#1C1917] tabular-nums">
              {neutralizationText}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-center text-[#78716C]">
          Preview only — nothing is saved to your CutLedger log.
        </p>
      </div>
    </GlassBottomSheet>
  );
}
