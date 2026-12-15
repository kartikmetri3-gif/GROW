/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AiAssistantView,
  type AttachedPdf,
  type ChatMessage,
  type PendingAssistantPaper,
} from './components/AiAssistantView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FocusTimerView } from './components/FocusTimerView';
import { GoalsView } from './components/GoalsView';
import { InsightsView } from './components/InsightsView';
import { LogSessionModal } from './components/LogSessionModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ProfileView } from './components/ProfileView';
import { ProgressMarksView } from './components/ProgressMarksView';
import { Sidebar } from './components/Sidebar';
import { TodayView } from './components/TodayView';
import { UrgeShieldModal } from './components/UrgeShieldModal';
import {
  addDays,
  buildDailyAggregates,
  computeLeaveBankSummary,
  computeMonthlyConsistency,
  computeRankSummary,
  computeRecoveryCycle,
  computeStreakSummary,
  computeUrgeInsights,
  computeXpSummary,
  EXAM_SUBJECT_MAP,
  EXAM_SUBJECT_OPTIONS,
  formatClock,
  formatHourWindow,
  formatMinutes,
  formatReadableDate,
  createDefaultDailyGoals,
  getDayAggregate,
  getGoalsForDate,
  getLocalDateKey,
  getSessionsForDate,
  hasUnresolvedSlipToday,
  parseLocalDateKey,
  playGentleChime,
  QUESTION_PAPER_SUBJECT_MAP,
  QUESTION_PAPER_TRACK_MAP,
  TRACK_MAP,
  URGE_TRIGGER_MAP,
} from './domain/studyLogic';
import type {
  ActiveTimerDraft,
  DailyGoal,
  ExamSubject,
  FocusQuality,
  GoalSettings,
  GrowState,
  HorizonGoal,
  HorizonPeriod,
  NavView,
  QuestionPaperEntry,
  QuestionPaperSubject,
  QuestionPaperTrack,
  SessionMode,
  StudySession,
  TestMarkEntry,
  TrackId,
  UrgeEvent,
  UrgeOutcome,
  UrgeTrigger,
  UrgeType,
} from './domain/types';
import { auth } from './firebase';
import {
  loadOrMigrateCloudWorkspace,
  signInWithGoogle,
  signOutUser,
  syncCreateMark,
  syncCreateQuestionPaper,
  syncCreateSession,
  syncCreateUrge,
  syncDailyGoalSet,
  syncDeleteMark,
  syncDeleteQuestionPaper,
  syncDeleteSession,
  syncDeleteUrge,
  syncUpdateSession,
  syncWorkspaceDoc,
} from './ports/cloudSync';
import { webNoOpFocusBlocker } from './ports/focusBlocker';
import {
  deleteQuestionPaperPdf,
  loadQuestionPaperPdfAsAttachment,
  loadQuestionPaperPdfBlob,
  saveQuestionPaperPdf,
} from './ports/questionPaperStore';
import { localStorageStudyRepository } from './ports/studyRepository';
import {
  cancelBackgroundTimerNotifications,
  scheduleBackgroundTimerNotifications,
} from './ports/timerPush';

function createIdleDraft(track: TrackId, subjectId: string): ActiveTimerDraft {
  return {
    phase: 'idle',
    mode: 'deep_50',
    track,
    subjectId,
    microGoal: '',
    plannedSeconds: 50 * 60,
    breakSeconds: 10 * 60,
    accumulatedSeconds: 0,
    startedSegmentAt: null,
    sessionStartedAt: null,
    breakRemainingSeconds: 0,
    breakStartedAt: null,
    pendingMinutes: 0,
    parkedThoughts: [],
  };
}

function computeRemainingSeconds(draft: ActiveTimerDraft, now: number): number {
  if (draft.phase === 'running' && draft.startedSegmentAt !== null) {
    const seg = (now - draft.startedSegmentAt) / 1000;
    return Math.max(
      0,
      Math.ceil(draft.plannedSeconds - (draft.accumulatedSeconds + seg))
    );
  }
  if (draft.phase === 'paused') {
    return Math.max(
      0,
      Math.ceil(draft.plannedSeconds - draft.accumulatedSeconds)
    );
  }
  if (draft.phase === 'break' && draft.breakStartedAt !== null) {
    const elapsed = (now - draft.breakStartedAt) / 1000;
    return Math.max(0, Math.ceil(draft.breakRemainingSeconds - elapsed));
  }
  return draft.plannedSeconds;
}

const VIEW_LABELS: Record<NavView, string> = {
  today: 'Today',
  timer: 'Focus Timer',
  insights: 'Insights',
  goals: 'Goals',
  progress: 'Progress & Marks',
  assistant: 'AI Assistant',
  profile: 'Profile',
};

function readNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function formatTimeLeftLabel(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m left`;
  }
  if (mins > 0) {
    return secs > 0 ? `${mins}m ${secs}s left` : `${mins}m left`;
  }
  return `${secs}s left`;
}

async function getActiveSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    const ready = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 600)),
    ]);
    return ready;
  } catch {
    return null;
  }
}

type ExtendedNotificationOptions = NotificationOptions & {
  renotify?: boolean;
};

async function sendDesktopNotification(
  title: string,
  body: string,
  options?: ExtendedNotificationOptions
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const payload: ExtendedNotificationOptions = {
    body,
    icon: '/pwa-192x192.png?v=2',
    badge: '/pwa-192x192.png?v=2',
    ...options,
  };

  const reg = await getActiveSwRegistration();
  if (reg && typeof reg.showNotification === 'function') {
    try {
      await reg.showNotification(title, payload as NotificationOptions);
      return true;
    } catch {
      // Fall through to window.Notification
    }
  }

  try {
    new Notification(title, payload as NotificationOptions);
    return true;
  } catch {
    return false;
  }
}

async function clearLiveTimerNotification(): Promise<void> {
  const reg = await getActiveSwRegistration();
  if (!reg || typeof reg.getNotifications !== 'function') return;
  try {
    const active = await reg.getNotifications({ tag: 'grow-timer-live' });
    active.forEach((n) => n.close());
  } catch {
    // Ignore cleanup failures
  }
}

function GrowWorkspace() {
  const [state, setState] = useState<GrowState>(() =>
    localStorageStudyRepository.load()
  );
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey());
  const [activeView, setActiveView] = useState<NavView>('today');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [urgeModalOpen, setUrgeModalOpen] = useState(false);
  const [pendingAiPaper, setPendingAiPaper] =
    useState<PendingAssistantPaper | null>(null);
  const [assistantMessages, setAssistantMessages] = useState<ChatMessage[]>([]);
  const [assistantPdf, setAssistantPdf] = useState<AttachedPdf | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    'local' | 'syncing' | 'synced' | 'error'
  >('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => readNotificationPermission());

  const [timerDraft, setTimerDraft] = useState<ActiveTimerDraft>(() => {
    const restored = localStorageStudyRepository.loadTimerDraft();
    if (restored) return restored;
    const initialSubject =
      state.subjects.find((s) => s.track === 'jee' && !s.archived)?.id ??
      state.subjects[0]?.id ??
      'jee-physics';
    return createIdleDraft('jee', initialSubject);
  });

  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const stateRef = useRef(state);
  stateRef.current = state;

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const formatCloudError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : fallback;
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed?.error) {
        if (
          parsed.error.includes('unavailable') ||
          parsed.error.includes('offline')
        ) {
          return 'Cloud unreachable right now — saved locally until back online.';
        }
        return parsed.error;
      }
    } catch {
      // Not JSON; fall through
    }
    if (raw.includes('unavailable') || raw.includes('offline')) {
      return 'Cloud unreachable right now — saved locally until back online.';
    }
    return raw;
  };

  const runCloudTask = useCallback(
    async (task: () => Promise<void>) => {
      if (!user) return;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await task();
        setSyncStatus('synced');
      } catch (err) {
        setSyncStatus('error');
        setSyncError(formatCloudError(err, 'Cloud sync failed'));
      }
    },
    [user]
  );

  const hydrateFromCloud = useCallback(
    async (signedInUser: User) => {
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const result = await loadOrMigrateCloudWorkspace(
          signedInUser,
          stateRef.current,
          getLocalDateKey()
        );
        setState(result.state);
        setSyncStatus('synced');
        if (result.migratedLocal) {
          showToast('Local study data backed up to cloud');
        }
      } catch (err) {
        setSyncStatus('error');
        setSyncError(formatCloudError(err, 'Could not load cloud profile'));
      }
    },
    [showToast]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void hydrateFromCloud(firebaseUser);
      } else {
        setSyncStatus('local');
        setSyncError(null);
      }
    });
    return unsubscribe;
  }, [hydrateFromCloud]);

  useEffect(() => {
    const handleOnline = () => {
      if (user && syncStatus === 'error') {
        void hydrateFromCloud(user);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [user, syncStatus, hydrateFromCloud]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = getLocalDateKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    localStorageStudyRepository.save(state);
  }, [state]);

  useEffect(() => {
    localStorageStudyRepository.saveTimerDraft(timerDraft);
  }, [timerDraft]);

  useEffect(() => {
    document.documentElement.classList.toggle(
      'dark',
      state.settings.theme === 'dark'
    );
  }, [state.settings.theme]);

  const bgPushActiveRef = useRef<boolean>(false);
  const lastScheduledKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (timerDraft.phase !== 'running' && timerDraft.phase !== 'break') return;

    const tickTimer = () => {
      const now = Date.now();
      setNowTick(now);
      setTimerDraft((current) => {
        if (current.phase === 'running' && current.startedSegmentAt !== null) {
          const totalElapsed =
            current.accumulatedSeconds + (now - current.startedSegmentAt) / 1000;
          if (totalElapsed >= current.plannedSeconds) {
            if (stateRef.current.settings.soundEnabled) playGentleChime();
            webNoOpFocusBlocker.onSessionComplete();
            const mins = Math.max(1, Math.round(current.plannedSeconds / 60));
            const subj =
              stateRef.current.subjects.find((s) => s.id === current.subjectId)
                ?.name ?? 'Study';
            const overdueMs = (totalElapsed - current.plannedSeconds) * 1000;
            const jobBase = String(current.sessionStartedAt ?? current.startedSegmentAt);
            void cancelBackgroundTimerNotifications([
              `grow-done-${jobBase}`,
              `grow-warn-${jobBase}`,
            ]);
            void clearLiveTimerNotification();
            if (
              stateRef.current.settings.notificationsEnabled &&
              (!bgPushActiveRef.current || overdueMs < 15_000)
            ) {
              void sendDesktopNotification(
                `Focus complete — ${subj}`,
                `${mins}m finished! Return to GROW to rate focus and collect +${mins} XP.`,
                { tag: 'grow-timer-done', renotify: true }
              );
            }
            return {
              ...current,
              phase: 'rating',
              accumulatedSeconds: current.plannedSeconds,
              startedSegmentAt: null,
              pendingMinutes: mins,
            };
          }
        }
        if (current.phase === 'break' && current.breakStartedAt !== null) {
          const elapsed = (now - current.breakStartedAt) / 1000;
          if (elapsed >= current.breakRemainingSeconds) {
            if (stateRef.current.settings.soundEnabled) playGentleChime();
            const overdueMs = (elapsed - current.breakRemainingSeconds) * 1000;
            const jobBase = `brk-${current.breakStartedAt}`;
            void cancelBackgroundTimerNotifications([
              `grow-done-${jobBase}`,
              `grow-warn-${jobBase}`,
            ]);
            void clearLiveTimerNotification();
            if (
              stateRef.current.settings.notificationsEnabled &&
              (!bgPushActiveRef.current || overdueMs < 15_000)
            ) {
              void sendDesktopNotification(
                'Break finished — GROW',
                'Your break is over. Ready for your next block?',
                { tag: 'grow-timer-done', renotify: true }
              );
            }
            return createIdleDraft(current.track, current.subjectId);
          }
        }
        return current;
      });
    };

    tickTimer();

    // Dedicated Web Worker resists background-tab setInterval throttling
    let worker: Worker | null = null;
    let workerUrl: string | null = null;
    if (typeof Worker !== 'undefined') {
      try {
        const blob = new Blob(
          ['const id = setInterval(() => postMessage(1), 500); self.onclose = () => clearInterval(id);'],
          { type: 'application/javascript' }
        );
        workerUrl = URL.createObjectURL(blob);
        worker = new Worker(workerUrl);
        worker.onmessage = tickTimer;
      } catch {
        worker = null;
      }
    }

    const fallbackIntervalId = worker ? null : window.setInterval(tickTimer, 250);
    window.addEventListener('focus', tickTimer);
    window.addEventListener('pageshow', tickTimer);
    document.addEventListener('visibilitychange', tickTimer);

    return () => {
      if (worker) worker.terminate();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      if (fallbackIntervalId !== null) window.clearInterval(fallbackIntervalId);
      window.removeEventListener('focus', tickTimer);
      window.removeEventListener('pageshow', tickTimer);
      document.removeEventListener('visibilitychange', tickTimer);
    };
  }, [timerDraft.phase]);

  const aggregates = useMemo(
    () => buildDailyAggregates(state, todayKey),
    [state, todayKey]
  );
  const todayAggregate = useMemo(
    () => getDayAggregate(aggregates, todayKey),
    [aggregates, todayKey]
  );
  const xp = useMemo(
    () => computeXpSummary(aggregates, todayKey),
    [aggregates, todayKey]
  );
  const rank = useMemo(
    () => computeRankSummary(xp.totalXp),
    [xp.totalXp]
  );
  const streak = useMemo(
    () => computeStreakSummary(aggregates, state.settings, todayKey),
    [aggregates, state.settings, todayKey]
  );
  const recoveryCycle = useMemo(
    () => computeRecoveryCycle(aggregates, todayKey),
    [aggregates, todayKey]
  );
  const leaveBank = useMemo(
    () => computeLeaveBankSummary(state, todayKey),
    [state, todayKey]
  );
  const slipBackupActive = useMemo(
    () => hasUnresolvedSlipToday(state.urgeEvents, state.sessions, todayKey),
    [state.urgeEvents, state.sessions, todayKey]
  );
  const monthlyConsistency = useMemo(() => {
    const todayDate = parseLocalDateKey(todayKey);
    return computeMonthlyConsistency(
      aggregates,
      todayDate.getFullYear(),
      todayDate.getMonth(),
      todayKey
    );
  }, [aggregates, todayKey]);
  const urgeInsights = useMemo(
    () => computeUrgeInsights(state.urgeEvents),
    [state.urgeEvents]
  );
  const tomorrowKey = useMemo(() => addDays(todayKey, 1), [todayKey]);
  const todayGoals = useMemo(
    () => getGoalsForDate(state, todayKey),
    [state, todayKey]
  );
  const tomorrowGoals = useMemo(
    () => getGoalsForDate(state, tomorrowKey),
    [state, tomorrowKey]
  );
  const todaySessions = useMemo(
    () => getSessionsForDate(state.sessions, todayKey),
    [state.sessions, todayKey]
  );

  const displaySeconds = computeRemainingSeconds(timerDraft, nowTick);
  const timerActive =
    timerDraft.phase === 'running' ||
    timerDraft.phase === 'paused' ||
    timerDraft.phase === 'rating' ||
    timerDraft.phase === 'break';

  // Live Browser Tab Clock Title
  useEffect(() => {
    const subjectName =
      state.subjects.find((s) => s.id === timerDraft.subjectId)?.name ??
      'Study';
    if (timerDraft.phase === 'running') {
      document.title = `${formatClock(displaySeconds)} · ${subjectName} — GROW`;
    } else if (timerDraft.phase === 'paused') {
      document.title = `Paused ${formatClock(displaySeconds)} · ${subjectName} — GROW`;
    } else if (timerDraft.phase === 'break') {
      document.title = `Break ${formatClock(displaySeconds)} — GROW`;
    } else if (timerDraft.phase === 'rating') {
      document.title = 'Session complete! — GROW';
    } else {
      document.title = 'GROW — Personal Study Tracker';
    }
  }, [
    timerDraft.phase,
    timerDraft.subjectId,
    displaySeconds,
    state.subjects,
  ]);

  // Peak Urge Hour Notification Check (fires at most once per peak hour per day)
  useEffect(() => {
    const checkPeakUrgeAlert = () => {
      if (urgeInsights.total < 2 || urgeInsights.peakHour === null) return;
      const nowHour = new Date().getHours();
      if (nowHour !== urgeInsights.peakHour) return;
      const guardKey = `grow_urge_alert_${todayKey}_${nowHour}`;
      if (window.localStorage.getItem(guardKey)) return;
      window.localStorage.setItem(guardKey, '1');

      const windowText = formatHourWindow(urgeInsights.peakHour);
      const triggerHint = urgeInsights.topTrigger
        ? ` Trigger pattern: ${URGE_TRIGGER_MAP[urgeInsights.topTrigger]}.`
        : '';
      if (state.settings.notificationsEnabled) {
        void sendDesktopNotification(
          'GROW Urge Alert',
          `You entered your peak distraction hour (${windowText}).${triggerHint} Open Urge Shield if needed.`,
          { tag: 'grow-urge-alert', renotify: true }
        );
      }
      showToast(`Urge Alert: Peak danger window (${windowText})`);
    };

    checkPeakUrgeAlert();
    const id = window.setInterval(checkPeakUrgeAlert, 60_000);
    return () => window.clearInterval(id);
  }, [
    urgeInsights.total,
    urgeInsights.peakHour,
    urgeInsights.topTrigger,
    todayKey,
    state.settings.notificationsEnabled,
    showToast,
  ]);

  // Keep browser Notification permission synced + auto-enable if user granted via browser prompt
  useEffect(() => {
    const syncPermissionState = () => {
      const nextPerm = readNotificationPermission();
      setNotificationPermission(nextPerm);
      if (
        nextPerm === 'granted' &&
        !stateRef.current.settings.notificationsEnabled &&
        window.localStorage.getItem('grow_alerts_paused') !== '1'
      ) {
        setState((prev) =>
          prev.settings.notificationsEnabled
            ? prev
            : {
                ...prev,
                settings: { ...prev.settings, notificationsEnabled: true },
              }
        );
      }
    };

    syncPermissionState();
    window.addEventListener('focus', syncPermissionState);
    document.addEventListener('visibilitychange', syncPermissionState);

    let permStatus: PermissionStatus | null = null;
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'notifications' as PermissionName })
        .then((status) => {
          permStatus = status;
          status.onchange = syncPermissionState;
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('focus', syncPermissionState);
      document.removeEventListener('visibilitychange', syncPermissionState);
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  const timerDraftRef = useRef(timerDraft);
  timerDraftRef.current = timerDraft;

  const pushLiveTimerNotification = useCallback(
    (draft: ActiveTimerDraft, nowMs: number) => {
      if (
        notificationPermission !== 'granted' ||
        !stateRef.current.settings.notificationsEnabled
      ) {
        return;
      }

      const subjectName =
        stateRef.current.subjects.find((s) => s.id === draft.subjectId)?.name ??
        'Study';
      const remaining = computeRemainingSeconds(draft, nowMs);
      const timeLeft = formatTimeLeftLabel(remaining);
      const clock = formatClock(remaining);

      if (draft.phase === 'running') {
        void sendDesktopNotification(
          `${timeLeft} · ${subjectName}`,
          `${clock} remaining · ${TRACK_MAP[draft.track].label}${
            draft.microGoal ? ` · ${draft.microGoal}` : ''
          }`,
          {
            tag: 'grow-timer-live',
            silent: true,
            requireInteraction: false,
          }
        );
      } else if (draft.phase === 'paused') {
        void sendDesktopNotification(
          `Paused · ${timeLeft}`,
          `${subjectName} (${clock} remaining)`,
          {
            tag: 'grow-timer-live',
            silent: true,
          }
        );
      } else if (draft.phase === 'break') {
        void sendDesktopNotification(
          `Break · ${timeLeft}`,
          `${clock} left until your next focus block`,
          {
            tag: 'grow-timer-live',
            silent: true,
          }
        );
      } else {
        void clearLiveTimerNotification();
      }
    },
    [notificationPermission]
  );

  // Schedule background Web Push + SW notifications for 30m/50m/90m timers when screen locks or app is closed
  useEffect(() => {
    const canPush =
      notificationPermission === 'granted' && state.settings.notificationsEnabled;

    if (!canPush || (timerDraft.phase !== 'running' && timerDraft.phase !== 'break')) {
      if (lastScheduledKeyRef.current) {
        const prevKey = lastScheduledKeyRef.current;
        lastScheduledKeyRef.current = null;
        bgPushActiveRef.current = false;
        void cancelBackgroundTimerNotifications([
          `grow-done-${prevKey}`,
          `grow-warn-${prevKey}`,
        ]);
      }
      return;
    }

    const nowMs = Date.now();
    const remainingSec = computeRemainingSeconds(timerDraft, nowMs);
    if (remainingSec <= 1) return;

    const jobKey =
      timerDraft.phase === 'running'
        ? String(timerDraft.sessionStartedAt ?? timerDraft.startedSegmentAt ?? nowMs)
        : `brk-${timerDraft.breakStartedAt ?? nowMs}`;
    lastScheduledKeyRef.current = jobKey;

    const fireAtMs = nowMs + remainingSec * 1000;
    const subj =
      state.subjects.find((s) => s.id === timerDraft.subjectId)?.name ?? 'Study';
    const plannedMins = Math.max(1, Math.round(timerDraft.plannedSeconds / 60));

    const isRunning = timerDraft.phase === 'running';
    const title = isRunning
      ? `Focus complete — ${subj}`
      : 'Break finished — GROW';
    const body = isRunning
      ? `${plannedMins}m finished! Return to GROW to rate focus and collect +${plannedMins} XP.`
      : 'Your break is over. Ready for your next block?';

    const shouldWarn5m = isRunning && remainingSec > 660;
    let cancelled = false;

    void scheduleBackgroundTimerNotifications({
      jobId: `grow-done-${jobKey}`,
      fireAtMs,
      title,
      body,
      tag: 'grow-timer-done',
      warningJobId: shouldWarn5m ? `grow-warn-${jobKey}` : undefined,
      warningAtMs: shouldWarn5m ? fireAtMs - 5 * 60 * 1000 : undefined,
      warningTitle: shouldWarn5m ? `5m left · ${subj}` : undefined,
      warningBody: shouldWarn5m
        ? `Final 5 minutes of your ${plannedMins}m ${TRACK_MAP[timerDraft.track].label} block.`
        : undefined,
    }).then((ok) => {
      if (!cancelled) {
        bgPushActiveRef.current = ok;
      }
    });

    return () => {
      cancelled = true;
      bgPushActiveRef.current = false;
      void cancelBackgroundTimerNotifications([
        `grow-done-${jobKey}`,
        `grow-warn-${jobKey}`,
      ]);
    };
  }, [
    timerDraft.phase,
    timerDraft.startedSegmentAt,
    timerDraft.breakStartedAt,
    timerDraft.sessionStartedAt,
    timerDraft.subjectId,
    timerDraft.track,
    timerDraft.plannedSeconds,
    notificationPermission,
    state.settings.notificationsEnabled,
    state.subjects,
  ]);

  // Live "X time left" timer notification updates while active or when switching tabs/apps
  useEffect(() => {
    const activePhase =
      timerDraft.phase === 'running' ||
      timerDraft.phase === 'paused' ||
      timerDraft.phase === 'break';

    if (
      !activePhase ||
      notificationPermission !== 'granted' ||
      !state.settings.notificationsEnabled
    ) {
      void clearLiveTimerNotification();
      return;
    }

    pushLiveTimerNotification(timerDraft, Date.now());

    const onVisChange = () => {
      pushLiveTimerNotification(timerDraftRef.current, Date.now());
    };
    document.addEventListener('visibilitychange', onVisChange);

    if (timerDraft.phase === 'paused') {
      return () => document.removeEventListener('visibilitychange', onVisChange);
    }

    const id = window.setInterval(() => {
      pushLiveTimerNotification(timerDraftRef.current, Date.now());
    }, 10_000);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [
    timerDraft.phase,
    timerDraft.subjectId,
    timerDraft.track,
    timerDraft.microGoal,
    notificationPermission,
    state.settings.notificationsEnabled,
    pushLiveTimerNotification,
  ]);

  const handleSignInGoogle = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Google sign-in could not complete'
      );
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    showToast('Signed out — local browser saves remain intact');
  };

  const handleToggleNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Notifications are not supported in this browser');
      return;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
      setNotificationPermission(perm);
    }

    if (perm === 'denied') {
      showToast('Notifications are blocked in your browser site settings');
      return;
    }

    const nextEnabled = !state.settings.notificationsEnabled;
    if (nextEnabled) {
      window.localStorage.removeItem('grow_alerts_paused');
    } else {
      window.localStorage.setItem('grow_alerts_paused', '1');
    }

    const nextState: GrowState = {
      ...state,
      settings: {
        ...state.settings,
        notificationsEnabled: perm === 'granted' ? nextEnabled : false,
      },
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }

    if (perm === 'granted' && nextEnabled) {
      const sent = await sendDesktopNotification(
        'GROW Alerts Enabled',
        'Active focus & break timers will now show live time left in your notifications.',
        { tag: 'grow-test-alert', renotify: true }
      );
      showToast(
        sent
          ? 'Alerts enabled — check your notification tray!'
          : 'Allowed in settings (open outside preview frame if browser hides popups)'
      );
    } else {
      void clearLiveTimerNotification();
      showToast('Timer & urge alerts paused');
    }
  };

  const handleTestNotification = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Notifications are not supported in this browser');
      return;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
      setNotificationPermission(perm);
    }
    if (perm !== 'granted') {
      showToast('Allow browser notification permission first');
      return;
    }

    const activeRunning =
      timerDraft.phase === 'running' ||
      timerDraft.phase === 'paused' ||
      timerDraft.phase === 'break';
    const title = activeRunning
      ? `${formatTimeLeftLabel(displaySeconds)} · ${
          state.subjects.find((s) => s.id === timerDraft.subjectId)?.name ?? 'Focus'
        }`
      : 'GROW Test Notification';
    const body = activeRunning
      ? `${formatClock(displaySeconds)} remaining on your current timer.`
      : 'Notifications are working! Start a timer to see live X time left.';

    const sent = await sendDesktopNotification(title, body, {
      tag: 'grow-test-alert',
      renotify: true,
    });
    showToast(
      sent
        ? 'Test notification sent!'
        : 'Browser hid popup inside preview frame — works in standalone/installed app'
    );
  };

  const handleChangeTrack = (track: TrackId) => {
    const firstSubject = state.subjects.find(
      (s) => s.track === track && !s.archived
    );
    setTimerDraft((prev) => ({
      ...prev,
      track,
      subjectId: firstSubject?.id ?? prev.subjectId,
    }));
  };

  const handleChangeSubject = (subjectId: string) => {
    setTimerDraft((prev) => ({ ...prev, subjectId }));
  };

  const handleChangeMicroGoal = (microGoal: string) => {
    setTimerDraft((prev) => ({ ...prev, microGoal }));
  };

  const handleSelectPreset = (
    mode: Exclude<SessionMode, 'manual'>,
    focusMinutes: number,
    breakMinutes: number
  ) => {
    setTimerDraft((prev) => ({
      ...prev,
      mode,
      plannedSeconds: focusMinutes * 60,
      breakSeconds: breakMinutes * 60,
    }));
  };

  const handleStartTimer = () => {
    const now = Date.now();
    const subjectName =
      state.subjects.find((s) => s.id === timerDraft.subjectId)?.name ??
      'General';
    setNowTick(now);
    setTimerDraft((prev) => ({
      ...prev,
      phase: 'running',
      accumulatedSeconds: 0,
      startedSegmentAt: now,
      sessionStartedAt: now,
      parkedThoughts: [],
    }));
    webNoOpFocusBlocker.onSessionStart({
      track: timerDraft.track,
      subjectName,
      plannedMinutes: Math.round(timerDraft.plannedSeconds / 60),
      blockedApps: state.blockerPreferences.blockedApps,
    });
  };

  const handleHeaderOrTodayStart = () => {
    setActiveView('timer');
  };

  const handleStartBounceBack = () => {
    setTimerDraft((prev) => ({
      ...createIdleDraft(prev.track, prev.subjectId),
      mode: 'ignition_5',
      plannedSeconds: 5 * 60,
      breakSeconds: 2 * 60,
      microGoal: '5m Bounce-Back reset',
    }));
    setActiveView('timer');
    showToast('5m Bounce-Back Ignition loaded — just hit Start');
  };

  const handlePauseTimer = () => {
    const now = Date.now();
    setNowTick(now);
    setTimerDraft((prev) => {
      if (prev.phase !== 'running' || prev.startedSegmentAt === null) return prev;
      const seg = (now - prev.startedSegmentAt) / 1000;
      return {
        ...prev,
        phase: 'paused',
        accumulatedSeconds: prev.accumulatedSeconds + seg,
        startedSegmentAt: null,
      };
    });
    webNoOpFocusBlocker.onSessionPause();
  };

  const handleResumeTimer = () => {
    const now = Date.now();
    const subjectName =
      state.subjects.find((s) => s.id === timerDraft.subjectId)?.name ??
      'General';
    setNowTick(now);
    setTimerDraft((prev) => ({
      ...prev,
      phase: 'running',
      startedSegmentAt: now,
    }));
    webNoOpFocusBlocker.onSessionResume({
      track: timerDraft.track,
      subjectName,
      plannedMinutes: Math.round(timerDraft.plannedSeconds / 60),
      blockedApps: state.blockerPreferences.blockedApps,
    });
  };

  const handleFinishEarly = () => {
    const now = Date.now();
    setNowTick(now);
    setTimerDraft((prev) => {
      const seg =
        prev.phase === 'running' && prev.startedSegmentAt !== null
          ? (now - prev.startedSegmentAt) / 1000
          : 0;
      const elapsedMinutes = Math.floor((prev.accumulatedSeconds + seg) / 60);
      if (elapsedMinutes < 1) return prev;
      webNoOpFocusBlocker.onSessionComplete();
      return {
        ...prev,
        phase: 'rating',
        accumulatedSeconds: prev.accumulatedSeconds + seg,
        startedSegmentAt: null,
        pendingMinutes: elapsedMinutes,
      };
    });
  };

  const handleCancelTimer = () => {
    webNoOpFocusBlocker.onSessionCancel();
    setTimerDraft((prev) => createIdleDraft(prev.track, prev.subjectId));
  };

  const handleSaveCompletedSession = (
    quality: FocusQuality,
    startBreakAfter: boolean
  ) => {
    const now = Date.now();
    const minutes = Math.max(1, timerDraft.pendingMinutes);
    const subjectName =
      state.subjects.find((s) => s.id === timerDraft.subjectId)?.name ??
      'General';
    const newSession: StudySession = {
      id: `sess-${now}-${Math.random().toString(36).slice(2, 7)}`,
      track: timerDraft.track,
      subjectId: timerDraft.subjectId,
      subjectName,
      mode: timerDraft.mode,
      plannedMinutes: Math.round(timerDraft.plannedSeconds / 60),
      actualMinutes: minutes,
      microGoal: timerDraft.microGoal.trim(),
      quality,
      dateKey: getLocalDateKey(new Date(now)),
      startedAt: timerDraft.sessionStartedAt ?? now - minutes * 60_000,
      endedAt: now,
    };

    setState((prev) => ({
      ...prev,
      sessions: [newSession, ...prev.sessions],
    }));
    if (user) {
      void runCloudTask(() => syncCreateSession(user.uid, newSession));
    }

    if (startBreakAfter && timerDraft.breakSeconds > 0) {
      setNowTick(now);
      setTimerDraft({
        ...createIdleDraft(timerDraft.track, timerDraft.subjectId),
        phase: 'break',
        breakRemainingSeconds: timerDraft.breakSeconds,
        breakStartedAt: now,
      });
    } else {
      setTimerDraft(createIdleDraft(timerDraft.track, timerDraft.subjectId));
      setActiveView('today');
    }
    showToast(`Saved ${minutes}m session (+${minutes} XP)`);
  };

  const handleLogManualSession = (payload: {
    track: TrackId;
    subjectId: string;
    minutes: number;
    dateKey: string;
    microGoal: string;
    quality: FocusQuality;
  }) => {
    const now = Date.now();
    const subjectName =
      state.subjects.find((s) => s.id === payload.subjectId)?.name ?? 'General';
    const newSession: StudySession = {
      id: `sess-${now}-${Math.random().toString(36).slice(2, 7)}`,
      track: payload.track,
      subjectId: payload.subjectId,
      subjectName,
      mode: 'manual',
      plannedMinutes: payload.minutes,
      actualMinutes: payload.minutes,
      microGoal: payload.microGoal,
      quality: payload.quality,
      dateKey: payload.dateKey,
      startedAt: now - payload.minutes * 60_000,
      endedAt: now,
    };
    setState((prev) => ({
      ...prev,
      sessions: [newSession, ...prev.sessions],
    }));
    if (user) {
      void runCloudTask(() => syncCreateSession(user.uid, newSession));
    }
    showToast(`Logged ${payload.minutes}m session (+${payload.minutes} XP)`);
  };

  const handleSaveUrge = (payload: {
    timestamp: number;
    dateKey: string;
    hour: number;
    urgeType: UrgeType;
    trigger: UrgeTrigger;
    outcome: UrgeOutcome;
    waitedSeconds: number;
    track: TrackId;
  }) => {
    const entry: UrgeEvent = {
      id: `urge-${payload.timestamp}-${Math.random().toString(36).slice(2, 6)}`,
      ...payload,
    };
    setState((prev) => ({
      ...prev,
      urgeEvents: [entry, ...prev.urgeEvents],
    }));
    if (user) {
      void runCloudTask(() => syncCreateUrge(user.uid, entry));
    }
    showToast(
      payload.outcome === 'resisted'
        ? 'Urge resisted and logged — strong work'
        : payload.outcome === 'slipped'
          ? 'Slip logged honestly — Bounce-Back ready'
          : 'Urge logged to help spot your patterns'
    );
  };

  const handleDeleteUrge = (urgeId: string) => {
    setState((prev) => ({
      ...prev,
      urgeEvents: prev.urgeEvents.filter((u) => u.id !== urgeId),
    }));
    if (user) {
      void runCloudTask(() => syncDeleteUrge(user.uid, urgeId));
    }
  };

  const handleToggleGoal = (goalId: string) => {
    const current = getGoalsForDate(state, todayKey);
    const updated = current.map((g) =>
      g.id === goalId ? { ...g, completed: !g.completed } : g
    );
    setState((prev) => ({
      ...prev,
      dailyGoalsByDate: {
        ...prev.dailyGoalsByDate,
        [todayKey]: updated,
      },
    }));
    if (user) {
      void runCloudTask(() => syncDailyGoalSet(user.uid, todayKey, updated));
    }
  };

  const handleUpdateGoal = (goalId: string, title: string, track: TrackId) => {
    const current = getGoalsForDate(state, todayKey);
    const updated = current.map((g) =>
      g.id === goalId ? { ...g, title, track } : g
    );
    setState((prev) => ({
      ...prev,
      dailyGoalsByDate: {
        ...prev.dailyGoalsByDate,
        [todayKey]: updated,
      },
    }));
    if (user) {
      void runCloudTask(() => syncDailyGoalSet(user.uid, todayKey, updated));
    }
    showToast('Daily goal updated');
  };

  const handleAddCustomGoal = (title: string, track: TrackId, replaceIndex?: number) => {
    const current = getGoalsForDate(state, todayKey);
    let updated: DailyGoal[];
    if (typeof replaceIndex === 'number' && replaceIndex >= 0 && replaceIndex < current.length) {
      updated = current.map((g, idx) => idx === replaceIndex ? { ...g, title, track, completed: false } : g);
    } else {
      const newGoal: DailyGoal = {
        id: `${todayKey}-custom-${Date.now()}`,
        slot: (current.length + 1) as any,
        title,
        track,
        completed: false,
      };
      updated = [...current, newGoal];
    }
    setState((prev) => ({
      ...prev,
      dailyGoalsByDate: {
        ...prev.dailyGoalsByDate,
        [todayKey]: updated,
      },
    }));
    if (user) {
      void runCloudTask(() => syncDailyGoalSet(user.uid, todayKey, updated));
    }
    showToast('Custom goal added successfully');
  };

  const handleRemoveGoal = (goalId: string) => {
    const current = getGoalsForDate(state, todayKey);
    const updated = current.filter((g) => g.id !== goalId);
    setState((prev) => ({
      ...prev,
      dailyGoalsByDate: {
        ...prev.dailyGoalsByDate,
        [todayKey]: updated,
      },
    }));
    if (user) {
      void runCloudTask(() => syncDailyGoalSet(user.uid, todayKey, updated));
    }
    showToast('Goal removed');
  };

  const handleResetGoals = () => {
    const defaultGoals = createDefaultDailyGoals(todayKey);
    setState((prev) => ({
      ...prev,
      dailyGoalsByDate: {
        ...prev.dailyGoalsByDate,
        [todayKey]: defaultGoals,
      },
    }));
    if (user) {
      void runCloudTask(() => syncDailyGoalSet(user.uid, todayKey, defaultGoals));
    }
    showToast('Goals reset to default 3');
  };

  const handleUpdateTomorrowGoal = (
    goalId: string,
    title: string,
    track: TrackId
  ) => {
    const current = getGoalsForDate(state, tomorrowKey);
    const updated = current.map((g) =>
      g.id === goalId ? { ...g, title, track } : g
    );
    setState((prev) => ({
      ...prev,
      dailyGoalsByDate: {
        ...prev.dailyGoalsByDate,
        [tomorrowKey]: updated,
      },
    }));
    if (user) {
      void runCloudTask(() => syncDailyGoalSet(user.uid, tomorrowKey, updated));
    }
    showToast('Tomorrow (TMR) goal saved');
  };

  const handleAddHorizonGoal = (
    horizon: HorizonPeriod,
    title: string,
    track: TrackId
  ) => {
    const periodKey =
      horizon === 'monthly' ? todayKey.slice(0, 7) : todayKey.slice(0, 4);
    const nextItem: HorizonGoal = {
      id: `hg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      horizon,
      periodKey,
      title,
      track,
      completed: false,
    };
    const nextState: GrowState = {
      ...state,
      horizonGoals: [...state.horizonGoals, nextItem].slice(0, 30),
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
    showToast(
      horizon === 'monthly' ? 'Monthly milestone added' : 'Yearly goal added'
    );
  };

  const handleToggleHorizonGoal = (id: string) => {
    const nextState: GrowState = {
      ...state,
      horizonGoals: state.horizonGoals.map((g) =>
        g.id === id ? { ...g, completed: !g.completed } : g
      ),
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
  };

  const handleDeleteHorizonGoal = (id: string) => {
    const nextState: GrowState = {
      ...state,
      horizonGoals: state.horizonGoals.filter((g) => g.id !== id),
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
  };

  const handleTogglePreLeave = (dateKey: string) => {
    const alreadyScheduled = state.freezeDates.includes(dateKey);
    if (alreadyScheduled) {
      const nextState: GrowState = {
        ...state,
        freezeDates: state.freezeDates.filter((d) => d !== dateKey),
      };
      setState(nextState);
      if (user) {
        void runCloudTask(() => syncWorkspaceDoc(user, nextState));
      }
      showToast(
        dateKey > todayKey
          ? `Cancelled Pre-Leave for ${formatReadableDate(dateKey)} (+1d returned to Leave Bank)`
          : `Removed leave day for ${formatReadableDate(dateKey)} (+1d returned to Leave Bank)`
      );
      return;
    }

    const canSpend =
      leaveBank.bankedLeaveDays > 0 ||
      (dateKey === todayKey && recoveryCycle.earnedRestUnlocked);
    if (!canSpend) {
      showToast('No saved leave days left in your Leave Bank yet');
      return;
    }

    const nextFreezeDates = Array.from(
      new Set([...state.freezeDates, dateKey])
    ).sort();
    const nextState: GrowState = {
      ...state,
      freezeDates: nextFreezeDates,
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
    showToast(
      dateKey > todayKey
        ? `Pre-Leave scheduled for ${formatReadableDate(dateKey)} (-1d from Leave Bank)`
        : 'Guilt-free leave day applied (-1d from Leave Bank)'
    );
  };

  const handleCycleSessionQuality = (
    sessionId: string,
    nextQuality: FocusQuality
  ) => {
    const target = state.sessions.find((s) => s.id === sessionId);
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId ? { ...s, quality: nextQuality } : s
      ),
    }));
    if (user && target) {
      void runCloudTask(() =>
        syncUpdateSession(user.uid, sessionId, nextQuality, target.microGoal)
      );
    }
  };

  const handleDeleteSession = (sessionId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }));
    if (user) {
      void runCloudTask(() => syncDeleteSession(user.uid, sessionId));
    }
    showToast('Session removed and XP updated');
  };

  const handleUseRestDay = () => {
    if (state.freezeDates.includes(todayKey)) return;
    if (!leaveBank.canTakeLeaveToday && !recoveryCycle.earnedRestUnlocked) return;
    handleTogglePreLeave(todayKey);
  };

  const handleAddTestMark = (payload: {
    subject: ExamSubject;
    testName: string;
    scoredMarks: number;
    maxMarks: number;
    dateKey: string;
  }) => {
    const now = Date.now();
    const percentage =
      payload.maxMarks > 0
        ? Math.min(100, Math.max(0, (payload.scoredMarks / payload.maxMarks) * 100))
        : 0;
    const entry: TestMarkEntry = {
      id: `mark-${now}-${Math.random().toString(36).slice(2, 6)}`,
      subject: payload.subject,
      testName: payload.testName,
      scoredMarks: payload.scoredMarks,
      maxMarks: payload.maxMarks,
      percentage,
      dateKey: payload.dateKey,
      createdAt: now,
    };
    setState((prev) => ({
      ...prev,
      testMarks: [entry, ...prev.testMarks],
    }));
    if (user) {
      void runCloudTask(() => syncCreateMark(user.uid, entry));
    }
    showToast(
      `Saved ${EXAM_SUBJECT_MAP[payload.subject]} marks (${Math.round(percentage)}%)`
    );
  };

  const handleDeleteTestMark = (id: string) => {
    setState((prev) => ({
      ...prev,
      testMarks: prev.testMarks.filter((m) => m.id !== id),
    }));
    if (user) {
      void runCloudTask(() => syncDeleteMark(user.uid, id));
    }
    showToast('Test mark removed');
  };

  const handleAddQuestionPaper = async (payload: {
    track: QuestionPaperTrack;
    subject: QuestionPaperSubject;
    title: string;
    dateKey: string;
    pdfFile: File | null;
  }) => {
    const now = Date.now();
    const id = `qp-${now}-${Math.random().toString(36).slice(2, 6)}`;
    let hasLocalPdf = false;
    let fileName = '';

    if (payload.pdfFile) {
      try {
        await saveQuestionPaperPdf(id, payload.pdfFile);
        hasLocalPdf = true;
        fileName = payload.pdfFile.name.slice(0, 120);
      } catch {
        showToast('Could not save PDF file locally — saving paper metadata only');
      }
    }

    const entry: QuestionPaperEntry = {
      id,
      track: payload.track,
      subject: payload.subject,
      title: payload.title,
      dateKey: payload.dateKey,
      fileName,
      hasLocalPdf,
      createdAt: now,
    };

    setState((prev) => ({
      ...prev,
      questionPapers: [entry, ...(prev.questionPapers ?? [])],
    }));

    if (user) {
      void runCloudTask(() => syncCreateQuestionPaper(user.uid, entry));
    }

    showToast(
      `Saved ${QUESTION_PAPER_TRACK_MAP[payload.track]} ${QUESTION_PAPER_SUBJECT_MAP[payload.subject]} paper`
    );
  };

  const handleDeleteQuestionPaper = (id: string) => {
    setState((prev) => ({
      ...prev,
      questionPapers: (prev.questionPapers ?? []).filter((p) => p.id !== id),
    }));
    void deleteQuestionPaperPdf(id);
    if (user) {
      void runCloudTask(() => syncDeleteQuestionPaper(user.uid, id));
    }
    showToast('Question paper removed');
  };

  const handleDownloadQuestionPaper = async (paper: QuestionPaperEntry) => {
    const rec = await loadQuestionPaperPdfBlob(paper.id);
    if (!rec) {
      showToast('Attached PDF was only stored in the original browser');
      return;
    }
    const url = URL.createObjectURL(rec.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = rec.name || `${paper.title}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleOpenQuestionPaperInAi = async (
    paper: QuestionPaperEntry,
    mode: 'chat' | 'quiz'
  ) => {
    const pdf = paper.hasLocalPdf
      ? await loadQuestionPaperPdfAsAttachment(paper.id)
      : null;

    if (paper.hasLocalPdf && !pdf) {
      showToast('PDF not found in this browser — launching with paper topic instead');
    }

    setPendingAiPaper({
      id: `${paper.id}-${Date.now()}`,
      title: paper.title,
      trackLabel: QUESTION_PAPER_TRACK_MAP[paper.track],
      subjectLabel: QUESTION_PAPER_SUBJECT_MAP[paper.subject],
      mode,
      pdf: pdf ?? undefined,
    });
    setActiveView('assistant');
  };

  const studyContextSummary = useMemo(() => {
    const completedGoals = todayGoals.filter((g) => g.completed).length;
    const subjectAverages = EXAM_SUBJECT_OPTIONS.map((opt) => {
      const list = state.testMarks.filter((m) => m.subject === opt.id);
      if (list.length === 0) return null;
      const avg =
        Math.round(
          (list.reduce((sum, m) => sum + m.percentage, 0) / list.length) * 10
        ) / 10;
      return `${opt.label}: ${avg}% (${list.length} tests)`;
    })
      .filter(Boolean)
      .join(', ');

    return [
      `Date: ${todayKey}`,
      `Today focused: ${formatMinutes(todayAggregate.totalMinutes)} / ${formatMinutes(state.settings.dailyTargetMinutes)} target`,
      `Today daily goals: ${completedGoals}/${todayGoals.length} completed`,
      `Streak: ${streak.currentStreak} days (Best: ${streak.bestStreak} days), Month consistency: ${monthlyConsistency.percentage}%`,
      `Rank & Level: ${rank.currentRank.displayName}, Level ${xp.level} (${xp.totalXp} XP total)`,
      urgeInsights.total > 0
        ? `Urge Shield: ${urgeInsights.resistanceRate}% resisted (${urgeInsights.resistedCount}/${urgeInsights.total}), Peak danger hour: ${urgeInsights.peakHour !== null ? formatHourWindow(urgeInsights.peakHour) : 'unknown'}, Top trigger: ${urgeInsights.topTrigger ? URGE_TRIGGER_MAP[urgeInsights.topTrigger] : 'unknown'}`
        : 'Urge Shield: no urges logged yet',
      subjectAverages
        ? `Exam/College test averages: ${subjectAverages}`
        : 'Exam/College test scores: none logged yet',
    ].join('\n');
  }, [
    todayKey,
    todayGoals,
    todayAggregate.totalMinutes,
    state.settings.dailyTargetMinutes,
    state.testMarks,
    streak.currentStreak,
    streak.bestStreak,
    monthlyConsistency.percentage,
    rank.currentRank.displayName,
    xp.level,
    xp.totalXp,
    urgeInsights,
  ]);

  const handleToggleTheme = () => {
    const nextState: GrowState = {
      ...state,
      settings: {
        ...state.settings,
        theme: state.settings.theme === 'light' ? 'dark' : 'light',
      },
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
  };

  const handleToggleSound = () => {
    const nextState: GrowState = {
      ...state,
      settings: {
        ...state.settings,
        soundEnabled: !state.settings.soundEnabled,
      },
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
  };

  const handleSaveSettings = (next: GoalSettings) => {
    const nextState: GrowState = { ...state, settings: next };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
    showToast('Goals saved');
  };

  const handleAddSubject = (track: TrackId, name: string) => {
    const id = `${track}-${Date.now()}`;
    const nextState: GrowState = {
      ...state,
      subjects: [...state.subjects, { id, track, name, archived: false }],
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
    showToast(`Added ${name}`);
  };

  const handleToggleArchiveSubject = (subjectId: string) => {
    const nextState: GrowState = {
      ...state,
      subjects: state.subjects.map((s) =>
        s.id === subjectId ? { ...s, archived: !s.archived } : s
      ),
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
  };

  const handleUpdateBlockerApps = (blockedApps: string[]) => {
    const nextState: GrowState = {
      ...state,
      blockerPreferences: {
        ...state.blockerPreferences,
        blockedApps,
      },
    };
    setState(nextState);
    if (user) {
      void runCloudTask(() => syncWorkspaceDoc(user, nextState));
    }
  };

  return (
    <div className="min-h-screen flex bg-[var(--background)] text-[var(--ink)]">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        xp={xp}
        rank={rank}
        user={user}
        syncStatus={syncStatus}
        theme={state.settings.theme}
        onToggleTheme={handleToggleTheme}
        timerRunning={timerDraft.phase === 'running' || timerDraft.phase === 'break'}
        timerLabel={`${formatClock(displaySeconds)} left`}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 md:h-16 px-4 sm:px-8 flex items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden inline-flex h-10 w-10 -ml-2 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="text-sm truncate">
              <span className="font-display font-semibold text-[var(--ink)]">
                {VIEW_LABELS[activeView]}
              </span>
              <span className="hidden sm:inline text-[var(--muted)]">
                <span aria-hidden="true"> / </span>
                {formatReadableDate(todayKey)}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            {activeView !== 'timer' && (
              <button
                type="button"
                onClick={handleHeaderOrTodayStart}
                className="h-9 px-4 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {timerActive
                  ? `Timer · ${formatClock(displaySeconds)} left`
                  : 'Start Session'}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1100px] mx-auto px-4 sm:px-8 py-7 sm:py-9">
          {activeView === 'today' && (
            <TodayView
              todayKey={todayKey}
              tomorrowKey={tomorrowKey}
              todayAggregate={todayAggregate}
              aggregates={aggregates}
              goals={todayGoals}
              tomorrowGoals={tomorrowGoals}
              sessions={todaySessions}
              subjects={state.subjects}
              settings={state.settings}
              streak={streak}
              recoveryCycle={recoveryCycle}
              leaveBank={leaveBank}
              slipBackupActive={slipBackupActive}
              monthlyConsistency={monthlyConsistency}
              urgeInsights={urgeInsights}
              xp={xp}
              rank={rank}
              selectedTrack={timerDraft.track}
              selectedSubjectId={timerDraft.subjectId}
              microGoal={timerDraft.microGoal}
              timerActive={timerActive}
              onChangeTrack={handleChangeTrack}
              onChangeSubject={handleChangeSubject}
              onChangeMicroGoal={handleChangeMicroGoal}
              onStartSession={handleHeaderOrTodayStart}
              onStartBounceBack={handleStartBounceBack}
              onOpenUrgeShield={() => setUrgeModalOpen(true)}
              onOpenManualLog={() => setManualModalOpen(true)}
              onToggleGoal={handleToggleGoal}
              onUpdateGoal={handleUpdateGoal}
              onUpdateTomorrowGoal={handleUpdateTomorrowGoal}
              onCycleSessionQuality={handleCycleSessionQuality}
              onDeleteSession={handleDeleteSession}
              onUseRestDay={handleUseRestDay}
              onAddCustomGoal={handleAddCustomGoal}
              onRemoveGoal={handleRemoveGoal}
              onResetGoals={handleResetGoals}
            />
          )}

          {activeView === 'timer' && (
            <FocusTimerView
              draft={timerDraft}
              displaySeconds={displaySeconds}
              subjects={state.subjects}
              soundEnabled={state.settings.soundEnabled}
              onToggleSound={handleToggleSound}
              onSelectPreset={handleSelectPreset}
              onChangeTrack={handleChangeTrack}
              onChangeSubject={handleChangeSubject}
              onChangeMicroGoal={handleChangeMicroGoal}
              onStart={handleStartTimer}
              onPause={handlePauseTimer}
              onResume={handleResumeTimer}
              onFinishEarly={handleFinishEarly}
              onCancel={handleCancelTimer}
              onOpenUrgeShield={() => setUrgeModalOpen(true)}
              onSaveCompleted={handleSaveCompletedSession}
              onDiscardPending={handleCancelTimer}
              onSkipBreak={handleCancelTimer}
              onAddThought={(text) =>
                setTimerDraft((prev) => ({
                  ...prev,
                  parkedThoughts: [...prev.parkedThoughts, text],
                }))
              }
              onRemoveThought={(index) =>
                setTimerDraft((prev) => ({
                  ...prev,
                  parkedThoughts: prev.parkedThoughts.filter((_, i) => i !== index),
                }))
              }
            />
          )}

          {activeView === 'insights' && (
            <InsightsView
              todayKey={todayKey}
              aggregates={aggregates}
              sessions={state.sessions}
              urgeEvents={state.urgeEvents}
              urgeInsights={urgeInsights}
              leaveBank={leaveBank}
              freezeDates={state.freezeDates}
              settings={state.settings}
              onOpenManualLog={() => setManualModalOpen(true)}
              onOpenUrgeShield={() => setUrgeModalOpen(true)}
              onDeleteUrge={handleDeleteUrge}
              onTogglePreLeave={handleTogglePreLeave}
            />
          )}

          {activeView === 'goals' && (
            <GoalsView
              todayKey={todayKey}
              tomorrowKey={tomorrowKey}
              tomorrowGoals={tomorrowGoals}
              horizonGoals={state.horizonGoals}
              settings={state.settings}
              subjects={state.subjects}
              blockerPreferences={state.blockerPreferences}
              notificationPermission={notificationPermission}
              onSaveSettings={handleSaveSettings}
              onUpdateTomorrowGoal={handleUpdateTomorrowGoal}
              onAddHorizonGoal={handleAddHorizonGoal}
              onToggleHorizonGoal={handleToggleHorizonGoal}
              onDeleteHorizonGoal={handleDeleteHorizonGoal}
              onAddSubject={handleAddSubject}
              onToggleArchiveSubject={handleToggleArchiveSubject}
              onUpdateBlockerApps={handleUpdateBlockerApps}
              onToggleNotifications={() => void handleToggleNotifications()}
              onTestNotification={() => void handleTestNotification()}
            />
          )}

          {activeView === 'progress' && (
            <ProgressMarksView
              todayKey={todayKey}
              dailyGoalsByDate={state.dailyGoalsByDate}
              aggregates={aggregates}
              testMarks={state.testMarks}
              questionPapers={state.questionPapers ?? []}
              onAddTestMark={handleAddTestMark}
              onDeleteTestMark={handleDeleteTestMark}
              onAddQuestionPaper={handleAddQuestionPaper}
              onDeleteQuestionPaper={handleDeleteQuestionPaper}
              onDownloadQuestionPaper={(paper) =>
                void handleDownloadQuestionPaper(paper)
              }
              onOpenQuestionPaperInAi={(paper, mode) =>
                void handleOpenQuestionPaperInAi(paper, mode)
              }
            />
          )}

          {activeView === 'assistant' && (
            <AiAssistantView
              studyContextSummary={studyContextSummary}
              messages={assistantMessages}
              onMessagesChange={setAssistantMessages}
              attachedPdf={assistantPdf}
              onAttachedPdfChange={setAssistantPdf}
              pendingPaper={pendingAiPaper}
              onConsumePendingPaper={() => setPendingAiPaper(null)}
            />
          )}

          {activeView === 'profile' && (
            <ProfileView
              user={user}
              authReady={authReady}
              syncStatus={syncStatus}
              syncError={syncError}
              xp={xp}
              rank={rank}
              streak={streak}
              leaveBank={leaveBank}
              monthlyConsistency={monthlyConsistency}
              urgeInsights={urgeInsights}
              sessions={state.sessions}
              notificationsEnabled={state.settings.notificationsEnabled}
              notificationPermission={notificationPermission}
              onSignInGoogle={() => void handleSignInGoogle()}
              onSignOut={() => void handleSignOut()}
              onManualSync={() => {
                if (user) void hydrateFromCloud(user);
              }}
              onToggleNotifications={() => void handleToggleNotifications()}
              onTestNotification={() => void handleTestNotification()}
            />
          )}
        </main>
      </div>

      <LogSessionModal
        open={manualModalOpen}
        todayKey={todayKey}
        initialTrack={timerDraft.track}
        initialSubjectId={timerDraft.subjectId}
        subjects={state.subjects}
        onClose={() => setManualModalOpen(false)}
        onSubmit={handleLogManualSession}
      />

      <UrgeShieldModal
        open={urgeModalOpen}
        activeTrack={timerDraft.track}
        onClose={() => setUrgeModalOpen(false)}
        onSaveUrge={handleSaveUrge}
        onStartBounceBack={handleStartBounceBack}
      />

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-lg border border-[var(--border)] bg-[var(--ink)] text-[var(--surface)] px-4 py-2.5 text-xs font-medium"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GrowWorkspace />
    </ErrorBoundary>
  );
}
