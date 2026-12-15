import { useEffect, useRef, useState } from 'react';
import { isFlipped } from '../game/images';
import type { CharDef } from '../game/types';
import { bakeStride, FRAME, nextPhase } from '../scenes/stride';
import { Avatar } from './Avatar';

export function RunnerPreview({ def, size, running=false }: { def: CharDef; size: number; running?:boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    const node = host.current;
    const card = node?.closest('.char-card, .guest-row');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (running) { setActive(true); return; }
    if (!card) return;
    const sync = () => setActive(card.matches(':hover, :focus-within'));
    const events = ['mouseenter', 'mouseleave', 'focusin', 'focusout'];
    events.forEach(type => card.addEventListener(type,sync));
    sync();
    return () => events.forEach(type => card.removeEventListener(type,sync));
  }, [running]);
  useEffect(() => {
    const image = host.current?.querySelector('img');
    const canvas = host.current?.querySelector('canvas');
    const ctx = canvas?.getContext('2d');
    if (!active || !canvas || !ctx || !image) return;
    let timer = 0;
    function play() {
      if (!image || !ctx || !canvas) return;
      const sheet = bakeStride(def.id, image);
      if (!sheet) return;
      image.style.visibility = 'hidden';
      let phase = 0, last = performance.now(), previous = -1;
      function tick(now: number) {
        phase = nextPhase(phase, 5.5, now-last);
        last = now;
        const frame = Math.floor(phase*8);
        if (frame !== previous && ctx && sheet) {
          ctx.clearRect(0,0,FRAME,FRAME);
          ctx.drawImage(sheet,frame%4*FRAME,Math.floor(frame/4)*FRAME,FRAME,FRAME,0,0,FRAME,FRAME);
          previous = frame;
        }
        timer = requestAnimationFrame(tick);
      }
      tick(last);
    }
    if (image.complete && image.naturalWidth) play();
    else image.addEventListener('load',play,{once:true});
    return () => {
      cancelAnimationFrame(timer);
      image.removeEventListener('load',play);
      image.style.visibility = '';
    };
  }, [active, def.id]);
  return <span ref={host} style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
    <Avatar def={def} size={size} />
    {active && <canvas width={FRAME} height={FRAME} aria-hidden="true"
      style={{position:'absolute', inset:0, width:size, height:size, transform:isFlipped(def.id,'run') ? 'scaleX(-1)' : undefined}} />}
  </span>;
}
