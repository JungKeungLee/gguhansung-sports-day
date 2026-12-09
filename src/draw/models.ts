import * as T from 'three';
import type { CharDef } from '../game/types';

const gold = () => new T.MeshStandardMaterial({ color: '#d9a74d', metalness: .84, roughness: .24 });
const dark = () => new T.MeshStandardMaterial({ color: '#292534', metalness: .64, roughness: .33 });
const red = () => new T.MeshStandardMaterial({ color: '#671529', metalness: .3, roughness: .37 });
const light = () => new T.MeshBasicMaterial({ color: '#ffc771' });
const steel = () => new T.MeshStandardMaterial({ color: '#aaa5a5', metalness: .9, roughness: .24 });

function mesh(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function cylinder(parent: T.Object3D, material: T.Material, top: number, bottom: number, height: number, y: number) {
  return mesh(parent, new T.CylinderGeometry(top, bottom, height, 64), material, 0, y);
}

function ring(parent: T.Object3D, material: T.Material, radius: number, thickness: number, y: number) {
  const object = mesh(parent, new T.TorusGeometry(radius, thickness, 12, 80), material, 0, y);
  object.rotation.x = Math.PI / 2;
  return object;
}

export const drumCenter = new T.Vector3(-.65, 2.74, 0);
export const drumRadius = 1.76;
export const ballRadius = .255;
export const chute = new T.CatmullRomCurve3([
  new T.Vector3(.45, 3.98, .25), new T.Vector3(1.13, 3.73, .48),
  new T.Vector3(1.53, 3.13, .73), new T.Vector3(1.95, 2.24, 1.04),
  new T.Vector3(2.55, 1.48, 1.30), new T.Vector3(3.18, 1.12, 1.43),
]);
export const lottoRest = chute.getPoint(1);
export const cannonPivot = new T.Vector3(-2.2, 1.38, 0);
export const cannonDirection = new T.Vector3(.94, .34, .06).normalize();
export const cannonMuzzle = cannonPivot.clone().addScaledVector(cannonDirection, 2.55);
export const cannonRest = new T.Vector3(6.25, .89, .65);

const lidRadius = 1.63;

export function makeLotto(scene: T.Scene) {
  const base = new T.Group();
  base.position.x = drumCenter.x;
  scene.add(base);
  const brass = gold(), framing = dark(), enamel = red(), chrome = steel(), lamp = light();
  cylinder(base, framing, 1.69, 1.83, .2, .12);
  cylinder(base, brass, 1.71, 1.75, .1, .26);
  cylinder(base, enamel, 1.43, 1.59, .55, .56);
  cylinder(base, brass, 1.38, 1.49, .13, .89);
  cylinder(base, framing, .9, 1.25, .22, 1.05);
  ring(base, lamp, 1.57, .025, .32);
  ring(base, brass, 1.47, .035, .72);
  ring(base, lamp, 1.36, .014, .97);
  for (let i = 0; i < 26; i++) {
    const angle = i * Math.PI * 2 / 26;
    const grille = mesh(base, new T.BoxGeometry(.085, .37, .045), framing, Math.sin(angle) * 1.526, .54, Math.cos(angle) * 1.526);
    grille.rotation.y = angle;
  }
  const globe = new T.Group();
  globe.position.copy(drumCenter);
  scene.add(globe);
  const glass = new T.MeshPhysicalMaterial({
    color: '#def4ff', roughness: .052, transmission: .98, thickness: .23, ior: 1.19,
    attenuationColor: new T.Color('#a9def9'), attenuationDistance: 3, clearcoat: .85, envMapIntensity: 1.25,
  });
  const shell = mesh(globe, new T.SphereGeometry(drumRadius, 72, 48), glass);
  shell.castShadow = false;
  shell.receiveShadow = false;
  for (const y of [-.69, .69]) {
    ring(globe, chrome, lidRadius, .037, y);
    ring(globe, brass, lidRadius, .017, y + .059);
  }
  const brace = mesh(globe, new T.TorusGeometry(drumRadius, .047, 10, 96), chrome);
  brace.rotation.y = Math.PI * .41;
  const upper = cylinder(globe, brass, .38, .56, .12, 1.66);
  upper.castShadow = false;
  cylinder(globe, framing, .28, .39, .2, 1.82);
  ring(globe, lamp, .3, .023, 1.9);
  for (const side of [-1, 1]) {
    const rail = new T.CatmullRomCurve3(chute.points.map((p) => p.clone().add(new T.Vector3(0, -.15, side * .27))));
    mesh(scene, new T.TubeGeometry(rail, 54, .048, 10, false), brass);
  }
  const tube = mesh(scene, new T.TubeGeometry(chute, 60, .33, 24, false), glass);
  tube.castShadow = false;
  tube.receiveShadow = false;
  for (const offset of [.15, .36, .61, .83, .99]) {
    const collar = mesh(scene, new T.TorusGeometry(.338, .033, 12, 34), chrome);
    collar.position.copy(chute.getPoint(offset));
    collar.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), chute.getTangent(offset).normalize());
  }
  makePodium(scene, lottoRest, .85);
}

function makePodium(scene: T.Scene, rest: T.Vector3, radius: number) {
  const podium = new T.Group();
  podium.position.set(rest.x, 0, rest.z);
  scene.add(podium);
  const top = rest.y - ballRadius;
  cylinder(podium, dark(), radius, radius * 1.12, top - .11, (top - .11) / 2);
  cylinder(podium, red(), radius, radius, .09, top - .065);
  cylinder(podium, gold(), radius * .91, radius, .055, top - .028);
  ring(podium, light(), radius * .89, .022, top - .05);
}

export function makeCannon(scene: T.Scene) {
  const stand = new T.Group();
  stand.position.x = cannonPivot.x;
  scene.add(stand);
  const brass = gold(), gunmetal = dark(), enamel = red(), chrome = steel();
  const plinth = mesh(stand, new T.BoxGeometry(3.7, .22, 2.45), gunmetal, .48, .12);
  plinth.rotation.y = -.065;
  mesh(stand, new T.BoxGeometry(3.55, .065, 2.29), brass, .48, .25).rotation.y = -.065;
  for (const side of [-1, 1]) {
    const profile = new T.Shape();
    profile.moveTo(-1.19, .38);
    profile.lineTo(1.78, .38);
    profile.lineTo(1.1, .88);
    profile.lineTo(.52, 1.0);
    profile.quadraticCurveTo(.46, 1.63, .02, 1.66);
    profile.quadraticCurveTo(-.45, 1.63, -.61, 1.01);
    profile.lineTo(-1.19, .38);
    const geometry = new T.ExtrudeGeometry(profile, { depth: .19, bevelEnabled: true, bevelSize: .06, bevelThickness: .05, bevelSegments: 3 });
    mesh(stand, geometry, enamel, 0, 0, side * .66 - .095);
    for (const x of [-.82, .4, 1.2]) {
      const bolt = mesh(stand, new T.CylinderGeometry(.088, .088, .08, 8), brass, x, .56, side * .83);
      bolt.rotation.x = Math.PI / 2;
    }
    const wheel = new T.Group();
    wheel.position.set(.1, .79, side * 1.04);
    stand.add(wheel);
    mesh(wheel, new T.TorusGeometry(.51, .089, 12, 58), gunmetal);
    mesh(wheel, new T.TorusGeometry(.47, .038, 10, 58), brass, 0, 0, side * .07);
    const hub = mesh(wheel, new T.CylinderGeometry(.16, .16, .23, 20), chrome);
    hub.rotation.x = Math.PI / 2;
    for (let spoke = 0; spoke < 10; spoke++) {
      const theta = spoke * Math.PI / 5;
      const beam = mesh(wheel, new T.BoxGeometry(.083, .43, .075), brass, Math.sin(theta) * .26, Math.cos(theta) * .26);
      beam.rotation.z = -theta;
    }
  }
  const barrel = new T.Group();
  barrel.position.copy(cannonPivot);
  barrel.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), cannonDirection);
  scene.add(barrel);
  const lathe = (profile: number[][], material: T.Material) =>
    mesh(barrel, new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 88), material);
  lathe([[0,-1.17],[.23,-1.17],[.36,-1.04],[.51,-.96],[.61,-.8],[.64,-.62],[.6,-.45],[.54,.02],[.47,.65],[.41,1.49],[.43,2.04],[.56,2.17],[.57,2.43],[.53,2.55],[.32,2.55],[.30,2.45],[.30,1.65],[0,1.65]], gunmetal);
  lathe([[.64,-.72],[.65,-.63],[.62,-.52],[.57,-.27],[.55,.03],[.49,.6],[.43,1.4],[.43,1.63],[.46,2.07],[.52,2.16]], brass);
  for (const [radius, y, weight] of [[.591,-.86,.052],[.628,-.53,.044],[.548,.12,.053],[.492,.62,.031],[.448,1.49,.041],[.47,2.085,.041],[.553,2.29,.05],[.535,2.51,.06]]) {
    ring(barrel, y === 2.29 ? chrome : brass, radius, weight, y);
  }
  cylinder(barrel, new T.MeshBasicMaterial({ color: '#0d0b13' }), .298, .298, .018, 1.92);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    mesh(barrel, new T.SphereGeometry(.049, 12, 8), chrome, Math.cos(a) * .552, 2.34, Math.sin(a) * .552);
  }
  ring(barrel, light(), .55, .013, 2.41);
  makePodium(scene, cannonRest, 1.1);
  return barrel;
}

export function makeBall(character: Pick<CharDef, 'name' | 'color'>, geometry: T.SphereGeometry, index: number): T.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#faf4e5');
  gradient.addColorStop(.24, character.color);
  gradient.addColorStop(.76, character.color);
  gradient.addColorStop(1, '#25192b');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#fff2ba';
  ctx.lineWidth = 3;
  for (const y of [52, 61, 195, 204]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (const x of [128, 384]) {
    ctx.beginPath();
    ctx.ellipse(x, 128, 76, 60, 0, 0, Math.PI * 2);
    ctx.lineWidth = 9;
    ctx.fillStyle = '#fff6df';
    ctx.fill();
    ctx.strokeStyle = '#d4a760';
    ctx.stroke();
    ctx.fillStyle = '#24142a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 40px sans-serif';
    ctx.fillText(character.name, x, 138, 127);
    ctx.font = '800 21px sans-serif';
    ctx.fillText(String(index + 1).padStart(2, '0'), x, 98);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const ball = new T.Mesh(geometry, new T.MeshPhysicalMaterial({ map, roughness: .27, clearcoat: .75 }));
  ball.castShadow = true;
  return ball;
}
