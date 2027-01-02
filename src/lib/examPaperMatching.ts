/**
 * Helpers for the Exam Paper Solver:
 * - Client-side image resizing/compression for fast, crisp mobile uploads
 * - Arabic-normalized deterministic ranking of Question Bank entries and Study Notes excerpts
 */

export interface CompressedPaperImage {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
  previewUrl: string;
  sizeBytes: number;
}

export interface SearchableBankEntry {
  id: string;
  prompt: string;
  correctAnswer: string;
  explanation?: string;
  sourceLabel: string;
  options?: string[];
  questionType?: string;
}

export interface SearchableNoteDoc {
  id: string;
  title: string;
  text: string;
}

export function normalizeArabicSearch(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A0-9a-zA-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'علي', 'إلي', 'الى', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'تلك', 'الذي',
  'التي', 'الذين', 'كان', 'كانت', 'يكون', 'تكون', 'ان', 'أن', 'إن', 'او', 'أو', 'ثم',
  'بل', 'لكن', 'لا', 'لم', 'لن', 'ما', 'ماذا', 'هل', 'كيف', 'اين', 'أين', 'متي', 'متى',
  'كم', 'كل', 'بعض', 'غير', 'بين', 'عند', 'قد', 'لقد', 'هو', 'هي', 'هم', 'هن', 'نحن',
  'انا', 'انت', 'صح', 'خطا', 'اختر', 'الاجابه', 'الصحيحه', 'العباره', 'التاليه', 'مما',
  'يلي', 'ياتي', 'السؤال', 'الاتي', 'علل', 'بم', 'تفسر', 'اذكر', 'وضح', 'اشرح', 'قارن',
  'اكمل', 'ضع', 'علامه', 'امام', 'الكل', 'واحد', 'احد', 'احدي', 'يعد', 'تعد', 'يعتبر',
  'تعتبر', 'حيث', 'بها', 'به', 'لها', 'له', 'فيها', 'فيه', 'عليها', 'عليه', 'منها', 'منه',
]);

export function tokenizeArabic(input: string): string[] {
  const norm = normalizeArabicSearch(input);
  if (!norm) return [];
  const raw = norm.split(' ');
  const tokens: string[] = [];
  for (const tok of raw) {
    if (tok.length < 2) continue;
    if (ARABIC_STOPWORDS.has(tok)) continue;
    // Strip leading "ال" for better Arabic root/stem overlap
    const stem = tok.startsWith('ال') && tok.length >= 4 ? tok.slice(2) : tok;
    if (stem.length >= 2 && !ARABIC_STOPWORDS.has(stem)) {
      tokens.push(stem);
    }
  }
  return Array.from(new Set(tokens));
}

function computeOverlapScore(queryTokens: string[], queryNorm: string, candidateText: string): number {
  const candNorm = normalizeArabicSearch(candidateText);
  if (!candNorm || !queryNorm) return 0;
  if (candNorm === queryNorm) return 1.0;
  if (queryNorm.length >= 16 && (candNorm.includes(queryNorm) || queryNorm.includes(candNorm))) {
    return 0.92;
  }
  if (queryTokens.length === 0) return 0;
  const candTokens = new Set(tokenizeArabic(candidateText));
  if (candTokens.size === 0) return 0;
  let hits = 0;
  for (const tok of queryTokens) {
    if (candTokens.has(tok)) {
      hits += 1;
    } else if (tok.length >= 4) {
      // Partial prefix overlap for Arabic morphological variants
      for (const ct of candTokens) {
        if (ct.length >= 4 && (ct.startsWith(tok.slice(0, 4)) || tok.startsWith(ct.slice(0, 4)))) {
          hits += 0.55;
          break;
        }
      }
    }
  }
  return hits / Math.max(queryTokens.length, 1);
}

export function splitNoteIntoChunks(text: string, chunkLen = 780): string[] {
  const cleaned = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= chunkLen) return [cleaned];
  const paragraphs = cleaned.split(/\n{2,}|\n(?=[-•\d]|صفحة|الدرس|الوحدة|عنوان)/);
  const chunks: string[] = [];
  let buffer = '';
  for (const p of paragraphs) {
    const piece = p.trim();
    if (!piece) continue;
    if ((buffer + '\n' + piece).length <= chunkLen) {
      buffer = buffer ? `${buffer}\n${piece}` : piece;
    } else {
      if (buffer) chunks.push(buffer);
      if (piece.length <= chunkLen) {
        buffer = piece;
      } else {
        for (let i = 0; i < piece.length; i += chunkLen - 120) {
          chunks.push(piece.slice(i, i + chunkLen));
        }
        buffer = '';
      }
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks.slice(0, 400);
}

export function rankBankAndNotesForQuestion(
  prompt: string,
  options: string[],
  bankEntries: SearchableBankEntry[],
  noteChunks: Array<{ sourceTitle: string; snippet: string; norm: string; tokens: Set<string> }>
): {
  bankCandidates: Array<{
    id: string;
    prompt: string;
    correctAnswer: string;
    explanation: string;
    sourceLabel: string;
    score: number;
  }>;
  noteExcerpts: Array<{
    sourceTitle: string;
    snippet: string;
    score: number;
  }>;
} {
  const combinedQuery = `${prompt} ${options.slice(0, 4).join(' ')}`.trim();
  const queryNorm = normalizeArabicSearch(prompt);
  const queryTokens = tokenizeArabic(combinedQuery);

  // Rank bank candidates
  const scoredBank: Array<{ entry: SearchableBankEntry; score: number }> = [];
  for (const entry of bankEntries) {
    const s = computeOverlapScore(queryTokens, queryNorm, `${entry.prompt} ${entry.correctAnswer || ''}`);
    if (s >= 0.34) {
      scoredBank.push({ entry, score: Number(s.toFixed(3)) });
    }
  }
  scoredBank.sort((a, b) => b.score - a.score);
  const bankCandidates = scoredBank.slice(0, 4).map(({ entry, score }) => ({
    id: entry.id,
    prompt: entry.prompt,
    correctAnswer: entry.correctAnswer,
    explanation: entry.explanation || '',
    sourceLabel: entry.sourceLabel,
    score,
  }));

  // Rank study note chunks
  const scoredNotes: Array<{ sourceTitle: string; snippet: string; score: number }> = [];
  if (queryTokens.length > 0) {
    for (const chunk of noteChunks) {
      let hits = 0;
      for (const tok of queryTokens) {
        if (chunk.tokens.has(tok)) {
          hits += 1;
        } else if (tok.length >= 4 && chunk.norm.includes(tok.slice(0, 4))) {
          hits += 0.45;
        }
      }
      const score = hits / queryTokens.length;
      if (score >= 0.28) {
        scoredNotes.push({
          sourceTitle: chunk.sourceTitle,
          snippet: chunk.snippet,
          score: Number(score.toFixed(3)),
        });
      }
    }
    scoredNotes.sort((a, b) => b.score - a.score);
  }
  const noteExcerpts = scoredNotes.slice(0, 4);

  return { bankCandidates, noteExcerpts };
}

export function buildPreindexedNoteChunks(docs: SearchableNoteDoc[]) {
  const out: Array<{ sourceTitle: string; snippet: string; norm: string; tokens: Set<string> }> = [];
  for (const doc of docs) {
    const chunks = splitNoteIntoChunks(doc.text, 780);
    for (const snippet of chunks) {
      const norm = normalizeArabicSearch(snippet);
      if (!norm) continue;
      out.push({
        sourceTitle: doc.title,
        snippet,
        norm,
        tokens: new Set(tokenizeArabic(snippet)),
      });
    }
    if (out.length >= 1600) break;
  }
  return out;
}

export async function compressExamImageFile(
  file: File,
  maxWidth = 1600,
  quality = 0.82
): Promise<CompressedPaperImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('ملف الصورة تالف أو غير مدعوم.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر معالجة الصورة في المتصفح.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressedUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = compressedUrl.split(',')[1] || '';
        const sizeBytes = Math.round((base64.length * 3) / 4);
        resolve({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name || 'ورقة امتحان.jpg',
          mimeType: 'image/jpeg',
          base64,
          previewUrl: compressedUrl,
          sizeBytes,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
