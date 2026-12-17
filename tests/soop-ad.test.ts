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
  expect(receive).toHaveBeenCalledWith({ type: 'adBalloon', channelId: 'streamer', userId: 'viewer', count: 7 });
});
