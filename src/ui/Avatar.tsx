import { useState } from 'react';
import type { CharDef } from '../game/types';
import { assetUrl, type Pose, imageCandidates, isFlipped } from '../game/images';

/** 캐릭터 이미지 (포즈 → run → 색상 플레이스홀더 순으로 대체) */
export function Avatar({ def, size, pose = 'run', art }: { def: CharDef; size: number; pose?: Pose; art?: "win"|"profile" }) {
  const [missing,setMissing] = useState(false);
  const urls = imageCandidates(def.id, pose);
  const [failed, setFailed] = useState(0);
  if (art && !missing && !def.id.startsWith('guest')) {
    const path = art==='win' ? 'ceremony/'+def.id+'-win.webp' : 'portraits/'+def.id+'.webp';
    return <img className={'avatar race-'+art} src={assetUrl(path)} width={size} height={size}
      alt={def.name} onError={()=>setMissing(true)}/>;
  }
  if (def.portrait && pose === "run" && !failed) return <img className="avatar race-portrait" src={def.portrait} alt={def.name} width={size} height={size} onError={()=>setFailed(-1)} />;
  const src = urls[Math.max(0,failed)];
  const usedPose: Pose = failed <= 0 ? pose : 'run'; // 대체 이미지는 run
  if (src) {
    return (
      <img
        className="avatar"
        src={src}
        alt={def.name}
        width={size}
        height={size}
        onError={() => setFailed((n) => Math.max(0,n) + 1)}
        style={{ borderColor: def.color, transform: isFlipped(def.id, usedPose) ? 'scaleX(-1)' : undefined }}
      />
    );
  }
  return (
    <div
      className="avatar placeholder"
      style={{ width: size, height: size, background: def.color, fontSize: size * 0.42, borderColor: def.accent }}
      title={`${def.name} (임시 이미지)`}
    >
      {def.name[0]}
    </div>
  );
}
