import type Phaser from 'phaser';
import { effectDuration, type Signature } from '../game/signatures';

export interface Cast {
  icon: Phaser.GameObjects.Image | null;
  style: Signature;
  start: number;
  level: number;
}

// Local coordinates follow the athlete through teleports and direction changes.
// Reuse one graphics buffer and a single atlas sprite per athlete.
export function renderCast(cast:Cast, g:Phaser.GameObjects.Graphics, now:number, R:number, dir:number, finished:boolean) {
  const {style,level,icon} = cast;
  const t = (now-cast.start)/effectDuration(level);
  if (finished || !level || t>=1) {
    icon?.setVisible(false);
    cast.level = 0;
    return;
  }
  const ult = level===3;
  const alpha = Math.min(1, (1-t)*3);
  const color = style.tint;
  const power = ult ? 1 : .66;
  const length = R * (ult ? 7 : 4) * Math.min(1,t*7);
  const a = Math.PI*2*t;
  const radius = R*(1.2+.4*Math.sin(a*2));
  const w = Math.max(1.4,R*.16);
  if(icon) {
    const size = R*(ult?2.45:1.65)*Math.min(1.1,.45+8*t);
    icon.setVisible(true).setAlpha(alpha).setDisplaySize(size,size)
      .setPosition(dir*R*(2.25+.26*Math.sin(a)), -R*(.18+.36*Math.sin(a*2)))
      .setAngle((level===2?-1:1)*Math.sin(a)*13);
  }
  g.fillStyle(color,.27*alpha).fillEllipse(0,0,3.6*R,2.6*R);
  g.fillStyle(color,.42*alpha).fillTriangle(0,-R,0,R,-dir*length,0);
  if (level===2) g.lineStyle(w,0xffffff,.7*alpha).strokeEllipse(0,0,radius*2.8,R*2.1);
  const count=ult?8:4;
  for(let i=0;i<count;i++){
    const q=(t*2+i/count)%1;
    const x=-dir*length*q, y=R*Math.sin(a+i*2.4)*power;
    const shade=i%2?color:0xffffff;
    const op=alpha*(1-q*.78);
    const s=R*(.1+.22*(1-q))*power;
    g.lineStyle(w,shade,op).fillStyle(shade,op);
    switch(style.pattern){
      case 'bolt': {
        const dx=-dir*length/count;
        const px=i*dx, py=i%2 ? y : -y;
        const next=R*Math.sin(a+(i+1)*2.4)*power;
        g.lineBetween(px,py,px+dx,i%2?-next:next);
        break;
      }
      case 'wave': g.fillCircle(x,R*.55+y*.54,s*2); break;
      case 'fizz': g.lineStyle(w*.65,shade,op).strokeCircle(x,y*.45+R*(.7-1.8*q),s); break;
      case 'paw':
        if(i%2===0) {
          g.fillEllipse(x,y*.7,s*2.5,s*2);
          for(let j=-1;j<=1;j++) g.fillCircle(x+j*s*1.15,y*.7-s*(j?1.15:1.7),s*.48);
        }
        break;
      case 'orbit': case 'moon': case 'focus': {
        const angle=a+i*Math.PI*2/count;
        const cx=radius*Math.cos(angle)*1.48, cy=R*Math.sin(angle);
        if(style.pattern==='moon') g.fillCircle(cx,cy,s);
        else if(style.pattern==='focus') g.lineBetween(cx,cy,cx*1.35,cy*1.35);
        else g.fillTriangle(cx,cy-s,cx+s,cy+s,cx-s,cy+s);
        break;
      }
      case 'ice': case 'leaf': {
        const h=style.pattern==='ice'?s*2:s;
        g.fillTriangle(x-s*2,y,x,y-h,x+s*2,y).fillTriangle(x-s*2,y,x,y+h,x+s*2,y);
        break;
      }
      case 'star':
        g.lineBetween(x-s*2,y,x+s*2,y).lineBetween(x,y-s*2,x,y+s*2);
        break;
      case 'claw': case 'comet':
        g.fillTriangle(x,y-s,x,y+s,x-dir*R*1.8,y+(style.pattern==='claw'?R:0));
        break;
    }
  }
}
