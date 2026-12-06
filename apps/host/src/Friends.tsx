import React, { useEffect, useRef, useState } from 'react';
import type { FacadeClient } from '@app/facade-client';
import type { FriendMessage, StudyFriend } from '@app/shared-types';
import { FriendVoice } from './FriendVoice';

function Thread({ client, friend }: { client: FacadeClient; friend: StudyFriend }) {
  const [messages, setMessages] = useState<FriendMessage[]>();
  const [text, setText] = useState('');
  const [report, setReport] = useState<FriendMessage>();
  const [reportStatus, setReportStatus] = useState('');
  const [reporting, setReporting] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ text: string; nonce: string }>();
  const latest = useRef(0);
  useEffect(() => {
    let active = true;
    async function refresh() {
      const token = ++latest.current;
      try {
        const result = await client.social.messages(friend.id);
        if (active && token === latest.current) setMessages(result);
      } catch {
        if (active && token === latest.current) setProblem('Chưa tải được tin nhắn.');
      }
    }
    void refresh();
    const interval = setInterval(() => void refresh(), 3500);
    return () => { active = false; clearInterval(interval); };
  }, [client, friend.id]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const draft = text.trim();
    if (!draft || busy) return;
    const request = pending.current?.text === draft ? pending.current : { text: draft, nonce: crypto.randomUUID() };
    pending.current = request;
    setBusy(true);
    setProblem('');
    try {
      await client.social.send(friend.id, request.text, request.nonce);
      setText('');
      pending.current = undefined;
      const token = ++latest.current;
      const result = await client.social.messages(friend.id);
      if (token === latest.current) setMessages(result);
    } catch {
      setProblem('Chưa xác nhận được tin nhắn. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function sendReport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!report || reporting) return;
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
    setReporting(true);
    setReportStatus('');
    try {
      await client.feedback.report(friend.id, report.id, reason);
      setReport(undefined);
      setReportStatus('Đã gửi báo cáo cho quản trị.');
    } catch {
      setReportStatus('Chưa gửi được báo cáo. Hãy thử lại.');
    } finally {
      setReporting(false);
    }
  }

  return (
    <section className="host:cutit-learning-card" aria-labelledby="friend-thread">
      <h2 id="friend-thread">{friend.username ?? 'Bạn học'}</h2>
      <FriendVoice client={client} threadId={friend.id} />
      {problem && <p role="alert">{problem}</p>}
      {messages === undefined ? <p role="status">Đang tải tin nhắn…</p> : messages.length ? (
        <ol className="host:cutit-messages" aria-label="Tin nhắn">
          {messages.map(message => (
            <li key={message.id} data-mine={message.mine}>
              <b>{message.mine ? 'Bạn' : friend.username ?? 'Bạn học'}</b>
              <p>{message.text}</p>
              <time dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleString('vi-VN')}</time>
              {!message.mine && <button type="button" className="host:cutit-report-link" disabled={reporting}
                onClick={() => { setReport(message); setReportStatus(''); }}>Báo cáo</button>}
            </li>
          ))}
        </ol>
      ) : <p>Chưa có tin nhắn.</p>}
      {reportStatus && <p role="status">{reportStatus}</p>}
      {report && <form className="host:cutit-feedback-field" onSubmit={event => void sendReport(event)}>
        <h3>Báo cáo tin nhắn</h3>
        <p>Nội dung tin được đính kèm với lý do gửi quản trị.</p>
        <label className="host:cutit-feedback-field">Lý do
          <textarea className="host:cutit-feedback-input" name="reason" required maxLength={500} disabled={reporting} />
        </label>
        <div className="host:cutit-tool-options">
          <button className="host:cutit-primary" disabled={reporting}>Gửi báo cáo</button>
          <button className="host:cutit-quiet" type="button" disabled={reporting} onClick={() => setReport(undefined)}>Hủy</button>
        </div>
      </form>}
      <form className="host:cutit-feedback-field" onSubmit={event => void send(event)}>
        <label className="host:cutit-feedback-field">Tin nhắn
          <textarea className="host:cutit-feedback-input" required maxLength={1500} rows={2} disabled={busy}
            value={text} onChange={event => setText(event.target.value)} />
        </label>
        <button type="submit" className="host:cutit-primary" disabled={busy || !text.trim()}>Gửi</button>
      </form>
    </section>
  );
}

export function Friends({ client }: { client: FacadeClient }) {
  const [friends, setFriends] = useState<StudyFriend[]>();
  const [name, setName] = useState('');
  const [found, setFound] = useState<string | null>();
  const [activeId, setActiveId] = useState<string>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = friends?.find(friend => friend.id === activeId && friend.relationship === 'friend');

  useEffect(() => {
    let mounted = true;
    async function refresh() {
      try {
        const links = await client.social.list();
        if (mounted) setFriends(links);
      } catch {
        if (mounted) setError('Chưa tải được danh sách bạn bè.');
      }
    }
    void refresh();
    const interval = setInterval(() => void refresh(), 5000);
    return () => { mounted = false; clearInterval(interval); };
  }, [client]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch { setError('Chưa thực hiện được. Hãy thử lại.'); }
    finally { setBusy(false); }
  }

  return (
    <section className="host:cutit-learning" lang="vi" aria-labelledby="friends-heading">
      <header className="host:cutit-learning-hero">
        <div><p className="host:cutit-kicker">HÒM THƯ XÓM</p><h1 id="friends-heading">Bạn bè</h1></div>
      </header>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <form className="host:cutit-learning-card" onSubmit={event => {
        event.preventDefault();
        const username = name.trim();
        void run(async () => setFound((await client.social.find(username)).username));
      }}>
        <h2>Tìm bạn học</h2>
        <label className="host:cutit-feedback-field">Tên đăng nhập
          <input className="host:cutit-feedback-input" value={name} required pattern="[A-Za-z0-9_]{3,32}" maxLength={32} disabled={busy}
            onChange={event => { setName(event.target.value); setFound(undefined); }} />
        </label>
        <button type="submit" className="host:cutit-quiet" disabled={busy}>Tìm bạn</button>
        {found === null && <p role="status">Không tìm thấy bạn học.</p>}
        {found && <p><b>{found} </b>
          <button type="button" className="host:cutit-primary" disabled={busy} onClick={() => void run(async () => {
            await client.social.invite(found);
            setFriends(await client.social.list());
            setFound(undefined);
            setNotice('Đã cập nhật lời mời.');
          })}>Gửi lời mời</button>
        </p>}
      </form>
      <div className="host:cutit-learning-card">
        <h2>Lời mời và bạn học</h2>
        {friends === undefined && !error && <p role="status">Đang tải danh sách…</p>}
        {friends?.length === 0 && <p>Chưa có lời mời hoặc bạn học.</p>}
        {friends?.map(friend => (
          <div className="host:cutit-tool-options" key={friend.id}>
            <b>{friend.username ?? 'Bạn học'}</b>
            {friend.relationship === 'incoming' && <button type="button" className="host:cutit-quiet" disabled={busy} onClick={() => void run(async () => {
              await client.social.accept(friend.id);
              setFriends(await client.social.list());
            })}>Chấp nhận lời mời</button>}
            {friend.relationship === 'outgoing' && <small>Đang chờ phản hồi</small>}
            {friend.relationship === 'friend' && <button type="button" className="host:cutit-quiet" aria-pressed={activeId === friend.id}
              onClick={() => setActiveId(friend.id)}>Mở tin nhắn</button>}
          </div>
        ))}
      </div>
      {active && <Thread key={active.id} client={client} friend={active} />}
    </section>
  );
}
