import React, { useEffect, useRef, useState } from 'react';
import type { FacadeClient } from '@app/facade-client';
import type { FriendCall } from '@app/shared-types';

type Connection = { peer: RTCPeerConnection; stream: MediaStream; id?: string };

function gather(peer: RTCPeerConnection) {
  return new Promise<void>(resolve => {
    if (peer.iceGatheringState === 'complete') return resolve();
    const finish = () => {
      clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => { if (peer.iceGatheringState === 'complete') finish(); };
    const timer = setTimeout(finish, 3500);
    peer.addEventListener('icegatheringstatechange', check);
  });
}

function closeConnection(connection?: Connection) {
  if (!connection) return;
  connection.peer.onconnectionstatechange = null;
  connection.peer.ontrack = null;
  connection.peer.close();
  connection.stream.getTracks().forEach(track => track.stop());
}

export function FriendVoice({ client, threadId }: { client: FacadeClient; threadId: string }) {
  const [call, setCall] = useState<FriendCall | null>(null);
  const [phase, setPhase] = useState<'idle' | 'opening' | 'waiting' | 'connecting' | 'connected'>('idle');
  const [problem, setProblem] = useState('');
  const audio = useRef<HTMLAudioElement>(null);
  const connection = useRef<Connection>();
  const generation = useRef(0);
  const polling = useRef(false);

  function stop() {
    generation.current += 1;
    closeConnection(connection.current);
    connection.current = undefined;
    if (audio.current) audio.current.srcObject = null;
  }

  useEffect(() => {
    let mounted = true;
    async function poll() {
      if (polling.current) return;
      polling.current = true;
      const token = generation.current;
      try {
        const response = await client.social.call(threadId);
        if (!mounted || token !== generation.current) return;
        const active = connection.current;
        // Ignore snapshots taken before a dial or answer has committed.
        if (active && !active.id) return;
        if (active?.id && active.id !== response.call?.id) {
          stop();
          setPhase('idle');
        }
        setCall(response.call);
        const answer = response.call?.answer;
        if (active?.id === response.call?.id && active && response.call?.outgoing && answer && !active.peer.remoteDescription) {
          await active.peer.setRemoteDescription({ type: 'answer', sdp: answer });
        }
      } catch {
        if (mounted && token === generation.current && connection.current?.id) setProblem('Chưa kiểm tra được trạng thái cuộc gọi.');
      } finally {
        polling.current = false;
      }
    }
    void poll();
    const interval = setInterval(() => void poll(), 1500);
    return () => {
      mounted = false;
      clearInterval(interval);
      const id = connection.current?.id;
      stop();
      if (id) void client.social.endCall(threadId, id).catch(() => {});
    };
  }, [client, threadId]);

  async function start(incoming?: FriendCall) {
    if (phase !== 'idle' || connection.current) return;
    setPhase('opening');
    setProblem('');
    const token = ++generation.current;
    let active: Connection | undefined;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation.current !== token) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      let peer: RTCPeerConnection;
      try { peer = new RTCPeerConnection(); }
      catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
      active = { stream, peer };
      connection.current = active;
      peer.ontrack = event => {
        if (audio.current) audio.current.srcObject = event.streams[0] ?? new MediaStream([event.track]);
      };
      peer.onconnectionstatechange = () => {
        if (generation.current !== token) return;
        if (peer.connectionState === 'connected') setPhase('connected');
        else if (peer.connectionState === 'failed') {
          const id = connection.current?.id;
          stop();
          setPhase('idle');
          setCall(null);
          setProblem('Không thiết lập được đường truyền âm thanh.');
          if (id) void client.social.endCall(threadId, id).catch(() => {});
        }
      };
      stream.getTracks().forEach(track => peer.addTrack(track, stream));
      if (incoming) await peer.setRemoteDescription({ type: 'offer', sdp: incoming.offer });
      await peer.setLocalDescription(incoming ? await peer.createAnswer() : await peer.createOffer());
      await gather(peer);
      if (generation.current !== token) return;
      const sdp = peer.localDescription?.sdp;
      if (!sdp) throw new Error('Missing audio description');
      if (incoming) {
        await client.social.answer(threadId, incoming.id, sdp);
        active.id = incoming.id;
      } else {
        const result = await client.social.dial(threadId, sdp);
        active.id = result.call.id;
        if (generation.current === token) setCall(result.call);
      }
      if (generation.current !== token) {
        void client.social.endCall(threadId, active.id).catch(() => {});
        return;
      }
      if (peer.connectionState !== 'connected') setPhase(incoming ? 'connecting' : 'waiting');
    } catch (error) {
      if (generation.current !== token) return;
      stop();
      setPhase('idle');
      setProblem(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Bạn chưa cấp quyền microphone.'
        : 'Chưa thể bắt đầu cuộc gọi. Kiểm tra microphone rồi thử lại.');
    }
  }

  async function end() {
    const id = connection.current?.id ?? call?.id;
    stop();
    setCall(null);
    setPhase('idle');
    if (id) {
      try { await client.social.endCall(threadId, id); }
      catch { setProblem('Chưa xác nhận được kết thúc cuộc gọi.'); }
    }
  }

  const available = typeof RTCPeerConnection === 'function' && !!navigator.mediaDevices?.getUserMedia;
  return (
    <div className="host:cutit-tool-options">
      <audio ref={audio} autoPlay />
      {problem && <p role="alert">{problem}</p>}
      {!available && <p>Trình duyệt này chưa cấp quyền dùng cuộc gọi âm thanh.</p>}
      {available && phase === 'idle' && !call && <button className="host:cutit-quiet" type="button" onClick={() => void start()}>Gọi thoại</button>}
      {available && phase === 'idle' && call && !call.outgoing && !call.answer && (
        <button className="host:cutit-primary" type="button" onClick={() => void start(call)}>Nhận cuộc gọi</button>
      )}
      {phase !== 'idle' && <p role="status">{{
        opening: 'Đang mở microphone…', waiting: 'Đang chờ bạn học…',
        connecting: 'Đang kết nối…', connected: 'Đang gọi thoại',
      }[phase]}</p>}
      {(phase !== 'idle' || call) && <button className="host:cutit-quiet" type="button" onClick={() => void end()}>Kết thúc</button>}
    </div>
  );
}
