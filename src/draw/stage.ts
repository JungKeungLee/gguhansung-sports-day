export type DrawMode = 'lotto' | 'cannon';
export interface DrawEntry {
  id: string;
  name: string;
  color: string;
  label: string;
}
export interface DrawStage {
  setRoster: (characters: DrawEntry[], revealed?: number) => void;
  play: (id: string) => void;
  openReady?: () => void;
  dispose: () => void;
}

// Both machines have a 4:3 stage. Translate in stage units without relaying out each frame.
export function ballPose(x: number, y: number, scale: number, rotation = 0) {
  return `translate(${x}cqw, ${y * .75}cqw) translate(-50%, -50%) scale(${scale}) rotate(${rotation}deg)`;
}
