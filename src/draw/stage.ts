import * as T from 'three';
import type { CharDef } from '../game/types';
import type { SfxName } from '../ui/sound';
import {
  ballRadius, cannonDirection, cannonMuzzle, cannonPivot, cannonRest,
  chute, drumCenter, drumRadius, lottoRest, makeBall, makeCannon, makeLotto,
} from './models';
import { createParticles } from './particles';

export type DrawMode = 'lotto' | 'cannon';
export type DrawEntry = Pick<CharDef, 'name' | 'color'> & { id: string };
export interface DrawStage {
  setRoster: (characters: DrawEntry[]) => void;
  play: (id: string) => void;
  dispose: () => void;
}

interface Ball {
  id: string;
  mesh: T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>;
  velocity: T.Vector3;
  removed: boolean;
}

interface Shot {
  ball: Ball;
  elapsed: number;
  phase: string;
  exitFrom: T.Vector3;
}

const clamp = T.MathUtils.clamp;
const smooth = (x: number) => {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
};

function studioEnvironment(renderer: T.WebGLRenderer) {
  const studio = new T.Scene();
  studio.background = new T.Color('#55505e');
  const geometry = new T.PlaneGeometry(1, 1);
  const panels = [
    { position: new T.Vector3(-3, 5, 2), w: 3.4, h: 6, color: '#fff0df', intensity: 6 },
    { position: new T.Vector3(4, 1, -3), w: 2.1, h: 5, color: '#9edfff', intensity: 5 },
    { position: new T.Vector3(0, 4, -4), w: 6, h: 1.4, color: '#ff9f61', intensity: 4 },
    { position: new T.Vector3(1, 0, 5), w: .65, h: 6, color: '#f5e9ff', intensity: 3 },
  ];
  for (const panel of panels) {
    const material = new T.MeshBasicMaterial({ color: new T.Color(panel.color).multiplyScalar(panel.intensity) });
    const mesh = new T.Mesh(geometry, material);
    mesh.position.copy(panel.position);
    mesh.scale.set(panel.w, panel.h, 1);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  }
  const generator = new T.PMREMGenerator(renderer);
  const environment = generator.fromScene(studio, .045, .1, 20, { size: 128 });
  generator.dispose();
  geometry.dispose();
  studio.children.forEach((panel) => (panel as T.Mesh<T.BufferGeometry, T.Material>).material.dispose());
  return environment;
}

function dressStudio(scene: T.Scene, lotto: boolean, compact: boolean) {
  scene.background = new T.Color(lotto ? '#141827' : '#1c1020');
  scene.fog = new T.FogExp2(scene.background, .069);
  scene.add(new T.HemisphereLight('#e2ecff', '#512335', 1.65));
  const key = new T.DirectionalLight('#ffe4c3', 3.35);
  key.position.set(-3, 8, 5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(compact ? 512 : 1024);
  key.shadow.normalBias = .025;
  key.shadow.camera.left = -10;
  key.shadow.camera.right = 10;
  key.shadow.camera.top = 7;
  key.shadow.camera.bottom = -7;
  scene.add(key, key.target);
  const rim = new T.DirectionalLight(lotto ? '#69c9ff' : '#ef65ad', 3.1);
  rim.position.set(4, 4, -5);
  scene.add(rim);

  const floor = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ color: '#1d1928', metalness: .43, roughness: .38 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = new T.GridHelper(60, 60, 0x503342, 0x332839);
  grid.position.y = .004;
  scene.add(grid);

  const architecture = new T.MeshStandardMaterial({ color: '#1c1928', metalness: .56, roughness: .45 });
  const stripe = new T.MeshBasicMaterial({ color: lotto ? '#4e91a5' : '#a35371' });
  const dot = new T.MeshBasicMaterial({ color: '#efa654' });
  const columnGeo = new T.BoxGeometry(.26, 6.4, .4);
  const lineGeo = new T.BoxGeometry(.032, 5.2, .033);
  const dotGeo = new T.BoxGeometry(.33, .048, .044);
  for (let i = -13; i <= 12; i++) {
    const z = -5.3 + Math.abs(i) * .08;
    const col = new T.Mesh(columnGeo, architecture);
    col.position.set(i * .9, 2.86, z);
    scene.add(col);
    const line = new T.Mesh(lineGeo, stripe);
    line.position.set(i * .9 + .07, 2.86, z + .22);
    scene.add(line);
    const marker = new T.Mesh(dotGeo, dot);
    marker.position.set(i * .9, .44, z + .24);
    scene.add(marker);
  }

  for (const radius of lotto ? [2.19, 2.3, 4.55] : [2.2, 2.33, 6.3]) {
    const ring = new T.Mesh(new T.RingGeometry(radius - .014, radius, 112), dot);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(lotto ? drumCenter.x : cannonPivot.x + .6, .009, 0);
    scene.add(ring);
  }
  const foot = new T.MeshStandardMaterial({ color: '#292334', metalness: .38, roughness: .39 });
  const markers = new T.Mesh(new T.BoxGeometry(lotto ? 7.8 : 13, .12, .28), foot);
  markers.position.set(lotto ? .19 : 1.84, .08, -3.3);
  scene.add(markers);
}

export function createStage(host: HTMLDivElement, mode: DrawMode, onReveal: () => void,
  onPhase: (label: string, effect?: SfxName) => void, onContextLost: () => void): DrawStage {
  const lotto = mode === 'lotto';
  const compact = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new T.WebGLRenderer({ antialias: !compact, alpha: false, powerPreference: 'high-performance' });
  const pixelRatio = Math.min(window.devicePixelRatio, compact ? 1.25 : 1.6);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.29;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.transmissionResolutionScale = compact ? .48 : .75;
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  const environment = studioEnvironment(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = .78;
  dressStudio(scene, lotto, compact);
  const barrel = lotto ? null : makeCannon(scene);
  if (lotto) makeLotto(scene);
  const particles = createParticles(scene, compact || reduced);
  const rest = lotto ? lottoRest : cannonRest;
  const waveMaterial = new T.MeshBasicMaterial({ color: '#ffd189', transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const wave = new T.Mesh(new T.RingGeometry(.93, 1, 80), waveMaterial);
  wave.position.set(rest.x, .018, rest.z);
  wave.rotation.x = -Math.PI / 2;
  wave.visible = false;
  scene.add(wave);
  let waveAge = 1;
  const flash = new T.PointLight('#ffab42', 0, 7, 2);
  flash.position.copy(cannonMuzzle);
  scene.add(flash);
  const camera = new T.PerspectiveCamera(36, 1, .08, 80);
  const homePosition = lotto ? new T.Vector3(4.4, 4.25, 10.5) : new T.Vector3(5.2, 4.65, 10.4);
  const homeTarget = new T.Vector3(lotto ? .18 : .05, 2.35, 0);
  const target = homeTarget.clone();
  const cameraGoal = homePosition.clone();
  const targetGoal = homeTarget.clone();
  camera.position.copy(homePosition);
  const ballGeometry = new T.SphereGeometry(ballRadius, compact ? 26 : 40, compact ? 18 : 28);
  const balls: Ball[] = [];
  let shot: Shot | null = null;
  let display: Ball | null = null;
  let disposed = false;
  let handle = 0;
  let previous = performance.now();
  let accumulator = 0;
  let time = 0;
  let slowFrames = 0;

  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.fov = camera.aspect < 1.35 ? Math.min(62, 35 * 1.35 / camera.aspect) : 34;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  function resetBalls(characters: DrawEntry[]) {
    particles.clear();
    shot = null;
    display = null;
    flash.intensity = 0;
    waveAge = 1;
    barrel?.position.copy(cannonPivot);
    for (const { mesh } of balls) {
      mesh.removeFromParent();
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
    balls.length = 0;
    characters.forEach((character, index) => {
      const mesh = makeBall(character, ballGeometry, index) as Ball['mesh'];
      const angle = index * 2.399963;
      const radius = .36 + .12 * Math.sqrt(index);
      mesh.position.copy(drumCenter).add(new T.Vector3(Math.cos(angle) * radius, -.9 + .45 * Math.floor(index / 5), Math.sin(angle) * radius));
      mesh.rotation.y = Math.random() * Math.PI * 2;
      mesh.visible = lotto;
      scene.add(mesh);
      balls.push({ id: character.id, mesh, velocity: new T.Vector3(), removed: false });
    });
  }

  const separation = new T.Vector3();
  const radial = new T.Vector3();
  const impulse = new T.Vector3();
  const axis = new T.Vector3();
  function mix(dt: number) {
    const engaged = shot !== null && shot.elapsed < 2.15;
    const inDrum = balls.filter((ball) => !ball.removed);
    for (let i = 0; i < inDrum.length; i++) {
      const { mesh, velocity } = inDrum[i];
      const { position } = mesh;
      radial.copy(position).sub(drumCenter);
      const jet = Math.exp(-1.5 * (radial.x ** 2 + radial.z ** 2));
      velocity.x += dt * (-radial.z * 3.4 + Math.sin(time * 3.9 + i) * 2.1);
      velocity.z += dt * (radial.x * 3.4 + Math.cos(time * 3.2 + i * 2) * 2.1);
      velocity.y += dt * (-4.35 + jet * (engaged ? 26 : 13) * (1 + .28 * Math.sin(time * 6 + i)) - radial.y * .9);
      velocity.multiplyScalar(Math.exp(-.55 * dt)).clampLength(0, engaged ? 5.2 : 3.1);
      position.addScaledVector(velocity, dt);
      const max = drumRadius - ballRadius - .06;
      if (radial.copy(position).sub(drumCenter).lengthSq() > max ** 2) {
        radial.normalize();
        position.copy(drumCenter).addScaledVector(radial, max);
        const outward = velocity.dot(radial);
        if (outward > 0) velocity.addScaledVector(radial, -1.83 * outward);
      }
      axis.set(velocity.z, .1, -velocity.x).normalize();
      mesh.rotateOnWorldAxis(axis, velocity.length() * dt * 1.6);
      for (let j = i + 1; j < inDrum.length; j++) {
        const other = inDrum[j];
        separation.copy(other.mesh.position).sub(position);
        const distance = separation.length();
        const diameter = 2 * ballRadius;
        if (distance <= 0 || distance >= diameter) continue;
        separation.multiplyScalar(1 / distance);
        const correction = (diameter - distance) * .5;
        position.addScaledVector(separation, -correction);
        other.mesh.position.addScaledVector(separation, correction);
        const closing = impulse.copy(velocity).sub(other.velocity).dot(separation);
        if (closing > 0) {
          velocity.addScaledVector(separation, -.91 * closing);
          other.velocity.addScaledVector(separation, .91 * closing);
        }
      }
    }
  }

  const flightStart = cannonMuzzle.clone().addScaledVector(cannonDirection, .14);
  const flightDelta = cannonRest.clone().sub(flightStart);
  const tail = new T.Vector3();
  let lastTrail = 0;
  const faceCamera = new T.Quaternion();

  function announce(active: Shot, label: string, effect?: SfxName) {
    if (active.phase === label) return;
    active.phase = label;
    onPhase(label, effect);
  }

  function finish(active: Shot, rest: T.Vector3) {
    display = active.ball;
    display.mesh.position.copy(rest).add(new T.Vector3(0, .3, 0));
    shot = null;
    onReveal();
  }

  function animateLotto(active: Shot, dt: number) {
    const { elapsed, ball } = active;
    if (elapsed < 2.15) return;
    if (!ball.removed) {
      ball.removed = true;
      active.exitFrom.copy(ball.mesh.position);
      announce(active, '배출 중', 'start');
    }
    if (elapsed < 2.72) {
      ball.mesh.position.copy(active.exitFrom).lerp(chute.points[0], smooth((elapsed - 2.15) / .57));
    } else if (elapsed < 4.02) {
      chute.getPointAt(clamp((elapsed - 2.72) / 1.3, 0, 1), ball.mesh.position);
    } else {
      if (active.phase !== '당첨 확인') {
        particles.emit(lottoRest, 'celebrate', 40);
        waveAge = 0;
      }
      announce(active, '당첨 확인');
      ball.mesh.position.copy(lottoRest);
      ball.mesh.position.y += .3 * smooth((elapsed - 4.02) / .65);
    }
    ball.mesh.rotateY(dt * 4.1);
    ball.mesh.rotateX(dt * 2.3);
    follow(ball, smooth((elapsed - 2.25) / .95), elapsed >= 4.02);
    if (elapsed >= 4.85) finish(active, lottoRest);
  }

  function animateCannon(active: Shot, dt: number) {
    const { elapsed, ball } = active;
    if (elapsed < .9) {
      const drive = 1.13 - 1.52 * smooth(elapsed / .9);
      ball.mesh.position.copy(cannonMuzzle).addScaledVector(cannonDirection, drive);
      ball.mesh.visible = elapsed < .74;
      ball.mesh.rotateY(dt * 4.5);
      return;
    }
    if (elapsed < 3.9) {
      const count = Math.ceil(3.9 - elapsed);
      announce(active, String(count), count === 3 ? 'countdown' : undefined);
      return;
    }
    const fired = elapsed - 3.9;
    if (!ball.removed) {
      ball.removed = true;
      ball.mesh.visible = true;
      announce(active, '발사!', 'ultimate');
      particles.emit(cannonMuzzle, 'fire', 62, cannonDirection);
      particles.emit(cannonMuzzle, 'smoke', 31, cannonDirection);
      flash.intensity = 32;
      lastTrail = 0;
    }
    barrel?.position.copy(cannonPivot).addScaledVector(cannonDirection, -.42 * Math.exp(-fired * 7));
    if (fired < 2.5) {
      const u = fired / 2.5;
      const p = clamp(u + .09 * Math.sin(u * Math.PI * 2), 0, 1);
      ball.mesh.position.copy(flightStart).addScaledVector(flightDelta, p);
      ball.mesh.position.y += 12 * p * (1 - p);
      ball.mesh.rotateY(dt * 6);
      ball.mesh.rotateZ(dt * 3);
      if (fired > .45) announce(active, '슬로우 모션');
      if (fired < 1.6 && fired - lastTrail > .065) {
        tail.copy(ball.mesh.position).addScaledVector(cannonDirection, -.23);
        particles.emit(tail, 'fire', 4);
        lastTrail = fired;
      }
    } else {
      if (active.phase !== '당첨 확인') {
        waveAge = 0;
        particles.emit(cannonRest, 'celebrate', 88);
        particles.emit(cannonRest.clone().add(new T.Vector3(-.9, 1.6, -.55)), 'celebrate', 45);
        particles.emit(cannonRest.clone().add(new T.Vector3(.89, 1.9, -.45)), 'celebrate', 45);
      }
      announce(active, '당첨 확인', 'start');
      const landing = fired - 2.5;
      ball.mesh.position.copy(cannonRest);
      ball.mesh.position.y += .3 * smooth(landing / .7) + .32 * Math.abs(Math.sin(landing * 13)) * Math.exp(-landing * 6);
    }
    follow(ball, smooth((fired - .2) / .8), fired >= 2.5);
    if (fired >= 3.37) finish(active, cannonRest);
  }

  function follow(ball: Ball, blend: number, close: boolean) {
    const position = ball.mesh.position;
    targetGoal.lerp(position, blend);
    targetGoal.y += .22 * blend;
    tail.copy(position).add(new T.Vector3(close ? .32 : 1.09, close ? .48 : 1.15, close ? 3.43 : 5.18));
    cameraGoal.lerp(tail, reduced && !close ? blend * .45 : blend);
  }

  function tick(now: number) {
    if (disposed) return;
    const frameTime = (now - previous) / 1000;
    const dt = Math.min(.12, frameTime);
    if (frameTime > .042 && frameTime < 1) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 2);
    if (slowFrames >= 28 && renderer.getPixelRatio() > .66) {
      renderer.setPixelRatio(Math.max(.66, renderer.getPixelRatio() * .8));
      slowFrames = 0;
    }
    previous = now;
    time += dt;
    targetGoal.copy(homeTarget);
    cameraGoal.copy(homePosition);
    if (lotto) {
      accumulator += dt;
      while (accumulator >= 1 / 120) {
        mix(1 / 120);
        accumulator -= 1 / 120;
      }
    }
    if (shot) {
      shot.elapsed += dt;
      if (lotto) animateLotto(shot, dt);
      else animateCannon(shot, dt);
    }
    if (display) follow(display, 1, true);
    const ease = 1 - Math.exp(-dt * 5.4);
    camera.position.lerp(cameraGoal, ease);
    target.lerp(targetGoal, ease);
    camera.lookAt(target);
    const closeBall = display ?? (shot?.phase === '당첨 확인' ? shot.ball : null);
    if (closeBall) {
      radial.copy(camera.position).sub(closeBall.mesh.position).normalize();
      faceCamera.setFromAxisAngle(axis.set(0, 1, 0), Math.atan2(radial.x, radial.z) + Math.sin(time * 2.2) * .24);
      closeBall.mesh.quaternion.slerp(faceCamera, ease);
    }
    flash.intensity *= Math.exp(-dt * 11);
    waveAge += dt;
    wave.visible = waveAge < 1 && !reduced;
    if (wave.visible) {
      wave.scale.setScalar(.64 + waveAge * 2.4);
      waveMaterial.opacity = (1 - waveAge) * .72;
    }
    particles.update(dt);
    renderer.render(scene, camera);
    handle = requestAnimationFrame(tick);
  }
  const contextLost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(handle);
    onContextLost();
  };
  renderer.domElement.addEventListener('webglcontextlost', contextLost);
  handle = requestAnimationFrame(tick);

  return {
    setRoster: resetBalls,
    play(id) {
      const ball = balls.find((item) => item.id === id && !item.removed);
      if (!ball || shot) return;
      if (display) display.mesh.visible = false;
      display = null;
      particles.clear();
      shot = { ball, elapsed: 0, phase: '', exitFrom: new T.Vector3() };
      announce(shot, lotto ? '공 섞는 중' : '장전 중', 'skill');
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      resetBalls([]);
      particles.dispose();
      ballGeometry.dispose();
      const resources = new Set<T.BufferGeometry | T.Material>();
      scene.traverse((object) => {
        if (object instanceof T.Mesh || object instanceof T.LineSegments) {
          resources.add(object.geometry);
          for (const material of [object.material].flat()) resources.add(material);
        }
      });
      resources.forEach((resource) => resource.dispose());
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
