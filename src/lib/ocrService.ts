import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';

export type OcrLanguage = 'ara' | 'ara+eng' | 'eng';

export interface OcrProgressUpdate {
  statusText: string;
  progress: number; // 0..100
}

export interface PreprocessOptions {
  enhanceHandwriting: boolean;
  rotationDegrees?: number; // 0 | 90 | 180 | 270
}

export interface OcrExtractionResult {
  text: string;
  confidence: number;
  previewDataUrl: string;
}

const STATUS_MAP: Record<string, string> = {
  'loading tesseract core': 'جاري تهيئة نواة محرك Tesseract...',
  'initializing tesseract': 'جاري تجهيز بيئة القراءة الضوئية...',
  'initialized tesseract': 'تم تجهيز المحرك بنجاح',
  'loading language traineddata': 'جاري تحميل ملفات اللغة (يتم حفظها للاستخدام دون إنترنت)...',
  'loaded language traineddata': 'تم تحميل ملفات اللغة',
  'initializing api': 'جاري تشغيل محلل النصوص...',
  'initialized api': 'جاهز لقراءة المذكرة',
  'recognizing text': 'جاري قراءة النص المكتوب وتحويله...',
};

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل الصورة للمعالجة.'));
    img.src = src;
  });
}

/**
 * Renders the image to an HTML5 Canvas with optional rotation and
 * adaptive grayscale + contrast stretching optimized for handwritten ink on paper.
 */
export async function preprocessHandwrittenImage(
  fileOrUrl: File | string,
  options: PreprocessOptions
): Promise<{ canvas: HTMLCanvasElement; previewDataUrl: string }> {
  const objectUrl = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
  try {
    const img = await loadImageElement(objectUrl);
    const rotation = ((options.rotationDegrees || 0) % 360 + 360) % 360;
    const swapDims = rotation === 90 || rotation === 270;

    // Upscale smaller phone snapshots slightly so Arabic strokes are sharp for LSTM
    const rawW = img.naturalWidth || img.width;
    const rawH = img.naturalHeight || img.height;
    const minTarget = 1400;
    const maxTarget = 2600;
    const longestSide = Math.max(rawW, rawH);
    let scale = 1;
    if (longestSide < minTarget) {
      scale = Math.min(2, minTarget / Math.max(1, longestSide));
    } else if (longestSide > maxTarget) {
      scale = maxTarget / longestSide;
    }

    const drawW = Math.round(rawW * scale);
    const drawH = Math.round(rawH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = swapDims ? drawH : drawW;
    canvas.height = swapDims ? drawW : drawH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('متصفحك لا يدعم معالجة الصور عبر Canvas.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (options.enhanceHandwriting) {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      // Compute luminance histogram percentiles to normalize shadows & cream paper
      const hist = new Uint32Array(256);
      const pixelCount = canvas.width * canvas.height;
      for (let i = 0; i < data.length; i += 4) {
        const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        hist[lum]++;
      }

      let low = 0;
      let high = 255;
      let acc = 0;
      const lowTarget = pixelCount * 0.02;
      const highTarget = pixelCount * 0.90;
      for (let v = 0; v < 256; v++) {
        acc += hist[v];
        if (acc >= lowTarget) {
          low = v;
          break;
        }
      }
      acc = 0;
      for (let v = 0; v < 256; v++) {
        acc += hist[v];
        if (acc >= highTarget) {
          high = v;
          break;
        }
      }
      const span = Math.max(24, high - low);

      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        let norm = ((lum - low) / span) * 255;
        // S-curve contrast boost favoring darker ink & clean white paper background
        norm = Math.max(0, Math.min(255, norm));
        if (norm > 185) {
          norm = 255;
        } else if (norm < 115) {
          norm = norm * 0.72;
        }
        data[i] = norm;
        data[i + 1] = norm;
        data[i + 2] = norm;
      }
      ctx.putImageData(imageData, 0, 0);
    }

    const previewDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    return { canvas, previewDataUrl };
  } finally {
    if (typeof fileOrUrl !== 'string') {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export interface ActiveOcrController {
  cancel: () => Promise<void>;
}

export interface NotePageInput {
  id: string;
  file: File;
  rotationDegrees: number;
  enhanceHandwriting: boolean;
}

export interface BatchPageResult {
  id: string;
  text: string;
  confidence: number;
  previewDataUrl: string;
}

export interface BatchProgressUpdate {
  pageIndex: number;
  totalPages: number;
  statusText: string;
  progress: number; // 0..100 overall
}

/**
 * Processes one or multiple handwritten note images using a single reusable
 * Tesseract.js worker to minimize model reload time across multi-page notebooks.
 */
export async function recognizeHandwrittenNotesBatch(
  pages: NotePageInput[],
  lang: OcrLanguage,
  onProgress: (update: BatchProgressUpdate) => void,
  registerController?: (controller: ActiveOcrController) => void
): Promise<BatchPageResult[]> {
  if (pages.length === 0) return [];

  let worker: Worker | null = null;
  let cancelled = false;
  let currentPageIndex = 0;

  if (registerController) {
    registerController({
      cancel: async () => {
        cancelled = true;
        if (worker) {
          try {
            await worker.terminate();
          } catch {
            // ignore terminate errors
          }
          worker = null;
        }
      },
    });
  }

  const results: BatchPageResult[] = [];

  try {
    onProgress({
      pageIndex: 0,
      totalPages: pages.length,
      statusText: 'جاري تشغيل محرك Tesseract...',
      progress: 4,
    });

    worker = await createWorker(lang, OEM.LSTM_ONLY, {
      logger: (msg) => {
        if (cancelled) return;
        const rawPct = typeof msg.progress === 'number' ? msg.progress : 0;
        const pageSpan = 90 / pages.length;
        const pageBase = 10 + currentPageIndex * pageSpan;
        const overall =
          msg.status === 'recognizing text'
            ? Math.min(99, Math.round(pageBase + rawPct * pageSpan))
            : Math.min(12, Math.max(5, Math.round(rawPct * 12)));

        const mapped = STATUS_MAP[msg.status] || 'جاري تحليل المذكرة...';
        onProgress({
          pageIndex: currentPageIndex,
          totalPages: pages.length,
          statusText: mapped,
          progress: overall,
        });
      },
    });

    if (cancelled) {
      throw new Error('OCR_CANCELLED');
    }

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });

    for (let i = 0; i < pages.length; i++) {
      if (cancelled) throw new Error('OCR_CANCELLED');
      currentPageIndex = i;
      const page = pages[i];

      onProgress({
        pageIndex: i,
        totalPages: pages.length,
        statusText: `جاري تجهيز الصورة (${i + 1} من ${pages.length})...`,
        progress: Math.round(10 + (i / pages.length) * 90),
      });

      const { canvas, previewDataUrl } = await preprocessHandwrittenImage(page.file, {
        enhanceHandwriting: page.enhanceHandwriting,
        rotationDegrees: page.rotationDegrees,
      });

      if (cancelled) throw new Error('OCR_CANCELLED');

      const result = await worker.recognize(canvas);

      if (cancelled) throw new Error('OCR_CANCELLED');

      const cleanText = (result.data.text || '')
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      results.push({
        id: page.id,
        text: cleanText,
        confidence: Math.round(result.data.confidence || 0),
        previewDataUrl,
      });
    }

    onProgress({
      pageIndex: pages.length - 1,
      totalPages: pages.length,
      statusText: 'اكتمل استخراج النصوص بنجاح',
      progress: 100,
    });

    return results;
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore cleanup errors
      }
      worker = null;
    }
  }
}

export async function recognizeHandwrittenNote(
  file: File,
  lang: OcrLanguage,
  preprocess: PreprocessOptions,
  onProgress: (update: OcrProgressUpdate) => void,
  registerController?: (controller: ActiveOcrController) => void
): Promise<OcrExtractionResult> {
  const [single] = await recognizeHandwrittenNotesBatch(
    [
      {
        id: 'single',
        file,
        rotationDegrees: preprocess.rotationDegrees || 0,
        enhanceHandwriting: preprocess.enhanceHandwriting,
      },
    ],
    lang,
    (u) => onProgress({ statusText: u.statusText, progress: u.progress }),
    registerController
  );
  return {
    text: single?.text || '',
    confidence: single?.confidence || 0,
    previewDataUrl: single?.previewDataUrl || '',
  };
}
