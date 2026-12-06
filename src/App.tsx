import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { ExportedVideoResult, renderSequenceToMp4 } from './animation/mp4Exporter';
import { CANVAS_HEIGHT, CANVAS_WIDTH, renderAnimationFrame } from './animation/renderer';
import { TOTAL_DURATION_SEC } from './animation/scenes';
import { SoundEngine } from './animation/soundEngine';

const CHARACTER_ASSET_URL = '/assets/aistudio/image_3a73c0c4.png';
const ZONE7_ASSET_URL = '/assets/aistudio/image_6bc02c28.png';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const charImgRef = useRef<HTMLImageElement | null>(null);
  const zone7ImgRef = useRef<HTMLImageElement | null>(null);
  const soundEngineRef = useRef<SoundEngine | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [hasEnded, setHasEnded] = useState(false);
  const [charLoaded, setCharLoaded] = useState(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'encoding' | 'ready' | 'error'>('idle');
  const [exportProgress, setExportProgress] = useState(0);
  const [exportedVideo, setExportedVideo] = useState<ExportedVideoResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const currentTimeRef = useRef(0);
  const isPlayingRef = useRef(true);
  const encodingLockRef = useRef(false);
  const exportedVideoRef = useRef<ExportedVideoResult | null>(null);

  if (!soundEngineRef.current) {
    soundEngineRef.current = new SoundEngine();
    soundEngineRef.current.setMuted(true);
  }

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      if (exportedVideoRef.current) {
        URL.revokeObjectURL(exportedVideoRef.current.url);
      }
    };
  }, []);

  const triggerDownload = useCallback((result: ExportedVideoResult) => {
    const link = document.createElement('a');
    link.href = result.url;
    link.download = result.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const startMp4Export = useCallback(
    async (autoDownload: boolean) => {
      if (encodingLockRef.current) return;
      if (exportedVideoRef.current) {
        if (autoDownload) triggerDownload(exportedVideoRef.current);
        return;
      }

      encodingLockRef.current = true;
      setExportStatus('encoding');
      setExportProgress(0);
      setExportError(null);

      try {
        const result = await renderSequenceToMp4(
          charImgRef.current,
          zone7ImgRef.current,
          (p) => setExportProgress(p)
        );
        exportedVideoRef.current = result;
        setExportedVideo(result);
        setExportStatus('ready');
        if (autoDownload) {
          triggerDownload(result);
        }
      } catch (err) {
        setExportStatus('error');
        setExportError(err instanceof Error ? err.message : 'MP4-Export fehlgeschlagen');
      } finally {
        encodingLockRef.current = false;
      }
    },
    [triggerDownload]
  );

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = CHARACTER_ASSET_URL;
    img.onload = () => {
      charImgRef.current = img;
      setCharLoaded(true);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderAnimationFrame(ctx, currentTimeRef.current, img, zone7ImgRef.current);
      }
    };

    const zImg = new Image();
    zImg.crossOrigin = 'anonymous';
    zImg.src = ZONE7_ASSET_URL;
    zImg.onload = () => {
      zone7ImgRef.current = zImg;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderAnimationFrame(ctx, currentTimeRef.current, charImgRef.current, zImg);
      }
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;

      let nextTime = currentTimeRef.current;
      if (isPlayingRef.current) {
        nextTime += dt;
        if (nextTime >= TOTAL_DURATION_SEC) {
          nextTime = TOTAL_DURATION_SEC;
          currentTimeRef.current = TOTAL_DURATION_SEC;
          isPlayingRef.current = false;
          setIsPlaying(false);
          setHasEnded(true);
          void startMp4Export(true);
        } else {
          currentTimeRef.current = nextTime;
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderAnimationFrame(ctx, nextTime, charImgRef.current, zone7ImgRef.current);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      soundEngineRef.current?.stopAll();
    };
  }, [charLoaded, startMp4Export]);

  const handleReplay = useCallback(() => {
    currentTimeRef.current = 0;
    setHasEnded(false);
    isPlayingRef.current = true;
    setIsPlaying(true);
  }, []);

  const togglePlay = useCallback(() => {
    if (currentTimeRef.current >= TOTAL_DURATION_SEC) {
      handleReplay();
      return;
    }
    const next = !isPlayingRef.current;
    isPlayingRef.current = next;
    setIsPlaying(next);
  }, [handleReplay]);

  const formattedSizeMb = exportedVideo
    ? `${(exportedVideo.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
    : null;

  return (
    <div className="min-h-screen w-full bg-[#050505] flex items-center justify-center">
      <div className="relative w-full max-w-[1280px] aspect-video bg-[#090B10] overflow-hidden">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onClick={togglePlay}
          aria-label="BONE animiertes Video"
          className="w-full h-full block cursor-pointer"
        />

        {/* Subtle corner MP4 export trigger during playback */}
        {!hasEnded && (
          <button
            type="button"
            onClick={() => void startMp4Export(true)}
            disabled={exportStatus === 'encoding'}
            className="absolute top-3.5 right-3.5 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/45 hover:bg-black/70 border border-white/15 text-xs font-medium text-slate-200 backdrop-blur-sm opacity-45 hover:opacity-100 transition-opacity whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {exportStatus === 'encoding'
                ? `MP4 ${Math.round(exportProgress * 100)}%`
                : 'MP4'}
            </span>
          </button>
        )}

        {/* Clean MP4 download & replay overlay at the end of the sequence */}
        {hasEnded && (
          <div className="absolute bottom-[68px] left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-950/75 border border-white/15 backdrop-blur-md shadow-2xl">
            {exportStatus === 'encoding' && (
              <span className="text-xs font-medium text-slate-200 tabular-nums whitespace-nowrap shrink-0">
                MP4 wird erstellt · {Math.round(exportProgress * 100)}%
              </span>
            )}

            {exportStatus === 'ready' && exportedVideo && (
              <a
                href={exportedVideo.url}
                download={exportedVideo.filename}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>MP4 herunterladen{formattedSizeMb ? ` (${formattedSizeMb})` : ''}</span>
              </a>
            )}

            {exportStatus === 'error' && (
              <button
                type="button"
                onClick={() => void startMp4Export(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={exportError ?? undefined}
              >
                <Download className="w-3.5 h-3.5" />
                <span>MP4 erneut erstellen</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleReplay}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Nochmal abspielen</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
