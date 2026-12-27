import { useEffect, useState, type FormEvent, type JSX } from 'react';
import { CheckCircle2, Minus, Pencil, Plus, Sun } from 'lucide-react';
import type { DayEntry, MorningLog } from '../types';

export interface MorningCheckInCardProps {
  todayEntry: DayEntry | undefined;
  defaultWeightKg: number;
  onSaveMorning: (morning: Omit<MorningLog, 'loggedAt'>) => void;
}

const MIN_WEIGHT_KG = 25;
const MAX_WEIGHT_KG = 300;

interface BiofeedbackOption {
  score: 1 | 2 | 3 | 4 | 5;
  label: string;
  activeClass: string;
  textClass: string;
}

const BIOFEEDBACK_OPTIONS: BiofeedbackOption[] = [
  {
    score: 1,
    label: 'Wrecked',
    activeClass: 'bg-rose-500/18 border-rose-500/60 text-rose-200 ring-1 ring-rose-500/30',
    textClass: 'text-rose-300',
  },
  {
    score: 2,
    label: 'Low',
    activeClass: 'bg-amber-500/18 border-amber-500/60 text-amber-200 ring-1 ring-amber-500/30',
    textClass: 'text-amber-300',
  },
  {
    score: 3,
    label: 'Normal',
    activeClass: 'bg-sky-500/18 border-sky-500/60 text-sky-200 ring-1 ring-sky-500/30',
    textClass: 'text-sky-300',
  },
  {
    score: 4,
    label: 'Good',
    activeClass: 'bg-teal-500/18 border-teal-500/60 text-teal-200 ring-1 ring-teal-500/30',
    textClass: 'text-teal-300',
  },
  {
    score: 5,
    label: 'Dialed',
    activeClass:
      'bg-emerald-500/18 border-emerald-500/60 text-emerald-200 ring-1 ring-emerald-500/30',
    textClass: 'text-emerald-300',
  },
];

function sanitizeDecimalInput(raw: string): string {
  const normalized = raw.replace(',', '.');
  let result = '';
  let hasDot = false;
  for (const ch of normalized) {
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if (ch === '.' && !hasDot) {
      result += '.';
      hasDot = true;
    }
  }
  return result;
}

function parseWeightKg(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '.') return null;
  const num = Number.parseFloat(trimmed);
  if (!Number.isFinite(num) || num < MIN_WEIGHT_KG || num > MAX_WEIGHT_KG) return null;
  return Math.round(num * 10) / 10;
}

export function MorningCheckInCard({
  todayEntry,
  defaultWeightKg,
  onSaveMorning,
}: MorningCheckInCardProps): JSX.Element {
  const loggedMorning = todayEntry?.morning;
  const [isEditing, setIsEditing] = useState(false);
  const [weightInput, setWeightInput] = useState<string>(() =>
    (loggedMorning?.weightKg ?? defaultWeightKg).toFixed(1)
  );
  const [biofeedback, setBiofeedback] = useState<1 | 2 | 3 | 4 | 5>(
    () => loggedMorning?.biofeedback ?? 3
  );

  // Resync when day changes, Demo/Fresh resets, or morning entry is updated externally
  useEffect(() => {
    setWeightInput((loggedMorning?.weightKg ?? defaultWeightKg).toFixed(1));
    setBiofeedback(loggedMorning?.biofeedback ?? 3);
    setIsEditing(false);
  }, [
    todayEntry?.date,
    loggedMorning?.weightKg,
    loggedMorning?.biofeedback,
    loggedMorning?.loggedAt,
    defaultWeightKg,
  ]);

  const parsedWeight = parseWeightKg(weightInput);
  const isWeightInvalid = parsedWeight === null;
  const weightError =
    weightInput.trim() === ''
      ? `Enter your morning weight (${MIN_WEIGHT_KG}–${MAX_WEIGHT_KG} kg).`
      : isWeightInvalid
        ? `Weight must be between ${MIN_WEIGHT_KG} and ${MAX_WEIGHT_KG} kg.`
        : null;

  const selectedBioOption =
    BIOFEEDBACK_OPTIONS.find((opt) => opt.score === biofeedback) ?? BIOFEEDBACK_OPTIONS[2];

  const handleStepWeight = (delta: number): void => {
    const base = parsedWeight ?? loggedMorning?.weightKg ?? defaultWeightKg;
    const next = Math.min(
      MAX_WEIGHT_KG,
      Math.max(MIN_WEIGHT_KG, Math.round((base + delta) * 10) / 10)
    );
    setWeightInput(next.toFixed(1));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (parsedWeight === null) return;
    onSaveMorning({
      weightKg: parsedWeight,
      biofeedback,
    });
    setIsEditing(false);
  };

  // Collapsed compact single-row summary strip once AM is logged
  if (loggedMorning && !isEditing) {
    const loggedBioOption =
      BIOFEEDBACK_OPTIONS.find((opt) => opt.score === loggedMorning.biofeedback) ??
      BIOFEEDBACK_OPTIONS[2];

    return (
      <section className="card-surface rounded-2xl px-3 min-[360px]:px-3.5 py-2 flex items-center justify-between gap-2 min-h-[56px]">
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="flex items-center gap-1.5 min-w-0 text-sm">
            <span className="font-semibold text-zinc-100 tabular-nums whitespace-nowrap">
              {loggedMorning.weightKg.toFixed(1)} kg
            </span>
            <span className="text-zinc-600 shrink-0">·</span>
            <span
              className={`text-xs font-medium tabular-nums truncate ${loggedBioOption.textClass}`}
            >
              <span className="hidden min-[360px]:inline">Biofeedback</span>
              <span className="min-[360px]:hidden">Bio</span> {loggedMorning.biofeedback}/5
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsEditing(true)}
          className="min-h-[44px] px-3 rounded-xl bg-[#18181F] border border-[#282834] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#20202A] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform shrink-0"
        >
          <Pencil className="w-3.5 h-3.5 text-zinc-400" />
          <span>Edit</span>
        </button>
      </section>
    );
  }

  // Expanded Morning Check-In form
  return (
    <section className="card-surface rounded-2xl p-3.5 min-[360px]:p-4">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Card Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-amber-500/12 border border-amber-500/25 flex items-center justify-center shrink-0">
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                Step 1 · AM
              </div>
              <h2 className="text-sm font-semibold text-zinc-100 leading-tight">
                Morning Check-In
              </h2>
            </div>
          </div>

          {isEditing && loggedMorning && (
            <button
              type="button"
              onClick={() => {
                setWeightInput(loggedMorning.weightKg.toFixed(1));
                setBiofeedback(loggedMorning.biofeedback);
                setIsEditing(false);
              }}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-zinc-400 hover:text-zinc-200 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform"
            >
              Cancel
            </button>
          )}
        </div>

        {/* Morning Weight Stepper + Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="morning-weight-input"
              className="text-xs font-medium text-zinc-400"
            >
              Morning Weight (kg)
            </label>
            <span className="text-[11px] text-zinc-500 tabular-nums">±0.1 kg step</span>
          </div>

          <div className="flex items-center gap-1.5 min-[360px]:gap-2">
            <button
              type="button"
              onClick={() => handleStepWeight(-0.1)}
              aria-label="Decrease weight by 0.1 kg"
              className="min-h-[48px] min-w-[54px] min-[360px]:min-w-[60px] px-2 min-[360px]:px-2.5 rounded-xl bg-[#18181F] border border-[#282834] text-zinc-200 hover:bg-[#20202A] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform inline-flex items-center justify-center gap-0.5 text-xs font-semibold tabular-nums shrink-0"
            >
              <Minus className="w-3.5 h-3.5 text-zinc-400" />
              <span>0.1</span>
            </button>

            <div
              className={`flex-1 min-w-0 h-[48px] rounded-xl bg-[#0D0D11] border px-2.5 min-[360px]:px-3 flex items-center justify-center gap-1.5 transition ${
                isWeightInvalid
                  ? 'border-rose-500/70 focus-within:border-rose-400'
                  : 'border-[#272732] focus-within:border-teal-500/60'
              }`}
            >
              <input
                id="morning-weight-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={isWeightInvalid}
                aria-describedby={weightError ? 'morning-weight-error' : undefined}
                value={weightInput}
                onChange={(e) => setWeightInput(sanitizeDecimalInput(e.target.value))}
                placeholder={defaultWeightKg.toFixed(1)}
                className="w-full min-w-0 bg-transparent text-center text-xl font-semibold tabular-nums text-zinc-50 placeholder:text-zinc-600 outline-none"
              />
              <span className="text-xs font-medium text-zinc-500 shrink-0">kg</span>
            </div>

            <button
              type="button"
              onClick={() => handleStepWeight(0.1)}
              aria-label="Increase weight by 0.1 kg"
              className="min-h-[48px] min-w-[54px] min-[360px]:min-w-[60px] px-2 min-[360px]:px-2.5 rounded-xl bg-[#18181F] border border-[#282834] text-zinc-200 hover:bg-[#20202A] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform inline-flex items-center justify-center gap-0.5 text-xs font-semibold tabular-nums shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-zinc-400" />
              <span>0.1</span>
            </button>
          </div>

          {weightError && (
            <p
              id="morning-weight-error"
              role="alert"
              className="text-[11px] font-medium text-rose-400 tabular-nums"
            >
              {weightError}
            </p>
          )}
        </div>

        {/* Waking Biofeedback (1–5) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-400">Waking Biofeedback</span>
            <span
              className={`text-xs font-medium tabular-nums ${selectedBioOption.textClass}`}
            >
              {selectedBioOption.score}/5 · {selectedBioOption.label}
            </span>
          </div>

          <div
            className="grid grid-cols-5 gap-1 min-[360px]:gap-1.5"
            role="radiogroup"
            aria-label="Waking Biofeedback"
          >
            {BIOFEEDBACK_OPTIONS.map((opt) => {
              const isSelected = biofeedback === opt.score;
              return (
                <button
                  key={opt.score}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setBiofeedback(opt.score)}
                  className={`min-h-[52px] min-w-0 px-0.5 min-[360px]:px-1 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 active:scale-[0.97] transition-transform ${
                    isSelected
                      ? opt.activeClass
                      : 'bg-[#16161C] border-[#252530] text-zinc-400 hover:bg-[#1C1C24] hover:text-zinc-200'
                  }`}
                >
                  <span className="text-[15px] font-semibold leading-none tabular-nums">
                    {opt.score}
                  </span>
                  <span className="text-[8.5px] min-[360px]:text-[9.5px] leading-tight tracking-tight truncate max-w-full">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary CTA */}
        <button
          type="submit"
          disabled={isWeightInvalid}
          className={`w-full min-h-[48px] px-4 rounded-xl text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform ${
            !isWeightInvalid
              ? 'bg-teal-500 hover:bg-teal-400 active:scale-[0.97] text-zinc-950'
              : 'bg-zinc-800/80 border border-zinc-700/50 text-zinc-500 cursor-not-allowed'
          }`}
        >
          {loggedMorning ? 'Update Morning Check-In' : 'Save Morning Check-In'}
        </button>
      </form>
    </section>
  );
}
