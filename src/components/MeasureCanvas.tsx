import { useCallback, useEffect, useRef } from 'react';
import type { Point } from '../utils/measure';
import { getCanvasPoint, renderScene } from '../utils/measure';

type Props = {
  image: HTMLImageElement;
  canvasWidth: number;
  canvasHeight: number;
  referencePoints: Point[];
  fishPoints: Point[];
  showOverlay: boolean;
  lengthCm: number | null;
  dateStr: string;
  previewCircle?: { center: Point; radius: number };
  onTap: (point: Point) => void;
  disabled?: boolean;
};

export default function MeasureCanvas({
  image,
  canvasWidth,
  canvasHeight,
  referencePoints,
  fishPoints,
  showOverlay,
  lengthCm,
  dateStr,
  previewCircle,
  onTap,
  disabled = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderScene(ctx, image, canvasWidth, canvasHeight, {
      referencePoints,
      fishPoints,
      showOverlay,
      lengthCm,
      dateStr,
      previewCircle,
    });
  }, [
    image,
    canvasWidth,
    canvasHeight,
    referencePoints,
    fishPoints,
    showOverlay,
    lengthCm,
    dateStr,
    previewCircle,
  ]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const handlePointer = (clientX: number, clientY: number) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    onTap(getCanvasPoint(canvas, clientX, clientY));
  };

  return (
    <div className="canvas-wrap">
      <canvas
        ref={canvasRef}
        width={canvasWidth}
        height={canvasHeight}
        onClick={(e) => handlePointer(e.clientX, e.clientY)}
        onTouchEnd={(e) => {
          e.preventDefault();
          const touch = e.changedTouches[0];
          if (touch) handlePointer(touch.clientX, touch.clientY);
        }}
      />
    </div>
  );
}
