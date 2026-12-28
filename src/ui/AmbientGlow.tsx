import type { JSX } from 'react';
import { motion, useReducedMotion, type MotionValue } from 'framer-motion';
import type { CutPhase } from '../types';

export interface AmbientGlowProps {
  phase: CutPhase;
  y?: MotionValue<number>;
  opacity?: MotionValue<number>;
}

const PHASE_MESHES: ReadonlyArray<{ phase: CutPhase; backgroundImage: string }> = [
  {
    phase: 'sprint',
    // Fjord Mist over Alabaster
    backgroundImage: [
      'radial-gradient(ellipse 80% 60% at 22% 8%, rgba(74, 107, 130, 0.12) 0%, rgba(74, 107, 130, 0) 68%)',
      'radial-gradient(ellipse 75% 58% at 82% 24%, rgba(148, 163, 184, 0.08) 0%, rgba(148, 163, 184, 0) 70%)',
    ].join(', '),
  },
  {
    phase: 'refeed',
    // Warm Oat / Sand over Alabaster
    backgroundImage: [
      'radial-gradient(ellipse 80% 60% at 24% 8%, rgba(194, 149, 98, 0.13) 0%, rgba(194, 149, 98, 0) 68%)',
      'radial-gradient(ellipse 75% 58% at 80% 24%, rgba(217, 185, 145, 0.09) 0%, rgba(217, 185, 145, 0) 70%)',
    ].join(', '),
  },
  {
    phase: 'moderate',
    // Soft Sage / Pine Mist over Alabaster
    backgroundImage: [
      'radial-gradient(ellipse 80% 60% at 24% 8%, rgba(63, 106, 88, 0.11) 0%, rgba(63, 106, 88, 0) 68%)',
      'radial-gradient(ellipse 75% 58% at 80% 24%, rgba(134, 168, 152, 0.08) 0%, rgba(134, 168, 152, 0) 70%)',
    ].join(', '),
  },
];

export function AmbientGlow({ phase, y, opacity }: AmbientGlowProps): JSX.Element {
  const reduced = Boolean(useReducedMotion());

  return (
    <div
      aria-hidden="true"
      className="fixed left-1/2 -translate-x-1/2 top-0 w-full max-w-md h-[420px] pointer-events-none overflow-hidden z-0"
      style={{
        maskImage: 'linear-gradient(to bottom, black 0%, black 60%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 60%, transparent 100%)',
      }}
    >
      <motion.div
        style={{ y, opacity }}
        className="relative w-full h-full will-change-transform"
      >
        {PHASE_MESHES.map((layer) => (
          <motion.div
            key={layer.phase}
            initial={false}
            animate={{ opacity: phase === layer.phase ? 1 : 0 }}
            transition={{ duration: reduced ? 0.01 : 0.65, ease: 'easeOut' }}
            className="absolute inset-0"
            style={{ backgroundImage: layer.backgroundImage }}
          />
        ))}
      </motion.div>
    </div>
  );
}
