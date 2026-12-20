import { DatabaseSync } from 'node:sqlite';
import { Store, deserializeUser, serializeUser } from './store.ts';
import type { UserRecord } from './store.ts';
import { DEFAULT_PROFILE } from '@app/shared-types';

/**
 * Lưu bền bằng SQLite có sẵn trong Node 22 (không thêm dependency; còn ghi cảnh báo "experimental").
 * Mỗi người dùng = một dòng JSON; ghi lại sau mỗi thay đổi (write-through). Đủ cho quy mô đồ án.
 */
export class SqliteStore extends Store {
  private db: DatabaseSync;
  constructor(path: string) {
    super();
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS imported_guests (guest_id TEXT PRIMARY KEY, account_id TEXT NOT NULL)`);
  }
  protected override load(id: string): UserRecord | null {
    const row = this.db.prepare('SELECT data FROM users WHERE id = ?').get(id) as { data: string } | undefined;
    try { return row ? deserializeUser(row.data) : null; } catch { return null; } // dữ liệu hỏng: bắt đầu lại, không sập server
  }
  override save(id: string): void {
    const u = this.users.get(id); if (!u) return;
    this.db.prepare('INSERT INTO users (id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
      .run(id, serializeUser(u), new Date().toISOString());
  }
  override close(): void { this.db.close(); }

  importGuest(guestId: string, accountKey: string): boolean {
    const guest = this.load(guestId);
    if (!guest) return false;
    // Maintain the live record object, since another completed turn may hold a reference.
    const current = this.get(accountKey);
    const merged = deserializeUser(serializeUser(current));
    if (Object.keys(DEFAULT_PROFILE).every(key => current.profile[key as keyof typeof DEFAULT_PROFILE] === DEFAULT_PROFILE[key as keyof typeof DEFAULT_PROFILE])) {
      merged.profile = guest.profile;
    }
    for (const [scenario, turns] of Object.entries(guest.turns)) merged.turns[scenario] = (merged.turns[scenario] ?? 0) + turns;
    merged.markedDone = new Set([...merged.markedDone, ...guest.markedDone]);
    merged.sessions = [...merged.sessions, ...guest.sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    merged.addressingErrors += guest.addressingErrors;
    for (const [lessonId, count] of Object.entries(guest.lessonAnswers ?? {})) {
      const answers = merged.lessonAnswers ??= {};
      answers[lessonId] = Math.max(answers[lessonId] ?? 0, count);
    }
    for (const [scenario, history] of Object.entries(guest.history)) merged.history[scenario] ??= history;
    for (const [lessonId, date] of Object.entries(guest.lessonCompletedAt ?? {})) {
      const dates = merged.lessonCompletedAt ??= {};
      if (!dates[lessonId] || date < dates[lessonId]) dates[lessonId] = date;
    }
    merged.goalMinutes ??= guest.goalMinutes;
    const activitySessions = merged.learningActivitySessions ??= {};
    for (const [sessionId, session] of Object.entries(guest.learningActivitySessions ?? {})) {
      const existing = activitySessions[sessionId];
      if (!existing || session.totalSeconds > existing.totalSeconds) activitySessions[sessionId] = session;
    }
    const attempts = merged.practiceAttempts ??= [];
    const attemptIds = new Set(attempts.map(item => item.id));
    for (const item of guest.practiceAttempts ?? []) if (!attemptIds.has(item.id)) attempts.push(item);
    attempts.sort((a, b) => a.attemptedAt.localeCompare(b.attemptedAt));
    if (attempts.length > 1000) attempts.splice(0, attempts.length - 1000);
    for (const [cardId, state] of Object.entries(guest.reviewCards ?? {})) {
      const schedules = merged.reviewCards ??= {};
      const current = schedules[cardId as keyof typeof schedules];
      if (!current || state.repetitions > current.repetitions ||
        (state.repetitions === current.repetitions && (!state.dueAt || (current.dueAt !== null && state.dueAt < current.dueAt)))) {
        schedules[cardId as keyof typeof schedules] = state;
      }
    }
    const guestArchive = guest.archive ?? Object.entries(guest.history).flatMap(([scenarioId, history]) => {
      const time = guest.sessions.filter(session => session.scenarioId === scenarioId).at(-1)?.startedAt ?? new Date().toISOString();
      return history.flatMap((item, index) => {
        if (item.role !== 'assistant') return [];
        const input = history[index - 1];
        return [{ scenarioId, time, input: input?.role === 'user' ? input.text : '', reply: item.text.split('\nInteractive question:')[0] }];
      });
    });
    merged.archive = [...(merged.archive ?? []), ...guestArchive];
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const claim = this.db.prepare('INSERT OR IGNORE INTO imported_guests VALUES (?,?)').run(guestId, accountKey);
      if (!claim.changes) {
        this.db.exec('ROLLBACK');
        return false;
      }
      this.db.prepare('INSERT INTO users VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at')
        .run(accountKey, serializeUser(merged), new Date().toISOString());
      this.db.exec('COMMIT');
      Object.assign(current, merged);
      return true;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
}
