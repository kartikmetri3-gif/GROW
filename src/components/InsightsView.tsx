import {
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  addDays,
  buildMonthGrid,
  computeMonthlyConsistency,
  formatHourWindow,
  formatMinutes,
  formatReadableDate,
  formatShortDay,
  formatTimeOfDay,
  formatWeekRange,
  getDayAggregate,
  getDayStatusLabel,
  getFestivalsForMonth,
  getWeekDateKeys,
  getWeekStartKey,
  isChainQualifiedStatus,
  parseLocalDateKey,
  QUALITY_LABELS,
  QUALITY_ORDER,
  TRACK_MAP,
  TRACKS,
  URGE_OUTCOME_MAP,
  URGE_TRIGGER_MAP,
  URGE_TYPE_MAP,
  type DayAggregate,
  type LeaveBankSummary,
  type UrgeInsightsSummary,
} from '../domain/studyLogic';
import type { GoalSettings, StudySession, TrackId, UrgeEvent } from '../domain/types';

interface InsightsViewProps {
  todayKey: string;
  aggregates: Map<string, DayAggregate>;
  sessions: StudySession[];
  urgeEvents: UrgeEvent[];
  urgeInsights: UrgeInsightsSummary;
  leaveBank: LeaveBankSummary;
  freezeDates: string[];
  settings: GoalSettings;
  onOpenManualLog: () => void;
  onOpenUrgeShield: () => void;
  onDeleteUrge: (urgeId: string) => void;
  onTogglePreLeave: (dateKey: string) => void;
}

type TrackFilter = 'all' | TrackId;

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function InsightsView({
  todayKey,
  aggregates,
  sessions,
  urgeEvents,
  urgeInsights,
  leaveBank,
  freezeDates,
  settings,
  onOpenManualLog,
  onOpenUrgeShield,
  onDeleteUrge,
  onTogglePreLeave,
}: InsightsViewProps) {
  const currentWeekStart = getWeekStartKey(todayKey);
  const [weekStartKey, setWeekStartKey] = useState(currentWeekStart);
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const todayDate = parseLocalDateKey(todayKey);
  const [calendarMonth, setCalendarMonth] = useState({
    year: todayDate.getFullYear(),
    monthIndex: todayDate.getMonth(),
  });
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const weekKeys = getWeekDateKeys(weekStartKey);
  const weekSet = new Set(weekKeys);
  const isCurrentWeek = weekStartKey === currentWeekStart;

  const weekSessions = sessions.filter(
    (s) => weekSet.has(s.dateKey) && (trackFilter === 'all' || s.track === trackFilter)
  );

  const dayRows = weekKeys.map((dateKey) => {
    const agg = getDayAggregate(aggregates, dateKey);
    const displayedMinutes =
      trackFilter === 'all' ? agg.totalMinutes : agg.minutesByTrack[trackFilter];
    return { dateKey, agg, displayedMinutes };
  });

  const weeklyTotalMinutes = dayRows.reduce(
    (sum, row) => sum + row.displayedMinutes,
    0
  );
  const bestDay = dayRows.reduce(
    (best, row) =>
      row.displayedMinutes > best.displayedMinutes ? row : best,
    dayRows[0]
  );

  const qualityTotals = { deep: 0, steady: 0, distracted: 0 };
  for (const s of weekSessions) {
    qualityTotals[s.quality] += 1;
  }
  const deepShare =
    weekSessions.length > 0
      ? Math.round((qualityTotals.deep / weekSessions.length) * 100)
      : 0;

  const targetLineMinutes =
    trackFilter === 'all'
      ? settings.dailyTargetMinutes
      : Math.round(settings.weeklyTrackTargetMinutes[trackFilter] / 7);
  const maxChartMinutes = Math.max(
    60,
    targetLineMinutes,
    ...dayRows.map((r) => r.displayedMinutes)
  );

  const trackWeeklyMinutes: Record<TrackId, number> = {
    pu1: 0,
    jee: 0,
    python: 0,
  };
  for (const row of dayRows) {
    trackWeeklyMinutes.pu1 += row.agg.minutesByTrack.pu1;
    trackWeeklyMinutes.jee += row.agg.minutesByTrack.jee;
    trackWeeklyMinutes.python += row.agg.minutesByTrack.python;
  }

  const monthLabel = new Date(
    calendarMonth.year,
    calendarMonth.monthIndex,
    1
  ).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const monthCells = buildMonthGrid(
    calendarMonth.year,
    calendarMonth.monthIndex
  );
  const monthConsistency = computeMonthlyConsistency(
    aggregates,
    calendarMonth.year,
    calendarMonth.monthIndex,
    todayKey
  );
  const viewedMonthFestivals = getFestivalsForMonth(
    calendarMonth.year,
    calendarMonth.monthIndex
  );
  const viewedMonthFestivalDays = viewedMonthFestivals.reduce(
    (sum, f) => sum + f.days,
    0
  );
  const festivalDateMap = new Map(
    viewedMonthFestivals.map((f) => [f.dateKey, f])
  );
  const freezeSet = new Set(freezeDates);
  const selectedDayAgg = getDayAggregate(aggregates, selectedDateKey);
  const selectedIsLeave = freezeSet.has(selectedDateKey);
  const selectedCanPreLeave = selectedDateKey >= todayKey;
  const selectedFestival = festivalDateMap.get(selectedDateKey);

  const shiftMonth = (delta: number) => {
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.monthIndex + delta, 1);
      return { year: next.getFullYear(), monthIndex: next.getMonth() };
    });
  };

  const activeTooltipRow = hoveredDay
    ? dayRows.find((r) => r.dateKey === hoveredDay) ?? null
    : null;

  const maxBucketCount = Math.max(
    1,
    ...urgeInsights.timeBuckets.map((b) => b.count)
  );
  const sortedUrges = [...urgeEvents].sort((a, b) => b.timestamp - a.timestamp);

  return (
    <div className="space-y-8">
      {/* Header controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Weekly insights &amp; calendar
          </h1>
          <p className="text-sm text-[var(--muted)]">
            {formatWeekRange(weekStartKey)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filter insights by track"
            className="flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)]"
          >
            {(['all', 'pu1', 'jee', 'python'] as TrackFilter[]).map((key) => {
              const active = trackFilter === key;
              const label = key === 'all' ? 'All' : TRACK_MAP[key].shortLabel;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTrackFilter(key)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <button
              type="button"
              onClick={() => setWeekStartKey(addDays(weekStartKey, -7))}
              aria-label="Previous week"
              className="h-9 w-9 inline-flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] rounded-l-lg cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStartKey(currentWeekStart)}
              disabled={isCurrentWeek}
              className="h-9 px-3 text-xs font-medium text-[var(--ink)] disabled:text-[var(--muted-soft)] border-x border-[var(--border)] whitespace-nowrap cursor-pointer disabled:cursor-default"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setWeekStartKey(addDays(weekStartKey, 7))}
              disabled={isCurrentWeek}
              aria-label="Next week"
              className="h-9 w-9 inline-flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40 rounded-r-lg cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* 4-column quiet summary strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">Total focused</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--ink)]">
            {formatMinutes(weeklyTotalMinutes)}
          </p>
        </div>
        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">Sessions</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--ink)]">
            {weekSessions.length}
          </p>
        </div>
        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">Best day</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--ink)]">
            {bestDay && bestDay.displayedMinutes > 0
              ? `${formatShortDay(bestDay.dateKey)} · ${formatMinutes(bestDay.displayedMinutes)}`
              : '—'}
          </p>
        </div>
        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">Deep focus</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--ink)]">
            {weekSessions.length > 0 ? `${deepShare}%` : '—'}
          </p>
        </div>
      </section>

      {/* Stacked Daily Hours Chart */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Daily focused time
            </h2>
            <p className="text-xs text-[var(--muted)]">
              {activeTooltipRow
                ? `${formatReadableDate(activeTooltipRow.dateKey)}: ${formatMinutes(activeTooltipRow.displayedMinutes)} (${TRACK_MAP.pu1.shortLabel} ${formatMinutes(activeTooltipRow.agg.minutesByTrack.pu1)} · ${TRACK_MAP.jee.shortLabel} ${formatMinutes(activeTooltipRow.agg.minutesByTrack.jee)} · ${TRACK_MAP.python.shortLabel} ${formatMinutes(activeTooltipRow.agg.minutesByTrack.python)})`
                : `Dashed line shows daily target (${formatMinutes(targetLineMinutes)})`}
            </p>
          </div>
          {trackFilter === 'all' && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--muted)]">
              {TRACKS.map((track) => (
                <span key={track.id} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: track.colorVar }}
                    aria-hidden="true"
                  />
                  {track.shortLabel}
                </span>
              ))}
            </div>
          )}
        </div>

        {weeklyTotalMinutes === 0 ? (
          <div className="py-12 border border-dashed border-[var(--border)] rounded-lg text-center space-y-3">
            <p className="text-sm text-[var(--muted)]">
              No study time logged in this week yet.
            </p>
            <button
              type="button"
              onClick={onOpenManualLog}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Log a session
            </button>
          </div>
        ) : (
          <div className="relative pt-2">
            <div className="relative h-52 grid grid-cols-7 gap-3 sm:gap-5 items-end border-b border-[var(--border)] pb-1">
              <div
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[var(--border-strong)]"
                style={{
                  bottom: `${Math.min(100, (targetLineMinutes / maxChartMinutes) * 100)}%`,
                }}
                aria-hidden="true"
              />

              {dayRows.map(({ dateKey, agg, displayedMinutes }) => {
                const heightPercent = Math.min(
                  100,
                  (displayedMinutes / maxChartMinutes) * 100
                );
                const segments: { track: TrackId; minutes: number }[] =
                  trackFilter === 'all'
                    ? (['pu1', 'jee', 'python'] as TrackId[]).map((t) => ({
                        track: t,
                        minutes: agg.minutesByTrack[t],
                      }))
                    : [{ track: trackFilter, minutes: displayedMinutes }];

                return (
                  <button
                    key={dateKey}
                    type="button"
                    onMouseEnter={() => setHoveredDay(dateKey)}
                    onMouseLeave={() => setHoveredDay(null)}
                    onFocus={() => setHoveredDay(dateKey)}
                    onBlur={() => setHoveredDay(null)}
                    aria-label={`${formatShortDay(dateKey)}: ${formatMinutes(displayedMinutes)}`}
                    className="h-full flex flex-col justify-end items-center group cursor-pointer focus-visible:outline-offset-4"
                  >
                    <div
                      className="w-full max-w-[44px] rounded-t-md overflow-hidden flex flex-col-reverse"
                      style={{ height: `${heightPercent}%` }}
                    >
                      {segments.map((seg) => {
                        if (seg.minutes <= 0 || displayedMinutes <= 0) return null;
                        const share = (seg.minutes / displayedMinutes) * 100;
                        return (
                          <div
                            key={seg.track}
                            style={{
                              height: `${share}%`,
                              backgroundColor: TRACK_MAP[seg.track].colorVar,
                            }}
                          />
                        );
                      })}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-7 gap-3 sm:gap-5 pt-2.5 text-center">
              {dayRows.map(({ dateKey, displayedMinutes }) => (
                <div key={dateKey} className="space-y-0.5">
                  <p className="text-xs font-medium text-[var(--ink)]">
                    {formatShortDay(dateKey)}
                  </p>
                  <p className="font-mono-tabular text-[11px] text-[var(--muted-soft)]">
                    {displayedMinutes > 0 ? formatMinutes(displayedMinutes) : '0m'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Bottom 2-column split: Track Balance + Don't Break the Chain Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-6">
          {/* Track balance vs weekly target */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Track balance vs. target
            </h2>
            <div className="space-y-4">
              {TRACKS.map((track) => {
                const actual = trackWeeklyMinutes[track.id];
                const target = settings.weeklyTrackTargetMinutes[track.id];
                const ratio = target > 0 ? Math.min(1, actual / target) : 0;
                const percent = target > 0 ? Math.round((actual / target) * 100) : 0;
                return (
                  <div key={track.id} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs gap-2">
                      <span className="font-medium text-[var(--ink)]">
                        {track.label}
                      </span>
                      <span className="font-mono-tabular text-[var(--muted)]">
                        {formatMinutes(actual)} / {formatMinutes(target)} ({percent}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full origin-left transition-transform duration-200"
                        style={{
                          transform: `scaleX(${ratio})`,
                          backgroundColor: track.colorVar,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Focus quality distribution */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Focus quality
            </h2>
            <div className="space-y-3">
              {QUALITY_ORDER.map((q) => {
                const count = qualityTotals[q];
                const share =
                  weekSessions.length > 0 ? count / weekSessions.length : 0;
                return (
                  <div key={q} className="flex items-center gap-3 text-xs">
                    <span className="w-20 text-[var(--muted)]">
                      {QUALITY_LABELS[q]}
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--primary)] origin-left transition-transform duration-200"
                        style={{ transform: `scaleX(${share})` }}
                      />
                    </div>
                    <span className="w-10 text-right font-mono-tabular text-[var(--ink)]">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Monthly Consistency, Festival Credits & Connected Chain + Pre-Leave Calendar */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                {monthLabel}
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Consistency:{' '}
                <span className="font-mono-tabular font-semibold text-[var(--ink)]">
                  {monthConsistency.percentage}%
                </span>{' '}
                ({monthConsistency.qualifiedDays}/{monthConsistency.elapsedDays}{' '}
                days)
                <span aria-hidden="true"> · </span>
                Leave Bank:{' '}
                <span className="font-mono-tabular font-semibold text-[var(--success)]">
                  {leaveBank.bankedLeaveDays}d saved
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Month Festival Allowance Strip */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-[var(--ink)] font-medium">
              <Sparkles className="h-3.5 w-3.5 text-[var(--warning)]" aria-hidden="true" />
              {viewedMonthFestivals.length > 0
                ? viewedMonthFestivals
                    .map((f) => `${f.name} (+${f.days}d)`)
                    .join(' · ')
                : 'No major festivals this month'}
            </span>
            <span className="font-mono-tabular text-[11px] text-[var(--muted)]">
              +{viewedMonthFestivalDays}d festival + {leaveBank.monthlyLeaveAllowance}d/mo leave
            </span>
          </div>

          <div className="grid grid-cols-7 gap-y-1.5 text-center">
            {WEEKDAY_HEADERS.map((label) => (
              <span
                key={label}
                className="py-1 text-[11px] font-medium text-[var(--muted-soft)]"
              >
                {label}
              </span>
            ))}

            {monthCells.map((cell, idx) => {
              const agg = getDayAggregate(aggregates, cell.dateKey);
              const colIdx = idx % 7;
              const prevCell = colIdx > 0 ? monthCells[idx - 1] : null;
              const prevAgg = prevCell
                ? getDayAggregate(aggregates, prevCell.dateKey)
                : null;
              const qualified =
                cell.inMonth && isChainQualifiedStatus(agg.status);
              const linkedPrev =
                qualified &&
                prevCell !== null &&
                prevCell.inMonth &&
                prevAgg !== null &&
                isChainQualifiedStatus(prevAgg.status);

              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === todayKey;
              const isPreLeave =
                cell.dateKey > todayKey && freezeSet.has(cell.dateKey);
              const fest = cell.inMonth ? festivalDateMap.get(cell.dateKey) : undefined;

              let bg = 'transparent';
              let textClass = cell.inMonth
                ? 'text-[var(--ink)]'
                : 'text-[var(--muted-soft)]/45';

              if (cell.inMonth) {
                if (agg.status === 'full') {
                  bg = 'var(--success)';
                  textClass = 'text-white font-semibold';
                } else if (agg.status === 'minimum') {
                  bg = 'var(--primary)';
                  textClass = 'text-white font-semibold';
                } else if (agg.status === 'freeze' || isPreLeave) {
                  bg = 'var(--warning-tint)';
                  textClass = 'text-[var(--warning)] font-semibold';
                } else {
                  bg = 'var(--surface-subtle)';
                }
              }

              return (
                <div
                  key={cell.dateKey}
                  className="relative flex items-center justify-center px-0.5"
                >
                  {linkedPrev && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1/2 top-1/2 -translate-y-1/2 w-full h-0.5 bg-[var(--success)]/55"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    title={
                      fest
                        ? `${fest.name} (+${fest.days}d leave granted)`
                        : undefined
                    }
                    aria-label={`${formatReadableDate(cell.dateKey)}, ${formatMinutes(agg.totalMinutes)}, ${isPreLeave ? 'Pre-Leave scheduled' : getDayStatusLabel(agg.status)}`}
                    aria-pressed={isSelected}
                    className={`relative z-10 h-10 w-full max-w-[42px] rounded-lg border font-mono-tabular text-xs flex flex-col items-center justify-center cursor-pointer ${textClass} ${
                      isSelected
                        ? 'border-[var(--ink)] ring-1 ring-[var(--ink)]'
                        : isToday
                          ? 'border-[var(--primary)]'
                          : fest
                            ? 'border-[var(--warning)]/60'
                            : 'border-transparent hover:border-[var(--border-strong)]'
                    }`}
                    style={{ backgroundColor: bg }}
                  >
                    <span>{cell.dayNumber}</span>
                    {cell.inMonth &&
                    (agg.status === 'full' || agg.status === 'minimum') ? (
                      <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                    ) : isPreLeave || (cell.inMonth && agg.status === 'freeze') ? (
                      <span className="text-[9px] leading-none font-bold">
                        {cell.dateKey > todayKey ? 'PRE' : 'R'}
                      </span>
                    ) : fest ? (
                      <span className="text-[9px] leading-none text-[var(--warning)] font-bold">
                        ★
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[var(--border)] flex flex-col gap-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <span className="font-medium text-[var(--ink)]">
                  {formatReadableDate(selectedDateKey)}
                </span>
                {selectedFestival && (
                  <p className="text-[11px] text-[var(--warning)] font-medium">
                    ★ {selectedFestival.name} (+{selectedFestival.days}d added to Leave Bank)
                  </p>
                )}
              </div>

              <span className="text-[var(--muted)]">
                {selectedDateKey > todayKey && selectedIsLeave
                  ? 'Pre-Leave scheduled'
                  : getDayStatusLabel(selectedDayAgg.status)}
                <span aria-hidden="true"> · </span>
                <span className="font-mono-tabular">
                  {formatMinutes(selectedDayAgg.totalMinutes)}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-tabular">
                  {selectedDayAgg.completedGoals}/3
                </span>{' '}
                goals
                <span aria-hidden="true"> · </span>
                <span
                  className={`font-mono-tabular ${
                    selectedDayAgg.xpEarned < 0 ? 'font-semibold text-[var(--danger)]' : ''
                  }`}
                >
                  {selectedDayAgg.xpEarned >= 0
                    ? `+${selectedDayAgg.xpEarned}`
                    : selectedDayAgg.xpEarned}{' '}
                  XP
                </span>
                {selectedDateKey === todayKey && selectedDayAgg.pendingGoalXp !== 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-tabular">
                      ({selectedDayAgg.pendingGoalXp >= 0
                        ? `+${selectedDayAgg.pendingGoalXp}`
                        : selectedDayAgg.pendingGoalXp}{' '}
                      XP goals tomorrow)
                    </span>
                  </>
                )}
              </span>
            </div>

            {selectedCanPreLeave && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 px-3.5 py-2.5">
                <span className="text-[var(--muted)] flex items-center gap-1.5">
                  <CalendarCheck2 className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                  {selectedIsLeave
                    ? 'Leave is reserved for this day.'
                    : leaveBank.bankedLeaveDays > 0
                      ? `Tap to pre-book leave using your ${leaveBank.bankedLeaveDays}d stored bank.`
                      : 'No banked leave days available right now.'}
                </span>
                <button
                  type="button"
                  disabled={!selectedIsLeave && leaveBank.bankedLeaveDays <= 0}
                  onClick={() => onTogglePreLeave(selectedDateKey)}
                  className={`h-8 px-3 rounded-md text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    selectedIsLeave
                      ? 'border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:text-[var(--danger)]'
                      : 'bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)]'
                  }`}
                >
                  {selectedIsLeave
                    ? 'Cancel Pre-Leave (+1d back)'
                    : selectedDateKey === todayKey
                      ? 'Take Leave Today (-1d)'
                      : 'Schedule Pre-Leave (-1d)'}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Time-Aware Urge Shield Patterns */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Self-control &amp; urge patterns
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Tracks exact times and triggers so you know when impulses hit
              hardest.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUrgeShield}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap cursor-pointer"
          >
            <Shield className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
            Log urge now
          </button>
        </div>

        {urgeInsights.total === 0 ? (
          <div className="py-10 border border-dashed border-[var(--border)] rounded-lg text-center space-y-2">
            <p className="text-sm text-[var(--muted)]">
              No urges logged yet. Tap{' '}
              <span className="font-medium text-[var(--ink)]">
                I Feel an Urge
              </span>{' '}
              whenever a distraction hits to uncover your danger hours.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-[var(--border)] py-4">
              <div className="space-y-0.5">
                <p className="text-xs text-[var(--muted)]">Resistance rate</p>
                <p className="font-mono-tabular text-xl font-semibold text-[var(--success)]">
                  {urgeInsights.resistanceRate}%
                </p>
                <p className="text-xs text-[var(--muted-soft)]">
                  {urgeInsights.resistedCount} of {urgeInsights.total} resisted
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="text-xs text-[var(--muted)]">Peak danger hour</p>
                <p className="font-mono-tabular text-xl font-semibold text-[var(--ink)]">
                  {urgeInsights.peakHour !== null
                    ? formatHourWindow(urgeInsights.peakHour)
                    : '—'}
                </p>
                <p className="text-xs text-[var(--muted-soft)]">
                  {urgeInsights.peakHourCount} urges in this window
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="text-xs text-[var(--muted)]">Top trigger</p>
                <p className="text-sm font-semibold text-[var(--ink)] pt-1">
                  {urgeInsights.topTrigger
                    ? URGE_TRIGGER_MAP[urgeInsights.topTrigger]
                    : '—'}
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="text-xs text-[var(--muted)]">Most common urge</p>
                <p className="text-sm font-semibold text-[var(--ink)] pt-1">
                  {urgeInsights.topUrgeType
                    ? URGE_TYPE_MAP[urgeInsights.topUrgeType]
                    : '—'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Time-of-day distribution */}
              <div className="lg:col-span-7 space-y-3">
                <h3 className="text-xs font-semibold text-[var(--muted)]">
                  Urges by time of day
                </h3>
                <div className="h-36 grid grid-cols-7 gap-2 items-end border-b border-[var(--border)] pb-1">
                  {urgeInsights.timeBuckets.map((bucket) => {
                    const heightPct =
                      bucket.count > 0
                        ? Math.max(12, Math.round((bucket.count / maxBucketCount) * 100))
                        : 0;
                    return (
                      <div
                        key={bucket.id}
                        className="h-full flex flex-col justify-end items-center"
                        title={`${bucket.label}: ${bucket.count} urges (${bucket.resistedCount} resisted)`}
                      >
                        <div
                          className="w-full max-w-[34px] rounded-t-md bg-[var(--primary)]"
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-7 gap-2 text-center">
                  {urgeInsights.timeBuckets.map((bucket) => (
                    <div key={bucket.id} className="space-y-0.5">
                      <p className="text-[11px] text-[var(--muted)]">
                        {bucket.label}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-[var(--ink)]">
                        {bucket.count}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top triggers & recent log */}
              <div className="lg:col-span-5 space-y-4">
                <h3 className="text-xs font-semibold text-[var(--muted)]">
                  Recent urge log
                </h3>
                <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {sortedUrges.slice(0, 5).map((u) => (
                    <li
                      key={u.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--ink)] truncate">
                          {URGE_TYPE_MAP[u.urgeType]} ·{' '}
                          {URGE_TRIGGER_MAP[u.trigger]}
                        </p>
                        <p className="text-[var(--muted)]">
                          <span className="font-mono-tabular">
                            {formatTimeOfDay(u.timestamp)}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span
                            className={
                              u.outcome === 'resisted'
                                ? 'text-[var(--success)] font-medium'
                                : u.outcome === 'short_break'
                                  ? 'text-[var(--warning)]'
                                  : 'text-[var(--danger)]'
                            }
                          >
                            {URGE_OUTCOME_MAP[u.outcome]}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteUrge(u.id)}
                        aria-label="Remove urge entry"
                        className="p-1.5 text-[var(--muted-soft)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
