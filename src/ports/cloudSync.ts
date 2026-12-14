import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { createDefaultDailyGoals } from '../domain/studyLogic';
import type {
  DailyGoal,
  FocusQuality,
  GrowState,
  QuestionPaperEntry,
  StudySession,
  Subject,
  TestMarkEntry,
  UrgeEvent,
} from '../domain/types';
import { STARTER_SUBJECTS } from './studyRepository';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';

function sanitizeDisplayName(user: User): string {
  const raw = user.displayName?.trim() || user.email?.split('@')[0] || 'Student';
  return raw.slice(0, 100);
}

function sanitizeEmail(user: User): string {
  const raw = user.email?.trim() || 'student@grow.local';
  return raw.slice(0, 254);
}

function sanitizeWorkspaceFields(user: User, state: GrowState) {
  const daily = Math.max(15, Math.min(960, Math.round(state.settings.dailyTargetMinutes)));
  const minViable = Math.max(
    5,
    Math.min(daily, Math.round(state.settings.minimumViableMinutes))
  );
  const freezes = Math.max(
    0,
    Math.min(3, Math.round(state.settings.weeklyFreezeAllowance))
  );

  return {
    displayName: sanitizeDisplayName(user),
    email: sanitizeEmail(user),
    settings: {
      dailyTargetMinutes: daily,
      minimumViableMinutes: minViable,
      weeklyFreezeAllowance: freezes,
      weeklyTrackTargetMinutes: {
        pu1: Math.max(0, Math.min(4800, Math.round(state.settings.weeklyTrackTargetMinutes.pu1))),
        jee: Math.max(0, Math.min(4800, Math.round(state.settings.weeklyTrackTargetMinutes.jee))),
        python: Math.max(0, Math.min(4800, Math.round(state.settings.weeklyTrackTargetMinutes.python))),
      },
      soundEnabled: Boolean(state.settings.soundEnabled),
      notificationsEnabled: Boolean(state.settings.notificationsEnabled),
      theme: state.settings.theme,
    },
    rankTarget: state.rankTarget
      ? {
          targetRankId: state.rankTarget.targetRankId.slice(0, 40),
          deadlineDateKey: state.rankTarget.deadlineDateKey,
        }
      : null,
    subjects: state.subjects.slice(0, 40),
    freezeDates: state.freezeDates.slice(-400),
    horizonGoals: state.horizonGoals.slice(0, 30),
    blockerPreferences: {
      enabledForNative: Boolean(state.blockerPreferences.enabledForNative),
      blockedApps: state.blockerPreferences.blockedApps
        .map((a) => a.slice(0, 60))
        .slice(0, 20),
    },
  };
}

function formatSessionPayload(uid: string, session: StudySession) {
  const planned = Math.max(1, Math.min(720, Math.round(session.plannedMinutes)));
  const actual = Math.max(1, Math.min(720, Math.round(session.actualMinutes)));
  const startedAt = Math.max(1, Math.round(session.startedAt));
  const endedAt = Math.max(startedAt, Math.round(session.endedAt));
  return {
    uid,
    id: session.id,
    track: session.track,
    subjectId: session.subjectId.slice(0, 128),
    subjectName: session.subjectName.slice(0, 64),
    mode: session.mode,
    plannedMinutes: planned,
    actualMinutes: actual,
    microGoal: session.microGoal.slice(0, 120),
    quality: session.quality,
    dateKey: session.dateKey,
    startedAt,
    endedAt,
  };
}

function formatUrgePayload(uid: string, urge: UrgeEvent) {
  return {
    uid,
    id: urge.id,
    timestamp: Math.max(1, Math.round(urge.timestamp)),
    dateKey: urge.dateKey,
    hour: Math.max(0, Math.min(23, Math.round(urge.hour))),
    urgeType: urge.urgeType,
    trigger: urge.trigger,
    outcome: urge.outcome,
    waitedSeconds: Math.max(0, Math.min(600, Math.round(urge.waitedSeconds))),
    track: urge.track,
  };
}

function formatMarkPayload(uid: string, mark: TestMarkEntry) {
  const maxMarks = Math.max(1, Math.min(1000, mark.maxMarks));
  const scoredMarks = Math.max(0, Math.min(maxMarks, mark.scoredMarks));
  const percentage = Math.max(0, Math.min(100, (scoredMarks / maxMarks) * 100));
  return {
    uid,
    id: mark.id,
    subject: mark.subject,
    testName: mark.testName.slice(0, 64),
    scoredMarks,
    maxMarks,
    percentage,
    dateKey: mark.dateKey,
    createdAt: Math.max(1, Math.round(mark.createdAt)),
  };
}

function formatQuestionPaperPayload(uid: string, paper: QuestionPaperEntry) {
  return {
    uid,
    id: paper.id,
    track: paper.track,
    subject: paper.subject,
    title: paper.title.slice(0, 80),
    dateKey: paper.dateKey,
    fileName: (paper.fileName || '').slice(0, 120),
    hasLocalPdf: Boolean(paper.hasLocalPdf),
    createdAt: Math.max(1, Math.round(paper.createdAt)),
  };
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function loadOrMigrateCloudWorkspace(
  user: User,
  localState: GrowState,
  todayKey: string
): Promise<{ state: GrowState; migratedLocal: boolean }> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!userSnap.exists()) {
    const baseFields = sanitizeWorkspaceFields(user, localState);
    try {
      await setDoc(userRef, {
        uid,
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    const goalEntries = Object.entries(localState.dailyGoalsByDate).slice(-60);
    for (const [dateKey, goals] of goalEntries) {
      if (goals.length >= 3 && goals.length <= 8) {
        await syncDailyGoalSet(uid, dateKey, goals);
      }
    }

    for (const session of localState.sessions.slice(0, 200)) {
      await syncCreateSession(uid, session);
    }

    for (const urge of localState.urgeEvents.slice(0, 150)) {
      await syncCreateUrge(uid, urge);
    }

    for (const mark of localState.testMarks.slice(0, 150)) {
      await syncCreateMark(uid, mark);
    }

    for (const paper of localState.questionPapers.slice(0, 150)) {
      await syncCreateQuestionPaper(uid, paper);
    }

    return { state: localState, migratedLocal: true };
  }

  const data = userSnap.data();

  const dailyGoalsPath = `users/${uid}/dailyGoals`;
  let goalsSnap;
  try {
    goalsSnap = await getDocs(query(collection(db, dailyGoalsPath), limit(90)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, dailyGoalsPath);
  }
  const dailyGoalsByDate: Record<string, DailyGoal[]> = {
    [todayKey]: createDefaultDailyGoals(todayKey),
  };
  goalsSnap.forEach((docSnap) => {
    const docData = docSnap.data();
    if (
      typeof docData.dateKey === 'string' &&
      Array.isArray(docData.goals) &&
      docData.goals.length >= 3 &&
      docData.goals.length <= 8
    ) {
      dailyGoalsByDate[docData.dateKey] = docData.goals as DailyGoal[];
    }
  });

  const sessionsPath = `users/${uid}/sessions`;
  let sessionsSnap;
  try {
    sessionsSnap = await getDocs(
      query(
        collection(db, sessionsPath),
        orderBy('endedAt', 'desc'),
        limit(300)
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, sessionsPath);
  }
  const sessions: StudySession[] = sessionsSnap.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      id: String(d.id),
      track: d.track,
      subjectId: String(d.subjectId),
      subjectName: String(d.subjectName),
      mode: d.mode,
      plannedMinutes: Number(d.plannedMinutes),
      actualMinutes: Number(d.actualMinutes),
      microGoal: String(d.microGoal ?? ''),
      quality: d.quality,
      dateKey: String(d.dateKey),
      startedAt: Number(d.startedAt),
      endedAt: Number(d.endedAt),
    };
  });

  const urgesPath = `users/${uid}/urges`;
  let urgesSnap;
  try {
    urgesSnap = await getDocs(
      query(
        collection(db, urgesPath),
        orderBy('timestamp', 'desc'),
        limit(200)
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, urgesPath);
  }
  const urgeEvents: UrgeEvent[] = urgesSnap.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      id: String(d.id),
      timestamp: Number(d.timestamp),
      dateKey: String(d.dateKey),
      hour: Number(d.hour),
      urgeType: d.urgeType,
      trigger: d.trigger,
      outcome: d.outcome,
      waitedSeconds: Number(d.waitedSeconds),
      track: d.track,
    };
  });

  const marksPath = `users/${uid}/marks`;
  let marksSnap;
  try {
    marksSnap = await getDocs(
      query(
        collection(db, marksPath),
        orderBy('createdAt', 'desc'),
        limit(200)
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, marksPath);
  }
  const testMarks: TestMarkEntry[] = marksSnap.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      id: String(d.id),
      subject: d.subject,
      testName: String(d.testName),
      scoredMarks: Number(d.scoredMarks),
      maxMarks: Number(d.maxMarks),
      percentage: Number(d.percentage),
      dateKey: String(d.dateKey),
      createdAt: Number(d.createdAt),
    };
  });

  const papersPath = `users/${uid}/questionPapers`;
  let papersSnap;
  try {
    papersSnap = await getDocs(
      query(
        collection(db, papersPath),
        orderBy('createdAt', 'desc'),
        limit(200)
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, papersPath);
  }
  const questionPapers: QuestionPaperEntry[] = papersSnap.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      id: String(d.id),
      track: d.track,
      subject: d.subject,
      title: String(d.title),
      dateKey: String(d.dateKey),
      fileName: String(d.fileName ?? ''),
      hasLocalPdf: Boolean(d.hasLocalPdf),
      createdAt: Number(d.createdAt),
    };
  });

  const hydrated: GrowState = {
    version: 1,
    settings: {
      ...localState.settings,
      ...(data.settings ?? {}),
      notificationsEnabled: Boolean(data.settings?.notificationsEnabled),
      weeklyTrackTargetMinutes: {
        ...localState.settings.weeklyTrackTargetMinutes,
        ...(data.settings?.weeklyTrackTargetMinutes ?? {}),
      },
    },
    rankTarget: data.rankTarget ?? null,
    subjects: (() => {
      const raw = (
        Array.isArray(data.subjects) && data.subjects.length > 0
          ? (data.subjects as Subject[])
          : localState.subjects
      ).filter((s: Subject) => s.id !== 'pu1-english');
      const ids = new Set(raw.map((s: Subject) => s.id));
      const missing = STARTER_SUBJECTS.filter((s: Subject) => !ids.has(s.id));
      return [...raw, ...missing];
    })(),
    dailyGoalsByDate,
    horizonGoals: Array.isArray(data.horizonGoals) ? data.horizonGoals : [],
    freezeDates: Array.isArray(data.freezeDates) ? data.freezeDates : [],
    sessions,
    urgeEvents,
    testMarks,
    questionPapers,
    blockerPreferences: {
      ...localState.blockerPreferences,
      ...(data.blockerPreferences ?? {}),
    },
  };

  return { state: hydrated, migratedLocal: false };
}

export async function syncWorkspaceDoc(
  user: User,
  state: GrowState
): Promise<void> {
  const path = `users/${user.uid}`;
  const fields = sanitizeWorkspaceFields(user, state);
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncDailyGoalSet(
  uid: string,
  dateKey: string,
  goals: DailyGoal[]
): Promise<void> {
  if (goals.length < 3 || goals.length > 8) return;
  const path = `users/${uid}/dailyGoals/${dateKey}`;
  try {
    await setDoc(doc(db, 'users', uid, 'dailyGoals', dateKey), {
      uid,
      dateKey,
      goals: goals.map((g) => ({
        id: g.id,
        slot: g.slot,
        title: g.title.slice(0, 120),
        track: g.track,
        completed: Boolean(g.completed),
      })),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCreateSession(
  uid: string,
  session: StudySession
): Promise<void> {
  const path = `users/${uid}/sessions/${session.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'sessions', session.id), {
      ...formatSessionPayload(uid, session),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncUpdateSession(
  uid: string,
  sessionId: string,
  quality: FocusQuality,
  microGoal: string
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      quality,
      microGoal: microGoal.slice(0, 120),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncDeleteSession(
  uid: string,
  sessionId: string
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncCreateUrge(
  uid: string,
  urge: UrgeEvent
): Promise<void> {
  const path = `users/${uid}/urges/${urge.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'urges', urge.id), {
      ...formatUrgePayload(uid, urge),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncDeleteUrge(
  uid: string,
  urgeId: string
): Promise<void> {
  const path = `users/${uid}/urges/${urgeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'urges', urgeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncCreateMark(
  uid: string,
  mark: TestMarkEntry
): Promise<void> {
  const path = `users/${uid}/marks/${mark.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'marks', mark.id), {
      ...formatMarkPayload(uid, mark),
      serverCreatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncDeleteMark(
  uid: string,
  markId: string
): Promise<void> {
  const path = `users/${uid}/marks/${markId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'marks', markId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncCreateQuestionPaper(
  uid: string,
  paper: QuestionPaperEntry
): Promise<void> {
  const path = `users/${uid}/questionPapers/${paper.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'questionPapers', paper.id), {
      ...formatQuestionPaperPayload(uid, paper),
      serverCreatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncDeleteQuestionPaper(
  uid: string,
  paperId: string
): Promise<void> {
  const path = `users/${uid}/questionPapers/${paperId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'questionPapers', paperId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
