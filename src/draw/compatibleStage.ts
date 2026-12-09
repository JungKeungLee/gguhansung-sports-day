import type { CharDef } from '../game/types';
import type { SfxName } from '../ui/sound';
import type { DrawMode, DrawStage } from './stage';

interface Cue { at: number; label: string; effect?: SfxName }

const lottoCues: Cue[] = [
  { at: 0, label: '공 섞는 중', effect: 'skill' },
  { at: 1250, label: '배출 중', effect: 'start' },
  { at: 2350, label: '당첨 확인' },
];
const cannonCues: Cue[] = [
  { at: 0, label: '장전 중', effect: 'skill' },
  { at: 650, label: '3', effect: 'countdown' },
  { at: 1650, label: '2' },
  { at: 2650, label: '1' },
  { at: 3650, label: '발사!', effect: 'ultimate' },
  { at: 4350, label: '당첨 확인' },
];

function makeBall(character: CharDef) {
  const ball = document.createElement('span');
  ball.className = 'compatible-ball';
  ball.textContent = character.name;
  ball.style.setProperty('--ball-color', character.color);
  return ball;
}

export function createCompatibleStage(host: HTMLElement, mode: DrawMode, onReveal: () => void,
  onPhase: (label: string, effect?: SfxName) => void): DrawStage {
  const root = document.createElement('div');
  root.className = 'compatible-stage';
  const stage = document.createElement('div');
  stage.className = 'compatible-machine';
  const mechanism = document.createElement('div');
  mechanism.className = 'compatible-mechanism';
  const tray = document.createElement('div');
  tray.className = 'compatible-tray';
  const effects = document.createElement('div');
  effects.className = 'compatible-effects';
  stage.append(mechanism);
  root.append(stage, tray, effects);
  host.append(root);

  const cues = mode === 'lotto' ? lottoCues : cannonCues;
  const timers: number[] = [];
  const balls = new Map<CharDef['id'], HTMLElement>();
  const roster = new Map<CharDef['id'], CharDef>();
  let display: HTMLElement | undefined;

  function clear() {
    timers.splice(0).forEach((timer) => window.clearTimeout(timer));
    display?.remove();
    display = undefined;
    root.classList.remove('compatible-active', 'compatible-push', 'compatible-reveal');
  }
  function after(delay: number, action: () => void) {
    timers.push(window.setTimeout(action, delay));
  }

  return {
    setRoster(characters) {
      clear();
      mechanism.replaceChildren();
      roster.clear();
      balls.clear();
      characters.forEach((character, index) => {
        roster.set(character.id, character);
        if (mode !== 'lotto') return;
        const ball = makeBall(character);
        ball.style.setProperty('--angle', `${index * 137.5}deg`);
        ball.style.setProperty('--orbit', `${36 + index % 3 * 18}px`);
        ball.style.animationDelay = `${-index * .49}s`;
        mechanism.append(ball);
        balls.set(character.id, ball);
      });
    },
    play(id) {
      const character = roster.get(id);
      if (!character) return;
      clear();
      const token = makeBall(character);
      token.classList.add('compatible-token');
      root.append(token);
      display = token;
      onPhase(cues[0].label, cues[0].effect);
      root.classList.add('compatible-active');
      for (const { at, label, effect } of cues.slice(1)) {
        after(at, () => {
          if (label === '배출 중' || label === '발사!') {
            balls.get(id)?.remove();
            root.classList.add('compatible-push');
          }
          if (label === '당첨 확인') root.classList.add('compatible-reveal');
          onPhase(label, effect);
        });
      }
      after(cues[cues.length - 1].at + 420, () => {
        roster.delete(id);
        balls.delete(id);
        onReveal();
      });
    },
    dispose() {
      clear();
      root.remove();
    },
  };
}
