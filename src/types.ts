export type AppStep = 'upload' | 'calibrate' | 'measure' | 'result';

export const STEPS: { id: AppStep; label: string }[] = [
  { id: 'upload', label: '写真' },
  { id: 'calibrate', label: '100円玉' },
  { id: 'measure', label: '計測' },
  { id: 'result', label: '保存' },
];

export function stepIndex(step: AppStep): number {
  return STEPS.findIndex((s) => s.id === step);
}
