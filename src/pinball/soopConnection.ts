import { BroadcastOfflineError, RestrictedRoomError, SoopChat, deserializeChannelResolutionError } from 'soop-chat/browser';
import type { SoopEntryEvent } from './soopEntries';

const retryDelays = [5000, 15000, 30000, 60000];
const replayWindow = 15000;

export function startSoopConnection(id: string, onEntry: (entry: SoopEntryEvent) => void, onStatus: (status: string) => void) {
  let stopped = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  let generation = 0;
  let previousPackets = new Map<string, { at: number; generation: number }>();
  const seenPackets = new WeakSet<object>();

  const chat = new SoopChat({
    streamerId: id,
    resolveChannel: async (streamerId, { signal }) => {
      const response = await fetch('/api/soop?id=' + encodeURIComponent(streamerId), { signal });
      const body = await response.json();
      if (!response.ok) throw deserializeChannelResolutionError(body, { streamerId });
      return body;
    },
  });

  const status = (message: string) => { if (!stopped) onStatus(message); };
  function reconnect(message: string) {
    if (stopped || retry !== undefined) return;
    const delay = retryDelays[Math.min(attempt++, retryDelays.length - 1)];
    status(message + ' · ' + delay / 1000 + '초 후 재시도');
    retry = setTimeout(() => {
      retry = undefined;
      void connect();
    }, delay);
  }

  async function connect() {
    status('연결 중');
    try {
      await chat.connect();
    } catch (error) {
      if (error instanceof RestrictedRoomError) status('시청 제한 방송');
      else reconnect(error instanceof BroadcastOfflineError ? '방송 대기' : '연결 실패');
    }
  }

  chat.on('stateChange', ({ current }) => {
    if (current === 'connected') {
      generation++;
      attempt = 0;
      status('연결됨');
    }
  });
  chat.on('reconnecting', () => status('재연결 중'));
  chat.on('ended', ({ reason }) => {
    if (reason === 'offline') reconnect('방송 대기');
    else status('연결 종료 · 시청 제한');
  });
  chat.on('chatMessage', ({ data }) => {
    if (!stopped) onEntry({ type: 'chat', userId: data.senderId, name: data.senderNickname, message: data.message });
  });
  chat.on('sendBalloon', ({ data, raw, receivedAt }) => {
    if (stopped || data.relay || seenPackets.has(raw)) return;
    seenPackets.add(raw);
    // The public packet has no transaction ID. Skip identical packets replayed
    // across a recent reconnect while allowing repeated donations on one connection.
    const fingerprint = raw.text;
    const prior = previousPackets.get(fingerprint);
    if (prior && prior.generation !== generation && receivedAt - prior.at <= replayWindow) {
      previousPackets.delete(fingerprint);
      return;
    }
    previousPackets.set(fingerprint, { at: receivedAt, generation });
    if (previousPackets.size > 500) previousPackets = new Map([...previousPackets].filter(([, value]) => receivedAt - value.at <= replayWindow).slice(-500));
    onEntry({ type: 'balloon', userId: data.senderId, name: data.senderNickname, count: data.count });
  });

  void connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    void chat.disconnect();
  };
}
