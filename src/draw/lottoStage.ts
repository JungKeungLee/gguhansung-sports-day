import { ballPose } from './stage';
import type { SfxName } from '../ui/sound';
import type { DrawStage } from './stage';
import machineImage from './lotto-machine.webp';

import {rack,stir,diameter} from './lottoMotion';
export const mixingLabel='공 섞는 중';
export const readyLabel='공을 눌러 결과를 확인하세요';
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
  let raf=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function place(ball:HTMLElement,x:number,y:number){
    ball.style.transform=`translate(${x*100/diameter}%,${y*100/diameter}%)`;
  }
  function mix(){
    const points=rack(balls.length);
    points.forEach(p=>{p.vx=Math.random()*6-3;p.vy=-2-Math.random()*3;});
    const start=performance.now();
    let frame=0;
    function tick(now:number){
      const goal=Math.min(78,Math.floor((now-start)*.06));
      if (frame < goal) {
        while(frame<goal) stir(points,frame++);
        points.forEach((p,i)=>place(balls[i],p.x,p.y));
      }
      if(frame<78) raf=requestAnimationFrame(tick);
    }
    raf=requestAnimationFrame(tick);
  }

  function clear() {
    window.clearTimeout(timer);
    cancelAnimationFrame(raf);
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
      ball.style.setProperty('--ball-color', credits[index % credits.length]);
      chamber.append(ball);
      balls.push(ball);
    }
    rack(shown).forEach((p,i)=>place(balls[i],p.x,p.y));
  }

  function appendMarker(number: number) {
    const marker = document.createElement('span');
    marker.textContent = String(number);
    if (tray.childElementCount >= 6) tray.firstElementChild?.remove();
    tray.append(marker);
  }

  return {
    setRoster(entries, revealed = 0) {
      clear();
      opened = revealed;
      tray.replaceChildren();
      for (let i = Math.max(1, revealed - 5); i <= revealed; i++) appendMarker(i);
      remaining.clear();
      entries.forEach(({ id }) => remaining.add(id));
      refresh();
    },
    play(id) {
      if (!remaining.has(id) || token) return;
      machine.classList.add('lotto-mixing');
      onPhase(mixingLabel, 'skill');
      if(!reduced.matches) mix();
      timer = window.setTimeout(() => {
        cancelAnimationFrame(raf);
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
          [45, 30, .75], [53, 31, .85], [61, 33, .92], [65, 33, 1],
          [66, 41, 1], [66, 59, 1], [61, 65, 1], [55, 73, 1], [51, 76, 1], [49, 76, 1],
        ];
        ball.style.inset = '0 auto auto 0';
        ball.style.transform = ballPose(49, 76, 1);
        animation = ball.animate(positions.map(([x, y, scale], index) => ({
          transform: ballPose(x, y, scale, index * 80),
        })), { duration: reduced.matches ? 100 : 1360, fill: 'none', easing: 'linear' });
        animation.onfinish = () => {
          if (token !== ball) return;
          ball.classList.add('lotto-ball-ready');
          ball.disabled = false;
          ball.focus({ preventScroll: true });
          onPhase(readyLabel,'click');
        };
        ball.addEventListener('click', () => {
          if (ball.disabled || token !== ball) return;
          clear();
          appendMarker(++opened);
          onReveal();
        }, { once: true });
      }, reduced.matches?220:1320);
    },
    openReady(){if(token&&!token.disabled) token.click();},
    dispose() {
      clear();
      machine.remove();
    },
  };
}
