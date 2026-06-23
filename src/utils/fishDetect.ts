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

export type FishDetectionResult = {
  points: [Point, Point];
  confidence: number;
};

export type CoinExclusion = {
  center: Point;
  radius: number;
};

type AxisEndpoints = {
  head: Point;
  tail: Point;
  length: number;
  elongation: number;
  area: number;
};

function contourToPoints(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  contour: any,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < contour.rows; i++) {
    points.push({ x: contour.data32S[i * 2], y: contour.data32S[i * 2 + 1] });
  }
  return points;
}

function pcaAxis(points: Point[]): { axis: Point; perp: Point; centroid: Point } {
  const n = points.length;
  let cx = 0;
  let cy = 0;
  for (const p of points) {
    cx += p.x;
    cy += p.y;
  }
  cx /= n;
  cy /= n;

  let cxx = 0;
  let cyy = 0;
  let cxy = 0;
  for (const p of points) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    cxx += dx * dx;
    cyy += dy * dy;
    cxy += dx * dy;
  }

  const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const axis = { x: Math.cos(theta), y: Math.sin(theta) };
  const perp = { x: -axis.y, y: axis.x };
  return { axis, perp, centroid: { x: cx, y: cy } };
}

function tipWidth(
  points: Point[],
  tip: Point,
  axis: Point,
  perp: Point,
  fishLength: number,
): number {
  const windowLen = fishLength * 0.15;
  let maxSpread = 0;
  for (const p of points) {
    const along = (p.x - tip.x) * axis.x + (p.y - tip.y) * axis.y;
    if (Math.abs(along) > windowLen) continue;
    const spread = Math.abs((p.x - tip.x) * perp.x + (p.y - tip.y) * perp.y);
    maxSpread = Math.max(maxSpread, spread);
  }
  return maxSpread;
}

function endpointsFromContour(points: Point[]): AxisEndpoints | null {
  if (points.length < 20) return null;

  const { axis, perp, centroid } = pcaAxis(points);

  let minProj = Infinity;
  let maxProj = -Infinity;
  let endA = points[0];
  let endB = points[0];

  for (const p of points) {
    const proj = (p.x - centroid.x) * axis.x + (p.y - centroid.y) * axis.y;
    if (proj < minProj) {
      minProj = proj;
      endA = p;
    }
    if (proj > maxProj) {
      maxProj = proj;
      endB = p;
    }
  }

  const length = maxProj - minProj;
  if (length < 10) return null;

  let minPerp = Infinity;
  let maxPerp = -Infinity;
  for (const p of points) {
    const proj = (p.x - centroid.x) * perp.x + (p.y - centroid.y) * perp.y;
    minPerp = Math.min(minPerp, proj);
    maxPerp = Math.max(maxPerp, proj);
  }
  const width = maxPerp - minPerp;
  if (width < 4) return null;

  const elongation = length / width;
  if (elongation < 1.6) return null;

  const widthA = tipWidth(points, endA, axis, perp, length);
  const widthB = tipWidth(points, endB, axis, perp, length);
  const head = widthA <= widthB ? endA : endB;
  const tail = widthA <= widthB ? endB : endA;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const area =
    (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) * 0.6;

  return { head, tail, length, elongation, area };
}

function overlapsCoin(points: Point[], coin: CoinExclusion): boolean {
  let inside = 0;
  for (const p of points) {
    if (Math.hypot(p.x - coin.center.x, p.y - coin.center.y) < coin.radius * 1.1) {
      inside++;
    }
  }
  return inside / points.length > 0.55;
}

function scoreCandidate(
  candidate: AxisEndpoints,
  contourArea: number,
  imageArea: number,
  coin: CoinExclusion | null,
  points: Point[],
): number {
  const areaRatio = contourArea / imageArea;
  if (areaRatio < 0.03 || areaRatio > 0.85) return 0;
  if (coin && overlapsCoin(points, coin)) return 0;

  const elongationScore = Math.min(1, (candidate.elongation - 1.6) / 2.4);
  const sizeScore = Math.min(1, areaRatio / 0.45);
  return elongationScore * 0.55 + sizeScore * 0.45;
}

function detectOnMat(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  src: any,
  width: number,
  height: number,
  coin: CoinExclusion | null,
): { head: Point; tail: Point; confidence: number } | null {
  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const binary = new cv.Mat();
  const kernel = cv.Mat.ones(5, 5, cv.CV_8U);

  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

  const blockSize = Math.max(11, Math.floor(Math.min(width, height) / 40) | 1);
  cv.adaptiveThreshold(
    blurred,
    binary,
    255,
    cv.ADAPTIVE_THRESH_GAUSSIAN_C,
    cv.THRESH_BINARY_INV,
    blockSize,
    4,
  );
  cv.morphologyEx(binary, binary, cv.MORPH_CLOSE, kernel);

  if (coin) {
    cv.circle(
      binary,
      new cv.Point(Math.round(coin.center.x), Math.round(coin.center.y)),
      Math.round(coin.radius * 1.15),
      new cv.Scalar(0),
      -1,
    );
  }

  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(binary, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  const imageArea = width * height;
  let best: { head: Point; tail: Point; confidence: number } | null = null;

  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i);
    const area = cv.contourArea(contour);
    if (area < imageArea * 0.03) continue;

    const points = contourToPoints(contour);
    const endpoints = endpointsFromContour(points);
    if (!endpoints) continue;

    const confidence = scoreCandidate(endpoints, area, imageArea, coin, points);
    if (!best || confidence > best.confidence) {
      best = { head: endpoints.head, tail: endpoints.tail, confidence };
    }
  }

  gray.delete();
  blurred.delete();
  binary.delete();
  kernel.delete();
  contours.delete();
  hierarchy.delete();

  if (!best || best.confidence < 0.2) return null;
  return { ...best, confidence: Math.min(0.99, best.confidence) };
}

function unscaleCoinForProcessing(
  coin: CoinExclusion,
  procWidth: number,
  procHeight: number,
  targetWidth: number,
  targetHeight: number,
): CoinExclusion {
  const sx = procWidth / targetWidth;
  const sy = procHeight / targetHeight;
  return {
    center: { x: coin.center.x * sx, y: coin.center.y * sy },
    radius: coin.radius * sx,
  };
}

export async function detectFishEndpoints(
  image: HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
  coin?: CoinExclusion | null,
): Promise<FishDetectionResult | null> {
  await loadOpenCV();

  const processing = createProcessingCanvas(image);
  if (!processing) return null;

  const { canvas, procWidth, procHeight } = processing;
  const procCoin = coin
    ? unscaleCoinForProcessing(coin, procWidth, procHeight, targetWidth, targetHeight)
    : null;

  const src = cv.imread(canvas);
  const detected = detectOnMat(src, procWidth, procHeight, procCoin);
  src.delete();

  if (!detected) return null;

  const head = scalePointToTarget(
    detected.head.x,
    detected.head.y,
    procWidth,
    procHeight,
    targetWidth,
    targetHeight,
  );
  const tail = scalePointToTarget(
    detected.tail.x,
    detected.tail.y,
    procWidth,
    procHeight,
    targetWidth,
    targetHeight,
  );

  return {
    points: [head, tail],
    confidence: detected.confidence,
  };
}

export function coinExclusionFromReference(
  referencePoints: [Point, Point],
  previewCircle?: { center: Point; radius: number } | null,
): CoinExclusion {
  if (previewCircle) {
    return { center: previewCircle.center, radius: previewCircle.radius };
  }
  const [a, b] = referencePoints;
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    radius: Math.hypot(b.x - a.x, b.y - a.y) / 2,
  };
}
