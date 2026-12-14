import { createDefaultDailyGoals, getLocalDateKey } from '../domain/studyLogic';
import type { ActiveTimerDraft, GrowState, Subject } from '../domain/types';

const STATE_STORAGE_KEY = 'grow_study_state_v1';
const TIMER_DRAFT_KEY = 'grow_active_timer_v1';

export const STARTER_SUBJECTS: Subject[] = [
  { id: 'pu1-physics', track: 'pu1', name: 'Physics', archived: false },
  { id: 'pu1-chemistry', track: 'pu1', name: 'Chemistry', archived: false },
  { id: 'pu1-maths', track: 'pu1', name: 'Mathematics', archived: false },
  { id: 'pu1-computer-science', track: 'pu1', name: 'Computer Science', archived: false },
  { id: 'pu1-custom', track: 'pu1', name: 'Custom Subject', archived: false },
  { id: 'jee-physics', track: 'jee', name: 'Physics PYQs', archived: false },
  { id: 'jee-chemistry', track: 'jee', name: 'Chemistry', archived: false },
  { id: 'jee-maths', track: 'jee', name: 'Mathematics', archived: false },
  { id: 'py-core', track: 'python', name: 'Python Core', archived: false },
  { id: 'py-practice', track: 'python', name: 'Logic & Practice', archived: false },
];

export function createInitialState(todayKey: string = getLocalDateKey()): GrowState {
  return {
    version: 1,
    settings: {
      dailyTargetMinutes: 240, // 4 hours full target
      minimumViableMinutes: 30, // 30m keeps streak alive on heavy school days
      weeklyFreezeAllowance: 0, // Weekly leave removed; uses 2 leaves/month + 2d/festival
      weeklyTrackTargetMinutes: {
        pu1: 480, // 8h / week
        jee: 780, // 13h / week
        python: 300, // 5h / week
      },
      soundEnabled: true,
      notificationsEnabled: false,
      theme: 'light',
    },
    rankTarget: null,
    subjects: STARTER_SUBJECTS,
    dailyGoalsByDate: {
      [todayKey]: createDefaultDailyGoals(todayKey),
    },
    horizonGoals: [],
    freezeDates: [],
    sessions: [],
    urgeEvents: [],
    testMarks: [],
    questionPapers: [],
    blockerPreferences: {
      enabledForNative: true,
      blockedApps: ['Instagram Reels', 'YouTube Shorts'],
    },
  };
}

/**
 * Persistence boundary allowing local browser storage and Firebase Cloud Sync
 * to interoperate seamlessly.
 */
export interface StudyRepository {
  load(): GrowState;
  save(state: GrowState): void;
  loadTimerDraft(): ActiveTimerDraft | null;
  saveTimerDraft(draft: ActiveTimerDraft | null): void;
}

export const localStorageStudyRepository: StudyRepository = {
  load(): GrowState {
    const todayKey = getLocalDateKey();
    const fallback = createInitialState(todayKey);
    try {
      const raw = window.localStorage.getItem(STATE_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<GrowState>;
      if (!parsed || typeof parsed !== 'object') return fallback;

      return {
        version: 1,
        settings: {
          ...fallback.settings,
          ...(parsed.settings ?? {}),
          notificationsEnabled: Boolean(parsed.settings?.notificationsEnabled),
          weeklyTrackTargetMinutes: {
            ...fallback.settings.weeklyTrackTargetMinutes,
            ...(parsed.settings?.weeklyTrackTargetMinutes ?? {}),
          },
        },
        rankTarget:
          parsed.rankTarget &&
          typeof parsed.rankTarget === 'object' &&
          typeof parsed.rankTarget.targetRankId === 'string' &&
          typeof parsed.rankTarget.deadlineDateKey === 'string'
            ? parsed.rankTarget
            : null,
        subjects: (() => {
          if (!Array.isArray(parsed.subjects) || parsed.subjects.length === 0) {
            return fallback.subjects;
          }
          const filtered = (parsed.subjects as Subject[]).filter(
            (s) => s.id !== 'pu1-english'
          );
          const existingIds = new Set(filtered.map((s) => s.id));
          const missing = fallback.subjects.filter((s) => !existingIds.has(s.id));
          return [...filtered, ...missing];
        })(),
        dailyGoalsByDate:
          parsed.dailyGoalsByDate && typeof parsed.dailyGoalsByDate === 'object'
            ? {
                [todayKey]: createDefaultDailyGoals(todayKey),
                ...parsed.dailyGoalsByDate,
              }
            : fallback.dailyGoalsByDate,
        horizonGoals: Array.isArray(parsed.horizonGoals)
          ? parsed.horizonGoals
          : [],
        freezeDates: Array.isArray(parsed.freezeDates)
          ? parsed.freezeDates
          : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        urgeEvents: Array.isArray(parsed.urgeEvents) ? parsed.urgeEvents : [],
        testMarks: Array.isArray(parsed.testMarks) ? parsed.testMarks : [],
        questionPapers: Array.isArray(parsed.questionPapers)
          ? parsed.questionPapers
          : [],
        blockerPreferences: {
          ...fallback.blockerPreferences,
          ...(parsed.blockerPreferences ?? {}),
          blockedApps: Array.isArray(parsed.blockerPreferences?.blockedApps)
            ? parsed.blockerPreferences.blockedApps
            : fallback.blockerPreferences.blockedApps,
        },
      };
    } catch {
      return fallback;
    }
  },

  save(state: GrowState): void {
    try {
      window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota exceptions safely
    }
  },

  loadTimerDraft(): ActiveTimerDraft | null {
    try {
      const raw = window.localStorage.getItem(TIMER_DRAFT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ActiveTimerDraft;
      if (!parsed || parsed.phase === 'idle') return null;
      return parsed;
    } catch {
      return null;
    }
  },

  saveTimerDraft(draft: ActiveTimerDraft | null): void {
    try {
      if (!draft || draft.phase === 'idle') {
        window.localStorage.removeItem(TIMER_DRAFT_KEY);
      } else {
        window.localStorage.setItem(TIMER_DRAFT_KEY, JSON.stringify(draft));
      }
    } catch {
      // Ignore storage quota exceptions safely
    }
  },
};
