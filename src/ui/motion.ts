import { useReducedMotion, type Transition } from 'framer-motion';

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const SPRING_SMOOTH = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 30,
  mass: 0.9,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 180,
  damping: 26,
};

export const REDUCED_TRANSITION = {
  duration: 0.01,
};

export const TAP_SCALE = {
  scale: 0.975,
};

export const CARD_REVEAL_INITIAL = {
  opacity: 0.92,
  y: 12,
  scale: 0.985,
};

export const CARD_REVEAL_ANIMATE = {
  opacity: 1,
  y: 0,
  scale: 1,
};

export const CARD_REVEAL_VIEWPORT = {
  once: true,
  amount: 0.15 as const,
};

export interface MotionPresets {
  reduced: boolean;
  snappy: Transition;
  smooth: Transition;
  gentle: Transition;
  tap: typeof TAP_SCALE | undefined;
  cardInitial: false | typeof CARD_REVEAL_INITIAL;
  cardWhileInView: typeof CARD_REVEAL_ANIMATE;
}

export function useMotionPresets(): MotionPresets {
  const reduced = Boolean(useReducedMotion());

  return {
    reduced,
    snappy: reduced ? REDUCED_TRANSITION : SPRING_SNAPPY,
    smooth: reduced ? REDUCED_TRANSITION : SPRING_SMOOTH,
    gentle: reduced ? REDUCED_TRANSITION : SPRING_GENTLE,
    tap: reduced ? undefined : TAP_SCALE,
    cardInitial: reduced ? false : CARD_REVEAL_INITIAL,
    cardWhileInView: CARD_REVEAL_ANIMATE,
  };
}
