import React, { useEffect, useState } from 'react';
import { FacadeError } from '@app/facade-client';
import type { FacadeClient } from '@app/facade-client';
import type { AccountPracticeEntry, WebAccount } from '@app/shared-types';

const button = 'host:rounded-lg host:bg-teal-800 host:px-4 host:py-2 host:font-semibold host:text-white host:disabled:opacity-50';
const secondary = 'host:rounded-lg host:border host:border-[color:var(--cutit-border,#d6d3d1)] host:bg-[var(--cutit-surface,#fff)] host:px-4 host:py-2 host:disabled:opacity-50';
const input = 'host:w-full host:rounded-lg host:border host:border-[color:var(--cutit-border,#d6d3d1)] host:bg-[var(--cutit-surface,#fff)] host:px-3 host:py-2';

function PracticeHistory({ client }: { client: FacadeClient }) {
  const [entries, setEntries] = useState<AccountPracticeEntry[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const read = async () => {
    setBusy(true);
    setError(false);
    try {
      const result = await client.accounts.history(next ?? undefined);
      setEntries(previous => [...(previous ?? []), ...result.entries]);
      setNext(result.next);
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  return <section className="host:flex host:flex-col host:items-start host:gap-3">
    <h2 className="host:text-xl host:font-semibold">Practice history</h2>
    {(entries === null || next !== null) && <button className={secondary} disabled={busy} onClick={() => void read()}>
      {busy ? 'Loading…' : entries === null ? 'View history' : 'Load earlier replies'}
    </button>}
    {error && <p role="alert">Couldn’t load your history. Please try again.</p>}
    {entries?.length === 0 && <p>No saved practice replies yet.</p>}
    {entries?.map((item, index) => <article key={index} className="host:w-full host:rounded-lg host:border host:border-[color:var(--cutit-border,#e7e5e4)] host:bg-[var(--cutit-surface,#fff)] host:p-3 host:break-words">
      <div className="host:text-sm host:font-semibold host:capitalize">{item.scenarioId.replace(/[_-]/g, ' ')}</div>
      <time className="host:text-xs host:text-[color:var(--cutit-subtle,#57534e)]" dateTime={item.time}>{new Date(item.time).toLocaleString()}</time>
      {item.input && <p className="host:my-2"><strong>You</strong> {displayInput(item.input)}</p>}
      {item.reply && <p lang="vi">{item.reply}</p>}
      {item.translation && <p lang="en" className="host:text-sm host:text-[color:var(--cutit-subtle,#57534e)]">{item.translation}</p>}
    </article>)}
  </section>;
}

function displayInput(raw: string): string {
  try {
    const data = JSON.parse(raw);
    if (data.type === 'ui_response' && Array.isArray(data.answers)) {
      return data.answers.map(({ value, unit }: { value: string | string[]; unit?: string }) =>
        Array.isArray(value) ? value.join(', ') : value + (unit ? ' ' + unit : '')).join(' · ');
    }
  } catch { /* ordinary chat */ }
  return raw;
}

export function Account({ client, account, googleEnabled, onAccount, onImport }: {
  client: FacadeClient; account: WebAccount | null; googleEnabled: boolean;
  onAccount: (next: WebAccount | null) => void; onImport: () => void;
}) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [confirmImport, setConfirmImport] = useState(false);
  const [password, setPassword] = useState('');
  const [historyVersion, setHistoryVersion] = useState(0);
  const addPassword = account && !account.username;
  const action = addPassword ? 'add-password' : register ? 'register' : 'login';

  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('google');
    if (!result) return;
    setFeedback(result === 'ok' ? 'Google account verified.' : result === 'conflict'
      ? 'This Google identity is already linked. Sign in with it to use that account.' : 'Google sign-in could not be completed.');
    url.searchParams.delete('google');
    window.history.replaceState(window.history.state, '', url);
  }, []);

  const run = async (operation: () => Promise<void>, failure: string) => {
    setFeedback('');
    setBusy(true);
    try { await operation(); }
    catch (error) {
      setFeedback(error instanceof FacadeError && error.status === 429 ? 'Too many attempts. Try again in a minute.' :
        error instanceof FacadeError && error.status === 409 && action !== 'login' && failure.startsWith('Check your username')
          ? 'This username is unavailable.' : failure);
    } finally { setBusy(false); }
  };

  return <div className="host:mx-auto host:flex host:max-w-2xl host:flex-col host:items-start host:gap-6 host:rounded-2xl host:border host:border-[color:var(--cutit-border,#e7e5e4)] host:bg-[var(--cutit-surface,#fff)] host:p-5 host:sm:p-8">
    <div>
      <p lang="vi" className="host:cutit-kicker">CỔNG VÀO XÓM</p>
      <h1 className="host:cutit-account-title">Account</h1>
      {account ? <p className="host:mt-1">Signed in as {account.username ?? 'a Google user'}.</p>
        : <p className="host:mt-1 host:text-[color:var(--cutit-subtle,#44403c)]">Sign in to keep your profile, practice history and progress across devices.</p>}
    </div>
    {(!account || addPassword) && <>
      <form className="host:flex host:w-full host:flex-col host:items-start host:gap-4" onSubmit={event => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get('username') ?? '');
        void run(async () => {
          const result = await client.accounts.password(action, name, password);
          setPassword('');
          setRegister(false);
          onAccount(result.account);
        }, 'Check your username and password and try again.');
      }}>
        <label className="host:grid host:w-full host:gap-1"><span>Username</span>
          <input name="username" className={input} autoComplete="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_]{3,32}" />
        </label>
        <label className="host:grid host:w-full host:gap-1"><span>Password</span>
          <input className={input} value={password} onChange={event => setPassword(event.target.value)}
            type="password" autoComplete={action === 'login' ? 'current-password' : 'new-password'} required minLength={action === 'login' ? 1 : 12} maxLength={128} />
        </label>
        {action !== 'login' && <p className="host:text-sm host:text-[color:var(--cutit-subtle,#44403c)]">Use 3–32 letters, numbers or underscores for your username and at least 12 characters for your password.</p>}
        <button className={button} disabled={busy}>{action === 'add-password' ? 'Add username and password' : register ? 'Create account' : 'Sign in'}</button>
      </form>
      {!account && <button className={secondary} disabled={busy} onClick={() => { setRegister(!register); setPassword(''); setFeedback(''); }}>
        {register ? 'Use an existing account' : 'Create a new account'}
      </button>}
    </>}
    {googleEnabled && !account?.googleLinked && <button className={secondary} disabled={busy} onClick={() => void run(async () => {
      const { url } = await client.accounts.google(!!account);
      window.location.assign(url);
    }, 'Couldn’t start Google sign-in. Try again.')}>{account ? 'Link Google' : 'Continue with Google'}</button>}
    {account && <>
      <a href="/feedback" className={secondary}>Góp ý bài học</a>
      {account.googleLinked && <p className="host:text-sm host:font-semibold host:text-[color:var(--cutit-accent,#115e59)]">Google linked</p>}
      <div className="host:flex host:flex-wrap host:gap-3">
        <button className={secondary} disabled={busy} onClick={() => setConfirmImport(!confirmImport)}>Import guest progress</button>
        <button className={secondary} disabled={busy} onClick={() => void run(async () => {
          await client.accounts.logout();
          setConfirmImport(false);
          onAccount(null);
        }, 'Couldn’t sign out. Try again.')}>Sign out</button>
      </div>
      {confirmImport && <div className="host:flex host:flex-col host:gap-3 host:rounded-lg host:bg-[var(--cutit-selection,#f0fdfa)] host:p-4">
        <p>Import guest activity from this browser into this account? This guest record can be imported once.</p>
        <div className="host:flex host:flex-wrap host:gap-2">
          <button className={button} disabled={busy} onClick={() => void run(async () => {
            await client.accounts.importGuest();
            setConfirmImport(false);
            setHistoryVersion(historyVersion + 1);
            onImport();
            setFeedback('Guest activity imported.');
          }, 'No guest activity is available to import, or it has already been imported.')}>Confirm import</button>
          <button className={secondary} disabled={busy} onClick={() => setConfirmImport(false)}>Cancel</button>
        </div>
      </div>}
      <PracticeHistory key={account.id + ':' + historyVersion} client={client} />
    </>}
    {feedback && <p role="status" className="host:rounded-lg host:bg-[var(--cutit-selection,#f5f5f4)] host:p-3">{feedback}</p>}
  </div>;
}
