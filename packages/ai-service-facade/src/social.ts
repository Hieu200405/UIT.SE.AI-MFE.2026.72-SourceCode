import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { FriendCall, FriendMessage, StudyFriend } from '@app/shared-types';

type Status = 'pending' | 'accepted';
type Person = { id: string; username: string | null };
type Session = { id: string; caller: string; offer: string; answer: string | null; expires: number };
type Link = { id: string; sender: string; recipient: string; status: Status };

export class Social {
  private db: DatabaseSync;
  private calls = new Map<string, Session>();
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS friend_links (
        id TEXT PRIMARY KEY,
        sender TEXT NOT NULL REFERENCES accounts(id),
        recipient TEXT NOT NULL REFERENCES accounts(id),
        status TEXT NOT NULL CHECK(status IN ('pending', 'accepted')),
        CHECK(sender <> recipient)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS friend_pair ON friend_links(min(sender, recipient), max(sender, recipient));
      CREATE INDEX IF NOT EXISTS friend_sender ON friend_links(sender);
      CREATE INDEX IF NOT EXISTS friend_recipient ON friend_links(recipient);
      CREATE TABLE IF NOT EXISTS friend_messages (
        id TEXT PRIMARY KEY,
        link_id TEXT NOT NULL REFERENCES friend_links(id),
        author TEXT NOT NULL REFERENCES accounts(id),
        text TEXT NOT NULL,
        sent_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS message_thread ON friend_messages(link_id);
    `);
  }

  close() { this.db.close(); }

  links(userId: string): StudyFriend[] {
    const rows = this.db.prepare(`
      SELECT l.id, l.sender, l.status, a.username FROM friend_links AS l
      JOIN accounts AS a ON a.id = CASE WHEN l.sender = ? THEN l.recipient ELSE l.sender END
      WHERE l.sender = ? OR l.recipient = ? ORDER BY l.rowid DESC
    `).all(userId, userId, userId) as (Pick<Link, 'id' | 'sender' | 'status'> & Pick<Person, 'username'>)[];
    return rows.map(row => ({
      id: row.id,
      username: row.username,
      relationship: row.status === 'accepted' ? 'friend' : row.sender === userId ? 'outgoing' : 'incoming',
    }));
  }

  find(userId: string, username: string): Person | undefined {
    return this.db.prepare('SELECT id, username FROM accounts WHERE username = ? AND id <> ?').get(username, userId) as Person | undefined;
  }

  invite(userId: string, username: string): boolean {
    const target = this.find(userId, username);
    if (!target) return false;
    this.db.prepare("INSERT OR IGNORE INTO friend_links VALUES (?, ?, ?, 'pending')").run(randomUUID(), userId, target.id);
    return true;
  }

  accept(userId: string, linkId: string): boolean {
    return !!this.db.prepare("UPDATE friend_links SET status = 'accepted' WHERE id = ? AND recipient = ?")
      .run(linkId, userId).changes;
  }

  private thread(userId: string, id: string): boolean {
    return !!this.db.prepare("SELECT id FROM friend_links WHERE id = ? AND status = 'accepted' AND (sender = ? OR recipient = ?)")
      .get(id, userId, userId);
  }

  private callFor(linkId: string): Session | undefined {
    const now = Date.now();
    for (const [key, call] of this.calls) if (call.expires <= now) this.calls.delete(key);
    return this.calls.get(linkId);
  }

  call(userId: string, linkId: string): FriendCall | null | undefined {
    if (!this.thread(userId, linkId)) return;
    const call = this.callFor(linkId);
    return call ? { id: call.id, outgoing: call.caller === userId, offer: call.offer, answer: call.answer } : null;
  }

  dial(userId: string, linkId: string, offer: string): FriendCall | null | undefined {
    if (!this.thread(userId, linkId)) return;
    if (this.callFor(linkId)) return null;
    const id = randomUUID();
    this.calls.set(linkId, { id, caller: userId, offer, answer: null, expires: Date.now() + 90_000 });
    return { id, outgoing: true, offer, answer: null };
  }

  answer(userId: string, linkId: string, callId: string, answer: string): boolean {
    if (!this.thread(userId, linkId)) return false;
    const call = this.callFor(linkId);
    if (!call || call.id !== callId || call.caller === userId) return false;
    if (call.answer !== null) return call.answer === answer;
    call.answer = answer;
    call.expires = Date.now() + 3600_000;
    return true;
  }

  end(userId: string, linkId: string, callId: string): boolean {
    if (!this.thread(userId, linkId)) return false;
    const call = this.callFor(linkId);
    if (call?.id === callId) this.calls.delete(linkId);
    return true;
  }

  messages(userId: string, id: string): FriendMessage[] | undefined {
    if (!this.thread(userId, id)) return;
    const rows = this.db.prepare(`
      SELECT id, text, sent_at, author FROM friend_messages
      WHERE link_id = ? ORDER BY rowid DESC LIMIT 100
    `).all(id) as { id: string; text: string; sent_at: string; author: string }[];
    return rows.reverse().map(row => ({ id: row.id, text: row.text, sentAt: row.sent_at, mine: row.author === userId }));
  }

  reportableMessage(userId: string, linkId: string, messageId: string): string | undefined {
    if (!this.thread(userId, linkId)) return;
    const row = this.db.prepare('SELECT text FROM friend_messages WHERE link_id = ? AND id = ? AND author <> ?')
      .get(linkId, messageId, userId) as { text: string } | undefined;
    return row?.text;
  }

  send(userId: string, id: string, messageId: string, text: string): boolean {
    if (!this.thread(userId, id)) return false;
    this.db.prepare('INSERT OR IGNORE INTO friend_messages VALUES (?, ?, ?, ?, ?)')
      .run(messageId, id, userId, text, new Date().toISOString());
    return true;
  }
}
