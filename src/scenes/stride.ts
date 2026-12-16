import type { CharId } from '../game/types';

// Source landmarks in a centred 180-unit square. Keep the costume, hair and
// tail above the hem, then draw independently articulated legs underneath.
type Rig = [hipX:number, hipY:number, shoe:string, leg:string, hem:number[], scale?:number];
const members: Record<string,Rig> = {
  bomsei:[90,112,'292438','ffdfcc',[0,108,62,108,81,120,113,116,127,108,180,108]],
  damyu:[90,111,'384879','ffe1cc',[0,105,66,105,79,117,108,107,112,98,180,105]],
  harunotsuki:[97,117,'ffc1cc','fff4ef',[0,126,68,122,88,124,110,124,120,116,180,113],.94],
  kimokdok:[102,116,'47537d','ffe0d5',[0,111,83,110,93,121,120,122,125,105,180,103]],
  kkutinho:[82,119,'302735','28232d',[0,110,63,109,67,124,95,127,100,114,180,114]],
  manjo:[90,124,'404777','ffdbca',[0,111,72,115,80,128,107,128,111,114,180,119]],
  moya:[88,130,'c42a30','fff2e3',[0,127,64,125,79,134,106,134,114,120,180,123],.89],
  nanwony:[92,127,'42334a','ffdfc3',[0,109,59,115,78,132,107,132,114,118,180,117],.9],
  yamuji:[103,119,'612738','51313b',[0,116,71,117,90,124,122,124,127,110,180,110],.95],
  yappu:[91,126,'41446c','fff1e0',[0,133,49,130,62,122,81,132,106,132,112,116,180,118],.92],
  yuntami:[86,111,'312b3c','ffdbc4',[0,109,69,108,74,114,98,114,104,108,180,109],1.34],
};
const shoes = ['fa3473','0b9851','f88713','2766dd','ffaf13','2284ee','e54732','ae46da','009d94','82c321',
  'ef302a','2282e0','42a335','ff9010','a043d7','ffb31a','00b9ba','099ee5','ee417b','8939dc'];
const fur = ['fff5fa','aae33c','ffae36','fff2cc','bf6f43','353b62','ff9946','ffa8b9','abe240','423044',
  'ffae3b','fffafa','af9eae','ffdf39','f0cbff','ffba48','948588','b87560','ffeaea','c57740'];
const hips = [80,74,91,75,79,83,91,81,84,86,94,88,82,91,85,88,85,88,86,93];
function rig(id: CharId): Rig {
  if (!id.startsWith('guest')) return members[id];
  const i = Number(id.slice(5)), x = hips[i];
  const tail: Record<number,number[]> = {
    1:[0,137,43,137], 3:[0,128,42,129], 5:[0,126,56,125],
    6:[0,145,40,145,58,136,66,122], 11:[0,142,45,142,61,125],
    16:[0,137,43,137,57,124], 17:[0,142,46,142,60,122],
    19:[0,125,58,125],
  };
  const start = tail[i] ?? [0,124,x-25,124];
  return [x,131,shoes[i],fur[i],[...start,x-15,136,x+15,136,x+25,126,180,126],.86];
}

// One stride, alternating foot contact, compression, toe-off and flight.
// Knee, ankle and shoe pitch. The far leg follows four frames later.
const steps = [
  [20,13,30,36,-.18],[12,17,1,39,.04],[-3,20,-28,32,.55],[-17,17,-42,15,1.07],
  [-15,18,-37,1,1.34],[5,20,-19,15,1.12],[21,10,5,29,.57],[24,3,35,23,-.3],
];
export const FRAME = 144;
export const READY = 8;
export const REST = 9;
export function nextPhase(phase:number, speed:number, ms:number) {
  const cycles = Math.min(3.6, Math.max(0, speed * .37));
  return (phase + cycles * Math.min(ms, 100) / 1000) % 1;
}

function leg(c: CanvasRenderingContext2D, step:number[], shoe:string, skin:string, near:boolean) {
  const [kx,ky,x,y,angle] = step;
  const ink = '#301931';
  c.save();
  c.lineCap = c.lineJoin = 'round';
  function line(color:string, width:number, ...pts:number[]) {
    c.strokeStyle = color; c.lineWidth = width;
    c.beginPath(); c.moveTo(pts[0],pts[1]);
    for(let n=2;n<pts.length;n+=2) c.lineTo(pts[n],pts[n+1]);
    c.stroke();
  }
  const path = [near ? -4 : 4, -3, kx,ky,x,y];
  line(ink,20,...path);
  line('#'+skin,15,...path);
  line(near ? '#fff9f2' : '#d3c6dd',15,(kx+x)/2,(ky+y)/2,x,y);
  line('#'+shoe,16,(kx+x)/2,(ky+y)/2,(kx*2+x*3)/5,(ky*2+y*3)/5);
  c.translate(x,y); c.rotate(angle);
  line(ink,21,-2,1,12,2);
  line('#'+shoe,16,-2,1,12,2);
  line('#fffcf8',4,-7,7,12,8,18,6);
  line('#ffffff',3,3,-4,10,0);
  line('#ffffff',2,12,-3,15,-2);
  c.restore();
}

// Bake once per runner so the race only changes texture frames.
export function bakeStride(id:CharId, src:HTMLImageElement | HTMLCanvasElement) {
  const spec = rig(id);
  if (!spec) return null;
  const [hx,hy,shoe,skin,hem,scale=1] = spec;
  const canvas = document.createElement('canvas');
  canvas.width = FRAME*4; canvas.height = FRAME*3;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const width = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
  const height = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
  const k = 180/Math.max(width,height);
  const w = width*k, h = height*k;
  for (let i=0;i<=REST;i++) {
    c.save();
    c.translate(i%4*FRAME,Math.floor(i/4)*FRAME);
    c.scale(FRAME/180,FRAME/180);
    c.beginPath(); c.rect(0,0,180,180); c.clip();
    const crouch = i===READY;
    const lift = [0,3,0,-5][i%4];
    c.translate(89, i<READY ? 119+lift : crouch ? 123 : 119);
    c.save();
    const length = i<READY ? 1 : crouch ? .88 : 1;
    c.scale(1,length);
    if (id === 'damyu') c.scale(-1,1);
    const far = i<READY ? steps[(i+4)%8] : [-4,20,-22,41,.02];
    const front = i<READY ? steps[i] : [19,17,15,41,0];
    leg(c,far,shoe,skin,false);
    leg(c,front,shoe,skin,true);
    c.restore();
    c.rotate(crouch ? .13 : i===REST ? -.08 : .045*Math.sin(i*Math.PI/4));
    c.scale(scale,scale);
    c.translate(-hx,-hy);
    c.beginPath(); c.moveTo(0,0);
    for(let j=0;j<hem.length;j+=2) c.lineTo(hem[j],hem[j+1]);
    c.lineTo(180,0); c.closePath(); c.clip();
    c.drawImage(src,(180-w)/2,(180-h)/2,w,h);
    c.restore();
  }
  return canvas;
}
