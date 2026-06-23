/**
 * Material Design 3 パレット準拠
 * @see https://m3.material.io/styles/color/static/baseline
 *
 * Teal   … アプリ本体・魚の計測線
 * Amber  … 100円玉（基準）ステップ
 * Blue Grey … 背景・文字・枠線
 */
export const COLORS = {
  bg: '#ECEFF1',
  surface: '#FFFFFF',
  border: '#B0BEC5',
  text: '#263238',
  muted: '#546E7A',
  primary: '#00695C',
  onPrimary: '#FFFFFF',
  coin: '#FF8F00',
  success: '#2E7D32',
} as const;

export const CANVAS_COLORS = {
  coin: COLORS.coin,
  measure: COLORS.primary,
  overlay: COLORS.primary,
  white: COLORS.onPrimary,
  text: COLORS.text,
} as const;
