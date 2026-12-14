import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  computeDailyGoalLossAversionXp,
  formatHourWindow,
  formatMinutes,
  formatReadableDate,
  formatShortDay,
  formatTimeOfDay,
  getDayAggregate,
  getDayStatusLabel,
  getGreeting,
  getStreakVisualTier,
  getWeekDateKeys,
  getWeekStartKey,
  isApproachingPeakUrgeHour,
  isChainQualifiedStatus,
  QUALITY_LABELS,
  QUALITY_ORDER,
  TRACK_MAP,
  TRACKS,
  URGE_TRIGGER_MAP,
  XP_PER_DAILY_GOAL,
  type DayAggregate,
  type LeaveBankSummary,
  type MonthlyConsistencySummary,
  type RankSummary,
  type RecoveryCycleSummary,
  type StreakSummary,
  type UrgeInsightsSummary,
  type XpSummary,
} from '../domain/studyLogic';
import type {
  DailyGoal,
  FocusQuality,
  GoalSettings,
  StudySession,
  Subject,
  TrackId,
} from '../domain/types';

interface TodayViewProps {
  todayKey: string;
  tomorrowKey: string;
  todayAggregate: DayAggregate;
  aggregates: Map<string, DayAggregate>;
  goals: DailyGoal[];
  tomorrowGoals: DailyGoal[];
  sessions: StudySession[];
  subjects: Subject[];
  settings: GoalSettings;
  streak: StreakSummary;
  recoveryCycle: RecoveryCycleSummary;
  leaveBank: LeaveBankSummary;
  slipBackupActive: boolean;
  monthlyConsistency: MonthlyConsistencySummary;
  urgeInsights: UrgeInsightsSummary;
  xp: XpSummary;
  rank: RankSummary;
  selectedTrack: TrackId;
  selectedSubjectId: string;
  microGoal: string;
  timerActive: boolean;
  onChangeTrack: (track: TrackId) => void;
  onChangeSubject: (subjectId: string) => void;
  onChangeMicroGoal: (value: string) => void;
  onStartSession: () => void;
  onStartBounceBack: () => void;
  onOpenUrgeShield: () => void;
  onOpenManualLog: () => void;
  onToggleGoal: (goalId: string) => void;
  onUpdateGoal: (goalId: string, title: string, track: TrackId) => void;
  onUpdateTomorrowGoal: (goalId: string, title: string, track: TrackId) => void;
  onCycleSessionQuality: (sessionId: string, nextQuality: FocusQuality) => void;
  onDeleteSession: (sessionId: string) => void;
  onUseRestDay: () => void;
  onAddCustomGoal?: (title: string, track: TrackId, replaceIndex?: number) => void;
  onRemoveGoal?: (goalId: string) => void;
  onResetGoals?: () => void;
}

export function TodayView({
  todayKey,
  tomorrowKey,
  todayAggregate,
  aggregates,
  goals,
  tomorrowGoals,
  sessions,
  subjects,
  settings,
  streak,
  recoveryCycle,
  leaveBank,
  slipBackupActive,
  monthlyConsistency,
  urgeInsights,
  xp,
  rank,
  selectedTrack,
  selectedSubjectId,
  microGoal,
  timerActive,
  onChangeTrack,
  onChangeSubject,
  onChangeMicroGoal,
  onStartSession,
  onStartBounceBack,
  onOpenUrgeShield,
  onOpenManualLog,
  onToggleGoal,
  onUpdateGoal,
  onUpdateTomorrowGoal,
  onCycleSessionQuality,
  onDeleteSession,
  onUseRestDay,
  onAddCustomGoal,
  onRemoveGoal,
  onResetGoals,
}: TodayViewProps) {
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTrack, setEditTrack] = useState<TrackId>('pu1');
  const [editingTmrId, setEditingTmrId] = useState<string | null>(null);
  const [tmrTitle, setTmrTitle] = useState('');
  const [tmrTrack, setTmrTrack] = useState<TrackId>('pu1');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customTrack, setCustomTrack] = useState<TrackId>('pu1');
  const [customPlacementMode, setCustomPlacementMode] = useState<'bonus' | 'replace'>('bonus');
  const [replaceGoalIndex, setReplaceGoalIndex] = useState<number>(0);
  const streakTier = getStreakVisualTier(streak.currentStreak);

  const trackSubjects = subjects.filter(
    (s) => s.track === selectedTrack && !s.archived
  );
  const completedCount = goals.filter((g) => g.completed).length;
  const todayGoalXp = computeDailyGoalLossAversionXp(
    completedCount,
    recoveryCycle.isRestingToday
  );

  // 3-Color Psychological Goal State:
  // 0 completed -> urgent brick/rose ("Start with at least one")
  // middle (1..n-1) -> warm amber ("Momentum started, finish the rest")
  // all completed -> restorative sage green ("Clean dopamine reward")
  const goalStage =
    completedCount === 0
      ? {
          accentColor: 'var(--danger)',
          tintBg: 'var(--danger-tint)',
          borderColor: 'var(--danger)',
          message: `0 of ${goals.length} — Do at least one goal`,
        }
      : completedCount < goals.length
        ? {
            accentColor: 'var(--warning)',
            tintBg: 'var(--warning-tint)',
            borderColor: 'var(--warning)',
            message: `${completedCount} of ${goals.length} — Keep going to finish`,
          }
        : {
            accentColor: 'var(--success)',
            tintBg: 'var(--success-tint)',
            borderColor: 'var(--success)',
            message: `${goals.length} of ${goals.length} — All goals cleared`,
          };

  const targetProgress = Math.min(
    1,
    settings.dailyTargetMinutes > 0
      ? todayAggregate.totalMinutes / settings.dailyTargetMinutes
      : 0
  );
  const minMarkerPercent = Math.min(
    96,
    settings.dailyTargetMinutes > 0
      ? Math.round(
          (settings.minimumViableMinutes / settings.dailyTargetMinutes) * 100
        )
      : 15
  );

  const weekKeys = getWeekDateKeys(getWeekStartKey(todayKey));
  const nearPeakUrge = isApproachingPeakUrgeHour(urgeInsights);

  const beginEdit = (goal: DailyGoal) => {
    setEditingGoalId(goal.id);
    setEditTitle(goal.title);
    setEditTrack(goal.track);
  };

  const saveEdit = (e: FormEvent, goalId: string) => {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    onUpdateGoal(goalId, trimmed.slice(0, 120), editTrack);
    setEditingGoalId(null);
  };

  const nextQualityFor = (current: FocusQuality): FocusQuality => {
    const idx = QUALITY_ORDER.indexOf(current);
    return QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
  };

  const beginTmrEdit = (goal: DailyGoal) => {
    setEditingTmrId(goal.id);
    setTmrTitle(goal.title);
    setTmrTrack(goal.track);
  };

  const saveTmrEdit = (e: FormEvent, goalId: string) => {
    e.preventDefault();
    const trimmed = tmrTitle.trim();
    if (!trimmed) return;
    onUpdateTomorrowGoal(goalId, trimmed.slice(0, 120), tmrTrack);
    setEditingTmrId(null);
  };

  return (
    <div className="space-y-8">
      {/* Proactive time-aware / slip backup / guilt-free recovery / never-miss-twice alerts */}
      {(nearPeakUrge ||
        streak.neverMissTwiceAtRisk ||
        slipBackupActive ||
        recoveryCycle.earnedRestUnlocked ||
        recoveryCycle.isRestingToday) && (
        <div className="space-y-2.5">
          {slipBackupActive && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[var(--warning)]/45 bg-[var(--warning-tint)] px-5 py-3 text-xs">
              <span className="flex items-center gap-2 text-[var(--ink)]">
                <RotateCcw
                  className="h-4 w-4 shrink-0 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <span>
                  Slip backup ready — one slip never erases today. Start a quick
                  5-minute Ignition block to restore momentum cleanly.
                </span>
              </span>
              <button
                type="button"
                onClick={onStartBounceBack}
                className="self-start sm:self-auto font-semibold text-[var(--primary)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Start 5m Reset
              </button>
            </div>
          )}

          {recoveryCycle.earnedRestUnlocked && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[var(--success)]/45 bg-[var(--success-tint)] px-5 py-3 text-xs">
              <span className="flex items-center gap-2 text-[var(--ink)]">
                <Sparkles
                  className="h-4 w-4 shrink-0 text-[var(--success)]"
                  aria-hidden="true"
                />
                <span>
                  5 active study days complete! Guilt-free recovery rest is
                  unlocked ({leaveBank.bankedLeaveDays}d in your Leave Bank) so
                  your memory consolidates without breaking your streak.
                </span>
              </span>
              <button
                type="button"
                onClick={onUseRestDay}
                className="self-start sm:self-auto font-semibold text-[var(--success)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Take Guilt-Free Rest
              </button>
            </div>
          )}

          {recoveryCycle.isRestingToday && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--success)]/40 bg-[var(--success-tint)] px-5 py-3 text-xs text-[var(--ink)]">
              <Sparkles
                className="h-4 w-4 shrink-0 text-[var(--success)]"
                aria-hidden="true"
              />
              <span>
                Guilt-free recovery day active — your streak chain is safely
                protected while your brain consolidates learning.
              </span>
            </div>
          )}

          {streak.neverMissTwiceAtRisk && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[var(--warning)]/45 bg-[var(--warning-tint)] px-5 py-3 text-xs">
              <span className="flex items-center gap-2 text-[var(--ink)]">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <span>
                  Yesterday was missed. Never miss twice — log{' '}
                  <span className="font-mono-tabular font-semibold">
                    {formatMinutes(settings.minimumViableMinutes)}
                  </span>{' '}
                  today to keep consistency strong.
                </span>
              </span>
              {(leaveBank.canTakeLeaveToday || streak.canUseRestDayToday) && (
                <button
                  type="button"
                  onClick={onUseRestDay}
                  className="self-start sm:self-auto font-semibold text-[var(--warning)] hover:underline whitespace-nowrap cursor-pointer"
                >
                  {leaveBank.canTakeLeaveToday ? 'Use banked leave (-1d)' : 'Use rest day'}
                </button>
              )}
            </div>
          )}

          {nearPeakUrge && urgeInsights.peakHour !== null && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-tint)] px-5 py-3 text-xs">
              <span className="flex items-center gap-2 text-[var(--ink)]">
                <Shield
                  className="h-4 w-4 shrink-0 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <span>
                  Heads up: your urges usually peak around{' '}
                  <span className="font-mono-tabular font-semibold">
                    {formatHourWindow(urgeInsights.peakHour)}
                  </span>
                  {urgeInsights.topTrigger
                    ? ` (${URGE_TRIGGER_MAP[urgeInsights.topTrigger].toLowerCase()})`
                    : ''}
                  .
                </span>
              </span>
              <button
                type="button"
                onClick={onOpenUrgeShield}
                className="self-start sm:self-auto font-semibold text-[var(--primary)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Open Urge Shield
              </button>
            </div>
          )}
        </div>
      )}

      {/* Primary focal anchor: Greeting + Quick Start Session + Urge Shield */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink)]">
              {getGreeting()}. Pick one thing to focus on.
            </h1>
            <p className="text-sm text-[var(--muted)]">
              {getDayStatusLabel(todayAggregate.status)}
              <span aria-hidden="true"> · </span>
              <span className="font-mono-tabular">
                {formatMinutes(todayAggregate.totalMinutes)}
              </span>{' '}
              of{' '}
              <span className="font-mono-tabular">
                {formatMinutes(settings.dailyTargetMinutes)}
              </span>{' '}
              daily target
              <span aria-hidden="true"> · </span>
              <span className="font-mono-tabular">
                {xp.todayXp >= 0 ? `+${xp.todayXp}` : xp.todayXp} XP
              </span>{' '}
              today
              <span aria-hidden="true"> · </span>
              <span
                className={`font-mono-tabular ${
                  xp.todayPendingGoalXp < 0 ? 'text-[var(--danger)]' : ''
                }`}
              >
                {xp.todayPendingGoalXp >= 0
                  ? `+${xp.todayPendingGoalXp}`
                  : xp.todayPendingGoalXp}{' '}
                XP goals tomorrow
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenManualLog}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 text-sm font-medium text-[var(--primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Log past session
          </button>
        </div>

        {/* Track picker + subject + optional 1-line micro-goal */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4 space-y-1.5">
            <span className="block text-xs font-medium text-[var(--muted)]">
              Study track
            </span>
            <div
              role="group"
              aria-label="Choose study track"
              className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--surface-subtle)]"
            >
              {TRACKS.map((track) => {
                const active = selectedTrack === track.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onChangeTrack(track.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
                    }`}
                  >
                    {track.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <label
              htmlFor="today-subject"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Subject
            </label>
            <select
              id="today-subject"
              value={selectedSubjectId}
              onChange={(e) => onChangeSubject(e.target.value)}
              className="w-full h-[42px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            >
              {trackSubjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-5 space-y-1.5">
            <label
              htmlFor="today-micro-goal"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Small goal for this block (optional)
            </label>
            <input
              id="today-micro-goal"
              type="text"
              maxLength={100}
              value={microGoal}
              onChange={(e) => onChangeMicroGoal(e.target.value)}
              placeholder="e.g. Solve 5 Kinematics PYQs"
              className="w-full h-[42px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
            />
          </div>
        </div>

        {/* Large Start Session CTA + One-Tap Urge Shield */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartSession}
              className="inline-flex items-center justify-center gap-2.5 h-12 px-8 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-base font-semibold hover:bg-[var(--primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              {timerActive ? 'Return to Session' : 'Start Session'}
            </button>

            <button
              type="button"
              onClick={onOpenUrgeShield}
              className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield
                className="h-4 w-4 text-[var(--primary)]"
                aria-hidden="true"
              />
              I Feel an Urge
            </button>
          </div>

          <p className="text-xs text-[var(--muted)]">
            {TRACK_MAP[selectedTrack].label}
            <span aria-hidden="true"> · </span>
            {urgeInsights.total > 0 ? (
              <span className="font-mono-tabular">
                {urgeInsights.resistanceRate}% urges resisted
              </span>
            ) : (
              TRACK_MAP[selectedTrack].description
            )}
          </p>
        </div>

        {/* Goal-gradient progress track */}
        <div className="space-y-2 pt-4 border-t border-[var(--border)]">
          <div className="relative h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
            <div
              className="h-full origin-left transition-transform duration-200"
              style={{
                transform: `scaleX(${targetProgress})`,
                backgroundColor:
                  todayAggregate.status === 'full'
                    ? 'var(--success)'
                    : 'var(--primary)',
              }}
            />
            {settings.minimumViableMinutes < settings.dailyTargetMinutes && (
              <span
                title={`Minimum viable day: ${formatMinutes(settings.minimumViableMinutes)}`}
                className="absolute top-0 bottom-0 w-0.5 bg-[var(--ink)]/35"
                style={{ left: `${minMarkerPercent}%` }}
                aria-hidden="true"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <span>
              Minimum day:{' '}
              <span className="font-mono-tabular">
                {formatMinutes(settings.minimumViableMinutes)}
              </span>{' '}
              (keeps chain intact)
            </span>
            <span>
              Full target:{' '}
              <span className="font-mono-tabular">
                {formatMinutes(settings.dailyTargetMinutes)}
              </span>{' '}
              (+50 XP bonus)
            </span>
          </div>
        </div>
      </section>

      {/* Quiet inline metric strip */}
      <section
        aria-label="Today summary"
        className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">Focused today</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--ink)]">
            {formatMinutes(todayAggregate.totalMinutes)}
          </p>
          <p className="text-xs text-[var(--muted-soft)]">
            {todayAggregate.sessionCount}{' '}
            {todayAggregate.sessionCount === 1 ? 'session' : 'sessions'} logged
          </p>
        </div>

        <div className="px-6 py-5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--muted)]">
              Chain &amp; streak
            </p>
            {(leaveBank.canTakeLeaveToday || recoveryCycle.earnedRestUnlocked) && (
              <button
                type="button"
                onClick={onUseRestDay}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--warning)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                {recoveryCycle.earnedRestUnlocked ? 'Guilt-free rest' : 'Use leave (-1d)'}
              </button>
            )}
          </div>
          <p
            className="font-mono-tabular text-2xl font-bold flex items-center gap-1.5"
            style={{ color: streakTier.color }}
          >
            <span aria-hidden="true">🔥</span>
            <span>{streak.currentStreak}</span>
            <span className="text-sm font-normal text-[var(--muted)]">
              {streak.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="text-xs text-[var(--muted-soft)]">
            <span className="font-medium" style={{ color: streakTier.color }}>
              {streakTier.label}
            </span>
            <span aria-hidden="true"> · </span>
            <span>
              {recoveryCycle.isRestingToday
                ? 'Rest day active'
                : `${recoveryCycle.activeDaysSinceRest}/5 to rest`}
            </span>
            <span aria-hidden="true"> · </span>
            <span>Month {monthlyConsistency.percentage}%</span>
          </p>
        </div>

        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">
            Rank &amp; level
          </p>
          <p className="font-display text-2xl font-semibold text-[var(--ink)]">
            {rank.currentRank.displayName}
          </p>
          <p className="text-xs text-[var(--muted-soft)]">
            <span className="font-mono-tabular">Lv.{xp.level}</span>
            <span aria-hidden="true"> · </span>
            <span
              className={`font-mono-tabular ${
                xp.totalXp < 0 ? 'font-semibold text-[var(--danger)]' : ''
              }`}
            >
              {xp.totalXp.toLocaleString()} XP
            </span>
            {xp.missedPenaltyDays > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-tabular text-[var(--danger)]">
                  -{xp.totalGoalPenaltyXp.toLocaleString()} XP penalties
                </span>
              </>
            )}
            {rank.nextRank && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-tabular">
                  {rank.xpToNextRank.toLocaleString()} XP to {rank.nextRank.displayName}
                </span>
              </>
            )}
          </p>
        </div>
      </section>

      {/* Main 2-column content: 3-Color Daily Goals + Don't Break the Chain Week Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* 3 Daily Goal Checkboxes with 3-stage color psychology */}
        <section
          className="lg:col-span-7 rounded-xl border bg-[var(--surface)] overflow-hidden transition-colors duration-200"
          style={{ borderColor: goalStage.borderColor }}
        >
          <div
            className="px-6 py-4 border-b border-[var(--border)] space-y-3"
            style={{ backgroundColor: goalStage.tintBg }}
          >
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                Daily goals
              </h2>
              <span
                className="font-mono-tabular text-xs font-semibold whitespace-nowrap shrink-0"
                style={{ color: goalStage.accentColor }}
              >
                {goalStage.message}
              </span>
            </div>

            {/* Loss Aversion live preview + next-day settlement note */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className="font-mono-tabular font-semibold"
                style={{
                  color:
                    todayGoalXp.netXp < 0
                      ? 'var(--danger)'
                      : todayGoalXp.netXp > 0
                        ? 'var(--success)'
                        : 'var(--muted)',
                }}
              >
                {recoveryCycle.isRestingToday
                  ? 'Leave/Rest day · 0 XP penalty'
                  : completedCount === 0
                    ? '-30 XP penalty if skipped'
                    : todayGoalXp.bonus4thXp > 0
                      ? `+${todayGoalXp.earnedXp} earned + ${todayGoalXp.bonus4thXp} bonus = +${todayGoalXp.netXp} XP`
                      : `+${todayGoalXp.earnedXp} earned − ${todayGoalXp.penaltyXp} penalty = +${todayGoalXp.netXp} XP`}
              </span>
              <span className="text-[11px] text-[var(--muted)]">
                Settles into Total XP tomorrow
              </span>
            </div>

            {/* Dynamic visual goal meter */}
            <div
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${Math.max(goals.length, 3)}, minmax(0, 1fr))`,
              }}
              aria-hidden="true"
            >
              {goals.map((g, idx) => {
                const filled = idx < completedCount;
                return (
                  <div
                    key={g.id}
                    className="h-1.5 rounded-full transition-colors duration-200"
                    style={{
                      backgroundColor: filled
                        ? goalStage.accentColor
                        : 'var(--border)',
                    }}
                  />
                );
              })}
            </div>
          </div>

          <ul className="divide-y divide-[var(--border)]">
            {goals.map((goal, idx) => {
              const isEditing = editingGoalId === goal.id;
              const isCustom = idx >= 3 || goal.id.includes('custom');
              return (
                <li key={goal.id} className="px-6 py-4">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => saveEdit(e, goal.id)}
                      className="space-y-3"
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        maxLength={120}
                        autoFocus
                        aria-label={`Edit daily goal ${goal.slot}`}
                        className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={editTrack}
                          onChange={(e) => setEditTrack(e.target.value as TrackId)}
                          aria-label="Goal track"
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                        >
                          {TRACKS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingGoalId(null)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-3.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-medium hover:bg-[var(--primary-hover)] cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-start gap-3.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={goal.completed}
                        aria-label={goal.title}
                        onClick={() => onToggleGoal(goal.id)}
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border cursor-pointer transition-transform duration-150 active:scale-95"
                        style={{
                          backgroundColor: goal.completed
                            ? goalStage.accentColor
                            : 'var(--surface)',
                          borderColor: goal.completed
                            ? goalStage.accentColor
                            : 'var(--border-strong)',
                          color: goal.completed ? '#ffffff' : 'transparent',
                        }}
                      >
                        {goal.completed && (
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onToggleGoal(goal.id)}
                            className={`text-left text-sm leading-snug cursor-pointer ${
                              goal.completed
                                ? 'line-through text-[var(--muted-soft)]'
                                : 'text-[var(--ink)] font-medium'
                            }`}
                          >
                            {goal.title}
                          </button>
                          {isCustom && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--primary-tint)] text-[var(--primary)] border border-[var(--primary)]/20">
                              Custom Goal
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--muted)]">
                          <span>{TRACK_MAP[goal.track].label}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono-tabular">
                            {goal.completed
                              ? `+${XP_PER_DAILY_GOAL} XP earned (settles tomorrow)`
                              : `+${XP_PER_DAILY_GOAL} XP`}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => beginEdit(goal)}
                          aria-label={`Edit goal: ${goal.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted-soft)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {isCustom && onRemoveGoal && (
                          <button
                            type="button"
                            onClick={() => onRemoveGoal(goal.id)}
                            aria-label={`Remove custom goal: ${goal.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted-soft)] hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Add Custom Goal Action Bar */}
          <div className="px-6 py-3.5 bg-[var(--surface-subtle)] border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setCustomTitle('');
                setCustomTrack('pu1');
                setCustomPlacementMode('bonus');
                setReplaceGoalIndex(0);
                setShowCustomModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] transition-all shadow-xs cursor-pointer active:scale-95"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add Custom Goal</span>
            </button>

            {goals.length > 3 && onResetGoals && (
              <button
                type="button"
                onClick={onResetGoals}
                className="text-xs text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              >
                Reset to default 3 goals
              </button>
            )}
          </div>
        </section>

        {/* Don't Break the Chain — Connected 7-Day Visual Strip */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Don&apos;t break the chain
            </h2>
            <span className="font-mono-tabular text-xs text-[var(--muted)]">
              {leaveBank.bankedLeaveDays}d leave banked
            </span>
          </div>

          <div className="grid grid-cols-7 items-center">
            {weekKeys.map((dateKey, idx) => {
              const agg = getDayAggregate(aggregates, dateKey);
              const prevAgg =
                idx > 0
                  ? getDayAggregate(aggregates, weekKeys[idx - 1])
                  : null;
              const isToday = dateKey === todayKey;
              const qualified = isChainQualifiedStatus(agg.status);
              const linkedPrev =
                qualified &&
                prevAgg !== null &&
                isChainQualifiedStatus(prevAgg.status);

              let fillColor = 'var(--surface-subtle)';
              let borderColor = isToday ? 'var(--primary)' : 'var(--border)';
              let iconColor = 'var(--muted-soft)';

              if (agg.status === 'full') {
                fillColor = 'var(--success)';
                borderColor = 'var(--success)';
                iconColor = '#ffffff';
              } else if (agg.status === 'minimum') {
                fillColor = 'var(--primary)';
                borderColor = 'var(--primary)';
                iconColor = '#ffffff';
              } else if (agg.status === 'freeze') {
                fillColor = 'var(--warning-tint)';
                borderColor = 'var(--warning)';
                iconColor = 'var(--warning)';
              }

              return (
                <div
                  key={dateKey}
                  className="relative flex flex-col items-center gap-2 text-center"
                >
                  <span
                    className={`text-xs ${
                      isToday
                        ? 'font-semibold text-[var(--ink)]'
                        : 'text-[var(--muted)]'
                    }`}
                  >
                    {formatShortDay(dateKey)}
                  </span>

                  <div className="relative w-full flex items-center justify-center">
                    {linkedPrev && (
                      <span
                        aria-hidden="true"
                        className="absolute right-1/2 top-1/2 -translate-y-1/2 w-full h-0.5 bg-[var(--success)]/55"
                      />
                    )}
                    <div
                      title={`${formatShortDay(dateKey)}: ${formatMinutes(agg.totalMinutes)} (${getDayStatusLabel(agg.status)})`}
                      className="relative z-10 h-10 w-10 rounded-lg border flex items-center justify-center"
                      style={{
                        backgroundColor: fillColor,
                        borderColor,
                        color: iconColor,
                      }}
                    >
                      {agg.status === 'full' || agg.status === 'minimum' ? (
                        <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                      ) : agg.status === 'freeze' ? (
                        <span className="font-mono-tabular text-xs font-semibold">
                          R
                        </span>
                      ) : (
                        <span className="font-mono-tabular text-[11px]">
                          ·
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="font-mono-tabular text-[11px] text-[var(--muted-soft)]">
                    {agg.totalMinutes > 0
                      ? formatMinutes(agg.totalMinutes)
                      : agg.status === 'freeze'
                        ? 'Rest'
                        : '0m'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[var(--border)] flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
            <span>Green: full target</span>
            <span>Blue: {formatMinutes(settings.minimumViableMinutes)}+</span>
            <span>R: guilt-free rest</span>
          </div>
        </section>
      </div>

      {/* Tomorrow (TMR) 1-day-ahead Zeigarnik offload planner */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--surface-subtle)]/55">
          <div className="flex items-center gap-2">
            <CalendarPlus
              className="h-4 w-4 text-[var(--primary)]"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Plan Tomorrow (TMR)
            </h2>
          </div>
          <span className="text-xs text-[var(--muted)]">
            {formatReadableDate(tomorrowKey)} · Strictly 1 day ahead to clear
            evening mental load
          </span>
        </div>

        <ul className="divide-y divide-[var(--border)]">
          {tomorrowGoals.map((goal) => {
            const isEditing = editingTmrId === goal.id;
            return (
              <li key={goal.id} className="px-6 py-3.5">
                {isEditing ? (
                  <form
                    onSubmit={(e) => saveTmrEdit(e, goal.id)}
                    className="space-y-3"
                  >
                    <input
                      type="text"
                      value={tmrTitle}
                      onChange={(e) => setTmrTitle(e.target.value)}
                      maxLength={120}
                      autoFocus
                      aria-label={`Edit tomorrow goal ${goal.slot}`}
                      className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        value={tmrTrack}
                        onChange={(e) => setTmrTrack(e.target.value as TrackId)}
                        aria-label="Tomorrow goal track"
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                      >
                        {TRACKS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingTmrId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-medium hover:bg-[var(--primary-hover)] cursor-pointer"
                        >
                          Save TMR
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-[var(--ink)] truncate">
                        <span className="font-mono-tabular text-xs text-[var(--muted-soft)] mr-2">
                          0{goal.slot}
                        </span>
                        {goal.title}
                      </p>
                      <p className="text-xs text-[var(--muted)] pl-6">
                        {TRACK_MAP[goal.track].label} · Unlocks tomorrow
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => beginTmrEdit(goal)}
                      aria-label={`Edit tomorrow goal ${goal.slot}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--muted-soft)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Today's session ledger */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[var(--border)]">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Today&apos;s sessions
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--muted)]">
            {sessions.length} {sessions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-3">
            <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
              No sessions recorded yet today. Start a quick 5-minute ignition
              block or log offline textbook and coaching study time.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartSession}
                className="px-4 py-2 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] whitespace-nowrap cursor-pointer"
              >
                Start Session
              </button>
              <button
                type="button"
                onClick={onOpenManualLog}
                className="px-4 py-2 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap cursor-pointer"
              >
                Log Past Session
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {sessions.map((session) => {
              const isConfirming = confirmDeleteId === session.id;
              return (
                <li
                  key={session.id}
                  className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-hover)]/60"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-[var(--ink)] truncate">
                      {session.subjectName}
                      {session.microGoal ? ` — ${session.microGoal}` : ''}
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      <span>{TRACK_MAP[session.track].label}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-tabular">
                        {formatTimeOfDay(session.endedAt)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <button
                        type="button"
                        onClick={() =>
                          onCycleSessionQuality(
                            session.id,
                            nextQualityFor(session.quality)
                          )
                        }
                        title="Click to update focus quality"
                        className="underline decoration-dotted underline-offset-2 hover:text-[var(--ink)] cursor-pointer"
                      >
                        {QUALITY_LABELS[session.quality]} focus
                      </button>
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <span className="font-mono-tabular text-sm font-semibold text-[var(--ink)]">
                        {formatMinutes(session.actualMinutes)}
                      </span>
                      <span className="font-mono-tabular text-xs text-[var(--muted)] ml-2">
                        +{session.actualMinutes} XP
                      </span>
                    </div>

                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSession(session.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1 rounded text-xs font-medium bg-[var(--danger)] text-white cursor-pointer"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded text-xs text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(session.id)}
                        aria-label={`Delete ${session.subjectName} session`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted-soft)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Add Custom Goal Modal Dialog */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[var(--primary-tint)] flex items-center justify-center text-[var(--primary)]">
                  <Plus className="h-5 w-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[var(--ink)]">
                    Add Custom Daily Goal
                  </h3>
                  <p className="text-xs text-[var(--muted)]">
                    Set a specialized study objective for today
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = customTitle.trim();
                if (!trimmed) return;
                if (onAddCustomGoal) {
                  onAddCustomGoal(
                    trimmed,
                    customTrack,
                    customPlacementMode === 'replace' ? replaceGoalIndex : undefined
                  );
                }
                setShowCustomModal(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                  Goal Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Complete 20 Chemistry Practice Problems"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  maxLength={120}
                  autoFocus
                  required
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                  Track
                </label>
                <select
                  value={customTrack}
                  onChange={(e) => setCustomTrack(e.target.value as TrackId)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                >
                  <option value="pu1">1st PU (Board Prep)</option>
                  <option value="jee">JEE Mains (Problem Solving)</option>
                  <option value="python">Python (Coding Practice)</option>
                </select>
              </div>

              <div className="space-y-2 pt-1">
                <label className="block text-xs font-semibold text-[var(--ink)]">
                  How should this goal be placed?
                </label>
                <div className="grid grid-cols-1 gap-2">
                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      customPlacementMode === 'bonus'
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)]/30'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="placementMode"
                      checked={customPlacementMode === 'bonus'}
                      onChange={() => setCustomPlacementMode('bonus')}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink)]">
                        Add as 4th Goal (Bonus +XP)
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        Keep your main 3 goals (PU, JEE, Python) and add this as an extra 4th goal with +25 XP rewards.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      customPlacementMode === 'replace'
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)]/30'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="placementMode"
                      checked={customPlacementMode === 'replace'}
                      onChange={() => setCustomPlacementMode('replace')}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink)]">
                        Replace an Existing Goal for Today
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        Skip one of today&apos;s standard goals and work on this custom goal instead.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {customPlacementMode === 'replace' && (
                <div className="space-y-1.5 p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                  <label className="block text-xs font-medium text-[var(--ink)]">
                    Select which goal to replace today:
                  </label>
                  <div className="space-y-1.5">
                    {goals.slice(0, 3).map((g, idx) => (
                      <label
                        key={g.id}
                        className="flex items-center gap-2.5 text-xs text-[var(--ink)] cursor-pointer"
                      >
                        <input
                          type="radio"
                          name="replaceIndex"
                          checked={replaceGoalIndex === idx}
                          onChange={() => setReplaceGoalIndex(idx)}
                        />
                        <span className="truncate">
                          <strong className="text-[var(--muted)] font-mono">{idx + 1}.</strong> {g.title} ({TRACK_MAP[g.track].label})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!customTitle.trim()}
                  className="px-4 py-2 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
                >
                  Save Custom Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
