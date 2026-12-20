import { useState } from 'react';
import { CameraVocabulary, Pronunciation } from './DevicePractice';
import type { PracticeStats, PracticeToolId, ReviewCardId } from '@app/shared-types';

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

export function PracticeExercises({ view, stats, recordAttempt }: {
  view: string; stats?: PracticeStats;
  recordAttempt: (toolId: PracticeToolId, correct: boolean, reviewCardId?: ReviewCardId) => Promise<void>;
}) {
  const [phrase, setPhrase] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [tone, setTone] = useState<number>();
  const [region, setRegion] = useState(0);
  const [person, setPerson] = useState(0);
  return <>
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
  </>;
}
