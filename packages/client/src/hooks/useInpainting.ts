/**
 * Inpainting Hook
 *
 * Runs the eraser: LaMa in a Web Worker (see workers/inpaintWorker.ts), fed by the
 * crop, fill and blend pipeline in lib/inpaint/erase.ts. The Telea fill stays as a
 * last resort for browsers where the model cannot start.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { teleaInpaint } from '@/lib/inpaint/telea';
import { eraseRegions } from '@/lib/inpaint/erase';

// Singleton worker state - shared across hook instances
let workerInstance: Worker | null = null;
let isModelLoaded = false;
let isModelLoading = false;
let modelLoadPromise: Promise<void> | null = null;
let modelLoadFailed = false;
let modelEngine: 'webgpu' | 'wasm' | null = null;
let inferSeq = 0;

interface UseInpaintingReturn {
  inpaint: (imageCanvas: HTMLCanvasElement, maskCanvas: HTMLCanvasElement) => Promise<string | null>;
  inpaintCanvas: (imageCanvas: HTMLCanvasElement, maskCanvas: HTMLCanvasElement, onStep?: (done: number, total: number) => void) => Promise<HTMLCanvasElement | null>;
  /** True when the model could not start in this browser. */
  modelFailed: boolean;
  /** Which engine the model runs on: 'webgpu' is about a second a fill, 'wasm' much slower. */
  modelEngine: 'webgpu' | 'wasm' | null;
  inpaintWithTelea: (imageCanvas: HTMLCanvasElement, maskCanvas: HTMLCanvasElement) => string | null;
  isProcessing: boolean;
  isModelReady: boolean;
  isModelLoading: boolean;
  modelProgress: number;
  modelStatus: string;
  error: string | null;
  preloadModel: () => void;
}

export function useInpainting(): UseInpaintingReturn {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isReady, setIsReady] = useState(isModelLoaded);
  const [isLoading, setIsLoading] = useState(isModelLoading);
  const [modelProgress, setModelProgress] = useState(0);
  const [modelStatus, setModelStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [modelFailed, setModelFailed] = useState(modelLoadFailed);
  const [engine, setEngine] = useState(modelEngine);

  const abortRef = useRef(false);
  const cleanupRef = useRef(false);

  // Sync with singleton state on mount
  useEffect(() => {
    setIsReady(isModelLoaded);
    setIsLoading(isModelLoading);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current = true;
      cleanupRef.current = true;
    };
  }, []);

  const getWorker = useCallback((): Worker => {
    if (!workerInstance) {
      workerInstance = new Worker(
        new URL('../workers/inpaintWorker.ts', import.meta.url),
        { type: 'module' }
      );
      workerInstance.onerror = (e) => {
        console.error('[InpaintWorker] Worker error:', e.message);
        isModelLoading = false;
        setIsLoading(false);
        setError(`Worker error: ${e.message}`);
      };
    }
    return workerInstance;
  }, []);

  const preloadModel = useCallback(() => {
    if (isModelLoaded || isModelLoading || modelLoadFailed) return;

    isModelLoading = true;
    setIsLoading(true);

    const worker = getWorker();

    modelLoadPromise = new Promise<void>((resolve, reject) => {
      const handler = (e: MessageEvent) => {
        const { type } = e.data;

        switch (type) {
          case 'modelProgress':
            setModelProgress(e.data.progress);
            setModelStatus(e.data.status);
            break;
          case 'modelReady':
            isModelLoaded = true;
            isModelLoading = false;
            modelEngine = e.data.provider;
            setEngine(e.data.provider);
            setIsReady(true);
            setIsLoading(false);
            setModelProgress(100);
            setModelStatus(`Ready (${e.data.provider})`);
            worker.removeEventListener('message', handler);
            resolve();
            break;
          case 'modelError':
            isModelLoading = false;
            modelLoadFailed = true;
            setModelFailed(true);
            setIsLoading(false);
            setError(e.data.error);
            worker.removeEventListener('message', handler);
            reject(new Error(e.data.error));
            break;
        }
      };

      worker.addEventListener('message', handler);
      worker.postMessage({ type: 'loadModel' });
    });
    // Callers that never erase must not surface this as an unhandled rejection.
    modelLoadPromise.catch(() => {});
  }, [getWorker]);

  /**
   * Run Telea (instant fallback) inpainting.
   * Uses a larger radius (10) for better quality on medium-sized areas.
   */
  const inpaintWithTelea = useCallback((
    imageCanvas: HTMLCanvasElement,
    maskCanvas: HTMLCanvasElement
  ): string | null => {
    const w = imageCanvas.width;
    const h = imageCanvas.height;

    const ctx = imageCanvas.getContext('2d');
    if (!ctx) return null;
    const imgData = ctx.getImageData(0, 0, w, h);

    // Ensure mask is the same size as the image
    let maskData: ImageData;
    if (maskCanvas.width === w && maskCanvas.height === h) {
      const maskCtx = maskCanvas.getContext('2d');
      if (!maskCtx) return null;
      maskData = maskCtx.getImageData(0, 0, w, h);
    } else {
      const resized = document.createElement('canvas');
      resized.width = w;
      resized.height = h;
      const resizedCtx = resized.getContext('2d');
      if (!resizedCtx) return null;
      resizedCtx.drawImage(maskCanvas, 0, 0, w, h);
      maskData = resizedCtx.getImageData(0, 0, w, h);
    }

    // Use radius 15 for better quality (fills larger areas more smoothly)
    const result = teleaInpaint(imgData, maskData, 15);

    const resultCanvas = document.createElement('canvas');
    resultCanvas.width = w;
    resultCanvas.height = h;
    const resultCtx = resultCanvas.getContext('2d');
    if (!resultCtx) return null;
    resultCtx.putImageData(result, 0, 0);

    return resultCanvas.toDataURL('image/png');
  }, []);

  /** One 512x512 fill on the worker. */
  const inferOnWorker = useCallback((image: Float32Array, mask: Float32Array): Promise<Uint8Array> => {
    const worker = getWorker();
    const id = ++inferSeq;
    return new Promise<Uint8Array>((resolve, reject) => {
      const handler = (e: MessageEvent) => {
        if (e.data.id !== id) return;
        if (e.data.type === 'inferResult') {
          worker.removeEventListener('message', handler);
          if (e.data.engine !== modelEngine) { modelEngine = e.data.engine; setEngine(e.data.engine); }
          resolve(e.data.output as Uint8Array);
        } else if (e.data.type === 'inferError') {
          worker.removeEventListener('message', handler);
          reject(new Error(e.data.error));
        }
      };
      worker.addEventListener('message', handler);
      worker.postMessage({ type: 'infer', id, image, mask }, [image.buffer, mask.buffer]);
    });
  }, [getWorker]);

  /**
   * Erase the painted areas (white in the mask) and return the finished canvas.
   * Waits for the model if it is still loading. Throws when the model cannot run,
   * so the caller decides what to do instead of getting a smear without warning.
   */
  const inpaintCanvas = useCallback(async (
    imageCanvas: HTMLCanvasElement,
    maskCanvas: HTMLCanvasElement,
    onStep?: (done: number, total: number) => void
  ): Promise<HTMLCanvasElement | null> => {
    setIsProcessing(true);
    setError(null);
    try {
      if (!isModelLoaded) {
        if (!modelLoadPromise) preloadModel();
        await modelLoadPromise;
      }
      return await eraseRegions(imageCanvas, maskCanvas, inferOnWorker, onStep);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erase failed');
      throw err;
    } finally {
      setIsProcessing(false);
    }
  }, [preloadModel, inferOnWorker]);

  /** Same as inpaintCanvas, as a PNG data URL, falling back to the basic fill on failure. */
  const inpaint = useCallback(async (
    imageCanvas: HTMLCanvasElement,
    maskCanvas: HTMLCanvasElement
  ): Promise<string | null> => {
    try {
      const done = await inpaintCanvas(imageCanvas, maskCanvas);
      return done ? done.toDataURL('image/png') : null;
    } catch {
      return inpaintWithTelea(imageCanvas, maskCanvas);
    }
  }, [inpaintCanvas, inpaintWithTelea]);

  return {
    inpaint,
    inpaintCanvas,
    inpaintWithTelea,
    isProcessing,
    isModelReady: isReady,
    isModelLoading: isLoading,
    modelProgress,
    modelStatus,
    error,
    modelFailed,
    modelEngine: engine,
    preloadModel,
  };
}

/**
 * Terminate the inpainting worker to free resources.
 * Call this when the application is closing or when inpainting is no longer needed.
 */
export function terminateInpaintingWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
    isModelLoaded = false;
    isModelLoading = false;
    modelLoadFailed = false;
    modelEngine = null;
    modelLoadPromise = null;
  }
}
