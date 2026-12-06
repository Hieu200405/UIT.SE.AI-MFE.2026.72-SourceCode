import React, { useEffect, useRef, useState } from 'react';
import { loadSpeechVoices, speakVietnamese, stopSpeech } from '@app/ai-service-facade/src/browser-speech.ts';

const examples = ['ma', 'má', 'mà'];
const objects = [
  { word: 'quyển sách', phrase: 'Đây là một quyển sách.' },
  { word: 'cái cốc', phrase: 'Đây là một cái cốc.' },
  { word: 'cây bút', phrase: 'Đây là một cây bút.' },
];

function stop(stream?: MediaStream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function Pronunciation() {
  const [example, setExample] = useState(0);
  const [status, setStatus] = useState<'idle' | 'opening' | 'recording'>('idle');
  const [notice, setNotice] = useState('');
  const [recording, setRecording] = useState<string>();
  const recorder = useRef<MediaRecorder>();
  const url = useRef<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    loadSpeechVoices();
    return () => {
      active.current = false;
      stopSpeech();
      clearTimeout(timer.current);
      if (recorder.current) {
        recorder.current.onstop = null;
        if (recorder.current.state !== 'inactive') recorder.current.stop();
        stop(recorder.current.stream);
      }
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);

  function end() {
    const instance = recorder.current;
    if (!instance || instance.state === 'inactive') return;
    clearTimeout(timer.current);
    instance.stop();
    stop(instance.stream);
  }

  async function start() {
    setStatus('opening');
    setNotice('');
    let stream: MediaStream | undefined;
    try {
      if (typeof MediaRecorder === 'undefined') throw new Error('Missing recorder');
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) { stop(stream); return; }
      const instance = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.current = instance;
      instance.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      instance.onstop = () => {
        stop(instance.stream);
        if (!active.current) return;
        setStatus('idle');
        if (!chunks.length) { setNotice('Bản ghi trống. Hãy thử lại.'); return; }
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(new Blob(chunks, { type: instance.mimeType }));
        setRecording(url.current);
      };
      instance.onerror = () => {
        clearTimeout(timer.current);
        stop(instance.stream);
        if (active.current) { setStatus('idle'); setNotice('Ghi âm bị gián đoạn.'); }
      };
      instance.start();
      setStatus('recording');
      timer.current = setTimeout(end, 30_000);
    } catch (error) {
      stop(stream);
      if (!active.current) return;
      setStatus('idle');
      setNotice(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Bạn chưa cấp quyền microphone.'
        : 'Không mở được microphone trên trình duyệt này.');
    }
  }

  return <div className="host:cutit-learning-card">
    <h2 tabIndex={-1}>Luyện nghe và nói</h2>
    <div className="host:cutit-tool-options" role="group" aria-label="Từ luyện phát âm">
      {examples.map((word, index) => <button type="button" className="host:cutit-quiet" key={word} aria-pressed={index === example}
        disabled={status !== 'idle'} onClick={() => { stopSpeech(); setExample(index); }}>{word}</button>)}
    </div>
    <div className="host:cutit-tool-options">
      <button type="button" className="host:cutit-quiet" disabled={status !== 'idle'} onClick={() => {
        setNotice('');
        void speakVietnamese(examples[example]).catch(() => {
          if (active.current) setNotice('Thiết bị chưa có giọng tiếng Việt khả dụng.');
        });
      }}>Nghe mẫu</button>
      {status === 'recording'
        ? <button type="button" className="host:cutit-quiet" onClick={end}>Dừng ghi âm</button>
        : <button type="button" className="host:cutit-quiet" disabled={status === 'opening'} onClick={() => void start()}>Ghi âm</button>}
    </div>
    {status === 'recording' && <p role="status">Đang ghi âm · tối đa 30 giây</p>}
    {recording && <audio controls src={recording} aria-label="Nghe lại bản ghi" />}
    {notice && <p role="status">{notice}</p>}
    <p>Bản ghi chỉ dùng để nghe lại trong phiên này.</p>
  </div>;
}

export function CameraVocabulary() {
  const [item, setItem] = useState(0);
  return <div className="host:cutit-learning-card">
    <h2 tabIndex={-1}>Từ vựng qua camera</h2>
    <p>Màn xem trước · Camera sẽ được bổ sung sau.</p>
    <div className="host:cutit-camera" aria-hidden="true"><span>◉</span></div>
    <p role="status"><b>{objects[item].word}</b> · {objects[item].phrase}</p>
    <button type="button" className="host:cutit-quiet" onClick={() => setItem((item + 1) % objects.length)}>Thẻ tiếp theo →</button>
  </div>;
}
