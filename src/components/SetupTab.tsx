import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  RotateCcw,
  Share,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  calculateSuggestedStartingDebt,
  computeMinBaseBurnKcal,
  getPhaseForCutDay,
} from '../engine/defaults';
import type { ActivePhaseMode, CutSummary, UserConfig } from '../types';
import { CARD_REVEAL_VIEWPORT, useMotionPresets } from '../ui/motion';
import { daysBetween, getLocalDateKey } from '../utils/dates';

export interface SetupTabProps {
  config: UserConfig;
  summary: CutSummary;
  lastBackupAt?: string;
  backupOverdue: boolean;
  onUpdateConfig: (nextConfig: UserConfig) => void;
  onResetFresh: () => void;
  onExportJson: () => string;
  onImportJson: (raw: string) => { ok: boolean; message: string };
  onMarkBackupCompleted: () => void;
}

interface NumericFieldProps {
  label: string;
  value: number;
  unit?: string;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  min?: number;
  max?: number;
  belowMinHint?: string;
  helper?: string;
  onCommit: (nextValue: number) => void;
}

function normalizeNumericInput(raw: string, allowDecimal: boolean): string {
  const trimmed = raw.trim();
  if (allowDecimal) {
    return trimmed.replace(',', '.');
  }
  return trimmed.replace(/[,\s]/g, '');
}

function formatBackupFreshness(
  lastBackupAt: string | undefined,
  todayDate: string
): string {
  if (!lastBackupAt) return 'Never backed up';
  const parsedMs = Date.parse(lastBackupAt);
  if (!Number.isFinite(parsedMs)) return 'Never backed up';
  const backupDateKey = getLocalDateKey(new Date(parsedMs));
  const diffDays = daysBetween(backupDateKey, todayDate);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays} days ago`;
}

function NumericField({
  label,
  value,
  unit,
  allowDecimal = false,
  allowNegative = false,
  min,
  max,
  belowMinHint,
  helper,
  onCommit,
}: NumericFieldProps) {
  const inputId = useId();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(String(value));

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const roundValue = (n: number): number =>
    allowDecimal ? Math.round(n * 100) / 100 : Math.round(n);

  const clampValue = (n: number): number => {
    let clamped = allowNegative ? n : Math.max(0, n);
    if (min !== undefined) clamped = Math.max(min, clamped);
    if (max !== undefined) clamped = Math.min(max, clamped);
    return roundValue(clamped);
  };

  const isWithinBounds = (n: number): boolean => {
    if (!allowNegative && n < 0) return false;
    if (min !== undefined && n < min) return false;
    if (max !== undefined && n > max) return false;
    return true;
  };

  const normalizedDraft = normalizeNumericInput(draft, allowDecimal);
  const isPartialToken =
    normalizedDraft === '' ||
    normalizedDraft === '-' ||
    (allowDecimal && (normalizedDraft === '.' || normalizedDraft === '-.'));
  const parsedDraft = isPartialToken ? NaN : Number(normalizedDraft);
  const draftState: 'valid' | 'out-of-range' | 'invalid' = !focused
    ? 'valid'
    : isPartialToken
      ? 'valid'
      : !Number.isFinite(parsedDraft)
        ? 'invalid'
        : isWithinBounds(parsedDraft)
          ? 'valid'
          : 'out-of-range';

  const handleChange = (raw: string) => {
    setDraft(raw);
    const normalized = normalizeNumericInput(raw, allowDecimal);
    if (
      normalized === '' ||
      normalized === '-' ||
      (allowDecimal && (normalized === '.' || normalized === '-.'))
    ) {
      return;
    }
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) return;
    if (!isWithinBounds(parsed)) return;
    const rounded = roundValue(parsed);
    if (rounded !== value) {
      onCommit(rounded);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const normalized = normalizeNumericInput(draft, allowDecimal);
    const parsed = Number(normalized);
    if (normalized === '' || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = clampValue(parsed);
    if (clamped !== value) {
      onCommit(clamped);
    }
    setDraft(String(clamped));
  };

  const unitPadClass = !unit
    ? ''
    : unit.length <= 2
      ? 'pr-6 min-[360px]:pr-7'
      : 'pr-11 min-[360px]:pr-12';

  const borderClass =
    draftState === 'invalid'
      ? 'border-[#A85549] focus:border-[#A85549] focus:ring-[#A85549]/20'
      : draftState === 'out-of-range'
        ? 'border-[#B07D48] focus:border-[#B07D48] focus:ring-[#B07D48]/20'
        : 'border-[#1C1917]/[0.10] focus:border-[#3F6A58] focus:ring-[#3F6A58]/20';

  return (
    <div className="min-w-0 space-y-1">
      <label
        htmlFor={inputId}
        className="block text-[11px] font-medium text-[#57534E] truncate"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={inputId}
          type="text"
          inputMode={allowDecimal ? 'decimal' : allowNegative ? 'text' : 'numeric'}
          value={draft}
          onFocus={() => setFocused(true)}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          className={`h-11 w-full min-w-0 rounded-[16px] bg-white/80 border px-2.5 text-base font-semibold text-[#1C1917] tabular-nums focus:outline-none focus:ring-2 ${borderClass} ${unitPadClass}`}
        />
        {unit && (
          <span className="pointer-events-none absolute right-2 min-[360px]:right-2.5 text-[10px] min-[360px]:text-[11px] font-medium text-[#78716C]">
            {unit}
          </span>
        )}
      </div>
      {draftState === 'out-of-range' && min !== undefined && max !== undefined ? (
        <p className="text-[10px] text-[#8F6334] font-medium leading-snug tabular-nums">
          {Number.isFinite(parsedDraft) && parsedDraft < min && belowMinHint
            ? belowMinHint
            : `Range ${min.toLocaleString()}–${max.toLocaleString()}`}
        </p>
      ) : draftState === 'invalid' ? (
        <p className="text-[10px] text-[#96463B] font-medium leading-snug">
          Invalid number
        </p>
      ) : helper ? (
        <p className="text-[10px] text-[#78716C] leading-snug">{helper}</p>
      ) : null}
    </div>
  );
}

const PHASE_MODES: Array<{ id: ActivePhaseMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'sprint', label: 'Sprint' },
  { id: 'refeed', label: 'Refeed' },
  { id: 'moderate', label: 'Moderate' },
];

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand copy below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function SetupTab({
  config,
  summary,
  lastBackupAt,
  backupOverdue,
  onUpdateConfig,
  onResetFresh,
  onExportJson,
  onImportJson,
  onMarkBackupCompleted,
}: SetupTabProps) {
  const { snappy, smooth, tap, cardInitial, cardWhileInView } = useMotionPresets();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [showPasteImport, setShowPasteImport] = useState(false);
  const [pasteJson, setPasteJson] = useState('');
  const [toast, setToast] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const suggested = calculateSuggestedStartingDebt(
    config.startWeightKg,
    config.startBodyFatPct,
    config.targetBodyFatPct,
    config.waterDropCapKg
  );

  const autoScheduledPhase = getPhaseForCutDay(
    Math.max(1, summary.currentCutDay),
    config,
    false
  );

  const preCutLoggedCount = summary.days.filter(
    (d) => d.cutDay <= 0 && d.status !== 'unlogged'
  ).length;

  const debtDiffers =
    Math.abs(config.startingCalorieDebtKcal - suggested.startingDebtKcal) >= 10;

  const minBaseBurnKcal = computeMinBaseBurnKcal(config);

  const backupFreshness = formatBackupFreshness(lastBackupAt, summary.todayDate);

  const updateField = <K extends keyof UserConfig>(
    key: K,
    val: UserConfig[K]
  ) => {
    onUpdateConfig({ ...config, [key]: val });
  };

  const handleShareOrSaveBackup = async () => {
    const json = onExportJson();
    const filename = `cutledger-backup-${summary.todayDate}.json`;

    // Prefer native Web Share API with JSON File (bulletproof in iOS standalone PWA)
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([json], filename, { type: 'application/json' });
        if (
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            files: [file],
            title: 'CutLedger Backup',
          });
          onMarkBackupCompleted();
          setToast({
            tone: 'success',
            message: `Saved / shared ${filename}.`,
          });
          return;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    let downloaded = false;
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      downloaded = true;
    } catch {
      downloaded = false;
    }

    const copied = await copyTextWithFallback(json);

    if (downloaded || copied) {
      onMarkBackupCompleted();
      setToast({
        tone: 'success',
        message:
          downloaded && copied
            ? `Saved ${filename} & copied JSON to clipboard.`
            : downloaded
              ? `Saved ${filename}.`
              : 'Copied JSON backup to clipboard.',
      });
    } else {
      setToast({
        tone: 'error',
        message: 'Backup export failed. Use Copy JSON to save manually.',
      });
    }
  };

  const handleCopyJson = async () => {
    const json = onExportJson();
    const copied = await copyTextWithFallback(json);
    if (copied) {
      onMarkBackupCompleted();
      setToast({
        tone: 'success',
        message: 'Copied CutLedger JSON backup to clipboard.',
      });
    } else {
      setToast({
        tone: 'error',
        message: 'Clipboard access blocked. Try Share / Save Backup instead.',
      });
    }
  };

  const handleFileImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = await file.text();
      const result = onImportJson(raw);
      setToast({
        tone: result.ok ? 'success' : 'error',
        message: result.message,
      });
    } catch {
      setToast({
        tone: 'error',
        message: 'Could not read the selected file.',
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handlePasteImport = () => {
    if (!pasteJson.trim()) {
      setToast({
        tone: 'error',
        message: 'Paste a CutLedger JSON backup before restoring.',
      });
      return;
    }
    const result = onImportJson(pasteJson);
    setToast({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    });
    if (result.ok) {
      setPasteJson('');
      setShowPasteImport(false);
    }
  };

  return (
    <div className="w-full pb-4 space-y-4">
      {/* Frosted-glass sticky top header */}
      <header className="sticky top-0 z-20 -mx-4 px-4 py-2.5 backdrop-blur-xl bg-[#F6F5F1]/82 border-b border-[#1C1917]/[0.07] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-[#1C1917] leading-tight">
            Setup
          </h1>
          <p className="text-xs text-[#78716C] mt-0.5 truncate">
            Targets, phases &amp; backups
          </p>
        </div>
        <span className="shrink-0 text-[11px] font-semibold text-[#2F5445] bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 rounded-full px-3 py-1">
          Auto-saved
        </span>
      </header>

      {/* 1. BASELINE & TARGETS */}
      <motion.section
        initial={cardInitial}
        whileInView={cardWhileInView}
        viewport={CARD_REVEAL_VIEWPORT}
        transition={smooth}
        className="revolut-card p-4 min-[360px]:p-5 space-y-4"
      >
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-[#1C1917]">
            Baseline &amp; Targets
          </h2>
          <p className="text-xs text-[#78716C] mt-0.5">
            Calorie debt anchors your lean mass and body-fat burndown curve
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <NumericField
            label="Start Weight"
            value={config.startWeightKg}
            unit="kg"
            allowDecimal
            min={25}
            max={300}
            onCommit={(val) => updateField('startWeightKg', val)}
          />
          <NumericField
            label="Start BF%"
            value={config.startBodyFatPct}
            unit="%"
            allowDecimal
            min={3}
            max={65}
            onCommit={(val) => updateField('startBodyFatPct', val)}
          />
          <NumericField
            label="Target BF%"
            value={config.targetBodyFatPct}
            unit="%"
            allowDecimal
            min={3}
            max={60}
            onCommit={(val) => updateField('targetBodyFatPct', val)}
          />
        </div>

        <div className="space-y-2.5">
          <NumericField
            label="Starting Calorie Debt"
            value={config.startingCalorieDebtKcal}
            unit="kcal"
            min={0}
            max={500000}
            onCommit={(val) => updateField('startingCalorieDebtKcal', val)}
          />

          {/* 1-tap Recalc from BF% helper */}
          <div className="revolut-tile p-3.5 flex flex-col min-[360px]:flex-row min-[360px]:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#1C1917] tabular-nums">
                Implied target{' '}
                <span className="whitespace-nowrap">
                  ~{suggested.impliedTargetWeightKg.toFixed(1)} kg
                </span>
              </div>
              <div className="text-[11px] text-[#78716C] tabular-nums mt-0.5">
                {suggested.fatToLoseKg.toFixed(2)} kg fat ·{' '}
                {suggested.startingDebtKcal.toLocaleString()} kcal debt
              </div>
            </div>
            <motion.button
              type="button"
              whileTap={debtDiffers ? tap : undefined}
              transition={snappy}
              onClick={() =>
                updateField('startingCalorieDebtKcal', suggested.startingDebtKcal)
              }
              disabled={!debtDiffers}
              className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                debtDiffers
                  ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/30 text-[#2F5445] hover:bg-[#3F6A58]/[0.18]'
                  : 'bg-white/60 border-[#1C1917]/[0.07] text-[#A8A29E] cursor-default'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              {debtDiffers ? 'Recalc from BF%' : 'Synced'}
            </motion.button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <NumericField
            label="Base Burn"
            value={config.baseBurnKcal}
            unit="kcal"
            min={minBaseBurnKcal}
            max={6000}
            belowMinHint={`Min ${minBaseBurnKcal.toLocaleString()} kcal (BMR floor)`}
            helper={`BMR floor: ${minBaseBurnKcal.toLocaleString()} kcal (Katch-McArdle) · past days stay locked`}
            onCommit={(val) => updateField('baseBurnKcal', val)}
          />
          <NumericField
            label="Water Drop Cap"
            value={config.waterDropCapKg}
            unit="kg"
            allowDecimal
            min={0}
            max={10}
            helper="Initial glycogen drop reached by Day 10"
            onCommit={(val) => updateField('waterDropCapKg', val)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="setup-start-date"
            className="block text-[11px] font-medium text-[#57534E]"
          >
            Cut Start Date (Day 1)
          </label>
          <input
            id="setup-start-date"
            type="date"
            value={config.startDate}
            onChange={(e) => {
              if (e.target.value) {
                updateField('startDate', e.target.value);
              }
            }}
            className="h-11 w-full min-w-0 appearance-none rounded-[16px] bg-white/80 border border-[#1C1917]/[0.10] px-3 text-base font-semibold text-[#1C1917] tabular-nums focus:outline-none focus:border-[#3F6A58] focus:ring-2 focus:ring-[#3F6A58]/20"
          />
          {preCutLoggedCount > 0 && (
            <div className="flex items-start gap-2 rounded-[16px] bg-[#B07D48]/[0.12] border border-[#B07D48]/25 px-3 py-2 text-[11px] text-[#8F6334] leading-snug">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#B07D48]" />
              <span>
                {preCutLoggedCount} logged{' '}
                {preCutLoggedCount === 1 ? 'entry predates' : 'entries predate'} this
                start date (labeled Pre-cut in History).
              </span>
            </div>
          )}
        </div>
      </motion.section>

      {/* 2. CUT PHASE SCHEDULE */}
      <motion.section
        initial={cardInitial}
        whileInView={cardWhileInView}
        viewport={CARD_REVEAL_VIEWPORT}
        transition={smooth}
        className="revolut-card p-4 min-[360px]:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-[#1C1917]">
              Cut Phase Schedule
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              Auto mode follows Sprint → Refeed → Moderate
            </p>
          </div>
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full bg-[#EDEAE3] border border-[#1C1917]/[0.07] text-[#57534E] tabular-nums">
            Day {summary.currentCutDay} · {autoScheduledPhase}
          </span>
        </div>

        {/* Active Phase Mode with sliding white ceramic pill over warm pebble tray */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-[#57534E]">
            Active Phase Mode
          </span>
          <div
            role="radiogroup"
            aria-label="Active Phase Mode"
            className="grid grid-cols-4 gap-1 rounded-full bg-[#E8E4DC]/80 border border-[#1C1917]/[0.06] p-1"
          >
            {PHASE_MODES.map((mode) => {
              const active = config.activePhaseMode === mode.id;
              return (
                <motion.button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  whileTap={tap}
                  transition={snappy}
                  onClick={() => updateField('activePhaseMode', mode.id)}
                  className={`relative min-h-[44px] rounded-full text-[11px] min-[360px]:text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                    active
                      ? mode.id === 'refeed'
                        ? 'text-[#8F6334]'
                        : 'text-[#1C1917]'
                      : 'text-[#78716C] hover:text-[#1C1917]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="setupPhasePill"
                      transition={snappy}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-white shadow-sm border border-[#1C1917]/[0.08]"
                    />
                  )}
                  <span className="relative z-10">{mode.label}</span>
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <NumericField
            label="Sprint Duration"
            value={config.phases.sprintDays}
            unit="days"
            min={0}
            max={90}
            onCommit={(val) =>
              updateField('phases', { ...config.phases, sprintDays: val })
            }
          />
          <NumericField
            label="Sprint Deficit"
            value={config.phases.sprintDeficitKcal}
            unit="kcal"
            min={0}
            max={3000}
            onCommit={(val) =>
              updateField('phases', { ...config.phases, sprintDeficitKcal: val })
            }
          />
          <NumericField
            label="Refeed Duration"
            value={config.phases.refeedDays}
            unit="days"
            min={0}
            max={14}
            onCommit={(val) =>
              updateField('phases', { ...config.phases, refeedDays: val })
            }
          />
          <NumericField
            label="Refeed Deficit"
            value={config.phases.refeedDeficitKcal}
            unit="kcal"
            allowNegative
            min={-1500}
            max={1500}
            onCommit={(val) =>
              updateField('phases', { ...config.phases, refeedDeficitKcal: val })
            }
          />
        </div>

        <NumericField
          label="Moderate Phase Deficit"
          value={config.phases.moderateDeficitKcal}
          unit="kcal"
          min={0}
          max={2500}
          onCommit={(val) =>
            updateField('phases', { ...config.phases, moderateDeficitKcal: val })
          }
        />
      </motion.section>

      {/* 3. ACTIVITY CHIP PRESETS */}
      <motion.section
        initial={cardInitial}
        whileInView={cardWhileInView}
        viewport={CARD_REVEAL_VIEWPORT}
        transition={smooth}
        className="revolut-card p-4 min-[360px]:p-5 space-y-3.5"
      >
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-[#1C1917]">
            Activity Chip Presets
          </h2>
          <p className="text-xs text-[#78716C] mt-0.5">
            Net exercise burn added when tapped in Evening OMAD
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <NumericField
            label="Lifted"
            value={config.activities.liftedKcal}
            unit="kcal"
            min={0}
            max={2500}
            onCommit={(val) =>
              updateField('activities', { ...config.activities, liftedKcal: val })
            }
          />
          <NumericField
            label="Climbed Light"
            value={config.activities.climbedLightKcal}
            unit="kcal"
            min={0}
            max={2500}
            onCommit={(val) =>
              updateField('activities', {
                ...config.activities,
                climbedLightKcal: val,
              })
            }
          />
          <NumericField
            label="Climbed Hard"
            value={config.activities.climbedHardKcal}
            unit="kcal"
            min={0}
            max={2500}
            onCommit={(val) =>
              updateField('activities', {
                ...config.activities,
                climbedHardKcal: val,
              })
            }
          />
          <NumericField
            label="Padel 1.5h"
            value={config.activities.padel15hKcal}
            unit="kcal"
            min={0}
            max={3000}
            onCommit={(val) =>
              updateField('activities', {
                ...config.activities,
                padel15hKcal: val,
              })
            }
          />
          <NumericField
            label="Padel 2h"
            value={config.activities.padel2hKcal}
            unit="kcal"
            min={0}
            max={3000}
            onCommit={(val) =>
              updateField('activities', {
                ...config.activities,
                padel2hKcal: val,
              })
            }
          />
          <NumericField
            label="Padel 3h"
            value={config.activities.padel3hKcal}
            unit="kcal"
            min={0}
            max={4000}
            onCommit={(val) =>
              updateField('activities', {
                ...config.activities,
                padel3hKcal: val,
              })
            }
          />
        </div>
      </motion.section>

      {/* 4. NON-COURT STEP TIER PRESETS */}
      <motion.section
        initial={cardInitial}
        whileInView={cardWhileInView}
        viewport={CARD_REVEAL_VIEWPORT}
        transition={smooth}
        className="revolut-card p-4 min-[360px]:p-5 space-y-3.5"
      >
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-[#1C1917]">
            Non-Court Step Tier Presets
          </h2>
          <p className="text-xs text-[#78716C] mt-0.5">
            Daily NEAT adjustment relative to a normal ~8k step day
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <NumericField
            label="Desk (~4k)"
            value={config.stepTiers.desk}
            unit="kcal"
            allowNegative
            min={-1000}
            max={1000}
            onCommit={(val) =>
              updateField('stepTiers', { ...config.stepTiers, desk: val })
            }
          />
          <NumericField
            label="Normal (~8k)"
            value={config.stepTiers.normal}
            unit="kcal"
            allowNegative
            min={-1000}
            max={1000}
            onCommit={(val) =>
              updateField('stepTiers', { ...config.stepTiers, normal: val })
            }
          />
          <NumericField
            label="Active (~12k)"
            value={config.stepTiers.active}
            unit="kcal"
            allowNegative
            min={-1000}
            max={1500}
            onCommit={(val) =>
              updateField('stepTiers', { ...config.stepTiers, active: val })
            }
          />
          <NumericField
            label="Huge (15k+)"
            value={config.stepTiers.huge}
            unit="kcal"
            allowNegative
            min={-1000}
            max={2000}
            onCommit={(val) =>
              updateField('stepTiers', { ...config.stepTiers, huge: val })
            }
          />
        </div>
      </motion.section>

      {/* 5. PROTEIN TARGET */}
      <motion.section
        initial={cardInitial}
        whileInView={cardWhileInView}
        viewport={CARD_REVEAL_VIEWPORT}
        transition={smooth}
        className="revolut-card p-4 min-[360px]:p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-[#1C1917]">
              Protein Target
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              Hitting daily target upgrades TEF from 10% → 12%
            </p>
          </div>
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#2F5445] bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 rounded-full px-2.5 py-1">
            10% → 12% TEF
          </span>
        </div>

        <NumericField
          label="Daily Protein Floor"
          value={config.proteinTargetGrams}
          unit="g"
          min={0}
          max={500}
          onCommit={(val) => updateField('proteinTargetGrams', val)}
        />
      </motion.section>

      {/* 6. BACKUP & DATA */}
      <motion.section
        initial={cardInitial}
        whileInView={cardWhileInView}
        viewport={CARD_REVEAL_VIEWPORT}
        transition={smooth}
        className="revolut-card p-4 min-[360px]:p-5 space-y-3.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-[#1C1917]">
              Backup &amp; Data
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              Stored locally on device · share or save JSON backups to Files
            </p>
          </div>
          <span className="shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full border bg-[#EDEAE3] border-[#1C1917]/[0.07] text-[#57534E]">
            On-Device
          </span>
        </div>

        {/* Backup Freshness & Overdue Reminder Row */}
        <div
          className={`revolut-tile px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
            backupOverdue ? '!bg-[#B07D48]/[0.12] !border-[#B07D48]/30' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {backupOverdue ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#B07D48]" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0 text-[#3F6A58]" />
            )}
            <span className="text-[#57534E] tabular-nums truncate">
              Last backup:{' '}
              <strong
                className={backupOverdue ? 'text-[#8F6334]' : 'text-[#1C1917]'}
              >
                {backupFreshness}
              </strong>
            </span>
          </div>
          {backupOverdue && (
            <span className="shrink-0 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#B07D48]/[0.16] border border-[#B07D48]/30 text-[#8F6334]">
              Backup due (&gt;7d)
            </span>
          )}
        </div>

        {/* Bulletproof Share / Save / Copy / Import / Paste Restore Controls */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 min-[360px]:grid-cols-[1fr_auto] gap-2">
            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={() => void handleShareOrSaveBackup()}
              className="min-h-[46px] px-4 rounded-full bg-[#1C1917] text-[#FAF9F6] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#292524] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
            >
              <Share className="w-4 h-4 text-[#FAF9F6]/90 shrink-0" />
              <span className="truncate">Share / Save Backup</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={() => void handleCopyJson()}
              className="min-h-[46px] px-4 rounded-full revolut-pill-well text-[#1C1917] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
            >
              <Copy className="w-3.5 h-3.5 text-[#57534E]" />
              Copy JSON
            </motion.button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleFileImport(e.target.files?.[0])}
          />

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 rounded-full revolut-pill-well text-[#1C1917] text-xs font-semibold flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
            >
              <Upload className="w-3.5 h-3.5 text-[#57534E] shrink-0" />
              <span className="truncate">Import .json File</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={() => setShowPasteImport((prev) => !prev)}
              className={`min-h-[44px] px-3.5 rounded-full border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                showPasteImport
                  ? 'bg-[#4A6B82]/[0.12] border-[#4A6B82]/35 text-[#3B596E]'
                  : 'revolut-pill-well border-[#1C1917]/[0.08] text-[#1C1917]'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Paste JSON</span>
            </motion.button>
          </div>

          <AnimatePresence initial={false}>
            {showPasteImport && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={smooth}
                className="space-y-2 pt-1"
              >
                <textarea
                  rows={4}
                  value={pasteJson}
                  onChange={(e) => setPasteJson(e.target.value)}
                  placeholder='{"version":1,"config":{...},"entries":{...}}'
                  className="w-full rounded-[18px] bg-white/85 border border-[#1C1917]/[0.10] p-3 font-mono text-base leading-snug text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#3F6A58]"
                />
                <motion.button
                  type="button"
                  whileTap={tap}
                  transition={snappy}
                  onClick={handlePasteImport}
                  className="w-full min-h-[44px] rounded-full bg-[#2F5445] text-[#FAF9F6] text-xs font-semibold hover:bg-[#254438] transition-colors"
                >
                  Import Pasted JSON
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Reset Control */}
        <div className="pt-3 border-t border-[#1C1917]/[0.07] grid grid-cols-1 gap-2">
          {!confirmWipe ? (
            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={() => setConfirmWipe(true)}
              className="w-full min-h-[46px] px-4 rounded-full bg-[#A85549]/[0.08] border border-[#A85549]/30 text-[#96463B] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#A85549]/[0.14] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A85549]/40"
            >
              <RotateCcw className="w-4 h-4" />
              Wipe &amp; Start Day 1
            </motion.button>
          ) : (
            <div className="rounded-[20px] border border-[#A85549]/30 bg-[#A85549]/[0.09] p-3.5 space-y-2.5">
              <p className="text-xs text-[#96463B] font-medium text-center">
                Clear all logged days and reset to a fresh Day 1?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <motion.button
                  type="button"
                  whileTap={tap}
                  transition={snappy}
                  onClick={() => setConfirmWipe(false)}
                  className="min-h-[44px] rounded-full revolut-pill-well text-xs font-semibold text-[#57534E]"
                >
                  Cancel
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={tap}
                  transition={snappy}
                  onClick={() => {
                    setConfirmWipe(false);
                    onResetFresh();
                    setToast({
                      tone: 'success',
                      message: 'Reset to fresh Day 1 with clean defaults.',
                    });
                  }}
                  className="min-h-[44px] rounded-full bg-[#A85549] text-[#FAF9F6] text-xs font-semibold hover:bg-[#96463B] transition-colors"
                >
                  Confirm Wipe
                </motion.button>
              </div>
            </div>
          )}
        </div>
      </motion.section>

      {/* Fixed Floating Feedback Toast positioned cleanly above the detached floating glass dock */}
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={snappy}
            className={`fixed bottom-[calc(86px+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[calc(28rem-2rem)] z-40 revolut-tooltip px-3.5 py-2.5 flex items-center gap-2.5 text-xs ${
              toast.tone === 'success'
                ? '!border-[#3F6A58]/30 text-[#1C1917]'
                : '!border-[#A85549]/35 text-[#96463B]'
            }`}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#3F6A58]" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#A85549]" />
            )}
            <span className="flex-1 leading-snug font-medium">{toast.message}</span>
            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="shrink-0 w-11 h-11 -my-2 -mr-2 rounded-full flex items-center justify-center text-[#78716C] hover:text-[#1C1917]"
            >
              <X className="w-4 h-4" />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
