import { CANVAS_COLORS } from '../colors';
import { PRODUCT_NAME } from '../brand';

export type Point = { x: number; y: number };

/** 100円玉の直径 (cm) */
export const COIN_100_DIAMETER_CM = 2.26;

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function pixelsToCm(pixelLength: number, referencePixels: number, referenceCm: number): number {
  if (referencePixels <= 0) return 0;
  return (pixelLength / referencePixels) * referenceCm;
}

export function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

export function formatLength(cm: number): string {
  return `${cm.toFixed(1)} cm`;
}

export function getCanvasPoint(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): Point {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

export const FLAT_COLORS = CANVAS_COLORS;

export function drawEndpointMarker(
  ctx: CanvasRenderingContext2D,
  point: Point,
  linePartner: Point | null,
  color: string,
  label?: string,
) {
  const tickHalf = 16;
  const lineWidth = 2;

  let perpX = 0;
  let perpY = 1;
  if (linePartner) {
    const len = Math.hypot(linePartner.x - point.x, linePartner.y - point.y);
    if (len > 0) {
      const alongX = (linePartner.x - point.x) / len;
      const alongY = (linePartner.y - point.y) / len;
      perpX = -alongY;
      perpY = alongX;
    }
  }

  ctx.save();
  ctx.lineCap = 'butt';

  const x1 = point.x - perpX * tickHalf;
  const y1 = point.y - perpY * tickHalf;
  const x2 = point.x + perpX * tickHalf;
  const y2 = point.y + perpY * tickHalf;

  ctx.strokeStyle = FLAT_COLORS.white;
  ctx.lineWidth = lineWidth + 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  if (label) {
    const fontSize = 13;
    ctx.font = `700 ${fontSize}px sans-serif`;
    const textW = ctx.measureText(label).width;
    const padX = 6;
    const padY = 4;
    const tagW = textW + padX * 2;
    const tagH = fontSize + padY * 2;
    const tagX = point.x + perpX * (tickHalf + 8);
    const tagY = point.y + perpY * (tickHalf + 8) - tagH / 2;

    ctx.fillStyle = color;
    ctx.fillRect(tagX, tagY, tagW, tagH);
    ctx.fillStyle = FLAT_COLORS.white;
    ctx.fillText(label, tagX + padX, tagY + tagH - padY - 2);
  }
  ctx.restore();
}

export function drawLine(
  ctx: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  color: string,
  dashed = false,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  if (dashed) ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  lengthCm: number,
  dateStr: string,
  canvasWidth: number,
  canvasHeight: number,
) {
  const padding = Math.max(16, canvasWidth * 0.04);
  const fontSize = Math.max(18, canvasWidth * 0.05);
  const lineHeight = fontSize * 1.4;

  const lines = [`体長: ${formatLength(lengthCm)}`, dateStr];
  const boxHeight = lineHeight * lines.length + padding * 2;
  const boxWidth = Math.max(200, canvasWidth * 0.55);

  ctx.save();
  ctx.fillStyle = FLAT_COLORS.overlay;
  ctx.fillRect(padding, canvasHeight - boxHeight - padding, boxWidth, boxHeight);

  ctx.font = `700 ${fontSize}px sans-serif`;
  ctx.fillStyle = FLAT_COLORS.white;
  lines.forEach((line, i) => {
    ctx.fillText(line, padding * 1.5, canvasHeight - boxHeight - padding + padding + lineHeight * (i + 0.75));
  });

  ctx.font = `700 ${fontSize * 0.65}px sans-serif`;
  ctx.globalAlpha = 0.75;
  ctx.fillText(PRODUCT_NAME, padding * 1.5, canvasHeight - padding - 4);
  ctx.restore();
}

export function drawCirclePreview(
  ctx: CanvasRenderingContext2D,
  center: Point,
  radius: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function renderScene(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  canvasWidth: number,
  canvasHeight: number,
  options: {
    referencePoints: Point[];
    fishPoints: Point[];
    showOverlay: boolean;
    lengthCm: number | null;
    dateStr: string;
    previewCircle?: { center: Point; radius: number };
  },
) {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.drawImage(image, 0, 0, canvasWidth, canvasHeight);

  if (options.previewCircle) {
    drawCirclePreview(
      ctx,
      options.previewCircle.center,
      options.previewCircle.radius,
      FLAT_COLORS.coin,
    );
  }

  if (options.referencePoints.length === 2) {
    const [a, b] = options.referencePoints;
    drawLine(ctx, a, b, FLAT_COLORS.coin);
    drawEndpointMarker(ctx, a, b, FLAT_COLORS.coin, '基準1');
    drawEndpointMarker(ctx, b, a, FLAT_COLORS.coin, '基準2');
  } else {
    options.referencePoints.forEach((p, i) => {
      drawEndpointMarker(ctx, p, null, FLAT_COLORS.coin, `基準${i + 1}`);
    });
  }

  if (options.fishPoints.length === 2) {
    const [a, b] = options.fishPoints;
    drawLine(ctx, a, b, FLAT_COLORS.measure);
    drawEndpointMarker(ctx, a, b, FLAT_COLORS.measure, '頭');
    drawEndpointMarker(ctx, b, a, FLAT_COLORS.measure, '尾');
  } else {
    options.fishPoints.forEach((p, i) => {
      const label = i === 0 ? '頭' : '尾';
      drawEndpointMarker(ctx, p, null, FLAT_COLORS.measure, label);
    });
  }

  if (options.showOverlay && options.lengthCm !== null) {
    drawOverlay(ctx, options.lengthCm, options.dateStr, canvasWidth, canvasHeight);
  }
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('画像の読み込みに失敗しました'));
    };
    img.src = url;
  });
}

export function fitImageDimensions(
  imageWidth: number,
  imageHeight: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  const ratio = Math.min(maxWidth / imageWidth, maxHeight / imageHeight, 1);
  return {
    width: Math.round(imageWidth * ratio),
    height: Math.round(imageHeight * ratio),
  };
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}
