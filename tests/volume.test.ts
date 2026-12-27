import { it, expect, vi, afterEach } from 'vitest';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});
it.each([null, { bgm: 0.05, sfx: 0.05, muted: false, quietDefaults: true }, { bgm: 0.8, sfx: 0.7, muted: true }, { bgm: 0, sfx: 0.02, muted: false }])(
  '공통 및 카트 초기 음량과 재설정 유지 %j',
  async (old) => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? JSON.stringify(old),
      setItem: (k: string, v: string) => storage.set(k, v),
    });
    async function load() {
      const common = await import('../src/ui/sound');
      const { kartSound } = await import('../src/kart/audio');
      return { common, kartSound };
    }
    const { common, kartSound } = await load();
    for (const s of [common.getSoundSettings(), kartSound.settings])
      expect(s).toMatchObject({
        bgm: Math.min(0.01, old?.bgm ?? 1),
        sfx: Math.min(0.01, old?.sfx ?? 1),
        muted: old?.muted ?? false,
      });
    common.setSoundSettings({ bgm: 0.17 });
    kartSound.set({ sfx: 0.19 });
    vi.resetModules();
    const fresh = await load();
    expect(fresh.common.getSoundSettings().bgm).toBe(0.17);
    expect(fresh.kartSound.settings.sfx).toBe(0.19);
  },
);
