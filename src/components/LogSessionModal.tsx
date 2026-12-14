import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  QUALITY_LABELS,
  QUALITY_ORDER,
  TRACKS,
} from '../domain/studyLogic';
import type { FocusQuality, Subject, TrackId } from '../domain/types';

interface LogSessionModalProps {
  open: boolean;
  todayKey: string;
  initialTrack: TrackId;
  initialSubjectId: string;
  subjects: Subject[];
  onClose: () => void;
  onSubmit: (payload: {
    track: TrackId;
    subjectId: string;
    minutes: number;
    dateKey: string;
    microGoal: string;
    quality: FocusQuality;
  }) => void;
}

export function LogSessionModal({
  open,
  todayKey,
  initialTrack,
  initialSubjectId,
  subjects,
  onClose,
  onSubmit,
}: LogSessionModalProps) {
  const [track, setTrack] = useState<TrackId>(initialTrack);
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [minutes, setMinutes] = useState('45');
  const [dateKey, setDateKey] = useState(todayKey);
  const [microGoal, setMicroGoal] = useState('');
  const [quality, setQuality] = useState<FocusQuality>('steady');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTrack(initialTrack);
    setSubjectId(initialSubjectId);
    setDateKey(todayKey);
    setMicroGoal('');
    setQuality('steady');
    setError('');
  }, [open, initialTrack, initialSubjectId, todayKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trackSubjects = subjects.filter((s) => s.track === track && !s.archived);
  const resolvedSubjectId = trackSubjects.some((s) => s.id === subjectId)
    ? subjectId
    : trackSubjects[0]?.id ?? '';

  const handleTrackChange = (nextTrack: TrackId) => {
    setTrack(nextTrack);
    const first = subjects.find((s) => s.track === nextTrack && !s.archived);
    if (first) setSubjectId(first.id);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Math.round(Number(minutes));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 720) {
      setError('Enter a duration between 1 and 720 minutes.');
      return;
    }
    if (!dateKey || dateKey > todayKey) {
      setError('Choose today or an earlier date.');
      return;
    }
    if (!resolvedSubjectId) {
      setError('Add at least one active subject for this track in Goals.');
      return;
    }
    onSubmit({
      track,
      subjectId: resolvedSubjectId,
      minutes: parsed,
      dateKey,
      microGoal: microGoal.trim().slice(0, 100),
      quality,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-session-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="log-session-title"
            className="text-lg font-semibold text-[var(--ink)]"
          >
            Log past session
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="manual-track"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Track
              </label>
              <select
                id="manual-track"
                value={track}
                onChange={(e) => handleTrackChange(e.target.value as TrackId)}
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
                htmlFor="manual-subject"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Subject
              </label>
              <select
                id="manual-subject"
                value={resolvedSubjectId}
                onChange={(e) => setSubjectId(e.target.value)}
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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="manual-minutes"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Duration (minutes)
              </label>
              <input
                id="manual-minutes"
                type="number"
                min={1}
                max={720}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="manual-date"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Date
              </label>
              <input
                id="manual-date"
                type="date"
                max={todayKey}
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--muted)]">
              Focus quality
            </span>
            <div className="grid grid-cols-3 gap-2">
              {QUALITY_ORDER.map((q) => {
                const active = quality === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuality(q)}
                    aria-pressed={active}
                    className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)] font-semibold'
                        : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {QUALITY_LABELS[q]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="manual-note"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              What did you cover? (optional)
            </label>
            <input
              id="manual-note"
              type="text"
              maxLength={100}
              value={microGoal}
              onChange={(e) => setMicroGoal(e.target.value)}
              placeholder="e.g. Organic nomenclature coaching revision"
              className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[var(--danger)]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg text-sm font-medium text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              Save Session
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
