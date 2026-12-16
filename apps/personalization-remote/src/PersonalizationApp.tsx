import React, { useEffect, useMemo, useState } from 'react';
import { eventBus } from '@app/event-bus';
import { createFacadeClient } from '@app/facade-client';
import type { LearningPassport, Profile, ProfileGender, RemoteProps, Region, ResidencePurpose } from '@app/shared-types';
import './styles.css';

(window.__reactCopies ||= []).push(React);

const PURPOSES: Array<[ResidencePurpose, string]> = [['long_term_travel', 'Du lịch dài ngày'], ['settling', 'Sinh sống tại Việt Nam'], ['learning_culture', 'Tìm hiểu văn hóa']];
const REGIONS: Array<[Region, string]> = [['north', 'Miền Bắc'], ['central', 'Miền Trung'], ['south', 'Miền Nam']];
const GENDERS: Array<[ProfileGender, string]> = [['unknown', 'Không muốn trả lời'], ['female', 'Nữ'], ['male', 'Nam']];
let version = 0; // chỉ để đánh số event trong phiên

const chip = (on: boolean) => 'profile:rounded-xl profile:border profile:px-4 profile:py-2 ' +
  (on ? 'profile:border-2 profile:border-[color:var(--cutit-primary,#286344)] profile:bg-[var(--cutit-selection,#e6eedf)] profile:font-semibold profile:text-[color:var(--cutit-primary,#286344)]' : 'profile:border-[color:var(--cutit-border,#dadccb)] profile:bg-[var(--cutit-surface,#fffdf6)]');

export default function PersonalizationApp(props: Partial<RemoteProps>) {
  const facadeUrl = props.facadeUrl ?? 'http://localhost:4000';
  const client = useMemo(() => createFacadeClient({ baseUrl: facadeUrl, accountCookies: props.accountId !== undefined, accountId: props.accountId }), [facadeUrl, props.accountId]);
  const [saved, setSaved] = useState<Profile | null>(null);
  const [p, setP] = useState<Profile | null>(null);
  const [age, setAge] = useState('');
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [passport, setPassport] = useState<LearningPassport>();

  const fetchProfile = () => { setLoad('loading'); client.getProfile().then((x) => { setSaved(x); setP(x); setAge(x.age == null ? '' : String(x.age)); setLoad('ready'); }).catch(() => setLoad('error')); };
  useEffect(fetchProfile, [client]);
  useEffect(() => { let active = true; void client.getPassport().then(data => { if (active) setPassport(data); }).catch(() => undefined); return () => { active = false; }; }, [client]);

  if (load === 'loading') return <section data-testid="profile-loading" className="profile:p-4"><div className="profile:h-6 profile:w-32 profile:rounded profile:bg-[var(--cutit-selection,#e7e5e4)]" /><div className="profile:mt-3 profile:h-40 profile:rounded profile:bg-[var(--cutit-selection,#e7e5e4)]" /></section>;
  if (load === 'error' || !p || !saved) return (
    <section role="alert" data-testid="profile-error" className="profile:p-10 profile:text-center">
      <strong className="profile:text-lg">Tạm thời chưa tải được hồ sơ</strong>
      <p className="profile:text-[color:var(--cutit-subtle,#57534e)]">Chưa tải được hồ sơ. Bạn vẫn có thể tiếp tục luyện hội thoại.</p>
      <button onClick={fetchProfile} className="profile:mt-3 profile:rounded-lg profile:bg-[var(--cutit-primary,#286344)] profile:px-5 profile:py-2 profile:text-[color:var(--cutit-primary-ink,#fffdf6)]">Thử lại</button>
    </section>);

  const save = async () => {
    const parsed = age.trim() === '' ? null : Number(age);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 5 || parsed > 120)) return setMsg({ kind: 'err', text: 'Nhập tuổi từ 5 đến 120.' });
    const next: Profile = { ...p, age: parsed };
    const changed = (Object.keys(next) as Array<keyof Profile>).filter((k) => next[k] !== saved[k]);
    if (!changed.length) return setMsg({ kind: 'info', text: 'Chưa có thay đổi' });
    setSaving(true); setMsg(null);
    try {
      const stored = await client.putProfile(next);
      setSaved(stored); setP(stored); version += 1;
      eventBus.publish({ type: 'profileUpdated', payload: { profileVersion: version, changedFields: changed } });
      setMsg({ kind: 'ok', text: `Đã lưu (v${version})` });
    } catch { setMsg({ kind: 'err', text: 'Chưa lưu được hồ sơ. Hãy thử lại.' }); }
    finally { setSaving(false); }
  };

  return (
    <section data-testid="profile" className="profile:flex profile:flex-col profile:gap-4 profile:p-4">
      <header className="profile:passport">
        <span className="profile:seal" aria-hidden="true">CT</span>
        <div><p lang="vi">HỘ CHIẾU · HỒ SƠ</p><h2 className="profile:cutit-title" lang="vi">Bạn học tiếng Việt</h2>
          <p>Chia sẻ thông tin để Cu Tít đề xuất bài luyện phù hợp.</p></div>
      </header>
      <dl className="profile:passport-metrics" lang="vi">
        <div><dt>Chuỗi ngày học</dt><dd>{passport?.activity.streak ?? 0} ngày</dd></div>
        <div><dt>Điểm đã nhận</dt><dd>{passport?.stamps.reduce((total, stamp) => total + stamp.xp, 0) ?? 0} XP</dd></div>
      </dl>
      <nav className="profile:passport-links" aria-label="Hộ chiếu và cài đặt" lang="vi">
        <a href="/passport">Bộ sưu tập</a>
        <a href="/progress">Tiến độ</a>
        <a href="/settings">Cài đặt</a>
      </nav>
      <div><div className="profile:mb-1 profile:font-semibold">Mục đích ở Việt Nam</div>
        <div role="group" aria-label="Mục đích ở Việt Nam" className="profile:flex profile:flex-wrap profile:gap-2">
          {PURPOSES.map(([v, l]) => <button key={v} aria-pressed={p.purpose === v} className={chip(p.purpose === v)} onClick={() => setP({ ...p, purpose: v })}>{l}</button>)}
        </div></div>
      <div className="profile:grid profile:gap-3 profile:sm:grid-cols-2">
        <label className="profile:flex profile:flex-col profile:gap-1 profile:font-semibold">Tuổi
          <input aria-label="Tuổi" inputMode="numeric" className="profile:rounded-xl profile:border profile:border-[color:var(--cutit-border,#d6d3d1)] profile:p-2 profile:font-normal" value={age} onChange={(e) => setAge(e.target.value)} />
        </label>
        <label className="profile:flex profile:flex-col profile:gap-1 profile:font-semibold">Giới tính
          <select aria-label="Giới tính" className="profile:rounded-xl profile:border profile:border-[color:var(--cutit-border,#d6d3d1)] profile:p-2 profile:font-normal" value={p.gender} onChange={(e) => setP({ ...p, gender: e.target.value as ProfileGender })}>
            {GENDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <div><div className="profile:mb-1 profile:font-semibold">Vùng bạn đang sống</div>
        <div role="group" aria-label="Vùng bạn đang sống" className="profile:flex profile:gap-2">
          {REGIONS.map(([v, l]) => <button key={v} aria-pressed={p.region === v} className={chip(p.region === v)} onClick={() => setP({ ...p, region: v })}>{l}</button>)}
        </div>
        <p className="profile:mt-1 profile:text-sm profile:text-[color:var(--cutit-subtle,#57534e)]">Giúp Cu Tít chọn từ ngữ địa phương phù hợp.</p></div>
      <div className="profile:flex profile:flex-wrap profile:items-center profile:gap-3">
        <button disabled={saving} onClick={save} className="profile:rounded-xl profile:bg-[var(--cutit-primary,#286344)] profile:px-6 profile:py-2 profile:font-semibold profile:text-[color:var(--cutit-primary-ink,#fffdf6)] profile:disabled:opacity-60">{saving ? 'Đang lưu…' : 'Lưu'}</button>
        <span className="profile:text-sm profile:text-[color:var(--cutit-subtle,#57534e)]">Dùng để gợi ý tình huống và cách xưng hô.</span>
        {msg && <span data-testid="profile-msg" role={msg.kind === 'err' ? 'alert' : 'status'} className={'profile:text-sm ' + (msg.kind === 'err' ? 'profile:text-red-700' : 'profile:text-[color:var(--cutit-accent,#115e59)]')}>{msg.text}</span>}
      </div>
    </section>
  );
}
