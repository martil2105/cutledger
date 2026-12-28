import { MotionConfig, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnalyticsTab } from './components/AnalyticsTab';
import { BottomNav, type AppTab } from './components/BottomNav';
import { DayEditModal } from './components/DayEditModal';
import { HistoryTab } from './components/HistoryTab';
import { SetupTab } from './components/SetupTab';
import { TodayTab } from './components/TodayTab';
import { WhatIfModal } from './components/WhatIfModal';
import { computeMinBaseBurnKcal, getPhaseForCutDay } from './engine/defaults';
import { computeCutSummary } from './engine/metrics';
import {
  createFreshAppData,
  exportAppDataJson,
  importAppDataJson,
  isBackupOverdue,
  loadAppData,
  requestPersistentStorage,
  saveAppData,
} from './storage/repository';
import type {
  AppData,
  CutPhase,
  DayEntry,
  EveningLog,
  MorningLog,
  UserConfig,
} from './types';
import { useMotionPresets } from './ui/motion';
import {
  addDays,
  daysBetween,
  getLocalDateKey,
  isLateNightWindow,
} from './utils/dates';

function AppShell() {
  const { reduced, smooth } = useMotionPresets();
  const [todayDate, setTodayDate] = useState<string>(() => getLocalDateKey());
  const [isLateNight, setIsLateNight] = useState<boolean>(() => isLateNightWindow());
  const [appData, setAppData] = useState<AppData>(() => loadAppData());
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [sheetDate, setSheetDate] = useState<string>(() => getLocalDateKey());
  const [whatIfOpen, setWhatIfOpen] = useState<boolean>(false);

  // Fire-and-forget persistent storage request on mount
  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  // Refresh local calendar date & late-night (00:00-03:59) window on visibilitychange,
  // window focus, local boundary timers (00:00 and 04:00), and a lightweight 60s check.
  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      const currentDate = getLocalDateKey(now);
      const currentLateNight = isLateNightWindow(now);
      setTodayDate((prev) => (prev === currentDate ? prev : currentDate));
      setIsLateNight((prev) => (prev === currentLateNight ? prev : currentLateNight));
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };

    const now = new Date();
    const nextBoundary = isLateNightWindow(now)
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 4, 0, 1, 0)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1, 0);
    const msUntilBoundary = Math.max(1000, nextBoundary.getTime() - now.getTime());

    const boundaryTimer = window.setTimeout(syncClock, msUntilBoundary);
    const heartbeat = window.setInterval(syncClock, 60_000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncClock);

    return () => {
      window.clearTimeout(boundaryTimer);
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncClock);
    };
  }, [todayDate, isLateNight]);

  // Persist every appData update
  useEffect(() => {
    saveAppData(appData);
  }, [appData]);

  const summary = useMemo(
    () => computeCutSummary(appData.config, appData.entries, todayDate),
    [appData.config, appData.entries, todayDate]
  );

  const todayEntry = appData.entries[todayDate];
  const yesterdayDate = useMemo(() => addDays(todayDate, -1), [todayDate]);
  const yesterdayEntry = appData.entries[yesterdayDate];
  const backupOverdue = useMemo(() => isBackupOverdue(appData), [appData]);

  const handleSelectTab = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo(0, 0);
  }, []);

  const handleOpenDayEditor = useCallback((date: string) => {
    setSheetDate(date);
    setEditingDate(date);
  }, []);

  const handleSaveMorning = useCallback(
    (morning: Omit<MorningLog, 'loggedAt'>) => {
      setAppData((prev) => {
        const existing = prev.entries[todayDate];
        const wasEmpty = Object.keys(prev.entries).length === 0;
        const nextConfig =
          wasEmpty && prev.config.startDate !== todayDate
            ? { ...prev.config, startDate: todayDate }
            : prev.config;

        const nextEntry: DayEntry = {
          date: todayDate,
          status: existing?.evening ? 'closed' : 'open',
          morning: {
            ...morning,
            loggedAt: new Date().toISOString(),
          },
          ...(existing?.evening ? { evening: existing.evening } : {}),
        };

        return {
          ...prev,
          config: nextConfig,
          entries: {
            ...prev.entries,
            [todayDate]: nextEntry,
          },
        };
      });
    },
    [todayDate]
  );

  const handleSaveEveningForDate = useCallback(
    (
      targetDate: string,
      evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & {
        phase?: CutPhase;
      }
    ) => {
      setAppData((prev) => {
        const existing = prev.entries[targetDate];
        const wasEmpty = Object.keys(prev.entries).length === 0;
        const nextConfig =
          wasEmpty && targetDate === todayDate && prev.config.startDate !== todayDate
            ? { ...prev.config, startDate: todayDate }
            : prev.config;

        const targetCutDay = Math.max(
          1,
          daysBetween(nextConfig.startDate, targetDate) + 1
        );
        const resolvedPhase =
          evening.phase ??
          existing?.evening?.phase ??
          getPhaseForCutDay(targetCutDay, nextConfig, true);

        const nextEntry: DayEntry = {
          date: targetDate,
          status: 'closed',
          ...(existing?.morning ? { morning: existing.morning } : {}),
          evening: {
            preMealHunger: evening.preMealHunger,
            lateCravings: evening.lateCravings,
            intakeKcal: evening.intakeKcal,
            activities: evening.activities,
            stepTier: evening.stepTier,
            hitProtein: evening.hitProtein,
            baseBurnSnapshot:
              existing?.evening?.baseBurnSnapshot ?? nextConfig.baseBurnKcal,
            phase: resolvedPhase,
            closedAt: new Date().toISOString(),
          },
        };

        return {
          ...prev,
          config: nextConfig,
          entries: {
            ...prev.entries,
            [targetDate]: nextEntry,
          },
        };
      });
    },
    [todayDate]
  );

  const handleSaveEvening = useCallback(
    (
      evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & {
        phase?: CutPhase;
      }
    ) => {
      handleSaveEveningForDate(todayDate, evening);
    },
    [handleSaveEveningForDate, todayDate]
  );

  const handleApplyRecalibration = useCallback(() => {
    const adjustment = summary.recalibration.suggestedAdjustmentKcal;
    if (adjustment === null || adjustment === 0) return;

    setAppData((prev) => {
      const minBase = computeMinBaseBurnKcal(prev.config);
      return {
        ...prev,
        config: {
          ...prev.config,
          baseBurnKcal: Math.max(
            minBase,
            Math.round(prev.config.baseBurnKcal + adjustment)
          ),
        },
      };
    });
  }, [summary.recalibration.suggestedAdjustmentKcal]);

  const handleResetFresh = useCallback(() => {
    setEditingDate(null);
    setWhatIfOpen(false);
    setAppData(createFreshAppData(todayDate));
  }, [todayDate]);

  const handleUpdateConfig = useCallback((nextConfig: UserConfig) => {
    const minBase = computeMinBaseBurnKcal(nextConfig);
    const clampedConfig: UserConfig =
      nextConfig.baseBurnKcal < minBase
        ? { ...nextConfig, baseBurnKcal: minBase }
        : nextConfig;
    setAppData((prev) => ({
      ...prev,
      config: clampedConfig,
    }));
  }, []);

  const handleSaveDayEntry = useCallback((updatedEntry: DayEntry) => {
    setAppData((prev) => ({
      ...prev,
      entries: {
        ...prev.entries,
        [updatedEntry.date]: updatedEntry,
      },
    }));
    setEditingDate(null);
  }, []);

  const handleDeleteDayEntry = useCallback((date: string) => {
    setAppData((prev) => {
      const nextEntries = { ...prev.entries };
      delete nextEntries[date];
      return {
        ...prev,
        entries: nextEntries,
      };
    });
    setEditingDate(null);
  }, []);

  const handleExportJson = useCallback(
    () => exportAppDataJson(appData),
    [appData]
  );

  const handleMarkBackupCompleted = useCallback(() => {
    setAppData((prev) => ({
      ...prev,
      lastBackupAt: new Date().toISOString(),
    }));
  }, []);

  const handleImportJson = useCallback(
    (raw: string): { ok: boolean; message: string } => {
      try {
        const parsed = importAppDataJson(raw);
        setEditingDate(null);
        setWhatIfOpen(false);
        setAppData(parsed);
        const count = Object.keys(parsed.entries).length;
        return {
          ok: true,
          message: `Restored backup successfully (${count} ${count === 1 ? 'day' : 'days'}).`,
        };
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : 'Invalid CutLedger JSON backup.';
        return { ok: false, message: reason };
      }
    },
    []
  );

  const activeSheetDate = editingDate ?? sheetDate;
  const editingEntry = appData.entries[activeSheetDate];
  const editingMetrics = summary.days.find((d) => d.date === activeSheetDate);
  const editingCutDay =
    editingMetrics?.cutDay ??
    daysBetween(appData.config.startDate, activeSheetDate) + 1;

  const defaultModalWeightKg =
    summary.latestWeightKg ?? appData.config.startWeightKg;

  const hasAnalyticsAlert =
    summary.recalibration.shouldPrompt || summary.refeedAdvisoryActive;
  const analyticsAlertTone = summary.refeedAdvisoryActive ? 'ochre' : 'pine';
  const isModalOpen = editingDate !== null || whatIfOpen;

  return (
    <div className="min-h-[100dvh] bg-[#F6F5F1] text-[#1C1917]">
      {/* 3D Spatial Push-Back Shell (overflow-x-clip keeps position:sticky headers working cleanly) */}
      <motion.div
        initial={false}
        animate={
          isModalOpen && !reduced
            ? { scale: 0.96, opacity: 0.72, borderRadius: 28 }
            : { scale: 1, opacity: 1, borderRadius: 0 }
        }
        transition={smooth}
        style={{ transformOrigin: 'center top' }}
        className="min-h-[100dvh] bg-[#F6F5F1] overflow-x-clip"
      >
        <main className="relative max-w-md mx-auto min-h-[100dvh] px-4 safe-top safe-pb-dock">
          {/* Keep TodayTab mounted via CSS hidden so in-progress PM drafts survive tab switches */}
          <div className={activeTab === 'today' ? undefined : 'hidden'}>
            <TodayTab
              config={appData.config}
              summary={summary}
              todayEntry={todayEntry}
              yesterdayEntry={yesterdayEntry}
              isLateNight={isLateNight}
              onSaveMorning={handleSaveMorning}
              onSaveEvening={handleSaveEvening}
              onSaveEveningForDate={handleSaveEveningForDate}
              onEditDate={handleOpenDayEditor}
              onOpenWhatIf={() => setWhatIfOpen(true)}
              onOpenSetup={() => handleSelectTab('setup')}
              onApplyRecalibration={handleApplyRecalibration}
              onOpenAnalytics={() => handleSelectTab('analytics')}
            />
          </div>

          {/* Keep AnalyticsTab conditionally mounted so Recharts always measures visible width */}
          {activeTab === 'analytics' && (
            <AnalyticsTab
              config={appData.config}
              summary={summary}
              onApplyRecalibration={handleApplyRecalibration}
              onOpenWhatIf={() => setWhatIfOpen(true)}
            />
          )}

          {activeTab === 'history' && (
            <HistoryTab
              config={appData.config}
              summary={summary}
              entries={appData.entries}
              onSelectDay={handleOpenDayEditor}
            />
          )}

          {activeTab === 'setup' && (
            <SetupTab
              config={appData.config}
              summary={summary}
              lastBackupAt={appData.lastBackupAt}
              backupOverdue={backupOverdue}
              onUpdateConfig={handleUpdateConfig}
              onResetFresh={handleResetFresh}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
              onMarkBackupCompleted={handleMarkBackupCompleted}
            />
          )}
        </main>
      </motion.div>

      {/* Siblings OUTSIDE scaled shell so position:fixed never traps inside transform */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        hasAnalyticsAlert={hasAnalyticsAlert}
        analyticsAlertTone={analyticsAlertTone}
        setupBadge={backupOverdue}
      />

      <DayEditModal
        isOpen={editingDate !== null}
        date={activeSheetDate}
        cutDay={editingCutDay}
        entry={editingEntry}
        dayMetrics={editingMetrics}
        defaultWeightKg={defaultModalWeightKg}
        config={appData.config}
        onSave={handleSaveDayEntry}
        onDelete={handleDeleteDayEntry}
        onClose={() => setEditingDate(null)}
      />

      <WhatIfModal
        isOpen={whatIfOpen}
        summary={summary}
        config={appData.config}
        onClose={() => setWhatIfOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppShell />
    </MotionConfig>
  );
}

export default App;
