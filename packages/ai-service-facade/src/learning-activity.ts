import type { LearningGoal } from '@app/shared-types';

export interface LearningActivitySession {
  date: string;
  totalSeconds: number;
  goalMinutes: LearningGoal | null;
}

export function isLocalDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function previousDay(value: string) {
  return new Date(Date.parse(`${value}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10);
}

export function learningActivitySnapshot(
  sessions: Record<string, LearningActivitySession> | undefined,
  goalMinutes: LearningGoal | null,
  today: string,
) {
  const byDay = new Map<string, { seconds: number; goalMinutes: LearningGoal | null }>();
  for (const session of Object.values(sessions ?? {})) {
    const day = byDay.get(session.date) ?? { seconds: 0, goalMinutes: session.goalMinutes };
    day.seconds += session.totalSeconds;
    if (session.goalMinutes !== null) day.goalMinutes = session.goalMinutes;
    byDay.set(session.date, day);
  }

  const seconds = byDay.get(today)?.seconds ?? 0;
  const goalMet = goalMinutes !== null && seconds >= goalMinutes * 60;
  let streak = 0;
  let date = goalMet ? today : previousDay(today);
  for (;;) {
    const day = byDay.get(date);
    const target = date === today ? goalMinutes : day?.goalMinutes ?? null;
    if (!day || target === null || day.seconds < target * 60) break;
    streak += 1;
    date = previousDay(date);
  }
  return { todaySeconds: seconds, goalMet, streak };
}
