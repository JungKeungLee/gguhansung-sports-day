import { BroadcastOfflineError, RestrictedRoomError, SoopChat, deserializeChannelResolutionError, type RawPacket } from 'soop-chat/browser';
import type { SoopEvent } from './soopEntries';

const retryDelays = [5000, 15000, 30000, 60000];
const replayWindow = 15000;

export function startSoopConnection(id: string, onEvent: (event: SoopEvent) => void, onStatus: (status: string) => void) {
  let stopped = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  let generation = 0;
  let previousPackets = new Map<string, { at: number; generation: number }>();
  const seenPackets = new WeakSet<RawPacket>();
  const seenChallengeGifts = new Set<string>();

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
    if (!stopped) onEvent({ type: 'chat', channelId: id, userId: data.senderId, message: data.message });
  });
  function isNewGift(raw: RawPacket, receivedAt: number, challengeUuid?: string) {
    if (seenPackets.has(raw)) return false;
    seenPackets.add(raw);
    if (challengeUuid) {
      if (seenChallengeGifts.has(challengeUuid)) return false;
      seenChallengeGifts.add(challengeUuid);
      return true;
    }

    // Gifts without a transaction ID can only be matched to recent replays.
    // Equal gifts on one connection can be separate payments.
    const fingerprint = raw.opcode + ':' + raw.text;
    const prior = previousPackets.get(fingerprint);
    if (prior && prior.generation !== generation && receivedAt - prior.at <= replayWindow) {
      previousPackets.delete(fingerprint);
      return false;
    }
    previousPackets.set(fingerprint, { at: receivedAt, generation });
    if (previousPackets.size > 500) previousPackets = new Map([...previousPackets].filter(([, value]) => receivedAt - value.at <= replayWindow).slice(-500));
    return true;
  }

  chat.on('sendBalloon', ({ data, raw, receivedAt }) => {
    if (stopped || data.relay || !isNewGift(raw, receivedAt)) return;
    onEvent({ type: 'donation', channelId: id, userId: data.senderId, count: data.count });
  });
  chat.on('adconEffect', ({ data, raw, receivedAt }) => {
    if (stopped || data.streamerId.trim().toLowerCase() !== id.toLowerCase() || !isNewGift(raw, receivedAt)) return;
    onEvent({ type: 'adBalloon', channelId: id, userId: data.senderId, count: data.count });
  });
  chat.on('mission', ({ data, raw, receivedAt }) => {
    if (stopped || data.action !== 'gift' || data.isRelay) return;
    const uuid = data.missionKind === 'challenge' ? data.uuid.trim() : undefined;
    if (!isNewGift(raw, receivedAt, uuid)) return;
    onEvent({ type: 'donation', channelId: id, userId: data.senderId, count: data.giftCount });
  });

  void connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    void chat.disconnect();
  };
}
