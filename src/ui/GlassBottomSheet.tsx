import { useEffect, type JSX, type PointerEvent, type ReactNode } from 'react';
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion';
import { REDUCED_TRANSITION, SPRING_SMOOTH } from './motion';

export interface GlassBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabel: string;
  maxHeightClass?: string;
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, [role="button"], [role="slider"]';

export function GlassBottomSheet({
  isOpen,
  onClose,
  ariaLabel,
  maxHeightClass = 'max-h-[90dvh]',
  header,
  footer,
  children,
}: GlassBottomSheetProps): JSX.Element {
  const reduced = Boolean(useReducedMotion());
  const dragControls = useDragControls();

  // Escape key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Body scroll lock while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const handleDragStart = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest(INTERACTIVE_SELECTOR)) {
      return;
    }
    dragControls.start(event);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 460) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          {/* Soft daylight dim backdrop */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduced ? REDUCED_TRANSITION : { duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1C1917]/30 backdrop-blur-[3px]"
          />

          {/* Ceramic frosted bottom sheet */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={reduced ? REDUCED_TRANSITION : SPRING_SMOOTH}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.4 }}
            onDragEnd={handleDragEnd}
            className={`relative z-10 w-full max-w-md flex flex-col rounded-t-[30px] bg-[rgba(252,251,248,0.95)] backdrop-blur-2xl border-t border-x border-[#1C1917]/[0.08] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.95),0_-14px_40px_rgba(28,25,23,0.14)] safe-bottom overflow-hidden ${maxHeightClass}`}
          >
            {/* Grabber + optional header act as drag-down handle */}
            <div
              onPointerDown={handleDragStart}
              className="shrink-0 select-none touch-none cursor-grab active:cursor-grabbing"
            >
              <div className="flex justify-center pt-2.5 pb-1.5">
                <div className="w-10 h-1.5 rounded-full bg-[#1C1917]/[0.18]" />
              </div>
              {header}
            </div>

            {/* Inner scrollable content (zero gesture conflict with drag handle) */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {children}
            </div>

            {footer && <div className="shrink-0">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
