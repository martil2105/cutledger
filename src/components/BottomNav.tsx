import { motion } from 'framer-motion';
import { CalendarDays, Flame, SlidersHorizontal, TrendingDown } from 'lucide-react';
import type { ComponentType } from 'react';
import { useMotionPresets } from '../ui/motion';

export type AppTab = 'today' | 'analytics' | 'history' | 'setup';

export interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  hasAnalyticsAlert?: boolean;
  analyticsAlertTone?: 'pine' | 'ochre';
  setupBadge?: boolean;
}

interface NavItem {
  id: AppTab;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'today', label: 'Today', icon: Flame },
  { id: 'analytics', label: 'Analytics', icon: TrendingDown },
  { id: 'history', label: 'History', icon: CalendarDays },
  { id: 'setup', label: 'Setup', icon: SlidersHorizontal },
];

export function BottomNav({
  activeTab,
  onSelectTab,
  hasAnalyticsAlert = false,
  analyticsAlertTone = 'pine',
  setupBadge = false,
}: BottomNavProps) {
  const { reduced, snappy } = useMotionPresets();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed left-1/2 -translate-x-1/2 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 w-[min(calc(100%-24px),368px)] rounded-full revolut-dock p-1.5"
    >
      <div
        role="tablist"
        aria-label="CutLedger tabs"
        className="grid grid-cols-4 gap-0.5"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          const showAnalyticsDot = id === 'analytics' && hasAnalyticsAlert && !isActive;
          const showSetupDot = id === 'setup' && setupBadge;

          return (
            <motion.button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={label}
              onClick={() => onSelectTab(id)}
              whileTap={reduced ? undefined : { scale: 0.94 }}
              transition={snappy}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                isActive
                  ? 'text-[#1C1917]'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="activeNavPill"
                  transition={snappy}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-[#1C1917]/[0.08] border border-[#1C1917]/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                />
              )}

              <span className="relative z-10 flex items-center justify-center w-6 h-5">
                <Icon
                  className={`w-[19px] h-[19px] ${isActive ? 'text-[#2F5445]' : ''}`}
                  strokeWidth={isActive ? 2.2 : 1.75}
                />
                {showAnalyticsDot && (
                  <span
                    aria-hidden="true"
                    className={`absolute -top-0.5 -right-1 w-2 h-2 rounded-full ring-2 ring-[#FAF9F6] ${
                      analyticsAlertTone === 'ochre' ? 'bg-[#B07D48]' : 'bg-[#3F6A58]'
                    }`}
                  />
                )}
                {showSetupDot && (
                  <span
                    aria-label="Backup recommended"
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#B07D48] ring-2 ring-[#FAF9F6]"
                  />
                )}
              </span>

              <span
                className={`relative z-10 text-[10.5px] leading-none tracking-tight ${
                  isActive ? 'font-semibold text-[#1C1917]' : 'font-medium text-[#78716C]'
                }`}
              >
                {label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}
