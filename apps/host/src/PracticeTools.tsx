import { useEffect, useRef, useState } from 'react';
import { PracticeExercises } from './PracticeExercises';
import type { createFacadeClient } from '@app/facade-client';
import type { PracticeStats, PracticeToolId, ReviewCardId } from '@app/shared-types';

type Client = ReturnType<typeof createFacadeClient>;

const exercises = [
  { id: 'tones', icon: 'mic', tag: 'THANH ĐIỆU', title: 'Phòng thanh điệu', description: 'Phân biệt thanh ngang, sắc và huyền.', action: 'Thử thanh điệu' },
  { id: 'dialect', icon: 'flag', tag: 'TRA CỨU', title: 'Phương ngữ', description: 'Khám phá cách gọi khác nhau giữa các miền.', action: 'Xem ví dụ' },
  { id: 'culture', icon: 'book', tag: 'TRA CỨU', title: 'Cách xưng hô', description: 'Chọn người đối diện để xem lời chào.', action: 'Tra cứu' },
  { id: 'review', icon: 'repeat', tag: 'ÔN LẠI', title: 'Hộp thẻ ôn', description: 'Lật thẻ để nhớ lại lời chào đã học.', action: 'Mở thẻ' },
  { id: 'voice', icon: 'mic', tag: 'PHÁT ÂM', title: 'Luyện nghe và nói', description: 'Nghe mẫu, ghi âm và nghe lại.', action: 'Luyện phát âm' },
  { id: 'camera', icon: 'book', tag: 'XEM TRƯỚC', title: 'Từ vựng qua camera', description: 'Xem khung camera và thẻ từ mẫu.', action: 'Xem thẻ từ' },
];
const readExercise = () => {
  const id = window.location.hash.slice(1);
  return id === 'assembly' || exercises.some(item => item.id === id) ? id : '';
};

export function PracticeTools({ client }: { client: Client }) {
  const [view, setView] = useState(readExercise);
  const content = useRef<HTMLElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    const update = () => {
      moved.current = true;
      setView(readExercise());
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    content.current?.querySelector<HTMLElement>(view ? 'h2' : 'h1')?.focus();
  }, [view]);
  const [stats, setStats] = useState<PracticeStats>();
  const [saveProblem, setSaveProblem] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  useEffect(() => {
    let current = true;
    void client.getPracticeStats().then(value => { if (current) setStats(value); }).catch(() => { if (current) setSaveProblem('Chưa tải được lịch sử luyện tập. Hãy thử lại.'); });
    return () => { current = false; };
  }, [client]);
  const recordAttempt = async (toolId: PracticeToolId, correct: boolean, reviewCardId?: ReviewCardId) => {
    setSaveProblem('');
    try {
      await client.recordPracticeAttempt(toolId, correct, reviewCardId);
      setStats(await client.getPracticeStats());
      setSaveStatus(correct ? 'Đã lưu lượt làm đúng.' : 'Đã lưu lượt cần ôn thêm.');
    } catch { setSaveProblem('Chưa lưu được lượt luyện. Hãy thử lại.'); }
  };
  return (
    <section className="host:cutit-learning host:cutit-practice" lang="vi" ref={content} aria-labelledby="practice-tools">
      <header className="host:cutit-learning-hero">
        <div>
          <p className="host:cutit-kicker">SỔ LUYỆN NHANH</p>
          <h1 id="practice-tools" tabIndex={-1}>Luyện tập</h1>
        </div>
        {stats && <div className="host:cutit-practice-stats" aria-live="polite">
          <span>{stats.total} lượt · {stats.total ? Math.round(stats.correct / stats.total * 100) : 0}% đúng · {stats.reviewCards.filter(card => card.due).length} thẻ đến hạn</span>
          {stats.recent.length > 0 && <details>
            <summary>Lịch sử</summary>
            <ol>{stats.recent.slice(0, 5).map(attempt => <li key={attempt.id}>
              {({ assembly: 'Ghép lời chào', tones: 'Thanh điệu', dialect: 'Phương ngữ', culture: 'Cách xưng hô', review: 'Thẻ ôn' } as const)[attempt.toolId]}
              {' · '}{attempt.correct ? 'Đã nhớ' : 'Cần ôn thêm'}{' · '}
              <time dateTime={attempt.attemptedAt}>{new Date(attempt.attemptedAt).toLocaleString('vi-VN')}</time>
            </li>)}</ol>
          </details>}
        </div>}
        <a className="host:cutit-quicklink" href="/chat">Hội thoại với Cu Tít ↗</a>
      </header>
      {!view && <>
        {saveProblem && <p role="alert">{saveProblem}</p>}
        <div className="host:cutit-notebook">
          <div><p className="host:cutit-kicker">MỘT LƯỢT ÔN NGẮN</p>
            <h2>Ghép lời chào</h2><p>Sắp xếp các từ để chào bà Năm.</p>
            <a className="host:cutit-primary" href="#assembly">Ghép câu →</a>
          </div>
          <span className="host:cutit-thinker" aria-hidden="true" />
        </div>
        <div className="host:cutit-practice-grid">
          <article className="host:cutit-feature">
            <p className="host:cutit-kicker"><span className="host:cutit-icon" data-icon="repeat" aria-hidden="true" /> ÔN LẠI</p>
            <h2>Ôn lời chào</h2><p>Nhớ lại cách xưng hô với người lớn.</p>
            <a className="host:cutit-quicklink" href="/learn/sample">Làm bài ôn ↗</a>
          </article>
          {exercises.map(item => <article className="host:cutit-feature" key={item.id}>
            <p className="host:cutit-kicker"><span className="host:cutit-icon" data-icon={item.icon} aria-hidden="true" /> {item.tag}</p>
            <h2>{item.title}</h2><p>{item.description}</p>
            <a className="host:cutit-quicklink" href={'#' + item.id}>{item.action} ↗</a>
          </article>)}
        </div>
      </>}
      {view && <><a className="host:cutit-quiet" href="#">← Luyện tập</a>
        {saveProblem && <p role="alert">{saveProblem}</p>}{saveStatus && <p role="status">{saveStatus}</p>}</>}
      <PracticeExercises view={view} stats={stats} recordAttempt={recordAttempt} />
    </section>
  );
}
