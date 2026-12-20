import React, { useEffect, useMemo, useState } from 'react';
import { createFacadeClient } from '@app/facade-client';
import type { WebAccount } from '@app/shared-types';
import { RemoteSlot } from './RemoteSlot';
import { getConfigErrors, getRemoteProps } from './config';
import { useRoute } from './router';
import { Account } from './Account';
import { Landing } from './Landing';
import { Learning } from './Learning';
import { Feedback } from './Feedback';
import { PracticeTools } from './PracticeTools';
import { Friends } from './Friends';
import { Passport } from './Passport';
import { LearningActivityTracker } from './LearningActivityTracker';

const TABS = [
  { path: '/learn', label: 'Học', icon: 'book', zone: 'trail' },
  { path: '/practice', label: 'Luyện tập', icon: 'repeat', zone: 'practice' },
  { path: '/chat', label: 'Cu Tít', icon: 'chat', zone: 'story' },
  { path: '/friends', label: 'Bạn bè', icon: 'people', zone: 'friends' },
  { path: '/personalization', label: 'Hồ sơ', icon: 'user', zone: 'passport' },
];

export function App() {
  const { path, navigate } = useRoute();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return localStorage.getItem('cutit-theme') === 'dark' ? 'dark' : 'light'; }
    catch { return 'light'; }
  });
  const [reduceMotion, setReduceMotion] = useState(() => {
    try { return localStorage.getItem('cutit-reduce-motion') === 'true'; }
    catch { return false; }
  });
  const toggleMotion = (reduce: boolean) => {
    setReduceMotion(reduce);
    try { localStorage.setItem('cutit-reduce-motion', String(reduce)); } catch { /* Storage can be disabled. */ }
  };
  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try { localStorage.setItem('cutit-theme', next); } catch { /* Storage can be disabled. */ }
  };
  const baseUrl = getRemoteProps().facadeUrl;
  const guestClient = useMemo(() => createFacadeClient({ baseUrl }), [baseUrl]);
  const accountClient = useMemo(() => createFacadeClient({ baseUrl, anonymousId: guestClient.anonymousId, accountCookies: true }), [baseUrl, guestClient]);
  const [session, setSession] = useState<'loading' | 'off' | 'error' | { account: WebAccount | null; googleEnabled: boolean }>('loading');
  const [accountVersion, setAccountVersion] = useState(0);
  useEffect(() => {
    let current = true;
    guestClient.getHealth().then(async health => {
      if (!current) return;
      if (!health.accounts) { setSession('off'); return; }
      try {
        const result = await accountClient.accounts.session();
        if (current) setSession(result);
      } catch { if (current) setSession('error'); }
    }).catch(() => { if (current) setSession('off'); });
    return () => { current = false; };
  }, [accountClient, guestClient]);
  const signedIn = typeof session === 'object' ? session.account : null;
  const accountId = typeof session === 'object' ? signedIn?.id ?? null : undefined;
  const scopedClient = useMemo(() => createFacadeClient({ baseUrl, anonymousId: guestClient.anonymousId, accountCookies: true, accountId }), [baseUrl, guestClient, accountId]);
  const activityClient = typeof session === 'object' ? scopedClient : guestClient;
  const slot = (name: 'chat' | 'progress' | 'personalization') => <RemoteSlot key={name + ':' + (accountId ?? 'guest') + ':' + accountVersion} name={name} accountId={accountId} />;
  let content: React.ReactNode;
  if (session === 'loading') content = <p role="status">Đang tải…</p>;
  else if (session === 'error') content = <p role="alert">Chưa kiểm tra được phiên đăng nhập. Hãy tải lại trang.</p>;
  else if (path === '/account') content = typeof session === 'object' ? <Account
    client={scopedClient} account={session.account} googleEnabled={session.googleEnabled}
    onAccount={account => setSession({ ...session, account })} onImport={() => setAccountVersion(value => value + 1)} />
    : <p>Máy chủ này chưa bật tài khoản.</p>;
  else if (path === '/welcome' || path === '/passport') content = <Passport
    key={path + ':' + (accountId ?? 'guest') + ':' + accountVersion}
    client={typeof session === 'object' ? scopedClient : guestClient}
    welcome={path === '/welcome'} onContinue={() => navigate('/learn')} />;
  else if (path === '/friends') content = signedIn
    ? <Friends key={signedIn.id} client={scopedClient} />
    : <p lang="vi">Bạn cần <a href="/account" className="host:underline">đăng nhập</a> để kết bạn và gửi tin nhắn.</p>;
  else if (path === '/feedback' || path === '/admin') content = signedIn
    ? <Feedback key={path + ':' + signedIn.id} client={scopedClient} admin={path === '/admin'} />
    : <p lang="vi">Bạn cần <a href="/account" className="host:underline">đăng nhập</a> để mở trang này.</p>;
  else if (path === '/learn' || path === '/learn/sample') content = <Learning
    key={path + ':' + (accountId ?? 'guest') + ':' + accountVersion} client={typeof session === 'object' ? scopedClient : guestClient} autoOpenFirst={path.endsWith('/sample')} />;
  else if (path === '/practice') content = <PracticeTools client={activityClient} />;
  else if (path === '/settings') content = (
    <section className="host:cutit-learning" lang="vi" aria-labelledby="cutit-settings">
      <header className="host:cutit-learning-hero">
        <div><p className="host:cutit-kicker">HỒ SƠ · TÙY CHỈNH</p><h1 id="cutit-settings">Trải nghiệm học</h1></div>
      </header>
      <div className="host:cutit-learning-card">
        <a href="/passport" className="host:cutit-quiet">Hộ chiếu học tập ↗</a>
        <label><input type="checkbox" checked={theme === 'dark'} onChange={toggleTheme} /> Giao diện tối</label>
        <label><input type="checkbox" checked={reduceMotion} onChange={event => toggleMotion(event.target.checked)} /> Giảm chuyển động</label>
        <p>Trình duyệt cũng áp dụng tùy chọn giảm chuyển động của hệ điều hành.</p>
      </div>
    </section>
  );
  else if (path === '/chat') content = slot('chat');
  else if (path === '/progress') content = slot('progress');
  else if (path === '/personalization') content = slot('personalization');
  else if (path === '/lab') content = ( // Dev: nhiều Remote cùng lúc (kiểm thử CSS/event-bus, Architecture §7)
    <div className="host:flex host:flex-col host:gap-4">
      {slot('chat')}{slot('progress')}{slot('personalization')}
    </div>);
  else if (path === '/') content = null;
  else content = <p data-testid="not-found" className="host:p-10 host:text-center">Không tìm thấy trang.</p>;

  const active = TABS.find(tab => tab.path === path)
    ?? (['/progress', '/passport', '/settings', '/account', '/feedback'].includes(path) ? TABS[4]
      : ['/welcome', '/learn/sample'].includes(path) ? TABS[0] : undefined);
  const link = (t: { path: string; label: string; icon?: string }, cls: (on: boolean) => string) => {
    const current = path === t.path || (!!t.icon && active?.path === t.path);
    return (
      <a key={t.path} href={t.path} aria-current={current ? 'page' : undefined}
        onClick={event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          const clearFragment = path === t.path && !!window.location.hash;
          navigate(t.path);
          if (clearFragment) window.dispatchEvent(new HashChangeEvent('hashchange'));
        }} className={cls(current)}>
        {t.icon && <span className="host:cutit-icon" data-icon={t.icon} aria-hidden="true" />}{t.label}
      </a>
    );
  };
  const brand = <a href="/" data-testid="host-title" className="host:cutit-brand" onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate('/');
  }}><span aria-hidden="true" /> Cu Tít</a>;
  const themeControl = <button type="button" className="host:cutit-quiet" onClick={toggleTheme}
    aria-label="Giao diện tối" aria-pressed={theme === 'dark'}>
    <span aria-hidden="true">{theme === 'dark' ? '☾ Tối' : '☀ Sáng'}</span>
  </button>;
  const section = path === '/chat' ? { title: 'Nói chuyện với Cu Tít', kicker: 'GÓC TRÒ CHUYỆN', icon: 'chat' }
    : path === '/progress' ? { title: 'Tiến độ chi tiết', kicker: 'NHẬT KÝ HỌC', icon: 'letter' }
    : path === '/personalization' ? { title: 'Hồ sơ của bạn', kicker: 'HỘ CHIẾU · XÓM CU TÍT', icon: 'stamp' } : null;
  const navigation = () => TABS.map(tab => link(tab, on => on
    ? 'host:cutit-nav-link host:cutit-nav-current' : 'host:cutit-nav-link'));

  const quickLinks = (
    <nav className="host:cutit-quicklinks" aria-label="Học tập và cài đặt">
            {link({ path: '/progress', label: 'Tiến độ' }, () => 'host:cutit-quiet')}
            {link({ path: '/passport', label: 'Hộ chiếu' }, () => 'host:cutit-quiet')}
            {link({ path: '/settings', label: 'Cài đặt' }, () => 'host:cutit-quicklink')}
            {signedIn && link({ path: '/feedback', label: 'Góp ý' }, () => 'host:cutit-quicklink')}
          </nav>
  );

  return (
    <div className="host:cutit-shell host:min-h-screen" data-theme={theme} data-reduce-motion={reduceMotion} data-landing={path === '/'}>
      <LearningActivityTracker path={path} client={activityClient} enabled={session !== 'loading' && session !== 'error'} />
      {path === '/' && <header className="host:cutit-header">
        {brand}
        <div className="host:cutit-header-actions">
          {themeControl}
          {link({ path: '/learn', label: 'Vào app học ↗' }, () => 'host:cutit-quiet')}
        </div>
      </header>}
      {getConfigErrors().length > 0 && (
        <p role="alert" data-testid="config-warning" className="host:bg-amber-100 host:px-6 host:py-2 host:text-sm host:text-amber-900">
          Cấu hình có lỗi. Đang dùng giá trị mặc định. {getConfigErrors().join('; ')}
        </p>)}
      {path === '/' ? <Landing onNavigate={navigate} /> : <div className="host:cutit-workspace" data-zone={active?.zone}>
        <aside className="host:cutit-rail">
          {brand}
          <p className="host:cutit-kicker">HỌC TIẾNG VIỆT</p>
          <nav aria-label="Điều hướng chính">{navigation()}</nav>
          {active && <div className="host:cutit-desktop-links">{quickLinks}</div>}
          <div className="host:cutit-rail-tools">
            {themeControl}
            {typeof session === 'object' && link({ path: '/account', label: signedIn ? 'Tài khoản' : 'Đăng nhập' }, () => 'host:cutit-quiet')}
          </div>
        </aside>
        <main className="host:cutit-main" data-reference-screen={section?.icon}>
          {active && <div className="host:cutit-mobile-links">{quickLinks}</div>}
          {section && <header className="host:cutit-reference-head" lang="vi">
            <div><p className="host:cutit-kicker">{section.kicker}</p><h1>{section.title}</h1></div>
            <span className="host:cutit-icon" data-icon={section.icon} aria-hidden="true" />
          </header>}
          {content}
        </main>
        {active && <aside className="host:cutit-context" aria-label="Gợi ý học tập">
          <section>
            <p className="host:cutit-kicker">NHỊP HỌC HÔM NAY</p>
            <h2>Mục tiêu học</h2>
            <p>Xem mục tiêu, chuỗi ngày học và tem đã nhận trong hộ chiếu.</p>
            {link({ path: '/passport', label: 'Xem hộ chiếu ↗' }, () => 'host:cutit-quicklink')}
          </section>
          <section>
            <p className="host:cutit-kicker">MỘT CHÚT TIẾNG VIỆT</p>
            <h2>“Dạ” và “ạ”</h2>
            <p>Thử ghép lời chào trong sổ luyện tập.</p>
            <a className="host:cutit-quicklink" href="/practice#assembly">Ghép lời chào ↗</a>
          </section>
        </aside>}
        <nav aria-label="Điều hướng dưới" data-testid="bottom-nav" className="host:cutit-bottom">{navigation()}</nav>
      </div>}
    </div>
  );
}
