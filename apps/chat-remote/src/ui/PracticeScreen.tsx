import React, { useCallback, useEffect, useState } from 'react';
import { eventBus } from '@app/event-bus';
import type { FacadeClient } from '@app/facade-client';
import type { ProgressSnapshot, Scenario, ScenarioGroup, ScenarioStatus } from '@app/shared-types';
import { Icon } from './Icons';
import { VietnamScene } from './VietnamScene';
import { ICON } from './Sidebar';

const GROUPS: Array<[ScenarioGroup, string]> = [['administrative', 'Administrative'], ['daily_life', 'Daily life'], ['social', 'Social']];
const groupLabel = Object.fromEntries(GROUPS);

function Badge({ status }: { status: ScenarioStatus }) {
  if (status === 'done') return <span data-testid="badge" className="chat:inline-flex chat:items-center chat:gap-1 chat:rounded-full chat:border chat:border-stone-300 chat:bg-white chat:px-2 chat:text-xs chat:font-semibold"><Icon name="check" size={12} />Done</span>;
  if (status === 'in_progress') return <span data-testid="badge" className="chat:rounded-full chat:bg-teal-50 chat:px-2 chat:text-xs chat:font-semibold chat:text-teal-800">In progress</span>;
  return <span data-testid="badge" className="chat:rounded-full chat:bg-stone-100 chat:px-2 chat:text-xs chat:font-semibold chat:text-stone-600">New</span>;
}

export function PracticeScreen({ client, onPick }: { client: FacadeClient; onPick: (s: Scenario) => void }) {
  const [data, setData] = useState<{ scenarios: Scenario[]; progress: ProgressSnapshot | null } | 'loading' | 'error'>('loading');
  const [filter, setFilter] = useState<Set<ScenarioGroup>>(new Set());

  const load = useCallback(() => {
    setData((d) => (typeof d === 'string' ? 'loading' : d));
    // Catalog là bắt buộc; tiến độ là phụ: lỗi tiến độ → ẩn badge, vẫn chọn được tình huống
    Promise.all([client.getScenarios(), client.getProgress().catch(() => null)])
      .then(([scenarios, progress]) => setData({ scenarios, progress })).catch(() => setData('error'));
  }, [client]);
  useEffect(load, [load]);
  useEffect(() => eventBus.subscribe('scenarioStatusChanged', load), [load]);

  const toggle = (g: ScenarioGroup) => { const n = new Set(filter); n.has(g) ? n.delete(g) : n.add(g); setFilter(n); };

  let body: React.ReactNode;
  if (data === 'loading') {
    body = (<div data-testid="practice-loading" className="chat:grid chat:gap-4 chat:sm:grid-cols-2 chat:lg:grid-cols-4">{[0, 1, 2, 3].map((i) => (
      <div key={i} className="chat:rounded-2xl chat:border chat:border-stone-200 chat:bg-white chat:p-4"><div className="chat:h-9 chat:w-9 chat:rounded-lg chat:bg-stone-200" /><div className="chat:mt-3 chat:h-3 chat:w-2/3 chat:rounded chat:bg-stone-200" /><div className="chat:mt-2 chat:h-3 chat:rounded chat:bg-stone-200" /></div>))}</div>);
  } else if (data === 'error') {
    body = (<div role="alert" data-testid="practice-error" className="chat:rounded-2xl chat:border chat:border-stone-200 chat:bg-white chat:p-10 chat:text-center"><strong className="chat:text-lg">Scenarios are temporarily unavailable</strong>
      <p className="chat:text-stone-600">Your progress and profile are not affected.</p>
      <button onClick={load} className="chat:mt-3 chat:rounded-lg chat:bg-teal-700 chat:px-5 chat:py-2 chat:text-white">Retry</button></div>);
  } else {
    const status = Object.fromEntries((data.progress?.scenarios ?? []).map((s) => [s.scenarioId, s.status]));
    const rec = new Set(data.progress?.recommended ?? []);
    const shown = data.scenarios.filter((s) => filter.size === 0 || filter.has(s.group));
    body = shown.length === 0 ? (
      <div data-testid="practice-empty" className="chat:rounded-2xl chat:border chat:border-stone-200 chat:bg-white chat:p-10 chat:text-center"><strong>No scenarios here yet</strong>
        <p className="chat:text-stone-600">Try another group.</p><button onClick={() => setFilter(new Set())} className="chat:mt-3 chat:rounded-lg chat:border chat:border-teal-700 chat:px-4 chat:py-2 chat:font-semibold chat:text-teal-800">Clear filter</button></div>
    ) : (
      <div className="chat:scenario-grid">
        {shown.map((s) => (
          <button key={s.id} data-testid={`scenario-${s.id}`} data-recommended={rec.has(s.id)}
            data-scenario-group={s.group} aria-labelledby={`practice-name-${s.id}`} aria-describedby={`practice-summary-${s.id}`}
            onClick={() => onPick(s)} className="chat:scenario-tile">
            <span className="chat:scenario-card-top">
              <span className="chat:scenario-icon"><Icon name={ICON[s.icon] ?? 'speech'} /></span>
              <span>{groupLabel[s.group]}</span>
              <span className="chat:scenario-arrow" aria-hidden="true">{'↗︎'}</span>
            </span>
            <span className="chat:scenario-card-main">
              <span id={`practice-name-${s.id}`} className="chat:scenario-name">{s.title}</span>
              <span id={`practice-summary-${s.id}`} className="chat:scenario-summary">{s.summary}</span>
              {(data.progress || rec.has(s.id)) && <span className="chat:scenario-status">
                {data.progress && <Badge status={status[s.id] ?? 'new'} />}
                {rec.has(s.id) && <span className="chat:scenario-recommended">Recommended for you</span>}
              </span>}
            </span>
          </button>))}
      </div>);
  }
  return (
    <div data-testid="practice-screen" className="chat:practice-vietnam">
      <div className="chat:vietnam-hero">
        <div className="chat:hero-copy">
          <span className="chat:local-eyebrow">VIETNAMESE FOR REAL LIFE</span>
          <h1 lang="vi" className="chat:hero-greeting"><span>Xin chào,</span><span>Việt Nam.</span></h1>
          <p>Order a bowl of phở, shop for fruit, or get to know a neighbour. Practise the Vietnamese you’ll use in everyday life.</p>
        </div>
        <div className="chat:hero-art"><VietnamScene hero /></div>
      </div>
      <div className="chat:practice-intro"><h2>What do you want to practice today?</h2></div>
      <div className="chat:scene-filters" role="group" aria-label="Filter by group">
        {GROUPS.map(([g, label]) => (
          <button key={g} data-scenario-group={g} aria-pressed={filter.has(g)} onClick={() => toggle(g)}
            className="chat:scene-filter">{label}</button>))}
      </div>
      {body}
    </div>
  );
}
