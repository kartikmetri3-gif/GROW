import { Shield } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatClock,
  formatTimeOfDay,
  getLocalDateKey,
  URGE_OUTCOME_OPTIONS,
  URGE_TRIGGER_OPTIONS,
  URGE_TYPE_OPTIONS,
} from '../domain/studyLogic';
import type {
  TrackId,
  UrgeOutcome,
  UrgeTrigger,
  UrgeType,
} from '../domain/types';

interface UrgeShieldModalProps {
  open: boolean;
  activeTrack: TrackId;
  onClose: () => void;
  onSaveUrge: (payload: {
    timestamp: number;
    dateKey: string;
    hour: number;
    urgeType: UrgeType;
    trigger: UrgeTrigger;
    outcome: UrgeOutcome;
    waitedSeconds: number;
    track: TrackId;
  }) => void;
  onStartBounceBack?: () => void;
}

// 4 complete 16-second Box Breathing cycles (4s Breathe in -> 4s Hold -> 4s Breathe out -> 4s Hold)
const BOX_PHASE_SECONDS = 4;
const BOX_CYCLE_SECONDS = BOX_PHASE_SECONDS * 4;
const WAVE_DURATION_SECONDS = BOX_CYCLE_SECONDS * 4; // 64s

const BOX_PHASES = [
  { label: 'Breathe in', hint: 'Slowly through your nose' },
  { label: 'Hold', hint: 'Keep shoulders relaxed' },
  { label: 'Breathe out', hint: 'Steady, unhurried exhale' },
  { label: 'Hold', hint: 'Pause calmly at the bottom' },
] as const;

export function UrgeShieldModal({
  open,
  activeTrack,
  onClose,
  onSaveUrge,
  onStartBounceBack,
}: UrgeShieldModalProps) {
  const [openedAt, setOpenedAt] = useState<number>(() => Date.now());
  const [elapsedMs, setElapsedMs] = useState(0);
  const [urgeType, setUrgeType] = useState<UrgeType>('reels_shorts');
  const [trigger, setTrigger] = useState<UrgeTrigger>('stuck_hard');
  const [outcome, setOutcome] = useState<UrgeOutcome>('resisted');
  const [slipBackupStep, setSlipBackupStep] = useState(false);

  useEffect(() => {
    if (!open) return;
    const now = Date.now();
    setOpenedAt(now);
    setElapsedMs(0);
    setUrgeType('reels_shorts');
    setTrigger('stuck_hard');
    setOutcome('resisted');
    setSlipBackupStep(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      const nextElapsed = Math.min(
        WAVE_DURATION_SECONDS * 1000,
        Math.max(0, Date.now() - openedAt)
      );
      setElapsedMs(nextElapsed);
    }, 50);
    return () => window.clearInterval(id);
  }, [open, openedAt]);

  if (!open) return null;

  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const remainingSeconds = Math.max(0, WAVE_DURATION_SECONDS - elapsedSeconds);
  const isLocked = remainingSeconds > 0;

  // Box breathing phase math
  const cycleMs = (elapsedMs % (BOX_CYCLE_SECONDS * 1000));
  const phaseDurationMs = BOX_PHASE_SECONDS * 1000;
  const phaseIndex = isLocked
    ? Math.min(3, Math.floor(cycleMs / phaseDurationMs))
    : 0;
  const phaseProgress = isLocked
    ? (cycleMs % phaseDurationMs) / phaseDurationMs
    : 1;
  const phaseSecondsLeft = isLocked
    ? Math.max(1, Math.ceil((phaseDurationMs - (cycleMs % phaseDurationMs)) / 1000))
    : 0;

  // Coordinates along a 120x120 SVG box (from (36, 36) to (156, 156))
  const boxMin = 36;
  const boxSize = 120;
  const boxMax = boxMin + boxSize;
  let dotX = boxMin;
  let dotY = boxMin;

  if (!isLocked) {
    dotX = boxMin;
    dotY = boxMin;
  } else if (phaseIndex === 0) {
    // Top edge: left -> right (Breathe in)
    dotX = boxMin + boxSize * phaseProgress;
    dotY = boxMin;
  } else if (phaseIndex === 1) {
    // Right edge: top -> bottom (Hold)
    dotX = boxMax;
    dotY = boxMin + boxSize * phaseProgress;
  } else if (phaseIndex === 2) {
    // Bottom edge: right -> left (Breathe out)
    dotX = boxMax - boxSize * phaseProgress;
    dotY = boxMax;
  } else {
    // Left edge: bottom -> top (Hold)
    dotX = boxMin;
    dotY = boxMax - boxSize * phaseProgress;
  }

  const triggerMeta = URGE_TRIGGER_OPTIONS.find((t) => t.id === trigger);
  const activePhase = BOX_PHASES[phaseIndex];

  const handleSave = (chosenOutcome: UrgeOutcome) => {
    if (isLocked) return;
    const dt = new Date(openedAt);
    onSaveUrge({
      timestamp: openedAt,
      dateKey: getLocalDateKey(dt),
      hour: dt.getHours(),
      urgeType,
      trigger,
      outcome: chosenOutcome,
      waitedSeconds: WAVE_DURATION_SECONDS,
      track: activeTrack,
    });
    if (chosenOutcome === 'slipped') {
      setSlipBackupStep(true);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="urge-shield-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5 max-h-[94vh] overflow-y-auto">
        {/* Header (no X escape button so urges cannot be skipped impulsively) */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-tint)] text-[var(--primary)]">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="space-y-0.5">
              <h2
                id="urge-shield-title"
                className="text-lg font-semibold text-[var(--ink)]"
              >
                Urge Shield
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Logged at{' '}
                <span className="font-mono-tabular font-medium text-[var(--ink)]">
                  {formatTimeOfDay(openedAt)}
                </span>
                <span aria-hidden="true"> · </span>
                {isLocked
                  ? 'Complete box breathing to unlock'
                  : 'Wave cleared — log your choice below'}
              </p>
            </div>
          </div>

          <span className="font-mono-tabular text-sm font-semibold text-[var(--ink)] shrink-0 pt-1">
            {formatClock(remainingSeconds)}
          </span>
        </div>

        {slipBackupStep ? (
          <div className="space-y-4 rounded-xl border border-[var(--warning)]/45 bg-[var(--warning-tint)] p-5">
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-[var(--ink)]">
                Slip Backup Activated
              </h3>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                Your slip was logged without judgment. Psychology shows the
                danger isn&apos;t one slip — it&apos;s giving up for the rest of
                the day. Reset your momentum right now with one tiny 5-minute
                Ignition block.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {onStartBounceBack && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartBounceBack();
                  }}
                  className="h-10 px-4 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  Start 5m Bounce-Back
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Visual 4-4-4-4 Box Breathing Guide */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-4 flex flex-col items-center space-y-2">
              <svg
                viewBox="0 0 192 192"
                className="w-48 h-48 select-none"
                role="img"
                aria-label="Box breathing guide"
              >
                {/* Base square */}
                <rect
                  x={boxMin}
                  y={boxMin}
                  width={boxSize}
                  height={boxSize}
                  rx="6"
                  fill="var(--surface)"
                  stroke="var(--border-strong)"
                  strokeWidth="2"
                />

                {/* Active edge highlight */}
                {isLocked && phaseIndex === 0 && (
                  <line
                    x1={boxMin}
                    y1={boxMin}
                    x2={dotX}
                    y2={boxMin}
                    stroke="var(--primary)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                )}
                {isLocked && phaseIndex === 1 && (
                  <line
                    x1={boxMax}
                    y1={boxMin}
                    x2={boxMax}
                    y2={dotY}
                    stroke="var(--primary)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                )}
                {isLocked && phaseIndex === 2 && (
                  <line
                    x1={boxMax}
                    y1={boxMax}
                    x2={dotX}
                    y2={boxMax}
                    stroke="var(--primary)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                )}
                {isLocked && phaseIndex === 3 && (
                  <line
                    x1={boxMin}
                    y1={boxMax}
                    x2={boxMin}
                    y2={dotY}
                    stroke="var(--primary)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                )}

                {/* Completed highlight around box when finished */}
                {!isLocked && (
                  <rect
                    x={boxMin}
                    y={boxMin}
                    width={boxSize}
                    height={boxSize}
                    rx="6"
                    fill="none"
                    stroke="var(--success)"
                    strokeWidth="3"
                  />
                )}

                {/* Edge labels: Top = Breathe in, Right = Hold, Bottom = Breathe out, Left = Hold */}
                <text
                  x={96}
                  y={22}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isLocked && phaseIndex === 0 ? '700' : '500'}
                  fill={
                    isLocked && phaseIndex === 0
                      ? 'var(--primary)'
                      : 'var(--muted)'
                  }
                >
                  Breathe in
                </text>

                <text
                  x={172}
                  y={96}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isLocked && phaseIndex === 1 ? '700' : '500'}
                  fill={
                    isLocked && phaseIndex === 1
                      ? 'var(--primary)'
                      : 'var(--muted)'
                  }
                  transform="rotate(90 172 96)"
                >
                  Hold
                </text>

                <text
                  x={96}
                  y={176}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isLocked && phaseIndex === 2 ? '700' : '500'}
                  fill={
                    isLocked && phaseIndex === 2
                      ? 'var(--primary)'
                      : 'var(--muted)'
                  }
                >
                  Breathe out
                </text>

                <text
                  x={20}
                  y={96}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isLocked && phaseIndex === 3 ? '700' : '500'}
                  fill={
                    isLocked && phaseIndex === 3
                      ? 'var(--primary)'
                      : 'var(--muted)'
                  }
                  transform="rotate(-90 20 96)"
                >
                  Hold
                </text>

                {/* Center instruction */}
                <text
                  x={96}
                  y={92}
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="600"
                  fill={isLocked ? 'var(--ink)' : 'var(--success)'}
                >
                  {isLocked ? activePhase.label : 'Wave passed'}
                </text>
                <text
                  x={96}
                  y={113}
                  textAnchor="middle"
                  fontSize="13"
                  fontFamily="JetBrains Mono, monospace"
                  fill="var(--muted)"
                >
                  {isLocked ? `${phaseSecondsLeft}s` : 'Ready'}
                </text>

                {/* Tracing guide dot */}
                {isLocked && (
                  <circle
                    cx={dotX}
                    cy={dotY}
                    r="6"
                    fill="var(--primary)"
                    stroke="var(--surface)"
                    strokeWidth="2"
                  />
                )}
              </svg>

              <p className="text-xs text-[var(--muted)] text-center">
                {isLocked
                  ? activePhase.hint
                  : 'Your mind is calmer now. Choose what you did below.'}
              </p>
            </div>

            {/* Quick 2-tap data capture (usable during breathing) */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--muted)]">
                  1. What is pulling your attention?
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {URGE_TYPE_OPTIONS.map((opt) => {
                    const active = urgeType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setUrgeType(opt.id)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                          active
                            ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)] font-semibold'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--muted)]">
                  2. What triggered it right now?
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {URGE_TRIGGER_OPTIONS.map((opt) => {
                    const active = trigger === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTrigger(opt.id)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                          active
                            ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)] font-semibold'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Smart redirect suggestion */}
              {triggerMeta && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs text-[var(--ink)]">
                  <span className="font-semibold text-[var(--primary)]">
                    Try instead:{' '}
                  </span>
                  <span className="text-[var(--muted)]">{triggerMeta.redirect}</span>
                </div>
              )}

              {/* Outcome selection (unlocked once breathing completes) */}
              <div className="space-y-2 pt-1">
                <span className="block text-xs font-medium text-[var(--muted)]">
                  {isLocked
                    ? `3. Unlocks in ${remainingSeconds}s after box breathing`
                    : '3. What did you choose? (tap to save & return)'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {URGE_OUTCOME_OPTIONS.map((opt) => {
                    const isSelected = outcome === opt.id;
                    let styleClass =
                      'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-hover)]';
                    if (opt.id === 'resisted') {
                      styleClass =
                        'border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)] font-semibold hover:opacity-90';
                    } else if (opt.id === 'short_break') {
                      styleClass =
                        'border-[var(--warning)] bg-[var(--warning-tint)] text-[var(--warning)] font-medium hover:opacity-90';
                    } else if (isSelected) {
                      styleClass =
                        'border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)] font-medium';
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isLocked}
                        onClick={() => {
                          setOutcome(opt.id);
                          handleSave(opt.id);
                        }}
                        className={`py-2.5 px-3 rounded-lg border text-xs whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${styleClass}`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
