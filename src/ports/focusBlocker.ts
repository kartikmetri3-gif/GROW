import type { TrackId } from '../domain/types';

export interface FocusBlockerSessionPayload {
  track: TrackId;
  subjectName: string;
  plannedMinutes: number;
  blockedApps: string[];
}

/**
 * Decoupled session lifecycle contract for Goal 4 (Future Native Android Phase).
 * When ported to Flutter / React Native / Kotlin, swap the web no-op adapter
 * with a bridge connected to Android's AccessibilityService overlay wall.
 */
export interface FocusBlockerPort {
  readonly isSupported: boolean;
  onSessionStart(payload: FocusBlockerSessionPayload): void;
  onSessionPause(): void;
  onSessionResume(payload: FocusBlockerSessionPayload): void;
  onSessionComplete(): void;
  onSessionCancel(): void;
}

export const webNoOpFocusBlocker: FocusBlockerPort = {
  isSupported: false,
  onSessionStart() {
    // Web browsers cannot overlay or block external native apps.
  },
  onSessionPause() {
    // No-op on web.
  },
  onSessionResume() {
    // No-op on web.
  },
  onSessionComplete() {
    // No-op on web.
  },
  onSessionCancel() {
    // No-op on web.
  },
};
