import { useMemo, useRef, useState } from 'react';
import MeasureCanvas from './components/MeasureCanvas';
import { stepIndex, STEPS, type AppStep } from './types';
import {
  distance,
  downloadCanvas,
  fitImageDimensions,
  formatDate,
  formatLength,
  loadImageFromFile,
  pixelsToCm,
  REFERENCE_PRESETS,
  renderScene,
  type Point,
} from './utils/measure';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement>(null);

  const [step, setStep] = useState<AppStep>('upload');
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [presetId, setPresetId] = useState('coin-100');
  const [customLengthCm, setCustomLengthCm] = useState('5.0');
  const [referencePoints, setReferencePoints] = useState<Point[]>([]);
  const [fishPoints, setFishPoints] = useState<Point[]>([]);

  const preset = REFERENCE_PRESETS.find((p) => p.id === presetId)!;
  const referenceCm =
    presetId === 'custom' ? parseFloat(customLengthCm) || 0 : preset.lengthCm;

  const referencePixels =
    referencePoints.length === 2 ? distance(referencePoints[0], referencePoints[1]) : 0;

  const fishPixels = fishPoints.length === 2 ? distance(fishPoints[0], fishPoints[1]) : 0;

  const lengthCm =
    referencePixels > 0 && fishPixels > 0
      ? pixelsToCm(fishPixels, referencePixels, referenceCm)
      : null;

  const dateStr = useMemo(() => formatDate(new Date()), []);

  const currentStepIndex = stepIndex(step);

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
      setStep('calibrate');
    } catch {
      alert('画像の読み込みに失敗しました');
    }
  };

  const handleCanvasTap = (point: Point) => {
    if (step === 'calibrate') {
      if (referencePoints.length >= 2) return;
      setReferencePoints((prev) => [...prev, point]);
    } else if (step === 'measure') {
      if (fishPoints.length >= 2) return;
      setFishPoints((prev) => [...prev, point]);
    }
  };

  const resetAll = () => {
    setStep('upload');
    setImage(null);
    setReferencePoints([]);
    setFishPoints([]);
  };

  const resetPoints = () => {
    if (step === 'calibrate') setReferencePoints([]);
    if (step === 'measure') setFishPoints([]);
  };

  const goToMeasure = () => {
    if (referencePoints.length < 2 || referenceCm <= 0) return;
    setFishPoints([]);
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

    downloadCanvas(canvas, `gyotaku_${dateStr.replace(/\//g, '')}.png`);
  };

  return (
    <div className="app">
      <header className="header">
        <h1>デジタル魚拓・メジャー</h1>
        <p>基準物と一緒に撮影した写真から体長を計測</p>
      </header>

      <div className="step-bar">
        {STEPS.map((s, i) => (
          <div
            key={s.id}
            className={`step-dot ${i < currentStepIndex ? 'done' : ''} ${i === currentStepIndex ? 'active' : ''}`}
            title={s.label}
          />
        ))}
      </div>

      {step === 'upload' && (
        <div className="panel">
          <div className="card">
            <h2>写真を選ぶ</h2>
            <p>
              魚と基準物（100円玉・ペットボトルキャップなど）を
              <strong>同じ平面</strong>に並べて撮影してください。
            </p>
            <div className="upload-area">
              <input
                ref={fileInputRef}
                className="file-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <button className="btn btn-primary" onClick={() => fileInputRef.current?.click()}>
                📷 カメラ / ギャラリー
              </button>
            </div>
          </div>
          <div className="empty-state">
            <div className="icon">🐟</div>
            <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>
              撮影のコツ: 魚と基準物を真上から、できるだけ水平に
            </p>
          </div>
        </div>
      )}

      {step === 'calibrate' && image && (
        <>
          <div className="panel">
            <div className="card">
              <div className="field">
                <label htmlFor="preset">基準物</label>
                <select
                  id="preset"
                  value={presetId}
                  onChange={(e) => {
                    setPresetId(e.target.value);
                    setReferencePoints([]);
                  }}
                >
                  {REFERENCE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                      {p.lengthCm > 0 ? ` (${p.lengthCm} cm)` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {presetId === 'custom' && (
                <div className="field">
                  <label htmlFor="custom-length">基準物の長さ (cm)</label>
                  <input
                    id="custom-length"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0.1"
                    value={customLengthCm}
                    onChange={(e) => setCustomLengthCm(e.target.value)}
                  />
                </div>
              )}
            </div>
          </div>

          <div className={`instruction calibration`}>
            {referencePoints.length === 0 && `① ${preset.hint}（1点目）`}
            {referencePoints.length === 1 && `② もう一方の端をタップ（2点目）`}
            {referencePoints.length === 2 && (
              <>
                基準設定完了（{formatLength(referenceCm)} = {Math.round(referencePixels)} px）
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
            onTap={handleCanvasTap}
          />

          <div className="actions">
            <div className="actions-row">
              <button className="btn btn-outline" onClick={resetPoints} disabled={referencePoints.length === 0}>
                やり直し
              </button>
              <button
                className="btn btn-primary"
                onClick={goToMeasure}
                disabled={referencePoints.length < 2 || referenceCm <= 0}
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
          <div className="instruction">
            {fishPoints.length === 0 && '① 魚の頭（吻先）をタップ'}
            {fishPoints.length === 1 && '② 魚の尾（尾叉）をタップ'}
            {fishPoints.length === 2 && lengthCm !== null && (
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
              <button className="btn btn-outline" onClick={resetPoints} disabled={fishPoints.length === 0}>
                やり直し
              </button>
              <button className="btn btn-primary" onClick={goToResult} disabled={lengthCm === null}>
                魚拓を作成
              </button>
            </div>
            <button className="btn btn-secondary" onClick={() => setStep('calibrate')}>
              基準設定に戻る
            </button>
          </div>
        </>
      )}

      {step === 'result' && image && lengthCm !== null && (
        <>
          <div className="instruction">
            デジタル魚拓が完成しました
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
              📥 画像をダウンロード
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
