import {
  Check,
  Pause,
  Play,
  Plus,
  Shield,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  formatClock,
  QUALITY_LABELS,
  QUALITY_ORDER,
  TIMER_PRESETS,
  TRACK_MAP,
  TRACKS,
} from '../domain/studyLogic';
import type {
  ActiveTimerDraft,
  FocusQuality,
  SessionMode,
  Subject,
  TrackId,
} from '../domain/types';

interface FocusTimerViewProps {
  draft: ActiveTimerDraft;
  displaySeconds: number;
  subjects: Subject[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectPreset: (
    mode: Exclude<SessionMode, 'manual'>,
    focusMinutes: number,
    breakMinutes: number
  ) => void;
  onChangeTrack: (track: TrackId) => void;
  onChangeSubject: (subjectId: string) => void;
  onChangeMicroGoal: (value: string) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinishEarly: () => void;
  onCancel: () => void;
  onOpenUrgeShield: () => void;
  onSaveCompleted: (quality: FocusQuality, startBreakAfter: boolean) => void;
  onDiscardPending: () => void;
  onSkipBreak: () => void;
  onAddThought: (text: string) => void;
  onRemoveThought: (index: number) => void;
}

export function FocusTimerView({
  draft,
  displaySeconds,
  subjects,
  soundEnabled,
  onToggleSound,
  onSelectPreset,
  onChangeTrack,
  onChangeSubject,
  onChangeMicroGoal,
  onStart,
  onPause,
  onResume,
  onFinishEarly,
  onCancel,
  onOpenUrgeShield,
  onSaveCompleted,
  onDiscardPending,
  onSkipBreak,
  onAddThought,
  onRemoveThought,
}: FocusTimerViewProps) {
  const [customMinutes, setCustomMinutes] = useState('40');
  const [thoughtInput, setThoughtInput] = useState('');
  const [selectedQuality, setSelectedQuality] = useState<FocusQuality>('steady');

  const trackSubjects = subjects.filter(
    (s) => s.track === draft.track && !s.archived
  );
  const currentSubject =
    subjects.find((s) => s.id === draft.subjectId)?.name ??
    trackSubjects[0]?.name ??
    'General';

  const activePreset = TIMER_PRESETS.find((p) => p.mode === draft.mode);

  const handleApplyCustom = (value: string) => {
    setCustomMinutes(value);
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 180) {
      onSelectPreset('custom', Math.round(parsed), Math.max(5, Math.round(parsed / 5)));
    }
  };

  const handleThoughtSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = thoughtInput.trim();
    if (!trimmed) return;
    onAddThought(trimmed.slice(0, 140));
    setThoughtInput('');
  };

  // Running or paused: stripped-down calm view to limit attention residue
  if (draft.phase === 'running' || draft.phase === 'paused') {
    const progress =
      draft.plannedSeconds > 0
        ? Math.min(1, Math.max(0, 1 - displaySeconds / draft.plannedSeconds))
        : 0;
    const elapsedSeconds = Math.max(0, draft.plannedSeconds - displaySeconds);

    return (
      <div className="max-w-2xl mx-auto py-4 space-y-6">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 sm:p-12 text-center space-y-8">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--muted)]">
              {TRACK_MAP[draft.track].label}
              <span aria-hidden="true"> · </span>
              {currentSubject}
              <span aria-hidden="true"> · </span>
              {draft.phase === 'paused' ? 'Paused' : 'In focus'}
            </p>
            {draft.microGoal && (
              <h1 className="text-lg font-semibold text-[var(--ink)]">
                {draft.microGoal}
              </h1>
            )}
          </div>

          <div
            className="font-mono-tabular text-6xl sm:text-7xl font-semibold tracking-tight text-[var(--ink)]"
            aria-live="off"
          >
            {formatClock(displaySeconds)}
          </div>

          <div className="h-1.5 w-full max-w-md mx-auto rounded-full bg-[var(--surface-subtle)] overflow-hidden">
            <div
              className="h-full bg-[var(--primary)] origin-left transition-transform duration-200"
              style={{ transform: `scaleX(${progress})` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {draft.phase === 'running' ? (
              <button
                type="button"
                onClick={onPause}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:bg-[var(--primary-hover)] whitespace-nowrap cursor-pointer"
              >
                <Pause className="h-4 w-4" aria-hidden="true" />
                Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={onResume}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:bg-[var(--primary-hover)] whitespace-nowrap cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                Resume
              </button>
            )}

            <button
              type="button"
              onClick={onFinishEarly}
              disabled={elapsedSeconds < 60}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Finish early
            </button>

            <button
              type="button"
              onClick={onOpenUrgeShield}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-lg border border-[var(--border-strong)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap cursor-pointer"
            >
              <Shield className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
              I Feel an Urge
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center h-11 px-4 rounded-lg text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </section>

        {/* Temporary distraction parking pad */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              Park a thought for later
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Capture random distractions quickly so they leave your working
              memory. Cleared when this session ends.
            </p>
          </div>

          <form onSubmit={handleThoughtSubmit} className="flex gap-2">
            <input
              type="text"
              value={thoughtInput}
              onChange={(e) => setThoughtInput(e.target.value)}
              maxLength={140}
              placeholder="Write a quick reminder and press Enter"
              className="flex-1 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
            />
            <button
              type="submit"
              aria-label="Add thought"
              className="inline-flex h-10 px-4 items-center gap-1.5 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Park
            </button>
          </form>

          {draft.parkedThoughts.length > 0 && (
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {draft.parkedThoughts.map((thought, idx) => (
                <li
                  key={`${thought}-${idx}`}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm text-[var(--ink)]"
                >
                  <span>{thought}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveThought(idx)}
                    aria-label="Remove parked thought"
                    className="text-[var(--muted-soft)] hover:text-[var(--ink)] p-1 cursor-pointer"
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

  // Post-session reflection & save
  if (draft.phase === 'rating') {
    return (
      <div className="max-w-lg mx-auto py-8">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 space-y-6 text-center">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--success)]">
              Session complete
            </p>
            <h1 className="text-2xl font-semibold text-[var(--ink)]">
              <span className="font-mono-tabular">{draft.pendingMinutes}</span>{' '}
              {draft.pendingMinutes === 1 ? 'minute' : 'minutes'} focused
            </h1>
            <p className="text-sm text-[var(--muted)]">
              {TRACK_MAP[draft.track].label}
              <span aria-hidden="true"> · </span>
              {currentSubject}
              <span aria-hidden="true"> · </span>
              <span className="font-mono-tabular">
                +{draft.pendingMinutes} XP
              </span>
            </p>
          </div>

          <div className="space-y-2 text-left">
            <span className="block text-xs font-medium text-[var(--muted)]">
              How steady was your attention?
            </span>
            <div className="grid grid-cols-3 gap-2">
              {QUALITY_ORDER.map((quality) => {
                const active = selectedQuality === quality;
                return (
                  <button
                    key={quality}
                    type="button"
                    onClick={() => setSelectedQuality(quality)}
                    aria-pressed={active}
                    className={`py-2.5 px-3 rounded-lg border text-sm font-medium whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)] font-semibold'
                        : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {QUALITY_LABELS[quality]}
                  </button>
                );
              })}
            </div>
          </div>

          {draft.parkedThoughts.length > 0 && (
            <div className="text-left border-t border-[var(--border)] pt-4 space-y-1.5">
              <p className="text-xs font-medium text-[var(--muted)]">
                Notes you parked during focus
              </p>
              <ul className="space-y-1 text-sm text-[var(--ink)] list-disc list-inside">
                {draft.parkedThoughts.map((item, idx) => (
                  <li key={`${item}-${idx}`}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onSaveCompleted(selectedQuality, true)}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              Save &amp; take {Math.round(draft.breakSeconds / 60)}m break
            </button>
            <button
              type="button"
              onClick={() => onSaveCompleted(selectedQuality, false)}
              className="h-10 px-5 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              Save without break
            </button>
            <button
              type="button"
              onClick={onDiscardPending}
              className="h-9 text-xs font-medium text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
            >
              Discard session
            </button>
          </div>
        </section>
      </div>
    );
  }

  // Optional calm break countdown
  if (draft.phase === 'break') {
    return (
      <div className="max-w-lg mx-auto py-10">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--success)]">
              Rest interval
            </p>
            <h1 className="text-xl font-semibold text-[var(--ink)]">
              Step away from the screen and breathe.
            </h1>
          </div>
          <div className="font-mono-tabular text-6xl font-semibold text-[var(--ink)]">
            {formatClock(displaySeconds)}
          </div>
          <button
            type="button"
            onClick={onSkipBreak}
            className="h-10 px-6 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            End break
          </button>
        </section>
      </div>
    );
  }

  // Idle setup state
  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
              Focus timer
            </h1>
            <p className="text-sm text-[var(--muted)]">
              {activePreset
                ? activePreset.hint
                : 'Choose a custom duration between 1 and 180 minutes.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute completion chime' : 'Enable completion chime'}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Preset segmented bar */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-[var(--surface-subtle)]">
          {TIMER_PRESETS.map((preset) => {
            const active = draft.mode === preset.mode;
            return (
              <button
                key={preset.mode}
                type="button"
                onClick={() =>
                  onSelectPreset(
                    preset.mode,
                    preset.focusMinutes,
                    preset.breakMinutes
                  )
                }
                aria-pressed={active}
                className={`flex-1 min-w-[96px] px-3 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleApplyCustom(customMinutes)}
            aria-pressed={draft.mode === 'custom'}
            className={`px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              draft.mode === 'custom'
                ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
            }`}
          >
            Custom
          </button>
        </div>

        {draft.mode === 'custom' && (
          <div className="flex items-center gap-3">
            <label
              htmlFor="custom-minutes"
              className="text-xs font-medium text-[var(--muted)]"
            >
              Duration (minutes)
            </label>
            <input
              id="custom-minutes"
              type="number"
              min={1}
              max={180}
              value={customMinutes}
              onChange={(e) => handleApplyCustom(e.target.value)}
              className="w-24 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
            />
          </div>
        )}

        {/* Clock preview */}
        <div className="py-6 text-center border-y border-[var(--border)]">
          <span className="font-mono-tabular text-6xl font-semibold tracking-tight text-[var(--ink)]">
            {formatClock(draft.plannedSeconds)}
          </span>
          <p className="mt-2 text-xs text-[var(--muted)]">
            Earns{' '}
            <span className="font-mono-tabular">
              +{Math.round(draft.plannedSeconds / 60)} XP
            </span>{' '}
            upon completion
          </p>
        </div>

        {/* Track, subject & micro-goal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="timer-track"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Track
            </label>
            <select
              id="timer-track"
              value={draft.track}
              onChange={(e) => onChangeTrack(e.target.value as TrackId)}
              className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            >
              {TRACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="timer-subject"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Subject
            </label>
            <select
              id="timer-subject"
              value={draft.subjectId}
              onChange={(e) => onChangeSubject(e.target.value)}
              className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            >
              {trackSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="timer-micro-goal"
            className="block text-xs font-medium text-[var(--muted)]"
          >
            Specific micro-goal (optional)
          </label>
          <input
            id="timer-micro-goal"
            type="text"
            maxLength={100}
            value={draft.microGoal}
            onChange={(e) => onChangeMicroGoal(e.target.value)}
            placeholder="e.g. Finish NCERT Exercise 4.2 questions 1–6"
            className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
          />
        </div>

        <button
          type="button"
          onClick={onStart}
          className="w-full inline-flex items-center justify-center gap-2 h-12 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-base font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          Start Focus Block
        </button>
      </section>
    </div>
  );
}
