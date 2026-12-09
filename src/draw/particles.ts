import * as T from 'three';

type Burst = 'fire' | 'smoke' | 'celebrate';
interface Particle {
  sprite: T.Sprite;
  velocity: T.Vector3;
  age: number;
  life: number;
  size: number;
  kind: Burst;
}

export function createParticles(scene: T.Scene, reduced: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(.25, 'rgba(255,255,255,.85)');
  glow.addColorStop(.55, 'rgba(255,255,255,.24)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new T.CanvasTexture(canvas);
  const particles: Particle[] = [];
  const colors = [0xffb04a, 0xffeb96, 0xff548d, 0x7fffee, 0xf6a4ff];

  function emit(origin: T.Vector3, kind: Burst, count: number, direction = new T.Vector3()) {
    for (let i = 0; i < Math.ceil(count * (reduced ? .48 : 1)); i++) {
      const smoke = kind === 'smoke';
      const color = smoke ? 0xaea1b6 : kind === 'fire' ? colors[i % 2] : colors[i % colors.length];
      const material = new T.SpriteMaterial({ map: texture, color, transparent: true, depthWrite: false, blending: smoke ? T.NormalBlending : T.AdditiveBlending });
      const sprite = new T.Sprite(material);
      sprite.position.copy(origin);
      const speed = smoke ? .95 : kind === 'fire' ? 4.2 : 3.2;
      const velocity = kind === 'celebrate'
        ? new T.Vector3().randomDirection().multiplyScalar(speed * (.45 + Math.random() * .53))
        : new T.Vector3(Math.random() - .5, Math.random() - .15, Math.random() - .5).multiplyScalar(speed);
      velocity.addScaledVector(direction, speed * (.5 + Math.random()));
      const size = smoke ? .43 + Math.random() * .58
        : kind === 'fire' && i < 8 ? .6 + Math.random() * .6 : .055 + Math.random() * .18;
      const life = smoke ? .82 + Math.random() * .65 : .38 + Math.random() * .82;
      sprite.scale.setScalar(size);
      scene.add(sprite);
      particles.push({ sprite, velocity, size, life, age: 0, kind });
    }
  }

  function update(dt: number) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const { sprite, velocity, size, life, kind } = particles[i];
      const fraction = (particles[i].age += dt) / life;
      if (fraction >= 1) {
        sprite.removeFromParent();
        sprite.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      const smoke = kind === 'smoke';
      velocity.y += dt * (smoke ? .82 : -2.4);
      sprite.position.addScaledVector(velocity, dt);
      sprite.scale.setScalar(size * (smoke ? 1 + 1.7 * fraction : 1.25 - .85 * fraction));
      sprite.material.opacity = (1 - fraction) * (smoke ? .46 : 1);
    }
  }

  function clear() {
    for (const { sprite } of particles) {
      sprite.removeFromParent();
      sprite.material.dispose();
    }
    particles.length = 0;
  }

  return { emit, update, clear, dispose: () => { clear(); texture.dispose(); } };
}
