import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnalyticsTab } from './components/AnalyticsTab';
import { BottomNav, type AppTab } from './components/BottomNav';
import { DayEditModal } from './components/DayEditModal';
import { HistoryTab } from './components/HistoryTab';
import { SetupTab } from './components/SetupTab';
import { TodayTab } from './components/TodayTab';
import { generate21DayDemoData } from './engine/demoData';
import { computeCutSummary } from './engine/metrics';
import {
  createFreshAppData,
  exportAppDataJson,
  importAppDataJson,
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
import { getTodayIso } from './utils/dates';

export function App() {
  const [todayDate, setTodayDate] = useState<string>(() => getTodayIso());
  const [appData, setAppData] = useState<AppData>(() => loadAppData());
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [editingDate, setEditingDate] = useState<string | null>(null);

  // Fire-and-forget persistent storage request on mount
  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  // Refresh local date if app stays open across midnight
  useEffect(() => {
    const syncDate = () => {
      const current = getTodayIso();
      setTodayDate((prev) => (prev === current ? prev : current));
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncDate();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Persist every appData update
  useEffect(() => {
    saveAppData(appData);
  }, [appData]);

  const summary = useMemo(
    () => computeCutSummary(appData.config, appData.entries, todayDate),
    [appData.config, appData.entries, todayDate]
  );

  const todayEntry = appData.entries[todayDate];

  const handleSelectTab = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo(0, 0);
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

  const handleSaveEvening = useCallback(
    (
      evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & {
        phase?: CutPhase;
      }
    ) => {
      setAppData((prev) => {
        const existing = prev.entries[todayDate];
        const wasEmpty = Object.keys(prev.entries).length === 0;
        const nextConfig =
          wasEmpty && prev.config.startDate !== todayDate
            ? { ...prev.config, startDate: todayDate }
            : prev.config;

        const nextEntry: DayEntry = {
          date: todayDate,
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
            phase: evening.phase ?? summary.currentPhase,
            closedAt: new Date().toISOString(),
          },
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
    [todayDate, summary.currentPhase]
  );

  const handleApplyRecalibration = useCallback(() => {
    const adjustment = summary.recalibration.suggestedAdjustmentKcal;
    if (adjustment === null || adjustment === 0) return;

    setAppData((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        baseBurnKcal: Math.max(800, Math.round(prev.config.baseBurnKcal + adjustment)),
      },
    }));
  }, [summary.recalibration.suggestedAdjustmentKcal]);

  const handleLoadDemo = useCallback(() => {
    setEditingDate(null);
    setAppData(generate21DayDemoData(todayDate));
  }, [todayDate]);

  const handleResetFresh = useCallback(() => {
    setEditingDate(null);
    setAppData(createFreshAppData(todayDate));
  }, [todayDate]);

  const handleUpdateConfig = useCallback((nextConfig: UserConfig) => {
    setAppData((prev) => ({
      ...prev,
      config: nextConfig,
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

  const handleImportJson = useCallback(
    (raw: string): { ok: boolean; message: string } => {
      try {
        const parsed = importAppDataJson(raw);
        setEditingDate(null);
        setAppData(parsed);
        const count = Object.keys(parsed.entries).length;
        return {
          ok: true,
          message: `Imported backup successfully (${count} ${count === 1 ? 'day' : 'days'}).`,
        };
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : 'Invalid CutLedger JSON backup.';
        return { ok: false, message: reason };
      }
    },
    []
  );

  const editingEntry = editingDate ? appData.entries[editingDate] : undefined;
  const editingMetrics = editingDate
    ? summary.days.find((d) => d.date === editingDate)
    : undefined;

  const hasAnalyticsAlert =
    summary.recalibration.shouldPrompt || summary.refeedAdvisoryActive;
  const analyticsAlertTone = summary.refeedAdvisoryActive ? 'amber' : 'teal';

  return (
    <div className="min-h-dvh bg-[#09090B] text-zinc-100">
      <main className="max-w-md mx-auto min-h-dvh px-4 safe-top safe-pb-nav">
        {activeTab === 'today' && (
          <TodayTab
            config={appData.config}
            summary={summary}
            todayEntry={todayEntry}
            isDemoData={Boolean(appData.isDemoData)}
            onSaveMorning={handleSaveMorning}
            onSaveEvening={handleSaveEvening}
            onApplyRecalibration={handleApplyRecalibration}
            onLoadDemo={handleLoadDemo}
            onResetFresh={handleResetFresh}
            onOpenAnalytics={() => handleSelectTab('analytics')}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsTab
            config={appData.config}
            summary={summary}
            onApplyRecalibration={handleApplyRecalibration}
            onLoadDemo={handleLoadDemo}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            config={appData.config}
            summary={summary}
            entries={appData.entries}
            onSelectDay={(date) => setEditingDate(date)}
            onLoadDemo={handleLoadDemo}
          />
        )}

        {activeTab === 'setup' && (
          <SetupTab
            config={appData.config}
            summary={summary}
            isDemoData={Boolean(appData.isDemoData)}
            onUpdateConfig={handleUpdateConfig}
            onLoadDemo={handleLoadDemo}
            onResetFresh={handleResetFresh}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        hasAnalyticsAlert={hasAnalyticsAlert}
        analyticsAlertTone={analyticsAlertTone}
      />

      {editingDate && editingEntry && (
        <DayEditModal
          date={editingDate}
          cutDay={editingMetrics?.cutDay ?? 1}
          entry={editingEntry}
          dayMetrics={editingMetrics}
          config={appData.config}
          onSave={handleSaveDayEntry}
          onDelete={handleDeleteDayEntry}
          onClose={() => setEditingDate(null)}
        />
      )}
    </div>
  );
}

export default App;
