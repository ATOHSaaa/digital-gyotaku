import type { Point } from './measure';
import {
  createProcessingCanvas,
  loadOpenCV,
  scalePointToTarget,
} from './opencvLoader';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, no-var
  var cv: any;
}

export {};

export type CoinDetectionResult = {
  points: [Point, Point];
  center: Point;
  radius: number;
  confidence: number;
};

type RawCircle = { cx: number; cy: number; r: number };

function collectCircles(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  gray: any,
  minDim: number,
  param2Values: number[],
): RawCircle[] {
  const found: RawCircle[] = [];
  const minRadius = Math.max(8, Math.floor(minDim * 0.018));
  const maxRadius = Math.floor(minDim * 0.18);
  const minDist = Math.max(20, Math.floor(minDim * 0.08));

  for (const param2 of param2Values) {
    const circles = new cv.Mat();
    cv.HoughCircles(gray, circles, cv.HOUGH_GRADIENT, 1, minDist, 120, param2, minRadius, maxRadius);

    for (let i = 0; i < circles.cols; i++) {
      found.push({
        cx: circles.data32F[i * 3],
        cy: circles.data32F[i * 3 + 1],
        r: circles.data32F[i * 3 + 2],
      });
    }
    circles.delete();
  }

  return found;
}

function scoreCircle(
  circle: RawCircle,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  gray: any,
  width: number,
  height: number,
): number {
  const { cx, cy, r } = circle;
  const minDim = Math.min(width, height);

  if (r < minDim * 0.015 || r > minDim * 0.2) return 0;
  if (cx - r < 4 || cy - r < 4 || cx + r > width - 4 || cy + r > height - 4) return 0;

  const idealR = minDim * 0.055;
  const sizeScore = Math.max(0, 1 - Math.abs(r - idealR) / idealR);

  let edgeContrast = 0;
  const samples = 24;
  for (let i = 0; i < samples; i++) {
    const angle = (i / samples) * Math.PI * 2;
    const innerX = Math.round(cx + Math.cos(angle) * (r - 2));
    const innerY = Math.round(cy + Math.sin(angle) * (r - 2));
    const outerX = Math.round(cx + Math.cos(angle) * (r + 2));
    const outerY = Math.round(cy + Math.sin(angle) * (r + 2));

    if (
      innerX < 0 || innerY < 0 || innerX >= width || innerY >= height ||
      outerX < 0 || outerY < 0 || outerX >= width || outerY >= height
    ) {
      continue;
    }

    edgeContrast += Math.abs(gray.ucharAt(innerY, innerX) - gray.ucharAt(outerY, outerX));
  }

  const contrastScore = Math.min(1, edgeContrast / (samples * 40));
  const centerScore = 1 - Math.hypot(cx - width / 2, cy - height / 2) / (minDim * 0.75);
  return sizeScore * 0.45 + contrastScore * 0.4 + Math.max(0, centerScore) * 0.15;
}

function dedupeCircles(circles: RawCircle[]): RawCircle[] {
  const result: RawCircle[] = [];
  for (const c of circles) {
    const duplicate = result.some(
      (existing) => Math.hypot(existing.cx - c.cx, existing.cy - c.cy) < Math.min(existing.r, c.r) * 0.5,
    );
    if (!duplicate) result.push(c);
  }
  return result;
}

function detectOnMat(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  src: any,
  width: number,
  height: number,
): { circle: RawCircle; confidence: number } | null {
  const gray = new cv.Mat();
  const blurred = new cv.Mat();

  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 1.2, 1.2);

  const candidates = dedupeCircles(
    collectCircles(blurred, Math.min(width, height), [32, 28, 24, 36, 20]),
  );

  gray.delete();
  blurred.delete();

  if (candidates.length === 0) return null;

  let best: RawCircle | null = null;
  let bestScore = 0;

  const grayForScore = new cv.Mat();
  cv.cvtColor(src, grayForScore, cv.COLOR_RGBA2GRAY);

  for (const circle of candidates) {
    const score = scoreCircle(circle, grayForScore, width, height);
    if (score > bestScore) {
      bestScore = score;
      best = circle;
    }
  }

  grayForScore.delete();

  if (!best || bestScore < 0.25) return null;
  return { circle: best, confidence: Math.min(0.99, bestScore) };
}

function scaleDetectionToTarget(
  circle: RawCircle,
  procWidth: number,
  procHeight: number,
  targetWidth: number,
  targetHeight: number,
  confidence: number,
): CoinDetectionResult {
  const center = scalePointToTarget(
    circle.cx,
    circle.cy,
    procWidth,
    procHeight,
    targetWidth,
    targetHeight,
  );
  const r = circle.r * (targetWidth / procWidth);

  return {
    center,
    radius: r,
    confidence,
    points: [
      { x: center.x - r, y: center.y },
      { x: center.x + r, y: center.y },
    ],
  };
}

export async function detect100YenCoin(
  image: HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
): Promise<CoinDetectionResult | null> {
  await loadOpenCV();

  const processing = createProcessingCanvas(image);
  if (!processing) return null;

  const { canvas, procWidth, procHeight } = processing;
  const src = cv.imread(canvas);
  const detected = detectOnMat(src, procWidth, procHeight);
  src.delete();

  if (!detected) return null;

  return scaleDetectionToTarget(
    detected.circle,
    procWidth,
    procHeight,
    targetWidth,
    targetHeight,
    detected.confidence,
  );
}

export { loadOpenCV } from './opencvLoader';
