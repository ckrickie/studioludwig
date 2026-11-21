/* Bakes the edited clip in the browser: the chosen stretch of the source, frame by frame, and for
   "back and forth" the same frames once more in reverse. Browsers cannot play video backwards
   smoothly, so the reversal is done here once; visitors then only play a plain loop.
   Encodes H.264 into MP4 where the browser can (plays everywhere), otherwise VP9/VP8 into WebM. */

import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from './vendor/mp4-muxer.js';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from './vendor/webm-muxer.js';

const FPS = 30;
const MAX_W = 1280;
const BITRATE = 2_500_000;
export const MAX_BOUNCE_S = 30;      // reversed frames are held in memory while baking

export const canBake = () => typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';

async function pickCodec(width, height) {
  const options = [
    { codec: 'avc1.4d0028', mux: 'mp4', extra: { avc: { format: 'avc' } } },
    { codec: 'avc1.42001f', mux: 'mp4', extra: { avc: { format: 'avc' } } },
    { codec: 'vp09.00.10.08', mux: 'webm', track: 'V_VP9' },
    { codec: 'vp8', mux: 'webm', track: 'V_VP8' }
  ];
  for (const o of options) {
    const config = { codec: o.codec, width, height, bitrate: BITRATE, framerate: FPS, ...(o.extra || {}) };
    try {
      const { supported } = await VideoEncoder.isConfigSupported(config);
      if (supported) return { ...o, config };
    } catch { /* try the next one */ }
  }
  throw new Error('This browser cannot encode video. Please use a current Chrome, Edge or Safari.');
}

function seek(video, t) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The source video stopped responding while baking.')), 8000);
    video.addEventListener('seeked', () => { clearTimeout(timer); resolve(); }, { once: true });
    video.currentTime = t;
  });
}

function loadVideo(src) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.className = 'r-decoder';
    v.addEventListener('loadeddata', () => resolve(v), { once: true });
    v.addEventListener('error', () => reject(new Error('The source video could not be read.')), { once: true });
    v.src = src;
    document.body.append(v);         // some browsers only decode videos that are in the page
  });
}

/**
 * @param {{src: string, start: number, end: number, mode: 'loop'|'bounce', onProgress: (f:number)=>void, signal: AbortSignal}} o
 * @returns {Promise<{blob: Blob, type: string}>}
 */
export async function bake({ src, start, end, mode, onProgress, signal }) {
  if (!canBake()) throw new Error('This browser cannot bake video. Please use a current Chrome, Edge or Safari.');
  const video = await loadVideo(src);
  try {
    const sw = video.videoWidth, sh = video.videoHeight;
    const scale = Math.min(1, MAX_W / sw);
    const width = Math.max(2, Math.round(sw * scale / 2) * 2), height = Math.max(2, Math.round(sh * scale / 2) * 2);
    const span = end - start;
    if (mode === 'bounce' && span > MAX_BOUNCE_S) throw new Error(`Back and forth works on up to ${MAX_BOUNCE_S} seconds. Shorten the stretch.`);
    const n = Math.max(2, Math.round(span * FPS));
    const back = mode === 'bounce' ? n - 2 : 0;
    const total = n + back;

    const pick = await pickCodec(width, height);
    const muxer = pick.mux === 'mp4'
      ? new Mp4Muxer({ target: new Mp4Target(), video: { codec: 'avc', width, height }, fastStart: 'in-memory' })
      : new WebmMuxer({ target: new WebmTarget(), video: { codec: pick.track, width, height, frameRate: FPS } });
    let failure = null;
    const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failure = e; } });
    encoder.configure(pick.config);

    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    const kept = [];
    let k = 0;
    const encode = async () => {
      if (failure) throw failure;
      while (encoder.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 4));
      const frame = new VideoFrame(canvas, { timestamp: Math.round(k * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(frame, { keyFrame: k % (FPS * 2) === 0 });
      frame.close();
      k++;
      onProgress && onProgress(k / total);
    };

    for (let i = 0; i < n; i++) {
      if (signal && signal.aborted) throw new Error('Stopped.');
      await seek(video, Math.min(start + (i + 0.5) / FPS, end - 0.001));   // middle of the frame, never its edge
      ctx.drawImage(video, 0, 0, width, height);
      // kept compressed (WebP), not as raw bitmaps: 30 s of raw 720p frames would need gigabytes
      if (back && i > 0 && i < n - 1) kept.push(await new Promise(r => canvas.toBlob(r, 'image/webp', 0.92)));
      await encode();
    }
    for (let i = kept.length - 1; i >= 0; i--) {
      if (signal && signal.aborted) throw new Error('Stopped.');
      const bmp = await createImageBitmap(kept[i]);
      ctx.drawImage(bmp, 0, 0, width, height);
      bmp.close();
      kept[i] = null;
      await encode();
    }
    await encoder.flush();
    encoder.close();
    muxer.finalize();
    const type = pick.mux === 'mp4' ? 'video/mp4' : 'video/webm';
    return { blob: new Blob([muxer.target.buffer], { type }), type };
  } finally {
    video.removeAttribute('src'); video.load(); video.remove();
  }
}
