import React, { useEffect, useRef, useState } from 'react';
import { CameraVocabulary, Pronunciation } from './DevicePractice';
import type { createFacadeClient } from '@app/facade-client';
import type { PracticeStats, PracticeToolId, ReviewCardId } from '@app/shared-types';

type Client = ReturnType<typeof createFacadeClient>;

const words = ['bà', 'ạ!', 'chào', 'Cháu'];
const dialects = [
  { title: 'Bắc', example: 'quả dứa' },
  { title: 'Trung', example: 'trái thơm' },
  { title: 'Nam', example: 'trái khóm' },
];
const tones = ['ma', 'má', 'mà'];
const greetings = [
  { id: 'elder-greeting', person: 'Bà', phrase: 'Cháu chào bà ạ!' },
  { id: 'aunt-greeting', person: 'Cô', phrase: 'Cháu chào cô ạ!' },
  { id: 'peer-greeting', person: 'Bạn', phrase: 'Chào bạn!' },
] as const;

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
  const [phrase, setPhrase] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [tone, setTone] = useState<number>();
  const [region, setRegion] = useState(0);
  const [person, setPerson] = useState(0);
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
      {view === 'assembly' && <div className="host:cutit-learning-card">
        <h2 tabIndex={-1}>Ghép một lời chào lễ phép</h2>
        <p>Bà Năm hỏi “Ôi, cháu tới chơi à?”</p>
        <b>Câu của bạn · {phrase.length}/{words.length} từ</b>
        <div className="host:cutit-tool-options" role="group" aria-label="Câu đã ghép">
          {phrase.map(word => <button className="host:cutit-quiet" type="button" key={word} aria-label={'Gỡ từ ' + word} onClick={() => {
            setPhrase(list => list.filter(item => word !== item));
            setChecked(false);
          }}>{word}</button>)}
          {!phrase.length && <p>Chọn từ bên dưới theo thứ tự.</p>}
        </div>
        <div className="host:cutit-tool-options" role="group" aria-label="Các mảnh từ">
          {words.map(word => <button className="host:cutit-quiet" type="button" key={word} disabled={phrase.includes(word)}
            onClick={() => setPhrase(list => list.includes(word) ? list : [...list, word])}>{word}</button>)}
        </div>
        {checked && <p role="status">{phrase.join(' ') === 'Cháu chào bà ạ!'
          ? 'Đúng rồi! “Cháu chào bà ạ!”'
          : 'Chưa đúng thứ tự. Bấm vào từng từ để gỡ rồi thử lại.'}</p>}
        <button className="host:cutit-primary" type="button" disabled={phrase.length !== words.length} onClick={() => {
          setChecked(true);
          void recordAttempt('assembly', phrase.join(' ') === 'Cháu chào bà ạ!');
        }}>Kiểm tra câu</button>
      </div>}
      {view === 'tones' && <div className="host:cutit-learning-card">
        <h2 tabIndex={-1}>Từ nào mang thanh sắc?</h2>
        <div className="host:cutit-tool-options" role="group" aria-label="Chọn tiếng có thanh sắc">
          {tones.map((word, index) => <button className="host:cutit-quiet" type="button" key={word}
            aria-pressed={tone === index} onClick={() => { setTone(index); void recordAttempt('tones', index === 1); }}>{word}</button>)}
        </div>
        {tone !== undefined && <p role="status">{tone === 1 ? 'Đúng! “Má” có dấu sắc.' : 'Thử lại nhé. Tìm dấu sắc (´).'}</p>}
      </div>}
      {view === 'dialect' && <div className="host:cutit-learning-card">
        <h2 tabIndex={-1}>Một loại quả, nhiều cách gọi</h2>
        <p>Cách gọi có thể khác theo địa phương và gia đình.</p>
        <div className="host:cutit-tool-options" role="group" aria-label="Chọn miền">
          {dialects.map((item, index) => <button className="host:cutit-quiet" type="button" key={item.title}
            aria-pressed={region === index} onClick={() => setRegion(index)}>{item.title}</button>)}
        </div>
        <p role="status"><b>{dialects[region].example}</b> · Ví dụ cách gọi có thể gặp ở miền {dialects[region].title}.</p>
      </div>}
      {view === 'culture' && <div className="host:cutit-learning-card">
        <h2 tabIndex={-1}>Bạn đang gặp ai?</h2>
        <p>Chọn một người để xem lời chào đã gặp trong bài.</p>
        <div className="host:cutit-tool-options" role="group" aria-label="Người đối diện">
          {greetings.map((item, index) => <button className="host:cutit-quiet" type="button" key={item.person}
            aria-pressed={person === index} onClick={() => setPerson(index)}>{item.person}</button>)}
        </div>
        <p role="status"><b>{greetings[person].phrase}</b></p>
      </div>}
      {view === 'review' && <div className="host:cutit-learning-card">
        <h2 tabIndex={-1}>Hộp thẻ ôn</h2>
        <p>Thẻ nhớ được sẽ quay lại sau 1, 3, 7 rồi tối đa 14 ngày. Thẻ cần ôn thêm sẽ ở lại hàng đợi hôm nay.</p>
        {greetings.map(item => {
          const schedule = stats?.reviewCards.find(card => card.cardId === item.id);
          return <details key={item.id}>
          <summary>Bạn chào {item.person.toLocaleLowerCase('vi-VN')} thế nào?</summary>
          <p>{item.phrase}</p>
          <p className="host:cutit-review-status" aria-live="polite">{schedule?.due ? 'Đến hạn ôn hôm nay' : schedule?.dueAt ? `Ôn lại ngày ${new Date(schedule.dueAt).toLocaleDateString('vi-VN')}` : 'Thẻ mới · đến hạn hôm nay'}</p>
          <button type="button" className="host:cutit-quiet" onClick={() => void recordAttempt('review', true, item.id)}>Mình nhớ được</button>
          <button type="button" className="host:cutit-quiet" onClick={() => void recordAttempt('review', false, item.id)}>Ôn thêm lần nữa</button>
        </details>;
        })}
      </div>}
      {view === 'voice' && <Pronunciation />}
      {view === 'camera' && <CameraVocabulary />}
    </section>
  );
}
