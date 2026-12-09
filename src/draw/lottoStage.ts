import type { SfxName } from '../ui/sound';
import type { DrawStage } from './stage';
import machineImage from './lotto-machine.webp';

const credits = ['#ec786b', '#75b6ef', '#ee9870', '#bbb0f2', '#f1bf68', '#90cfda'];

export function createLottoStage(host: HTMLElement, onReveal: () => void,
  onPhase: (label: string, effect?: SfxName) => void): DrawStage {
  const machine = document.createElement('div');
  machine.className = 'lotto-photo';
  const image = new Image();
  image.src = machineImage;
  image.alt = '투명 구형 추첨통과 공 배출 레일';
  const chamber = document.createElement('div');
  chamber.className = 'lotto-chamber';
  chamber.setAttribute('aria-hidden', 'true');
  const tray = document.createElement('div');
  tray.className = 'lotto-photo-tray';
  tray.setAttribute('aria-hidden', 'true');
  machine.append(image, chamber, tray);
  host.append(machine);
  const balls: HTMLElement[] = [];
  const remaining = new Set<string>();
  let token: HTMLButtonElement | undefined;
  let animation: Animation | undefined;
  let timer = 0;
  let opened = 0;

  function clear() {
    window.clearTimeout(timer);
    animation?.cancel();
    animation = undefined;
    token?.remove();
    token = undefined;
    machine.classList.remove('lotto-mixing');
  }

  function refresh() {
    const shown = Math.min(25, remaining.size);
    while (balls.length > shown) balls.pop()?.remove();
    while (balls.length < shown) {
      const index = balls.length;
      const ball = document.createElement('i');
      const column = index % 7;
      const row = Math.floor(index / 7);
      ball.style.setProperty('--ball-color', credits[index % credits.length]);
      ball.style.setProperty('--rest-x', `${11 + column * 11 + (row % 2) * 4}%`);
      ball.style.setProperty('--rest-y', `${76 - row * 12 + Math.sin(column * 1.4) * 5}%`);
      ball.style.setProperty('--orbit-delay', `${-index * .29}s`);
      ball.style.setProperty('--orbit-turn', `${index % 2 === 0 ? 1 : -1}`);
      chamber.append(ball);
      balls.push(ball);
    }
  }

  return {
    setRoster(entries) {
      clear();
      opened = 0;
      tray.replaceChildren();
      remaining.clear();
      entries.forEach(({ id }) => remaining.add(id));
      refresh();
    },
    play(id) {
      if (!remaining.has(id) || token) return;
      machine.classList.add('lotto-mixing');
      onPhase('공 섞는 중', 'skill');
      timer = window.setTimeout(() => {
        machine.classList.remove('lotto-mixing');
        remaining.delete(id);
        refresh();
        onPhase('공 배출 중', 'start');

        const ball = document.createElement('button');
        ball.type = 'button';
        ball.className = 'lotto-drawn-ball';
        ball.disabled = true;
        ball.setAttribute('aria-label', '배출된 공 열기');
        const face = document.createElement('span');
        face.className = 'lotto-drawn-face';
        face.textContent = '?';
        ball.append(face);
        machine.append(ball);
        token = ball;
        const positions = [
          [43, 40, .52], [51, 32, .58], [59, 31, .63], [64, 33, .67],
          [66, 48, .71], [66, 58, .76], [60, 65, .84], [54, 73, .92], [49, 76, 1],
        ];
        animation = ball.animate(positions.map(([x, y, scale], index) => ({
          left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%) scale(${scale}) rotate(${index * 90}deg)`,
        })), { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 100 : 1570, fill: 'forwards', easing: 'linear' });
        animation.onfinish = () => {
          if (token !== ball) return;
          ball.classList.add('lotto-ball-ready');
          ball.disabled = false;
          ball.focus({ preventScroll: true });
          onPhase('공을 눌러 결과를 확인하세요');
        };
        ball.addEventListener('click', () => {
          if (ball.disabled || token !== ball) return;
          clear();
          const marker = document.createElement('span');
          marker.textContent = String(++opened);
          if (tray.childElementCount >= 6) tray.firstElementChild?.remove();
          tray.append(marker);
          onReveal();
        }, { once: true });
      }, 930);
    },
    dispose() {
      clear();
      machine.remove();
    },
  };
}
