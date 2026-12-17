import { collectSoopEvent, countSoopBalls, emptySoopEntries, type SoopEvent } from '../src/pinball/soopEntries';
import { expect, it, vi } from 'vitest';
import { startSoopConnection } from '../src/pinball/soopConnection';

const listeners = vi.hoisted(() => new Map<string, (packet: unknown) => void>());
vi.mock('soop-chat/browser', () => ({
  SoopChat: class {
    on = listeners.set.bind(listeners);
    async connect() {}
    async disconnect() {}
  },
}));

it('라이브 애드벌룬만 전달하고 다른 채널, 재전송, 종료 이후 이벤트는 제외한다', () => {
  const receive = vi.fn();
  const stop = startSoopConnection('streamer', receive, vi.fn());
  const send = listeners.get('adconEffect')!;
  const packet = { data: { streamerId: 'Streamer', senderId: 'viewer', count: 7 },
    raw: { opcode: '0087', text: 'gift' }, receivedAt: 1000 };
  send({ ...packet, data: { ...packet.data, streamerId: 'other' } });
  send(packet);
  send(packet);
  listeners.get('stateChange')!({ current: 'connected' });
  send({ ...packet, raw: { ...packet.raw }, receivedAt: 2000 });
  stop();
  send({ ...packet, raw: { ...packet.raw }, receivedAt: 30000 });
  expect(receive).toHaveBeenCalledTimes(1);
  expect(receive).toHaveBeenCalledWith({ type: 'donation', channelId: 'streamer', userId: 'viewer', count: 7 });
});

it.each(['cumulative', 'individual'] as const)('%s 모드에서 별풍선과 애드벌룬에 같은 기준을 적용한다', balloonMode => {
  let state = emptySoopEntries;
  const collect = (event: SoopEvent) => {
    state = collectSoopEvent(state, event, { balloonMode, balloonsPerBall: 10 }, 0);
  };
  const stop = startSoopConnection('streamer', collect, vi.fn());
  const send = (event: string, count: number) => listeners.get(event)!({
    data: { streamerId: 'streamer', senderId: 'viewer', count },
    raw: { opcode: event, text: String(count) }, receivedAt: 1000,
  });
  const chat = () => listeners.get('chatMessage')!({ data: { senderId: 'viewer', message: '참가' } });
  send('sendBalloon', 6);
  send('adconEffect', 4);
  chat();
  const mixed = balloonMode === 'cumulative' ? 1 : 0;
  expect(countSoopBalls(state)).toBe(mixed);
  send('adconEffect', 20);
  chat();
  expect(countSoopBalls(state)).toBe(mixed + 2);
  stop();
});
