import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  RotateCcw,
  Share,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  calculateSuggestedStartingDebt,
  getPhaseForCutDay,
} from '../engine/defaults';
import type { ActivePhaseMode, CutSummary, UserConfig } from '../types';
import { daysBetween, getLocalDateKey } from '../utils/dates';

export interface SetupTabProps {
  config: UserConfig;
  summary: CutSummary;
  isDemoData: boolean;
  lastBackupAt?: string;
  backupOverdue: boolean;
  onUpdateConfig: (nextConfig: UserConfig) => void;
  onLoadDemo: () => void;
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
      ? 'border-rose-500/70 focus:border-rose-400 focus:ring-rose-500/20'
      : draftState === 'out-of-range'
        ? 'border-amber-400/70 focus:border-amber-400 focus:ring-amber-500/20'
        : 'border-[#262630] focus:border-teal-400/70 focus:ring-teal-500/20';

  return (
    <div className="min-w-0 space-y-1">
      <label
        htmlFor={inputId}
        className="block text-[11px] font-medium text-zinc-400 truncate"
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
          className={`h-11 w-full min-w-0 rounded-xl bg-[#0D0D11] border px-2 min-[360px]:px-2.5 text-base font-semibold text-zinc-100 tabular-nums focus:outline-none focus:ring-2 ${borderClass} ${unitPadClass}`}
        />
        {unit && (
          <span className="pointer-events-none absolute right-2 min-[360px]:right-2.5 text-[10px] min-[360px]:text-[11px] font-medium text-zinc-500">
            {unit}
          </span>
        )}
      </div>
      {draftState === 'out-of-range' && min !== undefined && max !== undefined ? (
        <p className="text-[10px] text-amber-400 leading-snug tabular-nums">
          Range {min.toLocaleString()}–{max.toLocaleString()}
        </p>
      ) : draftState === 'invalid' ? (
        <p className="text-[10px] text-rose-400 leading-snug">Invalid number</p>
      ) : helper ? (
        <p className="text-[10px] text-zinc-500 leading-snug">{helper}</p>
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
  isDemoData,
  lastBackupAt,
  backupOverdue,
  onUpdateConfig,
  onLoadDemo,
  onResetFresh,
  onExportJson,
  onImportJson,
  onMarkBackupCompleted,
}: SetupTabProps) {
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
        // User dismissed iOS share sheet — do not mark backup completed or show error
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fall through to blob download fallback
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
      // Defer revoke so WebKit finishes reading the Blob URL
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
      <header className="sticky top-0 z-20 -mx-4 px-4 py-2.5 backdrop-blur-md bg-[#09090B]/80 border-b border-[#23232B]/60 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100 leading-tight">
            Setup
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5 truncate">
            Targets, phases &amp; backups
          </p>
        </div>
        <span className="shrink-0 text-[11px] font-medium text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2.5 py-1">
          Auto-saved
        </span>
      </header>

      {/* 1. BASELINE & TARGETS */}
      <section className="card-surface rounded-2xl p-3.5 min-[360px]:p-4 space-y-3.5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Baseline &amp; Targets
          </h2>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Calorie debt anchors your lean mass and body-fat burndown curve
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1.5 min-[360px]:gap-2">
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

        <div className="space-y-2">
          <NumericField
            label="Starting Calorie Debt"
            value={config.startingCalorieDebtKcal}
            unit="kcal"
            min={0}
            max={500000}
            onCommit={(val) => updateField('startingCalorieDebtKcal', val)}
          />

          {/* 1-tap Recalc from BF% helper */}
          <div className="rounded-xl bg-[#0D0D11] border border-[#23232B] p-3 flex flex-col min-[360px]:flex-row min-[360px]:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-300 tabular-nums">
                Implied target{' '}
                <span className="whitespace-nowrap">
                  ~{suggested.impliedTargetWeightKg.toFixed(1)} kg
                </span>
              </div>
              <div className="text-[11px] text-zinc-500 tabular-nums">
                {suggested.fatToLoseKg.toFixed(2)} kg fat ·{' '}
                {suggested.startingDebtKcal.toLocaleString()} kcal debt
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                updateField('startingCalorieDebtKcal', suggested.startingDebtKcal)
              }
              disabled={!debtDiffers}
              className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                debtDiffers
                  ? 'bg-teal-500/15 border-teal-500/35 text-teal-300 hover:bg-teal-500/20'
                  : 'bg-zinc-900/70 border-[#23232B] text-zinc-500 cursor-default'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              {debtDiffers ? 'Recalc from BF%' : 'Synced'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <NumericField
            label="Base Burn"
            value={config.baseBurnKcal}
            unit="kcal"
            min={800}
            max={6000}
            helper="Historical closed days keep their snapshot"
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
            className="block text-[11px] font-medium text-zinc-400"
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
            className="h-11 w-full min-w-0 appearance-none rounded-xl bg-[#0D0D11] border border-[#262630] px-3 text-base font-semibold text-zinc-100 tabular-nums focus:outline-none focus:border-teal-400/70 focus:ring-2 focus:ring-teal-500/20"
          />
          {preCutLoggedCount > 0 && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-200 leading-snug">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
              <span>
                {preCutLoggedCount} logged{' '}
                {preCutLoggedCount === 1 ? 'entry predates' : 'entries predate'} this
                start date (labeled Pre-cut in History).
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 2. CUT PHASE SCHEDULE */}
      <section className="card-surface rounded-2xl p-3.5 min-[360px]:p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-100">
              Cut Phase Schedule
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Auto mode follows Sprint → Refeed → Moderate
            </p>
          </div>
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-zinc-900 border border-[#262630] text-zinc-300 tabular-nums">
            Day {summary.currentCutDay} · {autoScheduledPhase}
          </span>
        </div>

        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-zinc-400">
            Active Phase Mode
          </span>
          <div
            role="radiogroup"
            aria-label="Active Phase Mode"
            className="grid grid-cols-4 gap-1 min-[360px]:gap-1.5"
          >
            {PHASE_MODES.map((mode) => {
              const active = config.activePhaseMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => updateField('activePhaseMode', mode.id)}
                  className={`min-h-[44px] rounded-xl border text-[11px] min-[360px]:text-xs font-semibold transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                    active
                      ? mode.id === 'refeed'
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                        : 'bg-teal-500/15 border-teal-400/50 text-teal-300'
                      : 'bg-[#0D0D11] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {mode.label}
                </button>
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
      </section>

      {/* 3. ACTIVITY CHIP PRESETS */}
      <section className="card-surface rounded-2xl p-3.5 min-[360px]:p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Activity Chip Presets
          </h2>
          <p className="text-[11px] text-zinc-400 mt-0.5">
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
      </section>

      {/* 4. NON-COURT STEP TIER PRESETS */}
      <section className="card-surface rounded-2xl p-3.5 min-[360px]:p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Non-Court Step Tier Presets
          </h2>
          <p className="text-[11px] text-zinc-400 mt-0.5">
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
      </section>

      {/* 5. PROTEIN TARGET */}
      <section className="card-surface rounded-2xl p-3.5 min-[360px]:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-100">
              Protein Target
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Hitting daily target upgrades TEF from 10% → 12%
            </p>
          </div>
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-emerald-300 bg-emerald-500/12 border border-emerald-500/25 rounded-full px-2.5 py-0.5">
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
      </section>

      {/* 6. DATA MANAGEMENT & BULLETPROOF iOS BACKUP */}
      <section className="card-surface rounded-2xl p-3.5 min-[360px]:p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-100">
              Backup &amp; Data
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Stored locally on device · share or save JSON backups to Files
            </p>
          </div>
          <span
            className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
              isDemoData
                ? 'bg-sky-500/12 border-sky-500/30 text-sky-300'
                : 'bg-zinc-900 border-[#262630] text-zinc-400'
            }`}
          >
            {isDemoData ? 'Demo Active' : 'Personal Log'}
          </span>
        </div>

        {/* Backup Freshness & Overdue Reminder Row */}
        <div
          className={`rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
            backupOverdue
              ? 'bg-amber-500/10 border-amber-500/30'
              : 'bg-[#0D0D11] border-[#23232B]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {backupOverdue ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
            )}
            <span className="text-zinc-300 tabular-nums truncate">
              Last backup:{' '}
              <strong
                className={backupOverdue ? 'text-amber-200' : 'text-zinc-100'}
              >
                {backupFreshness}
              </strong>
            </span>
          </div>
          {backupOverdue && (
            <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-200">
              Backup due (&gt;7d)
            </span>
          )}
        </div>

        {/* Bulletproof Share / Save / Copy / Import / Paste Restore Controls */}
        <div className="space-y-2">
          <div className="grid grid-cols-1 min-[360px]:grid-cols-[1fr_auto] gap-2">
            <button
              type="button"
              onClick={() => void handleShareOrSaveBackup()}
              className="min-h-[46px] px-3.5 rounded-xl bg-[#181820] border border-[#282833] text-zinc-100 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-zinc-800 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
            >
              <Share className="w-4 h-4 text-teal-400 shrink-0" />
              <span className="truncate">Share / Save Backup</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyJson()}
              className="min-h-[46px] px-3.5 rounded-xl bg-[#121216] border border-[#282833] text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-zinc-800/70 active:scale-[0.97] transition-transform transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
            >
              <Copy className="w-3.5 h-3.5 text-zinc-400" />
              Copy JSON
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleFileImport(e.target.files?.[0])}
          />

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3 rounded-xl bg-[#121216] border border-[#282833] text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-zinc-800/70 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
            >
              <Upload className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="truncate">Import .json File</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPasteImport((prev) => !prev)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                showPasteImport
                  ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                  : 'bg-[#121216] border-[#282833] text-zinc-200 hover:bg-zinc-800/70'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Paste JSON</span>
            </button>
          </div>

          {showPasteImport && (
            <div className="space-y-2 pt-1">
              <textarea
                rows={4}
                value={pasteJson}
                onChange={(e) => setPasteJson(e.target.value)}
                placeholder='{"version":1,"config":{...},"entries":{...}}'
                className="w-full rounded-xl bg-[#0D0D11] border border-[#282833] p-3 font-mono text-base leading-snug text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-teal-400/70"
              />
              <button
                type="button"
                onClick={handlePasteImport}
                className="w-full min-h-[44px] rounded-xl bg-teal-400 text-zinc-950 text-xs font-semibold hover:bg-teal-300 active:scale-[0.97] transition-transform transition-colors"
              >
                Restore from Pasted JSON
              </button>
            </div>
          )}
        </div>

        {/* Dataset Controls: Demo / Wipe */}
        <div className="pt-2.5 border-t border-[#23232B] grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={() => {
              setConfirmWipe(false);
              onLoadDemo();
              setToast({
                tone: 'success',
                message:
                  'Loaded 21-day demo cut (Day 21 open for evening close-out).',
              });
            }}
            className="w-full min-h-[46px] px-4 rounded-xl bg-teal-500/12 border border-teal-500/30 text-teal-300 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-teal-500/18 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
          >
            <Sparkles className="w-4 h-4" />
            Load 21-Day Demo Cut
          </button>

          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-rose-500/8 border border-rose-500/25 text-rose-300 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-rose-500/14 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70"
            >
              <RotateCcw className="w-4 h-4" />
              Wipe &amp; Start Day 1
            </button>
          ) : (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 space-y-2.5">
              <p className="text-xs text-rose-200 text-center">
                Clear all logged days and reset to a fresh Day 1?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="min-h-[44px] rounded-xl bg-zinc-900 border border-[#282833] text-xs font-semibold text-zinc-300 active:scale-[0.97] transition-transform"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmWipe(false);
                    onResetFresh();
                    setToast({
                      tone: 'success',
                      message: 'Reset to fresh Day 1 with clean defaults.',
                    });
                  }}
                  className="min-h-[44px] rounded-xl bg-rose-500 text-zinc-950 text-xs font-semibold active:scale-[0.97] transition-transform"
                >
                  Confirm Wipe
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Fixed Floating Feedback Toast above BottomNav */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[calc(28rem-2rem)] z-40 rounded-2xl border px-3.5 py-2.5 flex items-center gap-2.5 text-xs shadow-2xl backdrop-blur-md ${
            toast.tone === 'success'
              ? 'bg-[#111A18]/95 border-emerald-500/40 text-emerald-100'
              : 'bg-[#1F1216]/95 border-rose-500/45 text-rose-100'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="shrink-0 w-11 h-11 -my-2 -mr-2 rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-100 active:scale-[0.97] transition-transform"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
