import { createHash, createPublicKey, randomBytes, randomUUID, scrypt, timingSafeEqual, verify } from 'node:crypto';
import type { JsonWebKey } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { IncomingMessage, ServerResponse } from 'node:http';

const SESSION = 'vn_session';
const OAUTH = 'vn_google_flow';
const SESSION_SECONDS = 30 * 86400;
const FLOW_SECONDS = 600;
const random = () => randomBytes(32).toString('base64url');
const digest = (value: string) => createHash('sha256').update(value).digest('base64url');
const now = () => Math.floor(Date.now() / 1000);
const cookie = (req: IncomingMessage, name: string) =>
  (req.headers.cookie ?? '').split(';').map(part => part.trim()).find(part => part.startsWith(name + '='))?.slice(name.length + 1);

type Account = { id: string; username: string | null; password: string | null; google_sub: string | null };
type Flow = { nonce: string; verifier: string; owner: string | null; session: string | null };
export interface AccountsOptions {
  database: string;
  webOrigin: string;
  google?: { clientId: string; clientSecret: string; redirectUri: string };
}

const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, 32, scryptOptions, (error, key) => error ? reject(error) : resolve(key)));
}
const dummySalt = random();
const publicAccount = (account: Account | null) => account && ({
  id: account.id, username: account.username, googleLinked: !!account.google_sub,
});

function configuredUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.username || url.password || !(url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('Account origins require HTTPS or local HTTP');
  }
  return url;
}

export class Accounts {
  readonly webOrigin: string;
  readonly googleEnabled: boolean;
  private readonly secure: boolean;
  private readonly db: DatabaseSync;
  private readonly options: AccountsOptions;
  private readonly attempts = new Map<string, { until: number; count: number }>();
  private nextSweep = 0;
  private hashing = 0;

  constructor(options: AccountsOptions) {
    this.options = options;
    const web = configuredUrl(options.webOrigin);
    if (web.href !== web.origin + '/') throw new Error('AUTH_WEB_ORIGIN must be an origin');
    this.webOrigin = web.origin;
    const callback = options.google ? configuredUrl(options.google.redirectUri) : null;
    if (callback && (callback.pathname !== '/auth/google/callback' || callback.search || callback.hash)) {
      throw new Error('Google redirect URI must point to /auth/google/callback');
    }
    this.secure = (callback ?? web).protocol === 'https:';
    this.googleEnabled = !!options.google;
    this.db = new DatabaseSync(options.database);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY, username TEXT COLLATE NOCASE UNIQUE, password TEXT, google_sub TEXT UNIQUE
      );
      CREATE TABLE IF NOT EXISTS account_sessions (
        token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS google_flows (
        flow_hash TEXT PRIMARY KEY, nonce TEXT NOT NULL, verifier TEXT NOT NULL,
        owner TEXT REFERENCES accounts(id), session TEXT, expires INTEGER NOT NULL
      );
    `);
  }

  close() { this.db.close(); }

  private setCookie(res: ServerResponse, name: string, value: string, age: number) {
    res.appendHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${this.secure ? '; Secure' : ''}`);
  }

  session(req: IncomingMessage): Account | null {
    const token = cookie(req, SESSION);
    if (!token) return null;
    return this.db.prepare(`SELECT a.* FROM account_sessions s JOIN accounts a ON s.account_id=a.id
      WHERE s.token_hash=? AND s.expires>?`).get(digest(token), now()) as Account | undefined ?? null;
  }

  hasSessionCookie(req: IncomingMessage) { return !!cookie(req, SESSION); }

  private revoke(req: IncomingMessage) {
    const token = cookie(req, SESSION);
    if (token) this.db.prepare('DELETE FROM account_sessions WHERE token_hash=?').run(digest(token));
  }

  private issue(req: IncomingMessage, res: ServerResponse, id: string) {
    this.revoke(req);
    const token = random();
    this.db.prepare('DELETE FROM account_sessions WHERE expires<=?').run(now());
    this.db.prepare('INSERT INTO account_sessions VALUES (?,?,?)').run(digest(token), id, now() + SESSION_SECONDS);
    this.setCookie(res, SESSION, token, SESSION_SECONDS);
  }

  private limited(req: IncomingMessage) {
    const time = now();
    if (time >= this.nextSweep) {
      for (const [key, entry] of this.attempts) if (entry.until <= time) this.attempts.delete(key);
      this.nextSweep = time + 60;
    }
    const key = req.socket.remoteAddress ?? 'unknown';
    const entry = this.attempts.get(key);
    if (!entry || entry.until <= time) {
      if (this.attempts.size >= 10000) return true;
      this.attempts.set(key, { until: time + 60, count: 1 });
      return false;
    }
    return ++entry.count > 15;
  }

  private async googleSubject(code: string, verifier: string, nonce: string): Promise<string> {
    const google = this.options.google!;
    const exchange = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ code, code_verifier: verifier, client_id: google.clientId,
        client_secret: google.clientSecret, redirect_uri: google.redirectUri, grant_type: 'authorization_code' }),
    });
    if (!exchange.ok) throw new Error('Google token exchange failed');
    const { id_token } = await exchange.json() as { id_token?: unknown };
    if (typeof id_token !== 'string' || id_token.length > 16000) throw new Error('Invalid Google token');
    const pieces = id_token.split('.');
    if (pieces.length !== 3 || !pieces.every(part => /^[a-zA-Z0-9_-]+$/.test(part))) throw new Error('Invalid Google token');
    const [header, payload, signature] = pieces;
    const { alg, kid } = JSON.parse(Buffer.from(header, 'base64url').toString());
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (alg !== 'RS256' || typeof kid !== 'string' || claims.aud !== google.clientId ||
        (claims.azp !== undefined && claims.azp !== google.clientId) ||
        !['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) ||
        typeof claims.exp !== 'number' || claims.exp <= now() || claims.nonce !== nonce ||
        typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) throw new Error('Invalid Google claims');
    const certs = await fetch('https://www.googleapis.com/oauth2/v3/certs', { redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!certs.ok) throw new Error('Google signing keys unavailable');
    const { keys } = await certs.json() as { keys: Array<JsonWebKey & { kid: string; alg?: string }> };
    const jwk = keys.find(key => key.kid === kid && key.kty === 'RSA' && (!key.alg || key.alg === 'RS256'));
    if (!jwk || !verify('RSA-SHA256', Buffer.from(header + '.' + payload), createPublicKey({ key: jwk, format: 'jwk' }),
        Buffer.from(signature, 'base64url'))) throw new Error('Invalid Google signature');
    return claims.sub;
  }

  async route(req: IncomingMessage, res: ServerResponse, url: URL, reply: (code: number, body: unknown) => void,
    readBody: () => Promise<unknown>, importGuest: (id: string) => boolean, history: (id: string, cursor: number) => unknown) {
    const account = this.session(req);
    const route = url.pathname;
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && route === '/auth/session') {
      if (!account && this.hasSessionCookie(req)) this.setCookie(res, SESSION, '', 0);
      return reply(200, { account: publicAccount(account), googleEnabled: this.googleEnabled });
    }
    if (req.method === 'GET' && route === '/auth/history') {
      if (!account) return reply(401, { error: 'sign_in_required' });
      const cursor = Number(url.searchParams.get('before') ?? Number.MAX_SAFE_INTEGER);
      if (!Number.isSafeInteger(cursor) || cursor < 0) return reply(400, { error: 'invalid_cursor' });
      return reply(200, history(account.id, cursor));
    }
    if (req.method === 'GET' && route === '/auth/google/callback') {
      const finish = (state: string) => { res.writeHead(303, { Location: this.webOrigin + '/account?google=' + state, 'Referrer-Policy': 'no-referrer' }); res.end(); };
      const flowToken = cookie(req, OAUTH);
      this.setCookie(res, OAUTH, '', 0);
      if (!this.options.google || !flowToken) return finish('failed');
      const flow = this.db.prepare('DELETE FROM google_flows WHERE flow_hash=? AND expires>? RETURNING nonce,verifier,owner,session')
        .get(digest(flowToken), now()) as Flow | undefined;
      const code = url.searchParams.get('code');
      if (!flow || flow.nonce !== url.searchParams.get('state') || !code || (!flow.owner && account) ||
          (flow.owner && (flow.owner !== account?.id || flow.session !== digest(cookie(req, SESSION) ?? '')))) return finish('failed');
      try {
        const subject = await this.googleSubject(code, flow.verifier, digest('oidc:' + flow.nonce));
        if (flow.owner && this.session(req)?.id !== flow.owner) return finish('failed');
        const existing = this.db.prepare('SELECT id FROM accounts WHERE google_sub=?').get(subject) as { id: string } | undefined;
        if (flow.owner) {
          if (existing && existing.id !== flow.owner || account?.google_sub && account.google_sub !== subject) return finish('conflict');
          const linked = this.db.prepare('UPDATE accounts SET google_sub=? WHERE id=? AND (google_sub IS NULL OR google_sub=?)')
            .run(subject, flow.owner, subject).changes;
          if (!linked) return finish('conflict');
        } else {
          if (!existing) this.db.prepare('INSERT INTO accounts (id,google_sub) VALUES (?,?)').run(randomUUID(), subject);
          const owner = (this.db.prepare('SELECT id FROM accounts WHERE google_sub=?').get(subject) as { id: string }).id;
          this.issue(req, res, owner);
        }
        return finish('ok');
      } catch { return finish('failed'); }
    }
    if (req.method !== 'POST') return reply(404, { error: 'not_found' });
    if (req.headers.origin !== this.webOrigin || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
      return reply(403, { error: 'invalid_origin' });
    }
    if (route === '/auth/logout') {
      this.revoke(req);
      this.setCookie(res, SESSION, '', 0);
      this.setCookie(res, OAUTH, '', 0);
      return reply(200, { ok: true });
    }
    if (route === '/auth/import-guest') {
      if (!account) return reply(401, { error: 'sign_in_required' });
      return importGuest(account.id) ? reply(200, { ok: true }) : reply(409, { error: 'guest_unavailable' });
    }
    if (this.limited(req)) return reply(429, { error: 'too_many_attempts' });
    if (route === '/auth/google/start') {
      const google = this.options.google;
      if (!google) return reply(404, { error: 'google_unavailable' });
      const data = await readBody() as { link?: boolean } | null;
      const link = data?.link === true;
      if (link && !account) return reply(401, { error: 'sign_in_required' });
      if (!link && account) return reply(409, { error: 'sign_out_first' });
      const flow = random(), nonce = random(), verifier = random();
      this.db.prepare('DELETE FROM google_flows WHERE expires<=?').run(now());
      this.db.prepare('INSERT INTO google_flows VALUES (?,?,?,?,?,?)')
        .run(digest(flow), nonce, verifier, account?.id ?? null, account ? digest(cookie(req, SESSION)!) : null, now() + FLOW_SECONDS);
      this.setCookie(res, OAUTH, flow, FLOW_SECONDS);
      const params = new URLSearchParams({ client_id: google.clientId, redirect_uri: google.redirectUri, response_type: 'code',
        scope: 'openid', state: nonce, nonce: digest('oidc:' + nonce), code_challenge: digest(verifier), code_challenge_method: 'S256', prompt: 'select_account' });
      return reply(200, { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + params });
    }
    if (!['/auth/register', '/auth/login', '/auth/add-password'].includes(route)) return reply(404, { error: 'not_found' });
    if (route === '/auth/add-password' ? !account || !!account.password : !!account) return reply(409, { error: 'account_state' });
    const data = await readBody() as { username?: unknown; password?: unknown } | null;
    const username = typeof data?.username === 'string' ? data.username.trim().toLowerCase() : '';
    const password = data?.password;
    if (!/^[a-z0-9_]{3,32}$/.test(username) || typeof password !== 'string' || password.length > 128 ||
        password.length < (route === '/auth/login' ? 1 : 12)) return reply(400, { error: 'invalid_credentials_format' });
    if (this.hashing >= 4) return reply(429, { error: 'too_many_attempts' });
    this.hashing++;
    try {
      const existing = this.db.prepare('SELECT * FROM accounts WHERE username=?').get(username) as Account | undefined;
      if (route === '/auth/login') {
        const [salt, hash] = existing?.password?.split('.') ?? [dummySalt, ''];
        const actual = await derive(password, salt);
        const expected = hash ? Buffer.from(hash, 'base64url') : Buffer.alloc(32);
        if (!timingSafeEqual(actual, expected) || !existing?.password) return reply(401, { error: 'invalid_credentials' });
        this.issue(req, res, existing.id);
        return reply(200, { account: publicAccount(existing) });
      }
      const salt = random();
      const hash = salt + '.' + (await derive(password, salt)).toString('base64url');
      const id = account?.id ?? randomUUID();
      if (account && this.session(req)?.id !== id) return reply(401, { error: 'sign_in_required' });
      const statement = account
        ? 'UPDATE OR IGNORE accounts SET username=?,password=? WHERE id=? AND password IS NULL'
        : 'INSERT OR IGNORE INTO accounts (username,password,id) VALUES (?,?,?)';
      if (!this.db.prepare(statement).run(username, hash, id).changes) return reply(409, { error: 'username_unavailable' });
      this.issue(req, res, id);
      return reply(200, { account: publicAccount({ id, username, password: null, google_sub: account?.google_sub ?? null }) });
    } finally { this.hashing--; }
  }
}
