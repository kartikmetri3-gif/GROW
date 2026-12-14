import { Bell, CalendarPlus, Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  formatReadableDate,
  TRACK_MAP,
  TRACKS,
} from '../domain/studyLogic';
import type {
  BlockerPreferences,
  DailyGoal,
  GoalSettings,
  HorizonGoal,
  HorizonPeriod,
  Subject,
  TrackId,
} from '../domain/types';

interface GoalsViewProps {
  todayKey: string;
  tomorrowKey: string;
  tomorrowGoals: DailyGoal[];
  horizonGoals: HorizonGoal[];
  settings: GoalSettings;
  subjects: Subject[];
  blockerPreferences: BlockerPreferences;
  notificationPermission: NotificationPermission | 'unsupported';
  onSaveSettings: (next: GoalSettings) => void;
  onUpdateTomorrowGoal: (goalId: string, title: string, track: TrackId) => void;
  onAddHorizonGoal: (horizon: HorizonPeriod, title: string, track: TrackId) => void;
  onToggleHorizonGoal: (id: string) => void;
  onDeleteHorizonGoal: (id: string) => void;
  onAddSubject: (track: TrackId, name: string) => void;
  onToggleArchiveSubject: (subjectId: string) => void;
  onUpdateBlockerApps: (apps: string[]) => void;
  onToggleNotifications: () => void;
  onTestNotification?: () => void;
}

export function GoalsView({
  todayKey,
  tomorrowKey,
  tomorrowGoals,
  horizonGoals,
  settings,
  subjects,
  blockerPreferences,
  notificationPermission,
  onSaveSettings,
  onUpdateTomorrowGoal,
  onAddHorizonGoal,
  onToggleHorizonGoal,
  onDeleteHorizonGoal,
  onAddSubject,
  onToggleArchiveSubject,
  onUpdateBlockerApps,
  onToggleNotifications,
  onTestNotification,
}: GoalsViewProps) {
  const [dailyTarget, setDailyTarget] = useState(
    String(settings.dailyTargetMinutes)
  );
  const [minViable, setMinViable] = useState(
    String(settings.minimumViableMinutes)
  );
  const [pu1Hours, setPu1Hours] = useState(
    String(Math.round((settings.weeklyTrackTargetMinutes.pu1 / 60) * 10) / 10)
  );
  const [jeeHours, setJeeHours] = useState(
    String(Math.round((settings.weeklyTrackTargetMinutes.jee / 60) * 10) / 10)
  );
  const [pythonHours, setPythonHours] = useState(
    String(
      Math.round((settings.weeklyTrackTargetMinutes.python / 60) * 10) / 10
    )
  );
  const [error, setError] = useState('');

  const [newSubjectTrack, setNewSubjectTrack] = useState<TrackId>('jee');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newAppName, setNewAppName] = useState('');

  const [editingTmrId, setEditingTmrId] = useState<string | null>(null);
  const [tmrTitle, setTmrTitle] = useState('');
  const [tmrTrack, setTmrTrack] = useState<TrackId>('pu1');

  const [horizonTab, setHorizonTab] = useState<HorizonPeriod>('monthly');
  const [newHorizonTitle, setNewHorizonTitle] = useState('');
  const [newHorizonTrack, setNewHorizonTrack] = useState<TrackId>('jee');

  const currentMonthKey = todayKey.slice(0, 7);
  const currentYearKey = todayKey.slice(0, 4);
  const visibleHorizonGoals = horizonGoals.filter((g) =>
    horizonTab === 'monthly'
      ? g.horizon === 'monthly' && g.periodKey === currentMonthKey
      : g.horizon === 'yearly' && g.periodKey === currentYearKey
  );

  const handleSaveTargets = (e: FormEvent) => {
    e.preventDefault();
    const daily = Math.round(Number(dailyTarget));
    const min = Math.round(Number(minViable));
    const pu1 = Math.round(Number(pu1Hours) * 60);
    const jee = Math.round(Number(jeeHours) * 60);
    const py = Math.round(Number(pythonHours) * 60);

    if (!Number.isFinite(daily) || daily < 15 || daily > 960) {
      setError('Daily target must be between 15 and 960 minutes.');
      return;
    }
    if (!Number.isFinite(min) || min < 5 || min > daily) {
      setError('Minimum viable day must be between 5 minutes and your daily target.');
      return;
    }
    if (
      !Number.isFinite(pu1) ||
      pu1 < 0 ||
      !Number.isFinite(jee) ||
      jee < 0 ||
      !Number.isFinite(py) ||
      py < 0
    ) {
      setError('Weekly track target hours must be zero or greater.');
      return;
    }

    setError('');
    const next: GoalSettings = {
      ...settings,
      dailyTargetMinutes: daily,
      minimumViableMinutes: min,
      weeklyFreezeAllowance: 0,
      weeklyTrackTargetMinutes: {
        pu1,
        jee,
        python: py,
      },
    };
    onSaveSettings(next);
  };

  const handleAddSubject = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    onAddSubject(newSubjectTrack, trimmed.slice(0, 48));
    setNewSubjectName('');
  };

  const handleAddApp = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newAppName.trim();
    if (!trimmed) return;
    if (
      blockerPreferences.blockedApps.some(
        (a) => a.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setNewAppName('');
      return;
    }
    onUpdateBlockerApps([...blockerPreferences.blockedApps, trimmed.slice(0, 40)]);
    setNewAppName('');
  };

  const handleAddHorizon = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newHorizonTitle.trim();
    if (!trimmed) return;
    onAddHorizonGoal(horizonTab, trimmed.slice(0, 120), newHorizonTrack);
    setNewHorizonTitle('');
  };

  return (
    <div className="max-w-3xl space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Goals &amp; preferences
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Set daily targets, plan tomorrow only (1 day ahead), and anchor your
          monthly and yearly milestones.
        </p>
      </div>

      {/* Tomorrow (TMR) 1-day-ahead + Monthly & Yearly Horizon Goals */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-6">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--ink)] flex items-center gap-2">
            <CalendarPlus className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            Tomorrow (TMR) — 1 Day Ahead Only
          </h2>
          <p className="text-xs text-[var(--muted)]">
            {formatReadableDate(tomorrowKey)} · Writing tomorrow&apos;s 3 tasks
            the night before (Zeigarnik offloading) stops mental rumination and
            eliminates morning hesitation.
          </p>
        </div>

        <ul className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
          {tomorrowGoals.map((goal) => {
            const isEditing = editingTmrId === goal.id;
            return (
              <li key={goal.id} className="py-3">
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = tmrTitle.trim();
                      if (!trimmed) return;
                      onUpdateTomorrowGoal(goal.id, trimmed.slice(0, 120), tmrTrack);
                      setEditingTmrId(null);
                    }}
                    className="space-y-2.5"
                  >
                    <input
                      type="text"
                      value={tmrTitle}
                      onChange={(e) => setTmrTitle(e.target.value)}
                      maxLength={120}
                      autoFocus
                      className="w-full h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={tmrTrack}
                        onChange={(e) => setTmrTrack(e.target.value as TrackId)}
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
                          className="px-3 py-1 rounded-lg text-xs text-[var(--muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-medium cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-[var(--ink)] font-medium truncate">
                        <span className="font-mono-tabular text-xs text-[var(--muted-soft)] mr-2">
                          0{goal.slot}
                        </span>
                        {goal.title}
                      </p>
                      <p className="text-xs text-[var(--muted)] pl-6">
                        {TRACK_MAP[goal.track].label}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTmrId(goal.id);
                        setTmrTitle(goal.title);
                        setTmrTrack(goal.track);
                      }}
                      aria-label={`Edit tomorrow goal ${goal.slot}`}
                      className="p-1.5 rounded-md text-[var(--muted-soft)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {/* Monthly & Yearly Horizon Goals */}
        <div className="space-y-4 pt-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                Monthly &amp; Yearly Milestones
              </h3>
              <p className="text-xs text-[var(--muted)]">
                {horizonTab === 'monthly'
                  ? `Month (${currentMonthKey}): concrete chapter & mock milestones keep dopamine tied to real progress.`
                  : `Year (${currentYearKey}): big identity anchors that guide your daily choices.`}
              </p>
            </div>
            <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] shrink-0">
              <button
                type="button"
                onClick={() => setHorizonTab('monthly')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  horizonTab === 'monthly'
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setHorizonTab('yearly')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  horizonTab === 'yearly'
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Yearly
              </button>
            </div>
          </div>

          <form onSubmit={handleAddHorizon} className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={newHorizonTrack}
              onChange={(e) => setNewHorizonTrack(e.target.value as TrackId)}
              aria-label="Horizon goal track"
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] sm:w-36"
            >
              {TRACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newHorizonTitle}
              onChange={(e) => setNewHorizonTitle(e.target.value)}
              maxLength={120}
              placeholder={
                horizonTab === 'monthly'
                  ? 'e.g. Finish Rotational Motion PYQs + 2 mock tests'
                  : 'e.g. Score 92%+ in 1st PU finals & complete Python basics'
              }
              className="flex-1 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
            />
            <button
              type="submit"
              disabled={horizonGoals.length >= 30}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add {horizonTab === 'monthly' ? 'Month' : 'Year'} Goal
            </button>
          </form>

          {visibleHorizonGoals.length === 0 ? (
            <p className="text-xs text-[var(--muted-soft)] py-2">
              No {horizonTab} milestones added yet. Keep it to 2–4 high-impact
              outcomes so focus stays sharp.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {visibleHorizonGoals.map((goal) => (
                <li
                  key={goal.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={goal.completed}
                      onClick={() => onToggleHorizonGoal(goal.id)}
                      className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border cursor-pointer"
                      style={{
                        backgroundColor: goal.completed
                          ? 'var(--success)'
                          : 'var(--surface)',
                        borderColor: goal.completed
                          ? 'var(--success)'
                          : 'var(--border-strong)',
                        color: goal.completed ? '#ffffff' : 'transparent',
                      }}
                    >
                      {goal.completed && (
                        <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm truncate ${
                          goal.completed
                            ? 'line-through text-[var(--muted-soft)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        {goal.title}
                      </p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {TRACK_MAP[goal.track].label}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteHorizonGoal(goal.id)}
                    aria-label={`Delete ${goal.title}`}
                    className="p-1 text-[var(--muted-soft)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Daily & weekly targets */}
      <form
        onSubmit={handleSaveTargets}
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Study targets &amp; streak buffer
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {notificationPermission === 'granted' && onTestNotification && (
              <button
                type="button"
                onClick={onTestNotification}
                className="inline-flex items-center h-8 px-3 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                Test Alert
              </button>
            )}
            <button
              type="button"
              onClick={onToggleNotifications}
              disabled={notificationPermission === 'unsupported'}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                settings.notificationsEnabled && notificationPermission === 'granted'
                  ? 'border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]'
                  : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {settings.notificationsEnabled && notificationPermission === 'granted'
                ? 'Timer & Urge Alerts On'
                : 'Enable Alerts'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="goal-daily"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Daily target (minutes)
            </label>
            <input
              id="goal-daily"
              type="number"
              min={15}
              max={960}
              value={dailyTarget}
              onChange={(e) => setDailyTarget(e.target.value)}
              className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="goal-min"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Minimum viable day (min)
            </label>
            <input
              id="goal-min"
              type="number"
              min={5}
              max={960}
              value={minViable}
              onChange={(e) => setMinViable(e.target.value)}
              className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
            />
          </div>
        </div>

        <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--muted)]">
          Leave bank policy:{' '}
          <span className="font-medium text-[var(--ink)]">
            2 leaves per month + 2 days per festival
          </span>{' '}
          (unused leaves stay stored in your Leave Bank).
        </p>

        <div className="pt-4 border-t border-[var(--border)] space-y-3">
          <p className="text-xs font-medium text-[var(--muted)]">
            Weekly target hours by track
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="target-pu1"
                className="block text-xs text-[var(--ink)]"
              >
                1st PU (hours)
              </label>
              <input
                id="target-pu1"
                type="number"
                step="0.5"
                min={0}
                max={80}
                value={pu1Hours}
                onChange={(e) => setPu1Hours(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="target-jee"
                className="block text-xs text-[var(--ink)]"
              >
                JEE Mains (hours)
              </label>
              <input
                id="target-jee"
                type="number"
                step="0.5"
                min={0}
                max={80}
                value={jeeHours}
                onChange={(e) => setJeeHours(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="target-python"
                className="block text-xs text-[var(--ink)]"
              >
                Python (hours)
              </label>
              <input
                id="target-python"
                type="number"
                step="0.5"
                min={0}
                max={80}
                value={pythonHours}
                onChange={(e) => setPythonHours(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
              />
            </div>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[var(--danger)]">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="h-10 px-5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      </form>

      {/* Subject manager */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <h2 className="text-base font-semibold text-[var(--ink)]">Subjects</h2>

        <form onSubmit={handleAddSubject} className="flex flex-col sm:flex-row gap-2.5">
          <select
            value={newSubjectTrack}
            onChange={(e) => setNewSubjectTrack(e.target.value as TrackId)}
            aria-label="New subject track"
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] sm:w-36"
          >
            {TRACKS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newSubjectName}
            onChange={(e) => setNewSubjectName(e.target.value)}
            maxLength={48}
            placeholder="Add a subject (e.g. Organic Chemistry)"
            className="flex-1 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add
          </button>
        </form>

        <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {TRACKS.map((track) => {
            const list = subjects.filter((s) => s.track === track.id);
            const activeCount = list.filter((s) => !s.archived).length;
            return (
              <div key={track.id} className="py-4 space-y-2.5">
                <p className="text-xs font-semibold text-[var(--muted)]">
                  {track.label}
                </p>
                <ul className="divide-y divide-[var(--border)]">
                  {list.map((subject) => {
                    const disableArchive = !subject.archived && activeCount <= 1;
                    return (
                      <li
                        key={subject.id}
                        className="py-2 flex items-center justify-between gap-3 text-sm"
                      >
                        <span
                          className={
                            subject.archived
                              ? 'line-through text-[var(--muted-soft)]'
                              : 'text-[var(--ink)]'
                          }
                        >
                          {subject.name}
                        </span>
                        <button
                          type="button"
                          disabled={disableArchive}
                          onClick={() => onToggleArchiveSubject(subject.id)}
                          className="inline-flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {subject.archived ? (
                            <>
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Restore
                            </>
                          ) : (
                            'Archive'
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Future Android Blocker preferences list */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Future Android blocker list
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Web browsers cannot block other native apps. Save the distracting
            apps you plan to restrict once GROW is connected to Android&apos;s
            Accessibility Service.
          </p>
        </div>

        <form onSubmit={handleAddApp} className="flex gap-2.5">
          <input
            type="text"
            value={newAppName}
            onChange={(e) => setNewAppName(e.target.value)}
            maxLength={40}
            placeholder="e.g. Instagram Reels, YouTube Shorts"
            className="flex-1 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
          />
          <button
            type="submit"
            className="h-10 px-4 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap cursor-pointer"
          >
            Add
          </button>
        </form>

        {blockerPreferences.blockedApps.length > 0 && (
          <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {blockerPreferences.blockedApps.map((appName) => (
              <li
                key={appName}
                className="py-2.5 flex items-center justify-between gap-3 text-sm text-[var(--ink)]"
              >
                <span>{appName}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBlockerApps(
                      blockerPreferences.blockedApps.filter((a) => a !== appName)
                    )
                  }
                  aria-label={`Remove ${appName}`}
                  className="p-1 text-[var(--muted-soft)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
