import { useEffect, useState, type JSX } from 'react';
import { motion, type MotionValue } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Flame,
  HardDriveDownload,
  Moon,
  RefreshCw,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import type { CutPhase, CutSummary, UserConfig } from '../types';
import { formatShortDate } from '../utils/dates';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { useMotionPresets } from '../ui/motion';

export interface HeroCountdownCardProps {
  config: UserConfig;
  summary: CutSummary;
  heroScale?: MotionValue<number>;
  heroOpacity?: MotionValue<number>;
  heroY?: MotionValue<number>;
  onQuickWeighIn: () => void;
  onQuickLogOmad: () => void;
  onOpenWhatIf: () => void;
  onOpenSetup: () => void;
  onApplyRecalibration: () => void;
  onOpenAnalytics: () => void;
}

interface PhaseVisualStyle {
  label: string;
  dotClass: string;
  barClass: string;
  textClass: string;
}

function getPhaseVisualStyle(config: UserConfig, summary: CutSummary): PhaseVisualStyle {
  const cutDay = Math.max(1, summary.currentCutDay);
  const phase: CutPhase = summary.currentPhase;
  const isAuto = config.activePhaseMode === 'auto';
  const manualSuffix = isAuto ? '' : ' · Manual';

  if (phase === 'sprint') {
    const label =
      isAuto && cutDay <= config.phases.sprintDays
        ? `Sprint · Day ${cutDay} of ${config.phases.sprintDays}`
        : `Sprint · Day ${cutDay}${manualSuffix}`;
    return {
      label,
      dotClass: 'bg-[#4A6B82]',
      barClass: 'bg-[#3F6A58]',
      textClass: 'text-[#3B596E]',
    };
  }

  if (phase === 'refeed') {
    const refeedDay = cutDay - config.phases.sprintDays;
    const label =
      isAuto && refeedDay >= 1 && refeedDay <= config.phases.refeedDays
        ? `Refeed · Day ${refeedDay} of ${config.phases.refeedDays}`
        : `Refeed · Day ${cutDay}${manualSuffix}`;
    return {
      label,
      dotClass: 'bg-[#B07D48]',
      barClass: 'bg-[#B07D48]',
      textClass: 'text-[#8F6334]',
    };
  }

  return {
    label: `Moderate · Day ${cutDay}${manualSuffix}`,
    dotClass: 'bg-[#3F6A58]',
    barClass: 'bg-[#3F6A58]',
    textClass: 'text-[#2F5445]',
  };
}

export function HeroCountdownCard({
  config,
  summary,
  heroScale,
  heroOpacity,
  heroY,
  onQuickWeighIn,
  onQuickLogOmad,
  onOpenWhatIf,
  onOpenSetup,
  onApplyRecalibration,
  onOpenAnalytics,
}: HeroCountdownCardProps): JSX.Element {
  const { reduced, snappy, gentle, tap } = useMotionPresets();
  const [appliedBaseBurn, setAppliedBaseBurn] = useState<number | null>(null);

  const showRecalibration =
    summary.recalibration.shouldPrompt &&
    summary.recalibration.rawDeltaKcal !== null &&
    summary.recalibration.suggestedAdjustmentKcal !== null;

  useEffect(() => {
    if (showRecalibration || summary.closedDaysCount === 0) {
      setAppliedBaseBurn(null);
    }
  }, [showRecalibration, summary.closedDaysCount, summary.todayDate]);

  const phaseStyle = getPhaseVisualStyle(config, summary);

  const rawPct = Number.isFinite(summary.debtProgressPct) ? summary.debtProgressPct : 0;
  const clampedPct = Math.max(0, Math.min(100, rawPct));

  const remainingDebtRounded = Math.max(0, Math.round(summary.remainingDebtKcal));
  const cumDeficitRounded = Math.round(summary.cumDeficitKcal);
  const isNetSurplus = summary.cumDeficitKcal < 0 && cumDeficitRounded < 0;

  let finishText: string;
  let finishToneClass: string;
  if (remainingDebtRounded <= 0) {
    finishText = 'Cleared';
    finishToneClass = 'text-[#2F5445]';
  } else if (summary.projectedFinishDate) {
    finishText = `Finish ${formatShortDate(summary.projectedFinishDate)}`;
    finishToneClass = 'text-[#3B596E]';
  } else if (summary.closedDaysCount === 0) {
    finishText = 'Log Day 1';
    finishToneClass = 'text-[#57534E]';
  } else if (summary.rolling7dDeficitKcal !== null && summary.rolling7dDeficitKcal > 0) {
    finishText = 'Paused · >1y';
    finishToneClass = 'text-[#8F6334]';
  } else {
    finishText = 'Paused · ≤0 pace';
    finishToneClass =
      summary.rolling7dDeficitKcal !== null && summary.rolling7dDeficitKcal < 0
        ? 'text-[#96463B]'
        : 'text-[#8F6334]';
  }

  const rawDelta = summary.recalibration.rawDeltaKcal ?? 0;
  const suggestedAdj = summary.recalibration.suggestedAdjustmentKcal ?? 0;
  const minBaseBurnKcal = summary.recalibration.minBaseBurnKcal;
  const atPhysiologicalFloor = summary.recalibration.atPhysiologicalFloor;
  const showFloorGuardrail = !showRecalibration && atPhysiologicalFloor;
  const targetBaseBurn = Math.max(
    minBaseBurnKcal,
    Math.round(config.baseBurnKcal + suggestedAdj)
  );

  const handleApplyClick = (): void => {
    onApplyRecalibration();
    setAppliedBaseBurn(targetBaseBurn);
  };

  const quickActions = [
    {
      label: 'Weigh-In',
      ariaLabel: 'Jump to Morning Check-In weight input',
      icon: Scale,
      iconClass: 'text-[#1C1917]',
      onClick: onQuickWeighIn,
    },
    {
      label: 'Log OMAD',
      ariaLabel: 'Jump to Evening OMAD dinner calories input',
      icon: Moon,
      iconClass: 'text-[#2F5445]',
      onClick: onQuickLogOmad,
    },
    {
      label: 'What-If',
      ariaLabel: 'Open What-If calorie simulator',
      icon: SlidersHorizontal,
      iconClass: 'text-[#4A6B82]',
      onClick: onOpenWhatIf,
    },
    {
      label: 'Backup',
      ariaLabel: 'Open Setup to backup data',
      icon: HardDriveDownload,
      iconClass: 'text-[#57534E]',
      onClick: onOpenSetup,
    },
  ];

  const circleTap = reduced ? undefined : { scale: 0.94 };

  return (
    <section aria-label="Calorie debt overview" className="space-y-4">
      {/* 1. Centered Scandinavian Spatial Hero Balance (scroll-linked collapse) */}
      <motion.div
        style={reduced ? undefined : { scale: heroScale, opacity: heroOpacity, y: heroY }}
        className="will-change-transform origin-top text-center space-y-3 pt-2 pb-1"
      >
        {/* Top Centered Phase + Protein Pills */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full revolut-pill-well text-[11px] font-medium tabular-nums max-w-full ${phaseStyle.textClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${phaseStyle.dotClass}`} />
            <span className="truncate">{phaseStyle.label}</span>
          </div>

          <div
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium tabular-nums ${
              summary.proteinStreakDays > 0
                ? 'bg-[#3F6A58]/[0.10] text-[#2F5445] border-[#3F6A58]/25'
                : 'bg-[#EDEAE3]/70 text-[#78716C] border-[#1C1917]/[0.07]'
            }`}
          >
            <Flame
              className={`w-3 h-3 shrink-0 ${
                summary.proteinStreakDays > 0 ? 'text-[#3F6A58]' : 'text-[#78716C]'
              }`}
            />
            <span className="whitespace-nowrap">
              {config.proteinTargetGrams}g+ · {summary.proteinStreakDays}d
            </span>
          </div>
        </div>

        {/* Hero Calorie Debt Number */}
        <div className="space-y-1">
          <div
            className="flex items-baseline justify-center gap-2"
            aria-label={
              isNetSurplus
                ? `${remainingDebtRounded.toLocaleString()} kcal left, +${Math.abs(cumDeficitRounded).toLocaleString()} kcal surplus`
                : `${remainingDebtRounded.toLocaleString()} kcal left, ${clampedPct.toFixed(1)}% cleared`
            }
          >
            <AnimatedNumber
              value={remainingDebtRounded}
              className="text-[40px] min-[360px]:text-[44px] leading-none font-bold tracking-[-0.03em] text-[#1C1917]"
            />
            <span className="text-[17px] font-medium text-[#78716C] tracking-tight">kcal</span>
          </div>

          {isNetSurplus ? (
            <div className="text-xs font-semibold text-[#96463B] tabular-nums">
              +{Math.abs(cumDeficitRounded).toLocaleString()} kcal surplus
              {summary.pureFatLostKg < 0
                ? ` · +${Math.abs(summary.pureFatLostKg).toFixed(2)} kg gained`
                : ''}
            </div>
          ) : (
            <div className="text-xs font-medium text-[#78716C] tabular-nums">
              <span className="text-[#2F5445] font-semibold">{clampedPct.toFixed(1)}% cleared</span>
              {cumDeficitRounded > 0
                ? ` · -${cumDeficitRounded.toLocaleString()} banked`
                : ' · Calorie debt remaining'}
            </div>
          )}
        </div>

        {/* Subtle Ceramic Summary Pills (Fat Left · Finish + Dry BF%) */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full revolut-pill-well text-[11px] min-[360px]:text-xs font-medium text-[#57534E] tabular-nums max-w-full">
            <span className="whitespace-nowrap">
              {summary.fatRemainingKg.toFixed(2)} kg fat left
            </span>
            <span className="text-[#1C1917]/25" aria-hidden="true">
              ·
            </span>
            <span className={`whitespace-nowrap font-semibold ${finishToneClass}`}>
              {finishText}
            </span>
          </div>

          <div
            title={`Estimated body fat % on glycogen-depleted dry lean mass · Goal ${config.targetBodyFatPct.toFixed(1)}%`}
            className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#EDEAE3]/75 border border-[#1C1917]/[0.07] text-[11px] font-medium text-[#57534E] tabular-nums whitespace-nowrap"
          >
            Dry {summary.estBodyFatPct.toFixed(1)}% BF
          </div>
        </div>

        {/* Minimal Calm Horizontal Progress Bar */}
        <div className="mx-auto max-w-[260px] pt-0.5">
          <div className="h-1.5 w-full rounded-full bg-[#E5E1D8] overflow-hidden">
            <motion.div
              initial={false}
              animate={{ scaleX: isNetSurplus ? 1 : clampedPct / 100 }}
              transition={gentle}
              style={{ transformOrigin: 'left center' }}
              className={`h-full w-full rounded-full ${
                isNetSurplus ? 'bg-[#A85549]' : phaseStyle.barClass
              }`}
            />
          </div>
        </div>
      </motion.div>

      {/* 2. 4-Button Circular Ceramic Quick-Action Row */}
      <div className="grid grid-cols-4 gap-2 pt-0.5">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <div key={action.label} className="flex flex-col items-center gap-1.5 min-w-0">
              <motion.button
                type="button"
                aria-label={action.ariaLabel}
                whileTap={circleTap}
                transition={snappy}
                onClick={action.onClick}
                className="w-[52px] h-[52px] min-w-[52px] min-h-[52px] rounded-full revolut-pill-well flex items-center justify-center hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors"
              >
                <Icon className={`w-5 h-5 ${action.iconClass}`} />
              </motion.button>
              <span className="text-[11px] font-medium text-[#57534E] leading-none truncate max-w-full">
                {action.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* 3. Optional Refeed Advisory Ceramic Banner */}
      {summary.refeedAdvisoryActive && (
        <motion.button
          type="button"
          whileTap={tap}
          transition={snappy}
          onClick={onOpenAnalytics}
          className="w-full min-h-[48px] px-4 py-2.5 rounded-[22px] bg-[#B07D48]/[0.12] border border-[#B07D48]/25 text-[#8F6334] flex items-center justify-between gap-2 text-left hover:bg-[#B07D48]/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#8F6334] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#8F6334] truncate">
                Refeed Advisory
              </div>
              <div className="text-[11px] text-[#57534E] truncate">
                7-day fatigue elevated · Inspect Radar
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#8F6334] shrink-0" />
        </motion.button>
      )}

      {/* 4. Optional 1-Tap Live TDEE Recalibration Strip */}
      {showRecalibration && (
        <div className="revolut-card rounded-[24px] p-3.5 border-[#4A6B82]/25 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#4A6B82]/[0.10] border border-[#4A6B82]/25 flex items-center justify-center shrink-0 mt-0.5">
              <RefreshCw className="w-3.5 h-3.5 text-[#3B596E]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#1C1917] tabular-nums leading-snug">
                Live TDEE differs by {rawDelta > 0 ? '+' : ''}
                {Math.round(rawDelta)} kcal
              </div>
              <div className="text-[11px] text-[#57534E] tabular-nums leading-snug mt-0.5">
                Recalibrate {suggestedAdj > 0 ? '+' : ''}
                {suggestedAdj} kcal (base {config.baseBurnKcal.toLocaleString()} →{' '}
                {targetBaseBurn.toLocaleString()})
                {atPhysiologicalFloor
                  ? ` · Capped at ${minBaseBurnKcal.toLocaleString()} BMR floor`
                  : ''}
              </div>
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={tap}
            transition={snappy}
            onClick={handleApplyClick}
            className="min-h-[44px] px-4 rounded-full bg-[#4A6B82] hover:bg-[#3B596E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 text-[#FAF9F6] font-semibold text-xs whitespace-nowrap shrink-0 transition-colors"
          >
            Apply
          </motion.button>
        </div>
      )}

      {/* 4b. Physiological BMR Floor Guardrail (when already at floor & Live TDEE reads lower) */}
      {showFloorGuardrail && (
        <div
          role="status"
          className="revolut-tile rounded-[22px] bg-[#B07D48]/[0.12] border-[#B07D48]/25 px-3.5 py-2.5 flex items-start gap-2.5 text-left"
        >
          <ShieldAlert className="w-4 h-4 text-[#8F6334] shrink-0 mt-0.5" />
          <p className="text-[11.5px] leading-snug text-[#57534E] tabular-nums min-w-0">
            <span className="font-semibold text-[#8F6334]">
              At BMR floor ({minBaseBurnKcal.toLocaleString()} kcal)
            </span>{' '}
            · Live TDEE lower — check water or logging accuracy
          </p>
        </div>
      )}

      {/* 5. Clean Post-Recalibration Confirmation (once prompt dismisses) */}
      {!showRecalibration &&
        !showFloorGuardrail &&
        appliedBaseBurn !== null &&
        appliedBaseBurn === config.baseBurnKcal && (
          <div
            role="status"
            className="rounded-full bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 px-4 py-2.5 flex items-center justify-center gap-2 text-xs font-medium text-[#2F5445] tabular-nums"
          >
            <CheckCircle2 className="w-4 h-4 text-[#3F6A58] shrink-0" />
            <span className="truncate">
              Base burn recalibrated to {config.baseBurnKcal.toLocaleString()} kcal
            </span>
          </div>
        )}
    </section>
  );
}
