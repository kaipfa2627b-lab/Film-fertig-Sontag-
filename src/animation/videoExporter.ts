import { renderAnimationFrame } from './renderer';
import { TOTAL_DURATION_SEC } from './scenes';
import { SoundEngine } from './soundEngine';

export interface ExportCallbacks {
  onProgress: (percent: number, timeSec: number) => void;
  onComplete: (blobUrl: string, filename: string) => void;
  onError: (message: string) => void;
}

function selectMimeType(): { mimeType: string; ext: string } {
  const candidates = [
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
    { mimeType: 'video/mp4', ext: 'mp4' },
  ];
  for (const item of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(item.mimeType)) {
      return item;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export function exportAnimatedVideo(
  canvas: HTMLCanvasElement,
  charImg: HTMLImageElement | null,
  soundEngine: SoundEngine,
  callbacks: ExportCallbacks
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof MediaRecorder === 'undefined') {
    callbacks.onError('Video-Export wird in diesem Browser leider nicht unterstützt.');
    return () => {};
  }

  let cancelled = false;
  let rafId = 0;

  const { mimeType, ext } = selectMimeType();
  const canvasStream = canvas.captureStream(30);
  const audioStream = soundEngine.getExportAudioStream();

  const tracks = [...canvasStream.getVideoTracks()];
  if (audioStream) {
    tracks.push(...audioStream.getAudioTracks());
  }
  const combinedStream = new MediaStream(tracks);

  const recorderOptions: MediaRecorderOptions = mimeType
    ? { mimeType, videoBitsPerSecond: 6_000_000 }
    : { videoBitsPerSecond: 6_000_000 };

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(combinedStream, recorderOptions);
  } catch {
    callbacks.onError('Der Video-Recorder konnte nicht initialisiert werden.');
    return () => {};
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  recorder.onerror = () => {
    if (!cancelled) {
      callbacks.onError('Beim Aufzeichnen des Videos ist ein Fehler aufgetreten.');
    }
  };

  recorder.onstop = () => {
    soundEngine.stopAll();
    if (cancelled) return;
    const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
    const url = URL.createObjectURL(blob);
    const filename = `SHANKZZ_Graffiti_POV.${ext}`;

    // Trigger direct download
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    callbacks.onComplete(url, filename);
  };

  // Start clean from 0.0s
  soundEngine.reset(0);
  renderAnimationFrame(ctx, 0, charImg);
  recorder.start(250);

  const startMs = performance.now();

  const tick = (nowMs: number) => {
    if (cancelled) return;
    const elapsedSec = (nowMs - startMs) / 1000;
    const clampedSec = Math.min(elapsedSec, TOTAL_DURATION_SEC);

    renderAnimationFrame(ctx, clampedSec, charImg);
    soundEngine.update(clampedSec, true);

    const pct = Math.min(100, Math.round((clampedSec / TOTAL_DURATION_SEC) * 100));
    callbacks.onProgress(pct, clampedSec);

    if (elapsedSec < TOTAL_DURATION_SEC) {
      rafId = requestAnimationFrame(tick);
    } else {
      soundEngine.stopAll();
      if (recorder.state === 'recording') {
        recorder.stop();
      }
    }
  };

  rafId = requestAnimationFrame(tick);

  return () => {
    cancelled = true;
    cancelAnimationFrame(rafId);
    soundEngine.stopAll();
    if (recorder.state === 'recording') {
      recorder.stop();
    }
  };
}
