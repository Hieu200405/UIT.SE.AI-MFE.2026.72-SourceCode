import React, { useEffect, useState } from 'react';
import { FacadeError } from '@app/facade-client';
import type { FacadeClient } from '@app/facade-client';
import type { FeedbackItem, FeedbackQueue, FeedbackStatus } from '@app/shared-types';

const statuses: Record<FeedbackStatus, string> = {
  new: 'Mới',
  in_review: 'Đang xử lý',
  resolved: 'Đã giải quyết',
};

export function Feedback({ client, admin }: { client: FacadeClient; admin: boolean }) {
  const [queue, setQueue] = useState<FeedbackQueue>();
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [filter, setFilter] = useState<FeedbackStatus | 'all'>('all');
  const [selected, setSelected] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState('');
  const [success, setSuccess] = useState('');
  const [reload, setReload] = useState(0);
  const entry = queue?.items.find(item => item.id === selected);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (admin) {
          const result = await client.feedback.queue();
          if (active) setQueue(result);
        } else {
          const result = await client.feedback.list();
          if (active) setItems(result);
        }
      } catch (error) {
        if (active) setProblem(error instanceof FacadeError && error.status === 403
          ? 'Tài khoản của bạn chưa được cấp quyền quản trị.'
          : 'Chưa tải được góp ý. Hãy thử lại.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [admin, client, reload]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setProblem('');
    setSuccess('');
    try {
      const item = await client.feedback.submit(String(fields.get('title') ?? ''), String(fields.get('message') ?? ''));
      setItems(previous => [item, ...previous]);
      form.reset();
      setSuccess('Góp ý đã được gửi.');
    } catch {
      setProblem('Chưa gửi được góp ý. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function update(status: FeedbackStatus) {
    if (!entry || busy) return;
    setBusy(true);
    setProblem('');
    setSuccess('');
    try {
      await client.feedback.update(entry.id, status);
      setQueue(await client.feedback.queue());
      setSuccess('Đã cập nhật trạng thái.');
    } catch {
      setProblem('Chưa xác nhận được trạng thái mới. Hãy tải lại danh sách.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="host:cutit-learning" lang="vi" aria-labelledby="feedback-heading">
      <header className="host:cutit-learning-hero">
        <div>
          <p className="host:cutit-kicker">{admin ? 'QUẢN TRỊ' : 'CU TÍT'}</p>
          <h1 id="feedback-heading">Góp ý bài học</h1>
        </div>
      </header>
      {loading && <p role="status">Đang tải góp ý…</p>}
      {problem && <p role="alert">{problem}</p>}
      {problem && <button className="host:cutit-quiet" type="button" onClick={() => {
        setProblem('');
        setLoading(true);
        setReload(value => value + 1);
      }}>Tải lại</button>}
      {success && <p role="status">{success}</p>}
      {!admin && <form className="host:cutit-learning-card" onSubmit={event => void submit(event)}>
        <label className="host:cutit-feedback-field">Tiêu đề
          <input className="host:cutit-feedback-input" name="title" required maxLength={120} />
        </label>
        <label className="host:cutit-feedback-field">Nội dung góp ý
          <textarea className="host:cutit-feedback-input" name="message" required maxLength={2000} rows={5} />
        </label>
        <button className="host:cutit-primary" disabled={busy || loading}>Gửi góp ý</button>
      </form>}
      {admin && queue && (
        <>
          <div className="host:cutit-learning-card">
            <h2>Hàng đợi góp ý</h2>
            <p>{queue.items.length} phiếu · {queue.items.filter(item => item.status === 'new').length} mới</p>
            <label>Trạng thái <select className="host:cutit-feedback-input" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
              <option value="all">Tất cả</option>
              {Object.entries(statuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select></label>
            {queue.items.filter(item => filter === 'all' || filter === item.status).map(item => (
              <button className="host:cutit-quiet" key={item.id} type="button" aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
                {item.title} · {statuses[item.status]}
              </button>
            ))}
            {!queue.items.some(item => filter === 'all' || filter === item.status) && <p>Chưa có phiếu phù hợp.</p>}
          </div>
          {entry && <div className="host:cutit-learning-card">
            <h2>{entry.title}</h2>
            <p className="host:cutit-feedback-message">{entry.message}</p>
            <label>Đổi trạng thái <select className="host:cutit-feedback-input" value={entry.status} disabled={busy} onChange={event => void update(event.target.value as FeedbackStatus)}>
              {Object.entries(statuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select></label>
          </div>}
          <div className="host:cutit-learning-card">
            <h2>Thao tác gần đây</h2>
            {queue.audit.length ? <ol>{queue.audit.map(item => (
              <li key={item.itemId + item.changedAt + item.status}>
                {queue.items.find(ticket => ticket.id === item.itemId)?.title} · {statuses[item.status]}
                {' · '}<time dateTime={item.changedAt}>{new Date(item.changedAt).toLocaleString('vi-VN')}</time>
              </li>
            ))}</ol> : <p>Chưa có cập nhật trạng thái.</p>}
          </div>
        </>
      )}
      {!admin && !loading && !problem && <div className="host:cutit-learning-card">
        <h2>Góp ý của bạn</h2>
        {items.length ? <ul>{items.map(item => <li key={item.id}>{item.title} · {statuses[item.status]}</li>)}</ul> : <p>Bạn chưa gửi góp ý.</p>}
      </div>}
    </section>
  );
}
