import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardPaste,
  Download,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  calculateSuggestedStartingDebt,
  getPhaseForCutDay,
} from '../engine/defaults';
import type { ActivePhaseMode, CutSummary, UserConfig } from '../types';

export interface SetupTabProps {
  config: UserConfig;
  summary: CutSummary;
  isDemoData: boolean;
  onUpdateConfig: (nextConfig: UserConfig) => void;
  onLoadDemo: () => void;
  onResetFresh: () => void;
  onExportJson: () => string;
  onImportJson: (raw: string) => { ok: boolean; message: string };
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

  const clampValue = (n: number): number => {
    let clamped = n;
    if (min !== undefined) clamped = Math.max(min, clamped);
    if (max !== undefined) clamped = Math.min(max, clamped);
    return allowDecimal ? Math.round(clamped * 100) / 100 : Math.round(clamped);
  };

  const handleChange = (raw: string) => {
    setDraft(raw);
    const normalized = raw.replace(',', '.');
    if (
      normalized === '' ||
      normalized === '-' ||
      normalized === '.' ||
      normalized === '-.'
    ) {
      return;
    }
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) return;
    if (!allowNegative && parsed < 0) return;
    const clamped = clampValue(parsed);
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const normalized = draft.replace(',', '.').trim();
    const parsed = Number(normalized);
    if (normalized === '' || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = clampValue(allowNegative ? parsed : Math.max(0, parsed));
    if (clamped !== value) {
      onCommit(clamped);
    }
    setDraft(String(clamped));
  };

  const unitPadClass = !unit
    ? ''
    : unit.length <= 2
      ? 'pr-8'
      : 'pr-12';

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
          className={`h-11 w-full min-w-0 rounded-xl bg-[#0D0D11] border border-[#262630] px-3 text-sm font-semibold text-zinc-100 tabular-nums focus:outline-none focus:border-teal-400/70 focus:ring-2 focus:ring-teal-500/20 ${unitPadClass}`}
        />
        {unit && (
          <span className="pointer-events-none absolute right-2.5 text-[11px] font-medium text-zinc-500">
            {unit}
          </span>
        )}
      </div>
      {helper && <p className="text-[10px] text-zinc-500 leading-snug">{helper}</p>}
    </div>
  );
}

const PHASE_MODES: Array<{ id: ActivePhaseMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'sprint', label: 'Sprint' },
  { id: 'refeed', label: 'Refeed' },
  { id: 'moderate', label: 'Moderate' },
];

export function SetupTab({
  config,
  summary,
  isDemoData,
  onUpdateConfig,
  onLoadDemo,
  onResetFresh,
  onExportJson,
  onImportJson,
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

  const debtDiffers =
    Math.abs(config.startingCalorieDebtKcal - suggested.startingDebtKcal) >= 10;

  const updateField = <K extends keyof UserConfig>(
    key: K,
    val: UserConfig[K]
  ) => {
    onUpdateConfig({ ...config, [key]: val });
  };

  const handleExport = async () => {
    const json = onExportJson();
    const filename = `cutledger-backup-${summary.todayDate}.json`;

    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch {
      // Fallback handled by clipboard below
    }

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(json);
        copied = true;
      }
    } catch {
      copied = false;
    }

    setToast({
      tone: 'success',
      message: copied
        ? `Downloaded ${filename} & copied JSON to clipboard.`
        : `Downloaded ${filename}.`,
    });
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
        message: 'Paste a CutLedger JSON backup before importing.',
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
    <div className="w-full pt-1 pb-4 space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Setup
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Targets, phase schedule, activity presets &amp; backups
          </p>
        </div>
        <span className="shrink-0 text-[11px] font-medium text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2.5 py-1">
          Auto-saved
        </span>
      </header>

      {/* Toast Feedback Banner */}
      {toast && (
        <div
          role="status"
          className={`rounded-2xl border px-3.5 py-3 flex items-start gap-2.5 text-xs ${
            toast.tone === 'success'
              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-500/12 border-rose-500/35 text-rose-200'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          )}
          <span className="flex-1 leading-relaxed">{toast.message}</span>
        </div>
      )}

      {/* 1. BASELINE & TARGETS */}
      <section className="card-surface rounded-2xl p-4 space-y-3.5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Baseline &amp; Targets
          </h2>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Calorie debt anchors your lean mass and body-fat burndown curve
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <NumericField
            label="Start Weight"
            value={config.startWeightKg}
            unit="kg"
            allowDecimal
            min={35}
            max={220}
            onCommit={(val) => updateField('startWeightKg', val)}
          />
          <NumericField
            label="Start BF%"
            value={config.startBodyFatPct}
            unit="%"
            allowDecimal
            min={5}
            max={50}
            onCommit={(val) => updateField('startBodyFatPct', val)}
          />
          <NumericField
            label="Target BF%"
            value={config.targetBodyFatPct}
            unit="%"
            allowDecimal
            min={4}
            max={45}
            onCommit={(val) => updateField('targetBodyFatPct', val)}
          />
        </div>

        <div className="space-y-2">
          <NumericField
            label="Starting Calorie Debt"
            value={config.startingCalorieDebtKcal}
            unit="kcal"
            min={0}
            max={250000}
            onCommit={(val) => updateField('startingCalorieDebtKcal', val)}
          />

          {/* 1-tap Recalc from BF% helper */}
          <div className="rounded-xl bg-[#0D0D11] border border-[#23232B] p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-300 tabular-nums">
                Implied target ~{suggested.impliedTargetWeightKg.toFixed(1)} kg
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
              className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition active:scale-95 ${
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
            min={1000}
            max={5000}
            helper="Historical closed days keep their snapshot"
            onCommit={(val) => updateField('baseBurnKcal', val)}
          />
          <NumericField
            label="Water Drop Cap"
            value={config.waterDropCapKg}
            unit="kg"
            allowDecimal
            min={0}
            max={5}
            helper="Initial glycogen drop reached by Day 10"
            onCommit={(val) => updateField('waterDropCapKg', val)}
          />
        </div>

        <div className="space-y-1">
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
            className="h-11 w-full min-w-0 appearance-none rounded-xl bg-[#0D0D11] border border-[#262630] px-3 text-sm font-semibold text-zinc-100 tabular-nums focus:outline-none focus:border-teal-400/70 focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
      </section>

      {/* 2. CUT PHASE SCHEDULE */}
      <section className="card-surface rounded-2xl p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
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
          <div className="grid grid-cols-4 gap-1.5">
            {PHASE_MODES.map((mode) => {
              const active = config.activePhaseMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => updateField('activePhaseMode', mode.id)}
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold transition active:scale-95 ${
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
            min={1}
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
      <section className="card-surface rounded-2xl p-4 space-y-3">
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
      <section className="card-surface rounded-2xl p-4 space-y-3">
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
      <section className="card-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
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
          min={50}
          max={400}
          onCommit={(val) => updateField('proteinTargetGrams', val)}
        />
      </section>

      {/* 6. DATA MANAGEMENT */}
      <section className="card-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Data Management
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Stored locally on device · export JSON backups anytime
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

        <div className="grid grid-cols-1 gap-2">
          {/* Load 21-Day Demo Cut */}
          <button
            type="button"
            onClick={() => {
              setConfirmWipe(false);
              onLoadDemo();
              setToast({
                tone: 'success',
                message: 'Loaded 21-day demo cut (Day 21 open for evening close-out).',
              });
            }}
            className="w-full min-h-[46px] px-4 rounded-xl bg-teal-500/12 border border-teal-500/30 text-teal-300 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-teal-500/18 active:scale-[0.99] transition"
          >
            <Sparkles className="w-4 h-4" />
            Load 21-Day Demo Cut
          </button>

          {/* Wipe & Start Day 1 (inline 2-tap confirm) */}
          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-rose-500/8 border border-rose-500/25 text-rose-300 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-rose-500/14 active:scale-[0.99] transition"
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
                  className="min-h-[44px] rounded-xl bg-zinc-900 border border-[#282833] text-xs font-semibold text-zinc-300 active:scale-95 transition"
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
                  className="min-h-[44px] rounded-xl bg-rose-500 text-zinc-950 text-xs font-semibold active:scale-95 transition"
                >
                  Confirm Wipe
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Export / Import Backup Controls */}
        <div className="pt-2 border-t border-[#23232B] space-y-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#181820] border border-[#282833] text-zinc-100 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-zinc-800 active:scale-[0.99] transition"
          >
            <Download className="w-4 h-4 text-zinc-300" />
            Export JSON Backup
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleFileImport(e.target.files?.[0])}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3 rounded-xl bg-[#121216] border border-[#282833] text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-zinc-800/70 active:scale-95 transition"
            >
              <Upload className="w-3.5 h-3.5 text-zinc-400" />
              Import .json File
            </button>

            <button
              type="button"
              onClick={() => setShowPasteImport((prev) => !prev)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition ${
                showPasteImport
                  ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                  : 'bg-[#121216] border-[#282833] text-zinc-200 hover:bg-zinc-800/70'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              Paste JSON
            </button>
          </div>

          {showPasteImport && (
            <div className="space-y-2 pt-1">
              <textarea
                rows={4}
                value={pasteJson}
                onChange={(e) => setPasteJson(e.target.value)}
                placeholder='{"version":1,"config":{...},"entries":{...}}'
                className="w-full rounded-xl bg-[#0D0D11] border border-[#282833] p-3 font-mono text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-teal-400/70"
              />
              <button
                type="button"
                onClick={handlePasteImport}
                className="w-full min-h-[44px] rounded-xl bg-teal-400 text-zinc-950 text-xs font-semibold hover:bg-teal-300 active:scale-[0.99] transition"
              >
                Import Pasted JSON
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
