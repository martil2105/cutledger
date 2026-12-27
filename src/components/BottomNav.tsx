import { CalendarDays, Flame, SlidersHorizontal, TrendingDown } from 'lucide-react';
import type { ComponentType } from 'react';

export type AppTab = 'today' | 'analytics' | 'history' | 'setup';

export interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  hasAnalyticsAlert?: boolean;
  analyticsAlertTone?: 'teal' | 'amber';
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
  analyticsAlertTone = 'teal',
  setupBadge = false,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 inset-x-0 z-40 bg-[#09090B]/95 backdrop-blur-md border-t border-[#23232B] safe-bottom"
    >
      <div
        role="tablist"
        aria-label="CutLedger tabs"
        className="max-w-md mx-auto grid grid-cols-4 px-2 pt-1.5"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          const showAnalyticsDot = id === 'analytics' && hasAnalyticsAlert && !isActive;
          const showSetupDot = id === 'setup' && setupBadge;

          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={label}
              onClick={() => onSelectTab(id)}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[52px] rounded-xl transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                isActive
                  ? 'text-teal-400'
                  : 'text-zinc-500 hover:text-zinc-300 active:text-zinc-200'
              }`}
            >
              <span
                className={`relative flex items-center justify-center w-10 h-7 rounded-full transition-colors ${
                  isActive ? 'bg-teal-500/12' : 'bg-transparent'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.8} />
                {showAnalyticsDot && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-0.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-[#09090B] ${
                      analyticsAlertTone === 'amber' ? 'bg-amber-400' : 'bg-teal-400'
                    }`}
                  />
                )}
                {showSetupDot && (
                  <span
                    aria-label="Backup recommended"
                    className="absolute top-0.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[#09090B]"
                  />
                )}
              </span>
              <span
                className={`text-[11px] leading-none tracking-tight ${
                  isActive ? 'font-semibold text-teal-400' : 'font-medium text-zinc-500'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
