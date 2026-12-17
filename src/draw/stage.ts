export type DrawMode = 'lotto' | 'cannon';
export interface DrawEntry {
  id: string;
  name: string;
  color: string;
  label: string;
}
export interface DrawStage {
  setRoster: (characters: DrawEntry[]) => void;
  play: (id: string) => void;
  openReady?: () => void;
  dispose: () => void;
}
