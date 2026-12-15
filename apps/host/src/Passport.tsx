import React, { useEffect, useState } from 'react';
import type { FacadeClient } from '@app/facade-client';
import type { LearningGoal, LearningPassport } from '@app/shared-types';

const goals: LearningGoal[] = [5, 10, 15];
const localDay = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export function Passport({ client, welcome, onContinue }: { client: FacadeClient; welcome: boolean; onContinue: () => void }) {
  const [passport, setPassport] = useState<LearningPassport>();
  const [goal, setGoal] = useState<LearningGoal>(5);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const data = await client.getPassport(localDay());
        if (current) {
          setPassport(data);
          setGoal(data.goalMinutes ?? 5);
        }
      } catch {
        if (current) setProblem('Chưa tải được hộ chiếu học tập.');
      }
    }
    void load();
    return () => { current = false; };
  }, [client, attempt]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setProblem('');
    setSaved(false);
    try {
      setPassport(await client.setGoal(goal, localDay()));
      setSaved(true);
      if (welcome) onContinue();
    } catch {
      setProblem('Chưa lưu được mục tiêu. Hãy thử lại.');
    } finally {
      setPending(false);
    }
  }

  const learnedMinutes = Math.floor((passport?.activity.todaySeconds ?? 0) / 60);
  const progressPercent = passport?.goalMinutes
    ? Math.min(100, Math.round(passport.activity.todaySeconds / (passport.goalMinutes * 60) * 100)) : 0;

  return <section className="host:cutit-learning" lang="vi" aria-labelledby="passport-heading">
    <header className="host:cutit-learning-hero">
      <div>
        <p className="host:cutit-kicker">{welcome ? 'BẮT ĐẦU' : 'HỒ SƠ · BỘ SƯU TẬP'}</p>
        <h1 id="passport-heading">{welcome ? 'Đi dạo với mình nhé!' : 'Hộ chiếu học tập'}</h1>
      </div>
    </header>
    {problem && <p role="alert">{problem}</p>}
    {!passport && (problem
      ? <button className="host:cutit-quiet" type="button" onClick={() => { setProblem(''); retry(value => value + 1); }}>Thử lại</button>
      : <p role="status">Đang tải hộ chiếu…</p>)}
    {passport && (
      <>
        <form className="host:cutit-learning-card" onSubmit={event => void save(event)}>
          <h2>Mục tiêu hôm nay</h2>
          <p>Chọn số phút bạn muốn dành cho tiếng Việt mỗi ngày.</p>
          {!welcome && passport && <>
            <p>{learnedMinutes}/{passport.goalMinutes ?? goal} phút hôm nay · {passport.activity.streak} ngày liên tiếp</p>
            <progress max={100} value={progressPercent} aria-label="Tiến độ mục tiêu học hôm nay" />
            <p role="status">{passport.activity.goalMet ? 'Bạn đã đạt mục tiêu hôm nay!' : `Còn ${Math.max(0, (passport.goalMinutes ?? goal) - learnedMinutes)} phút để đạt mục tiêu.`}</p>
          </>}
          <fieldset disabled={pending}>
            <legend>Thời gian học</legend>
            {goals.map(value => (
              <label className="host:cutit-choice" key={value}>
                <input type="radio" name="goal" checked={value === goal} onChange={() => { setGoal(value); setSaved(false); }} />
                {value} phút
              </label>
            ))}
          </fieldset>
          <button className="host:cutit-primary" disabled={pending}>{welcome ? 'Vào lộ trình →' : 'Lưu mục tiêu'}</button>
          {saved && <p role="status">Đã lưu mục tiêu.</p>}
        </form>
        {!welcome && <div className="host:cutit-learning-card">
          <h2>Tem đã nhận · {passport.stamps.reduce((sum, stamp) => sum + stamp.xp, 0)} XP</h2>
          {passport.stamps.length ? <ol className="host:cutit-steps">
            {passport.stamps.map(stamp => <li key={stamp.lessonId}>
              <span aria-hidden="true">✧</span>
              <h3>{stamp.title}</h3>
              <p>{stamp.xp} XP {stamp.completedAt && <time dateTime={stamp.completedAt}>
                · {new Date(stamp.completedAt).toLocaleDateString('vi-VN')}
              </time>}</p>
            </li>)}
          </ol> : <p>Hoàn thành chặng đầu tiên để nhận một tem.</p>}
        </div>}
      </>
    )}
  </section>;
}
