import React, { Suspense, useMemo, useState } from 'react';
import { loadRemote } from './loadRemote';
import { getRemoteProps, getRemotes } from './config';
import type { RemoteName } from './appConfig';

// Error Boundary cấp Remote (Constitution #3). Chỉ bắt lỗi render/lazy-load, KHÔNG bắt lỗi async/event handler.
class ErrorBoundary extends React.Component<{ name: string; fallback: () => React.ReactNode; children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.warn(`[MFE:${this.props.name}]`, error.message); }
  render() { return this.state.error ? this.props.fallback() : this.props.children; }
}

export function RemoteSlot({ name, accountId }: { name: RemoteName; accountId?: string | null }) {
  const [attempt, setAttempt] = useState(0);
  const def = getRemotes()[name];
  const label = { chat: 'hội thoại', progress: 'tiến độ', personalization: 'hồ sơ' }[name];
  const Remote = useMemo(() => React.lazy(() => loadRemote(def)), [attempt, def]); // Retry => lazy mới
  const fallback = () => (
    <div role="alert" data-testid={`${name}-fallback`} className="host:flex host:flex-col host:items-center host:gap-2 host:p-10 host:text-center">
      <strong className="host:text-lg">Tạm thời chưa tải được {label}</strong>
      <p className="host:cutit-muted">Chưa tải được mục này. Dữ liệu luyện tập và hồ sơ vẫn được lưu.</p>
      <button className="host:rounded-lg host:bg-teal-700 host:px-5 host:py-2 host:text-white" onClick={() => setAttempt(attempt + 1)}>Thử lại</button>
    </div>
  );
  return (
    <div data-testid={`${name}-slot`} className="host:cutit-slot">
      <ErrorBoundary key={attempt} name={name} fallback={fallback}>
        <Suspense fallback={<p className="host:p-4 host:cutit-muted">Đang tải {label}…</p>}><Remote {...getRemoteProps()} accountId={accountId} /></Suspense>
      </ErrorBoundary>
    </div>
  );
}
