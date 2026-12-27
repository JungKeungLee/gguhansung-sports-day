import * as T from 'three';
import type { Race } from './race';
import type { ActiveItem } from './pickups';

function make(kind: ActiveItem['kind']) {
  const group = new T.Group();
  const part = (geo: T.BufferGeometry, color: string, y = 0, opacity = 1) => {
    const m = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity === 1,
        side: T.DoubleSide,
      }),
    );
    m.position.y = y;
    group.add(m);
    return m;
  };
  if (kind === '충격파') {
    for (let i = 0; i < 3; i++)
      part(
        new T.TorusGeometry(1 - i * 0.23, 0.025, 6, 36),
        i === 1 ? '#fff09d' : '#ff6845',
        0.2 + i * 0.26,
        0.8,
      ).rotation.x = Math.PI / 2;
  } else if (kind === '번개') {
    for (let i = 0; i < 4; i++)
      part(new T.CylinderGeometry(0.12, 0.24, 2.45, 5), i % 2 ? '#ffce13' : '#fffcaf', i * 2).rotation.z =
        i % 2 ? 0.54 : -0.54;
  } else if (kind === '냉동탄') {
    part(new T.OctahedronGeometry(2.5), '#75edff', 0, 0.58);
    part(new T.OctahedronGeometry(1.95), '#ccfcff', 0, 0.33);
  } else if (kind === '바나나') {
    for (let i = 0; i < 3; i++) {
      const peel = part(new T.SphereGeometry(0.45, 10, 8), '#ffce12', 0.33);
      peel.scale.set(0.68, 0.54, 1.6);
      peel.rotation.y = (i * 2 * Math.PI) / 3;
      peel.translateZ(0.52);
    }
    part(new T.CylinderGeometry(0.12, 0.42, 1, 8), '#fff46b', 0.7);
    part(new T.CylinderGeometry(0.13, 0.13, 0.17, 8), '#794423', 1.23);
    part(new T.RingGeometry(1.15, 1.25, 24), '#ffb51f', 0.1).rotation.x = -Math.PI / 2;
  } else if (kind === '우주선') {
    part(new T.CylinderGeometry(1.1, 2, 0.6, 16), '#846fff');
    part(new T.SphereGeometry(0.94, 16, 10), '#70fffe', 0.2);
    part(new T.CylinderGeometry(0.62, 1.78, 4, 20), '#86ffed', -2.3, 0.27);
    for (let i = 0; i < 8; i++)
      part(new T.SphereGeometry(0.14, 8, 6), '#fff896', -0.18).position.set(
        1.76 * Math.cos(i * 0.785),
        -0.18,
        1.76 * Math.sin(i * 0.785),
      );
  } else if (kind === '자석') {
    part(new T.TorusGeometry(0.72, 0.24, 8, 16, Math.PI), '#ff375e');
    for (const x of [-0.72, 0.72]) {
      part(new T.BoxGeometry(0.48, 0.74, 0.48), '#ff375e', -0.37).position.x = x;
      part(new T.BoxGeometry(0.48, 0.32, 0.48), '#c1edff', -0.9).position.x = x;
    }
  } else {
    if (kind === '로켓') {
      part(new T.CylinderGeometry(0.36, 0.36, 1.6, 12), '#ffedd1').rotation.x = Math.PI / 2;
      part(new T.ConeGeometry(0.4, 0.9, 12), '#ff324f').position.z = 1.24;
      group.children[1].rotation.x = Math.PI / 2;
      const flame = part(new T.ConeGeometry(0.32, 1.9, 10), '#ffae20');
      flame.rotation.x = -Math.PI / 2;
      flame.position.z = -1.72;
    } else {
      part(new T.SphereGeometry(0.87, 16, 12), '#17afff');
      part(new T.SphereGeometry(0.24, 8, 6), 'white', 0.4).position.z = -0.57;
    }
    const water = kind === '물폭탄';
    part(new T.SphereGeometry(1, 20, 12), water ? '#37cfff' : '#ff692c', 0, 0.35);
    part(new T.TorusGeometry(1, 0.045, 6, 32), water ? '#99ffff' : '#ffec59').rotation.x = Math.PI / 2;
  }
  return group;
}

export function pickupView(scene: T.Scene, race: Race) {
  const pool = new Map<string, T.Group[]>();
  const { frame } = race.route;
  return () => {
    for (const groups of pool.values()) for (const g of groups) g.visible = false;
    for (const a of race.active) {
      const { kind, owner, target } = a;
      let groups = pool.get(kind);
      if (!groups) {
        groups = [];
        pool.set(kind, groups);
      }
      let g = groups.find((m) => !m.visible);
      if (!g) {
        g = groups.length ? groups[0].clone() : make(kind);
        groups.push(g);
        scene.add(g);
      }
      g.visible = true;
      const age = race.time - a.start;
      const end = frame(target.d, target.x, 1.4, target.shortcut).p;
      g.rotation.set(0, 0, 0);
      if (kind === '충격파') {
        const r = a.resolved ? Math.min(26, 1 + (age - 0.75) * 40) : 1.6;
        g.position.copy(frame(a.resolved ? a.d : owner.d, owner.x, 0.3, owner.shortcut).p);
        g.rotation.y = frame(a.d).angle;
        g.translateZ(-r / 2);
        g.scale.set(Math.min(10, r), 1, r / 2);
      } else if (kind === '번개') {
        g.position.copy(end);
        g.scale.setScalar(a.resolved ? 1 : 0.35);
        if (!a.resolved) g.position.y += 3;
        g.rotation.y = age * 9;
      } else if (kind === '냉동탄') {
        g.position.copy(end);
        g.rotation.y = age * 4;
        g.scale.setScalar(a.resolved ? 1 : 0.35);
        if (!a.resolved) g.position.lerp(frame(a.d, a.x, 2, a.shortcut).p, 1 - age / 0.75);
      } else if (kind === '바나나') g.position.copy(frame(a.d, a.x, 0.08, a.shortcut).p);
      else if (kind === '우주선') {
        g.position.copy(end);
        g.position.y += 3.9 + 0.26 * Math.sin(age * 8);
        g.rotation.y = age * 4;
      } else if (kind === '자석') {
        g.position.copy(frame(owner.d, owner.x, 3, owner.shortcut).p);
        g.lookAt(end.x, g.position.y, end.z);
        g.rotation.z = 0.3 * Math.sin(12 * age);
      } else {
        g.children.forEach((child, i) => (child.visible = i >= g!.children.length - 2 === a.resolved));
        if (a.resolved) {
          g.position.copy(frame(a.d, a.x, 0.85, a.shortcut).p);
          const r = Math.min(1, (age - 0.75) / 0.37) * (kind === '물폭탄' ? 9 : 3);
          g.scale.set(r, r * 0.48, r);
        } else {
          g.scale.setScalar(1);
          g.position.copy(frame(a.d, a.x, 1.6, a.shortcut).p).lerp(end, age / 0.75);
          g.position.y += Math.sin((age * Math.PI) / 0.75) * (kind === '물폭탄' ? 6 : 1.1);
          g.lookAt(end);
        }
      }
    }
  };
}
