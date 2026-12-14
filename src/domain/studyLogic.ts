import type {
  DailyGoal,
  DayStatus,
  ExamSubject,
  FocusQuality,
  GoalSettings,
  GrowState,
  QuestionPaperSubject,
  QuestionPaperTrack,
  RankTarget,
  StudySession,
  TestMarkEntry,
  TimerPreset,
  TrackId,
  TrackMeta,
  UrgeEvent,
  UrgeOutcome,
  UrgeTrigger,
  UrgeType,
} from './types';

export const TRACKS: TrackMeta[] = [
  {
    id: 'pu1',
    label: '1st PU',
    shortLabel: '1st PU',
    description: 'Board syllabus, derivations, and class revisions',
    colorVar: 'var(--track-pu1)',
  },
  {
    id: 'jee',
    label: 'JEE Mains',
    shortLabel: 'JEE Mains',
    description: 'Problem sets, PYQs, and timed analytical blocks',
    colorVar: 'var(--track-jee)',
  },
  {
    id: 'python',
    label: 'Python',
    shortLabel: 'Python',
    description: 'Core syntax, logic practice, and mini-projects',
    colorVar: 'var(--track-python)',
  },
];

export const TRACK_MAP: Record<TrackId, TrackMeta> = {
  pu1: TRACKS[0],
  jee: TRACKS[1],
  python: TRACKS[2],
};

export const QUALITY_LABELS: Record<FocusQuality, string> = {
  deep: 'Deep',
  steady: 'Steady',
  distracted: 'Distracted',
};

export const QUALITY_ORDER: FocusQuality[] = ['deep', 'steady', 'distracted'];

export const URGE_TYPE_OPTIONS: { id: UrgeType; label: string }[] = [
  { id: 'reels_shorts', label: 'Reels / Shorts' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'browsing', label: 'Random Browsing' },
  { id: 'procrastinate', label: 'Just Quitting' },
];

export const URGE_TRIGGER_OPTIONS: {
  id: UrgeTrigger;
  label: string;
  redirect: string;
}[] = [
  {
    id: 'stuck_hard',
    label: 'Stuck on hard problem',
    redirect: 'Switch to 5m of an easier revision or Python task to rebuild momentum.',
  },
  {
    id: 'boredom',
    label: 'Boredom',
    redirect: 'Change mode for 10 minutes — solve 3 quick problems instead of passive reading.',
  },
  {
    id: 'tired',
    label: 'Mentally tired',
    redirect: 'Drink water and take a 3-minute walk without your phone, then decide.',
  },
  {
    id: 'stressed',
    label: 'Overwhelmed',
    redirect: 'Pick just one small line or question. Shrink the step until it feels easy.',
  },
  {
    id: 'phone_habit',
    label: 'Autopilot / Phone habit',
    redirect: 'Place your phone across the room face down before returning to your desk.',
  },
];

export const URGE_OUTCOME_OPTIONS: { id: UrgeOutcome; label: string }[] = [
  { id: 'resisted', label: 'Resisted' },
  { id: 'short_break', label: 'Took short break' },
  { id: 'slipped', label: 'Slipped' },
];

export const URGE_TYPE_MAP: Record<UrgeType, string> = Object.fromEntries(
  URGE_TYPE_OPTIONS.map((o) => [o.id, o.label])
) as Record<UrgeType, string>;

export const URGE_TRIGGER_MAP: Record<UrgeTrigger, string> = Object.fromEntries(
  URGE_TRIGGER_OPTIONS.map((o) => [o.id, o.label])
) as Record<UrgeTrigger, string>;

export const URGE_OUTCOME_MAP: Record<UrgeOutcome, string> = Object.fromEntries(
  URGE_OUTCOME_OPTIONS.map((o) => [o.id, o.label])
) as Record<UrgeOutcome, string>;

export const TIMER_PRESETS: TimerPreset[] = [
  {
    mode: 'ignition_5',
    label: '5m Ignition',
    focusMinutes: 5,
    breakMinutes: 2,
    hint: 'Low-friction start when a topic feels heavy',
  },
  {
    mode: 'pomodoro_25',
    label: '25 / 5',
    focusMinutes: 25,
    breakMinutes: 5,
    hint: 'Classic cadence for notes and light practice',
  },
  {
    mode: 'deep_50',
    label: '50 / 10',
    focusMinutes: 50,
    breakMinutes: 10,
    hint: 'Sustained focus for chapters and Python coding',
  },
  {
    mode: 'jee_90',
    label: '90 / 15',
    focusMinutes: 90,
    breakMinutes: 15,
    hint: 'Extended block built for JEE Mains problem sets',
  },
];

export const XP_PER_MINUTE = 1;
export const XP_PER_DAILY_GOAL = 25;
export const XP_DAILY_GOAL_MAX_PENALTY = 30;
export const XP_DAILY_GOAL_PENALTY_STEP = 10;
export const XP_FULL_DAY_BONUS = 50;

export interface DailyGoalXpBreakdown {
  completedCount: number;
  earnedXp: number;
  penaltyXp: number;
  bonus4thXp: number;
  netXp: number;
}

export function computeDailyGoalLossAversionXp(
  completedGoals: number,
  isFreeze: boolean
): DailyGoalXpBreakdown {
  const count = Math.max(0, Math.floor(completedGoals));
  const earnedXp = count * XP_PER_DAILY_GOAL;
  const bonus4thXp = count >= 4 ? 25 : 0;

  if (isFreeze) {
    return {
      completedCount: count,
      earnedXp,
      penaltyXp: 0,
      bonus4thXp,
      netXp: earnedXp + bonus4thXp,
    };
  }

  let penaltyXp = 0;
  if (count === 0) {
    penaltyXp = XP_DAILY_GOAL_MAX_PENALTY;
  } else if (count === 1) {
    penaltyXp = 20;
  } else if (count === 2) {
    penaltyXp = 10;
  }

  return {
    completedCount: count,
    earnedXp,
    penaltyXp,
    bonus4thXp,
    netXp: earnedXp + bonus4thXp - penaltyXp,
  };
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateKey: string, delta: number): string {
  const date = parseLocalDateKey(dateKey);
  date.setDate(date.getDate() + delta);
  return getLocalDateKey(date);
}

export function getWeekStartKey(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  const dayOfWeek = date.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  date.setDate(date.getDate() + diffToMonday);
  return getLocalDateKey(date);
}

export function getWeekDateKeys(weekStartKey: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStartKey, i));
}

export function formatReadableDate(dateKey: string): string {
  return parseLocalDateKey(dateKey).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export function formatShortDay(dateKey: string): string {
  return parseLocalDateKey(dateKey).toLocaleDateString('en-US', {
    weekday: 'short',
  });
}

export function formatWeekRange(weekStartKey: string): string {
  const start = parseLocalDateKey(weekStartKey);
  const end = parseLocalDateKey(addDays(weekStartKey, 6));
  const sameMonth = start.getMonth() === end.getMonth();
  const startStr = start.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const endStr = end.toLocaleDateString('en-US', {
    month: sameMonth ? undefined : 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${startStr} – ${endStr}`;
}

export function formatMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatTimeOfDay(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatHourWindow(hour: number): string {
  const formatSingle = (h: number) => {
    const normalized = ((h % 24) + 24) % 24;
    const suffix = normalized >= 12 ? 'PM' : 'AM';
    const hour12 = normalized % 12 === 0 ? 12 : normalized % 12;
    return `${hour12}:00 ${suffix}`;
  };
  return `${formatSingle(hour)} – ${formatSingle(hour + 1)}`;
}

export function getGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function createDefaultDailyGoals(dateKey: string): DailyGoal[] {
  return [
    {
      id: `${dateKey}-g1`,
      slot: 1,
      title: 'Revise 1st PU Physics notes and key derivations',
      track: 'pu1',
      completed: false,
    },
    {
      id: `${dateKey}-g2`,
      slot: 2,
      title: 'Solve 10 JEE Mains Kinematics practice problems',
      track: 'jee',
      completed: false,
    },
    {
      id: `${dateKey}-g3`,
      slot: 3,
      title: 'Write 3 short Python loop and function exercises',
      track: 'python',
      completed: false,
    },
  ];
}

export function getGoalsForDate(state: GrowState, dateKey: string): DailyGoal[] {
  return state.dailyGoalsByDate[dateKey] ?? createDefaultDailyGoals(dateKey);
}

export interface DayAggregate {
  dateKey: string;
  totalMinutes: number;
  minutesByTrack: Record<TrackId, number>;
  sessionCount: number;
  qualityCounts: Record<FocusQuality, number>;
  completedGoals: number;
  isFreeze: boolean;
  status: DayStatus;
  xpEarned: number;
  goalXp: number;
  goalPenaltyXp: number;
  pendingGoalXp: number;
  goalXpSettled: boolean;
}

export function getDayStatus(
  totalMinutes: number,
  isFreeze: boolean,
  settings: GoalSettings
): DayStatus {
  if (totalMinutes >= settings.dailyTargetMinutes) return 'full';
  if (totalMinutes >= settings.minimumViableMinutes) return 'minimum';
  if (isFreeze) return 'freeze';
  return 'none';
}

export function isChainQualifiedStatus(status: DayStatus): boolean {
  return status === 'full' || status === 'minimum' || status === 'freeze';
}

export function getDayStatusLabel(status: DayStatus): string {
  switch (status) {
    case 'full':
      return 'Target met';
    case 'minimum':
      return 'Minimum met';
    case 'freeze':
      return 'Rest day';
    case 'none':
      return 'No activity';
  }
}

export function buildDailyAggregates(
  state: GrowState,
  todayKey: string = getLocalDateKey()
): Map<string, DayAggregate> {
  const map = new Map<string, DayAggregate>();
  const freezeSet = new Set(state.freezeDates);

  const ensure = (dateKey: string): DayAggregate => {
    let existing = map.get(dateKey);
    if (!existing) {
      existing = {
        dateKey,
        totalMinutes: 0,
        minutesByTrack: { pu1: 0, jee: 0, python: 0 },
        sessionCount: 0,
        qualityCounts: { deep: 0, steady: 0, distracted: 0 },
        completedGoals: 0,
        isFreeze: freezeSet.has(dateKey),
        status: 'none',
        xpEarned: 0,
        goalXp: 0,
        goalPenaltyXp: 0,
        pendingGoalXp: 0,
        goalXpSettled: false,
      };
      map.set(dateKey, existing);
    }
    return existing;
  };

  let earliestKey = todayKey;
  const considerDate = (dateKey: string) => {
    if (
      typeof dateKey === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(dateKey) &&
      dateKey <= todayKey &&
      dateKey < earliestKey
    ) {
      earliestKey = dateKey;
    }
  };

  for (const session of state.sessions) {
    considerDate(session.dateKey);
    const agg = ensure(session.dateKey);
    const mins = Math.max(0, Math.round(session.actualMinutes));
    agg.totalMinutes += mins;
    agg.minutesByTrack[session.track] += mins;
    agg.sessionCount += 1;
    agg.qualityCounts[session.quality] += 1;
  }

  for (const [dateKey, goals] of Object.entries(state.dailyGoalsByDate)) {
    considerDate(dateKey);
    const completed = goals.filter((g) => g.completed).length;
    if (completed > 0 || map.has(dateKey) || dateKey <= todayKey) {
      ensure(dateKey).completedGoals = completed;
    }
  }

  for (const freezeDate of state.freezeDates) {
    considerDate(freezeDate);
    ensure(freezeDate).isFreeze = true;
  }

  for (const mark of state.testMarks) {
    considerDate(mark.dateKey);
  }
  for (const urge of state.urgeEvents) {
    considerDate(urge.dateKey);
  }

  // Clamp earliest tracking date to at most 365 days back so corrupt dates cannot hang
  const minWindow = addDays(todayKey, -365);
  if (earliestKey < minWindow) {
    earliestKey = minWindow;
  }

  // Ensure every past calendar day between earliestKey and yesterday exists,
  // so missed/lazy days without leaves automatically incur the -30 XP penalty.
  let cursor = earliestKey;
  let safety = 0;
  while (cursor < todayKey && safety < 400) {
    ensure(cursor);
    cursor = addDays(cursor, 1);
    safety += 1;
  }
  ensure(todayKey);

  for (const agg of map.values()) {
    agg.status = getDayStatus(agg.totalMinutes, agg.isFreeze, state.settings);
    const goalBreakdown = computeDailyGoalLossAversionXp(
      agg.completedGoals,
      agg.isFreeze
    );
    agg.pendingGoalXp = goalBreakdown.netXp;

    if (agg.dateKey < todayKey) {
      // Settled past day ("tomorrow of that day" has arrived)
      agg.goalXpSettled = true;
      agg.goalXp = goalBreakdown.netXp;
      agg.goalPenaltyXp = goalBreakdown.penaltyXp;
      const fullBonus = agg.status === 'full' ? XP_FULL_DAY_BONUS : 0;
      agg.xpEarned =
        agg.totalMinutes * XP_PER_MINUTE + goalBreakdown.netXp + fullBonus;
    } else if (agg.dateKey === todayKey) {
      // Today's goals stay pending until tomorrow; session minutes + target bonus count today
      agg.goalXpSettled = false;
      agg.goalXp = 0;
      agg.goalPenaltyXp = 0;
      const fullBonus = agg.status === 'full' ? XP_FULL_DAY_BONUS : 0;
      agg.xpEarned = agg.totalMinutes * XP_PER_MINUTE + fullBonus;
    } else {
      // Future dates (e.g., tomorrowGoals or pre-booked leave) never affect XP early
      agg.goalXpSettled = false;
      agg.goalXp = 0;
      agg.goalPenaltyXp = 0;
      agg.xpEarned = 0;
    }
  }

  return map;
}

export function getDayAggregate(
  aggregates: Map<string, DayAggregate>,
  dateKey: string
): DayAggregate {
  return (
    aggregates.get(dateKey) ?? {
      dateKey,
      totalMinutes: 0,
      minutesByTrack: { pu1: 0, jee: 0, python: 0 },
      sessionCount: 0,
      qualityCounts: { deep: 0, steady: 0, distracted: 0 },
      completedGoals: 0,
      isFreeze: false,
      status: 'none',
      xpEarned: 0,
      goalXp: 0,
      goalPenaltyXp: 0,
      pendingGoalXp: 0,
      goalXpSettled: false,
    }
  );
}

export interface XpSummary {
  totalXp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
  todayXp: number;
  todayPendingGoalXp: number;
  missedPenaltyDays: number;
  totalGoalPenaltyXp: number;
}

export function xpRequiredForLevel(level: number): number {
  return 200 + Math.max(0, level - 1) * 50;
}

export function computeXpSummary(
  aggregates: Map<string, DayAggregate>,
  todayKey: string
): XpSummary {
  let totalXp = 0;
  let missedPenaltyDays = 0;
  let totalGoalPenaltyXp = 0;

  for (const agg of aggregates.values()) {
    totalXp += agg.xpEarned;
    if (agg.goalXpSettled) {
      if (agg.completedGoals === 0 && !agg.isFreeze) {
        missedPenaltyDays += 1;
      }
      totalGoalPenaltyXp += agg.goalPenaltyXp;
    }
  }

  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (remaining >= xpRequiredForLevel(level)) {
    remaining -= xpRequiredForLevel(level);
    level += 1;
  }

  const xpForNextLevel = xpRequiredForLevel(level);
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((remaining / xpForNextLevel) * 100))
  );
  const todayAgg = getDayAggregate(aggregates, todayKey);

  return {
    totalXp,
    level,
    xpIntoLevel: remaining,
    xpForNextLevel,
    progressPercent,
    todayXp: todayAgg.xpEarned,
    todayPendingGoalXp: todayAgg.pendingGoalXp,
    missedPenaltyDays,
    totalGoalPenaltyXp,
  };
}

export interface StreakSummary {
  currentStreak: number;
  bestStreak: number;
  todayStatus: DayStatus;
  freezesUsedThisWeek: number;
  freezesRemainingThisWeek: number;
  canUseRestDayToday: boolean;
  neverMissTwiceAtRisk: boolean;
}

export function computeStreakSummary(
  aggregates: Map<string, DayAggregate>,
  _settings: GoalSettings,
  todayKey: string
): StreakSummary {
  const isQualified = (dateKey: string): boolean => {
    return isChainQualifiedStatus(getDayAggregate(aggregates, dateKey).status);
  };

  const todayStatus = getDayAggregate(aggregates, todayKey).status;
  const yesterdayKey = addDays(todayKey, -1);
  const twoDaysAgoKey = addDays(todayKey, -2);
  const neverMissTwiceAtRisk =
    todayStatus === 'none' &&
    !isQualified(yesterdayKey) &&
    isQualified(twoDaysAgoKey);

  let cursor = isQualified(todayKey) ? todayKey : yesterdayKey;
  let currentStreak = 0;
  while (isQualified(cursor) && currentStreak < 3650) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  const qualifiedDates = Array.from(aggregates.values())
    .filter((a) => isChainQualifiedStatus(a.status))
    .map((a) => a.dateKey)
    .sort();

  let bestStreak = currentStreak;
  let run = 0;
  let prev: string | null = null;
  for (const key of qualifiedDates) {
    if (prev && addDays(prev, 1) === key) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prev = key;
  }

  const weekKeys = getWeekDateKeys(getWeekStartKey(todayKey));
  const freezesUsedThisWeek = weekKeys.filter(
    (key) => getDayAggregate(aggregates, key).isFreeze
  ).length;
  const freezesRemainingThisWeek = 0;
  const canUseRestDayToday = false;

  return {
    currentStreak,
    bestStreak,
    todayStatus,
    freezesUsedThisWeek,
    freezesRemainingThisWeek,
    canUseRestDayToday,
    neverMissTwiceAtRisk,
  };
}

export interface MonthlyConsistencySummary {
  qualifiedDays: number;
  elapsedDays: number;
  percentage: number;
}

export function computeMonthlyConsistency(
  aggregates: Map<string, DayAggregate>,
  year: number,
  monthIndex: number,
  todayKey: string
): MonthlyConsistencySummary {
  const todayDate = parseLocalDateKey(todayKey);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  let maxDay = daysInMonth;
  if (year === todayDate.getFullYear() && monthIndex === todayDate.getMonth()) {
    maxDay = todayDate.getDate();
  } else if (
    year > todayDate.getFullYear() ||
    (year === todayDate.getFullYear() && monthIndex > todayDate.getMonth())
  ) {
    return { qualifiedDays: 0, elapsedDays: 0, percentage: 0 };
  }

  let qualifiedDays = 0;
  for (let d = 1; d <= maxDay; d += 1) {
    const key = getLocalDateKey(new Date(year, monthIndex, d));
    if (isChainQualifiedStatus(getDayAggregate(aggregates, key).status)) {
      qualifiedDays += 1;
    }
  }

  const percentage =
    maxDay > 0 ? Math.round((qualifiedDays / maxDay) * 100) : 0;

  return { qualifiedDays, elapsedDays: maxDay, percentage };
}

export interface UrgeTimeBucket {
  id: string;
  label: string;
  startHour: number;
  endHour: number;
  count: number;
  resistedCount: number;
}

export interface UrgeInsightsSummary {
  total: number;
  resistedCount: number;
  resistanceRate: number;
  peakHour: number | null;
  peakHourCount: number;
  topTrigger: UrgeTrigger | null;
  topTriggerCount: number;
  topUrgeType: UrgeType | null;
  timeBuckets: UrgeTimeBucket[];
  triggerCounts: { trigger: UrgeTrigger; label: string; count: number }[];
}

const TIME_BUCKET_DEFS = [
  { id: 'early', label: '12–6 AM', startHour: 0, endHour: 6 },
  { id: 'morning', label: '6–9 AM', startHour: 6, endHour: 9 },
  { id: 'midday', label: '9–12 PM', startHour: 9, endHour: 12 },
  { id: 'afternoon', label: '12–3 PM', startHour: 12, endHour: 15 },
  { id: 'late_afternoon', label: '3–6 PM', startHour: 15, endHour: 18 },
  { id: 'evening', label: '6–9 PM', startHour: 18, endHour: 21 },
  { id: 'night', label: '9–12 AM', startHour: 21, endHour: 24 },
];

export function computeUrgeInsights(urgeEvents: UrgeEvent[]): UrgeInsightsSummary {
  const total = urgeEvents.length;
  const resistedCount = urgeEvents.filter(
    (u) => u.outcome === 'resisted'
  ).length;
  const resistanceRate = total > 0 ? Math.round((resistedCount / total) * 100) : 0;

  const hourCounts = new Map<number, number>();
  const triggerMap = new Map<UrgeTrigger, number>();
  const typeMap = new Map<UrgeType, number>();

  const timeBuckets: UrgeTimeBucket[] = TIME_BUCKET_DEFS.map((def) => ({
    ...def,
    count: 0,
    resistedCount: 0,
  }));

  for (const event of urgeEvents) {
    hourCounts.set(event.hour, (hourCounts.get(event.hour) ?? 0) + 1);
    triggerMap.set(event.trigger, (triggerMap.get(event.trigger) ?? 0) + 1);
    typeMap.set(event.urgeType, (typeMap.get(event.urgeType) ?? 0) + 1);

    const bucket = timeBuckets.find(
      (b) => event.hour >= b.startHour && event.hour < b.endHour
    );
    if (bucket) {
      bucket.count += 1;
      if (event.outcome === 'resisted') {
        bucket.resistedCount += 1;
      }
    }
  }

  let peakHour: number | null = null;
  let peakHourCount = 0;
  for (const [hour, count] of hourCounts.entries()) {
    if (count > peakHourCount) {
      peakHour = hour;
      peakHourCount = count;
    }
  }

  let topTrigger: UrgeTrigger | null = null;
  let topTriggerCount = 0;
  for (const [trigger, count] of triggerMap.entries()) {
    if (count > topTriggerCount) {
      topTrigger = trigger;
      topTriggerCount = count;
    }
  }

  let topUrgeType: UrgeType | null = null;
  let topTypeCount = 0;
  for (const [urgeType, count] of typeMap.entries()) {
    if (count > topTypeCount) {
      topUrgeType = urgeType;
      topTypeCount = count;
    }
  }

  const triggerCounts = URGE_TRIGGER_OPTIONS.map((opt) => ({
    trigger: opt.id,
    label: opt.label,
    count: triggerMap.get(opt.id) ?? 0,
  })).sort((a, b) => b.count - a.count);

  return {
    total,
    resistedCount,
    resistanceRate,
    peakHour,
    peakHourCount,
    topTrigger,
    topTriggerCount,
    topUrgeType,
    timeBuckets,
    triggerCounts,
  };
}

export function isApproachingPeakUrgeHour(
  insights: UrgeInsightsSummary,
  now: Date = new Date()
): boolean {
  if (insights.total < 2 || insights.peakHour === null) return false;
  const currentHour = now.getHours();
  const prevHour = (insights.peakHour + 23) % 24;
  return currentHour === insights.peakHour || currentHour === prevHour;
}

export function getSessionsForDate(
  sessions: StudySession[],
  dateKey: string
): StudySession[] {
  return sessions
    .filter((s) => s.dateKey === dateKey)
    .sort((a, b) => b.endedAt - a.endedAt);
}

export interface CalendarCell {
  dateKey: string;
  dayNumber: number;
  inMonth: boolean;
}

export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const firstKey = getLocalDateKey(firstOfMonth);
  const gridStartKey = getWeekStartKey(firstKey);
  const cells: CalendarCell[] = [];

  for (let i = 0; i < 42; i += 1) {
    const dateKey = addDays(gridStartKey, i);
    const d = parseLocalDateKey(dateKey);
    cells.push({
      dateKey,
      dayNumber: d.getDate(),
      inMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.85);
    });
  } catch {
    // Ignore audio context restrictions
  }
}

export const EXAM_SUBJECT_OPTIONS: { id: ExamSubject; label: string }[] = [
  { id: 'maths', label: 'Maths' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'physics', label: 'Physics' },
  { id: 'computer_science', label: 'Computer Science' },
  { id: 'jee', label: 'JEE' },
];

export const EXAM_SUBJECT_MAP: Record<ExamSubject, string> = Object.fromEntries(
  EXAM_SUBJECT_OPTIONS.map((o) => [o.id, o.label])
) as Record<ExamSubject, string>;

export const QUESTION_PAPER_TRACK_OPTIONS: {
  id: QuestionPaperTrack;
  label: string;
}[] = [
  { id: 'jee', label: 'JEE' },
  { id: 'pu1', label: '1st PU' },
];

export const QUESTION_PAPER_TRACK_MAP: Record<QuestionPaperTrack, string> =
  Object.fromEntries(
    QUESTION_PAPER_TRACK_OPTIONS.map((o) => [o.id, o.label])
  ) as Record<QuestionPaperTrack, string>;

export const QUESTION_PAPER_SUBJECT_OPTIONS: {
  id: QuestionPaperSubject;
  label: string;
}[] = [
  { id: 'physics', label: 'Physics' },
  { id: 'maths', label: 'Maths' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'computer_science', label: 'Computer Science' },
  { id: 'english', label: 'English' },
  { id: 'hindi', label: 'Hindi' },
];

export const QUESTION_PAPER_SUBJECT_MAP: Record<QuestionPaperSubject, string> =
  Object.fromEntries(
    QUESTION_PAPER_SUBJECT_OPTIONS.map((o) => [o.id, o.label])
  ) as Record<QuestionPaperSubject, string>;

export type ChartGranularity = 'line' | 'daily' | 'monthly' | 'yearly';

export interface SeriesPoint {
  key: string;
  label: string;
  sublabel?: string;
  value: number;
  tooltip: string;
}

export function computeGoalsXpSeries(
  dailyGoalsByDate: Record<string, DailyGoal[]>,
  todayKey: string,
  granularity: ChartGranularity,
  aggregates?: Map<string, DayAggregate>
): SeriesPoint[] {
  const goalXpByDate = new Map<string, number>();
  if (aggregates) {
    for (const [dateKey, agg] of aggregates.entries()) {
      if (agg.goalXpSettled) {
        goalXpByDate.set(dateKey, agg.goalXp);
      }
    }
  } else {
    for (const [dateKey, goals] of Object.entries(dailyGoalsByDate)) {
      if (dateKey < todayKey) {
        const completed = goals.filter((g) => g.completed).length;
        goalXpByDate.set(
          dateKey,
          computeDailyGoalLossAversionXp(completed, false).netXp
        );
      }
    }
  }

  if (granularity === 'line') {
    // Last 8 weeks (X = weeks, Y = 3 Goals XP)
    const currentWeekStart = getWeekStartKey(todayKey);
    const points: SeriesPoint[] = [];
    for (let w = 7; w >= 0; w -= 1) {
      const weekStart = addDays(currentWeekStart, -w * 7);
      const keys = getWeekDateKeys(weekStart);
      const xpSum = keys.reduce(
        (sum, k) => sum + (goalXpByDate.get(k) ?? 0),
        0
      );
      const d = parseLocalDateKey(weekStart);
      const shortDate = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const label = w === 0 ? 'This wk' : shortDate;
      points.push({
        key: weekStart,
        label,
        value: xpSum,
        tooltip: `Week of ${shortDate}: ${xpSum} Goals XP`,
      });
    }
    return points;
  }

  if (granularity === 'daily') {
    // Last 14 days
    const points: SeriesPoint[] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const key = addDays(todayKey, -i);
      const val = goalXpByDate.get(key) ?? 0;
      const d = parseLocalDateKey(key);
      const label = `${d.getDate()}/${d.getMonth() + 1}`;
      points.push({
        key,
        label,
        value: val,
        tooltip: `${formatReadableDate(key)}: ${val} Goals XP`,
      });
    }
    return points;
  }

  if (granularity === 'monthly') {
    // Last 6 months
    const todayDate = parseLocalDateKey(todayKey);
    const points: SeriesPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(todayDate.getFullYear(), todayDate.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      let xpSum = 0;
      for (const [dateKey, val] of goalXpByDate.entries()) {
        if (dateKey.startsWith(ym)) xpSum += val;
      }
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      const fullLabel = d.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });
      points.push({
        key: ym,
        label,
        value: xpSum,
        tooltip: `${fullLabel}: ${xpSum} Goals XP`,
      });
    }
    return points;
  }

  // Yearly
  const todayDate = parseLocalDateKey(todayKey);
  const currentYear = todayDate.getFullYear();
  const yearTotals = new Map<number, number>();
  yearTotals.set(currentYear, 0);
  for (const [dateKey, val] of goalXpByDate.entries()) {
    const yr = Number(dateKey.slice(0, 4));
    if (Number.isFinite(yr)) {
      yearTotals.set(yr, (yearTotals.get(yr) ?? 0) + val);
    }
  }
  return Array.from(yearTotals.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([yr, val]) => ({
      key: String(yr),
      label: String(yr),
      value: val,
      tooltip: `${yr}: ${val} Goals XP`,
    }));
}

export function computeMarksSeries(
  testMarks: TestMarkEntry[],
  subjectFilter: 'all' | ExamSubject,
  granularity: ChartGranularity
): SeriesPoint[] {
  const filtered = testMarks
    .filter((t) => subjectFilter === 'all' || t.subject === subjectFilter)
    .sort((a, b) =>
      a.dateKey === b.dateKey
        ? a.createdAt - b.createdAt
        : a.dateKey.localeCompare(b.dateKey)
    );

  if (granularity === 'line') {
    return filtered.map((entry, idx) => {
      const pct = Math.round(entry.percentage * 10) / 10;
      const subjLabel = EXAM_SUBJECT_MAP[entry.subject];
      return {
        key: entry.id,
        label: entry.testName,
        sublabel: subjLabel,
        value: pct,
        tooltip: `#${idx + 1} ${entry.testName} (${subjLabel}): ${entry.scoredMarks}/${entry.maxMarks} (${pct}%)`,
      };
    });
  }

  if (granularity === 'daily') {
    const byDate = new Map<string, { sum: number; count: number }>();
    for (const entry of filtered) {
      const cur = byDate.get(entry.dateKey) ?? { sum: 0, count: 0 };
      cur.sum += entry.percentage;
      cur.count += 1;
      byDate.set(entry.dateKey, cur);
    }
    return Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([dateKey, agg]) => {
        const avg = Math.round((agg.sum / agg.count) * 10) / 10;
        const d = parseLocalDateKey(dateKey);
        return {
          key: dateKey,
          label: `${d.getDate()}/${d.getMonth() + 1}`,
          value: avg,
          tooltip: `${formatReadableDate(dateKey)}: ${avg}% avg (${agg.count} ${agg.count === 1 ? 'test' : 'tests'})`,
        };
      });
  }

  if (granularity === 'monthly') {
    const byMonth = new Map<string, { sum: number; count: number }>();
    for (const entry of filtered) {
      const ym = entry.dateKey.slice(0, 7);
      const cur = byMonth.get(ym) ?? { sum: 0, count: 0 };
      cur.sum += entry.percentage;
      cur.count += 1;
      byMonth.set(ym, cur);
    }
    return Array.from(byMonth.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([ym, agg]) => {
        const [y, m] = ym.split('-').map(Number);
        const d = new Date(y, (m || 1) - 1, 1);
        const avg = Math.round((agg.sum / agg.count) * 10) / 10;
        const label = d.toLocaleDateString('en-US', { month: 'short' });
        return {
          key: ym,
          label,
          sublabel: String(y),
          value: avg,
          tooltip: `${d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}: ${avg}% avg (${agg.count} ${agg.count === 1 ? 'test' : 'tests'})`,
        };
      });
  }

  // Yearly
  const byYear = new Map<string, { sum: number; count: number }>();
  for (const entry of filtered) {
    const yr = entry.dateKey.slice(0, 4);
    const cur = byYear.get(yr) ?? { sum: 0, count: 0 };
    cur.sum += entry.percentage;
    cur.count += 1;
    byYear.set(yr, cur);
  }
  return Array.from(byYear.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([yr, agg]) => {
      const avg = Math.round((agg.sum / agg.count) * 10) / 10;
      return {
        key: yr,
        label: yr,
        value: avg,
        tooltip: `${yr}: ${avg}% avg (${agg.count} ${agg.count === 1 ? 'test' : 'tests'})`,
      };
    });
}

// ============================================================================
// 8-Rank Progression System (6 divided ranks I-III + 2 legendary ranks)
// ============================================================================

export type RankTierId =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'heroic'
  | 'grandmaster'
  | 'apex';

export interface RankMilestone {
  id: string;
  tierId: RankTierId;
  tierIndex: number; // 1..8
  tierName: string;
  division: 'I' | 'II' | 'III' | null;
  displayName: string;
  minXp: number;
  isLegendary: boolean;
  accentColor: string;
  secondaryColor: string;
  subtitle: string;
}

/**
 * Calibrated XP thresholds (~350-365 XP per full 4h study day):
 * - Bronze I -> Silver III: ~30 days @ 6d/wk (~8,000 XP)
 * - Gold I -> Platinum III: ~45 days @ 6d/wk (+13,500 XP -> 21,500 XP)
 * - Diamond I -> Heroic III: ~60 days @ 6d/wk (+18,000 XP -> 39,500 XP)
 * - Grandmaster (Master): ~75 days @ 7d/wk (+27,300 XP -> 66,800 XP)
 * - Apex Legend: ~80 days @ 7d/wk (+29,200 XP -> 96,000 XP)
 */
export const RANK_MILESTONES: RankMilestone[] = [
  { id: 'bronze-1', tierId: 'bronze', tierIndex: 1, tierName: 'Bronze', division: 'I', displayName: 'Bronze I', minXp: 0, isLegendary: false, accentColor: '#9C6B43', secondaryColor: '#C5956B', subtitle: 'First steps' },
  { id: 'bronze-2', tierId: 'bronze', tierIndex: 1, tierName: 'Bronze', division: 'II', displayName: 'Bronze II', minXp: 1100, isLegendary: false, accentColor: '#9C6B43', secondaryColor: '#C5956B', subtitle: 'Building inertia' },
  { id: 'bronze-3', tierId: 'bronze', tierIndex: 1, tierName: 'Bronze', division: 'III', displayName: 'Bronze III', minXp: 2300, isLegendary: false, accentColor: '#9C6B43', secondaryColor: '#C5956B', subtitle: 'Ready to climb' },

  { id: 'silver-1', tierId: 'silver', tierIndex: 2, tierName: 'Silver', division: 'I', displayName: 'Silver I', minXp: 3700, isLegendary: false, accentColor: '#6E7D8C', secondaryColor: '#A4B2C0', subtitle: 'Steady habits' },
  { id: 'silver-2', tierId: 'silver', tierIndex: 2, tierName: 'Silver', division: 'II', displayName: 'Silver II', minXp: 5600, isLegendary: false, accentColor: '#6E7D8C', secondaryColor: '#A4B2C0', subtitle: 'Focused blocks' },
  { id: 'silver-3', tierId: 'silver', tierIndex: 2, tierName: 'Silver', division: 'III', displayName: 'Silver III', minXp: 7800, isLegendary: false, accentColor: '#6E7D8C', secondaryColor: '#A4B2C0', subtitle: '30-day starter milestone' },

  { id: 'gold-1', tierId: 'gold', tierIndex: 3, tierName: 'Gold', division: 'I', displayName: 'Gold I', minXp: 9800, isLegendary: false, accentColor: '#B47B1E', secondaryColor: '#DFAA49', subtitle: 'Disciplined daily focus' },
  { id: 'gold-2', tierId: 'gold', tierIndex: 3, tierName: 'Gold', division: 'II', displayName: 'Gold II', minXp: 11800, isLegendary: false, accentColor: '#B47B1E', secondaryColor: '#DFAA49', subtitle: 'Sharp recall' },
  { id: 'gold-3', tierId: 'gold', tierIndex: 3, tierName: 'Gold', division: 'III', displayName: 'Gold III', minXp: 14000, isLegendary: false, accentColor: '#B47B1E', secondaryColor: '#DFAA49', subtitle: 'Strong foundation' },

  { id: 'platinum-1', tierId: 'platinum', tierIndex: 4, tierName: 'Platinum', division: 'I', displayName: 'Platinum I', minXp: 16300, isLegendary: false, accentColor: '#2E7C84', secondaryColor: '#64B4BC', subtitle: 'Deep analytical focus' },
  { id: 'platinum-2', tierId: 'platinum', tierIndex: 4, tierName: 'Platinum', division: 'II', displayName: 'Platinum II', minXp: 18800, isLegendary: false, accentColor: '#2E7C84', secondaryColor: '#64B4BC', subtitle: 'Urge resistant' },
  { id: 'platinum-3', tierId: 'platinum', tierIndex: 4, tierName: 'Platinum', division: 'III', displayName: 'Platinum III', minXp: 21500, isLegendary: false, accentColor: '#2E7C84', secondaryColor: '#64B4BC', subtitle: '45-day mid milestone' },

  { id: 'diamond-1', tierId: 'diamond', tierIndex: 5, tierName: 'Diamond', division: 'I', displayName: 'Diamond I', minXp: 24500, isLegendary: false, accentColor: '#2B5B84', secondaryColor: '#5B93C2', subtitle: 'High endurance' },
  { id: 'diamond-2', tierId: 'diamond', tierIndex: 5, tierName: 'Diamond', division: 'II', displayName: 'Diamond II', minXp: 27500, isLegendary: false, accentColor: '#2B5B84', secondaryColor: '#5B93C2', subtitle: 'Relentless clarity' },
  { id: 'diamond-3', tierId: 'diamond', tierIndex: 5, tierName: 'Diamond', division: 'III', displayName: 'Diamond III', minXp: 30500, isLegendary: false, accentColor: '#2B5B84', secondaryColor: '#5B93C2', subtitle: 'Near mastery' },

  { id: 'heroic-1', tierId: 'heroic', tierIndex: 6, tierName: 'Heroic', division: 'I', displayName: 'Heroic I', minXp: 33500, isLegendary: false, accentColor: '#A13A3A', secondaryColor: '#D66D6D', subtitle: 'Elite consistency' },
  { id: 'heroic-2', tierId: 'heroic', tierIndex: 6, tierName: 'Heroic', division: 'II', displayName: 'Heroic II', minXp: 36500, isLegendary: false, accentColor: '#A13A3A', secondaryColor: '#D66D6D', subtitle: 'Commanding rank' },
  { id: 'heroic-3', tierId: 'heroic', tierIndex: 6, tierName: 'Heroic', division: 'III', displayName: 'Heroic III', minXp: 39500, isLegendary: false, accentColor: '#A13A3A', secondaryColor: '#D66D6D', subtitle: '60-day gatekeeper' },

  { id: 'grandmaster', tierId: 'grandmaster', tierIndex: 7, tierName: 'Grandmaster', division: null, displayName: 'Grandmaster', minXp: 66800, isLegendary: true, accentColor: '#5E3FA3', secondaryColor: '#D8A348', subtitle: '75-day 7d/wk sovereign grind' },
  { id: 'apex-legend', tierId: 'apex', tierIndex: 8, tierName: 'Apex Legend', division: null, displayName: 'Apex Legend', minXp: 96000, isLegendary: true, accentColor: '#1E293B', secondaryColor: '#E5B454', subtitle: '80-day 7d/wk ultimate pinnacle' },
];

export interface RankTierSummary {
  tierId: RankTierId;
  tierIndex: number;
  tierName: string;
  isLegendary: boolean;
  accentColor: string;
  secondaryColor: string;
  subtitle: string;
  paceLabel: string;
  milestones: RankMilestone[];
  minXp: number;
}

const TIER_PACE_LABELS: Record<RankTierId, string> = {
  bronze: 'Easy · ~30d stage (6d/wk)',
  silver: 'Easy · Bronze→Silver III ~30d',
  gold: 'Normal · ~45d stage (6d/wk)',
  platinum: 'Normal · Gold→Plat III ~45d',
  diamond: 'Hard · ~60d stage (6d/wk)',
  heroic: 'Hard · Diamond→Heroic III ~60d',
  grandmaster: 'Legendary · ~75d @ 7d/wk',
  apex: 'Legendary · ~80d @ 7d/wk',
};

export const RANK_TIERS: RankTierSummary[] = (
  ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'heroic', 'grandmaster', 'apex'] as RankTierId[]
).map((tierId) => {
  const milestones = RANK_MILESTONES.filter((m) => m.tierId === tierId);
  const first = milestones[0];
  return {
    tierId,
    tierIndex: first.tierIndex,
    tierName: first.tierName,
    isLegendary: first.isLegendary,
    accentColor: first.accentColor,
    secondaryColor: first.secondaryColor,
    subtitle: first.subtitle,
    paceLabel: TIER_PACE_LABELS[tierId],
    milestones,
    minXp: first.minXp,
  };
});

export interface RankSummary {
  currentRank: RankMilestone;
  nextRank: RankMilestone | null;
  xpIntoRank: number;
  xpToNextRank: number;
  progressPercent: number;
}

export function computeRankSummary(totalXp: number): RankSummary {
  let currentIndex = 0;
  for (let i = 0; i < RANK_MILESTONES.length; i += 1) {
    if (totalXp >= RANK_MILESTONES[i].minXp) {
      currentIndex = i;
    }
  }
  const currentRank = RANK_MILESTONES[currentIndex];
  const nextRank =
    currentIndex < RANK_MILESTONES.length - 1
      ? RANK_MILESTONES[currentIndex + 1]
      : null;

  const xpIntoRank = Math.max(0, totalXp - currentRank.minXp);
  const xpSpan = nextRank ? Math.max(1, nextRank.minXp - currentRank.minXp) : 1;
  const xpToNextRank = nextRank ? Math.max(0, nextRank.minXp - totalXp) : 0;
  const progressPercent = nextRank
    ? Math.min(100, Math.round((xpIntoRank / xpSpan) * 100))
    : 100;

  return {
    currentRank,
    nextRank,
    xpIntoRank,
    xpToNextRank,
    progressPercent,
  };
}

// ============================================================================
// Evolving 🔥 Streak Visual Tiers (dopamine escalation with sustained days)
// ============================================================================

export interface StreakVisualTier {
  label: string;
  tierIndex: number;
  color: string;
  tintBg: string;
  borderColor: string;
}

export function getStreakVisualTier(currentStreak: number): StreakVisualTier {
  if (currentStreak >= 60) {
    return {
      label: 'Apex Inferno',
      tierIndex: 5,
      color: '#B83333',
      tintBg: 'rgba(184, 51, 51, 0.14)',
      borderColor: '#C78A24',
    };
  }
  if (currentStreak >= 30) {
    return {
      label: 'Violet Mastery',
      tierIndex: 4,
      color: '#6E46B8',
      tintBg: 'rgba(110, 70, 184, 0.12)',
      borderColor: '#6E46B8',
    };
  }
  if (currentStreak >= 14) {
    return {
      label: 'Cobalt Blaze',
      tierIndex: 3,
      color: 'var(--primary)',
      tintBg: 'var(--primary-tint)',
      borderColor: 'var(--primary)',
    };
  }
  if (currentStreak >= 7) {
    return {
      label: 'Sage Flame',
      tierIndex: 2,
      color: 'var(--success)',
      tintBg: 'var(--success-tint)',
      borderColor: 'var(--success)',
    };
  }
  if (currentStreak >= 1) {
    return {
      label: 'Ember Spark',
      tierIndex: 1,
      color: 'var(--warning)',
      tintBg: 'var(--warning-tint)',
      borderColor: 'var(--warning)',
    };
  }
  return {
    label: 'Unlit',
    tierIndex: 0,
    color: 'var(--muted)',
    tintBg: 'var(--surface-subtle)',
    borderColor: 'var(--border)',
  };
}

// ============================================================================
// Festival Calendar (2d per festival) & Monthly Leave Allowance (2 leaves/mo)
// ============================================================================

export const MONTHLY_LEAVE_ALLOWANCE = 2;
export const FESTIVAL_LEAVE_DAYS = 2;

export interface FestivalEvent {
  id: string;
  name: string;
  dateKey: string; // Primary local YYYY-MM-DD
  days: number; // Fixed 2 days per festival
  isHuge: boolean;
}

const MAJOR_FESTIVALS: FestivalEvent[] = [
  // 2025
  { id: '2025-pongal', name: 'Makar Sankranti / Pongal', dateKey: '2025-01-14', days: 2, isHuge: false },
  { id: '2025-holi', name: 'Holi', dateKey: '2025-03-14', days: 2, isHuge: false },
  { id: '2025-ugadi', name: 'Ugadi / Eid', dateKey: '2025-03-30', days: 2, isHuge: false },
  { id: '2025-indep', name: 'Independence Day', dateKey: '2025-08-15', days: 2, isHuge: false },
  { id: '2025-ganesh', name: 'Ganesh Chaturthi', dateKey: '2025-08-27', days: 2, isHuge: false },
  { id: '2025-dussehra', name: 'Dussehra', dateKey: '2025-10-02', days: 2, isHuge: false },
  { id: '2025-diwali', name: 'Diwali', dateKey: '2025-10-20', days: 2, isHuge: false },
  { id: '2025-xmas', name: 'Christmas', dateKey: '2025-12-25', days: 2, isHuge: false },

  // 2026
  { id: '2026-sankranti', name: 'Makar Sankranti / Pongal', dateKey: '2026-01-14', days: 2, isHuge: false },
  { id: '2026-republic', name: 'Republic Day', dateKey: '2026-01-26', days: 2, isHuge: false },
  { id: '2026-shivaratri', name: 'Maha Shivaratri', dateKey: '2026-02-15', days: 2, isHuge: false },
  { id: '2026-holi', name: 'Holi', dateKey: '2026-03-04', days: 2, isHuge: false },
  { id: '2026-ugadi', name: 'Ugadi / Eid-ul-Fitr', dateKey: '2026-03-19', days: 2, isHuge: false },
  { id: '2026-ambedkar', name: 'Ambedkar Jayanti', dateKey: '2026-04-14', days: 2, isHuge: false },
  { id: '2026-buddha', name: 'Buddha Purnima', dateKey: '2026-05-01', days: 2, isHuge: false },
  { id: '2026-eid', name: 'Eid al-Adha', dateKey: '2026-05-27', days: 2, isHuge: false },
  { id: '2026-muharram', name: 'Muharram', dateKey: '2026-06-26', days: 2, isHuge: false },
  { id: '2026-gurupurnima', name: 'Guru Purnima', dateKey: '2026-07-29', days: 2, isHuge: false },
  { id: '2026-indep', name: 'Independence Day', dateKey: '2026-08-15', days: 2, isHuge: false },
  { id: '2026-rakhi', name: 'Raksha Bandhan', dateKey: '2026-08-28', days: 2, isHuge: false },
  { id: '2026-janmashtami', name: 'Janmashtami', dateKey: '2026-09-04', days: 2, isHuge: false },
  { id: '2026-ganesh', name: 'Ganesh Chaturthi', dateKey: '2026-09-14', days: 2, isHuge: false },
  { id: '2026-gandhi', name: 'Gandhi Jayanti', dateKey: '2026-10-02', days: 2, isHuge: false },
  { id: '2026-dussehra', name: 'Dussehra', dateKey: '2026-10-20', days: 2, isHuge: false },
  { id: '2026-diwali', name: 'Diwali', dateKey: '2026-11-08', days: 2, isHuge: false },
  { id: '2026-nanak', name: 'Guru Nanak Jayanti', dateKey: '2026-11-24', days: 2, isHuge: false },
  { id: '2026-xmas', name: 'Christmas', dateKey: '2026-12-25', days: 2, isHuge: false },

  // 2027
  { id: '2027-sankranti', name: 'Makar Sankranti / Pongal', dateKey: '2027-01-14', days: 2, isHuge: false },
  { id: '2027-republic', name: 'Republic Day', dateKey: '2027-01-26', days: 2, isHuge: false },
  { id: '2027-shivaratri', name: 'Maha Shivaratri', dateKey: '2027-03-06', days: 2, isHuge: false },
  { id: '2027-holi', name: 'Holi', dateKey: '2027-03-22', days: 2, isHuge: false },
  { id: '2027-ugadi', name: 'Ugadi / Gudi Padwa', dateKey: '2027-04-07', days: 2, isHuge: false },
  { id: '2027-eid', name: 'Eid al-Adha', dateKey: '2027-05-17', days: 2, isHuge: false },
  { id: '2027-indep', name: 'Independence Day', dateKey: '2027-08-15', days: 2, isHuge: false },
  { id: '2027-rakhi', name: 'Raksha Bandhan', dateKey: '2027-08-17', days: 2, isHuge: false },
  { id: '2027-ganesh', name: 'Ganesh Chaturthi', dateKey: '2027-09-04', days: 2, isHuge: false },
  { id: '2027-dussehra', name: 'Dussehra', dateKey: '2027-10-09', days: 2, isHuge: false },
  { id: '2027-diwali', name: 'Diwali', dateKey: '2027-10-28', days: 2, isHuge: false },
  { id: '2027-xmas', name: 'Christmas', dateKey: '2027-12-25', days: 2, isHuge: false },

  // 2028
  { id: '2028-sankranti', name: 'Makar Sankranti / Pongal', dateKey: '2028-01-14', days: 2, isHuge: false },
  { id: '2028-holi', name: 'Holi', dateKey: '2028-03-11', days: 2, isHuge: false },
  { id: '2028-indep', name: 'Independence Day', dateKey: '2028-08-15', days: 2, isHuge: false },
  { id: '2028-dussehra', name: 'Dussehra', dateKey: '2028-09-28', days: 2, isHuge: false },
  { id: '2028-diwali', name: 'Diwali', dateKey: '2028-10-17', days: 2, isHuge: false },
  { id: '2028-xmas', name: 'Christmas', dateKey: '2028-12-25', days: 2, isHuge: false },
];

export function getFestivalsForMonth(
  year: number,
  monthIndex: number
): FestivalEvent[] {
  const ym = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const matched = MAJOR_FESTIVALS.filter((f) => f.dateKey.startsWith(ym));
  if (matched.length > 0) return matched;

  // Fallback for unlisted future/past years
  if (monthIndex === 9) {
    return [
      {
        id: `${year}-diwali`,
        name: 'Diwali',
        dateKey: `${ym}-20`,
        days: FESTIVAL_LEAVE_DAYS,
        isHuge: false,
      },
    ];
  }
  if (monthIndex === 11) {
    return [
      {
        id: `${year}-xmas`,
        name: 'Christmas',
        dateKey: `${ym}-25`,
        days: FESTIVAL_LEAVE_DAYS,
        isHuge: false,
      },
    ];
  }
  if (monthIndex === 0) {
    return [
      {
        id: `${year}-sankranti`,
        name: 'Makar Sankranti',
        dateKey: `${ym}-14`,
        days: FESTIVAL_LEAVE_DAYS,
        isHuge: false,
      },
    ];
  }
  return [];
}

export function getMonthFestivalDays(year: number, monthIndex: number): number {
  return getFestivalsForMonth(year, monthIndex).reduce(
    (sum, f) => sum + f.days,
    0
  );
}

export interface LeaveBankSummary {
  monthlyLeaveAllowance: number;
  monthlyEarnedSoFar: number;
  festivalEarnedSoFar: number;
  festivalsThisMonth: FestivalEvent[];
  festivalDaysThisMonth: number;
  usedOrScheduledDays: number;
  bankedLeaveDays: number;
  scheduledPreLeaveDates: string[];
  canTakeLeaveToday: boolean;
  isRestingToday: boolean;
}

export function computeLeaveBankSummary(
  state: GrowState,
  todayKey: string
): LeaveBankSummary {
  const todayDate = parseLocalDateKey(todayKey);
  const currentMonthStart = `${todayKey.slice(0, 7)}-01`;

  // Find earliest tracked activity date (fallback to 1st of current month)
  let earliestKey = currentMonthStart;
  for (const s of state.sessions) {
    if (s.dateKey < earliestKey) earliestKey = s.dateKey;
  }
  for (const f of state.freezeDates) {
    if (f < earliestKey) earliestKey = f;
  }

  // Clamp tracking window to max 12 months back to avoid absurd numbers on bad dates
  const minWindow = getLocalDateKey(
    new Date(todayDate.getFullYear(), todayDate.getMonth() - 11, 1)
  );
  if (earliestKey < minWindow) earliestKey = minWindow;

  // Sum 2 leaves/month + 2 days/festival from earliest month through current month
  const startDate = parseLocalDateKey(earliestKey);
  let mYear = startDate.getFullYear();
  let mIdx = startDate.getMonth();
  let monthCount = 0;
  let festivalEarnedSoFar = 0;
  let safety = 0;
  while (
    (mYear < todayDate.getFullYear() ||
      (mYear === todayDate.getFullYear() && mIdx <= todayDate.getMonth())) &&
    safety < 24
  ) {
    monthCount += 1;
    festivalEarnedSoFar += getMonthFestivalDays(mYear, mIdx);
    mIdx += 1;
    if (mIdx > 11) {
      mIdx = 0;
      mYear += 1;
    }
    safety += 1;
  }

  const monthlyLeaveAllowance = MONTHLY_LEAVE_ALLOWANCE;
  const monthlyEarnedSoFar = monthCount * monthlyLeaveAllowance;

  const festivalsThisMonth = getFestivalsForMonth(
    todayDate.getFullYear(),
    todayDate.getMonth()
  );
  const festivalDaysThisMonth = festivalsThisMonth.reduce(
    (sum, f) => sum + f.days,
    0
  );

  const uniqueFreeze = Array.from(new Set(state.freezeDates)).sort();
  const usedOrScheduledDays = uniqueFreeze.length;
  const totalEarned = monthlyEarnedSoFar + festivalEarnedSoFar;
  const bankedLeaveDays = Math.max(0, totalEarned - usedOrScheduledDays);

  const scheduledPreLeaveDates = uniqueFreeze.filter((d) => d > todayKey);
  const isRestingToday = uniqueFreeze.includes(todayKey);
  const canTakeLeaveToday = !isRestingToday && bankedLeaveDays > 0;

  return {
    monthlyLeaveAllowance,
    monthlyEarnedSoFar,
    festivalEarnedSoFar,
    festivalsThisMonth,
    festivalDaysThisMonth,
    usedOrScheduledDays,
    bankedLeaveDays,
    scheduledPreLeaveDates,
    canTakeLeaveToday,
    isRestingToday,
  };
}

export const RECOVERY_CYCLE_WORK_DAYS = 5;

export interface RecoveryCycleSummary {
  activeDaysSinceRest: number; // 0..5
  daysUntilEarnedRest: number;
  earnedRestUnlocked: boolean;
  isRestingToday: boolean;
}

export function computeRecoveryCycle(
  aggregates: Map<string, DayAggregate>,
  todayKey: string
): RecoveryCycleSummary {
  const todayAgg = getDayAggregate(aggregates, todayKey);
  const isRestingToday = todayAgg.status === 'freeze';

  let activeCount = 0;
  let cursor =
    todayAgg.status === 'full' || todayAgg.status === 'minimum'
      ? todayKey
      : addDays(todayKey, -1);

  while (activeCount < 60) {
    const status = getDayAggregate(aggregates, cursor).status;
    if (status === 'full' || status === 'minimum') {
      activeCount += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  const activeDaysSinceRest =
    activeCount === 0
      ? 0
      : activeCount % RECOVERY_CYCLE_WORK_DAYS === 0 &&
          todayAgg.status === 'none'
        ? RECOVERY_CYCLE_WORK_DAYS
        : activeCount % RECOVERY_CYCLE_WORK_DAYS;

  const earnedRestUnlocked =
    !isRestingToday &&
    todayAgg.status === 'none' &&
    activeCount >= RECOVERY_CYCLE_WORK_DAYS &&
    activeCount % RECOVERY_CYCLE_WORK_DAYS === 0;

  const daysUntilEarnedRest = earnedRestUnlocked
    ? 0
    : RECOVERY_CYCLE_WORK_DAYS - activeDaysSinceRest;

  return {
    activeDaysSinceRest,
    daysUntilEarnedRest,
    earnedRestUnlocked,
    isRestingToday,
  };
}

export function hasUnresolvedSlipToday(
  urgeEvents: UrgeEvent[],
  sessions: StudySession[],
  todayKey: string
): boolean {
  const latestSlip = urgeEvents
    .filter((u) => u.dateKey === todayKey && u.outcome === 'slipped')
    .sort((a, b) => b.timestamp - a.timestamp)[0];
  if (!latestSlip) return false;

  const latestSessionAfterSlip = sessions.some(
    (s) => s.dateKey === todayKey && s.endedAt > latestSlip.timestamp
  );
  return !latestSessionAfterSlip;
}



