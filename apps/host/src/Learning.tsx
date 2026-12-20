import { useEffect, useState } from 'react';
import type { createFacadeClient } from '@app/facade-client';
import type { Lesson, LessonAnswer, LessonSummary } from '@app/shared-types';

type Client = ReturnType<typeof createFacadeClient>;
const chapters = [
  { ids: ['greeting-elder', 'greeting-peer'], number: '01', name: 'Làng sớm', title: 'Chào hỏi', intro: 'Chào bà Năm và làm quen với bạn mới.' },
  { ids: ['market-quantity', 'market-payment'], number: '02', name: 'Chợ quê', title: 'Mua sắm', intro: 'Hỏi giá, chọn số lượng và thanh toán.' },
  { ids: ['riverside-direction', 'riverside-ticket'], number: '03', name: 'Bến sông', title: 'Hỏi đường và giờ đi', intro: 'Hỏi vị trí, giờ khởi hành và mua vé.' },
];

export function Learning({ client, autoOpenFirst }: { client: Client; autoOpenFirst: boolean }) {
  const [selectedChapter, setSelectedChapter] = useState(0);
  const [lessons, setLessons] = useState<LessonSummary[]>();
  const [lesson, setLesson] = useState<Lesson>();
  const [question, setQuestion] = useState(0);
  const [answer, setAnswer] = useState<number>();
  const [feedback, setFeedback] = useState<LessonAnswer>();
  const [result, setResult] = useState<Lesson>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const items = await client.getLessons();
        const preview = autoOpenFirst && items[0] ? await client.getLesson(items[0].id) : undefined;
        if (!active) return;
        setLessons(items);
        if (preview) {
          setLesson(preview);
          setQuestion(preview.nextQuestion);
        }
      } catch {
        if (active) setProblem('Chưa tải được lộ trình. Hãy thử lại.');
      }
    }
    void load();
    return () => { active = false; };
  }, [client, autoOpenFirst, attempt]);

  async function start(id: string) {
    setBusy(true);
    setProblem('');
    try {
      const next = await client.getLesson(id);
      setLesson(next);
      setQuestion(next.nextQuestion);
      setAnswer(undefined);
      setFeedback(undefined);
    } catch {
      setProblem('Chưa mở được chặng này. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    if (!lesson || answer === undefined || busy) return;
    setBusy(true);
    setProblem('');
    try {
      const response = await client.answerLesson(lesson.id, question, answer);
      setFeedback(response);
      setLessons(response.lessons);
    } catch {
      setProblem('Chưa kiểm tra được câu trả lời. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  }

  function advance() {
    if (!lesson) return;
    if (question + 1 === lesson.questions.length) {
      setResult(lesson);
      setLesson(undefined);
    } else setQuestion(question + 1);
    setAnswer(undefined);
    setFeedback(undefined);
  }

  function back() {
    setLesson(undefined);
    setResult(undefined);
    setProblem('');
  }

  const current = lesson?.questions[question];
  const complete = lessons?.filter(item => item.status === 'done').length ?? 0;
  const xp = lessons?.reduce((total, item) => total + (item.status === 'done' ? item.xp : 0), 0);
  const chapter = chapters[selectedChapter];
  const chapterLessons = lessons?.filter(item => chapter.ids.includes(item.id)) ?? [];
  const chapterComplete = chapterLessons.filter(item => item.status === 'done').length;
  return (
    <section className="host:cutit-learning" lang="vi" aria-labelledby="learn-heading">
      <header className="host:cutit-learning-hero">
        <div>
          <p className="host:cutit-kicker">{chapters.find(chapter => chapter.ids.includes(lesson?.id ?? result?.id ?? ''))?.name.toLocaleUpperCase('vi-VN') ?? 'LỘ TRÌNH CU TÍT'}</p>
          <h1 id="learn-heading">{result ? 'Qua chặng!' : lesson ? lesson.title : 'Lộ trình học'}</h1>
          <p>{lesson ? 'Chọn lời đáp phù hợp với tình huống.' : 'Học theo chặng · Lưu tiến độ và nhận XP'}</p>
        </div>
        {xp !== undefined && <strong>{xp} XP</strong>}
      </header>
      {problem && <p role="alert">{problem}</p>}
      {!lessons && (problem
        ? <button type="button" className="host:cutit-quiet" onClick={() => { setProblem(''); retry(attempt + 1); }}>Thử lại</button>
        : <p role="status">Đang tải lộ trình…</p>)}
      {result && (
        <div className="host:cutit-learning-card">
          <h2>{result.title}</h2>
          <p>Tem đã lưu · {result.xp} XP cho chặng này</p>
          <button type="button" className="host:cutit-primary" onClick={back}>Về lộ trình →</button>
        </div>
      )}
      {lesson && current && (
        <form className="host:cutit-learning-card" onSubmit={event => {
          event.preventDefault();
          if (feedback?.correct) advance();
          else void check();
        }}>
          <button type="button" className="host:cutit-quiet" onClick={back} disabled={busy}>← Về lộ trình</button>
          <p>Câu {question + 1} / {lesson.questions.length}</p>
          <p>{current.context}</p>
          <fieldset disabled={busy || feedback?.correct}>
            <legend>{current.prompt}</legend>
            {current.choices.map((choice, index) => (
              <label className="host:cutit-choice" key={choice}>
                <input type="radio" name="answer" checked={answer === index} onChange={() => {
                  setAnswer(index);
                  setFeedback(undefined);
                }} /> {choice}
              </label>
            ))}
          </fieldset>
          {feedback && (
            <p className="host:cutit-feedback" role="status">
              <b>{feedback.correct ? 'Chính xác!' : 'Thử lại nhé.'}</b> {feedback.explanation}
            </p>
          )}
          <button type="submit" className="host:cutit-primary" disabled={answer === undefined || busy}>
            {busy ? 'Đang kiểm tra…' : feedback?.correct ? 'Tiếp tục →' : 'Kiểm tra'}
          </button>
        </form>
      )}
      {lessons && !lesson && !result && (
        <div className="host:cutit-world">
          <nav className="host:cutit-districts" aria-label="Chọn khu vực trên bản đồ">
            {chapters.map((item, index) => {
              const group = lessons.filter(lessonItem => item.ids.includes(lessonItem.id));
              const opened = group.some(lessonItem => lessonItem.status !== 'locked');
              return <button key={item.number} type="button" aria-pressed={selectedChapter === index}
                data-locked={!opened} onClick={() => setSelectedChapter(index)}>
                <span>{item.number}</span><b>{item.name}</b><small>{opened ? `${group.filter(lessonItem => lessonItem.status === 'done').length}/${group.length} chặng` : 'Chưa mở'}</small>
              </button>;
            })}
          </nav>
          <header className="host:cutit-chapter">
            <span className="host:cutit-icon" data-icon="book" aria-hidden="true" />
            <div><p className="host:cutit-kicker">CHƯƠNG {chapter.number} · {chapter.name.toLocaleUpperCase('vi-VN')}</p><h2>{chapter.title}</h2></div>
            <div className="host:cutit-chapter-progress">
              <strong>{chapterComplete} / {chapterLessons.length} chặng</strong>
              <progress aria-label={'Tiến độ chương ' + chapter.name} value={chapterComplete} max={chapterLessons.length || 1} />
            </div>
          </header>
          <section className="host:cutit-map" data-chapter={chapter.number} aria-label={'Bản đồ ' + chapter.name}>
            <div className="host:cutit-map-heading"><p className="host:cutit-kicker">{chapter.name.toLocaleUpperCase('vi-VN')} ✦</p></div>
            <div className="host:cutit-map-cast" aria-hidden="true"><span /><b>{selectedChapter === 0 ? 'Bà Năm' : 'Cu Tít'}</b></div>
            <svg className="host:cutit-map-trail" viewBox="0 0 420 400" preserveAspectRatio="none" aria-hidden="true"><path d="M73 20 C65 50,180 43,169 99 S104 175,114 205 S295 256,269 302 S96 320,101 388" /></svg>
            <ol className="host:cutit-trail">
              {chapterLessons.map(item => (
                <li key={item.id} data-status={item.status} className="host:cutit-stop">
                  <span className="host:cutit-pin" aria-hidden="true">{item.status === 'done' ? '✓' : item.status === 'ready' ? '▶' : '·'}</span>
                  <div>
                    <h2>{item.title}</h2>
                    <p>{item.status === 'locked' ? 'Chưa mở' : item.status === 'done' ? 'Đã qua · Có tem' : 'Sẵn sàng'}</p>
                    {item.status === 'ready' && <p>{chapter.intro}</p>}
                  </div>
                  {item.status !== 'locked' && (
                    <button type="button" className={item.status === 'ready' ? 'host:cutit-primary' : 'host:cutit-quiet'} disabled={busy} onClick={() => void start(item.id)}>
                      {item.status === 'done' ? 'Luyện lại' : 'Vào chặng'} <span aria-hidden="true">→</span>
                    </button>
                  )}
                </li>
              ))}
            </ol>
            <a className="host:cutit-map-reward" href="/passport"><span className="host:cutit-icon" data-icon="stamp" aria-hidden="true" />
              <span><strong>Hộ chiếu Cu Tít</strong><small>{complete ? `${complete}/${lessons.length} chặng đã qua` : 'Nhận tem khi qua chặng'}</small></span>
            </a>
          </section>
        </div>
      )}
    </section>
  );
}
