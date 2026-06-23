declare global {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, no-var
  var cv: any;
}

export {};

const OPENCV_URL = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0/dist/opencv.js';
export const DETECT_MAX_DIM = 960;

let openCvLoadPromise: Promise<void> | null = null;

export function loadOpenCV(): Promise<void> {
  if (openCvLoadPromise) return openCvLoadPromise;

  if (typeof cv !== 'undefined' && cv.Mat) {
    openCvLoadPromise = Promise.resolve();
    return openCvLoadPromise;
  }

  openCvLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = OPENCV_URL;
    script.async = true;
    script.onload = () => {
      const wait = () => {
        if (typeof cv !== 'undefined' && cv.Mat) {
          resolve();
          return;
        }
        if (typeof cv !== 'undefined' && cv.onRuntimeInitialized) {
          cv.onRuntimeInitialized = () => resolve();
          return;
        }
        setTimeout(wait, 30);
      };
      wait();
    };
    script.onerror = () => reject(new Error('OpenCV の読み込みに失敗しました'));
    document.head.appendChild(script);
  });

  return openCvLoadPromise;
}

export type ProcessingCanvas = {
  canvas: HTMLCanvasElement;
  procWidth: number;
  procHeight: number;
};

export function createProcessingCanvas(image: HTMLImageElement): ProcessingCanvas | null {
  const scale = Math.min(1, DETECT_MAX_DIM / Math.max(image.naturalWidth, image.naturalHeight));
  const procWidth = Math.round(image.naturalWidth * scale);
  const procHeight = Math.round(image.naturalHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = procWidth;
  canvas.height = procHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(image, 0, 0, procWidth, procHeight);
  return { canvas, procWidth, procHeight };
}

export function scalePointToTarget(
  x: number,
  y: number,
  procWidth: number,
  procHeight: number,
  targetWidth: number,
  targetHeight: number,
): { x: number; y: number } {
  return {
    x: (x / procWidth) * targetWidth,
    y: (y / procHeight) * targetHeight,
  };
}
