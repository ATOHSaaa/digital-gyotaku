export type Point = { x: number; y: number };

export type ReferencePreset = {
  id: string;
  label: string;
  lengthCm: number;
  hint: string;
};

export const REFERENCE_PRESETS: ReferencePreset[] = [
  {
    id: 'coin-100',
    label: '100円玉（直径）',
    lengthCm: 2.26,
    hint: '100円玉の左右端をタップ',
  },
  {
    id: 'cap',
    label: 'ペットボトルキャップ（直径）',
    lengthCm: 2.8,
    hint: 'キャップの左右端をタップ',
  },
  {
    id: 'custom',
    label: 'カスタム',
    lengthCm: 0,
    hint: '基準物の両端をタップ',
  },
];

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

export function drawMarker(
  ctx: CanvasRenderingContext2D,
  point: Point,
  color: string,
  label?: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(point.x, point.y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (label) {
    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeText(label, point.x + 12, point.y - 12);
    ctx.fillText(label, point.x + 12, point.y - 12);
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
  ctx.lineWidth = 3;
  if (dashed) ctx.setLineDash([8, 6]);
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
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.fillRect(padding, canvasHeight - boxHeight - padding, boxWidth, boxHeight);

  ctx.font = `bold ${fontSize}px sans-serif`;
  ctx.fillStyle = '#ffffff';
  lines.forEach((line, i) => {
    ctx.fillText(line, padding * 1.5, canvasHeight - boxHeight - padding + padding + lineHeight * (i + 0.75));
  });

  ctx.font = `bold ${fontSize * 0.7}px sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('Digital Gyotaku', padding * 1.5, canvasHeight - padding - 4);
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
  },
) {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.drawImage(image, 0, 0, canvasWidth, canvasHeight);

  if (options.referencePoints.length === 2) {
    drawLine(ctx, options.referencePoints[0], options.referencePoints[1], '#fbbf24');
    drawMarker(ctx, options.referencePoints[0], '#fbbf24', '基準1');
    drawMarker(ctx, options.referencePoints[1], '#fbbf24', '基準2');
  } else {
    options.referencePoints.forEach((p, i) => {
      drawMarker(ctx, p, '#fbbf24', `基準${i + 1}`);
    });
  }

  if (options.fishPoints.length === 2) {
    drawLine(ctx, options.fishPoints[0], options.fishPoints[1], '#38bdf8');
    drawMarker(ctx, options.fishPoints[0], '#38bdf8', '頭');
    drawMarker(ctx, options.fishPoints[1], '#38bdf8', '尾');
  } else {
    options.fishPoints.forEach((p, i) => {
      const label = i === 0 ? '頭' : '尾';
      drawMarker(ctx, p, '#38bdf8', label);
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
