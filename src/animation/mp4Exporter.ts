import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { CANVAS_HEIGHT, CANVAS_WIDTH, renderAnimationFrame } from './renderer';
import { TOTAL_DURATION_SEC } from './scenes';

export interface ExportedVideoResult {
  blob: Blob;
  url: string;
  filename: string;
  sizeBytes: number;
}

interface CodecCandidate {
  muxerCodec: 'avc' | 'vp9' | 'av1';
  encoderCodec: string;
}

const CODEC_CANDIDATES: CodecCandidate[] = [
  { muxerCodec: 'avc', encoderCodec: 'avc1.4d002a' },
  { muxerCodec: 'avc', encoderCodec: 'avc1.42001f' },
  { muxerCodec: 'avc', encoderCodec: 'avc1.640028' },
  { muxerCodec: 'vp9', encoderCodec: 'vp09.00.10.08' },
  { muxerCodec: 'av1', encoderCodec: 'av01.0.04M.08' },
];

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function pickSupportedVideoCodec(
  width: number,
  height: number,
  fps: number
): Promise<CodecCandidate | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  for (const candidate of CODEC_CANDIDATES) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: candidate.encoderCodec,
        width,
        height,
        bitrate: 6_000_000,
        framerate: fps,
      });
      if (support.supported) {
        return candidate;
      }
    } catch {
      // Ignore unsupported candidate and continue
    }
  }
  return null;
}

async function exportWithMediaRecorderFallback(
  charImg: HTMLImageElement | null,
  zone7Img: HTMLImageElement | null,
  onProgress: (progress: number) => void
): Promise<ExportedVideoResult> {
  const offCanvas = document.createElement('canvas');
  offCanvas.width = CANVAS_WIDTH;
  offCanvas.height = CANVAS_HEIGHT;
  const ctx = offCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas-Kontext konnte nicht erstellt werden.');
  }

  const mimeCandidates = [
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm',
  ];
  const mimeType =
    mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ??
    'video/webm';

  const stream = offCanvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 5_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Aufnahme fehlgeschlagen.'));
  });

  recorder.start(250);

  const startMs = performance.now();
  const durationMs = TOTAL_DURATION_SEC * 1000;

  while (true) {
    const elapsedMs = performance.now() - startMs;
    const tSec = Math.min(TOTAL_DURATION_SEC, elapsedMs / 1000);
    renderAnimationFrame(ctx, tSec, charImg, zone7Img);
    onProgress(Math.min(0.99, tSec / TOTAL_DURATION_SEC));
    if (elapsedMs >= durationMs) break;
    await new Promise((r) => requestAnimationFrame(r));
  }

  recorder.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());

  const isMp4 = mimeType.includes('mp4');
  const blob = new Blob(chunks, { type: mimeType });
  const url = URL.createObjectURL(blob);
  onProgress(1);
  return {
    blob,
    url,
    filename: isMp4 ? 'bone_31_zone7.mp4' : 'bone_31_zone7.webm',
    sizeBytes: blob.size,
  };
}

export async function renderSequenceToMp4(
  charImg: HTMLImageElement | null,
  zone7Img: HTMLImageElement | null,
  onProgress: (progress: number) => void
): Promise<ExportedVideoResult> {
  const fps = 30;
  const totalFrames = Math.round(TOTAL_DURATION_SEC * fps);
  const codec = await pickSupportedVideoCodec(CANVAS_WIDTH, CANVAS_HEIGHT, fps);

  if (!codec) {
    return exportWithMediaRecorderFallback(charImg, zone7Img, onProgress);
  }

  const offCanvas = document.createElement('canvas');
  offCanvas.width = CANVAS_WIDTH;
  offCanvas.height = CANVAS_HEIGHT;
  const ctx = offCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas-Kontext konnte nicht erstellt werden.');
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: codec.muxerCodec,
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      frameRate: fps,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec: codec.encoderCodec,
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    bitrate: 6_000_000,
    framerate: fps,
  });

  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let frameIdx = 0; frameIdx <= totalFrames; frameIdx++) {
    if (encodeError) {
      throw encodeError;
    }

    const timeSec = Math.min(TOTAL_DURATION_SEC, frameIdx / fps);
    renderAnimationFrame(ctx, timeSec, charImg, zone7Img);

    const timestampUs = frameIdx * frameDurationUs;
    const videoFrame = new VideoFrame(offCanvas, {
      timestamp: timestampUs,
      duration: frameDurationUs,
    });

    try {
      encoder.encode(videoFrame, { keyFrame: frameIdx % 60 === 0 });
    } finally {
      videoFrame.close();
    }

    while (encoder.encodeQueueSize > 8) {
      await yieldFrame();
    }

    if (frameIdx % 4 === 0 || frameIdx === totalFrames) {
      onProgress(Math.min(0.98, frameIdx / totalFrames));
      await yieldFrame();
    }
  }

  await encoder.flush();
  encoder.close();
  if (encodeError) {
    throw encodeError;
  }

  muxer.finalize();
  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  const url = URL.createObjectURL(blob);
  onProgress(1);

  return {
    blob,
    url,
    filename: 'bone_31_zone7.mp4',
    sizeBytes: blob.size,
  };
}
