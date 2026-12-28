import { useEffect, useRef, type JSX } from 'react';
import { motion, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { SPRING_GENTLE } from './motion';

export interface AnimatedNumberProps {
  value: number;
  format?: (v: number) => string;
  className?: string;
}

const defaultFormat = (v: number): string => Math.round(v).toLocaleString();

export function AnimatedNumber({
  value,
  format = defaultFormat,
  className,
}: AnimatedNumberProps): JSX.Element {
  const reduced = Boolean(useReducedMotion());
  const formatRef = useRef(format);
  formatRef.current = format;

  const spring = useSpring(value, SPRING_GENTLE);
  const display = useTransform(spring, (latest) => formatRef.current(latest));

  useEffect(() => {
    if (reduced) {
      spring.jump(value);
    } else {
      spring.set(value);
    }
  }, [spring, value, reduced]);

  const classes = className ? `tabular-nums ${className}` : 'tabular-nums';

  if (reduced) {
    return <span className={classes}>{format(value)}</span>;
  }

  return <motion.span className={classes}>{display}</motion.span>;
}
