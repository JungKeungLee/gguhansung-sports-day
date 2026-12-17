// Display-only particles. The draw itself is resolved by drawOne before mixing.
export const diameter=13;
export function rack(count:number){
  const spots=[];
  for(let row=0;row<7;row++) for(let col=-3;col<=3;col++){
    const x=col*13.4+(row%2?6.7:0),y=39-row*11.65;
    if(Math.hypot(x,y)<43.4) spots.push({x,y,vx:0,vy:0});
  }
  return spots.sort((a,b)=>b.y-a.y||Math.abs(a.x)-Math.abs(b.x)).slice(0,count);
}
export function stir(points:ReturnType<typeof rack>,frame:number){
  for(const p of points){
    p.vy+=.12;
    if(frame<61&&p.y>19) p.vy-=.48;
    p.vx+=p.y*.004;
    p.vy-=p.x*.004;
    const drag=Math.max(1,Math.hypot(p.vx,p.vy)/5);
    p.vx/=drag; p.x+=p.vx;
    p.vy/=drag; p.y+=p.vy;
  }
  for(let i=0;i<points.length;i++){
    const a=points[i];
    for(let j=0;j<i;j++){
      const b=points[j],dx=a.x-b.x,dy=a.y-b.y;
      const squared=dx*dx+dy*dy;
      if(squared>=diameter*diameter||!squared) continue;
      const d=Math.sqrt(squared);
      const x=dx/d,y=dy/d,push=(diameter-d)/2;
      const impulse=Math.min(0,(a.vx-b.vx)*x+(a.vy-b.vy)*y)*.91;
      a.x+=x*push;a.y+=y*push;b.x-=x*push;b.y-=y*push;
      a.vx-=x*impulse;a.vy-=y*impulse;b.vx+=x*impulse;b.vy+=y*impulse;
    }
  }
  for(const p of points){
    const d=Math.hypot(p.x,p.y);
    if(d<=43.4) continue;
    const x=p.x/d,y=p.y/d,v=Math.max(0,p.vx*x+p.vy*y);
    p.x=x*43.4;p.y=y*43.4;p.vx-=1.88*v*x;p.vy-=1.88*v*y;
  }
}
