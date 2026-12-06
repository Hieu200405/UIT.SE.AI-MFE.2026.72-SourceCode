import React, { useEffect, useState } from 'react';
import type { createFacadeClient } from '@app/facade-client';
import type { Lesson, LessonAnswer, LessonSummary } from '@app/shared-types';

type Client = ReturnType<typeof createFacadeClient>;

export function Learning({ client, sample }: { client: Client; sample: boolean }) {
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
        const preview = sample && items[0] ? await client.getLesson(items[0].id) : undefined;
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
  }, [client, sample, attempt]);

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
  const xp = lessons?.reduce((total, item) => total + (item.status === 'done' ? item.xp : 0), 0);
  return (
    <section className="host:cutit-learning" lang="vi" aria-labelledby="learn-heading">
      <header className="host:cutit-learning-hero">
        <div>
          <p className="host:cutit-kicker">LÀNG SỚM</p>
          <h1 id="learn-heading">{result ? 'Qua chặng!' : lesson ? lesson.title : 'Lộ trình học'}</h1>
          <p>{lesson ? 'Chọn lời đáp phù hợp với tình huống.' : 'Chào hỏi · Làm quen'}</p>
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
          <p>Tem Làng sớm đã lưu · {result.xp} XP cho chặng này</p>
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
        <div className="host:cutit-map">
          <div className="host:cutit-map-heading"><p className="host:cutit-kicker">ĐIỂM DỪNG ĐẦU TIÊN</p><h2>Chào hỏi</h2></div>
          <ol className="host:cutit-trail">
          {lessons.map(item => (
            <li key={item.id} data-status={item.status} className="host:cutit-stop">
              <span className="host:cutit-pin" aria-hidden="true">{item.status === 'done' ? '✓' : item.status === 'ready' ? '▶' : '·'}</span>
              <div>
                <h2>{item.title}</h2>
                <p>{item.status === 'locked' ? 'Chưa mở' : item.status === 'done' ? 'Đã qua · Có tem' : 'Sẵn sàng'}</p>
              </div>
              {item.status !== 'locked' && (
                <button type="button" className="host:cutit-quiet" disabled={busy} onClick={() => void start(item.id)}>
                  {item.status === 'done' ? 'Luyện lại' : 'Vào chặng'} <span aria-hidden="true">→</span>
                </button>
              )}
            </li>
          ))}
          </ol>
        </div>
      )}
    </section>
  );
}
