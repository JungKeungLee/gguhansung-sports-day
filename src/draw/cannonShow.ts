import type { SfxName } from '../ui/sound';
import type { DrawEntry, DrawStage } from './stage';
import imageUrl from './cannon-show.webp';

const palette = ['#f7bb63', '#ba9cff', '#56ceea', '#f6879e', '#78dfaf'];
const spotlightSteps = [0, 90, 180, 270, 375, 490, 625, 785, 980, 1220, 1510];

export function createCannonShow(host: HTMLElement, reveal: () => void,
  phase: (label: string, sound?: SfxName) => void): DrawStage {
  const root = document.createElement('div');
  root.className = 'cannon-show';
  const backdrop = new Image();
  backdrop.src = imageUrl;
  backdrop.alt = '';
  const flash = document.createElement('i');
  flash.className = 'cannon-show-flash';
  const flight = document.createElement('div');
  flight.className = 'cannon-show-flight';
  root.append(backdrop, flash, flight);
  host.append(root);

  const roster = new Map<string, DrawEntry>();
  const timers = new Set<number>();
  const animations = new Set<Animation>();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let illuminated: HTMLElement | undefined;
  let running = false;

  function clear() {
    for (const timer of timers) window.clearTimeout(timer);
    for (const animation of animations) animation.cancel();
    timers.clear();
    animations.clear();
    illuminated = undefined;
    running = false;
    flight.replaceChildren();
  }

  function later(ms: number, action: () => void) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      action();
    }, ms);
    timers.add(timer);
  }

  function animate(element: HTMLElement, frames: Keyframe[], duration: number, easing = 'linear', fill: FillMode = 'forwards') {
    animations.add(element.animate(frames, { duration: reduced ? Math.min(100, duration) : duration, easing, fill }));
  }

  function light(ball: HTMLElement) {
    illuminated?.classList.remove('cannon-ball-lit');
    illuminated = ball;
    ball.classList.add('cannon-ball-lit');
  }

  return {
    setRoster(entries) {
      clear();
      roster.clear();
      entries.forEach((entry) => roster.set(entry.id, entry));
    },
    play(winnerId) {
      const winner = roster.get(winnerId);
      if (!winner || running) return;
      clear();
      running = true;
      // Stage space is limited. The draw uses the full roster before this display sample is built.
      const entries = [...roster.values()].filter(({ id }) => id !== winnerId);
      for (let index = 0; index < Math.min(9, entries.length); index++) {
        const swap = index + Math.floor(Math.random() * (entries.length - index));
        [entries[index], entries[swap]] = [entries[swap], entries[index]];
      }
      entries.splice(9);
      entries.splice(Math.floor(Math.random() * (entries.length + 1)), 0, winner);
      const winnerIndex = entries.findIndex(({ id }) => id === winnerId);
      const origin = [32, 44];
      phase('장전 중', 'skill');
      later(450, () => phase('3', 'countdown'));
      later(1450, () => phase('2'));
      later(2450, () => phase('1'));
      later(3450, () => {
        phase('발사!', 'ultimate');
        animate(backdrop, [
          { translate: '0' }, { translate: '-1.6% .6%', offset: .16 }, { translate: '0' },
        ], 460, 'ease-out', 'none');
        animate(flash, [{ opacity: 0, scale: .4 }, { opacity: 1, scale: 1, offset: .12 }, { opacity: 0, scale: 2.6 }], 740);
        const balls = entries.map((_, index) => {
          const ball = document.createElement('span');
          ball.className = 'cannon-show-ball';
          ball.textContent = '?';
          ball.style.setProperty('--shell', palette[index % palette.length]);
          flight.append(ball);
          const rowSize = Math.ceil(entries.length / 2);
          const row = entries.length > 5 && index >= rowSize ? 1 : 0;
          const columns = entries.length <= 5 ? entries.length : row ? entries.length - rowSize : rowSize;
          const column = row ? index - rowSize : index;
          const x = 58 + (column - (columns - 1) / 2) * 13;
          const y = entries.length > 5 ? 47 + 21 * row : 57;
          animate(ball, [
            { left: origin[0] + '%', top: origin[1] + '%', transform: 'translate(-50%, -50%) scale(.1)', opacity: 0 },
            { left: ((x + origin[0]) / 2) + '%', top: (22 + (index % 3) * 4) + '%', transform: 'translate(-50%, -50%) scale(.65) rotate(210deg)', opacity: 1, offset: .51 },
            { left: x + '%', top: (y - 3) + '%', transform: 'translate(-50%, -50%) scale(1.07) rotate(365deg)', opacity: 1, offset: .86 },
            { left: x + '%', top: y + '%', transform: 'translate(-50%, -50%) scale(1) rotate(360deg)', opacity: 1 },
          ], 760 + index * 24, 'ease-out');
          return ball;
        });
        later(990, () => {
          phase('당첨 공 선택 중');
          let last = -1;
          spotlightSteps.forEach((time, step) => later(time, () => {
            const isLast = step === spotlightSteps.length - 1;
            const next = isLast || balls.length === 1 ? winnerIndex
              : (last + 1 + Math.floor(Math.random() * (balls.length - 1))) % balls.length;
            light(balls[next]);
            last = next;
          }));
          later(1970, () => {
            const ball = balls[winnerIndex];
            const left = getComputedStyle(ball).left;
            const top = getComputedStyle(ball).top;
            balls.forEach((item) => { if (item !== ball) item.classList.add('cannon-ball-muted'); });
            ball.classList.add('cannon-ball-featured');
            animate(ball, [
              { left, top, transform: 'translate(-50%, -50%) scale(1) rotateY(0deg)' },
              { left: '57%', top: '43%', transform: 'translate(-50%, -50%) scale(2.65) rotateY(360deg)' },
            ], 510, 'cubic-bezier(.16,1,.3,1)');
            later(390, () => {
              const name = document.createElement('span');
              name.className = 'cannon-ball-name';
              name.textContent = winner.name;
              if (winner.label === winner.name) ball.replaceChildren(name);
              else {
                const number = document.createElement('small');
                number.textContent = winner.label.slice(winner.name.length + 1);
                ball.replaceChildren(name, number);
              }
              ball.classList.add('cannon-ball-revealed');
              roster.delete(winnerId);
              running = false;
              reveal();
            });
          });
        });
      });
    },
    dispose() {
      clear();
      root.remove();
    },
  };
}
