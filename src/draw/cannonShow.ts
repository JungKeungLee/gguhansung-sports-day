import { ballPose } from './stage';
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

  function animate(element: HTMLElement, frames: Keyframe[], duration: number, easing = 'linear', fill: FillMode = 'none') {
    const animation = element.animate(frames, { duration: reduced ? Math.min(100, duration) : duration, easing, fill });
    animations.add(animation);
    animation.onfinish = () => {
      animations.delete(animation);
      if (element.classList.contains('cannon-spark')) element.remove();
    };
  }

  function light(ball: HTMLElement) {
    illuminated?.classList.remove('cannon-ball-lit');
    illuminated = ball;
    ball.classList.add('cannon-ball-lit');
  }

  function sparks(x: number, y: number, finale = false) {
    if (reduced) return;
    const count = finale ? 32 : 18;
    for (let i = 0; i < count; i++) {
      const spark = document.createElement('i');
      spark.className = 'cannon-spark';
      spark.style.left = x + '%';
      spark.style.top = y + '%';
      flight.append(spark);
      const angle = finale ? i * 360 / count : -72 + i * 5;
      const distance = (finale ? 19 : 9) + (i * 7 % 13);
      animate(spark, [
        { transform: `rotate(${angle}deg) translateX(0)`, opacity: 1 },
        { transform: `rotate(${angle}deg) translateX(${distance}cqw) scale(.3)`, opacity: 0 },
      ], (finale ? 920 : 490) + i % 5 * 55, 'ease-out');
    }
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
      const origin = [30, 39];
      if (!reduced) animate(flash, [
        { opacity: 0, scale: .12 }, { opacity: .8, scale: .94 },
      ], 3450, 'ease-in', 'none');
      phase('장전 중', 'skill');
      later(450, () => phase('3', 'countdown'));
      later(1450, () => phase('2'));
      later(2450, () => phase('1'));
      later(3450, () => {
        phase('발사!', 'ultimate');
        sparks(origin[0], origin[1]);
        if (!reduced) animate(backdrop, [
          { translate: '0' }, { translate: '-1.6% .6%', offset: .16 }, { translate: '0' },
        ], 460, 'ease-out', 'none');
        if (!reduced) animate(flash, [{ opacity: 0, scale: .4 }, { opacity: 1, scale: 1, offset: .12 }, { opacity: 0, scale: 2.6 }], 740);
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
          ball.style.inset = '0 auto auto 0';
          ball.style.transform = ballPose(x, y, 1);
          if (!reduced) {
            const arc: Keyframe[] = Array.from({ length: 17 }, (_, frame) => {
              const t = frame / 16;
              const height = (82 + index % 3 * 10) * t * (1 - t);
              const px = origin[0] + (x - origin[0]) * t;
              const py = origin[1] + (y - origin[1]) * t - height;
              return { transform: ballPose(px, py, .16 + .84 * t, 360 * t), offset: .8 * t };
            });
            arc.push(
              { transform: ballPose(x, y-3, 1.04, 360), offset: .9 },
              { transform: ballPose(x, y, 1, 360) },
            );
            animate(ball, arc, 760 + index * 24);
          }
          return ball;
        });
        later(990, () => {
          phase('당첨 공 선택 중');
          const steps = balls.length === 1 || reduced ? [0] : spotlightSteps;
          steps.forEach((time, step) => later(time, () => {
            const remaining = steps.length - step - 1;
            light(balls[(winnerIndex + remaining) % balls.length]);
          }));
          later(steps.length === 1 ? 450 : 1970, () => {
            const ball = balls[winnerIndex];
            const from = ball.style.transform;
            balls.forEach((item) => { if (item !== ball) item.classList.add('cannon-ball-muted'); });
            ball.classList.add('cannon-ball-featured');
            ball.style.transform = ballPose(57, 43, 2.65);
            if (!reduced) animate(ball, [
              { transform: from }, { transform: ball.style.transform },
            ], 510, 'cubic-bezier(.16,1,.3,1)');
            later(390, () => {
              const name = document.createElement('span');
              name.className = 'cannon-ball-name';
              name.textContent = winner.name;
              const length = Array.from(winner.name).length;
              if (length > 4) name.style.fontSize = length <= 5 ? "1.38cqw" : "1.14cqw";
              if (winner.label === winner.name) ball.replaceChildren(name);
              else {
                const number = document.createElement('small');
                number.textContent = winner.label.slice(winner.name.length + 1);
                ball.replaceChildren(name, number);
              }
              ball.classList.add('cannon-ball-revealed');
              sparks(57, 43, true);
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
