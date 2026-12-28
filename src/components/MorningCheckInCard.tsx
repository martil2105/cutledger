import { useEffect, useState, type FormEvent, type JSX } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Minus, Pencil, Plus, Sun } from 'lucide-react';
import type { DayEntry, MorningLog } from '../types';
import { useMotionPresets } from '../ui/motion';

export interface MorningCheckInCardProps {
  todayEntry: DayEntry | undefined;
  defaultWeightKg: number;
  editRequestCount?: number;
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
    activeClass: 'bg-[#A85549]/[0.12] border-[#A85549]/35 text-[#96463B] shadow-sm',
    textClass: 'text-[#96463B]',
  },
  {
    score: 2,
    label: 'Low',
    activeClass: 'bg-[#B07D48]/[0.13] border-[#B07D48]/35 text-[#8F6334] shadow-sm',
    textClass: 'text-[#8F6334]',
  },
  {
    score: 3,
    label: 'Normal',
    activeClass: 'bg-[#4A6B82]/[0.12] border-[#4A6B82]/35 text-[#3B596E] shadow-sm',
    textClass: 'text-[#3B596E]',
  },
  {
    score: 4,
    label: 'Good',
    activeClass: 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/35 text-[#2F5445] shadow-sm',
    textClass: 'text-[#2F5445]',
  },
  {
    score: 5,
    label: 'Dialed',
    activeClass: 'bg-[#3F6A58]/[0.16] border-[#2F5445]/45 text-[#2F5445] shadow-sm',
    textClass: 'text-[#2F5445]',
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
  editRequestCount = 0,
  onSaveMorning,
}: MorningCheckInCardProps): JSX.Element {
  const { reduced, snappy, smooth, tap } = useMotionPresets();
  const loggedMorning = todayEntry?.morning;
  const [isEditing, setIsEditing] = useState(false);
  const [weightInput, setWeightInput] = useState<string>(() =>
    (loggedMorning?.weightKg ?? defaultWeightKg).toFixed(1)
  );
  const [biofeedback, setBiofeedback] = useState<1 | 2 | 3 | 4 | 5>(
    () => loggedMorning?.biofeedback ?? 3
  );

  // Resync when day changes, reset happens, or morning entry is updated externally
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

  // Expand cleanly when triggered by "Weigh-In" quick action
  useEffect(() => {
    if (editRequestCount > 0) {
      setIsEditing(true);
    }
  }, [editRequestCount]);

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

  const isCollapsed = Boolean(loggedMorning) && !isEditing;
  const loggedBioOption =
    BIOFEEDBACK_OPTIONS.find((opt) => opt.score === loggedMorning?.biofeedback) ??
    BIOFEEDBACK_OPTIONS[2];

  const swapInitial = reduced ? false : { opacity: 0, scale: 0.985 };
  const swapExit = reduced ? { opacity: 0 } : { opacity: 0, scale: 0.985 };

  return (
    <motion.section
      layout={reduced ? false : 'position'}
      transition={smooth}
      className={`revolut-card ${isCollapsed ? 'px-4 py-3' : 'p-4 min-[360px]:p-5'}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {isCollapsed && loggedMorning ? (
          <motion.div
            key="morning-collapsed"
            layout={reduced ? false : 'position'}
            initial={swapInitial}
            animate={{ opacity: 1, scale: 1 }}
            exit={swapExit}
            transition={smooth}
            className="flex items-center justify-between gap-2 min-h-[44px]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-[#2F5445]" />
              </div>
              <div className="flex items-center gap-1.5 min-w-0 text-sm">
                <span className="font-semibold text-[#1C1917] tabular-nums whitespace-nowrap">
                  {loggedMorning.weightKg.toFixed(1)} kg
                </span>
                <span className="text-[#1C1917]/25 shrink-0">·</span>
                <span
                  className={`text-xs font-medium tabular-nums truncate ${loggedBioOption.textClass}`}
                >
                  <span className="hidden min-[360px]:inline">Biofeedback</span>
                  <span className="min-[360px]:hidden">Bio</span> {loggedMorning.biofeedback}/5
                </span>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={() => setIsEditing(true)}
              className="min-h-[44px] px-3.5 rounded-full revolut-pill-well text-[#1C1917] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 shrink-0"
            >
              <Pencil className="w-3.5 h-3.5 text-[#78716C]" />
              <span>Edit</span>
            </motion.button>
          </motion.div>
        ) : (
          <motion.form
            key="morning-expanded"
            layout={reduced ? false : 'position'}
            initial={swapInitial}
            animate={{ opacity: 1, scale: 1 }}
            exit={swapExit}
            transition={smooth}
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {/* Card Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#B07D48]/[0.12] border border-[#B07D48]/25 flex items-center justify-center shrink-0">
                  <Sun className="w-4 h-4 text-[#8F6334]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#78716C]">
                    Step 1 · AM
                  </div>
                  <h2 className="text-sm font-semibold text-[#1C1917] leading-tight">
                    Morning Check-In
                  </h2>
                </div>
              </div>

              {isEditing && loggedMorning && (
                <motion.button
                  type="button"
                  whileTap={tap}
                  transition={snappy}
                  onClick={() => {
                    setWeightInput(loggedMorning.weightKg.toFixed(1));
                    setBiofeedback(loggedMorning.biofeedback);
                    setIsEditing(false);
                  }}
                  className="min-h-[44px] px-3 rounded-full text-xs font-medium text-[#78716C] hover:text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50"
                >
                  Cancel
                </motion.button>
              )}
            </div>

            {/* Morning Weight Stepper + Input */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="morning-weight-input"
                  className="text-xs font-medium text-[#57534E]"
                >
                  Morning Weight (kg)
                </label>
                <span className="text-[11px] text-[#78716C] tabular-nums">±0.1 kg step</span>
              </div>

              <div className="flex items-center gap-1.5 min-[360px]:gap-2">
                <motion.button
                  type="button"
                  whileTap={tap}
                  transition={snappy}
                  onClick={() => handleStepWeight(-0.1)}
                  aria-label="Decrease weight by 0.1 kg"
                  className="min-h-[48px] min-w-[54px] min-[360px]:min-w-[60px] px-2 min-[360px]:px-2.5 rounded-2xl revolut-tile text-[#1C1917] hover:bg-[#E7E3DA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 inline-flex items-center justify-center gap-0.5 text-xs font-semibold tabular-nums shrink-0 transition-colors"
                >
                  <Minus className="w-3.5 h-3.5 text-[#57534E]" />
                  <span>0.1</span>
                </motion.button>

                <div
                  className={`flex-1 min-w-0 h-[48px] rounded-2xl bg-white/80 border px-2.5 min-[360px]:px-3 flex items-center justify-center gap-1.5 transition-colors ${
                    isWeightInvalid
                      ? 'border-[#A85549] focus-within:border-[#96463B]'
                      : 'border-[#1C1917]/[0.10] focus-within:border-[#3F6A58]/55'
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
                    className="w-full min-w-0 bg-transparent text-center text-xl font-semibold tabular-nums text-[#1C1917] placeholder:text-[#A8A29E] outline-none"
                  />
                  <span className="text-xs font-medium text-[#78716C] shrink-0">kg</span>
                </div>

                <motion.button
                  type="button"
                  whileTap={tap}
                  transition={snappy}
                  onClick={() => handleStepWeight(0.1)}
                  aria-label="Increase weight by 0.1 kg"
                  className="min-h-[48px] min-w-[54px] min-[360px]:min-w-[60px] px-2 min-[360px]:px-2.5 rounded-2xl revolut-tile text-[#1C1917] hover:bg-[#E7E3DA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 inline-flex items-center justify-center gap-0.5 text-xs font-semibold tabular-nums shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-[#57534E]" />
                  <span>0.1</span>
                </motion.button>
              </div>

              {weightError && (
                <p
                  id="morning-weight-error"
                  role="alert"
                  className="text-[11px] font-medium text-[#96463B] tabular-nums"
                >
                  {weightError}
                </p>
              )}
            </div>

            {/* Waking Biofeedback (1–5) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#57534E]">Waking Biofeedback</span>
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
                    <motion.button
                      key={opt.score}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      whileTap={tap}
                      transition={snappy}
                      onClick={() => setBiofeedback(opt.score)}
                      className={`min-h-[52px] min-w-0 px-0.5 min-[360px]:px-1 py-1.5 rounded-2xl border flex flex-col items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                        isSelected
                          ? opt.activeClass
                          : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:bg-white hover:text-[#1C1917]'
                      }`}
                    >
                      <span className="text-[15px] font-semibold leading-none tabular-nums">
                        {opt.score}
                      </span>
                      <span className="text-[8.5px] min-[360px]:text-[9.5px] leading-tight tracking-tight truncate max-w-full">
                        {opt.label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Primary CTA */}
            <motion.button
              type="submit"
              disabled={isWeightInvalid}
              whileTap={isWeightInvalid ? undefined : tap}
              transition={snappy}
              className={`w-full min-h-[50px] px-4 rounded-full text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                !isWeightInvalid
                  ? 'bg-[#1C1917] hover:bg-[#2E2A27] text-[#FAF9F6] shadow-sm'
                  : 'bg-[#E7E3DA] border border-[#1C1917]/[0.06] text-[#A8A29E] cursor-not-allowed'
              }`}
            >
              {loggedMorning ? 'Update Morning Check-In' : 'Save Morning Check-In'}
            </motion.button>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
