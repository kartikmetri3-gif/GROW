export type TrackId = 'pu1' | 'jee' | 'python';

export type NavView =
  | 'today'
  | 'timer'
  | 'insights'
  | 'goals'
  | 'progress'
  | 'assistant'
  | 'profile';

export type ThemeMode = 'light' | 'dark';

export type SessionMode =
  | 'ignition_5'
  | 'pomodoro_25'
  | 'deep_50'
  | 'jee_90'
  | 'custom'
  | 'manual';

export type FocusQuality = 'deep' | 'steady' | 'distracted';

export type DayStatus = 'none' | 'minimum' | 'full' | 'freeze';

export type UrgeType =
  | 'reels_shorts'
  | 'youtube'
  | 'gaming'
  | 'browsing'
  | 'procrastinate';

export type UrgeTrigger =
  | 'stuck_hard'
  | 'boredom'
  | 'tired'
  | 'stressed'
  | 'phone_habit';

export type UrgeOutcome = 'resisted' | 'short_break' | 'slipped';

export interface UrgeEvent {
  id: string;
  timestamp: number;
  dateKey: string; // Local YYYY-MM-DD
  hour: number; // 0-23 local hour
  urgeType: UrgeType;
  trigger: UrgeTrigger;
  outcome: UrgeOutcome;
  waitedSeconds: number;
  track: TrackId;
}

export interface TrackMeta {
  id: TrackId;
  label: string;
  shortLabel: string;
  description: string;
  colorVar: string;
}

export interface Subject {
  id: string;
  track: TrackId;
  name: string;
  archived: boolean;
}

export interface DailyGoal {
  id: string;
  slot: 1 | 2 | 3 | 4;
  title: string;
  track: TrackId;
  completed: boolean;
}

export type HorizonPeriod = 'monthly' | 'yearly';

export interface HorizonGoal {
  id: string;
  horizon: HorizonPeriod;
  periodKey: string; // YYYY-MM or YYYY
  title: string;
  track: TrackId;
  completed: boolean;
}

export interface RankTarget {
  targetRankId: string;
  deadlineDateKey: string; // Local YYYY-MM-DD
}

export interface StudySession {
  id: string;
  track: TrackId;
  subjectId: string;
  subjectName: string;
  mode: SessionMode;
  plannedMinutes: number;
  actualMinutes: number;
  microGoal: string;
  quality: FocusQuality;
  dateKey: string; // Local YYYY-MM-DD
  startedAt: number;
  endedAt: number;
}

export interface GoalSettings {
  dailyTargetMinutes: number;
  minimumViableMinutes: number;
  weeklyFreezeAllowance: number;
  weeklyTrackTargetMinutes: Record<TrackId, number>;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  theme: ThemeMode;
}

export interface BlockerPreferences {
  enabledForNative: boolean;
  blockedApps: string[];
}

export type ExamSubject =
  | 'maths'
  | 'chemistry'
  | 'physics'
  | 'computer_science'
  | 'jee';

export interface TestMarkEntry {
  id: string;
  subject: ExamSubject;
  testName: string;
  scoredMarks: number;
  maxMarks: number;
  percentage: number;
  dateKey: string; // Local YYYY-MM-DD
  createdAt: number;
}

export type QuestionPaperTrack = 'jee' | 'pu1';

export type QuestionPaperSubject =
  | 'physics'
  | 'maths'
  | 'chemistry'
  | 'computer_science'
  | 'english'
  | 'hindi';

export interface QuestionPaperEntry {
  id: string;
  track: QuestionPaperTrack;
  subject: QuestionPaperSubject;
  title: string;
  dateKey: string; // Local YYYY-MM-DD
  fileName: string;
  hasLocalPdf: boolean;
  createdAt: number;
}

export interface GrowState {
  version: number;
  settings: GoalSettings;
  rankTarget: RankTarget | null;
  subjects: Subject[];
  dailyGoalsByDate: Record<string, DailyGoal[]>;
  horizonGoals: HorizonGoal[];
  freezeDates: string[]; // Local YYYY-MM-DD entries
  sessions: StudySession[];
  urgeEvents: UrgeEvent[];
  testMarks: TestMarkEntry[];
  questionPapers: QuestionPaperEntry[];
  blockerPreferences: BlockerPreferences;
}

export type TimerPhase = 'idle' | 'running' | 'paused' | 'rating' | 'break';

export interface ActiveTimerDraft {
  phase: TimerPhase;
  mode: Exclude<SessionMode, 'manual'>;
  track: TrackId;
  subjectId: string;
  microGoal: string;
  plannedSeconds: number;
  breakSeconds: number;
  accumulatedSeconds: number;
  startedSegmentAt: number | null;
  sessionStartedAt: number | null;
  breakRemainingSeconds: number;
  breakStartedAt: number | null;
  pendingMinutes: number;
  parkedThoughts: string[];
}

export interface TimerPreset {
  mode: Exclude<SessionMode, 'manual' | 'custom'>;
  label: string;
  focusMinutes: number;
  breakMinutes: number;
  hint: string;
}
