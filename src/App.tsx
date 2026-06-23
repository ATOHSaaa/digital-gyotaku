import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PRODUCT_NAME, productImageFilename } from './brand';
import MeasureCanvas from './components/MeasureCanvas';
import { stepIndex, STEPS, type AppStep } from './types';
import { detect100YenCoin } from './utils/coinDetect';
import {
  coinExclusionFromReference,
  detectFishEndpoints,
} from './utils/fishDetect';
import {
  COIN_100_DIAMETER_CM,
  distance,
  downloadCanvas,
  fitImageDimensions,
  formatDate,
  formatLength,
  loadImageFromFile,
  pixelsToCm,
  renderScene,
  type Point,
} from './utils/measure';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement>(null);

  const [step, setStep] = useState<AppStep>('upload');
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [referencePoints, setReferencePoints] = useState<Point[]>([]);
  const [fishPoints, setFishPoints] = useState<Point[]>([]);
  const [detecting, setDetecting] = useState(false);
  const [detectStatus, setDetectStatus] = useState<string | null>(null);
  const [fishDetecting, setFishDetecting] = useState(false);
  const [fishDetectStatus, setFishDetectStatus] = useState<string | null>(null);
  const [previewCircle, setPreviewCircle] = useState<{ center: Point; radius: number } | null>(null);
  const autoDetectAttempted = useRef(false);
  const autoFishDetectAttempted = useRef(false);
  const detectingRef = useRef(false);
  const fishDetectingRef = useRef(false);

  const referencePixels =
    referencePoints.length === 2 ? distance(referencePoints[0], referencePoints[1]) : 0;

  const fishPixels = fishPoints.length === 2 ? distance(fishPoints[0], fishPoints[1]) : 0;

  const lengthCm =
    referencePixels > 0 && fishPixels > 0
      ? pixelsToCm(fishPixels, referencePixels, COIN_100_DIAMETER_CM)
      : null;

  const dateStr = useMemo(() => formatDate(new Date()), []);

  const currentStepIndex = stepIndex(step);

  const runCoinDetection = useCallback(async (manual = false) => {
    if (!image || canvasSize.width === 0 || detectingRef.current) return;

    detectingRef.current = true;
    setDetecting(true);
    setDetectStatus(manual ? '100円玉を検出中…' : '100円玉を自動検出中…（初回はライブラリ読込あり）');

    try {
      const result = await detect100YenCoin(image, canvasSize.width, canvasSize.height);
      if (result) {
        setReferencePoints(result.points);
        setPreviewCircle({ center: result.center, radius: result.radius });
        setDetectStatus(
          `100円玉を検出しました（信頼度 ${Math.round(result.confidence * 100)}%）。位置がずれていれば手動で調整できます。`,
        );
      } else {
        setReferencePoints([]);
        setPreviewCircle(null);
        setDetectStatus('100円玉を検出できませんでした。左右の端を手動でタップしてください。');
      }
    } catch {
      setDetectStatus('自動検出に失敗しました。100円玉の左右の端を手動でタップしてください。');
    } finally {
      detectingRef.current = false;
      setDetecting(false);
    }
  }, [image, canvasSize.width, canvasSize.height]);

  useEffect(() => {
    if (step !== 'calibrate' || !image || canvasSize.width === 0) return;
    if (autoDetectAttempted.current) return;
    autoDetectAttempted.current = true;
    void runCoinDetection(false);
  }, [step, image, canvasSize.width, runCoinDetection]);

  const runFishDetection = useCallback(async (manual = false) => {
    if (!image || canvasSize.width === 0 || referencePoints.length < 2 || fishDetectingRef.current) {
      return;
    }

    fishDetectingRef.current = true;
    setFishDetecting(true);
    setFishDetectStatus(manual ? '魚を検出中…' : '魚の頭と尾を自動検出中…');

    try {
      const coin = coinExclusionFromReference(
        referencePoints as [Point, Point],
        previewCircle,
      );
      const result = await detectFishEndpoints(
        image,
        canvasSize.width,
        canvasSize.height,
        coin,
      );
      if (result) {
        setFishPoints(result.points);
        setFishDetectStatus(
          `魚を検出しました（信頼度 ${Math.round(result.confidence * 100)}%）。頭と尾が逆の場合は手動で調整できます。`,
        );
      } else {
        setFishPoints([]);
        setFishDetectStatus('魚を検出できませんでした。頭と尾を手動でタップしてください。');
      }
    } catch {
      setFishDetectStatus('自動検出に失敗しました。頭と尾を手動でタップしてください。');
    } finally {
      fishDetectingRef.current = false;
      setFishDetecting(false);
    }
  }, [image, canvasSize.width, canvasSize.height, referencePoints, previewCircle]);

  useEffect(() => {
    if (step !== 'measure' || !image || canvasSize.width === 0 || referencePoints.length < 2) return;
    if (autoFishDetectAttempted.current) return;
    autoFishDetectAttempted.current = true;
    void runFishDetection(false);
  }, [step, image, canvasSize.width, referencePoints.length, runFishDetection]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const img = await loadImageFromFile(file);
      const maxWidth = Math.min(window.innerWidth - 32, 480);
      const maxHeight = window.innerHeight * 0.55;
      const size = fitImageDimensions(img.naturalWidth, img.naturalHeight, maxWidth, maxHeight);
      setImage(img);
      setCanvasSize(size);
      setReferencePoints([]);
      setFishPoints([]);
      setPreviewCircle(null);
      setDetectStatus(null);
      setFishDetectStatus(null);
      autoDetectAttempted.current = false;
      autoFishDetectAttempted.current = false;
      setStep('calibrate');
    } catch {
      alert('画像の読み込みに失敗しました');
    }
  };

  const handleCanvasTap = (point: Point) => {
    if (step === 'calibrate') {
      if (referencePoints.length >= 2) return;
      setPreviewCircle(null);
      setDetectStatus(null);
      setReferencePoints((prev) => [...prev, point]);
    } else if (step === 'measure') {
      if (fishPoints.length >= 2) return;
      setFishDetectStatus(null);
      setFishPoints((prev) => [...prev, point]);
    }
  };

  const resetAll = () => {
    setStep('upload');
    setImage(null);
    setReferencePoints([]);
    setFishPoints([]);
    setPreviewCircle(null);
    setDetectStatus(null);
    setFishDetectStatus(null);
    autoDetectAttempted.current = false;
    autoFishDetectAttempted.current = false;
  };

  const resetPoints = () => {
    if (step === 'calibrate') {
      setReferencePoints([]);
      setPreviewCircle(null);
      setDetectStatus(null);
    }
    if (step === 'measure') {
      setFishPoints([]);
      setFishDetectStatus(null);
    }
  };

  const goToMeasure = () => {
    if (referencePoints.length < 2) return;
    setFishPoints([]);
    setFishDetectStatus(null);
    autoFishDetectAttempted.current = false;
    setStep('measure');
  };

  const goToResult = () => {
    if (lengthCm === null) return;
    setStep('result');
  };

  const handleDownload = () => {
    if (!image || lengthCm === null) return;
    const canvas = exportCanvasRef.current;
    if (!canvas) return;

    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderScene(ctx, image, image.naturalWidth, image.naturalHeight, {
      referencePoints: referencePoints.map((p) => scalePoint(p, canvasSize, image.naturalWidth, image.naturalHeight)),
      fishPoints: fishPoints.map((p) => scalePoint(p, canvasSize, image.naturalWidth, image.naturalHeight)),
      showOverlay: true,
      lengthCm,
      dateStr,
    });

    downloadCanvas(canvas, productImageFilename(dateStr));
  };

  return (
    <div className="app">
      <header className="header">
        <h1>{PRODUCT_NAME}</h1>
        <p>100円玉を基準に、写真から体長を計測</p>
      </header>

      <nav className="step-nav" aria-label="進捗">
        {STEPS.map((s, i) => (
          <div
            key={s.id}
            className={`step-item ${i < currentStepIndex ? 'done' : ''} ${i === currentStepIndex ? 'active' : ''}`}
          >
            <span className="step-num">{i + 1}</span>
            <span className="step-label">{s.label}</span>
          </div>
        ))}
      </nav>

      {step === 'upload' && (
        <div className="panel panel--upload">
          <div className="card card--upload">
            <h2>写真を選ぶ</h2>
            <p>
              魚と<strong>100円玉</strong>を同じ平面に並べて撮影してください。
              100円玉は直径 {COIN_100_DIAMETER_CM} cm として計測します。
            </p>
            <label className="upload-field">
              <input
                ref={fileInputRef}
                className="file-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <span className="upload-field-content">
                <span className="upload-field-label">カメラ / ギャラリー</span>
                <span className="upload-field-hint">タップして写真を選択</span>
              </span>
            </label>
          </div>
          <div className="empty-state">
            <ul className="tip-list">
              <li>魚の横に100円玉を置く</li>
              <li>100円玉がはっきり写るよう真上から撮影</li>
            </ul>
          </div>
        </div>
      )}

      {step === 'calibrate' && image && (
        <>
          <div className="panel">
            <div className="card">
              <h2>100円玉を設定</h2>
              <p>
                自動検出を試みます。うまくいかない場合は100円玉の左右の端をタップしてください。
              </p>
              <button
                className="btn btn-secondary detect-btn"
                onClick={() => void runCoinDetection(true)}
                disabled={detecting}
              >
                {detecting ? '検出中…' : '100円玉を再検出'}
              </button>
            </div>
          </div>

          {detectStatus && (
            <div className={`detect-status ${referencePoints.length === 2 ? 'success' : 'info'}`}>
              {detectStatus}
            </div>
          )}

          <div className="instruction calibration">
            {detecting && '画像から100円玉の円を探しています…'}
            {!detecting && referencePoints.length === 0 && '① 100円玉の左端をタップ（1点目）'}
            {!detecting && referencePoints.length === 1 && '② 100円玉の右端をタップ（2点目）'}
            {!detecting && referencePoints.length === 2 && (
              <>
                100円玉の設定完了（{formatLength(COIN_100_DIAMETER_CM)} = {Math.round(referencePixels)} px）
              </>
            )}
          </div>

          <MeasureCanvas
            image={image}
            canvasWidth={canvasSize.width}
            canvasHeight={canvasSize.height}
            referencePoints={referencePoints}
            fishPoints={[]}
            showOverlay={false}
            lengthCm={null}
            dateStr={dateStr}
            previewCircle={previewCircle ?? undefined}
            onTap={handleCanvasTap}
          />

          <div className="actions">
            <div className="actions-row">
              <button className="btn btn-outline" onClick={resetPoints} disabled={referencePoints.length === 0 || detecting}>
                やり直し
              </button>
              <button
                className="btn btn-primary"
                onClick={goToMeasure}
                disabled={referencePoints.length < 2 || detecting}
              >
                次へ：魚を計測
              </button>
            </div>
            <button className="btn btn-secondary" onClick={resetAll}>
              写真を選び直す
            </button>
          </div>
        </>
      )}

      {step === 'measure' && image && (
        <>
          <div className="panel">
            <div className="card">
              <h2>魚を計測</h2>
              <p>
                細長い輪郭から頭と尾を自動検出します。うまくいかない場合は手動でタップしてください。
              </p>
              <button
                className="btn btn-secondary detect-btn"
                onClick={() => void runFishDetection(true)}
                disabled={fishDetecting}
              >
                {fishDetecting ? '検出中…' : '魚を再検出'}
              </button>
            </div>
          </div>

          {fishDetectStatus && (
            <div className={`detect-status ${fishPoints.length === 2 ? 'success' : 'measure-info'}`}>
              {fishDetectStatus}
            </div>
          )}

          <div className="instruction">
            {fishDetecting && '画像から魚の輪郭を探しています…'}
            {!fishDetecting && fishPoints.length === 0 && '① 魚の頭（吻先）をタップ'}
            {!fishDetecting && fishPoints.length === 1 && '② 魚の尾（尾叉）をタップ'}
            {!fishDetecting && fishPoints.length === 2 && lengthCm !== null && (
              <>
                計測完了
                <div className="result-badge">{formatLength(lengthCm)}</div>
              </>
            )}
          </div>

          <MeasureCanvas
            image={image}
            canvasWidth={canvasSize.width}
            canvasHeight={canvasSize.height}
            referencePoints={referencePoints}
            fishPoints={fishPoints}
            showOverlay={false}
            lengthCm={lengthCm}
            dateStr={dateStr}
            onTap={handleCanvasTap}
          />

          <div className="actions">
            <div className="actions-row">
              <button className="btn btn-outline" onClick={resetPoints} disabled={fishPoints.length === 0 || fishDetecting}>
                やり直し
              </button>
              <button className="btn btn-primary" onClick={goToResult} disabled={lengthCm === null || fishDetecting}>
                魚拓を作成
              </button>
            </div>
            <button className="btn btn-secondary" onClick={() => setStep('calibrate')}>
              100円玉の設定に戻る
            </button>
          </div>
        </>
      )}

      {step === 'result' && image && lengthCm !== null && (
        <>
          <div className="instruction">
            計測画像が完成しました
            <div className="result-badge">{formatLength(lengthCm)}</div>
          </div>

          <MeasureCanvas
            image={image}
            canvasWidth={canvasSize.width}
            canvasHeight={canvasSize.height}
            referencePoints={referencePoints}
            fishPoints={fishPoints}
            showOverlay
            lengthCm={lengthCm}
            dateStr={dateStr}
            onTap={() => {}}
            disabled
          />

          <div className="actions">
            <button className="btn btn-primary" onClick={handleDownload}>
              画像をダウンロード
            </button>
            <button className="btn btn-secondary" onClick={() => setStep('measure')}>
              計測を修正
            </button>
            <button className="btn btn-outline" onClick={resetAll}>
              新しい写真で計測
            </button>
          </div>
        </>
      )}

      <canvas ref={exportCanvasRef} style={{ display: 'none' }} aria-hidden />
    </div>
  );
}

function scalePoint(
  point: Point,
  displaySize: { width: number; height: number },
  fullWidth: number,
  fullHeight: number,
): Point {
  return {
    x: (point.x / displaySize.width) * fullWidth,
    y: (point.y / displaySize.height) * fullHeight,
  };
}
