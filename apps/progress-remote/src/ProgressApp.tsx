import { scenarioVi } from '@app/shared-types/src/vi.ts';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { eventBus } from '@app/event-bus';
import { createFacadeClient } from '@app/facade-client';
import type { ProgressSnapshot, RemoteProps, Scenario, ScenarioGroup, ScenarioStatus } from '@app/shared-types';
import { chartGeometry } from '@app/chart-geometry';
import './styles.css';

(window.__reactCopies ||= []).push(React);

const GROUPS: Array<[ScenarioGroup, string]> = [['administrative', 'Hành chính'], ['daily_life', 'Đời sống'], ['social', 'Giao tiếp xã hội']];
const MARK: Record<ScenarioStatus, string> = {
  done: 'progress:border-[color:var(--cutit-primary,#286344)] progress:bg-[var(--cutit-primary,#286344)] progress:text-[color:var(--cutit-primary-ink,#fffdf6)]',
  in_progress: 'progress:border-[color:var(--cutit-primary,#286344)] progress:bg-[var(--cutit-selection,#e6eedf)]',
  new: 'progress:border-dashed progress:border-stone-400',
};
const LABEL: Record<ScenarioStatus, string> = { done: 'Đã xong', in_progress: 'Đang luyện', new: 'Chưa thử' };

export default function ProgressApp(props: Partial<RemoteProps>) {
  const facadeUrl = props.facadeUrl ?? 'http://localhost:4000';
  const client = useMemo(() => createFacadeClient({ baseUrl: facadeUrl, accountCookies: props.accountId !== undefined, accountId: props.accountId }), [facadeUrl, props.accountId]);
  const [dev, setDev] = useState(false);
  const [data, setData] = useState<{ scenarios: Scenario[]; progress: ProgressSnapshot } | 'loading' | 'error'>('loading');

  const load = useCallback(() => {
    Promise.all([client.getScenarios(), client.getProgress()]).then(([scenarios, progress]) => setData({ scenarios, progress })).catch(() => setData('error'));
  }, [client]);
  useEffect(load, [load]);
  useEffect(() => { client.getHealth().then((h) => setDev(h.dev)).catch(() => setDev(false)); }, [client]);
  const seed = () => client.dev.seed().then(load).catch(() => setData('error'));
  // Event chỉ là tín hiệu; dữ liệu chuẩn lấy lại từ Facade (Constitution #5)
  useEffect(() => eventBus.subscribe('conversationTurnCompleted', load), [load]);
  useEffect(() => eventBus.subscribe('scenarioStatusChanged', load), [load]);

  if (data === 'loading') return (
    <section data-testid="progress-loading" className="progress:flex progress:flex-col progress:gap-3 progress:p-4">
      <div className="progress:h-6 progress:w-40 progress:rounded progress:bg-[var(--cutit-selection,#e7e5e4)]" /><div className="progress:h-24 progress:rounded progress:bg-[var(--cutit-selection,#e7e5e4)]" />
    </section>);
  if (data === 'error') return (
    <section role="alert" data-testid="progress-error" className="progress:p-10 progress:text-center">
      <strong className="progress:text-lg">Tạm thời chưa tải được tiến độ</strong>
      <p className="progress:text-[color:var(--cutit-subtle,#57534e)]">Chưa tải được mục này. Dữ liệu luyện tập và hồ sơ vẫn được lưu.</p>
      <button onClick={load} className="progress:mt-3 progress:rounded-lg progress:bg-[var(--cutit-primary,#286344)] progress:px-5 progress:py-2 progress:text-[color:var(--cutit-primary-ink,#fffdf6)]">Thử lại</button>
    </section>);

  const status = Object.fromEntries(data.progress.scenarios.map((s) => [s.scenarioId, s.status]));
  const { turns, addressingErrors } = data.progress.totals;
  return (
    <section data-testid="progress" className="progress:flex progress:flex-col progress:gap-4 progress:p-4">
      <header className="progress:journal"><div><p lang="vi">NHẬT KÝ HỌC</p>
        <strong className="progress:journal-summary">Xem các tình huống đã luyện và tiến bộ về xưng hô.</strong></div></header>
      <dl className="progress:journal-metrics" lang="vi">
        <div><dt>Buổi luyện</dt><dd>{data.progress.sessions.length}</dd></div>
        <div><dt>Lượt hội thoại</dt><dd>{turns}</dd></div>
        <div><dt>Lỗi xưng hô</dt><dd>{addressingErrors}</dd></div>
      </dl>
      {turns === 0 && (
        <div data-testid="progress-empty" className="progress:flex progress:flex-wrap progress:items-center progress:gap-3 progress:rounded-lg progress:bg-[var(--cutit-selection,#f5f5f4)] progress:p-3 progress:text-sm">
          <span>Hoàn thành một lượt hội thoại để xem tiến độ.</span>
          {dev && <button data-testid="seed-demo" onClick={seed} className="progress:rounded-lg progress:border progress:border-[color:var(--cutit-primary,#286344)] progress:px-3 progress:py-1 progress:font-semibold progress:text-[color:var(--cutit-primary,#286344)]">Nạp dữ liệu mẫu (chế độ phát triển)</button>}
        </div>)}
      <div className="progress:rounded-2xl progress:border progress:border-[color:var(--cutit-border,#e7e5e4)] progress:bg-[var(--cutit-surface,#fff)] progress:p-4">
        <div className="progress:mb-2 progress:flex progress:items-center progress:justify-between"><h3 className="progress:font-bold">Bản đồ tình huống</h3>
          <span className="progress:text-xs progress:text-[color:var(--cutit-subtle,#57534e)]">Đã xong · Đang luyện · Chưa thử</span></div>
        <div className="progress:grid progress:gap-3 progress:md:grid-cols-3">
          {GROUPS.map(([g, label]) => (
            <div key={g} className="progress:rounded-xl progress:bg-[var(--cutit-selection,#f5f5f4)] progress:p-3">
              <strong className="progress:text-[color:var(--cutit-accent,#115e59)]">{label}</strong>
              <ul>{data.scenarios.filter((s) => s.group === g).map((s) => {
                const st = status[s.id] ?? 'new';
                return (<li key={s.id} data-testid={`map-${s.id}`} data-status={st} className="progress:flex progress:items-center progress:gap-2 progress:py-1">
                  <span aria-label={LABEL[st]} className={'progress:flex progress:h-5 progress:w-5 progress:items-center progress:justify-center progress:rounded-full progress:border-2 progress:text-xs ' + MARK[st]}>{st === 'done' ? '✓' : ''}</span>{scenarioVi(s).title}</li>);
              })}</ul>
            </div>))}
        </div>
      </div>
      <div className="progress:grid progress:gap-4 progress:md:grid-cols-3">
        <div className="progress:rounded-2xl progress:border progress:border-[color:var(--cutit-border,#e7e5e4)] progress:bg-[var(--cutit-surface,#fff)] progress:p-4 progress:md:col-span-2">
          <h3 className="progress:font-bold">Lỗi xưng hô theo từng buổi</h3>
          <MistakesChart sessions={data.progress.sessions} />
        </div>
        <div data-testid="confidence" className="progress:rounded-2xl progress:border progress:border-[color:var(--cutit-border,#e7e5e4)] progress:bg-[var(--cutit-surface,#fff)] progress:p-4">
          <h3 className="progress:font-bold">Mức độ tự tin</h3>
          <div className="progress:mt-3 progress:flex progress:flex-col progress:gap-3">
            {GROUPS.map(([g, label]) => {
              const v = data.progress.confidence[g] ?? 0;
              return (<div key={g}>
                <div className="progress:text-sm progress:font-semibold">{label}</div>
                <div role="progressbar" aria-label={`Mức độ tự tin · ${label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} data-testid={`confidence-${g}`} data-value={v}
                  className="progress:mt-1 progress:h-2 progress:overflow-hidden progress:rounded-full progress:bg-[var(--cutit-selection,#e7e5e4)]">
                  <div className="progress:h-full progress:rounded-full progress:bg-[var(--cutit-primary,#286344)]" style={{ width: `${v}%` }} /></div>
              </div>);
            })}
          </div>
          <p className="progress:mt-3 progress:text-xs progress:text-[color:var(--cutit-subtle,#57534e)]">Ước tính từ các tình huống đã luyện và tần suất dùng đúng cách xưng hô.</p>
        </div>
      </div>
      <p data-testid="progress-turns" className="progress:text-sm progress:text-[color:var(--cutit-subtle,#57534e)]">Lượt hoàn thành: {turns} · Tổng lỗi xưng hô: {addressingErrors}</p>
    </section>
  );
}

function MistakesChart({ sessions }: { sessions: ProgressSnapshot['sessions'] }) {
  const shown = sessions.slice(-8);                       // 8 buổi gần nhất (như wireframe 8 mốc)
  const values = shown.map((x) => x.addressingErrors);
  if (!values.length) return <p data-testid="chart-empty" className="progress:mt-3 progress:text-sm progress:text-[color:var(--cutit-subtle,#57534e)]">Biểu đồ sẽ hiện sau buổi luyện đầu tiên.</p>;
  const W = 480, H = 220, g = chartGeometry(values, W, H);
  const first = values[0], last = values[values.length - 1];
  const summary = values.length === 1 ? 'Hãy luyện thêm để xem xu hướng.'
    : last === first ? `Giữ ở mức ${last} lỗi qua ${values.length} buổi.`
    : `${last < first ? 'Giảm' : 'Tăng'} từ ${first} ${last < first ? 'xuống' : 'lên'} ${last} lỗi qua ${values.length} buổi.`;
  return (
    <figure className="progress:mt-2">
      <svg data-testid="mistakes-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Lỗi xưng hô trong từng buổi: ${values.join(', ')}. ${summary}`} className="progress:h-auto progress:w-full">
        {g.yTicks.map((t) => (<g key={t.label}>
          <line x1={32} x2={W - 12} y1={t.y} y2={t.y} className="progress:stroke-stone-200" />
          <text x={26} y={t.y + 4} textAnchor="end" className="progress:fill-[var(--cutit-subtle,#57534e)] progress:text-[11px]">{t.label}</text></g>))}
        <path d={g.areaPath} className="progress:fill-[var(--cutit-selection,#f0fdfa)]" />
        <path d={g.linePath} fill="none" className="progress:stroke-[var(--cutit-primary,#286344)] progress:stroke-2" />
        {g.points.map((p, i) => (<g key={shown[i].index}>
          <circle data-testid="chart-point" data-value={p.value} cx={p.x} cy={p.y} r={4} className="progress:fill-[var(--cutit-surface,#fffdf6)] progress:stroke-[var(--cutit-primary,#286344)] progress:stroke-2">
            <title>{`Buổi ${shown[i].index}: ${p.value} lỗi (${new Date(shown[i].startedAt).toLocaleDateString('vi-VN')})`}</title></circle>
          <text x={p.x} y={H - 8} textAnchor="middle" className="progress:fill-[var(--cutit-subtle,#57534e)] progress:text-[11px]">{shown[i].index}</text></g>))}
      </svg>
      <figcaption className="progress:text-xs progress:text-[color:var(--cutit-subtle,#57534e)]">Số lỗi xưng hô trong từng buổi luyện. Trục ngang biểu thị thứ tự các buổi. <span data-testid="chart-summary">{summary}</span></figcaption>
    </figure>
  );
}
