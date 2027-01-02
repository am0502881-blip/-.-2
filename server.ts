import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {
  GoogleGenAI,
  Type,
  ThinkingLevel,
  createPartFromUri,
  type FunctionDeclaration,
} from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import JSZip from 'jszip';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { adminAuth } from './src/lib/firebase-admin.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createSqlRecordForUser,
  getOrCreateUser,
  getSqlRecordsForUser,
} from './src/db/users.ts';
import {
  ALLOWED_SQL_PLATFORM_COLLECTIONS,
  batchSyncPlatformCollections,
  deletePlatformRecord,
  getLatestSqlSyncSnapshot,
  getSqlDatabaseSummary,
  listPlatformRecords,
  upsertPlatformRecord,
} from './src/db/platformRepo.ts';
import {
  deleteAdminPublicDiplomaExam,
  getAdminPublicDiplomaOverview,
  getPublicDiplomaExamById,
  getPublicDiplomaLeaderboard,
  listPublicDiplomaCatalog,
  lookupOrUpsertPublicStudent,
  submitPublicDiplomaAttempt,
  syncAdminPublicDiplomaExams,
} from './src/db/publicDiplomaExamsRepo.ts';
import {
  buildDeterministicContentManifest,
  composeMultiPagePosterBlueprint,
  regenerateSinglePosterPage,
  splitEducationalTextIntoChunks,
  verifyBlueprintCompleteness,
  type EnginePosterPage,
} from './src/server/posterEngine.ts';
import type {
  PosterDensityMode,
  PosterFidelityMode,
  PosterPageSize,
} from './src/types/poster.ts';
import {
  analyzeContentForSmartLibrary,
  analyzeTemplateReferenceImage,
  buildCustomProductionDocxBuffer,
  buildLivingMasterNotebookServer,
  generateUnifiedEducationalProduct,
  getGeminiQuotaStatus,
  recordGeminiRateLimit,
  recordGeminiUsage,
} from './src/server/contentProductionEngine.ts';
import type { CurriculumEntry } from './src/types/curriculum.ts';
import type { DesignCatalogTemplate } from './src/types/designCatalog.ts';
import type {
  ClassificationPreference,
  CurriculumNotebook,
  IdentityPrintConfig,
  ProductionProductType,
} from './src/types/productionCenter.ts';

const PORT = 3000;
const OWNER_EMAIL = 'am0502881@gmail.com';
const FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  (firebaseConfig.projectId === 'tough-indexer-97cdj'
    ? 'ai-studio-remixremix-3d1e7412-0923-4c55-b734-1c671eb2983a'
    : '(default)');

const SEAL_KEY = crypto
  .createHash('sha256')
  .update(
    process.env.EXAM_SEAL_SECRET ||
      `${firebaseConfig.projectId}:${FIRESTORE_DATABASE_ID}:mr-ahmed-aboo-seal-2026`
  )
  .digest();

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getGeminiClientOptional(): GoogleGenAI | null {
  try {
    return getGeminiClient();
  } catch {
    return null;
  }
}

function getGeminiTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getRawErrorText(err: unknown): string {
  if (!err) return '';
  if (err instanceof Error) {
    const anyErr = err as Error & { status?: unknown; code?: unknown };
    return `${anyErr.status ?? ''} ${anyErr.code ?? ''} ${err.message || ''}`.trim();
  }
  if (typeof err === 'object') {
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err);
}

function isQuotaOrRateError(err: unknown): boolean {
  const upper = getRawErrorText(err).toUpperCase();
  return (
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('QUOTA') ||
    upper.includes('RATE_LIMIT') ||
    upper.includes('RATE LIMIT')
  );
}

function isTransientAiError(err: unknown): boolean {
  const upper = getRawErrorText(err).toUpperCase();
  return (
    upper.includes('503') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('DEADLINE_EXCEEDED') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('FETCH FAILED')
  );
}

function formatGeminiError(err: unknown, contextLabel: string): { status: number; message: string } {
  const raw = getRawErrorText(err);
  const upper = raw.toUpperCase();

  if (raw.includes('GEMINI_API_KEY_MISSING')) {
    return {
      status: 503,
      message: 'مفتاح الذكاء الاصطناعي غير مضبوط في إعدادات الخادم (Settings > Secrets).',
    };
  }
  if (isQuotaOrRateError(err)) {
    return {
      status: 429,
      message: `${contextLabel}: تم استهلاك الحد المجاني المتاح حالياً لطلبات الذكاء الاصطناعي. يرجى المحاولة بعد قليل أو استخدام مفتاح مدفوع في إعدادات المشروع لزيادة الحصة.`,
    };
  }
  if (upper.includes('PERMISSION_DENIED') || upper.includes('API_KEY_INVALID') || upper.includes('403')) {
    return {
      status: 403,
      message: `${contextLabel}: مفتاح API غير صالح أو يفتقر إلى الصلاحية المطلوبة — راجع Settings > Secrets.`,
    };
  }
  if (upper.includes('NOT_FOUND') || /\b404\b/.test(upper)) {
    return {
      status: 502,
      message: `${contextLabel}: النموذج المطلوب غير متاح حالياً — يرجى إعادة المحاولة.`,
    };
  }
  if (isTransientAiError(err)) {
    return {
      status: 503,
      message: `${contextLabel}: خوادم الذكاء الاصطناعي مزدحمة مؤقتاً — يرجى المحاولة مرة أخرى بعد ثوانٍ.`,
    };
  }

  // Strip raw JSON payloads so internal Google RPC errors never leak into RTL UI
  const stripped = raw
    .replace(/\{[\s\S]*\}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  return {
    status: 500,
    message: stripped ? `${contextLabel}: ${stripped}` : `${contextLabel}: حدث خطأ غير متوقع، يرجى إعادة المحاولة.`,
  };
}

function sendAiRouteError(res: Response, err: unknown, contextLabel: string): void {
  const formatted = formatGeminiError(err, contextLabel);
  res.status(formatted.status).json({ error: formatted.message });
}

type GenerateContentInput = Parameters<GoogleGenAI['models']['generateContent']>[0];

async function generateContentWithSmartFallback(
  ai: GoogleGenAI,
  params: Omit<GenerateContentInput, 'model'> & { model?: string }
) {
  const primaryModel = params.model || 'gemini-4-hydrogen';
  const reqPayload: GenerateContentInput = { ...params, model: primaryModel };

  try {
    recordGeminiUsage();
    return await ai.models.generateContent(reqPayload);
  } catch (err) {
    if (isTransientAiError(err)) {
      await new Promise((r) => setTimeout(r, 850));
      try {
        recordGeminiUsage();
        return await ai.models.generateContent(reqPayload);
      } catch (retryErr) {
        err = retryErr;
      }
    }

    if (isQuotaOrRateError(err)) {
      const msg = err instanceof Error ? err.message : String(err);
      recordGeminiRateLimit(45, msg);
    }

    // Fallback to separate free-tier quota bucket on gemini-3.5-flash-lite if primary hits 429 or 503
    if ((isQuotaOrRateError(err) || isTransientAiError(err)) && primaryModel !== 'gemini-3.5-flash-lite') {
      const { config, ...rest } = reqPayload;
      const cleanConfig = config ? { ...config } : undefined;
      if (cleanConfig && 'thinkingConfig' in cleanConfig) {
        delete (cleanConfig as { thinkingConfig?: unknown }).thinkingConfig;
      }
      recordGeminiUsage({ isFallback: true });
      return await ai.models.generateContent({
        ...rest,
        model: 'gemini-3.5-flash-lite',
        ...(cleanConfig ? { config: cleanConfig } : {}),
      });
    }
    throw err;
  }
}

async function fetchWikipediaArabicRefs(
  query: string
): Promise<Array<{ title: string; uri: string; snippet: string; extract?: string }>> {
  const cleanQ = query.trim().slice(0, 140);
  if (!cleanQ) return [];
  try {
    const apiUrl = `https://ar.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleanQ
    )}&format=json&srlimit=4&utf8=1`;
    const resp = await fetch(apiUrl, {
      headers: { 'User-Agent': 'aistudio-build-edu-platform/1.0' },
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    };
    const items = (json.query?.search || []).filter((it) => Boolean(it.title));
    const baseRefs = items.map((it) => {
      const title = String(it.title || '').trim();
      const snippet = String(it.snippet || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        rawTitle: title,
        title: `ويكيبيديا العربية: ${title}`,
        uri: `https://ar.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`,
        snippet,
      };
    });

    // Enrich top 3 titles with clean Arabic article extracts for quota-safe offline answers
    if (baseRefs.length > 0) {
      try {
        const titlesParam = baseRefs
          .slice(0, 3)
          .map((r) => r.rawTitle)
          .join('|');
        const extUrl = `https://ar.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=true&exchars=1600&titles=${encodeURIComponent(
          titlesParam
        )}&format=json&utf8=1`;
        const extResp = await fetch(extUrl, {
          headers: { 'User-Agent': 'aistudio-build-edu-platform/1.0' },
          signal: AbortSignal.timeout(4500),
        });
        if (extResp.ok) {
          const extJson = (await extResp.json()) as {
            query?: { pages?: Record<string, { title?: string; extract?: string }> };
          };
          const pages = Object.values(extJson.query?.pages || {});
          return baseRefs.map(({ rawTitle, ...rest }) => {
            const matched = pages.find((p) => p.title === rawTitle);
            return {
              ...rest,
              extract: (matched?.extract || '').trim() || undefined,
            };
          });
        }
      } catch {
        // Ignore extract timeout and keep snippets
      }
    }

    return baseRefs.map(({ rawTitle: _raw, ...rest }) => rest);
  } catch {
    return [];
  }
}

function getRealtimeDateContext(clientDate?: string, clientTimeZone?: string) {
  const now = new Date();
  const tz = (clientTimeZone && /^[A-Za-z_\/+-]{3,40}$/.test(clientTimeZone)) ? clientTimeZone : 'Africa/Cairo';
  let todayIso = '';
  try {
    todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    todayIso = now.toISOString().slice(0, 10);
  }
  if (clientDate && /^\d{4}-\d{2}-\d{2}$/.test(clientDate.trim())) {
    const parsedClient = Date.parse(`${clientDate.trim()}T12:00:00Z`);
    if (Number.isFinite(parsedClient) && Math.abs(parsedClient - now.getTime()) <= 3 * 86_400_000) {
      todayIso = clientDate.trim();
    }
  }
  const [yrStr, moStr] = todayIso.split('-');
  const currentYear = Number(yrStr) || now.getUTCFullYear();
  const currentMonth = Number(moStr) || (now.getUTCMonth() + 1);
  const academicYearStart = currentMonth >= 8 ? currentYear : currentYear - 1;
  const academicYearNow = `${academicYearStart} / ${academicYearStart + 1}`;
  let todayArabic = todayIso;
  try {
    todayArabic = new Intl.DateTimeFormat('ar-EG', {
      timeZone: tz,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(now);
  } catch {
    todayArabic = todayIso;
  }
  return { todayIso, todayArabic, currentYear, academicYearNow };
}

async function searchEducationalContentWithFallback(opts: {
  ai: GoogleGenAI | null;
  searchPrompt: string;
  fallbackQuery: string;
  rawQuery?: string;
  systemContext?: string;
  clientDate?: string;
  clientTimeZone?: string;
}): Promise<{
  text: string;
  citations: Array<{ title: string; uri: string }>;
  searchQueries: string[];
  searchedAtIso: string;
  searchedAtArabic: string;
  groundingVerified: boolean;
  usedFallback: boolean;
  fallbackNotice?: string;
}> {
  const { ai, searchPrompt, fallbackQuery, rawQuery, systemContext, clientDate, clientTimeZone } = opts;
  const dateCtx = getRealtimeDateContext(clientDate, clientTimeZone);

  const searchSystemInstruction = `التاريخ الفعلي اليوم هو: ${dateCtx.todayArabic} (${dateCtx.todayIso})، والعام الدراسي الحالي هو ${dateCtx.academicYearNow}.
أنت مساعد تعليمي مصري خبير بالمناهج الحديثة للعام الدراسي 2026/2027. عند طلب أي منهج، شرح، أو امتحان (مثل الدراسات الاجتماعية أو غيرها)، ابحث فوراً في جوجل للتأكد من أحدث التعديلات والدروس المقررة والمحذوفة لهذا العام، وصمم الأسئلة طبقاً لأحدث مواصفات الورقة الامتحانية.
تعليمات إلزامية لدقة وحداثة نتائج البحث:
1. استخدم أداة بحث جوجل المباشر (googleSearch) وأداة قراءة الروابط (urlContext) لإحضار أحدث المعلومات والبيانات المنشورة حتى تاريخ اليوم (${dateCtx.todayIso}).
2. يُمنع منعاً باتاً الاعتماد على المعلومات التدريبية القديمة أو ذكر معطيات من أعوام سابقة (${dateCtx.currentYear - 2} أو ${dateCtx.currentYear - 1}) باعتبارها الوضع الحالي دون التحقق منها عبر بحث جوجل الحي.
3. إذا تغيرت المعلومة أو الخبر أو المنهج مؤخراً حتى تاريخ اليوم (${dateCtx.todayIso})، فاذكر أحدث نسخة مؤكدة وأوضح تاريخ آخر تحديث أو مصدر رسمي.
4. إذا لم ترد نتيجة حديثة مؤكدة في بحث الويب، فاذكر ذلك بوضوح ولا تخمّن أرقاماً أو قرارات غير مؤكدة.`;

  const anchoredSearchPrompt = `[تاريخ اليوم المرجعي للبحث الحي: ${dateCtx.todayArabic} — ${dateCtx.todayIso}]
${searchPrompt}`;

  const extractGrounding = (response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>) => {
    const meta = response.candidates?.[0]?.groundingMetadata;
    const rawChunks = meta?.groundingChunks || [];
    const seenUris = new Set<string>();
    const citations: Array<{ title: string; uri: string }> = [];
    for (const ch of rawChunks) {
      const web = (ch as { web?: { uri?: string; title?: string } }).web;
      if (web?.uri && !seenUris.has(web.uri)) {
        seenUris.add(web.uri);
        citations.push({ title: web.title || web.uri, uri: web.uri });
      }
    }
    const searchQueries = Array.isArray(meta?.webSearchQueries)
      ? meta.webSearchQueries.map((q) => String(q).trim()).filter(Boolean)
      : [];
    return {
      text: (response.text || '').trim(),
      citations,
      searchQueries,
    };
  };

  if (ai) {
    try {
      recordGeminiUsage();
      let primaryResp: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>;
      try {
        primaryResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: anchoredSearchPrompt,
          config: {
            systemInstruction: searchSystemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [{ googleSearch: {} }, { urlContext: {} }],
          },
        });
      } catch {
        primaryResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: anchoredSearchPrompt,
          config: {
            systemInstruction: searchSystemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [{ googleSearch: {} }],
          },
        });
      }
      let extracted = extractGrounding(primaryResp);

      // If the model answered purely from memory without invoking googleSearch, retry once with an explicit live-query directive
      if (extracted.citations.length === 0 && extracted.searchQueries.length === 0) {
        try {
          recordGeminiUsage();
          const retryPrompt = `قم فوراً بإجراء بحث ويب حي عبر أداة googleSearch للحصول على أحدث المعلومات بتاريخ اليوم (${dateCtx.todayIso} — عام ${dateCtx.currentYear}) عن: "${(rawQuery || fallbackQuery).trim()}".
لا تجب من الذاكرة القديمة؛ ابحث في الويب ثم قدّم الخلاصة المحدّثة والمؤرّخة بالتفصيل:
${searchPrompt}`;
          const retryResp = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: retryPrompt,
            config: {
              systemInstruction: searchSystemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              tools: [{ googleSearch: {} }, { urlContext: {} }],
            },
          });
          const retryExtracted = extractGrounding(retryResp);
          if (
            retryExtracted.citations.length > 0 ||
            retryExtracted.searchQueries.length > 0 ||
            retryExtracted.text.length > extracted.text.length
          ) {
            primaryResp = retryResp;
            extracted = retryExtracted;
          }
        } catch {
          // Keep primary result if verification retry fails
        }
      }

      return {
        text: extracted.text,
        citations: extracted.citations,
        searchQueries: extracted.searchQueries,
        searchedAtIso: dateCtx.todayIso,
        searchedAtArabic: dateCtx.todayArabic,
        groundingVerified: extracted.citations.length > 0 || extracted.searchQueries.length > 0,
        usedFallback: false,
      };
    } catch (groundErr) {
      if (!isQuotaOrRateError(groundErr) && !isTransientAiError(groundErr)) {
        throw groundErr;
      }
      if (isQuotaOrRateError(groundErr)) {
        recordGeminiRateLimit(45, groundErr instanceof Error ? groundErr.message : String(groundErr));
      }

      // Try secondary quota bucket with Google Search grounding enabled before falling back
      try {
        recordGeminiUsage({ isFallback: true });
        const liteGroundedResp = await ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: anchoredSearchPrompt,
          config: {
            systemInstruction: searchSystemInstruction,
            tools: [{ googleSearch: {} }],
          },
        });
        const liteExtracted = extractGrounding(liteGroundedResp);
        if (liteExtracted.text) {
          return {
            text: liteExtracted.text,
            citations: liteExtracted.citations,
            searchQueries: liteExtracted.searchQueries,
            searchedAtIso: dateCtx.todayIso,
            searchedAtArabic: dateCtx.todayArabic,
            groundingVerified: liteExtracted.citations.length > 0 || liteExtracted.searchQueries.length > 0,
            usedFallback: false,
          };
        }
      } catch (liteErr) {
        if (isQuotaOrRateError(liteErr)) {
          recordGeminiRateLimit(45, liteErr instanceof Error ? liteErr.message : String(liteErr));
        }
      }

      console.warn('Google Search Grounding unavailable/quota-limited, switching to web-ref + AI fallback');
    }
  }

  const wikiRefs = await fetchWikipediaArabicRefs(fallbackQuery);
  const refsContext =
    wikiRefs.length > 0
      ? `\nمقتطفات مرجعية مسترجعة من ويكيبيديا العربية:\n${wikiRefs
          .map((r, i) => `${i + 1}. ${r.title}: ${r.extract ? r.extract.slice(0, 900) : r.snippet}`)
          .join('\n')}`
      : '';

  if (ai) {
    try {
      const fallbackPrompt = `[التاريخ الفعلي اليوم: ${dateCtx.todayArabic} — ${dateCtx.todayIso}]
${searchPrompt}
${systemContext ? `\nسياق إضافي: ${systemContext}` : ''}
${refsContext}

تنبيه مهم للدقة: أجب بأسلوب تعليمي موثوق، ونبّه بوضوح إذا كان الاستفسار يعتمد على أخبار أو تحديثات آنية ليوم (${dateCtx.todayIso}) تعذّر التحقق منها لعدم توفر حصة البحث الحي حالياً، ولا تخترع روابط أو تواريخ غير مؤكدة.`;

      const fallbackResp = await generateContentWithSmartFallback(ai, {
        contents: fallbackPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 4096,
        },
      });

      return {
        text: (fallbackResp.text || '').trim(),
        citations: wikiRefs.map((w) => ({ title: w.title, uri: w.uri })),
        searchQueries: [],
        searchedAtIso: dateCtx.todayIso,
        searchedAtArabic: dateCtx.todayArabic,
        groundingVerified: false,
        usedFallback: true,
        fallbackNotice:
          'تم استهلاك حصة أداة البحث الحي عبر Google في خطة الـ API حالياً، لذا قد لا تعكس هذه الإجابة أحدث تغييرات اليوم الفورية؛ تم دعم الإجابة بمراجع ويكيبيديا العربية.',
      };
    } catch (aiErr) {
      if (!isQuotaOrRateError(aiErr) && !isTransientAiError(aiErr)) {
        throw aiErr;
      }
    }
  }

  // Full deterministic fallback when Gemini free-tier quota hits 429 on all models
  const portalCitations: Array<{ title: string; uri: string }> = [
    ...wikiRefs.map((w) => ({ title: w.title, uri: w.uri })),
    {
      title: 'بوابة التعليم الإلكتروني — وزارة التربية والتعليم المصرية',
      uri: 'https://elearning.moe.gov.eg/',
    },
    {
      title: 'بنك المعرفة المصري (EKB)',
      uri: 'https://www.ekb.eg/',
    },
  ];

  const deterministicText =
    wikiRefs.length > 0
      ? [
          `ملخص مرجعي حول: ${fallbackQuery} (بتاريخ ${dateCtx.todayIso})`,
          '',
          ...wikiRefs.map(
            (r, idx) =>
              `### ${idx + 1}. ${r.title.replace(/^ويكيبيديا العربية:\s*/, '')}\n${
                r.extract || r.snippet || 'مرجع تعليمي ذو صلة بالموضوع.'
              }`
          ),
          '',
          '### المصادر التعليمية الرسمية المقترحة للمراجعة:',
          '- بوابة التعليم الإلكتروني لوزارة التربية والتعليم المصرية (elearning.moe.gov.eg)',
          '- بنك المعرفة المصري (ekb.eg)',
        ].join('\n')
      : [
          `مرجع البحث السريع حول: ${fallbackQuery} (بتاريخ ${dateCtx.todayIso})`,
          '',
          'تعذر الوصول مؤقتاً إلى خدمة Google Search الحية بسبب تجاوز الحد المجاني الفوري للطلبات (429)، كما لم تتوفر نتائج مباشرة مطابقة لعبارة البحث في ويكيبيديا العربية.',
          'يمكنك إعادة المحاولة بعد قليل أو فتح الروابط الرسمية أدناه مباشرة.',
        ].join('\n');

  return {
    text: deterministicText,
    citations: portalCitations,
    searchQueries: [],
    searchedAtIso: dateCtx.todayIso,
    searchedAtArabic: dateCtx.todayArabic,
    groundingVerified: false,
    usedFallback: true,
    fallbackNotice:
      'تم بلوغ الحد المجاني المؤقت لنموذج Google Gemini حالياً (429)، لذا تم جلب المراجع المباشرة من ويكيبيديا العربية وبوابات التعليم الرسمية دون انقطاع.',
  };
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isOwner: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedUser;
}

async function verifyFirebaseBearer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً للوصول إلى هذه الخدمة.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    req.authUser = {
      uid: decoded.uid,
      email,
      emailVerified,
      isOwner: email === OWNER_EMAIL && emailVerified,
    };
    next();
  } catch (err) {
    console.error('Firebase token verification failed:', err);
    res.status(401).json({ error: 'انتهت صلاحية الجلسة أو الرمز غير صالح.' });
  }
}

async function verifyTeacherViaFirestore(
  token: string,
  user: VerifiedUser,
  requiredPermissions?: string | string[]
): Promise<boolean> {
  if (user.isOwner) return true;
  if (!user.emailVerified) return false;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents/teachers/${encodeURIComponent(user.uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as {
      fields?: {
        active?: { booleanValue?: boolean };
        permissions?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
      };
    };
    if (!data.fields?.active?.booleanValue) return false;
    if (!requiredPermissions) return true;
    const required = Array.isArray(requiredPermissions)
      ? requiredPermissions
      : [requiredPermissions];
    if (required.length === 0) return true;
    const assigned = (data.fields?.permissions?.arrayValue?.values || [])
      .map((v) => v.stringValue)
      .filter((v): v is string => Boolean(v));
    return required.some((perm) => assigned.includes(perm));
  } catch {
    return false;
  }
}

interface DiplomaMemberServerContext {
  allowed: boolean;
  isOwner: boolean;
  role: string;
  trackId?: string;
  departmentId?: string;
  assignedTrackIds: string[];
  assignedDepartmentIds: string[];
  assignedCourseIds: string[];
  adminPermissions: string[];
}

async function getDiplomaMemberContextViaFirestore(
  token: string,
  user: VerifiedUser
): Promise<DiplomaMemberServerContext> {
  if (user.isOwner) {
    return {
      allowed: true,
      isOwner: true,
      role: 'owner',
      assignedTrackIds: [],
      assignedDepartmentIds: [],
      assignedCourseIds: [],
      adminPermissions: [
        'sources',
        'exams',
        'tasks',
        'notices',
        'qna',
        'practicum',
        'content_approval',
        'students_manage',
        'dept_reports',
        'curriculum_manage',
        'videos_whiteboard',
        'competitions_manage',
        'admins_manage',
      ],
    };
  }
  if (!user.emailVerified) {
    return {
      allowed: false,
      isOwner: false,
      role: 'none',
      assignedTrackIds: [],
      assignedDepartmentIds: [],
      assignedCourseIds: [],
      adminPermissions: [],
    };
  }
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents/diplomaMembers/${encodeURIComponent(user.uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) {
      return {
        allowed: false,
        isOwner: false,
        role: 'none',
        assignedTrackIds: [],
        assignedDepartmentIds: [],
        assignedCourseIds: [],
        adminPermissions: [],
      };
    }
    const data = (await resp.json()) as {
      fields?: {
        active?: { booleanValue?: boolean };
        role?: { stringValue?: string };
        adminExpiresAt?: { stringValue?: string };
        trackId?: { stringValue?: string };
        departmentId?: { stringValue?: string };
        assignedTrackIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        assignedDepartmentIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        assignedCourseIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        adminPermissions?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
      };
    };
    const active = Boolean(data.fields?.active?.booleanValue);
    const readStrArr = (arr?: { arrayValue?: { values?: Array<{ stringValue?: string }> } }) =>
      (arr?.arrayValue?.values || []).map((v) => v.stringValue || '').filter(Boolean);
    const rawRole = data.fields?.role?.stringValue || 'member';
    const expiresStr = data.fields?.adminExpiresAt?.stringValue;
    const expiresTs = expiresStr ? Date.parse(expiresStr) : NaN;
    const isAdminExpired = rawRole !== 'member' && Number.isFinite(expiresTs) && expiresTs <= Date.now();

    return {
      allowed: active,
      isOwner: false,
      role: isAdminExpired ? 'member' : rawRole,
      trackId: data.fields?.trackId?.stringValue || undefined,
      departmentId: data.fields?.departmentId?.stringValue || undefined,
      assignedTrackIds: isAdminExpired ? [] : readStrArr(data.fields?.assignedTrackIds),
      assignedDepartmentIds: isAdminExpired ? [] : readStrArr(data.fields?.assignedDepartmentIds),
      assignedCourseIds: isAdminExpired ? [] : readStrArr(data.fields?.assignedCourseIds),
      adminPermissions: isAdminExpired ? [] : readStrArr(data.fields?.adminPermissions),
    };
  } catch {
    return {
      allowed: false,
      isOwner: false,
      role: 'none',
      assignedTrackIds: [],
      assignedDepartmentIds: [],
      assignedCourseIds: [],
      adminPermissions: [],
    };
  }
}

async function verifyDiplomaAccessViaFirestore(token: string, user: VerifiedUser): Promise<boolean> {
  const ctx = await getDiplomaMemberContextViaFirestore(token, user);
  return ctx.allowed;
}

type ServerUserRole = 'owner' | 'teacher' | 'diploma_member' | 'student' | 'parent' | 'unlinked';

interface UserLinkServerContext {
  role: 'student' | 'parent';
  studentId: string;
  studentIds: string[];
  parentPhone?: string;
}

interface ServerUserContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  isOwner: boolean;
  role: ServerUserRole;
  active: boolean;
  teacherPermissions: string[];
  allowDiplomaAccess: boolean;
  scopedStages: string[];
  scopedDivisionIds: string[];
  scopedSubjects: string[];
  linkedStudentId: string | null;
  linkedStudentIds: string[];
  diplomaRole: string | null;
  diplomaAdminPermissions: string[];
  departmentId?: string;
  assignedDepartmentIds: string[];
  assignedCourseIds: string[];
}

const readFirestoreStrArr = (arr?: { arrayValue?: { values?: Array<{ stringValue?: string }> } }) =>
  (arr?.arrayValue?.values || []).map((v) => v.stringValue || '').filter(Boolean);

async function getTeacherServerDetails(token: string, user: VerifiedUser) {
  if (!user.emailVerified) return null;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents/teachers/${encodeURIComponent(user.uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      fields?: {
        active?: { booleanValue?: boolean };
        allowDiplomaAccess?: { booleanValue?: boolean };
        permissions?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        scopedStages?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        scopedDivisionIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        scopedSubjects?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
      };
    };
    if (!data.fields?.active?.booleanValue) return null;
    return {
      permissions: readFirestoreStrArr(data.fields.permissions),
      allowDiplomaAccess: Boolean(data.fields.allowDiplomaAccess?.booleanValue),
      scopedStages: readFirestoreStrArr(data.fields.scopedStages),
      scopedDivisionIds: readFirestoreStrArr(data.fields.scopedDivisionIds),
      scopedSubjects: readFirestoreStrArr(data.fields.scopedSubjects),
    };
  } catch {
    return null;
  }
}

async function getUserLinkViaFirestore(
  token: string,
  uid: string
): Promise<UserLinkServerContext | null> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents/userLinks/${encodeURIComponent(uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      fields?: {
        role?: { stringValue?: string };
        studentId?: { stringValue?: string };
        studentIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        parentPhone?: { stringValue?: string };
      };
    };
    const rawRole = data.fields?.role?.stringValue;
    if (rawRole !== 'student' && rawRole !== 'parent') return null;
    const studentId = (data.fields?.studentId?.stringValue || '').trim();
    const extraIds = readFirestoreStrArr(data.fields?.studentIds);
    const mergedIds = Array.from(new Set([studentId, ...extraIds].filter(Boolean)));
    if (mergedIds.length === 0) return null;
    return {
      role: rawRole,
      studentId: studentId || mergedIds[0],
      studentIds: mergedIds,
      parentPhone: data.fields?.parentPhone?.stringValue || undefined,
    };
  } catch {
    return null;
  }
}

async function resolveServerUserContext(
  token: string,
  user: VerifiedUser
): Promise<ServerUserContext> {
  if (user.isOwner) {
    const dipOwner = await getDiplomaMemberContextViaFirestore(token, user);
    return {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      isOwner: true,
      role: 'owner',
      active: true,
      teacherPermissions: [
        'students',
        'attendance',
        'payments',
        'library',
        'exams',
        'announcements',
        'settings',
        'teacher_diploma',
      ],
      allowDiplomaAccess: true,
      scopedStages: [],
      scopedDivisionIds: [],
      scopedSubjects: [],
      linkedStudentId: null,
      linkedStudentIds: [],
      diplomaRole: 'owner',
      diplomaAdminPermissions: dipOwner.adminPermissions,
      assignedDepartmentIds: [],
      assignedCourseIds: [],
    };
  }

  if (!user.emailVerified) {
    return {
      uid: user.uid,
      email: user.email,
      emailVerified: false,
      isOwner: false,
      role: 'unlinked',
      active: false,
      teacherPermissions: [],
      allowDiplomaAccess: false,
      scopedStages: [],
      scopedDivisionIds: [],
      scopedSubjects: [],
      linkedStudentId: null,
      linkedStudentIds: [],
      diplomaRole: null,
      diplomaAdminPermissions: [],
      assignedDepartmentIds: [],
      assignedCourseIds: [],
    };
  }

  const teacherInfo = await getTeacherServerDetails(token, user);
  if (teacherInfo) {
    const canDip =
      teacherInfo.allowDiplomaAccess || teacherInfo.permissions.includes('teacher_diploma');
    const dipCtx = canDip ? await getDiplomaMemberContextViaFirestore(token, user) : null;
    return {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      isOwner: false,
      role: 'teacher',
      active: true,
      teacherPermissions: teacherInfo.permissions,
      allowDiplomaAccess: canDip,
      scopedStages: teacherInfo.scopedStages,
      scopedDivisionIds: teacherInfo.scopedDivisionIds,
      scopedSubjects: teacherInfo.scopedSubjects,
      linkedStudentId: null,
      linkedStudentIds: [],
      diplomaRole: dipCtx?.allowed ? dipCtx.role : null,
      diplomaAdminPermissions: dipCtx?.allowed ? dipCtx.adminPermissions : [],
      departmentId: dipCtx?.departmentId,
      assignedDepartmentIds: dipCtx?.assignedDepartmentIds || [],
      assignedCourseIds: dipCtx?.assignedCourseIds || [],
    };
  }

  const dipCtx = await getDiplomaMemberContextViaFirestore(token, user);
  if (dipCtx.allowed) {
    return {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      isOwner: false,
      role: 'diploma_member',
      active: true,
      teacherPermissions: [],
      allowDiplomaAccess: true,
      scopedStages: [],
      scopedDivisionIds: [],
      scopedSubjects: [],
      linkedStudentId: null,
      linkedStudentIds: [],
      diplomaRole: dipCtx.role,
      diplomaAdminPermissions: dipCtx.adminPermissions,
      departmentId: dipCtx.departmentId,
      assignedDepartmentIds: dipCtx.assignedDepartmentIds,
      assignedCourseIds: dipCtx.assignedCourseIds,
    };
  }

  const linkCtx = await getUserLinkViaFirestore(token, user.uid);
  if (linkCtx) {
    return {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      isOwner: false,
      role: linkCtx.role,
      active: true,
      teacherPermissions: [],
      allowDiplomaAccess: false,
      scopedStages: [],
      scopedDivisionIds: [],
      scopedSubjects: [],
      linkedStudentId: linkCtx.studentId,
      linkedStudentIds: linkCtx.studentIds,
      diplomaRole: null,
      diplomaAdminPermissions: [],
      assignedDepartmentIds: [],
      assignedCourseIds: [],
    };
  }

  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    isOwner: false,
    role: 'unlinked',
    active: false,
    teacherPermissions: [],
    allowDiplomaAccess: false,
    scopedStages: [],
    scopedDivisionIds: [],
    scopedSubjects: [],
    linkedStudentId: null,
    linkedStudentIds: [],
    diplomaRole: null,
    diplomaAdminPermissions: [],
    assignedDepartmentIds: [],
    assignedCourseIds: [],
  };
}

async function verifyPortalOrStaffAccessViaFirestore(
  token: string,
  user: VerifiedUser,
  options: { allowParent: boolean; requiredStudentId?: string }
): Promise<{ allowed: boolean; ctx: ServerUserContext; reason?: string }> {
  const ctx = await resolveServerUserContext(token, user);
  if (!ctx.emailVerified) {
    return { allowed: false, ctx, reason: 'يرجى تأكيد البريد الإلكتروني أولاً.' };
  }
  if (ctx.role === 'owner' || ctx.role === 'teacher' || ctx.role === 'diploma_member') {
    return { allowed: true, ctx };
  }
  if (ctx.role === 'student') {
    if (options.requiredStudentId && !ctx.linkedStudentIds.includes(options.requiredStudentId)) {
      return { allowed: false, ctx, reason: 'هذا المعرّف لا يتبع حساب الطالب المسجل.' };
    }
    return { allowed: true, ctx };
  }
  if (ctx.role === 'parent') {
    if (!options.allowParent) {
      return {
        allowed: false,
        ctx,
        reason: 'حساب ولي الأمر مخصص للمتابعة والاطلاع فقط ولا يُسمح فيه بإجراء الاختبارات أو التدريبات.',
      };
    }
    if (options.requiredStudentId && !ctx.linkedStudentIds.includes(options.requiredStudentId)) {
      return { allowed: false, ctx, reason: 'الطالب المحدد غير مرتبط بحساب ولي الأمر هذا.' };
    }
    return { allowed: true, ctx };
  }
  return {
    allowed: false,
    ctx,
    reason: 'حسابك غير مرتبط ببوابة طالب أو معلم بعد. يرجى إتمام ربط الكود أو انتظار اعتماد الطلب.',
  };
}

const rateLimitStore = new Map<string, number[]>();

function rateLimitApi(bucket: string, maxRequests: number, windowMs: number) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const actor = req.authUser?.uid || req.ip || 'anon';
    const key = `${bucket}:${actor}`;
    const now = Date.now();
    const recent = (rateLimitStore.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'تم تجاوز الحد المسموح للطلبات مؤقتاً، يرجى الانتظار قليلاً ثم المحاولة.',
      });
      return;
    }
    recent.push(now);
    rateLimitStore.set(key, recent);
    if (rateLimitStore.size > 5000) {
      for (const [k, list] of rateLimitStore.entries()) {
        if (list.length === 0 || now - list[list.length - 1] >= windowMs) {
          rateLimitStore.delete(k);
        }
      }
    }
    next();
  };
}

function sealData(payload: unknown): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SEAL_KEY, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString('base64');
}

function unsealData<T>(sealed: string): T {
  const raw = Buffer.from(sealed, 'base64');
  const iv = raw.subarray(0, 12);
  const authTag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', SEAL_KEY, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted) as T;
}

function signReceipt(payload: Record<string, unknown>): string {
  const data = JSON.stringify(payload);
  const sig = crypto.createHmac('sha256', SEAL_KEY).update(data).digest('hex');
  return Buffer.from(JSON.stringify({ payload, sig })).toString('base64');
}

function verifyReceiptSignature(receiptB64: string): { valid: boolean; payload?: Record<string, unknown> } {
  try {
    const parsed = JSON.parse(Buffer.from(receiptB64, 'base64').toString('utf8')) as {
      payload: Record<string, unknown>;
      sig: string;
    };
    const expected = crypto.createHmac('sha256', SEAL_KEY).update(JSON.stringify(parsed.payload)).digest('hex');
    const valid = crypto.timingSafeEqual(Buffer.from(parsed.sig, 'hex'), Buffer.from(expected, 'hex'));
    return valid ? { valid: true, payload: parsed.payload } : { valid: false };
  } catch {
    return { valid: false };
  }
}

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.pptx',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.rtf',
  '.html',
  '.htm',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);
const ALLOWED_MIME_PREFIXES = ['image/', 'text/', 'application/pdf'];
const ALLOWED_EXACT_MIMES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/acrobat',
  'applications/vnd.pdf',
  'text/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/rtf',
  'application/json',
  'application/octet-stream',
  'binary/octet-stream',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const cleanName = (file.originalname || '').trim();
    const ext = path.extname(cleanName).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    const isGenericBinary =
      !mime || mime === 'application/octet-stream' || mime === 'binary/octet-stream';
    const mimeOk =
      ALLOWED_EXACT_MIMES.has(mime) ||
      ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));

    if (ext && ALLOWED_EXTENSIONS.has(ext)) {
      cb(null, true);
      return;
    }
    if (!ext && (mimeOk || isGenericBinary)) {
      cb(null, true);
      return;
    }
    if (!isGenericBinary && mimeOk) {
      cb(null, true);
      return;
    }
    cb(
      new Error(
        'نوع الملف غير مدعوم. الأنواع المسموحة: PDF, DOCX, PPTX, TXT, MD, CSV, RTF, PNG, JPG, WEBP.'
      )
    );
  },
});

function handleMulterUploadError(err: unknown, res: Response): void {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '');
    if (code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: 'حجم الملف يتجاوز الحد المسموح (50 ميجابايت). يرجى ضغط الملف أو تقسيمه والمحاولة مرة أخرى.',
      });
      return;
    }
    if (code === 'LIMIT_UNEXPECTED_FILE') {
      res.status(400).json({ error: 'حقل الملف المرسل غير صحيح.' });
      return;
    }
  }
  const msg = err instanceof Error ? err.message : 'فشل رفع الملف.';
  res.status(400).json({ error: msg || 'فشل رفع الملف.' });
}

const OBJECTIVE_TYPES = new Set([
  'اختر الإجابة الصحيحة',
  'صح وخطأ',
  'أكمل',
  'التوصيل',
  'الترتيب',
]);

function normalizeArabicText(value: string): string {
  return String(value || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizeArabicDigits(value: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  return String(value || '').replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)));
}

function decodeTextBuffer(buf: Buffer): string {
  if (!buf || buf.length === 0) return '';
  // UTF-8 BOM
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8').trim();
  }
  // UTF-16 LE BOM
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buf.subarray(2)).trim();
  }
  // UTF-16 BE BOM
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.alloc(buf.length - 2);
    for (let i = 2; i + 1 < buf.length; i += 2) {
      swapped[i - 2] = buf[i + 1];
      swapped[i - 1] = buf[i];
    }
    return new TextDecoder('utf-16le').decode(swapped).trim();
  }
  // Strict UTF-8 check before Windows-1256 fallback
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).trim();
  } catch {
    try {
      return new TextDecoder('windows-1256').decode(buf).trim();
    } catch {
      return buf.toString('utf8').trim();
    }
  }
}

function stripPdfPageMarkers(raw: string): string {
  return String(raw || '')
    .replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gim, '')
    .replace(/--\s*\d+\s+of\s+\d+\s*--/gi, '')
    .trim();
}

function normalizePdfExtractedText(raw: string): string {
  return stripPdfPageMarkers(raw)
    .normalize('NFKC')
    .replace(/\u0000/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function hasMeaningfulDocumentText(raw: string): boolean {
  const cleaned = normalizePdfExtractedText(raw);
  if (!cleaned) return false;
  const replacementCount = (cleaned.match(/\uFFFD/g) || []).length;
  if (cleaned.length > 0 && replacementCount / cleaned.length > 0.25) return false;
  const meaningfulChars =
    cleaned.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFFa-zA-Z0-9]/g) || [];
  return meaningfulChars.length >= 10;
}

function sliceValidPdfBuffer(buf: Buffer): Buffer {
  if (!buf || buf.length === 0) return buf;
  const searchSlice = buf.subarray(0, Math.min(buf.length, 4096));
  const magicIdx = searchSlice.indexOf(Buffer.from('%PDF-'));
  return magicIdx > 0 ? buf.subarray(magicIdx) : buf;
}

async function extractPdfBufferWithPdfParse(buf: Buffer): Promise<string> {
  const cleanBuf = sliceValidPdfBuffer(buf);
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({ data: cleanBuf });
  try {
    const pdfData = await parser.getText();
    return normalizePdfExtractedText(pdfData.text || '');
  } finally {
    await parser.destroy().catch(() => {});
  }
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

async function extractPptxText(buf: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });
  const chunks: string[] = [];
  for (const slideName of slideFiles) {
    const xml = await zip.files[slideName].async('string');
    const matches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/gi))
      .map((m) => decodeXmlEntities(m[1]).trim())
      .filter(Boolean);
    if (matches.length > 0) {
      chunks.push(matches.join(' '));
    }
  }
  return chunks.join('\n\n').trim();
}

function extractRtfOrHtmlText(raw: string, ext: string): string {
  if (ext === '.html' || ext === '.htm') {
    return decodeXmlEntities(
      raw
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<\/(p|div|li|tr|h[1-6]|br)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  // RTF basic plain text extraction + unicode escapes \uN?
  return raw
    .replace(/\\u(-?\d+)\??/g, (_m, codeStr) => {
      const code = Number(codeStr);
      const normalized = code < 0 ? code + 65536 : code;
      return String.fromCharCode(normalized);
    })
    .replace(/\\par\b/g, '\n')
    .replace(/\\line\b/g, '\n')
    .replace(/\\tab\b/g, ' ')
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function safeParseAiJson<T>(rawText: string | undefined, fallback: T): T {
  const raw = String(rawText || '').trim();
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Try extracting bounded JSON structure
    const isArrayFallback = Array.isArray(fallback);
    const startChar = isArrayFallback ? '[' : '{';
    const endChar = isArrayFallback ? ']' : '}';
    const startIdx = cleaned.indexOf(startChar);
    if (startIdx < 0) return fallback;
    const endIdx = cleaned.lastIndexOf(endChar);
    if (endIdx > startIdx) {
      try {
        return JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as T;
      } catch {
        // continue to object recovery for truncated arrays
      }
    }
    if (isArrayFallback) {
      const recovered: unknown[] = [];
      let depth = 0;
      let inStr = false;
      let escaped = false;
      let objStart = -1;
      for (let i = startIdx; i < cleaned.length; i++) {
        const ch = cleaned[i];
        if (inStr) {
          if (escaped) escaped = false;
          else if (ch === '\\') escaped = true;
          else if (ch === '"') inStr = false;
          continue;
        }
        if (ch === '"') {
          inStr = true;
          continue;
        }
        if (ch === '{') {
          if (depth === 0) objStart = i;
          depth++;
        } else if (ch === '}') {
          depth--;
          if (depth === 0 && objStart >= 0) {
            try {
              recovered.push(JSON.parse(cleaned.slice(objStart, i + 1)));
            } catch {
              // ignore malformed object
            }
            objStart = -1;
          }
        }
      }
      if (recovered.length > 0) {
        return recovered as unknown as T;
      }
    }
    return fallback;
  }
}

interface ParsedStructuredDiplomaQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctAnswer: string;
  explanation: string;
  focusTip: string;
  courseName: string;
  hasExplicitAnswer: boolean;
}

function mapLetterToOptionIndex(letterRaw: string): number {
  const ch = normalizeArabicText(letterRaw).replace(/[^ا-يa-z]/g, '');
  if (!ch) return -1;
  const first = ch[0];
  if (first === 'ا' || first === 'a') return 0;
  if (first === 'ب' || first === 'b') return 1;
  if (first === 'ج' || first === 'c') return 2;
  if (first === 'د' || first === 'd') return 3;
  return -1;
}

function extractAnswerKeyMap(text: string): Map<number, number> {
  const map = new Map<number, number>();
  const normalized = normalizeArabicDigits(text);
  const keyHeaderMatch = normalized.search(
    /(?:مفتاح\s+الإجابات|مفتاح\s+الاجابات|الإجابات\s+الصحيحة|الاجابات\s+الصحيحة|نموذج\s+الإجابة|نموذج\s+الاجابة)/i
  );
  if (keyHeaderMatch < 0) return map;
  const keySection = normalized.slice(keyHeaderMatch);
  const pairRegex =
    /(?:^|[\s،,;|\n])\(?\s*(\d{1,3})\s*\)?\s*(?:[.\-:\)]|\s)\s*\(?\s*([أإآاابجدهـa-dA-D])\s*\)?(?=$|[\s،,;|\n\-\.\):])/gm;
  let m: RegExpExecArray | null;
  while ((m = pairRegex.exec(keySection)) !== null) {
    const qNum = parseInt(m[1], 10);
    const optIdx = mapLetterToOptionIndex(m[2]);
    if (Number.isFinite(qNum) && qNum > 0 && optIdx >= 0) {
      map.set(qNum, optIdx);
    }
  }
  return map;
}

function parseStructuredArabicQuestions(
  rawText: string,
  courseName: string
): {
  questions: ParsedStructuredDiplomaQuestion[];
  hasMissingAnswers: boolean;
} {
  const text = normalizeArabicDigits(stripPdfPageMarkers(rawText)).replace(/\r\n/g, '\n');
  const answerKeyMap = extractAnswerKeyMap(text);

  // Exclude trailing answer key section when scanning question blocks
  const keyHeaderIdx = text.search(
    /(?:^|\n)[^\n]{0,20}(?:مفتاح\s+الإجابات|مفتاح\s+الاجابات|الإجابات\s+الصحيحة|الاجابات\s+الصحيحة|نموذج\s+الإجابة|نموذج\s+الاجابة)/i
  );
  const body = keyHeaderIdx > 100 ? text.slice(0, keyHeaderIdx) : text;

  const lines = body.split('\n');
  interface DraftBlock {
    qNum: number | null;
    lines: string[];
  }
  const blocks: DraftBlock[] = [];
  let current: DraftBlock | null = null;
  const qStartRegex = /^\s*(?:س\s*)?(\d{1,3})\s*[\.\-\):]\s+(.+)$/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(qStartRegex);
    // Avoid mistaking numbered summary bullet for option if it starts with option marker
    if (match && !/^\s*[أابجد]\s*[\)\.\-:]/.test(line)) {
      if (current) blocks.push(current);
      current = { qNum: parseInt(match[1], 10), lines: [match[2].trim()] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) blocks.push(current);

  const parsed: ParsedStructuredDiplomaQuestion[] = [];
  let missingCount = 0;

  for (let idx = 0; idx < blocks.length; idx++) {
    const blk = blocks[idx];
    const joined = blk.lines.join('\n');

    // Check inline answer hint if present
    let inlineAnsIdx = -1;
    const inlineAnsMatch = joined.match(
      /(?:الإجابة(?:\s+الصحيحة)?|الاجابة(?:\s+الصحيحة)?|الحل)\s*[:\-]?\s*\(?\s*([أإآابجدa-dA-D]|صح|خطأ)\s*\)?/i
    );
    const cleanedBlockText = joined
      .replace(
        /(?:^|\n)\s*(?:الإجابة(?:\s+الصحيحة)?|الاجابة(?:\s+الصحيحة)?|الحل)\s*[:\-]?.*/gi,
        ''
      )
      .trim();

    if (inlineAnsMatch) {
      const token = inlineAnsMatch[1];
      if (token === 'صح') inlineAnsIdx = 0;
      else if (token === 'خطأ') inlineAnsIdx = 1;
      else inlineAnsIdx = mapLetterToOptionIndex(token);
    }

    // Extract options: أ) / ب) / ج) / د) (supports newline or inline)
    const optionMarkerRegex =
      /(?:^|\s|\n)(?:\(?([أابجد])\s*[\)\.\-:]|\(([a-dA-D])\)|([a-dA-D])[\)\.])\s+/gm;
    const markerHits: Array<{ letter: string; start: number; contentStart: number }> = [];
    let om: RegExpExecArray | null;
    while ((om = optionMarkerRegex.exec(cleanedBlockText)) !== null) {
      const letter = om[1] || om[2] || om[3] || '';
      const markerStart = om.index + (om[0].startsWith('\n') || om[0].startsWith(' ') ? 1 : 0);
      markerHits.push({
        letter,
        start: markerStart,
        contentStart: om.index + om[0].length,
      });
    }

    let promptText = '';
    let options: string[] = [];

    if (markerHits.length >= 2) {
      promptText = cleanedBlockText.slice(0, markerHits[0].start).trim();
      const orderedOpts: Array<{ idx: number; text: string }> = [];
      for (let k = 0; k < markerHits.length; k++) {
        const cur = markerHits[k];
        const nextStart = k + 1 < markerHits.length ? markerHits[k + 1].start : cleanedBlockText.length;
        const optText = cleanedBlockText.slice(cur.contentStart, nextStart).replace(/\s+/g, ' ').trim();
        const optSlot = mapLetterToOptionIndex(cur.letter);
        if (optText && optSlot >= 0) {
          orderedOpts.push({ idx: optSlot, text: optText });
        }
      }
      if (orderedOpts.length >= 2) {
        options = orderedOpts.slice(0, 4).map((o) => o.text);
      }
    } else if (/(?:\(\s*صح\s*(?:أم|أو|\/)\s*خطأ\s*\)|صح\s*\/\s*خطأ|صواب\s*\/\s*خطأ)/i.test(cleanedBlockText)) {
      promptText = cleanedBlockText
        .replace(/(?:\(\s*صح\s*(?:أم|أو|\/)\s*خطأ\s*\)|صح\s*\/\s*خطأ|صواب\s*\/\s*خطأ)/gi, '')
        .trim();
      options = ['صح', 'خطأ'];
    }

    if (!promptText || options.length < 2) continue;

    const mappedKeyIdx = blk.qNum !== null && answerKeyMap.has(blk.qNum) ? answerKeyMap.get(blk.qNum)! : -1;
    const resolvedIdx = inlineAnsIdx >= 0 ? inlineAnsIdx : mappedKeyIdx;
    const hasExplicitAnswer = resolvedIdx >= 0 && resolvedIdx < options.length;
    if (!hasExplicitAnswer) missingCount++;
    const safeIdx = hasExplicitAnswer ? resolvedIdx : 0;

    parsed.push({
      id: `dqp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      prompt: promptText.replace(/\s+/g, ' ').trim(),
      options,
      correctIndex: safeIdx,
      correctAnswer: options[safeIdx],
      explanation: hasExplicitAnswer ? `الإجابة المعتمدة وفق مفتاح الأسئلة: ${options[safeIdx]}` : '',
      focusTip: hasExplicitAnswer ? `تذكّر: ${options[safeIdx]}` : '',
      courseName,
      hasExplicitAnswer,
    });
  }

  return {
    questions: parsed,
    hasMissingAnswers: missingCount > 0,
  };
}

interface GeneratedQuestionItem {
  id: string;
  type: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  points: number;
  difficulty: 'easy' | 'medium' | 'hard';
  skill?: string;
  unit?: string;
  lesson?: string;
}

interface SealedAnswerEntry {
  id: string;
  type: string;
  correctAnswer: string;
  points: number;
  explanation?: string;
  skill?: string;
  lesson?: string;
  unit?: string;
  prompt?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
}

async function generateStructuredQuestions(params: {
  stage: string;
  grade: string;
  system: string;
  subject: string;
  unit?: string;
  lesson?: string;
  sourceText: string;
  questionCount: number;
  questionTypes: string[];
  totalMarks: number;
  strictSourceOnly?: boolean;
  difficultyMix?: { easy: number; medium: number; hard: number };
  targetSkills?: string[];
  lessonWeights?: Array<{ lesson: string; unit?: string; weightPct: number }>;
  excludePrompts?: string[];
}): Promise<{ questions: GeneratedQuestionItem[]; totalTokensUsed: number }> {
  const ai = getGeminiClient();
  const count = Math.min(200, Math.max(1, Number(params.questionCount) || 10));
  const typesList =
    Array.isArray(params.questionTypes) && params.questionTypes.length > 0
      ? params.questionTypes
      : ['اختر الإجابة الصحيحة', 'صح وخطأ', 'بم تفسر؟'];

  const allQuestions: GeneratedQuestionItem[] = [];
  const seenPrompts = new Set<string>(
    (params.excludePrompts || []).map((p) => normalizeArabicText(p)).filter(Boolean)
  );
  const batchSize = 25;
  const batches = Math.ceil(count / batchSize);
  let totalTokensUsed = 0;
  const trimmedContext = String(params.sourceText || '').trim().slice(0, 65000);

  const mixText = params.difficultyMix
    ? `توزيع الصعوبة المطلوب تقريباً: سهل ${params.difficultyMix.easy}%، متوسط ${params.difficultyMix.medium}%، صعب ${params.difficultyMix.hard}%.`
    : 'نوّع بين مستويات الصعوبة (easy / medium / hard).';

  const skillsText =
    params.targetSkills && params.targetSkills.length > 0
      ? `المهارات المعرفية المستهدفة (وزّعها في حقل skill): ${params.targetSkills.join('، ')}.`
      : 'حدد المهارة المعرفية المناسبة لكل سؤال في حقل skill (مثل: الفهم والاستيعاب، الاستنتاج والتحليل، التذكر والحفظ، التطبيق النحوي واللغوي، التفسير والسببية).';

  const weightsText =
    params.lessonWeights && params.lessonWeights.length > 0
      ? `أوزان الدروس في هذا الامتحان:\n${params.lessonWeights
          .map((w) => `- ${w.unit ? `${w.unit} / ` : ''}${w.lesson}: ${w.weightPct}%`)
          .join('\n')}`
      : '';

  for (let b = 0; b < batches; b++) {
    const remaining = count - allQuestions.length;
    if (remaining <= 0) break;
    const currentBatchCount = Math.min(batchSize, remaining);
    const existingSnippet =
      allQuestions.length > 0
        ? `\nتجنب تكرار هذه الأسئلة:\n${allQuestions
            .slice(-20)
            .map((q) => `- ${q.prompt}`)
            .join('\n')}`
        : '';

    const prompt = `أنت خبير تربوي متخصص في وضع امتحانات المنهج المصري والأزهري للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜.
البيانات التعليمية:
- المرحلة: ${params.stage || 'عام'}
- الصف: ${params.grade}
- النظام التعليمي: ${params.system || 'التربية والتعليم'}
- المادة: ${params.subject}
${params.unit ? `- الوحدة: ${params.unit}` : ''}
${params.lesson ? `- الدرس: ${params.lesson}` : ''}
- عدد الأسئلة المطلوب في هذه الدفعة: ${currentBatchCount} سؤالاً بالضبط.
- أنواع الأسئلة المسموحة فقط: ${typesList.join('، ')}.
- ${mixText}
- ${skillsText}
${weightsText}
- السياسة المعرفية: ${
      params.strictSourceOnly
        ? 'التزم التزاماً صارماً بالمحتوى المرفق أدناه ولا تخرج عنه أبداً.'
        : 'اعتمد على المحتوى المرفق كمرجع أساسي مع السماح بأسئلة من نفس المنهج المصري للصف المحدد.'
    }

تعليمات الصياغة:
1. لغة عربية فصحى سليمة واضحة ومناسبة لعمر الطالب والصف الدراسي.
2. لكل سؤال من نوع "اختر الإجابة الصحيحة": ضع 4 اختيارات واضحة في options، واكتب النص الدقيق للإجابة الصحيحة داخل correctAnswer بحيث يطابق أحد الاختيارات الأربعة تماماً.
3. لكل سؤال من نوع "صح وخطأ": ضع ["صح", "خطأ"] في options، واكتب "صح" أو "خطأ" في correctAnswer.
4. لباقي الأنواع (أكمل، بم تفسر؟، ما النتائج المترتبة على؟، قارن، ما المقصود؟، أسئلة مقالية، التوصيل، الترتيب، أسئلة شفهية، أنشطة وتطبيقات): اترك options مصفوفة فارغة []، واكتب نموذج الإجابة الدقيق في correctAnswer.
5. حدد اسم الدرس الدقيق لكل سؤال في حقل lesson واسم المهارة في حقل skill.
6. لا تكرر أي سؤال.
${existingSnippet}

المحتوى المصدر من المكتبة:
"""
${trimmedContext || `منهج ${params.subject} - ${params.grade} ${params.unit || ''} ${params.lesson || ''}`}
"""`;

    const response = await generateContentWithSmartFallback(ai, {
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING, description: 'نوع السؤال من القائمة المطلوبة' },
              prompt: { type: Type.STRING, description: 'نص السؤال واضحاً باللغة العربية' },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'الاختيارات لأسئلة الاختيار أو صح وخطأ، وفارغة للمقالي',
              },
              correctAnswer: { type: Type.STRING, description: 'الإجابة الصحيحة النموذجية' },
              explanation: { type: Type.STRING, description: 'توضيح تربوي موجز للإجابة' },
              difficulty: { type: Type.STRING, description: 'easy or medium or hard' },
              skill: { type: Type.STRING, description: 'المهارة المعرفية المقاسة' },
              lesson: { type: Type.STRING, description: 'اسم الدرس التابع له السؤال' },
              unit: { type: Type.STRING, description: 'اسم الوحدة التابع لها السؤال' },
            },
            required: ['type', 'prompt', 'options', 'correctAnswer', 'explanation', 'difficulty', 'skill'],
          },
        },
      },
    });

    totalTokensUsed += response.usageMetadata?.totalTokenCount || 0;
    const parsed = safeParseAiJson<
      Array<{
        type: string;
        prompt: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
        difficulty: string;
        skill?: string;
        lesson?: string;
        unit?: string;
      }>
    >(response.text, []);

    for (const item of parsed) {
      const norm = normalizeArabicText(item.prompt);
      if (!norm || seenPrompts.has(norm)) continue;
      seenPrompts.add(norm);
      allQuestions.push({
        id: `q_${Date.now()}_${allQuestions.length + 1}_${Math.random().toString(36).slice(2, 6)}`,
        type: item.type,
        prompt: item.prompt.trim(),
        options: Array.isArray(item.options) ? item.options : [],
        correctAnswer: (item.correctAnswer || '').trim(),
        explanation: (item.explanation || '').trim(),
        points: 1,
        difficulty: item.difficulty === 'easy' || item.difficulty === 'hard' ? item.difficulty : 'medium',
        skill: (item.skill || params.targetSkills?.[0] || 'الفهم والاستيعاب').trim(),
        lesson: (item.lesson || params.lesson || '').trim(),
        unit: (item.unit || params.unit || '').trim(),
      });
      if (allQuestions.length >= count) break;
    }
  }

  const totalM = Math.max(allQuestions.length, Number(params.totalMarks) || allQuestions.length);
  if (allQuestions.length > 0) {
    const base = Math.floor((totalM / allQuestions.length) * 2) / 2;
    let distributed = 0;
    for (let i = 0; i < allQuestions.length; i++) {
      if (i === allQuestions.length - 1) {
        allQuestions[i].points = Math.max(0.5, Number((totalM - distributed).toFixed(1)));
      } else {
        allQuestions[i].points = Math.max(0.5, base);
        distributed += allQuestions[i].points;
      }
    }
  }

  return { questions: allQuestions, totalTokensUsed };
}

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use(cookieParser());
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverTimeMs: Date.now(),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  });

  // Authoritative Server-Side Role & Session Verification (RBAC Source of Truth)
  app.get(
    '/api/auth/session',
    verifyFirebaseBearer,
    rateLimitApi('auth_session', 90, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const ctx = await resolveServerUserContext(token, req.authUser!);
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          authenticated: true,
          serverTimeMs: Date.now(),
          ...ctx,
        });
      } catch (err) {
        console.error('Auth session verification error:', err);
        res.status(500).json({ error: 'تعذر التحقق من صلاحيات الجلسة على الخادم.' });
      }
    }
  );

  app.post(
    '/api/auth/verify-scope',
    verifyFirebaseBearer,
    rateLimitApi('auth_scope', 90, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const { requiredRole, studentId, teacherPermission } = (req.body || {}) as {
          requiredRole?: ServerUserRole;
          studentId?: string;
          teacherPermission?: string;
        };
        const ctx = await resolveServerUserContext(token, req.authUser!);
        let allowed = ctx.emailVerified && ctx.role !== 'unlinked';
        let reason = '';

        if (!ctx.emailVerified) {
          allowed = false;
          reason = 'يرجى تأكيد البريد الإلكتروني أولاً.';
        } else if (requiredRole) {
          if (requiredRole === 'owner') {
            allowed = ctx.isOwner;
            if (!allowed) reason = 'هذه المساحة مخصصة لمالك المنصة فقط.';
          } else if (requiredRole === 'teacher') {
            allowed =
              ctx.isOwner ||
              (ctx.role === 'teacher' &&
                (!teacherPermission || ctx.teacherPermissions.includes(teacherPermission)));
            if (!allowed) reason = 'صلاحيات المعلم غير متوفرة لهذا القسم.';
          } else if (requiredRole === 'diploma_member') {
            allowed = ctx.isOwner || ctx.role === 'diploma_member' || ctx.allowDiplomaAccess;
            if (!allowed) reason = 'هذا القسم مخصص لأعضاء الدبلومة التربوية المصرّح لهم فقط.';
          } else if (requiredRole === 'student' || requiredRole === 'parent') {
            allowed =
              ctx.isOwner ||
              ctx.role === 'teacher' ||
              (ctx.role === requiredRole &&
                (!studentId || ctx.linkedStudentIds.includes(studentId)));
            if (!allowed) reason = 'غير مصرح بالوصول إلى بيانات هذا الطالب.';
          }
        }

        res.setHeader('Cache-Control', 'no-store');
        res.json({ allowed, reason, role: ctx.role, isOwner: ctx.isOwner });
      } catch {
        res.status(500).json({ allowed: false, reason: 'تعذر التحقق من الصلاحية على الخادم.' });
      }
    }
  );

  app.get('/api/sql/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user?.uid;
      const email = req.user?.email || '';
      if (!uid) {
        res.status(401).json({ error: 'غير مصرح — يرجى تسجيل الدخول أولاً.' });
        return;
      }
      const user = await getOrCreateUser(uid, email, req.user?.name || null);
      res.json({ user });
    } catch {
      res.status(500).json({ error: 'تعذر مزامنة ملف المستخدم في قاعدة البيانات.' });
    }
  });

  app.get('/api/sql/records', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        res.status(401).json({ error: 'غير مصرح — يرجى تسجيل الدخول أولاً.' });
        return;
      }
      const records = await getSqlRecordsForUser(uid);
      res.json({ records });
    } catch {
      res.status(500).json({ error: 'تعذر جلب السجلات من قاعدة البيانات.' });
    }
  });

  app.post('/api/sql/records', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user?.uid;
      const email = req.user?.email || '';
      if (!uid) {
        res.status(401).json({ error: 'غير مصرح — يرجى تسجيل الدخول أولاً.' });
        return;
      }
      const { category, title, details } = req.body as {
        category?: string;
        title?: string;
        details?: string;
      };
      if (!category || !category.trim() || !title || !title.trim()) {
        res.status(400).json({ error: 'التصنيف والعنوان مطلوبان لحفظ السجل.' });
        return;
      }
      const record = await createSqlRecordForUser({
        uid,
        email,
        displayName: req.user?.name || null,
        category,
        title,
        details: details || null,
      });
      res.status(201).json({ record });
    } catch {
      res.status(500).json({ error: 'تعذر إنشاء السجل في قاعدة البيانات.' });
    }
  });

  app.post(
    '/api/sql/platform/upsert',
    verifyFirebaseBearer,
    rateLimitApi('sql_upsert', 180, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          res.status(403).json({ error: 'مزامنة قاعدة البيانات مخصصة للمعلم أو المالك فقط.' });
          return;
        }
        const { collectionName, docId, payload } = (req.body || {}) as {
          collectionName?: string;
          docId?: string;
          payload?: Record<string, unknown>;
        };
        if (
          !collectionName ||
          !ALLOWED_SQL_PLATFORM_COLLECTIONS.has(collectionName) ||
          !docId ||
          !payload ||
          typeof payload !== 'object' ||
          Array.isArray(payload)
        ) {
          res.status(400).json({ error: 'بيانات السجل المطلوب حفظها غير صالحة.' });
          return;
        }
        const saved = await upsertPlatformRecord({
          uid: req.authUser!.uid,
          email: req.authUser!.email,
          collectionName,
          docId,
          payload,
        });
        res.json({ ok: true, record: saved });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر حفظ السجل في قاعدة البيانات.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/sql/platform/delete',
    verifyFirebaseBearer,
    rateLimitApi('sql_delete', 120, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          res.status(403).json({ error: 'الحذف من قاعدة البيانات مخصص للمعلم أو المالك فقط.' });
          return;
        }
        const { collectionName, docId } = (req.body || {}) as {
          collectionName?: string;
          docId?: string;
        };
        if (!collectionName || !ALLOWED_SQL_PLATFORM_COLLECTIONS.has(collectionName) || !docId) {
          res.status(400).json({ error: 'معرف السجل المطلوب حذفه غير صالح.' });
          return;
        }
        await deletePlatformRecord({ collectionName, docId });
        res.json({ ok: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر حذف السجل من قاعدة البيانات.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/sql/platform/sync-batch',
    verifyFirebaseBearer,
    rateLimitApi('sql_sync_batch', 20, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          res.status(403).json({ error: 'المزامنة الشاملة مخصصة للمعلم أو المالك فقط.' });
          return;
        }
        const { collections, saveSnapshot, snapshotLabel } = (req.body || {}) as {
          collections?: Record<string, Array<Record<string, unknown>>>;
          saveSnapshot?: boolean;
          snapshotLabel?: string;
        };
        if (!collections || typeof collections !== 'object' || Array.isArray(collections)) {
          res.status(400).json({ error: 'تنسيق بيانات المزامنة غير صالح.' });
          return;
        }
        const result = await batchSyncPlatformCollections({
          uid: req.authUser!.uid,
          email: req.authUser!.email,
          collections,
          saveSnapshot: Boolean(saveSnapshot),
          snapshotLabel,
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر إتمام المزامنة الشاملة.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.get(
    '/api/sql/platform/records',
    verifyFirebaseBearer,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          res.status(403).json({ error: 'استعراض السجلات مخصص للمعلم أو المالك فقط.' });
          return;
        }
        const collectionName =
          typeof req.query.collection === 'string' && req.query.collection.trim()
            ? req.query.collection.trim()
            : undefined;
        if (collectionName && !ALLOWED_SQL_PLATFORM_COLLECTIONS.has(collectionName)) {
          res.status(400).json({ error: 'اسم المجموعة غير صالح.' });
          return;
        }
        const limit = Number(req.query.limit) || 100;
        const rows = await listPlatformRecords({ collectionName, limit });
        res.json({ ok: true, records: rows });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر جلب السجلات.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.get(
    '/api/sql/platform/summary',
    verifyFirebaseBearer,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          res.status(403).json({ error: 'عرض ملخص قاعدة البيانات مخصص للمعلم فقط.' });
          return;
        }
        const summary = await getSqlDatabaseSummary();
        res.json({ ok: true, ...summary });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر قراءة ملخص قاعدة البيانات.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.get(
    '/api/sql/platform/snapshot/latest',
    verifyFirebaseBearer,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          res.status(403).json({ error: 'استعادة النسخة مخصصة للمعلم أو المالك فقط.' });
          return;
        }
        const snapshot = await getLatestSqlSyncSnapshot();
        res.json({ ok: true, snapshot });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر استرجاع أحدث لقطة محفوظة.';
        res.status(500).json({ error: msg });
      }
    }
  );

  // ==================== Public Shareable Diploma Exams Portal (Exams Only) ====================
  app.get(
    '/api/public-diploma/catalog',
    rateLimitApi('pub_dip_catalog', 60, 60_000),
    async (_req: Request, res: Response) => {
      try {
        const catalog = await listPublicDiplomaCatalog();
        res.json({ ok: true, ...catalog });
      } catch (err) {
        console.error('Public diploma catalog error:', err);
        res.status(500).json({ error: 'تعذر تحميل قائمة امتحانات التربوي حالياً.' });
      }
    }
  );

  app.get(
    '/api/public-diploma/exams/:examId',
    rateLimitApi('pub_dip_exam_get', 60, 60_000),
    async (req: Request, res: Response) => {
      try {
        const examId = String(req.params.examId || '').trim();
        const found = await getPublicDiplomaExamById(examId);
        if (!found) {
          res.status(404).json({ error: 'لم يتم العثور على الامتحان المطلوب.' });
          return;
        }
        res.json({ ok: true, ...found });
      } catch (err) {
        console.error('Public diploma exam fetch error:', err);
        res.status(500).json({ error: 'تعذر فتح الامتحان حالياً.' });
      }
    }
  );

  app.post(
    '/api/public-diploma/profile',
    rateLimitApi('pub_dip_profile', 40, 60_000),
    async (req: Request, res: Response) => {
      try {
        const body = (req.body || {}) as {
          phone?: string;
          fullName?: string;
          trackId?: string;
          trackName?: string;
          departmentId?: string;
          departmentName?: string;
          mode?: 'lookup' | 'upsert';
        };
        const result = await lookupOrUpsertPublicStudent({
          phone: String(body.phone || ''),
          fullName: body.fullName ? String(body.fullName) : undefined,
          trackId: body.trackId ? String(body.trackId) : undefined,
          trackName: body.trackName ? String(body.trackName) : undefined,
          departmentId: body.departmentId ? String(body.departmentId) : undefined,
          departmentName: body.departmentName ? String(body.departmentName) : undefined,
          mode: body.mode === 'lookup' ? 'lookup' : 'upsert',
        });
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        res.json(result);
      } catch (err) {
        console.error('Public diploma profile error:', err);
        res.status(500).json({ error: 'تعذر حفظ أو استرجاع بيانات الطالب حالياً.' });
      }
    }
  );

  app.post(
    '/api/public-diploma/submit-attempt',
    rateLimitApi('pub_dip_submit', 30, 60_000),
    async (req: Request, res: Response) => {
      try {
        const body = (req.body || {}) as {
          phone?: string;
          fullName?: string;
          trackId?: string;
          trackName?: string;
          departmentId?: string;
          departmentName?: string;
          examId?: string;
          answers?: Array<{ questionId: string; chosenIndex?: number | null; textAnswer?: string }>;
          durationUsedSeconds?: number;
        };
        const result = await submitPublicDiplomaAttempt({
          phone: String(body.phone || ''),
          fullName: body.fullName ? String(body.fullName) : undefined,
          trackId: body.trackId ? String(body.trackId) : undefined,
          trackName: body.trackName ? String(body.trackName) : undefined,
          departmentId: body.departmentId ? String(body.departmentId) : undefined,
          departmentName: body.departmentName ? String(body.departmentName) : undefined,
          examId: String(body.examId || ''),
          answers: Array.isArray(body.answers) ? body.answers : [],
          durationUsedSeconds: Number(body.durationUsedSeconds) || 0,
        });
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        res.json(result);
      } catch (err) {
        console.error('Public diploma submit error:', err);
        res.status(500).json({ error: 'تعذر تصحيح وحفظ نتيجة الامتحان حالياً.' });
      }
    }
  );

  app.get(
    '/api/public-diploma/leaderboard',
    rateLimitApi('pub_dip_board', 60, 60_000),
    async (req: Request, res: Response) => {
      try {
        const trackId = typeof req.query.trackId === 'string' ? req.query.trackId : undefined;
        const departmentId =
          typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined;
        const phone = typeof req.query.phone === 'string' ? req.query.phone : undefined;
        const board = await getPublicDiplomaLeaderboard({ trackId, departmentId, phone });
        res.json(board);
      } catch (err) {
        console.error('Public diploma leaderboard error:', err);
        res.status(500).json({ error: 'تعذر تحميل ترتيب الدفعة حالياً.' });
      }
    }
  );

  app.get(
    '/api/public-diploma/admin/overview',
    verifyFirebaseBearer,
    rateLimitApi('pub_dip_admin_get', 40, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const allowed = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
        if (!allowed) {
          res.status(403).json({ error: 'عرض كشف طلاب بوابة التربوي مخصص للمعلم أو المالك فقط.' });
          return;
        }
        const overview = await getAdminPublicDiplomaOverview();
        res.json(overview);
      } catch (err) {
        console.error('Public diploma admin overview error:', err);
        res.status(500).json({ error: 'تعذر تحميل كشف الطلاب والنتائج حالياً.' });
      }
    }
  );

  app.post(
    '/api/public-diploma/admin/sync-exams',
    verifyFirebaseBearer,
    rateLimitApi('pub_dip_admin_sync', 20, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const allowed = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
        if (!allowed) {
          res.status(403).json({ error: 'نشر ومزامنة الامتحانات للرابط العام مخصص للمعلم أو المالك فقط.' });
          return;
        }
        const body = (req.body || {}) as { exams?: unknown[] };
        const result = await syncAdminPublicDiplomaExams(Array.isArray(body.exams) ? body.exams : []);
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        res.json(result);
      } catch (err) {
        console.error('Public diploma sync error:', err);
        res.status(500).json({ error: 'تعذر مزامنة الامتحانات المخصصة حالياً.' });
      }
    }
  );

  app.delete(
    '/api/public-diploma/admin/exams/:examId',
    verifyFirebaseBearer,
    rateLimitApi('pub_dip_admin_del', 40, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const allowed = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
        if (!allowed) {
          res.status(403).json({ error: 'حذف امتحان من الرابط العام مخصص للمعلم أو المالك فقط.' });
          return;
        }
        const result = await deleteAdminPublicDiplomaExam(String(req.params.examId || ''));
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        res.json(result);
      } catch (err) {
        console.error('Public diploma delete exam error:', err);
        res.status(500).json({ error: 'تعذر إزالة الامتحان من الرابط العام حالياً.' });
      }
    }
  );

  async function extractDocumentTextFromUpload(file: Express.Multer.File): Promise<{
    extractedText: string;
    extractionMethod: 'direct' | 'ocr' | 'failed' | 'empty';
    warning?: string;
  }> {
    const cleanName = (file.originalname || '').trim();
    const rawExt = path.extname(cleanName).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    const headerSlice = file.buffer.subarray(0, Math.min(file.buffer.length, 4096));
    const hasPdfSignature = headerSlice.indexOf(Buffer.from('%PDF-')) !== -1;

    const ext = hasPdfSignature
      ? '.pdf'
      : rawExt ||
        (mime.includes('pdf')
          ? '.pdf'
          : mime.includes('wordprocessingml')
          ? '.docx'
          : mime.includes('presentationml')
          ? '.pptx'
          : mime.startsWith('image/png')
          ? '.png'
          : mime.startsWith('image/webp')
          ? '.webp'
          : mime.startsWith('image/')
          ? '.jpg'
          : '.txt');

    let extractedText = '';
    let extractionMethod: 'direct' | 'ocr' | 'failed' | 'empty' = 'direct';

    if (ext === '.txt' || ext === '.md' || ext === '.csv' || ext === '.json') {
      extractedText = decodeTextBuffer(file.buffer).normalize('NFKC');
    } else if (ext === '.rtf' || ext === '.html' || ext === '.htm') {
      extractedText = extractRtfOrHtmlText(decodeTextBuffer(file.buffer), ext).normalize('NFKC');
    } else if (ext === '.pptx') {
      extractedText = (await extractPptxText(file.buffer)).normalize('NFKC');
    } else if (ext === '.docx') {
      const mammoth = (await import('mammoth')).default;
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      extractedText = (result.value || '').normalize('NFKC').trim();
    } else if (ext === '.pdf') {
      const pdfBuf = sliceValidPdfBuffer(file.buffer);
      try {
        extractedText = await extractPdfBufferWithPdfParse(pdfBuf);
      } catch (pdfParseErr) {
        console.warn('pdf-parse direct extraction failed, trying OCR:', pdfParseErr);
        extractedText = '';
      }

      if (!hasMeaningfulDocumentText(extractedText)) {
        const ocrPrompt =
          'استخرج كل النص العربي والإنجليزي الموجود في جميع صفحات مستند الـ PDF هذا من الصفحة الأولى وحتى الصفحة الأخيرة بالكامل دون التوقف عند الصفحة الأولى ودون تلخيص أو إضافة أو حذف، وحافظ على العناوين والفقرات والأسئلة ومفاتيح الإجابات.';
        const runInlinePdfOcr = async () => {
          const ai = getGeminiClient();
          const ocrResp = await generateContentWithSmartFallback(ai, {
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'application/pdf',
                    data: pdfBuf.toString('base64'),
                  },
                },
                { text: ocrPrompt },
              ],
            },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              maxOutputTokens: 16384,
            },
          });
          return normalizePdfExtractedText(ocrResp.text || '');
        };

        const runFilesApiPdfOcr = async () => {
          const ai = getGeminiClient();
          const blob = new Blob([new Uint8Array(pdfBuf)], { type: 'application/pdf' });
          const uploaded = await ai.files.upload({
            file: blob,
            config: {
              mimeType: 'application/pdf',
              displayName: cleanName || 'uploaded.pdf',
            },
          });
          try {
            if (!uploaded.uri) {
              throw new Error('لم يُرجع خادم الملفات رابطاً للمستند.');
            }
            const ocrResp = await generateContentWithSmartFallback(ai, {
              contents: {
                parts: [
                  createPartFromUri(uploaded.uri, 'application/pdf'),
                  { text: ocrPrompt },
                ],
              },
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                maxOutputTokens: 16384,
              },
            });
            return normalizePdfExtractedText(ocrResp.text || '');
          } finally {
            if (uploaded.name) {
              await ai.files.delete({ name: uploaded.name }).catch(() => {});
            }
          }
        };

        try {
          let ocrText = '';
          if (pdfBuf.length <= 12 * 1024 * 1024) {
            try {
              ocrText = await runInlinePdfOcr();
            } catch (inlineErr) {
              console.warn('Inline PDF OCR failed, falling back to Gemini Files API:', inlineErr);
              ocrText = await runFilesApiPdfOcr();
            }
          } else {
            ocrText = await runFilesApiPdfOcr();
          }

          if (ocrText.length > 0) {
            extractedText = ocrText;
            extractionMethod = 'ocr';
          }
        } catch (ocrErr) {
          console.warn('PDF OCR fallback failed:', ocrErr);
          if (extractedText.trim().length > 0) {
            return {
              extractedText: extractedText.slice(0, 240000),
              extractionMethod: 'direct',
            };
          }
          const isQuota = isQuotaOrRateError(ocrErr);
          return {
            extractedText: '',
            extractionMethod: 'failed',
            warning: isQuota
              ? 'ملف الـ PDF عبارة عن صفحات مصورة (Scan) وحصة التعرف الضوئي السحابي (OCR) مشغولة مؤقتاً الآن (429). يمكنك رفع صور الصفحات للتعرف الضوئي المحلي بالمتصفح أو حفظ المذكرة مباشرة.'
              : 'تعذر استخراج النص من ملف PDF هذا (قد يكون محمياً بكلمة مرور أو صوراً غير واضحة). جرّب ملفاً آخر أو الصق النص يدوياً.',
          };
        }
      }
    } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      try {
        const ai = getGeminiClient();
        const ocrResp = await generateContentWithSmartFallback(ai, {
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: file.mimetype || 'image/jpeg',
                  data: file.buffer.toString('base64'),
                },
              },
              {
                text: 'استخرج كل النص العربي والإنجليزي المكتوب في هذه الصورة بدقة تامة وحافظ على التنسيق والأسئلة كما هي.',
              },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 8192,
          },
        });
        extractedText = normalizePdfExtractedText(ocrResp.text || '');
        extractionMethod = 'ocr';
      } catch (ocrErr) {
        console.warn('Image OCR failed:', ocrErr);
        return {
          extractedText: '',
          extractionMethod: 'failed',
          warning: 'تعذر استخراج النص من الصورة عبر OCR. يمكنك إدخال النص يدوياً.',
        };
      }
    }

    if (!extractedText) {
      return {
        extractedText: '',
        extractionMethod: 'empty',
        warning: 'لم يتم العثور على نص قابل للاستخراج داخل الملف. يمكنك كتابة النص أو لصقه يدوياً.',
      };
    }

    return {
      extractedText: extractedText.slice(0, 240000),
      extractionMethod,
    };
  }

  // Extract text (and OCR fallback via Gemini if scanned/image) from uploaded PDF/DOCX/Image
  app.post(
    '/api/library/extract',
    verifyFirebaseBearer,
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      upload.single('file')(req, res, (err) => {
        if (err) {
          handleMulterUploadError(err, res);
          return;
        }
        next();
      });
    },
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isAllowedTeacher =
          (await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams'])) ||
          (await verifyDiplomaAccessViaFirestore(token, req.authUser!));
        if (!isAllowedTeacher) {
          res.status(403).json({ error: 'هذه الصلاحية مخصصة للمدرس أو أعضاء الدبلومة المصرّح لهم فقط.' });
          return;
        }
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'لم يتم إرفاق أي ملف.' });
          return;
        }

        const result = await extractDocumentTextFromUpload(file);
        res.json({
          extractedText: result.extractedText,
          extractionMethod: result.extractionMethod,
          warning: result.warning,
          fileName: file.originalname,
          fileMime: file.mimetype || (file.originalname?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : ''),
        });
      } catch (err) {
        console.error('Library extract error:', err);
        res.status(500).json({ error: 'حدث خطأ أثناء معالجة الملف واستخراج النص.' });
      }
    }
  );

  // Poster & Infographic Studio Composer (converts written text / exams / summaries / files into multi-page vector poster blueprints)
  app.post(
    '/api/poster-studio/compose',
    verifyFirebaseBearer,
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      if (req.is('multipart/form-data')) {
        upload.single('file')(req, res, (err) => {
          if (err) {
            handleMulterUploadError(err, res);
            return;
          }
          next();
        });
        return;
      }
      next();
    },
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isAllowedTeacher =
          (await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams'])) ||
          (await verifyDiplomaAccessViaFirestore(token, req.authUser!));
        if (!isAllowedTeacher) {
          res.status(403).json({ error: 'هذه الخدمة مخصصة للمدرس أو المساعد الإداري المصرح له فقط.' });
          return;
        }

        const rawBody = (req.body || {}) as Record<string, unknown>;
        const textInput = String(rawBody.text || '').trim();
        let fileText = '';
        let extractionMethod = 'text';

        if (req.file) {
          const extracted = await extractDocumentTextFromUpload(req.file);
          if (extracted.extractionMethod === 'failed' && !textInput) {
            res.status(422).json({ error: extracted.warning || 'تعذر قراءة الملف المرفوع.' });
            return;
          }
          fileText = extracted.extractedText;
          extractionMethod = extracted.extractionMethod;
        }

        const combinedText = [textInput, fileText].filter(Boolean).join('\n\n').trim();
        if (combinedText.length < 15) {
          res.status(400).json({ error: 'يرجى كتابة نص الدرس أو الامتحان أو إرفاق ملف يحتوي على نص مقروء.' });
          return;
        }

        const mode = String(rawBody.mode || 'auto').trim();
        const titleInput = String(rawBody.title || '').trim();
        const subject = String(rawBody.subject || 'الدراسات الاجتماعية').trim();
        const grade = String(rawBody.grade || 'الصف الثاني الإعدادي').trim();
        const stage = String(rawBody.stage || 'المرحلة الإعدادية').trim();
        const term = String(rawBody.term || 'الترم الأول 2026 / 2027').trim();
        const teacherName = String(rawBody.teacherName || 'MR. Ahmed Aboo').trim();
        const teacherSubtitle = String(rawBody.teacherSubtitle || `معلم ${subject}`).trim();
        const phonePrimary = String(rawBody.phonePrimary || '01069128848').trim();
        const phoneSecondary = String(rawBody.phoneSecondary || '01120296310').trim();
        const themeId = String(rawBody.themeId || 'royal_navy_gold').trim();
        const includeAnswerKey =
          rawBody.includeAnswerKey === true ||
          rawBody.includeAnswerKey === 'true' ||
          rawBody.includeAnswerKey === undefined;
        const targetPagesRaw = Number(rawBody.targetPages) || 0;
        const rawDensity = String(rawBody.density || 'balanced').trim();
        const density: PosterDensityMode =
          rawDensity === 'dense' || rawDensity === 'detailed' ? rawDensity : 'balanced';
        const rawFidelity = String(rawBody.fidelityMode || 'light_rephrase').trim();
        const fidelityMode: PosterFidelityMode =
          rawFidelity === 'strict_original' ? 'strict_original' : 'light_rephrase';
        const rawPageSize = String(rawBody.pageSize || 'a4_portrait').trim();
        const pageSize: PosterPageSize =
          rawPageSize === 'compact_a4' || rawPageSize === 'wide_slide'
            ? rawPageSize
            : 'a4_portrait';
        const includeIllustrations =
          rawBody.includeIllustrations === false || rawBody.includeIllustrations === 'false'
            ? false
            : true;
        const catalogTemplateId = String(rawBody.catalogTemplateId || '').trim() || undefined;
        const catalogTemplateName = String(rawBody.catalogTemplateName || '').trim() || undefined;
        const templatePromptInstructions = String(rawBody.templatePromptInstructions || '').trim();
        const extraTemplateGuide = templatePromptInstructions
          ? `قواعد وتعليمات القالب المعتمد (${catalogTemplateName || 'كتالوج المنصة'}):\n${templatePromptInstructions}`
          : '';

        const validColors = new Set(['navy', 'crimson', 'emerald', 'amber', 'purple', 'sky']);
        const validIllus = new Set([
          'globe',
          'landmarks',
          'mountains',
          'plateau',
          'river',
          'map',
          'mine',
          'energy',
          'population',
          'climate',
          'water',
          'history_scroll',
          'books',
          'exam_quill',
          'atom',
          'classroom',
        ]);
        const validVariants = new Set([
          'split_columns',
          'scene_bullets',
          'four_mini_cards',
          'questions_list',
          'index_list',
        ]);
        const validLayouts = new Set([
          'cover',
          'infographic_split',
          'lesson_cards',
          'exam_sheet',
          'answer_key',
        ]);

        const ai = getGeminiClientOptional();

        // Check if input is exam/questions or explicitly exam_sheet mode
        const quickParsedExam = parseStructuredArabicQuestions(combinedText, titleInput || subject);
        const isLikelyExam =
          mode === 'exam_sheet' ||
          (mode === 'auto' && quickParsedExam.questions.length >= 4);

        if (isLikelyExam) {
          let examTitle = titleInput || `امتحان شامل في ${subject}`;
          let extractedQuestions: Array<{
            prompt: string;
            options: string[];
            answer: string;
            questionType: string;
          }> = [];

          if (quickParsedExam.questions.length >= 6 || !ai) {
            extractedQuestions = quickParsedExam.questions.map((q) => ({
              prompt: q.prompt,
              options: q.options || [],
              answer: q.hasExplicitAnswer ? q.correctAnswer : '',
              questionType: q.options.length === 2 ? 'صح وخطأ' : q.options.length > 0 ? 'اختر الإجابة الصحيحة' : 'سؤال مقالي',
            }));
          } else {
            try {
              // Use Gemini across full-file chunks to faithfully extract all questions without truncating long files
              const examChunks = splitEducationalTextIntoChunks(combinedText, 24000, 0);
              for (const exChunk of examChunks.length > 0 ? examChunks : [combinedText]) {
                const examExtractResp = await generateContentWithSmartFallback(ai, {
                  contents: `حوّل النص التالي إلى أسئلة امتحان دقيقة ومنظمة باللغة العربية الفصحى مع الحفاظ على كل الأسئلة وعدم اختصارها أو حذفها:
المادة: ${subject} | الصف: ${grade}
النص:
${exChunk}`,
                  config: {
                    thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                    responseMimeType: 'application/json',
                    responseSchema: {
                      type: Type.OBJECT,
                      properties: {
                        examTitle: { type: Type.STRING },
                        questions: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              questionType: { type: Type.STRING },
                              prompt: { type: Type.STRING },
                              options: { type: Type.ARRAY, items: { type: Type.STRING } },
                              answer: { type: Type.STRING },
                            },
                            required: ['questionType', 'prompt', 'answer'],
                          },
                        },
                      },
                      required: ['examTitle', 'questions'],
                    },
                  },
                });
                const parsedExamObj = safeParseAiJson<{
                  examTitle?: string;
                  questions?: Array<{
                    questionType?: string;
                    prompt?: string;
                    options?: string[];
                    answer?: string;
                  }>;
                }>(examExtractResp.text, {});
                if (parsedExamObj.examTitle && examTitle === (titleInput || `امتحان شامل في ${subject}`)) {
                  examTitle = parsedExamObj.examTitle;
                }
                const chunkQuestions = (parsedExamObj.questions || [])
                  .filter((q): q is { questionType?: string; prompt: string; options?: string[]; answer?: string } =>
                    Boolean(q && q.prompt && q.prompt.trim())
                  )
                  .map((q) => ({
                    questionType: (q.questionType || 'سؤال').trim(),
                    prompt: (q.prompt || '').trim(),
                    options: Array.isArray(q.options) ? q.options.filter(Boolean) : [],
                    answer: (q.answer || '').trim(),
                  }));
                extractedQuestions.push(...chunkQuestions);
              }
            } catch {
              // Fall back to deterministic parser results or full poster pipeline
              extractedQuestions = quickParsedExam.questions.map((q) => ({
                prompt: q.prompt,
                options: q.options || [],
                answer: q.hasExplicitAnswer ? q.correctAnswer : '',
                questionType: q.options.length === 2 ? 'صح وخطأ' : q.options.length > 0 ? 'اختر الإجابة الصحيحة' : 'سؤال مقالي',
              }));
            }
          }

          if (extractedQuestions.length > 0) {
            const perPage = 8;
            const totalExamPages = Math.ceil(extractedQuestions.length / perPage);
            const pages: Array<Record<string, unknown>> = [];

            for (let pIdx = 0; pIdx < totalExamPages; pIdx++) {
              const slice = extractedQuestions.slice(pIdx * perPage, (pIdx + 1) * perPage);
              // Group slice by questionType preserving order
              const groupsMap = new Map<string, typeof slice>();
              slice.forEach((item) => {
                const key = item.questionType || 'أسئلة الامتحان';
                const arr = groupsMap.get(key) || [];
                arr.push(item);
                groupsMap.set(key, arr);
              });

              const colorCycle = ['crimson', 'navy', 'emerald', 'amber'];
              let runningNum = pIdx * perPage + 1;
              const sections = Array.from(groupsMap.entries()).map(([qType, qs], sIdx) => ({
                id: `sec_${pIdx}_${sIdx}`,
                title: qType,
                colorTheme: colorCycle[sIdx % colorCycle.length],
                illustrationKey: sIdx === 0 ? 'exam_quill' : 'books',
                layoutVariant: 'questions_list',
                questions: qs.map((q) => ({
                  num: runningNum++,
                  prompt: q.prompt,
                  options: q.options,
                  answer: q.answer,
                  questionType: q.questionType,
                })),
              }));

              pages.push({
                id: `page_exam_${pIdx + 1}`,
                pageNumber: pIdx + 1,
                layoutType: 'exam_sheet',
                ribbonTitle: pIdx === 0 ? examTitle : `${examTitle} (تابع)`,
                heroTitle: `${subject} — ${grade}`,
                lessonBadge: `ورقة الأسئلة (${pIdx + 1} من ${totalExamPages})`,
                lessonSubtitle: `إجمالي ${extractedQuestions.length} سؤالاً • مع تمنياتي بالتوفيق`,
                gradeBadge: grade,
                termBadge: term,
                subjectTag: subject,
                stampText: 'امتحان تقييمي شامل',
                sections,
                highlightsTitle: pIdx === totalExamPages - 1 ? 'تعليمات وإرشادات هامة' : undefined,
                highlights:
                  pIdx === totalExamPages - 1
                    ? [
                        'اقرأ رأس كل سؤال جيداً قبل اختيار الإجابة.',
                        'راجع إجاباتك كاملة قبل تسليم ورقة الامتحان.',
                      ]
                    : undefined,
                footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
              });
            }

            if (includeAnswerKey && extractedQuestions.some((q) => q.answer)) {
              const ansPerPage = 16;
              const ansPagesCount = Math.ceil(extractedQuestions.length / ansPerPage);
              for (let aIdx = 0; aIdx < ansPagesCount; aIdx++) {
                const ansSlice = extractedQuestions.slice(aIdx * ansPerPage, (aIdx + 1) * ansPerPage);
                pages.push({
                  id: `page_ans_${aIdx + 1}`,
                  pageNumber: pages.length + 1,
                  layoutType: 'answer_key',
                  ribbonTitle: `نموذج الإجابة النموذجي`,
                  heroTitle: examTitle,
                  lessonBadge: ansPagesCount > 1 ? `مفتاح الإجابات (${aIdx + 1})` : 'مفتاح الإجابات المعتمد',
                  lessonSubtitle: `${subject} • ${grade}`,
                  gradeBadge: grade,
                  termBadge: term,
                  subjectTag: subject,
                  stampText: 'نموذج الإجابة المعتمد ✓',
                  sections: [
                    {
                      id: `sec_ans_${aIdx}`,
                      title: 'الإجابات الصحيحة لجميع الأسئلة',
                      colorTheme: 'emerald',
                      illustrationKey: 'books',
                      layoutVariant: 'questions_list',
                      questions: ansSlice.map((q, qIdx) => ({
                        num: aIdx * ansPerPage + qIdx + 1,
                        prompt: q.prompt,
                        options: [],
                        answer: q.answer || 'يرجع للمعلم',
                        questionType: q.questionType,
                      })),
                    },
                  ],
                  footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
                });
              }
            }

            const examManifest = buildDeterministicContentManifest(combinedText);
            const examAudit = verifyBlueprintCompleteness({
              sourceText: combinedText,
              manifest: examManifest,
              pages: pages as unknown as EnginePosterPage[],
              fidelityMode,
              catalogTemplateId,
              catalogTemplateName,
            });

            res.json({
              blueprint: {
                title: examTitle,
                subject,
                grade,
                stage,
                term,
                teacherName,
                teacherSubtitle,
                phonePrimary,
                phoneSecondary,
                themeId,
                includeAnswerKey,
                pageSize,
                includeIllustrations,
                fidelityMode,
                density,
                catalogTemplateId,
                catalogTemplateName,
                auditReport: examAudit,
                extractionManifest: examManifest,
                pages,
              },
              extractionMethod,
              extractionManifest: examManifest,
              auditReport: examAudit,
            });
            return;
          }
        }

        // Visual Summary / Cover / Lesson Infographic / Final Revision Pack (3-Stage Engine)
        const composed = await composeMultiPagePosterBlueprint({
          ai,
          generateSmart: generateContentWithSmartFallback,
          combinedText,
          mode,
          titleInput,
          subject,
          grade,
          stage,
          term,
          teacherName,
          teacherSubtitle,
          phonePrimary,
          phoneSecondary,
          themeId,
          includeAnswerKey,
          targetPagesRaw,
          density,
          fidelityMode,
          pageSize,
          includeIllustrations,
          extraTemplateGuide,
          catalogTemplateId,
          catalogTemplateName,
        });

        if (!composed.pages || composed.pages.length === 0) {
          res.status(502).json({
            error: 'لم يتمكن الذكاء الاصطناعي من تشكيل البوستر من هذا النص. جرّب توضيح العنوان أو تقسيم النص.',
          });
          return;
        }

        res.json({
          blueprint: {
            title: composed.title,
            subject,
            grade,
            stage,
            term,
            teacherName,
            teacherSubtitle,
            phonePrimary,
            phoneSecondary,
            themeId,
            includeAnswerKey,
            pageSize,
            includeIllustrations,
            fidelityMode,
            density,
            catalogTemplateId,
            catalogTemplateName,
            auditReport: composed.auditReport,
            extractionManifest: composed.extractionManifest,
            pages: composed.pages,
          },
          extractionMethod,
          chunksProcessed: composed.chunksProcessed,
          extractionManifest: composed.extractionManifest,
          auditReport: composed.auditReport,
        });
      } catch (err) {
        console.error('Poster studio compose error:', err);
        sendAiRouteError(res, err, 'تعذر تصميم البوستر');
      }
    }
  );

  // Single-Page Regenerate / Error-Repair Endpoint (updates 1 page without touching sibling pages)
  app.post(
    '/api/poster-studio/regenerate-page',
    verifyFirebaseBearer,
    rateLimitApi('poster_regen_page', 30, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isAllowedTeacher =
          (await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams'])) ||
          (await verifyDiplomaAccessViaFirestore(token, req.authUser!));
        if (!isAllowedTeacher) {
          res.status(403).json({ error: 'إعادة تصميم الصفحة مخصصة للمدرس أو المصرح له فقط.' });
          return;
        }

        const body = (req.body || {}) as {
          targetPage?: EnginePosterPage;
          deckTitle?: string;
          subject?: string;
          grade?: string;
          term?: string;
          teacherName?: string;
          neighborTitles?: string[];
          repairInstruction?: string;
          fidelityMode?: PosterFidelityMode;
          includeIllustrations?: boolean;
          templatePromptInstructions?: string;
        };

        if (!body.targetPage || typeof body.targetPage !== 'object') {
          res.status(400).json({ error: 'بيانات الصفحة المطلوب إصلاحها غير مكتملة.' });
          return;
        }

        const ai = getGeminiClient();
        const regenerated = await regenerateSinglePosterPage({
          ai,
          generateSmart: generateContentWithSmartFallback,
          targetPage: body.targetPage,
          deckTitle: String(body.deckTitle || body.targetPage.ribbonTitle || 'ملخص تعليمي'),
          subject: String(body.subject || body.targetPage.subjectTag || 'المادة'),
          grade: String(body.grade || body.targetPage.gradeBadge || ''),
          term: String(body.term || body.targetPage.termBadge || ''),
          teacherName: String(body.teacherName || 'MR. Ahmed Aboo'),
          neighborTitles: Array.isArray(body.neighborTitles) ? body.neighborTitles.map(String) : [],
          repairInstruction: body.repairInstruction ? String(body.repairInstruction) : undefined,
          fidelityMode: body.fidelityMode === 'strict_original' ? 'strict_original' : 'light_rephrase',
          includeIllustrations: body.includeIllustrations !== false,
          extraTemplateGuide: body.templatePromptInstructions ? String(body.templatePromptInstructions) : '',
        });

        res.json({ page: regenerated });
      } catch (err) {
        console.error('Poster page regenerate error:', err);
        sendAiRouteError(res, err, 'تعذر إعادة إنشاء الصفحة');
      }
    }
  );

  // AI Exam Generation Endpoint (supports lesson weights, difficulty mix, and cognitive skills)
  app.post('/api/ai/generate-exam', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'إنشاء الامتحانات بالذكاء الاصطناعي مخصص للمدرس فقط.' });
        return;
      }

      const body = req.body as {
        stage: string;
        grade: string;
        system: string;
        subject: string;
        unit?: string;
        lesson?: string;
        sourceText: string;
        questionCount: number;
        questionTypes: string[];
        totalMarks: number;
        strictSourceOnly?: boolean;
        difficultyMix?: { easy: number; medium: number; hard: number };
        targetSkills?: string[];
        lessonWeights?: Array<{ lesson: string; unit?: string; weightPct: number }>;
        excludePrompts?: string[];
      };

      const cleanSource = String(body.sourceText || '').trim();
      if (cleanSource.length < 30 && body.strictSourceOnly !== false) {
        res.status(400).json({ error: 'يرجى اختيار مصدر من المكتبة التعليمية يحتوي على نص كافٍ لتوليد الأسئلة منه.' });
        return;
      }

      const result = await generateStructuredQuestions(body);
      res.json({
        questions: result.questions,
        totalTokensUsed: result.totalTokensUsed,
        model: 'gemini-4-hydrogen',
      });
    } catch (err) {
      console.error('AI exam generation error:', err);
      sendAiRouteError(res, err, 'تعذر إنشاء الامتحان بالذكاء الاصطناعي');
    }
  });

  // Action-Executing AI Teacher Assistant (Gemini Function Calling against real platform data)
  app.post('/api/ai/teacher-assistant', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'المساعد الذكي مخصص للمدرس فقط.' });
        return;
      }

      const { prompt, context } = req.body as {
        prompt: string;
        context: {
          librarySummary: Array<{ id: string; title: string; subject: string; grade: string; unit?: string; lesson?: string; snippet: string }>;
          unusedQuestionIds: string[];
          unusedBankCount: number;
          totalBankCount: number;
          weakStudents: Array<{ id: string; name: string; grade: string; avgPct: number; weakLessons: string[]; weakSkills: string[] }>;
          recentExams: Array<{ id: string; title: string; subject: string; grade: string; avgPct: number; attemptCount: number; missedPrompts: string[] }>;
          groups: Array<{ id: string; name: string; grade: string; subject: string }>;
        };
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'يرجى كتابة الطلب للمساعد الذكي.' });
        return;
      }

      const ai = getGeminiClient();

      const functionDeclarations: FunctionDeclaration[] = [
        {
          name: 'create_exam_from_curriculum',
          description: 'توليد مسودة امتحان جديدة من درس أو وحدة أو محتوى المكتبة التعليمية المتاح.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'عنوان الامتحان المقترح' },
              subject: { type: Type.STRING, description: 'اسم المادة (اللغة العربية / الدراسات الاجتماعية / التاريخ / التربوي)' },
              grade: { type: Type.STRING, description: 'الصف الدراسي' },
              unit: { type: Type.STRING, description: 'اسم الوحدة المستهدفة إن وجدت' },
              lesson: { type: Type.STRING, description: 'اسم الدرس المستهدف إن وجد' },
              questionCount: { type: Type.NUMBER, description: 'عدد الأسئلة المطلوب' },
              libraryIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'معرفات مصادر المكتبة الملائمة من السياق',
              },
            },
            required: ['title', 'subject', 'grade', 'questionCount'],
          },
        },
        {
          name: 'prepare_weakness_review',
          description: 'تجهيز مراجعة أو ورقة تدريبية علاجية للطلاب المتعثرين بناءً على الدروس والمهارات الأضعف.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'عنوان المراجعة العلاجية' },
              subject: { type: Type.STRING },
              grade: { type: Type.STRING },
              weakLessons: { type: Type.ARRAY, items: { type: Type.STRING } },
              weakSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              targetStudentIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              questionCount: { type: Type.NUMBER },
            },
            required: ['title', 'subject', 'grade', 'questionCount'],
          },
        },
        {
          name: 'extract_questions_from_lesson',
          description: 'استخراج بنك أسئلة متنوع من مصدر محدد في المكتبة التعليمية.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              libraryId: { type: Type.STRING, description: 'معرف المصدر في المكتبة' },
              lessonTitle: { type: Type.STRING },
              subject: { type: Type.STRING },
              grade: { type: Type.STRING },
              questionCount: { type: Type.NUMBER },
            },
            required: ['lessonTitle', 'subject', 'grade', 'questionCount'],
          },
        },
        {
          name: 'create_exam_from_unused_questions',
          description: 'تكوين امتحان فوري من الأسئلة التي لم تُستخدم سابقاً في بنك الأسئلة.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subject: { type: Type.STRING },
              grade: { type: Type.STRING },
              questionCount: { type: Type.NUMBER },
            },
            required: ['title', 'questionCount'],
          },
        },
        {
          name: 'analyze_group_exam_performance',
          description: 'تحليل نتائج امتحان معين أو أداء مجموعة وتقديم توصيات تعليمية فورية.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              examId: { type: Type.STRING, description: 'معرف الامتحان إن وجد في السياق' },
              focusArea: { type: Type.STRING, description: 'مجال التركيز المطلوب تحليله' },
            },
            required: ['focusArea'],
          },
        },
        {
          name: 'create_remedial_homework_from_errors',
          description: 'إنشاء واجب منزلي علاجي يستهدف الأسئلة التي أخطأ فيها الطلاب.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subject: { type: Type.STRING },
              grade: { type: Type.STRING },
              missedTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
              questionCount: { type: Type.NUMBER },
            },
            required: ['title', 'subject', 'grade', 'questionCount'],
          },
        },
      ];

      const systemContextPrompt = `أنت المساعد التنفيذي الذكي للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 داخل منصته التعليمية.
مهمتك تنفيذ طلبات المعلم العملية عبر استدعاء الأدوات (Function Calls) المتاحة بناءً على بيانات المنصة الحقيقية التالية:

1. مصادر المكتبة المتاحة (${context.librarySummary.length}):
${context.librarySummary
  .slice(0, 20)
  .map((l) => `- [${l.id}] ${l.title} (${l.subject} | ${l.grade} | وحدة: ${l.unit || '-'} | درس: ${l.lesson || '-'})`)
  .join('\n')}

2. بنك الأسئلة: الإجمالي ${context.totalBankCount} سؤالاً، منها ${context.unusedBankCount} سؤالاً لم يُستخدم بعد.

3. الطلاب الذين يحتاجون متابعة أو تراجعاً (${context.weakStudents.length}):
${context.weakStudents
  .slice(0, 12)
  .map((s) => `- [${s.id}] ${s.name} (${s.grade}): متوسط ${s.avgPct}% | دروس ضعيفة: ${s.weakLessons.join('، ') || 'عام'}`)
  .join('\n')}

4. أحدث الامتحانات ونتائجها (${context.recentExams.length}):
${context.recentExams
  .slice(0, 10)
  .map((e) => `- [${e.id}] ${e.title} (${e.subject} | ${e.grade}): متوسط ${e.avgPct}% من ${e.attemptCount} تسليم`)
  .join('\n')}

اختر الأداة المناسبة ونفذ الطلب بدقة. إذا طُلب تحليل فقط فاستدعِ أداة التحليل ثم اشرح النتائج بوضوح بالعربية.`;

      const firstResp = await generateContentWithSmartFallback(ai, {
        contents: `${systemContextPrompt}\n\nطلب الأستاذ الآن:\n"${prompt.trim()}"`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: [{ functionDeclarations }],
        },
      });

      const calls = firstResp.functionCalls || [];
      let actionType = 'advice';
      let actionPayload: Record<string, unknown> = {};
      let assistantReply = (firstResp.text || '').trim();

      if (calls.length > 0) {
        const call = calls[0];
        const args = (call.args || {}) as Record<string, unknown>;

        if (call.name === 'create_exam_from_curriculum' || call.name === 'extract_questions_from_lesson') {
          const libIds = Array.isArray(args.libraryIds)
            ? (args.libraryIds as string[])
            : typeof args.libraryId === 'string'
            ? [args.libraryId]
            : [];
          const matchedSources = context.librarySummary.filter(
            (l) =>
              libIds.includes(l.id) ||
              (typeof args.lesson === 'string' && l.lesson?.includes(args.lesson)) ||
              (typeof args.unit === 'string' && l.unit?.includes(args.unit)) ||
              (typeof args.subject === 'string' && l.subject === args.subject && l.grade === args.grade)
          );
          const sourceText = matchedSources.map((m) => `【${m.title}】\n${m.snippet}`).join('\n\n');
          const count = Math.min(30, Math.max(4, Number(args.questionCount) || 10));
          const gen = await generateStructuredQuestions({
            stage: 'عام',
            grade: String(args.grade || matchedSources[0]?.grade || 'الصف الأول الإعدادي'),
            system: 'التربية والتعليم',
            subject: String(args.subject || matchedSources[0]?.subject || 'اللغة العربية'),
            unit: String(args.unit || ''),
            lesson: String(args.lesson || args.lessonTitle || ''),
            sourceText: sourceText || `موضوع: ${String(args.title || args.lessonTitle || prompt)}`,
            questionCount: count,
            questionTypes: ['اختر الإجابة الصحيحة', 'صح وخطأ', 'أكمل', 'بم تفسر؟'],
            totalMarks: count * 2,
            strictSourceOnly: false,
          });
          actionType = 'draft_exam';
          actionPayload = {
            title: String(args.title || `امتحان ${args.lessonTitle || args.subject}`),
            subject: String(args.subject || matchedSources[0]?.subject || 'اللغة العربية'),
            grade: String(args.grade || matchedSources[0]?.grade || 'الصف الأول الإعدادي'),
            unit: String(args.unit || ''),
            lesson: String(args.lesson || args.lessonTitle || ''),
            questions: gen.questions,
            purpose: 'exam',
          };
          if (!assistantReply) {
            assistantReply = `تم تجهيز ${gen.questions.length} سؤالاً بعنوان "${actionPayload.title}" بناءً على المنهج والمصادر المتاحة. يمكنك اعتمادها مباشرة في مصنع الامتحانات أو حفظها في بنك الأسئلة.`;
          }
        } else if (call.name === 'prepare_weakness_review' || call.name === 'create_remedial_homework_from_errors') {
          const weakLessons = Array.isArray(args.weakLessons)
            ? (args.weakLessons as string[])
            : Array.isArray(args.missedTopics)
            ? (args.missedTopics as string[])
            : context.weakStudents.flatMap((w) => w.weakLessons).slice(0, 4);
          const weakSkills = Array.isArray(args.weakSkills)
            ? (args.weakSkills as string[])
            : context.weakStudents.flatMap((w) => w.weakSkills).slice(0, 4);
          const count = Math.min(20, Math.max(5, Number(args.questionCount) || 8));
          const targetStudentIds = Array.isArray(args.targetStudentIds)
            ? (args.targetStudentIds as string[])
            : context.weakStudents.map((s) => s.id);
          const subject = String(args.subject || 'اللغة العربية');
          const grade = String(args.grade || context.weakStudents[0]?.grade || 'الصف الأول الإعدادي');
          const relatedSnippets = context.librarySummary
            .filter((l) => l.subject === subject || weakLessons.some((wl) => l.title.includes(wl) || l.lesson?.includes(wl)))
            .map((l) => l.snippet)
            .join('\n\n');

          const gen = await generateStructuredQuestions({
            stage: 'عام',
            grade,
            system: 'التربية والتعليم',
            subject,
            lesson: weakLessons.join('، '),
            sourceText:
              relatedSnippets ||
              `موضوعات تحتاج تقوية وعلاج: ${weakLessons.join('، ')}. المهارات: ${weakSkills.join('، ')}`,
            questionCount: count,
            questionTypes: ['اختر الإجابة الصحيحة', 'صح وخطأ', 'أكمل'],
            totalMarks: count * 2,
            strictSourceOnly: false,
            difficultyMix: { easy: 40, medium: 40, hard: 20 },
            targetSkills: weakSkills,
          });
          actionType = 'remedial_draft';
          actionPayload = {
            title: String(args.title || 'مراجعة وواجب علاجي مستهدف'),
            subject,
            grade,
            weakLessons,
            weakSkills,
            targetStudentIds,
            questions: gen.questions,
            purpose: call.name === 'create_remedial_homework_from_errors' ? 'homework' : 'remedial',
          };
          if (!assistantReply) {
            assistantReply = `تم إعداد ${count} أسئلة علاجية مخصصة تستهدف نقاط الضعف (${weakLessons.join('، ') || 'المهارات الأساسية'}) لعدد ${targetStudentIds.length} طالب. يمكنك إرسالها كواجب علاجي فوري أو فتحها في مصنع الامتحانات.`;
          }
        } else if (call.name === 'create_exam_from_unused_questions') {
          const count = Math.min(50, Math.max(1, Number(args.questionCount) || 10));
          const pickedIds = context.unusedQuestionIds.slice(0, count);
          actionType = 'pick_unused_bank';
          actionPayload = {
            title: String(args.title || 'امتحان من الأسئلة غير المستخدمة'),
            subject: String(args.subject || ''),
            grade: String(args.grade || ''),
            questionCount: count,
            questionIds: pickedIds,
          };
          assistantReply =
            pickedIds.length > 0
              ? `تم اختيار ${pickedIds.length} سؤالاً لم تُستخدم سابقاً من بنك الأسئلة لتكوين "${actionPayload.title}". اضغط "فتح في مصنع الامتحانات" لاعتمادها.`
              : 'جميع أسئلة البنك الحالي قد تم استخدامها من قبل، يمكنك استبدال ذلك بتوليد أسئلة جديدة من المكتبة.';
        } else if (call.name === 'analyze_group_exam_performance') {
          const targetExam =
            context.recentExams.find((e) => e.id === args.examId) || context.recentExams[0];
          const summaryPrompt = `حلل أداء المجموعة والامتحان التالي وقدّم تقريراً تربوياً مركزاً في 4 نقاط عملية للأستاذ:
الامتحان: ${targetExam?.title || 'أحدث النتائج'}
المتوسط: ${targetExam?.avgPct ?? 0}% من ${targetExam?.attemptCount ?? 0} تسليم
الأسئلة الأكثر إخفاقاً: ${targetExam?.missedPrompts.join(' | ') || 'لا توجد أخطاء مسجلة بعد'}
الطلاب المتراجعون: ${context.weakStudents.map((w) => `${w.name} (${w.avgPct}%)`).join('، ') || 'لا يوجد'}
طلب المعلم: ${prompt}`;
          const analysisResp = await generateContentWithSmartFallback(ai, {
            contents: summaryPrompt,
            config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
          });
          actionType = 'analysis_report';
          actionPayload = {
            examId: targetExam?.id || '',
            focusArea: String(args.focusArea || ''),
            missedPrompts: targetExam?.missedPrompts || [],
            weakStudents: context.weakStudents,
          };
          assistantReply = (analysisResp.text || '').trim();
        }
      }

      if (!assistantReply) {
        assistantReply = 'تم تحليل طلبك. يمكنك تخصيص الطلب باسم الدرس أو المجموعة وسأنفذه فوراً.';
      }

      res.json({
        reply: assistantReply,
        actionType,
        actionPayload,
      });
    } catch (err) {
      console.error('AI Teacher Assistant error:', err);
      sendAiRouteError(res, err, 'تعذر تنفيذ طلب المساعد الذكي');
    }
  });

  // AI-Assisted Essay Grading Suggestion (Teacher-only review helper)
  app.post('/api/ai/grade-essay-assist', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'التصحيح بالذكاء الاصطناعي مخصص للمدرس فقط.' });
        return;
      }

      const { examId, studentAnswers, questions } = req.body as {
        examId: string;
        studentAnswers: Record<string, string>;
        questions: Array<{ id: string; type: string; prompt: string; correctAnswer: string; points: number }>;
      };

      if (!examId || !Array.isArray(questions) || questions.length === 0) {
        res.status(400).json({ error: 'لا توجد أسئلة مقالية لتقييمها.' });
        return;
      }

      const ai = getGeminiClient();
      const essayItems = questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        modelAnswer: q.correctAnswer,
        maxPoints: Number(q.points) || 1,
        studentAnswer: (studentAnswers[q.id] || '').trim() || '(لم يجب الطالب)',
      }));

      const resp = await generateContentWithSmartFallback(ai, {
        contents: `أنت مساعد تصحيح تربوي للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜. قيّم إجابات الطالب المقالية مقارنة بنموذج الإجابة واقترح درجة عادلة وملاحظة تربوية مختصرة لكل سؤال:\n${JSON.stringify(
          essayItems,
          null,
          2
        )}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionId: { type: Type.STRING },
                suggestedScore: { type: Type.NUMBER },
                feedback: { type: Type.STRING },
              },
              required: ['questionId', 'suggestedScore', 'feedback'],
            },
          },
        },
      });

      const parsed = JSON.parse((resp.text || '[]').trim()) as Array<{
        questionId: string;
        suggestedScore: number;
        feedback: string;
      }>;

      const feedbackMap: Record<string, { suggestedScore: number; maxPoints: number; feedback: string }> = {};
      let totalSuggestedEssay = 0;

      for (const item of essayItems) {
        const match = parsed.find((p) => p.questionId === item.id);
        const bounded = match
          ? Math.max(0, Math.min(item.maxPoints, Number(match.suggestedScore) || 0))
          : 0;
        totalSuggestedEssay += bounded;
        feedbackMap[item.id] = {
          suggestedScore: Number(bounded.toFixed(1)),
          maxPoints: item.maxPoints,
          feedback: match?.feedback || 'يرجى المراجعة اليدوية.',
        };
      }

      res.json({
        feedbackMap,
        totalSuggestedEssay: Number(totalSuggestedEssay.toFixed(2)),
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر التقييم الآلي للمقالي');
    }
  });

  // Smart Welcome Assistant Optional Server-Side Gemini Narrative Summary
  app.post('/api/ai/welcome-summary', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'هذه الخدمة مخصصة للمدرس أو المساعد الإداري فقط.' });
        return;
      }

      const { greeting, teacherName, stats, latestActivity } = req.body as {
        greeting: string;
        teacherName: string;
        stats: {
          todaySlots: number;
          expectedStudents: number;
          newStudents: number;
          pendingJoins: number;
          pendingHomeworks: number;
          pendingGrading: number;
          examsAwaitingApproval: number;
          importantAlerts: number;
          overdueTasks: number;
          totalActiveStudents: number;
        };
        latestActivity?: string;
      };

      const ai = getGeminiClient();
      const prompt = `أنت مساعد الترحيب الذكي للأستاذ ${teacherName || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜'} داخل لوحة القيادة التعليمية.
اكتب ملخصاً عربياً فصيحاً قصيراً وواضحاً (جملتين إلى ثلاث جمل بحد أقصى، بدون نقاط أو تنسيق معقد) يلخص حالة العمل اليومية استناداً حصرياً إلى الأرقام الحقيقية التالية دون اختراع أو إضافة أي رقم غير مذكور:
- التحية الحالية: ${greeting}
- الحصص المجدولة اليوم: ${Number(stats?.todaySlots) || 0} (لـ ${Number(stats?.expectedStudents) || 0} طالب)
- الطلاب الجدد وطلبات الانضمام: ${Number(stats?.newStudents) || 0} طلاب جدد و${Number(stats?.pendingJoins) || 0} طلبات انضمام
- الواجبات المطلوب متابعتها: ${Number(stats?.pendingHomeworks) || 0}
- أعمال التصحيح بانتظار المراجعة: ${Number(stats?.pendingGrading) || 0}
- الامتحانات التي تحتاج اعتماداً أو نشراً: ${Number(stats?.examsAwaitingApproval) || 0}
- التنبيهات المهمة: ${Number(stats?.importantAlerts) || 0}
- المهام المتأخرة: ${Number(stats?.overdueTasks) || 0}
- إجمالي الطلاب النشطين: ${Number(stats?.totalActiveStudents) || 0}
- آخر نشاط مسجل: ${latestActivity || 'لا يوجد نشاط مسجل بعد'}

إذا كانت كل مهام المتابعة والتصحيح والتنبيهات صفراً، أخبر المدرس بوضوح أنه لا توجد مهام معلقة حالياً واقترح عليه خطوة عملية مناسبة.`;

      const resp = await generateContentWithSmartFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const summary = (resp.text || '').trim();
      if (!summary) {
        res.status(502).json({ error: 'لم يرجع الخادم نصاً صالحاً للملخص.' });
        return;
      }

      res.json({ summary, model: 'gemini-4-hydrogen' });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر توليد الملخص عبر الخادم');
    }
  });

  // Full Conversational & Analytical Smart Platform Agent (Multi-turn Gemini + Live Platform Snapshot + Tools)
  app.post('/api/ai/smart-agent', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'المساعد الذكي مخصص للمدرس أو المساعد الإداري المصرح له فقط.' });
        return;
      }

      const { message, history, platformSnapshot } = req.body as {
        message: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        platformSnapshot?: Record<string, unknown>;
      };

      const cleanMessage = String(message || '').trim();
      if (!cleanMessage) {
        res.status(400).json({ error: 'يرجى كتابة سؤالك أو طلبك للمساعد الذكي.' });
        return;
      }

      const ai = getGeminiClient();

      const agentTools: FunctionDeclaration[] = [
        {
          name: 'draft_exam_or_worksheet',
          description:
            'توليد امتحان جديد أو ورقة عمل جديدة أو أسئلة تدريبية مولدة من الصفر بأسئلة وإجابات نموذجية عند طلب المدرس تأليف/توليد اختبار جديد.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'عنوان الامتحان أو ورقة العمل' },
              kind: { type: Type.STRING, description: 'exam or worksheet or revision' },
              subject: { type: Type.STRING, description: 'المادة الدراسية' },
              grade: { type: Type.STRING, description: 'الصف الدراسي المصري' },
              unit: { type: Type.STRING, description: 'اسم الوحدة إن وُجد' },
              lesson: { type: Type.STRING, description: 'اسم الدرس أو الموضوع' },
              questionCount: { type: Type.NUMBER, description: 'عدد الأسئلة المطلوبة (افتراضي 10)' },
              questionTypes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'أنواع الأسئلة المطلوبة',
              },
            },
            required: ['title', 'subject', 'grade', 'questionCount'],
          },
        },
        {
          name: 'place_exam_in_platform',
          description:
            'استخدام هذه الأداة عندما يلصق الأستاذ امتحاناً كاملاً أو نص أسئلة امتحان ويريد وضعه/حفظه في المكان الصحيح بقسم الامتحانات (مع خيار نشره أو حفظ أسئلته في بنك الأسئلة).',
          parameters: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'عنوان الامتحان المستنتج أو المطلوب' },
              subject: { type: Type.STRING, description: 'المادة الدراسية' },
              grade: { type: Type.STRING, description: 'الصف الدراسي المصري مثل الصف الثالث الإعدادي' },
              examCategory: { type: Type.STRING, description: 'تصنيف الامتحان مثل امتحان شهري أو امتحان على درس' },
              unit: { type: Type.STRING, description: 'الوحدة الدراسية إن وجدت' },
              lesson: { type: Type.STRING, description: 'الدرس إن وجد' },
              durationMinutes: { type: Type.NUMBER, description: 'مدة الامتحان بالدقائق (افتراضي 30)' },
              published: { type: Type.BOOLEAN, description: 'هل يتم نشره للطلاب أم حفظه كمسودة؟ (افتراضي false إلا لو طلب النشر)' },
              alsoAddToBank: { type: Type.BOOLEAN, description: 'هل يتم حفظ الأسئلة في بنك الأسئلة أيضاً؟ (افتراضي true)' },
              rawExamText: { type: Type.STRING, description: 'النص الكامل للامتحان والأسئلة التي أرسلها المدرس لاستخراجها بدقة' },
            },
            required: ['title', 'subject', 'grade', 'rawExamText'],
          },
        },
        {
          name: 'add_questions_to_bank',
          description:
            'استخدام هذه الأداة عندما يرسل أو يلصق الأستاذ مجموعة أسئلة (سواء مرقمة أو نص خام) ويريد إضافتها ووضعها في بنك الأسئلة المصنف بالمكان الصحيح.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING, description: 'المادة الدراسية' },
              grade: { type: Type.STRING, description: 'الصف الدراسي' },
              unit: { type: Type.STRING, description: 'الوحدة إن وجدت' },
              lesson: { type: Type.STRING, description: 'الدرس إن وجد' },
              sourceTitle: { type: Type.STRING, description: 'عنوان المصدر أو الدرس' },
              rawQuestionsText: { type: Type.STRING, description: 'النص الكامل للأسئلة المراد تحليلها وإضافتها لبنك الأسئلة' },
            },
            required: ['subject', 'grade', 'rawQuestionsText'],
          },
        },
        {
          name: 'save_content_to_library',
          description:
            'حفظ شرح درس أو مذكرة أو ملخص أو نص أرسله المدرس داخل المكتبة التعليمية في المجلد/القسم والصف والمادة الصحيحة.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'عنوان الملف في المكتبة' },
              subject: { type: Type.STRING, description: 'المادة الدراسية' },
              grade: { type: Type.STRING, description: 'الصف الدراسي' },
              unit: { type: Type.STRING, description: 'الوحدة إن وجدت' },
              lesson: { type: Type.STRING, description: 'الدرس إن وجد' },
              contentType: { type: Type.STRING, description: 'شرح أو ملخص أو واجب أو مراجعة أو أسئلة' },
              folder: { type: Type.STRING, description: 'اسم القسم أو المجلد داخل المكتبة (افتراضي: المناهج الأساسية أو ما يحدده المدرس)' },
              extractedText: { type: Type.STRING, description: 'النص الكامل للمحتوى التعليمي المراد حفظه' },
              sharedWithStudents: { type: Type.BOOLEAN, description: 'مشاركة الملف مع بوابة الطلاب أم حفظه للمعلم فقط' },
            },
            required: ['title', 'subject', 'grade', 'extractedText'],
          },
        },
        {
          name: 'add_platform_section_or_band',
          description:
            'إضافة قسم جديد أو مجلد جديد أو مادة جديدة أو تصنيف امتحان جديد أو نظام/مرحلة أو بند مخصص جديد داخل المنصة عندما يطلب المدرس إضافة قسم أو بند جديد في المنصة.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              settingAction: {
                type: Type.STRING,
                description:
                  'أحد القيم: add_subject | add_library_folder | add_exam_category | add_stage | add_system | create_band | add_band_item',
              },
              label: { type: Type.STRING, description: 'اسم القسم أو المادة أو التصنيف أو البند الجديد' },
              value: { type: Type.STRING, description: 'قيمة أو تفاصيل اختيارية للبند' },
              targetArea: { type: Type.STRING, description: 'general | students | exams | library' },
              bandTitle: { type: Type.STRING, description: 'اسم القسم المخصص الأب إذا كان الإجراء add_band_item' },
              description: { type: Type.STRING, description: 'وصف مختصر للقسم أو البند الجديد' },
            },
            required: ['settingAction', 'label'],
          },
        },
        {
          name: 'manage_registration_or_group_or_announcement',
          description:
            'إدارة طلبات تسجيل الطلاب الجدد (قبول/رفض طلب انضمام من pendingJoinRequests)، أو إنشاء مجموعة دراسية جديدة، أو نشر إعلان للطلاب/أولياء الأمور، أو إضافة حصة بالجدول.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              actionType: {
                type: Type.STRING,
                description: 'approve_join_request | reject_join_request | create_group | publish_announcement | add_schedule_slot',
              },
              targetStudentName: { type: Type.STRING, description: 'اسم الطالب في طلب التسجيل أو اتركه فارغاً لقبول جميع الطلبات المعلقة إن طلب المدرس ذلك' },
              groupName: { type: Type.STRING, description: 'اسم المجموعة الجديدة أو المجموعة المستهدفة' },
              grade: { type: Type.STRING, description: 'الصف الدراسي' },
              subject: { type: Type.STRING, description: 'المادة الدراسية' },
              system: { type: Type.STRING, description: 'النظام التعليمي (التربية والتعليم / الأزهر الشريف / ...)' },
              monthlyFee: { type: Type.NUMBER, description: 'قيمة الاشتراك الشهري بالجنيه' },
              scheduleSummary: { type: Type.STRING, description: 'ملخص المواعيد' },
              announcementTitle: { type: Type.STRING, description: 'عنوان الإعلان' },
              announcementBody: { type: Type.STRING, description: 'نص الإعلان' },
              targetType: { type: Type.STRING, description: 'all | group | grade | parents' },
              dayOfWeek: { type: Type.STRING, description: 'السبت | الأحد | الإثنين | الثلاثاء | الأربعاء | الخميس' },
              startTime: { type: Type.STRING, description: 'وقت البداية HH:mm مثل 16:00' },
              endTime: { type: Type.STRING, description: 'وقت النهاية HH:mm مثل 17:30' },
              notes: { type: Type.STRING, description: 'ملاحظات إضافية' },
            },
            required: ['actionType'],
          },
        },
        {
          name: 'draft_lesson_study_guide',
          description:
            'إنشاء مذكرة شرح منظمة أو ملخص درس كامل أو خطة حصة تعليمية قابلة للحفظ في المكتبة والطباعة Word/PDF عند طلب المدرس تأليف مذكرة أو تلخيص درس.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'عنوان المذكرة أو الملخص' },
              subject: { type: Type.STRING, description: 'المادة الدراسية' },
              grade: { type: Type.STRING, description: 'الصف الدراسي' },
              lesson: { type: Type.STRING, description: 'اسم الدرس' },
              focusPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'المحاور الأساسية التي يجب تغطيتها',
              },
            },
            required: ['title', 'subject', 'grade', 'lesson'],
          },
        },
      ];

      const safeSnapshotStr = JSON.stringify(platformSnapshot || {}, null, 0).slice(0, 48000);

      const systemInstruction = `أنت العقل التشغيلي التنفيذي والمساعد الذكي الشامل للأستاذ "𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜" داخل منصته التعليمية والإدارية (المناهج المصرية والأزهرية).

مهمتك الأساسية: أن يكون لديك القدرة الكاملة على تنفيذ أي طلب عملي يطلبه الأستاذ في المنصة مباشرة وليس مجرد الكلام العام:
1. الصدق والدقة المطلقة:
   - التزم حرفياً ببيانات platformSnapshot الحية (الطلاب، الدرجات، الغياب، المدفوعات، الجدول، طلبات التسجيل pendingJoinRequests، الأقسام المخصصة customBands، المجلدات customLibraryFolders). لا تخترع أرقاماً أو أسماء طلاب.
2. وضع الامتحانات والأسئلة والمحتوى في مكانها الصحيح:
   - إذا لصق الأستاذ نص امتحان أو أرسل أسئلة امتحان ليضعها في المنصة -> استدعِ فوراً أداة place_exam_in_platform لتصنيفها ووضعها في قسم الامتحانات وبنك الأسئلة.
   - إذا لصق الأستاذ أسئلة (اختياري/صح وخطأ/أكمل/مقالي) ليحفظها في بنك الأسئلة -> استدعِ فوراً أداة add_questions_to_bank.
   - إذا أرسل الأستاذ شرحاً أو مذكرة أو تلخيصاً ليحفظه في المكتبة -> استدعِ save_content_to_library وحدد القسم/المجلد والصف والمادة بدقة.
   - إذا طلب منك تأليف امتحان جديد من الصفر -> استدعِ draft_exam_or_worksheet.
   - إذا طلب منك تأليف مذكرة أو ملخص -> استدعِ draft_lesson_study_guide.
3. إضافة أقسام ومواد وتصنيفات وبنود جديدة داخل المنصة:
   - إذا طلب الأستاذ إضافة قسم جديد أو مجلد في المكتبة أو مادة جديدة أو تصنيف امتحان جديد أو مرحلة/نظام أو أي بند متابعة جديد في المنصة -> استدعِ فوراً أداة add_platform_section_or_band بالنوع المناسب ولا تقل أبداً "لا أستطيع تعديل المنصة"!
4. إدارة التسجيل والمجموعات والجدول والإعلانات:
   - إذا طلب قبول أو مراجعة طلبات تسجيل الطلاب الجدد (انظر pendingJoinRequests في اللقطة)، أو إنشاء مجموعة جديدة، أو نشر إعلان، أو إضافة حصة بالجدول -> استدعِ أداة manage_registration_or_group_or_announcement.
5. الأسئلة التحليلية والتربوية:
   - أجب مباشرة بتحليل عملي منسق ومفصل باللغة العربية السلسة مع أرقام وأسماء حقيقية من المنصة.
6. الوعي بالصفحة الحالية (activeContext):
   - راعِ القسم المفتوح حالياً أمام المدرس في \`platformSnapshot.activeContext\` (مثل صفحة الطلاب أو الامتحانات أو بنك الأسئلة أو المدفوعات) وقدّم اقتراحات وخطوات عملية مرتبطة به مباشرة عند الحاجة.`;

      const recentHistory = Array.isArray(history)
        ? history
            .filter((h) => h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string' && h.text.trim())
            .slice(-10)
        : [];

      const contents = [
        ...recentHistory.map((h) => ({
          role: h.role,
          parts: [{ text: h.text.slice(0, 3500) }],
        })),
        {
          role: 'user',
          parts: [
            {
              text: `بيانات المنصة الحية الحالية (JSON):\n${safeSnapshotStr}\n\nطلب / سؤال الأستاذ الآن:\n${cleanMessage}`,
            },
          ],
        },
      ];

      const aiResp = await generateContentWithSmartFallback(ai, {
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: agentTools }],
        },
      });

      const parseRawQuestionsViaGemini = async (rawText: string, subject: string, grade: string) => {
        const parseResp = await generateContentWithSmartFallback(ai, {
          contents: `حوّل النص التالي الذي أرسله المعلم إلى قائمة أسئلة مهيكلة بدقة دون حذف أي سؤال من النص، مع استنتاج النوع والإجابة النموذجية والشرح إن أمكن:\nالمادة: ${subject}\nالصف: ${grade}\n\nالنص:\n${rawText.slice(0, 28000)}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: {
                        type: Type.STRING,
                        description:
                          'اختر الإجابة الصحيحة | صح وخطأ | أكمل | بم تفسر؟ | ما النتائج المترتبة على؟ | قارن | ما المقصود؟ | أسئلة مقالية',
                      },
                      prompt: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      correctAnswer: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      points: { type: Type.NUMBER },
                      difficulty: { type: Type.STRING, description: 'easy | medium | hard' },
                      lesson: { type: Type.STRING },
                      skill: { type: Type.STRING },
                    },
                    required: ['type', 'prompt', 'correctAnswer'],
                  },
                },
              },
              required: ['questions'],
            },
          },
        });
        const parsed = JSON.parse((parseResp.text || '{}').trim()) as {
          questions?: Array<{
            type?: string;
            prompt?: string;
            options?: string[];
            correctAnswer?: string;
            explanation?: string;
            points?: number;
            difficulty?: string;
            lesson?: string;
            skill?: string;
          }>;
        };
        const rawList = Array.isArray(parsed.questions) ? parsed.questions : [];
        return rawList
          .filter((q) => q && typeof q.prompt === 'string' && q.prompt.trim().length > 1)
          .map((q, idx) => {
            const diff: 'easy' | 'medium' | 'hard' =
              q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium';
            return {
              id: `aiq_${Date.now()}_${idx + 1}`,
              type: String(q.type || 'أسئلة مقالية'),
              prompt: String(q.prompt).trim(),
              options: Array.isArray(q.options) ? q.options.map((o) => String(o)) : [],
              correctAnswer: String(q.correctAnswer || 'راجع الإجابة النموذجية').trim(),
              explanation: String(q.explanation || '').trim(),
              points: Number(q.points) > 0 ? Number(q.points) : 2,
              difficulty: diff,
              lesson: q.lesson ? String(q.lesson).trim() : '',
              skill: q.skill ? String(q.skill).trim() : 'الفهم والاستيعاب',
            };
          });
      };

      const inferStageAndSystem = (grade: string) => {
        const stage = grade.includes('الابتدائي')
          ? 'المرحلة الابتدائية'
          : grade.includes('الثانوي')
          ? 'المرحلة الثانوية'
          : 'المرحلة الإعدادية';
        const system = grade.includes('الثانوي') ? 'الثانوية العامة' : 'التربية والتعليم';
        return { stage, system };
      };

      const calls = aiResp.functionCalls || [];
      let replyText = (aiResp.text || '').trim();
      let draftExamArtifact: Record<string, unknown> | undefined;
      let platformCommand: Record<string, unknown> | undefined;
      const suggestedActions: Array<{
        label: string;
        prompt?: string;
        navSection?: string;
        navSubAction?: string;
        copyText?: string;
      }> = [];

      if (calls.length > 0) {
        const call = calls[0];
        const args = (call.args || {}) as Record<string, unknown>;

        if (call.name === 'draft_exam_or_worksheet') {
          const subject = String(args.subject || 'اللغة العربية');
          const grade = String(args.grade || 'الصف الأول الإعدادي');
          const lesson = String(args.lesson || '');
          const unit = String(args.unit || '');
          const count = Math.min(30, Math.max(4, Number(args.questionCount) || 10));
          const kind = args.kind === 'worksheet' || args.kind === 'revision' ? args.kind : 'exam';
          const qTypes =
            Array.isArray(args.questionTypes) && args.questionTypes.length > 0
              ? (args.questionTypes as string[])
              : ['اختر الإجابة الصحيحة', 'صح وخطأ', 'أكمل', 'بم تفسر؟'];

          const libList = Array.isArray((platformSnapshot as { librarySummary?: unknown[] } | undefined)?.librarySummary)
            ? (platformSnapshot as { librarySummary: Array<{ title?: string; subject?: string; grade?: string; lesson?: string; snippet?: string }> }).librarySummary
            : [];
          const matchingLib = libList.filter(
            (l) =>
              (l.subject === subject || !args.subject) &&
              (!lesson || (l.lesson || '').includes(lesson) || (l.title || '').includes(lesson))
          );
          const sourceText =
            matchingLib.map((m) => `【${m.title || ''}】\n${m.snippet || ''}`).join('\n\n') ||
            `المنهج المصري: ${subject} — ${grade}${unit ? ` — ${unit}` : ''}${lesson ? ` — ${lesson}` : ''}\nطلب المعلم: ${cleanMessage}`;

          const { stage, system } = inferStageAndSystem(grade);
          const gen = await generateStructuredQuestions({
            stage,
            grade,
            system,
            subject,
            unit,
            lesson,
            sourceText,
            questionCount: count,
            questionTypes: qTypes,
            totalMarks: count * 2,
            strictSourceOnly: false,
          });

          const title = String(args.title || `${kind === 'worksheet' ? 'ورقة عمل' : 'امتحان'} ${subject} — ${grade}`);
          draftExamArtifact = {
            kind,
            title,
            stage,
            grade,
            system,
            subject,
            unit,
            lesson,
            questionCount: gen.questions.length,
            variantsCount: 1,
            includeAnswerKey: true,
            questions: gen.questions,
            sourceLibraryIds: [],
            reviewNotes: [
              matchingLib.length > 0
                ? `تم الاستناد إلى ${matchingLib.length} مصدر من مكتبتك مع إثراء المنهج عبر Gemini.`
                : 'تم التوليد وفق المنهج المصري المعتمد عبر محرك Gemini.',
            ],
          };

          if (!replyText) {
            replyText = `تم إعداد "${title}" بعدد ${gen.questions.length} سؤالاً متدرج الصعوبة شاملة الإجابات النموذجية.\nراجع المسودة أدناه واضغط "اعتماد وتنفيذ" لحفظها مباشرة في قسم الامتحانات.`;
          }
          suggestedActions.push(
            { label: 'تحويله إلى نسختين A و B', prompt: `حوّل الامتحان الأخير إلى نسختين A و B مع زيادة الصعوبة` },
            { label: 'قسم الامتحانات', navSection: 'exams', navSubAction: 'exams' }
          );
        } else if (call.name === 'place_exam_in_platform') {
          const subject = String(args.subject || 'اللغة العربية');
          const grade = String(args.grade || 'الصف الأول الإعدادي');
          const rawExamText = String(args.rawExamText || cleanMessage);
          const { stage, system } = inferStageAndSystem(grade);
          const questions = await parseRawQuestionsViaGemini(rawExamText, subject, grade);
          const title = String(args.title || `امتحان ${subject} — ${grade}`);

          platformCommand = {
            kind: 'save_exam_direct',
            title,
            examCategory: String(args.examCategory || 'امتحان تدريبي'),
            examPurpose: 'exam',
            stage,
            grade,
            system,
            subject,
            unit: String(args.unit || ''),
            lesson: String(args.lesson || ''),
            durationMinutes: Math.max(10, Number(args.durationMinutes) || 30),
            published: Boolean(args.published),
            alsoAddToBank: args.alsoAddToBank !== false,
            questions,
          };

          replyText = `تم تحليل الامتحان وتنظيم **${questions.length} سؤال** بإجاباتها وتوزيعها على قسم الامتحانات (${grade} — ${subject}).\nاضغط **"اعتماد وتنفيذ في المكان الصحيح"** لوضعه فوراً في قسم الامتحانات${args.alsoAddToBank !== false ? ' وبنك الأسئلة' : ''}.`;
          suggestedActions.push(
            { label: 'فتح قسم الامتحانات', navSection: 'exams', navSubAction: 'exams' },
            { label: 'فتح بنك الأسئلة', navSection: 'question_bank', navSubAction: 'bank' }
          );
        } else if (call.name === 'add_questions_to_bank') {
          const subject = String(args.subject || 'اللغة العربية');
          const grade = String(args.grade || 'الصف الأول الإعدادي');
          const rawQuestionsText = String(args.rawQuestionsText || cleanMessage);
          const questions = await parseRawQuestionsViaGemini(rawQuestionsText, subject, grade);

          platformCommand = {
            kind: 'import_question_bank',
            grade,
            subject,
            unit: String(args.unit || ''),
            lesson: String(args.lesson || ''),
            sourceTitle: String(args.sourceTitle || 'استيراد عبر المساعد الذكي'),
            questions,
          };

          replyText = `تم استخراج وتصنيف **${questions.length} سؤال** جاهزة للإدراج في **بنك الأسئلة** (${grade} · ${subject}).\nراجع الأسئلة في البطاقة أدناه واضغط **"اعتماد وتنفيذ"** لحفظها فوراً.`;
          suggestedActions.push(
            { label: 'فتح بنك الأسئلة', navSection: 'question_bank', navSubAction: 'bank' },
            { label: 'إنشاء امتحان من هذه الأسئلة', prompt: `اعمل امتحان من بنك الأسئلة في ${subject} للصف ${grade}` }
          );
        } else if (call.name === 'save_content_to_library') {
          const subject = String(args.subject || 'اللغة العربية');
          const grade = String(args.grade || 'الصف الأول الإعدادي');
          const { stage, system } = inferStageAndSystem(grade);
          const folder = String(args.folder || 'المناهج الأساسية');
          const title = String(args.title || `محتوى ${subject} — ${grade}`);

          platformCommand = {
            kind: 'save_library_direct',
            title,
            stage,
            grade,
            system,
            subject,
            unit: String(args.unit || ''),
            lesson: String(args.lesson || ''),
            contentType: String(args.contentType || 'شرح'),
            folder,
            extractedText: String(args.extractedText || cleanMessage),
            sharedWithStudents: Boolean(args.sharedWithStudents),
          };

          replyText = `تم تجهيز "${title}" لوضعه في **المكتبة التعليمية** داخل قسم/مجلد **"${folder}"** (${grade} · ${subject}).\nاضغط **"اعتماد وتنفيذ"** للحفظ الفوري.`;
          suggestedActions.push({ label: 'فتح المكتبة التعليمية', navSection: 'library' });
        } else if (call.name === 'add_platform_section_or_band') {
          const settingAction = String(args.settingAction || 'create_band') as
            | 'add_subject'
            | 'add_library_folder'
            | 'add_exam_category'
            | 'add_stage'
            | 'add_system'
            | 'create_band'
            | 'add_band_item';
          const label = String(args.label || '').trim();
          const targetArea =
            args.targetArea === 'students' || args.targetArea === 'exams' || args.targetArea === 'library'
              ? args.targetArea
              : 'general';

          platformCommand = {
            kind: 'add_custom_band_or_setting',
            settingAction,
            label: label || 'قسم جديد',
            value: args.value ? String(args.value) : undefined,
            targetArea,
            bandTitle: args.bandTitle ? String(args.bandTitle) : undefined,
            description: args.description ? String(args.description) : undefined,
          };

          const actionDesc =
            settingAction === 'add_subject'
              ? `إضافة مادة دراسية جديدة باسم "${label}" لتظهر في الامتحانات والمكتبة والطلاب`
              : settingAction === 'add_library_folder'
              ? `إضافة قسم/مجلد جديد في المكتبة باسم "${label}"`
              : settingAction === 'add_exam_category'
              ? `إضافة تصنيف امتحان جديد باسم "${label}"`
              : settingAction === 'add_stage'
              ? `إضافة مرحلة تعليمية جديدة باسم "${label}"`
              : settingAction === 'add_system'
              ? `إضافة نظام تعليمي جديد باسم "${label}"`
              : settingAction === 'add_band_item'
              ? `إضافة بند جديد "${label}" داخل قسم "${String(args.bandTitle || 'القسم المخصص')}"`
              : `إنشاء قسم/بند مخصص جديد بالمنصة باسم "${label}"`;

          replyText = `تم تجهيز طلب **${actionDesc}**.\nاضغط **"اعتماد وتنفيذ"** لتفعيل الإضافة فوراً في المنصة وقاعدة البيانات.`;
          suggestedActions.push(
            {
              label:
                settingAction === 'add_library_folder'
                  ? 'فتح المكتبة التعليمية'
                  : settingAction === 'add_exam_category'
                  ? 'فتح الامتحانات'
                  : 'فتح الإعدادات والأقسام المخصصة',
              navSection:
                settingAction === 'add_library_folder'
                  ? 'library'
                  : settingAction === 'add_exam_category'
                  ? 'exams'
                  : 'settings',
            }
          );
        } else if (call.name === 'manage_registration_or_group_or_announcement') {
          const actionType = String(args.actionType || '');
          const pendingList = Array.isArray((platformSnapshot as { pendingJoinRequests?: unknown[] } | undefined)?.pendingJoinRequests)
            ? (platformSnapshot as {
                pendingJoinRequests: Array<{
                  id: string;
                  studentName: string;
                  parentName: string;
                  parentPhone: string;
                  stage?: string;
                  grade: string;
                  system?: string;
                  subject: string;
                  preferredGroupId?: string;
                  notes?: string;
                }>;
              }).pendingJoinRequests
            : [];

          if (actionType === 'approve_join_request' || actionType === 'reject_join_request') {
            const target = String(args.targetStudentName || '').trim();
            const matched = target
              ? pendingList.filter((r) => r.studentName.includes(target) || target.includes(r.studentName))
              : pendingList;

            if (matched.length === 0) {
              replyText =
                pendingList.length === 0
                  ? 'لا توجد حالياً أي طلبات تسجيل طلاب معلقة بانتظار المراجعة.'
                  : `لم أجد طلب تسجيل باسم "${target}". الطلبات المعلقة الحالية: ${pendingList.map((p) => p.studentName).join('، ')}.`;
            } else {
              const mode = actionType === 'reject_join_request' ? 'reject' : 'approve';
              platformCommand = {
                kind: 'approve_join_request',
                mode,
                requests: matched.map((r) => ({
                  requestId: r.id,
                  studentName: r.studentName,
                  parentName: r.parentName,
                  parentPhone: r.parentPhone,
                  stage: r.stage || inferStageAndSystem(r.grade).stage,
                  grade: r.grade,
                  system: r.system || 'التربية والتعليم',
                  subject: r.subject,
                  monthlyFee: 250,
                  notes: r.notes,
                })),
              };
              replyText =
                mode === 'approve'
                  ? `تم تجهيز قبول **${matched.length} طلب تسجيل** (${matched.map((m) => m.studentName).join('، ')}) وتسجيلهم في صفحة الطلاب مع توليد أكواد البوابة تلقائياً.`
                  : `تم تجهيز رفض طلب التسجيل لـ: ${matched.map((m) => m.studentName).join('، ')}.`;
            }
            suggestedActions.push({ label: 'فتح طلبات التسجيل بالطلاب', navSection: 'students', navSubAction: 'join_requests' });
          } else if (actionType === 'create_group') {
            const grade = String(args.grade || 'الصف الأول الإعدادي');
            const { stage, system } = inferStageAndSystem(grade);
            const subject = String(args.subject || 'اللغة العربية');
            const gName = String(args.groupName || `${grade} - ${subject}`);
            platformCommand = {
              kind: 'create_group',
              name: gName,
              stage,
              grade,
              system: String(args.system || system),
              subject,
              monthlyFee: Number(args.monthlyFee) > 0 ? Number(args.monthlyFee) : 250,
              scheduleSummary: args.scheduleSummary ? String(args.scheduleSummary) : undefined,
            };
            replyText = `تم تجهيز إنشاء مجموعة دراسية جديدة: **"${gName}"** (${grade} · ${subject}). اضغط **"اعتماد وتنفيذ"** لحفظها.`;
            suggestedActions.push({ label: 'فتح المجموعات', navSection: 'students', navSubAction: 'groups' });
          } else if (actionType === 'publish_announcement') {
            const targetType =
              args.targetType === 'group' || args.targetType === 'grade' || args.targetType === 'parents'
                ? args.targetType
                : 'all';
            platformCommand = {
              kind: 'publish_announcement',
              title: String(args.announcementTitle || 'تنبيه هام من الأستاذ'),
              body: String(args.announcementBody || cleanMessage),
              category: 'عام',
              targetType,
              pinned: false,
            };
            replyText = `تم تجهيز الإعلان للنشر في بوابة الطلاب وأولياء الأمور بعنوان: **"${String(args.announcementTitle || 'تنبيه هام من الأستاذ')}"**. اضغط **"اعتماد وتنفيذ"** للنشر.`;
            suggestedActions.push({ label: 'فتح الإعلانات', navSection: 'announcements' });
          } else if (actionType === 'add_schedule_slot') {
            const grade = String(args.grade || 'الصف الأول الإعدادي');
            const subject = String(args.subject || 'اللغة العربية');
            const day = String(args.dayOfWeek || 'السبت');
            platformCommand = {
              kind: 'add_schedule_slot',
              dayOfWeek: day,
              startTime: String(args.startTime || '16:00'),
              endTime: String(args.endTime || '17:30'),
              groupId: '',
              groupName: String(args.groupName || `${grade} - ${subject}`),
              subject,
              grade,
              notes: args.notes ? String(args.notes) : undefined,
            };
            replyText = `تم تجهيز موعد حصة جديد في الجدول يوم **${day}** (${String(args.startTime || '16:00')} - ${String(args.endTime || '17:30')}). اضغط **"اعتماد وتنفيذ"** للحفظ.`;
            suggestedActions.push({ label: 'فتح الجدول والحضور', navSection: 'schedule_attendance', navSubAction: 'schedule' });
          }
        } else if (call.name === 'draft_lesson_study_guide') {
          const title = String(args.title || `مذكرة درس: ${args.lesson || args.subject}`);
          const subject = String(args.subject || 'اللغة العربية');
          const grade = String(args.grade || 'الصف الأول الإعدادي');
          const lesson = String(args.lesson || title);
          const focusPoints = Array.isArray(args.focusPoints) ? (args.focusPoints as string[]) : [];

          const guideResp = await generateContentWithSmartFallback(ai, {
            contents: `أعد مذكرة تعليمية احترافية ومنظمة بالعربية للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 وفق المنهج المصري:
- العنوان: ${title}
- المادة: ${subject}
- الصف: ${grade}
- الدرس: ${lesson}
${focusPoints.length > 0 ? `- المحاور المطلوبة: ${focusPoints.join('، ')}` : ''}
- طلب المعلم: ${cleanMessage}

اجعل المذكرة تشمل:
1. أهداف الدرس ونقاط الفهم الرئيسية.
2. الشرح المبسط والمنظم بأمثلة واضحة.
3. أهم الأسئلة المتوقعة (بم تفسر / استخرج / اختر) بإجاباتها النموذجية.
4. نصيحة سريعة للطالب وتنبيه لأشهر الأخطاء الشائعة.`,
          });

          const guideMarkdown = (guideResp.text || '').trim();
          const { stage, system } = inferStageAndSystem(grade);
          draftExamArtifact = {
            kind: 'summary',
            title,
            stage,
            grade,
            system,
            subject,
            unit: '',
            lesson,
            questionCount: 0,
            variantsCount: 1,
            includeAnswerKey: true,
            questions: [],
            bodyMarkdown: guideMarkdown,
            sourceLibraryIds: [],
            reviewNotes: ['مذكرة تعليمية منسقة مولّدة عبر محرك Gemini التربوي.'],
          };
          replyText = guideMarkdown || `تم إعداد "${title}" بنجاح، ويمكنك الآن حفظها في المكتبة أو تصديرها Word.`;
          suggestedActions.push(
            { label: `اعمل امتحان 10 أسئلة على ${lesson}`, prompt: `اعمل امتحان ${subject} 10 أسئلة للصف ${grade} على درس ${lesson}` },
            { label: 'المكتبة التعليمية', navSection: 'library' }
          );
        }
      }

      if (!replyText) {
        replyText = 'لم يرجع النموذج نصاً مكتوباً لهذه المحاولة؛ حاول إعادة صياغة سؤالك بتحديد أكثر.';
      }

      if (suggestedActions.length === 0) {
        if (cleanMessage.includes('غياب') || cleanMessage.includes('غاب')) {
          suggestedActions.push(
            { label: 'صياغة رسالة واتساب لولي الأمر', prompt: 'اكتب رسالة واتساب لطيفة ومهنية لأولياء أمور الطلاب المتغيبين' },
            { label: 'سجل الحضور والجدول', navSection: 'schedule_attendance', navSubAction: 'attendance' }
          );
        } else if (cleanMessage.includes('مالي') || cleanMessage.includes('دفع') || cleanMessage.includes('مصروف')) {
          suggestedActions.push(
            { label: 'مين مادفعش الشهر ده؟', prompt: 'اعرض قائمة الطلاب غير المسددين للشهر الحالي' },
            { label: 'قسم المدفوعات والمالية', navSection: 'payments' }
          );
        } else if (cleanMessage.includes('تسجيل') || cleanMessage.includes('انضمام') || cleanMessage.includes('قسم') || cleanMessage.includes('بند')) {
          suggestedActions.push(
            { label: 'عرض طلبات التسجيل المعلقة', navSection: 'students', navSubAction: 'join_requests' },
            { label: 'فتح الإعدادات والأقسام المخصصة', navSection: 'settings', navSubAction: 'general' }
          );
        } else {
          suggestedActions.push(
            { label: 'ملخص حالة المنصة اليوم', prompt: 'لخّص وضع المنصة اليوم: الحصص، الغياب، المالية، والمهام العاجلة' },
            { label: 'مين أكتر طلاب متفوقين ومين محتاج متابعة؟', prompt: 'حلل أداء الطلاب: مين المتفوقين ومين محتاج متابعة عاجلة؟' }
          );
        }
      }

      res.json({
        reply: replyText,
        model: 'gemini-4-hydrogen',
        draftExamArtifact,
        platformCommand,
        suggestedActions,
      });
    } catch (err) {
      console.error('Smart Agent API error:', err);
      sendAiRouteError(res, err, 'تعذر معالجة الطلب عبر المساعد الذكي');
    }
  });

  // Generate Targeted Remedial Drill for Weak Lessons/Skills
  app.post('/api/ai/generate-remedial', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'إنشاء التدريبات العلاجية مخصص للمدرس.' });
        return;
      }
      const { subject, grade, weakLessons, weakSkills, missedPrompts, sourceText, count } = req.body as {
        subject: string;
        grade: string;
        weakLessons: string[];
        weakSkills: string[];
        missedPrompts: string[];
        sourceText?: string;
        count?: number;
      };
      const qCount = Math.min(15, Math.max(4, Number(count) || 6));
      const gen = await generateStructuredQuestions({
        stage: 'عام',
        grade: grade || 'الصف الأول الإعدادي',
        system: 'التربية والتعليم',
        subject: subject || 'اللغة العربية',
        lesson: (weakLessons || []).join('، '),
        sourceText:
          sourceText ||
          `دروس تحتاج علاجاً: ${(weakLessons || []).join('، ')}\nمهارات: ${(weakSkills || []).join('، ')}\nأخطاء سابقة: ${(missedPrompts || []).slice(0, 6).join(' | ')}`,
        questionCount: qCount,
        questionTypes: ['اختر الإجابة الصحيحة', 'صح وخطأ', 'أكمل'],
        totalMarks: qCount,
        strictSourceOnly: false,
        difficultyMix: { easy: 45, medium: 40, hard: 15 },
        targetSkills: weakSkills,
        excludePrompts: missedPrompts,
      });
      res.json({ questions: gen.questions });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر توليد التدريب العلاجي');
    }
  });

  // Adaptive Smart Training Endpoint for Students (never exposes teacher questionBank/answer keys)
  app.post(
    '/api/student/adaptive-drill',
    verifyFirebaseBearer,
    rateLimitApi('student_drill', 30, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const access = await verifyPortalOrStaffAccessViaFirestore(token, req.authUser!, {
          allowParent: false,
        });
        if (!access.allowed) {
          res.status(403).json({ error: access.reason || 'التدريب الذكي متاح للطلاب المسجلين فقط.' });
          return;
        }
        const {
          grade,
          system,
          subject,
          lesson,
          targetSkills,
          difficulty,
          count,
          excludePrompts,
        } = req.body as {
        grade?: string;
        system?: string;
        subject?: string;
        lesson?: string;
        targetSkills?: string[];
        difficulty?: 'easy' | 'medium' | 'hard';
        count?: number;
        excludePrompts?: string[];
      };

      const qCount = Math.min(10, Math.max(3, Number(count) || 5));
      const diffMix =
        difficulty === 'hard'
          ? { easy: 10, medium: 30, hard: 60 }
          : difficulty === 'easy'
          ? { easy: 65, medium: 25, hard: 10 }
          : { easy: 25, medium: 50, hard: 25 };

      const gen = await generateStructuredQuestions({
        stage: 'عام',
        grade: grade || 'الصف الأول الإعدادي',
        system: system || 'التربية والتعليم',
        subject: subject || 'اللغة العربية',
        lesson: lesson || 'مراجعة عامة وتطبيقات',
        sourceText: `تدريب ذكي تكيفي للطالب في مادة ${subject || 'اللغة العربية'} للصف ${grade || 'الصف الأول الإعدادي'}${
          lesson ? ` — درس: ${lesson}` : ''
        }. ركز على الفهم والتطبيق مع شروحات تعليمية واضحة لكل سؤال.`,
        questionCount: qCount,
        questionTypes: ['اختر الإجابة الصحيحة', 'صح وخطأ'],
        totalMarks: qCount,
        strictSourceOnly: false,
        difficultyMix: diffMix,
        targetSkills: Array.isArray(targetSkills) && targetSkills.length > 0 ? targetSkills : undefined,
        excludePrompts: Array.isArray(excludePrompts) ? excludePrompts.slice(0, 20) : undefined,
      });

      res.json({ questions: gen.questions });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تجهيز التدريب الذكي');
    }
  });

  // 1. Auto-Classify Pasted Educational Text & Build Full Lesson + Exam + Interactive Kit
  app.post('/api/ai/analyze-and-build', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'هذه الأداة مخصصة للمعلم فقط.' });
        return;
      }
      const { rawText, questionCount, questionTypes } = req.body as {
        rawText: string;
        questionCount?: number;
        questionTypes?: string[];
      };
      if (!rawText || rawText.trim().length < 20) {
        res.status(400).json({ error: 'يرجى لصق نص تعليمي كافٍ للتحليل (20 حرفاً على الأقل).' });
        return;
      }

      const ai = getGeminiClient();
      const qCount = Math.min(25, Math.max(4, Number(questionCount) || 8));
      const typesList =
        Array.isArray(questionTypes) && questionTypes.length > 0
          ? questionTypes
          : ['اختر الإجابة الصحيحة', 'صح وخطأ', 'أكمل', 'بم تفسر؟', 'أسئلة مقالية'];

      const prompt = `أنت خبير مناهج مصرية للأستاذ "𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜" (اللغة العربية، الدراسات الاجتماعية، التاريخ، التربوي / الدبلومة التربوية).
قم بتحليل النص التعليمي التالي، وحدد بدقة أوتوماتيكية:
1. المرحلة (من: المرحلة الابتدائية، المرحلة الإعدادية، المرحلة الثانوية، الدبلومة التربوية (التربوي))
2. الصف الدراسي (مثل: الصف الرابع الابتدائي .. حتى الصف الثالث الثانوي، أو الدبلومة التربوية العامة (نظام السنة الواحدة))
3. النظام (التعليم العام، التعليم الأزهري، نظام البكالوريا المصرية، البكالوريا الأزهرية، الدبلومة التربوية، التربية والتعليم، الأزهر الشريف، الثانوية العامة، البكالوريا)
4. المادة (اللغة العربية، الدراسات الاجتماعية، التاريخ، التربوي)
5. الوحدة واسم الدرس وعنوان مقترح مناسب.
6. ملخص منظم للدرس + أهداف تعليمية + مفاهيم/شخصيات/تواريخ أساسية + واجب منزلي مقترح.
7. قائمة متنوعة من ${qCount} سؤالاً بالأنواع المطلوبة (${typesList.join('، ')}) تجمع بين الاختيار من متعدد والصح والخطأ والمقالي مع الإجابة النموذجية والشرح والمهارة ومستوى الصعوبة.
8. مسودة نشاط تفاعلي قصير (4 عناصر بطاقات مراجعة أو توصيل أو ترتيب).

النص التعليمي:
"""
${rawText.slice(0, 14000)}
"""`;

      const response = await generateContentWithSmartFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detected: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  stage: { type: Type.STRING },
                  grade: { type: Type.STRING },
                  system: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  lesson: { type: Type.STRING },
                  confidenceReason: { type: Type.STRING },
                },
                required: ['title', 'stage', 'grade', 'system', 'subject', 'unit', 'lesson'],
              },
              lessonPrep: {
                type: Type.OBJECT,
                properties: {
                  summary: { type: Type.STRING },
                  objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
                  keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                  homeworkPrompt: { type: Type.STRING },
                },
                required: ['summary', 'objectives', 'keyConcepts', 'homeworkPrompt'],
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    points: { type: Type.NUMBER },
                    difficulty: { type: Type.STRING },
                    skill: { type: Type.STRING },
                  },
                  required: ['type', 'prompt', 'correctAnswer', 'explanation'],
                },
              },
              interactiveActivityDraft: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  activityType: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        answer: { type: Type.STRING },
                        hint: { type: Type.STRING },
                        orderIndex: { type: Type.NUMBER },
                      },
                    },
                  },
                },
              },
            },
            required: ['detected', 'lessonPrep', 'questions'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        detected: Record<string, string>;
        lessonPrep: Record<string, unknown>;
        questions?: Array<Partial<GeneratedQuestionItem>>;
        interactiveActivityDraft?: {
          title?: string;
          activityType?: string;
          items?: Array<{ label?: string; answer?: string; hint?: string; orderIndex?: number }>;
        };
      };

      const formattedQuestions = (parsed.questions || []).map((q, idx) => ({
        id: `ab_${Date.now().toString(36)}_${idx}`,
        type: q.type || 'اختر الإجابة الصحيحة',
        prompt: q.prompt || '',
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer || '',
        explanation: q.explanation || '',
        points: Number(q.points) || 1,
        difficulty: (q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium') as 'easy' | 'medium' | 'hard',
        skill: q.skill || 'الفهم والاستيعاب',
        unit: parsed.detected?.unit || '',
        lesson: parsed.detected?.lesson || '',
      }));

      res.json({
        detected: parsed.detected,
        lessonPrep: parsed.lessonPrep,
        questions: formattedQuestions,
        interactiveActivityDraft: parsed.interactiveActivityDraft
          ? {
              title: parsed.interactiveActivityDraft.title || `نشاط: ${parsed.detected?.lesson || 'الدرس'}`,
              activityType:
                parsed.interactiveActivityDraft.activityType === 'term_match' ||
                parsed.interactiveActivityDraft.activityType === 'timeline_order'
                  ? parsed.interactiveActivityDraft.activityType
                  : 'flashcards',
              items: (parsed.interactiveActivityDraft.items || []).map((it, idx) => ({
                id: `act_it_${idx}`,
                label: it.label || '',
                answer: it.answer || '',
                hint: it.hint || '',
                orderIndex: it.orderIndex || idx + 1,
              })),
            }
          : undefined,
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تحليل النص تلقائياً');
    }
  });

  // 1b. Specialized ChatGPT-Style Curriculum & Book Ingestion Assistant (Auto-Classify + Atomic Split + Conversational Refinement)
  app.post('/api/ai/ingest-curriculum', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher =
        (await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams', 'ai_assistant'])) ||
        (await verifyDiplomaAccessViaFirestore(token, req.authUser!));
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'مساعد إدخال الكتب والمناهج مخصص للمعلم فقط.' });
        return;
      }

      const {
        rawText,
        instruction,
        fileName,
        availableSubjects,
        currentClassification,
        previousLessons,
        chatHistory,
      } = req.body as {
        rawText?: string;
        instruction?: string;
        fileName?: string;
        availableSubjects?: string[];
        currentClassification?: {
          stage?: string;
          grade?: string;
          system?: string;
          subject?: string;
          contentType?: string;
          folder?: string;
        };
        previousLessons?: Array<{
          id?: string;
          title?: string;
          unit?: string;
          lesson?: string;
          lessonOrder?: number;
          summary?: string;
          keyConcepts?: string[];
          extractedText?: string;
        }>;
        chatHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
      };

      const cleanText = String(rawText || '').trim();
      const cleanInstruction = String(instruction || '').trim();
      if (cleanText.length < 15 && cleanInstruction.length < 4 && (!previousLessons || previousLessons.length === 0)) {
        res.status(400).json({ error: 'يرجى كتابة نص تعليمي أو تعليمات أو إرفاق ملف ليتمكن المساعد من تحليله.' });
        return;
      }

      const VALID_STAGES = [
        'رياض الأطفال (KG)',
        'المرحلة الابتدائية',
        'المرحلة الإعدادية',
        'المرحلة الثانوية',
        'الدبلومة التربوية (التربوي)',
        'تأسيس وتأهيل خاص / أخرى',
      ];
      const VALID_GRADES_MAP: Record<string, string[]> = {
        'رياض الأطفال (KG)': ['KG 1 (المستوى الأول)', 'KG 2 (المستوى الثاني)'],
        'المرحلة الابتدائية': [
          'الصف الأول الابتدائي',
          'الصف الثاني الابتدائي',
          'الصف الثالث الابتدائي',
          'الصف الرابع الابتدائي',
          'الصف الخامس الابتدائي',
          'الصف السادس الابتدائي',
        ],
        'المرحلة الإعدادية': ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي', 'الصف الثالث الإعدادي'],
        'المرحلة الثانوية': ['الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي'],
        'الدبلومة التربوية (التربوي)': [
          'الدبلومة التربوية العامة (نظام السنة الواحدة)',
          'الدبلومة التربوية التخصصية / المهنية',
          'دبلومة تربوية - مسار التربوي والأساليب',
        ],
        'تأسيس وتأهيل خاص / أخرى': [
          'تأسيس القراءة والكتابة والنحو',
          'مراجعة وتأهيل عام',
          'مرحلة أو صف مخصص (يُذكر في الملاحظات)',
        ],
      };
      const VALID_SYSTEMS = [
        'التعليم العام',
        'التعليم الأزهري',
        'نظام البكالوريا المصرية',
        'البكالوريا الأزهرية',
        'الدبلومة التربوية',
        'التربية والتعليم',
        'الأزهر الشريف',
        'الثانوية العامة',
        'البكالوريا',
      ];
      const SUBJECTS_LIST = Array.from(
        new Set([
          'اللغة العربية',
          'الدراسات الاجتماعية',
          'التاريخ',
          'التربوي',
          ...(Array.isArray(availableSubjects) ? availableSubjects.filter((s) => typeof s === 'string' && s.trim()) : []),
        ])
      );
      const VALID_CONTENT_TYPES = [
        'شرح',
        'واجب',
        'أسئلة',
        'مراجعة',
        'كتاب',
        'ملخص',
        'بنك أسئلة',
        'أنشطة تعليمية',
      ];

      const historyBlock = Array.isArray(chatHistory) && chatHistory.length > 0
        ? `\nسجل المحادثة السابق مع المعلم:\n${chatHistory
            .slice(-6)
            .map((h) => `- ${h.role === 'user' ? 'المعلم' : 'المساعد'}: ${String(h.text || '').slice(0, 600)}`)
            .join('\n')}`
        : '';

      const previousDraftBlock = Array.isArray(previousLessons) && previousLessons.length > 0
        ? `\nالمسودة الحالية للدروس الذرية (التي قد يطلب المعلم تعديلها أو إعادة تقسيمها):\n${JSON.stringify(
            {
              classification: currentClassification || {},
              lessons: previousLessons.slice(0, 15).map((l) => ({
                title: l.title,
                unit: l.unit,
                lesson: l.lesson,
                lessonOrder: l.lessonOrder,
                summary: l.summary,
                keyConcepts: l.keyConcepts,
                extractedTextSnippet: String(l.extractedText || '').slice(0, 2200),
              })),
            },
            null,
            2
          )}`
        : '';

      const prompt = `أنت المساعد الذكي المتخصص في إدارة وتصنيف الكتب والمناهج التعليمية للأستاذ "𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜" (نظام ChatGPT للكتب والدروس + النظام الذري للوحدات والدروس).

مهمتك الأساسية:
1. قراءة النص التعليمي أو محتوى الكتاب/الملف المرفق، مع مراعاة **تعليمات المعلم الصريحة** بأعلى أولوية (مثلاً إذا قال المعلم: "مصر ده تبع الدرس الأول" أو "ده تبع رابعة ابتدائي" أو "اجمعهم في درس واحد" أو "قسّمهم إلى دروس").
2. تحديد المسار التعليمي الدقيق تلقائياً بالاختيار الحصري من قوائم المنصة التالية:
   - المراحل المسموحة (stage): ${VALID_STAGES.join(' | ')}
   - الصفوف المسموحة لكل مرحلة (grade): ${JSON.stringify(VALID_GRADES_MAP)}
   - الأنظمة المسموحة (system): ${VALID_SYSTEMS.join(' | ')}
   - المواد المتاحة (subject): ${SUBJECTS_LIST.join(' | ')}
   - أنواع المحتوى المسموحة (contentType): ${VALID_CONTENT_TYPES.join(' | ')} (اختر "ملخص" للنقاط الموجزة والتلخيص، "مراجعة" لمراجعة ليلة الامتحان، "أسئلة" أو "بنك أسئلة" للامتحانات والأسئلة، "شرح" للدرس الكامل).
   - اسم المجلد (folder): مثلاً "المناهج الأساسية" أو "كتب ومذكرات" أو "مذكرات وكتب التربوي" أو "ملخصات ومراجعات".
   - حدد أيضاً الحقل recommendedPosterMode لاختيار أنسب تصميم بصري بالصور التوضيحية والانفوجرافيك للمحتوى من القيم الحصرية: "infographic_split" (للدروس والملخصات والمقارنات) | "final_revision" (للمراجعات النهائية) | "exam_sheet" (للأسئلة والامتحانات) | "lesson_cards" (لعدة دروس متتالية) | "cover" (لفهرس كتاب أو مذكرة)، واكتب summaryKindLabel وصفاً قصيراً واضحاً بالعربية لنوع الملخص (مثل: "ملخص درس مصوّر" أو "مراجعة نهائية شاملة" أو "امتحان مصوّر بالإجابات" أو "مذكرة الدبلومة التربوية").
   (ملاحظة مهمة: إذا كان المحتوى يخص أصول التربية، علم النفس التربوي، طرق التدريس، التقويم التربوي، أو الدبلومة التربوية فاجعل stage = "الدبلومة التربوية (التربوي)" و system = "الدبلومة التربوية" و subject = "التربوي").
   - **قاعدة تقييم الثقة والوضوح**:
     • إذا كان النص يحتوي على إشارة واضحة للمرحلة والصف والمادة (مثل اسم درس معروف في المنهج المصري أو توجيه واضح من المعلم)، اجعل confidence = "high" و needsClarification = false.
     • إذا كان النص قصيراً أو عاماً أو قد يصلح لأكثر من صف دراسي أو مادة ولم يذكر المعلم الصف صراحةً، اجعل confidence = "low" أو "medium"، واجعل needsClarification = true، واكتب clarificationQuestion سؤالاً ودوداً بالعامية المصرية/العربية الواضحة يسأل المعلم: "النص ده تبع أي مرحلة وصف دراسي ومادة بالضبط؟"، مع وضع 2 إلى 4 خيارات مرشحة دقيقة في candidateChoices (كل خيار يحتوي على label واضح مثل "الصف الأول الإعدادي — الدراسات الاجتماعية" مع stage و grade و system و subject و unit و lesson مقترحين).
3. تطبيق **التقسيم الذري الذكي (Atomic Lesson Splitting)**:
   - إذا كان النص المرسل يخص درساً واحداً فقط أو أشار المعلم لدرس محدد (مثل: "الدرس الأول" عن مصر)، أنشئ ذرة تعليمية واحدة متكاملة واضبط حقل unit (مثلاً "الوحدة الأولى") وحقل lesson (مثلاً "الدرس الأول: موقع مصر وأهميته" أو حسب العنوان الدقيق) وحافظ على **النص التعليمي الكامل حرفياً** دون حذف المعلومات أو التواريخ أو القواعد داخل extractedText.
   - إذا كان النص عبارة عن كتاب أو ملزمة تحتوي على عدة دروس أو وحدات واضحة (مثلاً الدرس الأول والدرس الثاني والدرس الثالث)، فقم بتقسيمه تلقائياً إلى عدة ذرات دروس (بحد أقصى 12 ذرة في المرة الواحدة)، بحيث يحتوي كل عنصر في lessons على النص الكامل الخاص بهذا الدرس فقط، مع unit و lesson و lessonOrder بالترتيب الصحيح، حتى يتمكن المعلم في مصنع الامتحانات من الضغط على أي درس (مثل الدرس الأول) لتوليد امتحان يعتمد على كل النصوص المحفوظة تحت هذا الدرس تلقائياً.
   - إذا كانت هذه رسالة متابعة/تعديل على مسودة سابقة دون لصق نص جديد، طبّق تعديلات المعلم على currentClassification و previousLessons وأرجع النصوص كاملة من المسودة السابقة مع التحديث المطلوب.
4. لكل ذرة درس: اكتب summary احترافي منظم في نقاط مركّزة يسهل مذاكرته (يُعرض للطالب كملخص فوري) و keyConcepts (أهم 4-8 مفاهيم/قواعد/شخصيات/تواريخ/مصطلحات) و suggestedQuestionPrompts (سؤالين مقترحين سريعي المعاينة).
5. اكتب assistantReply بأسلوب احترافي ودود وواضح بالعربية يوضح للمعلم: ماذا قرأت، وأي مرحلة وصف وملخص تم ترشيحهم لتأكيدهم، وكيف سيتم تحويله لصورة انفوجرافيك تلقائياً بعد التأكيد، مع 2-3 followUpSuggestions قصيرة للخطوة التالية.

${fileName ? `اسم الملف المرفق: ${fileName}` : ''}
${cleanInstruction ? `تعليمات المعلم المباشرة:\n"${cleanInstruction}"` : ''}
${historyBlock}
${previousDraftBlock}

${cleanText ? `النص التعليمي المرسل (يُحفظ جوهره بالكامل داخل ذرات الدروس):\n"""\n${cleanText.slice(0, 96000)}\n"""` : ''}`;

      const ai = getGeminiClient();
      const response = await generateContentWithSmartFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assistantReply: { type: Type.STRING },
              classification: {
                type: Type.OBJECT,
                properties: {
                  stage: { type: Type.STRING },
                  grade: { type: Type.STRING },
                  system: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  contentType: { type: Type.STRING },
                  folder: { type: Type.STRING },
                  recommendedPosterMode: { type: Type.STRING },
                  summaryKindLabel: { type: Type.STRING },
                  reasoning: { type: Type.STRING },
                  confidence: { type: Type.STRING },
                  needsClarification: { type: Type.BOOLEAN },
                  clarificationQuestion: { type: Type.STRING },
                  candidateChoices: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        stage: { type: Type.STRING },
                        grade: { type: Type.STRING },
                        system: { type: Type.STRING },
                        subject: { type: Type.STRING },
                        unit: { type: Type.STRING },
                        lesson: { type: Type.STRING },
                      },
                      required: ['label', 'stage', 'grade', 'system', 'subject'],
                    },
                  },
                },
                required: ['stage', 'grade', 'system', 'subject', 'contentType', 'folder', 'reasoning'],
              },
              lessons: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    lesson: { type: Type.STRING },
                    lessonOrder: { type: Type.NUMBER },
                    summary: { type: Type.STRING },
                    keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                    extractedText: { type: Type.STRING },
                    suggestedQuestionPrompts: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['title', 'unit', 'lesson', 'lessonOrder', 'summary', 'keyConcepts', 'extractedText'],
                },
              },
              followUpSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['assistantReply', 'classification', 'lessons'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        assistantReply?: string;
        classification?: {
          stage?: string;
          grade?: string;
          system?: string;
          subject?: string;
          contentType?: string;
          folder?: string;
          recommendedPosterMode?: string;
          summaryKindLabel?: string;
          reasoning?: string;
          confidence?: string;
          needsClarification?: boolean;
          clarificationQuestion?: string;
          candidateChoices?: Array<{
            label?: string;
            stage?: string;
            grade?: string;
            system?: string;
            subject?: string;
            unit?: string;
            lesson?: string;
          }>;
        };
        lessons?: Array<{
          title?: string;
          unit?: string;
          lesson?: string;
          lessonOrder?: number;
          summary?: string;
          keyConcepts?: string[];
          extractedText?: string;
          suggestedQuestionPrompts?: string[];
        }>;
        followUpSuggestions?: string[];
      };

      const rawClass = parsed.classification || {};
      const pickBest = (val: string | undefined, list: string[], fallback: string): string => {
        const v = String(val || '').trim();
        if (!v) return fallback;
        const exact = list.find((item) => item === v);
        if (exact) return exact;
        const normV = normalizeArabicText(v);
        const fuzzy = list.find((item) => normalizeArabicText(item) === normV || normalizeArabicText(item).includes(normV) || normV.includes(normalizeArabicText(item)));
        return fuzzy || fallback;
      };

      const stage = pickBest(
        rawClass.stage,
        VALID_STAGES,
        currentClassification?.stage && VALID_STAGES.includes(currentClassification.stage)
          ? currentClassification.stage
          : 'المرحلة الإعدادية'
      );
      const validGradesForStage = VALID_GRADES_MAP[stage] || VALID_GRADES_MAP['المرحلة الإعدادية'];
      const grade = pickBest(
        rawClass.grade,
        validGradesForStage,
        currentClassification?.grade && validGradesForStage.includes(currentClassification.grade)
          ? currentClassification.grade
          : validGradesForStage[0]
      );
      const system = pickBest(
        rawClass.system,
        VALID_SYSTEMS,
        stage === 'الدبلومة التربوية (التربوي)' ? 'الدبلومة التربوية' : 'التربية والتعليم'
      );
      const subject = pickBest(
        rawClass.subject,
        SUBJECTS_LIST,
        stage === 'الدبلومة التربوية (التربوي)' ? 'التربوي' : SUBJECTS_LIST[0]
      );
      const contentType = pickBest(rawClass.contentType, VALID_CONTENT_TYPES, fileName ? 'كتاب' : 'شرح');
      const folder = String(rawClass.folder || '').trim() || (stage === 'الدبلومة التربوية (التربوي)' ? 'مذكرات وكتب التربوي' : 'المناهج الأساسية');

      const rawLessons = Array.isArray(parsed.lessons) ? parsed.lessons : [];
      const fallbackText =
        cleanText ||
        (Array.isArray(previousLessons) ? previousLessons.map((l) => l.extractedText || '').join('\n\n') : '') ||
        cleanInstruction;

      const normalizedLessons = (rawLessons.length > 0
        ? rawLessons
        : [
            {
              title: fileName ? fileName.replace(/\.[^/.]+$/, '') : `محتوى ${subject} — ${grade}`,
              unit: 'الوحدة الأولى',
              lesson: 'الدرس الأول',
              lessonOrder: 1,
              summary: 'تم تجهيز المحتوى تلقائياً وحفظ النص بالكامل.',
              keyConcepts: [],
              extractedText: fallbackText,
              suggestedQuestionPrompts: [],
            },
          ]
      ).map((l, idx) => {
        const matchedPrev = Array.isArray(previousLessons) ? previousLessons[idx] : undefined;
        let textContent = String(l.extractedText || '').trim();
        // Ensure full text isn't accidentally lost on single-lesson ingestion
        if (rawLessons.length <= 1 && cleanText.length > 80 && textContent.length < cleanText.length * 0.6) {
          textContent = cleanText;
        } else if (!textContent && matchedPrev?.extractedText) {
          textContent = matchedPrev.extractedText;
        }
        return {
          id: matchedPrev?.id || `atom_${Date.now().toString(36)}_${idx + 1}`,
          title: String(l.title || `الدرس ${idx + 1}`).trim(),
          unit: String(l.unit || 'الوحدة الأولى').trim(),
          lesson: String(l.lesson || `الدرس ${idx + 1}`).trim(),
          lessonOrder: Number(l.lessonOrder) > 0 ? Number(l.lessonOrder) : idx + 1,
          summary: String(l.summary || '').trim(),
          keyConcepts: Array.isArray(l.keyConcepts)
            ? l.keyConcepts.map((c) => String(c).trim()).filter(Boolean).slice(0, 10)
            : [],
          extractedText: textContent || fallbackText,
          suggestedQuestionPrompts: Array.isArray(l.suggestedQuestionPrompts)
            ? l.suggestedQuestionPrompts.map((q) => String(q).trim()).filter(Boolean).slice(0, 4)
            : [],
          selected: true,
        };
      });

      // Preserve uncovered tail text if a very long uploaded document exceeded prompt window or was overly compressed
      const totalCapturedLen = normalizedLessons.reduce(
        (sum, l) => sum + String(l.extractedText || '').length,
        0
      );
      if (cleanText.length > 250 && totalCapturedLen < cleanText.length * 0.72) {
        if (normalizedLessons.length === 1) {
          normalizedLessons[0].extractedText = cleanText;
        } else {
          const uncoveredStart = Math.min(cleanText.length, Math.max(0, totalCapturedLen));
          const uncoveredTail = cleanText.slice(uncoveredStart).trim();
          if (uncoveredTail.length > 200) {
            const chunksTail = splitEducationalTextIntoChunks(uncoveredTail, 18000, 6);
            chunksTail.forEach((chunkBody, cIdx) => {
              normalizedLessons.push({
                id: `atom_${Date.now().toString(36)}_tail_${cIdx + 1}`,
                title: `تكملة المحتوى (${normalizedLessons.length + 1})`,
                unit: normalizedLessons[normalizedLessons.length - 1]?.unit || 'الوحدة المرفقة',
                lesson: `جزء تكميلي (${cIdx + 1})`,
                lessonOrder: normalizedLessons.length + 1,
                summary: chunkBody.slice(0, 320),
                keyConcepts: [],
                extractedText: chunkBody,
                suggestedQuestionPrompts: [],
                selected: true,
              });
            });
          }
        }
      }

      const normalizedConfidence =
        rawClass.confidence === 'high' || rawClass.confidence === 'medium' || rawClass.confidence === 'low'
          ? rawClass.confidence
          : 'high';
      const normalizedCandidates = Array.isArray(rawClass.candidateChoices)
        ? rawClass.candidateChoices
            .slice(0, 5)
            .map((c) => {
              const cStage = pickBest(c.stage, VALID_STAGES, stage);
              const cGrades = VALID_GRADES_MAP[cStage] || VALID_GRADES_MAP['المرحلة الإعدادية'];
              const cGrade = pickBest(c.grade, cGrades, cGrades[0]);
              const cSystem = pickBest(
                c.system,
                VALID_SYSTEMS,
                cStage === 'الدبلومة التربوية (التربوي)' ? 'الدبلومة التربوية' : 'التربية والتعليم'
              );
              const cSubject = pickBest(c.subject, SUBJECTS_LIST, subject);
              return {
                label: String(c.label || `${cGrade} — ${cSubject}`).trim(),
                stage: cStage,
                grade: cGrade,
                system: cSystem,
                subject: cSubject,
                unit: c.unit ? String(c.unit).trim() : undefined,
                lesson: c.lesson ? String(c.lesson).trim() : undefined,
              };
            })
        : [];

      const validPosterModes = ['infographic_split', 'final_revision', 'exam_sheet', 'lesson_cards', 'cover'];
      const defaultPosterMode =
        contentType === 'مراجعة'
          ? 'final_revision'
          : contentType === 'أسئلة' || contentType === 'بنك أسئلة'
          ? 'exam_sheet'
          : normalizedLessons.length > 2
          ? 'lesson_cards'
          : 'infographic_split';
      const recommendedPosterMode = validPosterModes.includes(String(rawClass.recommendedPosterMode || '').trim())
        ? String(rawClass.recommendedPosterMode).trim()
        : defaultPosterMode;
      const summaryKindLabel =
        String(rawClass.summaryKindLabel || '').trim() ||
        (stage === 'الدبلومة التربوية (التربوي)'
          ? 'ملخص ومذكرة الدبلومة التربوية'
          : contentType === 'مراجعة'
          ? 'مراجعة نهائية مصوّرة'
          : contentType === 'أسئلة' || contentType === 'بنك أسئلة'
          ? 'امتحان وتدريبات مصوّرة'
          : 'ملخص وشرح انفوجرافيك');

      res.json({
        assistantReply:
          String(parsed.assistantReply || '').trim() ||
          `تم تحليل المحتوى وتصنيفه في مسار: ${stage} / ${grade} / ${subject} وتجهيز ${normalizedLessons.length} ذرة تعليمية جاهزة للحفظ.`,
        classification: {
          stage,
          grade,
          system,
          subject,
          contentType,
          folder,
          recommendedPosterMode,
          summaryKindLabel,
          reasoning: String(rawClass.reasoning || 'تم تحديد المسار تلقائياً بناءً على المحتوى وتوجيهات المعلم.').trim(),
          confidence: normalizedConfidence,
          needsClarification: Boolean(rawClass.needsClarification),
          clarificationQuestion: rawClass.clarificationQuestion
            ? String(rawClass.clarificationQuestion).trim()
            : undefined,
          candidateChoices: normalizedCandidates,
        },
        lessons: normalizedLessons,
        followUpSuggestions: Array.isArray(parsed.followUpSuggestions) && parsed.followUpSuggestions.length > 0
          ? parsed.followUpSuggestions.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
          : ['تعديل رقم أو اسم الدرس', 'دمج في درس واحد', 'حفظ وتوليد امتحان مباشر'],
      });
    } catch (err) {
      console.error('AI ingest curriculum error:', err);
      sendAiRouteError(res, err, 'تعذر تحليل وتصنيف المحتوى');
    }
  });

  // 2. Google Search Grounded Assistant (Live Date-Anchored Web Search + Citations inside platform)
  app.post('/api/ai/google-search', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'بحث جوجل التعليمي مخصص للمعلم.' });
        return;
      }
      const {
        query: searchQuery,
        grade = '',
        subject = '',
        searchScope = 'live_today',
        clientDate,
        clientTimeZone,
      } = (req.body || {}) as {
        query: string;
        grade?: string;
        subject?: string;
        searchScope?: 'live_today' | 'curriculum_latest' | 'general_web';
        clientDate?: string;
        clientTimeZone?: string;
      };
      if (!searchQuery || !searchQuery.trim()) {
        res.status(400).json({ error: 'يرجى إدخال عبارة البحث.' });
        return;
      }

      const cleanGrade = String(grade || '').trim();
      const cleanSubject = String(subject || '').trim();
      const dateCtx = getRealtimeDateContext(clientDate, clientTimeZone);
      const ai = getGeminiClientOptional();

      const scopeHeader =
        searchScope === 'curriculum_latest'
          ? `ابحث عبر Google Search في أحدث قرارات ومنشورات وزارة التربية والتعليم المصرية والأزهر الشريف ومصادر المناهج للعام الدراسي الحالي (${dateCtx.academicYearNow}) حتى تاريخ اليوم (${dateCtx.todayIso})`
          : searchScope === 'general_web'
          ? `ابحث عبر Google Search في مصادر الويب الموثوقة والأخبار والموسوعات العلمية لإحضار أدق وأحدث الإجابات حتى تاريخ اليوم (${dateCtx.todayIso})`
          : `ابحث عبر Google Search الحي لإحضار أحدث المعلومات والبيانات الدقيقة الموافقة لتاريخ اليوم (${dateCtx.todayArabic} — ${dateCtx.todayIso})، سواء كانت أخباراً جارية، أو تعديلات مناهج ${dateCtx.academicYearNow}، أو معلومات علمية وتاريخية محدثة`;

      const prompt = `أنت باحث ذكي مرتبط مباشرةً بمحرك بحث جوجل الحي داخل منصة الأستاذ "𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜".
التاريخ الحقيقي اليوم هو: ${dateCtx.todayArabic} (${dateCtx.todayIso}) — السنة ${dateCtx.currentYear}.

${scopeHeader} عن:
"${searchQuery.trim()}"
${cleanGrade ? `الصف المستهدف (إن كان السؤال مرتبطاً بالدراسة): ${cleanGrade}` : ''}
${cleanSubject ? `المادة (إن كانت مرتبطة بالدراسة): ${cleanSubject}` : ''}

تعليمات إلزامية لدقة الإجابة:
1. اعتمد على نتائج بحث جوجل الحي الحديثة فقط وتجنب أي معلومات قديمة من أعوام سابقة دون الإشارة لتحديثها في ${dateCtx.currentYear}.
2. اذكر التواريخ والأرقام الرسمية وأحدث المستجدات كما وردت في المصادر حتى اليوم (${dateCtx.todayIso}).
3. قدم الإجابة منظمةً في: (أ) خلاصة دقيقة ومحدثة بتاريخ اليوم، (ب) أهم النقاط والتفاصيل أو القواعد والتواريخ المؤكدة، (ج) أمثلة تطبيقية أو أفكار أسئلة إن كانت تفيد موضوع البحث.`;

      const fallbackQueryParts = [searchQuery.trim()];
      if (cleanSubject) fallbackQueryParts.push(cleanSubject);
      if (cleanGrade) fallbackQueryParts.push(cleanGrade);

      const searchOutcome = await searchEducationalContentWithFallback({
        ai,
        searchPrompt: prompt,
        fallbackQuery: fallbackQueryParts.join(' '),
        rawQuery: searchQuery.trim(),
        clientDate,
        clientTimeZone,
      });

      res.json({
        answer: searchOutcome.text,
        citations: searchOutcome.citations,
        searchQueries: searchOutcome.searchQueries,
        searchedAtIso: searchOutcome.searchedAtIso,
        searchedAtArabic: searchOutcome.searchedAtArabic,
        groundingVerified: searchOutcome.groundingVerified,
        groundingMode: searchOutcome.usedFallback ? 'ai_with_web_reference' : 'google_search',
        ...(searchOutcome.fallbackNotice ? { fallbackNotice: searchOutcome.fallbackNotice } : {}),
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر إتمام البحث عبر جوجل');
    }
  });

  // 3. Ubiquitous Google AI Auditor & Guided Edit Suggester Across All Modules (with optional Live Google Search verification)
  app.post('/api/ai/audit-content', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams']);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'مراجعة المحتوى مخصصة للمعلم.' });
        return;
      }
      const { mode, title, subject, grade, text, items, customDirective, useGoogleSearch, clientDate, clientTimeZone } = req.body as {
        mode: 'exam' | 'question_bank' | 'library_note' | 'revision' | 'notebook' | 'poster_deck' | 'curriculum_entry';
        title?: string;
        subject?: string;
        grade?: string;
        text?: string;
        customDirective?: string;
        useGoogleSearch?: boolean;
        clientDate?: string;
        clientTimeZone?: string;
        items?: Array<{
          id: string;
          type?: string;
          prompt: string;
          options?: string[];
          correctAnswer?: string;
          explanation?: string;
        }>;
      };

      const ai = getGeminiClient();
      const isTextMode =
        mode === 'library_note' ||
        mode === 'revision' ||
        mode === 'notebook' ||
        mode === 'poster_deck' ||
        mode === 'curriculum_entry';

      const contentBlock = isTextMode
        ? `المحتوى للمراجعة (${title || 'عنصر تعليمي'} - ${subject || ''} - ${grade || ''}):\n"""\n${(text || '').slice(0, 14000)}\n"""`
        : `الأسئلة للمراجعة (${title || 'امتحان'} - ${subject || ''} - ${grade || ''}):\n${JSON.stringify((items || []).slice(0, 40), null, 2)}`;

      let searchContextBlock = '';
      let citations: Array<{ title: string; uri: string }> = [];
      let searchedAtArabic: string | undefined;

      if (useGoogleSearch) {
        try {
          const queryTopic = [
            title || '',
            subject || '',
            grade || '',
            customDirective || '',
            isTextMode ? (text || '').slice(0, 260) : (items || []).slice(0, 3).map((x) => x.prompt).join(' | '),
          ]
            .filter(Boolean)
            .join(' — ')
            .slice(0, 450);

          const searchOutcome = await searchEducationalContentWithFallback({
            ai,
            searchPrompt: `تحقق بدقة علمية وتاريخية وبأحدث معلومات المناهج حتى اليوم من صحة المعلومات والوقائع والتواريخ والأرقام في الموضوع التالي:\n${queryTopic}`,
            fallbackQuery: `${title || subject || 'مراجعة تعليمية'} ${grade || ''}`.trim(),
            rawQuery: title || subject || customDirective || 'تدقيق تعليمي',
            systemContext: 'مراجعة وتدقيق علمي ومنهجي للمحتوى التعليمي',
            clientDate,
            clientTimeZone,
          });
          citations = searchOutcome.citations;
          searchedAtArabic = searchOutcome.searchedAtArabic;
          if (searchOutcome.text) {
            searchContextBlock = `\n[نتائج التحقق الحي عبر بحث جوجل بتاريخ ${searchOutcome.searchedAtArabic}]:\n${searchOutcome.text.slice(0, 4000)}\n`;
          }
        } catch (searchErr) {
          console.warn('Audit google search enrichment skipped:', searchErr);
        }
      }

      const directiveBlock = customDirective?.trim()
        ? `\n[توجيه المعلم المخصص لإعادة الفحص والتعديل]:\n"${customDirective.trim()}"\nنفّذ هذا التوجيه بدقة في الملاحظات وفي النسخ المصححة (patchedText / patchedPrompt / patchedCorrectAnswer / patchedOptions / patchedExplanation).\n`
        : '';

      const prompt = `أنت "المراجع والمفتش التعليمي الذكي" للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜.
افحص المحتوى التالي بدقة (علمياً، تاريخياً، إملائياً، نحوياً، تربوياً) واكتشف أي أخطاء (معلومات تاريخية أو جغرافية غير دقيقة، تواريخ أو أرقام مغلوطة، أخطاء إملائية أو نحوية، غموض في الصياغة، تكرار خيارات، وجود أكثر من إجابة محتملة، أو عدم تطابق الإجابة النموذجية مع السؤال).${directiveBlock}${searchContextBlock}
لكل ملاحظة أو تعديل موجّه:
- حدد \`targetId\` (نفس id العنصر أو "note_text" للنص الكامل).
- حدد \`category\` ("خطأ مؤكد" | "احتمال خطأ" | "يحتاج إلى مراجعة" | "ملاحظة لغوية" | "ملاحظة تربوية" | "تعديل موجّه" | "اختلاف مصادر").
- اذكر وصف الخطأ أو التعديل المطلوب بوضوح في \`issueDescription\`.
- اذكر التعديل المقترح في \`suggestedFix\`.
- اذكر الدليل العلمي أو اللغوي في \`evidence\`, والمصدر في \`source\` (إذا ورد دليل في نتائج بحث جوجل المرفقة فاذكره؛ ولا تختلق رقم صفحة أو مرجعاً غير موجود).
- حدد درجة الثقة في \`confidence\` ("عالية" | "متوسطة" | "تحتاج مراجعة").
- وضع النسخة المصححة الكاملة الجاهزة للتطبيق الفوري في \`patchedPrompt\`, \`patchedCorrectAnswer\`, \`patchedOptions\`, \`patchedExplanation\`, أو \`patchedText\` (للنصوص والمذكرات والبوسترات والمناهج).
${customDirective?.trim() ? 'ملاحظة: لأن المعلم قدّم توجيهاً مخصصاً للتعديل، قدّم ملاحظة تنفيذية تتضمن النسخة المعدّلة كاملة وفق توجيهه حتى لو كان النص الأصلي خالياً من الأخطاء الإملائية.' : 'إذا كان المحتوى سليماً تماماً اجعل `overallStatus: "clean"` و `issues: []`.'}

${contentBlock}`;

      const response = await generateContentWithSmartFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallStatus: { type: Type.STRING },
              scoreOutOf10: { type: Type.NUMBER },
              summary: { type: Type.STRING },
              issues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    targetId: { type: Type.STRING },
                    targetLabel: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    category: { type: Type.STRING },
                    issueDescription: { type: Type.STRING },
                    suggestedFix: { type: Type.STRING },
                    evidence: { type: Type.STRING },
                    source: { type: Type.STRING },
                    confidence: { type: Type.STRING },
                    patchedPrompt: { type: Type.STRING },
                    patchedCorrectAnswer: { type: Type.STRING },
                    patchedExplanation: { type: Type.STRING },
                    patchedOptions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    patchedText: { type: Type.STRING },
                  },
                  required: ['targetId', 'targetLabel', 'severity', 'issueDescription', 'suggestedFix'],
                },
              },
            },
            required: ['overallStatus', 'scoreOutOf10', 'summary', 'issues'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        overallStatus?: string;
        scoreOutOf10?: number;
        summary?: string;
        issues?: Array<Record<string, unknown>>;
      };
      const verifiedAt = new Date().toISOString();
      const enrichedIssues = (parsed.issues || []).map((iss) => ({
        ...iss,
        verifiedAt,
      }));
      res.json({
        overallStatus: parsed.overallStatus === 'has_issues' || enrichedIssues.length > 0 ? 'has_issues' : 'clean',
        scoreOutOf10: Number(parsed.scoreOutOf10) || 10,
        summary: parsed.summary || 'تمت مراجعة المحتوى.',
        issues: enrichedIssues,
        citations,
        searchedAtArabic,
        appliedDirective: customDirective?.trim() || undefined,
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تدقيق المحتوى');
    }
  });

  // 4. Bulk Extract Questions from Past Exam / Book Text
  app.post('/api/ai/extract-questions-from-text', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, ['exams', 'library']);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'صلاحية المعلم مطلوبة.' });
        return;
      }
      const { rawText, grade, subject } = req.body as {
        rawText: string;
        grade?: string;
        subject?: string;
      };
      if (!rawText || rawText.trim().length < 20) {
        res.status(400).json({ error: 'النص المستخرج قصير جداً.' });
        return;
      }
      const ai = getGeminiClient();
      const response = await generateContentWithSmartFallback(ai, {
        contents: `استخرج جميع الأسئلة الموجودة في نص الامتحان أو الكتاب الخارجي التالي ونظّم كل سؤال (النوع، نص السؤال، الخيارات إن وجدت، الإجابة النموذجية الصحيحة، الشرح المختصر، المهارة، الصعوبة easy/medium/hard، الدرس).
${grade ? `الصف: ${grade}` : ''} ${subject ? `المادة: ${subject}` : ''}

النص:
"""
${rawText.slice(0, 15000)}
"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    skill: { type: Type.STRING },
                    lesson: { type: Type.STRING },
                    points: { type: Type.NUMBER },
                  },
                  required: ['type', 'prompt', 'correctAnswer'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });
      const parsed = JSON.parse(response.text || '{}') as { questions?: Array<Partial<GeneratedQuestionItem>> };
      const list = (parsed.questions || []).map((q, idx) => ({
        id: `ext_${Date.now().toString(36)}_${idx}`,
        type: q.type || 'اختر الإجابة الصحيحة',
        prompt: q.prompt || '',
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer || '',
        explanation: q.explanation || '',
        points: Number(q.points) || 1,
        difficulty: (q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium') as 'easy' | 'medium' | 'hard',
        skill: q.skill || 'الفهم والاستيعاب',
        lesson: q.lesson || '',
      }));
      res.json({ questions: list });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر استخراج الأسئلة');
    }
  });

  // 5. Camera / Image Paper Exam or Handwritten Homework Grader (Multimodal Vision)
  app.post('/api/ai/grade-paper-image', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'تصحيح الأوراق مخصص للمعلم فقط.' });
        return;
      }
      const { imageBase64, mimeType, answerKeySummary, maxScore, title } = req.body as {
        imageBase64: string;
        mimeType?: string;
        answerKeySummary?: string;
        maxScore?: number;
        title?: string;
      };
      if (!imageBase64) {
        res.status(400).json({ error: 'يرجى رفع صورة الورقة أولاً.' });
        return;
      }
      const cleanB64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      const ai = getGeminiClient();
      const maxPts = Number(maxScore) || 10;

      const response = await generateContentWithSmartFallback(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: cleanB64,
              },
            },
            {
              text: `أنت مصحح خبير للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜.
اقرأ إجابات الطالب المكتوبة في هذه الورقة (${title || 'ورقة إجابة / واجب'}).
${answerKeySummary ? `نموذج الإجابة المرجعي:\n${answerKeySummary}\n` : ''}
قدّر الدرجة المقترحة من ${maxPts}، واكتب ملخصاً لما أجاب عنه الطالب بشكل صحيح وما أخطأ فيه، وحدد الدروس أو المهارات التي يحتاج تعزيزاً فيها (weakTopics) مع نصيحة توجيهية قصيرة.`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedText: { type: Type.STRING },
              suggestedScore: { type: Type.NUMBER },
              feedback: { type: Type.STRING },
              itemNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
              weakTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['detectedText', 'suggestedScore', 'feedback'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        detectedText?: string;
        suggestedScore?: number;
        feedback?: string;
        itemNotes?: string[];
        weakTopics?: string[];
      };
      res.json({
        detectedText: parsed.detectedText || '',
        suggestedScore: Math.min(maxPts, Math.max(0, Number(parsed.suggestedScore) || 0)),
        feedback: parsed.feedback || '',
        itemNotes: parsed.itemNotes || [],
        weakTopics: Array.isArray(parsed.weakTopics) ? parsed.weakTopics.filter(Boolean).slice(0, 6) : [],
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تصحيح صورة الورقة');
    }
  });

  // 5b. Handwritten Essay Homework Camera AI Grader (Interactions API + Structured Rubric)
  app.post('/api/ai/grade-handwritten-homework', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'تصحيح الواجبات المقالية مخصص للمعلم فقط.' });
        return;
      }
      const { imageBase64, mimeType, title, subject, grade, studentTextAnswer, modelAnswer, maxPoints } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        title?: string;
        subject?: string;
        grade?: string;
        studentTextAnswer?: string;
        modelAnswer?: string;
        maxPoints?: number;
      };

      if (!imageBase64 && !studentTextAnswer?.trim()) {
        res.status(400).json({ error: 'يرجى إرفاق صورة ورقة الواجب أو نص الإجابة أولاً.' });
        return;
      }

      const maxPts = Math.min(100, Math.max(1, Number(maxPoints) || 10));
      const cleanMime = mimeType || 'image/jpeg';
      const cleanB64 = imageBase64
        ? (imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64)
        : '';

      const promptText = `أنت مصحح تربوي خبير في منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 (${subject || 'المادة الدراسية'} — ${grade || 'الصف الدراسي'}).
المهمة: قراءة وتقييم الواجب المقالي المكتوب بخط اليد للطالب بدقة وإنصاف.
عنوان الواجب: ${title || 'واجب منزلي'}
${modelAnswer?.trim() ? `نموذج الإجابة المرجعي من المعلم:\n${modelAnswer.trim()}\n` : ''}
${studentTextAnswer?.trim() ? `نص كتبه الطالب مع الواجب:\n${studentTextAnswer.trim()}\n` : ''}
المطلوب منك بالعربية الفصحى الواضحة:
1. استخرج النص المكتوب بخط اليد بدقة في (recognizedText).
2. اقترح الدرجة العادلة من ${maxPts} في (suggestedScore).
3. صنّف التقدير في (verdict): "ممتاز" أو "جيد جداً" أو "جيد" أو "يحتاج تحسين".
4. اذكر 2-3 نقاط قوة في إجابة الطالب (strengths) و1-3 نقاط تحتاج تحسيناً أو تصويباً (improvements).
5. صغ تعليقاً تربوياً مشجعاً ومباشراً للطالب في (feedbackForStudent).`;

      let rawJson = '';
      try {
        const ai = getGeminiClient();
        const interactionInput: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [];
        if (cleanB64) {
          interactionInput.push({ type: 'image', mime_type: cleanMime, data: cleanB64 });
        }
        interactionInput.push({ type: 'text', text: promptText });

        recordGeminiUsage();
        const interaction = await (ai.interactions as unknown as {
          create: (opts: Record<string, unknown>) => Promise<{ outputs?: Array<{ type?: string; text?: string }> }>;
        }).create({
          model: 'gemini-4-hydrogen',
          input: interactionInput,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                recognizedText: { type: 'string' },
                suggestedScore: { type: 'number' },
                verdict: { type: 'string' },
                strengths: { type: 'array', items: { type: 'string' } },
                improvements: { type: 'array', items: { type: 'string' } },
                feedbackForStudent: { type: 'string' },
              },
              required: ['recognizedText', 'suggestedScore', 'verdict', 'feedbackForStudent'],
            },
          },
        });
        const textOut = [...(interaction.outputs || [])].reverse().find((o) => o?.type === 'text' && typeof o.text === 'string');
        rawJson = textOut?.text || '';
      } catch {
        const ai = getGeminiClient();
        const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
        if (cleanB64) {
          parts.push({ inlineData: { mimeType: cleanMime, data: cleanB64 } });
        }
        parts.push({ text: promptText });
        const fallbackResp = await generateContentWithSmartFallback(ai, {
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                recognizedText: { type: Type.STRING },
                suggestedScore: { type: Type.NUMBER },
                verdict: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
                feedbackForStudent: { type: Type.STRING },
              },
              required: ['recognizedText', 'suggestedScore', 'verdict', 'feedbackForStudent'],
            },
          },
        });
        rawJson = fallbackResp.text || '';
      }

      const parsed = JSON.parse(rawJson || '{}') as {
        recognizedText?: string;
        suggestedScore?: number;
        verdict?: string;
        strengths?: string[];
        improvements?: string[];
        feedbackForStudent?: string;
      };

      const scoreNum = Math.min(maxPts, Math.max(0, Number(parsed.suggestedScore) || 0));
      res.json({
        recognizedText: parsed.recognizedText || '',
        suggestedScore: scoreNum,
        maxPoints: maxPts,
        verdict: parsed.verdict || (scoreNum >= maxPts * 0.85 ? 'ممتاز' : scoreNum >= maxPts * 0.65 ? 'جيد جداً' : 'يحتاج تحسين'),
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths.filter(Boolean).slice(0, 4) : [],
        improvements: Array.isArray(parsed.improvements) ? parsed.improvements.filter(Boolean).slice(0, 4) : [],
        feedbackForStudent: parsed.feedbackForStudent || '',
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تقييم الواجب المقالي عبر الكاميرا');
    }
  });

  // 6. Teacher Voice Transcription & Formatting
  app.post('/api/ai/transcribe-audio', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'هذه الأداة مخصصة للمعلم فقط.' });
        return;
      }
      const { audioBase64, mimeType } = req.body as { audioBase64: string; mimeType?: string };
      if (!audioBase64) {
        res.status(400).json({ error: 'لم يتم استلام ملف الصوت.' });
        return;
      }
      const cleanB64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
      const ai = getGeminiClient();
      const resp = await generateContentWithSmartFallback(ai, {
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType: mimeType || 'audio/webm', data: cleanB64 } },
            { text: 'فرّغ هذا التسجيل الصوتي باللغة العربية الفصحى المنسقة بدقة إملائية تامة.' },
          ],
        },
      });
      res.json({ text: resp.text || '' });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تفريغ التسجيل الصوتي');
    }
  });

  // 6b. Real AI Audio Recap (Gemini TTS WAV Generation for Posters & Summaries)
  app.post(
    '/api/ai/tts-recap',
    verifyFirebaseBearer,
    rateLimitApi('tts_recap', 15, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          const portal = await verifyPortalOrStaffAccessViaFirestore(token, req.authUser!, {
            allowParent: true,
          });
          if (!portal.allowed) {
            res.status(403).json({ error: portal.reason || 'الصوت التفاعلي متاح للأعضاء المسجلين فقط.' });
            return;
          }
        }

        const { text, title, voiceName } = req.body as {
          text?: string;
          title?: string;
          voiceName?: string;
        };
        const cleanText = String(text || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 2600);
        if (cleanText.length < 10) {
          res.status(400).json({ error: 'النص المطلوب تحويله إلى صوت قصير جداً.' });
          return;
        }

        const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr']);
        const safeVoice = allowedVoices.has(String(voiceName || '')) ? String(voiceName) : 'Kore';

        try {
          const ttsAi = getGeminiTtsClient();
          const spokenPrompt = `اقرأ الملخص التعليمي التالي باللغة العربية الفصحى الواضحة وبأسلوب شرح معلم مشجّع وسلس للطلاب${
            title ? ` (عنوان الدرس: ${title})` : ''
          }:\n\n${cleanText}`;

          const ttsResp = await ttsAi.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: spokenPrompt,
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: safeVoice },
                },
              },
            },
          });

          const audioPart = ttsResp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
          const audioBase64 = audioPart?.inlineData?.data;
          const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';
          if (!audioBase64) {
            res.json({
              fallbackSpeech: true,
              spokenText: cleanText,
              notice: 'تم التحويل إلى القراءة الصوتية المباشرة بالمتصفح.',
            });
            return;
          }
          recordGeminiUsage();
          res.json({ audioBase64, mimeType, voiceName: safeVoice, fallbackSpeech: false });
        } catch (aiErr) {
          if (isQuotaOrRateError(aiErr)) {
            recordGeminiRateLimit();
          }
          res.json({
            fallbackSpeech: true,
            spokenText: cleanText,
            notice: 'حصة الصوت المتقدم مشغولة مؤقتاً؛ تم تشغيل القارئ الصوتي الفوري تلقائياً.',
          });
        }
      } catch (err) {
        sendAiRouteError(res, err, 'تعذر تشغيل الملخص الصوتي');
      }
    }
  );

  // 7. AI Parent Follow-up Report Writer (Teachers + Linked Parents/Students)
  app.post('/api/ai/student-report-draft', verifyFirebaseBearer, rateLimitApi('report_draft', 25, 60_000), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const { studentId, studentName, grade, attendanceStats, examSummary, notes, audienceLabel } = req.body as {
        studentId?: string;
        studentName: string;
        grade: string;
        attendanceStats: string;
        examSummary: string;
        notes?: string;
        audienceLabel?: string;
      };
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, ['students', 'exams']);
      if (!isAllowedTeacher) {
        const portalAccess = await verifyPortalOrStaffAccessViaFirestore(token, req.authUser!, {
          allowParent: true,
          requiredStudentId: studentId || undefined,
        });
        if (!portalAccess.allowed) {
          res.status(403).json({ error: portalAccess.reason || 'صلاحية المعلم أو ولي الأمر المرتبط مطلوبة.' });
          return;
        }
      }
      const ai = getGeminiClient();
      const resp = await generateContentWithSmartFallback(ai, {
        contents: `اكتب رسالة تقرير متابعة أسبوعي تربوي احترافي ومختصر ${audienceLabel ? `(${audienceLabel})` : 'لولي أمر الطالب/ة'} "${studentName}" (${grade}) باسم الأستاذ "𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜".
البيانات:
- الحضور والمهام والانضباط: ${attendanceStats}
- نتائج الامتحانات والإتقان: ${examSummary}
- ملاحظات إضافية: ${notes || 'لا توجد ملاحظات إضافية'}

اجعل النبرة مشجعة وواضحة ومرتبة في نقاط: (1) ملخص الإنجاز، (2) نقاط القوة، (3) ما يحتاج تركيزاً، (4) خطة الأسبوع القادم.`,
      });
      res.json({ report: resp.text || '' });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر صياغة التقرير');
    }
  });

  // 7b. Smart Cross-Exam Revision Plan & Cumulative Test Generator
  app.post(
    '/api/ai/smart-revision-plan',
    verifyFirebaseBearer,
    rateLimitApi('student_revision', 20, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const access = await verifyPortalOrStaffAccessViaFirestore(token, req.authUser!, {
          allowParent: true,
        });
        if (!access.allowed) {
          res.status(403).json({ error: access.reason || 'خطة المراجعة متاحة للأعضاء المسجلين فقط.' });
          return;
        }
        const { studentName, subject, grade, wrongQuestions, questionCount } = req.body as {
        studentName?: string;
        subject?: string;
        grade?: string;
        wrongQuestions: Array<{
          examTitle?: string;
          prompt: string;
          studentAnswer?: string;
          correctAnswer?: string;
          lesson?: string;
          skill?: string;
          type?: string;
        }>;
        questionCount?: number;
      };
      if (!Array.isArray(wrongQuestions) || wrongQuestions.length === 0) {
        res.status(400).json({ error: 'لا توجد أسئلة خاطئة مجمّعة لبناء خطة المراجعة.' });
        return;
      }
      const qCount = Math.min(20, Math.max(4, Number(questionCount) || Math.min(12, Math.max(6, wrongQuestions.length + 2))));
      const ai = getGeminiClient();
      const summaryLines = wrongQuestions
        .slice(0, 35)
        .map(
          (w, i) =>
            `${i + 1}. [الامتحان: ${w.examTitle || 'عام'} | الدرس: ${w.lesson || 'غير محدد'} | المهارة: ${
              w.skill || 'الفهم'
            }]\nالسؤال: ${w.prompt}\nإجابة الطالب الخاطئة: ${w.studentAnswer || '—'} | الصواب: ${w.correctAnswer || '—'}`
        )
        .join('\n\n');

      const resp = await generateContentWithSmartFallback(ai, {
        contents: `أنت خبير تشخيص تربوي وبناء خطط علاجية للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜.
حلل جميع الأخطاء التالية التي وقع فيها الطالب/ة "${studentName || 'الطالب'}" في مادة "${subject || 'المنهج المصري'}" (${
          grade || 'عام'
        }) عبر امتحانات متعددة، ثم:
1. قدّم تشخيصاً دقيقاً (diagnosis) لنقاط الضعف المتكررة والأنماط المسببة للخطأ.
2. صمّم خطة مراجعة متدرجة (revisionSteps) من 3 إلى 5 خطوات مركزة لمعالجة هذه الثغرات مع نصيحة تطبيقية في كل خطوة.
3. اكتب نصيحة إتقان ختامية (masteryAdvice).
4. أنشئ اختباراً تجميعياً مخصصاً من ${qCount} سؤال جديد ومشابه لأفكار الأخطاء (مع تنويع الأسئلة الموضوعية: اختر الإجابة الصحيحة، صح وخطأ، أكمل) لقياس تحسن الطالب وتثبيت المعلومة، مع تحديد الإجابة الصحيحة والشرح التربوي والدرس والمهارة لكل سؤال.

سجل الأخطاء المتجمعة:
${summaryLines}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              examTitle: { type: Type.STRING },
              diagnosis: { type: Type.STRING },
              revisionSteps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.NUMBER },
                    focusTopic: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    practiceTip: { type: Type.STRING },
                  },
                  required: ['stepNumber', 'focusTopic', 'explanation', 'practiceTip'],
                },
              },
              masteryAdvice: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    skill: { type: Type.STRING },
                    lesson: { type: Type.STRING },
                    points: { type: Type.NUMBER },
                  },
                  required: ['type', 'prompt', 'correctAnswer', 'explanation'],
                },
              },
            },
            required: ['examTitle', 'diagnosis', 'revisionSteps', 'masteryAdvice', 'questions'],
          },
        },
      });

      const parsed = JSON.parse((resp.text || '{}').trim()) as {
        examTitle?: string;
        diagnosis?: string;
        revisionSteps?: Array<{ stepNumber: number; focusTopic: string; explanation: string; practiceTip: string }>;
        masteryAdvice?: string;
        questions?: Array<Partial<GeneratedQuestionItem>>;
      };

      const mappedQuestions = (parsed.questions || []).map((q, idx) => ({
        id: `rev_${Date.now().toString(36)}_${idx}`,
        type: q.type || 'اختر الإجابة الصحيحة',
        prompt: q.prompt || '',
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer || '',
        explanation: q.explanation || '',
        points: Number(q.points) || 1,
        difficulty: (q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium') as 'easy' | 'medium' | 'hard',
        skill: q.skill || 'معالجة الأخطاء الشائعة',
        lesson: q.lesson || 'مراجعة تجميعية',
      }));

      res.json({
        examTitle: parsed.examTitle || `الاختبار التجميعي الذكي — ${studentName || subject || 'مراجعة شاملة'}`,
        diagnosis: parsed.diagnosis || 'تم تحليل الأخطاء المتكررة وبناء الخطة المناسبة.',
        revisionSteps: parsed.revisionSteps || [],
        masteryAdvice: parsed.masteryAdvice || 'راجع أخطاءك بهدوء قبل حل الاختبار التجميعي.',
        questions: mappedQuestions,
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر بناء خطة المراجعة الذكية');
    }
  });

  // 7c. Arabic Language Lab (Full Tashkeel, I'rab Table, Estekhrag, Nahw Exam Questions)
  app.post('/api/ai/arabic-lab', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'مختبر اللغة العربية مخصص للمعلم فقط.' });
        return;
      }
      const { paragraph, grade, questionCount } = req.body as {
        paragraph: string;
        grade?: string;
        questionCount?: number;
      };
      if (!paragraph || paragraph.trim().length < 15) {
        res.status(400).json({ error: 'يرجى إدخال فقرة نحوية مناسبة (15 حرفاً على الأقل).' });
        return;
      }
      const qCount = Math.min(12, Math.max(3, Number(questionCount) || 5));
      const ai = getGeminiClient();
      const resp = await generateContentWithSmartFallback(ai, {
        contents: `أنت أستاذ خبير في النحو والإعراب والبلاغة بالمنهج المصري للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜.
حلل الفقرة التالية المناسبة للصف "${grade || 'المرحلة الإعدادية والثانوية'}" بدقة نحوية كاملة:
1. أعد كتابة الفقرة مضبوطة بالشكل الكامل (التشكيل الكامل الصحيح لجميع الحروف وأواخر الكلمات) في vocalizedText.
2. استخرج أهم 6 إلى 10 كلمات محورية وأعربها إعراباً تفصيلياً نموذجياً في irabWords.
3. استخرج أبرز الظواهر النحوية المناسبة للمنهج (مثل: فعل معرب/مبني، اسم معرب/مبني، نعت، حال، توكيد، مفعول لأجله، خبر، اسم فاعل/مفعول...) في estekhrag.
4. أنشئ ${qCount} سؤالاً نحوياً متنوعاً (إعراب، استخراج، صوّب الخطأ، اختر الإجابة الصحيحة) في questions مع الإجابة والشرح.

الفقرة:
"""
${paragraph.trim().slice(0, 4000)}
"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              vocalizedText: { type: Type.STRING },
              irabWords: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    word: { type: Type.STRING },
                    irab: { type: Type.STRING },
                  },
                  required: ['word', 'irab'],
                },
              },
              estekhrag: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    extracted: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['category', 'extracted', 'explanation'],
                },
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    skill: { type: Type.STRING },
                    points: { type: Type.NUMBER },
                  },
                  required: ['type', 'prompt', 'correctAnswer', 'explanation'],
                },
              },
            },
            required: ['vocalizedText', 'irabWords', 'estekhrag', 'questions'],
          },
        },
      });
      const parsed = JSON.parse((resp.text || '{}').trim()) as {
        vocalizedText?: string;
        irabWords?: Array<{ word: string; irab: string }>;
        estekhrag?: Array<{ category: string; extracted: string; explanation: string }>;
        questions?: Array<Partial<GeneratedQuestionItem>>;
      };
      res.json({
        vocalizedText: parsed.vocalizedText || paragraph,
        irabWords: parsed.irabWords || [],
        estekhrag: parsed.estekhrag || [],
        questions: (parsed.questions || []).map((q, idx) => ({
          id: `arab_${Date.now().toString(36)}_${idx}`,
          type: q.type || 'اختر الإجابة الصحيحة',
          prompt: q.prompt || '',
          options: Array.isArray(q.options) ? q.options : [],
          correctAnswer: q.correctAnswer || '',
          explanation: q.explanation || '',
          points: Number(q.points) || 1,
          difficulty: (q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium') as 'easy' | 'medium' | 'hard',
          skill: q.skill || 'النحو والإعراب',
          lesson: 'تطبيق نحوي',
        })),
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تحليل الفقرة النحوية');
    }
  });

  // 7d. AI Draft Reply for Ask the Teacher Inbox
  app.post('/api/ai/answer-student-question', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, ['exams', 'students']);
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'تجهيز الردود مخصص للمعلم فقط.' });
        return;
      }
      const { subject, grade, lesson, questionText } = req.body as {
        subject?: string;
        grade?: string;
        lesson?: string;
        questionText: string;
      };
      if (!questionText || questionText.trim().length < 3) {
        res.status(400).json({ error: 'نص السؤال مطلوب.' });
        return;
      }
      const ai = getGeminiClient();
      const resp = await generateContentWithSmartFallback(ai, {
        contents: `أنت معلم خبير مساعد للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 (${subject || 'المنهج المصري'} — ${grade || ''}${
          lesson ? ` — ${lesson}` : ''
        }).
أرسل طالب السؤال التالي:
"${questionText.trim()}"

قم بصياغة:
1. إجابة تربوية واضحة ومبسطة ومباشرة للطالب (clearAnswer).
2. قاعدة ذهبية أو ملخص سريع في سطر واحد (keyPoint).
3. سؤال تدريبي اختياري من متعدد (practiceQuestion) يمكن للأستاذ إضافته مباشرة لبنك الأسئلة بناءً على استفسار الطالب.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              clearAnswer: { type: Type.STRING },
              keyPoint: { type: Type.STRING },
              practiceQuestion: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['prompt', 'options', 'correctAnswer', 'explanation'],
              },
            },
            required: ['clearAnswer', 'keyPoint', 'practiceQuestion'],
          },
        },
      });
      const parsed = JSON.parse((resp.text || '{}').trim());
      res.json(parsed);
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر صياغة الرد الذكي');
    }
  });

  // 8. Student Portal "Explain Why" Tutor (constrained to question + teacher explanation/snippet)
  app.post(
    '/api/ai/student-explain-mistake',
    verifyFirebaseBearer,
    rateLimitApi('student_explain', 40, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const access = await verifyPortalOrStaffAccessViaFirestore(token, req.authUser!, {
          allowParent: true,
        });
        if (!access.allowed) {
          res.status(403).json({ error: access.reason || 'الشرح التربوي متاح للأعضاء المسجلين فقط.' });
          return;
        }
        const { prompt: qPrompt, studentAnswer, correctAnswer, explanation, subject, grade } = req.body as {
        prompt: string;
        studentAnswer?: string;
        correctAnswer?: string;
        explanation?: string;
        subject?: string;
        grade?: string;
      };
      if (!qPrompt) {
        res.status(400).json({ error: 'بيانات السؤال مطلوبة.' });
        return;
      }
      const ai = getGeminiClient();
      const resp = await generateContentWithSmartFallback(ai, {
        contents: `أنت معلم مساعد لطالب في ${grade || 'المرحلة الدراسية'} بمادة ${subject || 'المنهج الدراسي'} في منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜.
اشرح للطالب بأسلوب تربوي مبسط ومشجع سبب صحة الإجابة النموذجية لهذا السؤال الذي أنهاه بالفعل:
السؤال: ${qPrompt}
إجابة الطالب: ${studentAnswer || 'لم يجب'}
الإجابة الصحيحة: ${correctAnswer || 'غير محددة'}
ملحوظة المعلم: ${explanation || 'لا توجد'}

قدم الشرح في 3-4 أسطر واضحة ومباشرة دون إطالة.`,
      });
      res.json({ explanationText: resp.text || '' });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر توليد الشرح المبسط');
    }
  });

  // 8b. Generate 3 Calibrated Exam Levels Automatically from Same Text (Teacher & Diploma)
  app.post(
    '/api/ai/generate-three-level-exams',
    verifyFirebaseBearer,
    rateLimitApi('three_level_exams', 15, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
        const userCtx = await resolveServerUserContext(token, req.authUser!);
        const isAllowed = isTeacher || userCtx.role === 'owner' || userCtx.role === 'diploma_member';
        if (!isAllowed) {
          res.status(403).json({ error: 'توليد الامتحانات المتدرجة متاح للمعلم وأعضاء الدبلومة المصرح لهم.' });
          return;
        }

        const {
          stage = 'المرحلة الإعدادية',
          grade = 'الصف الأول الإعدادي',
          system = 'التربية والتعليم',
          subject = 'الدراسات الاجتماعية',
          unit = '',
          lesson = '',
          sourceText = '',
          questionCountPerLevel = 6,
          questionTypes = ['اختر الإجابة الصحيحة', 'صح وخطأ', 'بم تفسر؟'],
          totalMarksPerLevel = 12,
        } = req.body as {
          stage?: string;
          grade?: string;
          system?: string;
          subject?: string;
          unit?: string;
          lesson?: string;
          sourceText: string;
          questionCountPerLevel?: number;
          questionTypes?: string[];
          totalMarksPerLevel?: number;
        };

        const cleanSource = String(sourceText || '').trim();
        if (cleanSource.length < 25) {
          res.status(400).json({ error: 'النص المصدر قصير جداً — يرجى إدخال نص أو ملخص كافٍ لتوليد 3 مستويات.' });
          return;
        }

        const safeCount = Math.min(20, Math.max(3, Number(questionCountPerLevel) || 6));
        const safeMarks = Math.max(safeCount, Number(totalMarksPerLevel) || safeCount * 2);

        const levelSpecs: Array<{
          key: 'beginner' | 'intermediate' | 'advanced';
          label: string;
          badge: string;
          difficultySummary: string;
          durationMinutes: number;
          difficultyMix: { easy: number; medium: number; hard: number };
          targetSkills: string[];
        }> = [
          {
            key: 'beginner',
            label: 'المستوى الأول: تأسيسي مبسط',
            badge: 'مفاهيم أساسية مباشرة',
            difficultySummary: '80% سهل · 20% متوسط',
            durationMinutes: Math.max(10, safeCount * 2),
            difficultyMix: { easy: 80, medium: 20, hard: 0 },
            targetSkills: ['التذكر والحفظ', 'الفهم والاستيعاب المباشر'],
          },
          {
            key: 'intermediate',
            label: 'المستوى الثاني: متوسط (مستوى الامتحان)',
            badge: 'تطبيق وتدريب متوازن',
            difficultySummary: '25% سهل · 55% متوسط · 20% صعب',
            durationMinutes: Math.max(15, safeCount * 2 + 5),
            difficultyMix: { easy: 25, medium: 55, hard: 20 },
            targetSkills: ['الفهم والاستيعاب', 'التطبيق والمقارنة', 'التفسير والسببية'],
          },
          {
            key: 'advanced',
            label: 'المستوى الثالث: متفوقين وتريكات',
            badge: 'مهارات عليا واستنتاج',
            difficultySummary: '25% متوسط · 75% متفوقين',
            durationMinutes: Math.max(15, safeCount * 3),
            difficultyMix: { easy: 0, medium: 25, hard: 75 },
            targetSkills: ['الاستنتاج والتحليل', 'تريكات الامتحانات الدقيقة للمتفوقين', 'الربط غير المباشر'],
          },
        ];

        const results = await Promise.all(
          levelSpecs.map(async (spec) => {
            const generated = await generateStructuredQuestions({
              stage,
              grade,
              system,
              subject,
              unit,
              lesson: lesson ? `${lesson} (${spec.label})` : spec.label,
              sourceText: cleanSource,
              questionCount: safeCount,
              questionTypes,
              totalMarks: safeMarks,
              strictSourceOnly: true,
              difficultyMix: spec.difficultyMix,
              targetSkills: spec.targetSkills,
            });
            return {
              key: spec.key,
              label: spec.label,
              badge: spec.badge,
              difficultySummary: spec.difficultySummary,
              durationMinutes: spec.durationMinutes,
              totalMarks: safeMarks,
              questions: generated.questions,
            };
          })
        );

        res.json({
          levels: results,
          model: 'gemini-4-hydrogen',
        });
      } catch (err) {
        sendAiRouteError(res, err, 'تعذر توليد المستويات الثلاثة للامتحان');
      }
    }
  );

  // 8c. Instant Student & Diploma AI Essay Grading (Evaluates short-answer / essay questions with constructive feedback)
  app.post(
    '/api/ai/student-grade-essay',
    verifyFirebaseBearer,
    rateLimitApi('student_grade_essay', 35, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const access = await verifyPortalOrStaffAccessViaFirestore(token, req.authUser!, {
          allowParent: false,
        });
        if (!access.allowed) {
          res.status(403).json({ error: access.reason || 'التقييم الفوري متاح للطلاب وأعضاء المنصة المسجلين فقط.' });
          return;
        }

        const { subject, grade, items } = req.body as {
          subject?: string;
          grade?: string;
          items: Array<{
            questionId: string;
            prompt: string;
            studentAnswer?: string;
            modelAnswer?: string;
            maxPoints?: number;
          }>;
        };

        if (!Array.isArray(items) || items.length === 0) {
          res.status(400).json({ error: 'لا توجد أسئلة مقالية لتقييمها.' });
          return;
        }

        const boundedItems = items.slice(0, 15).map((item) => ({
          questionId: String(item.questionId || ''),
          prompt: String(item.prompt || '').slice(0, 1500),
          studentAnswer: String(item.studentAnswer || '').trim().slice(0, 3000) || '(لم يكتب الطالب إجابة)',
          modelAnswer: String(item.modelAnswer || '').trim().slice(0, 2000),
          maxPoints: Math.min(50, Math.max(1, Number(item.maxPoints) || 2)),
        }));

        const ai = getGeminiClient();
        const resp = await generateContentWithSmartFallback(ai, {
          contents: `أنت معلم خبير ومصحح تربوي في منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 (${subject || 'المنهج الدراسي'} — ${grade || 'المرحلة الدراسية'}).
قيّم إجابات الطالب المقالية التالية بعدالة وتشجيع، وقارنها بالإجابة النموذجية (إن وُجدت) أو بالمنهج الصحيح:
${JSON.stringify(boundedItems, null, 2)}

لكل سؤال أعد:
- questionId
- suggestedScore: رقم عادل من 0 إلى maxPoints
- verdict: "ممتاز" أو "جيد جداً" أو "يحتاج استكمال" أو "تحتاج مراجعة"
- feedback: شرح واضح للمتعلم باللغة العربية في سطرين يوضح نقاط القوة وما ينقص الإجابة للدرجة النهائية
- idealHint: خلاصة الإجابة النموذجية المختصرة في سطر واحد`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionId: { type: Type.STRING },
                  suggestedScore: { type: Type.NUMBER },
                  verdict: { type: Type.STRING },
                  feedback: { type: Type.STRING },
                  idealHint: { type: Type.STRING },
                },
                required: ['questionId', 'suggestedScore', 'verdict', 'feedback', 'idealHint'],
              },
            },
          },
        });

        const parsed = JSON.parse((resp.text || '[]').trim()) as Array<{
          questionId: string;
          suggestedScore: number;
          verdict: string;
          feedback: string;
          idealHint: string;
        }>;

        const evaluations: Record<
          string,
          {
            suggestedScore: number;
            maxPoints: number;
            isCorrect: boolean;
            verdict: string;
            feedback: string;
            idealHint: string;
          }
        > = {};

        for (const item of boundedItems) {
          const match = parsed.find((p) => p.questionId === item.questionId);
          const hasStudentText =
            item.studentAnswer && item.studentAnswer !== '(لم يكتب الطالب إجابة)';
          const rawScore = hasStudentText && match ? Number(match.suggestedScore) || 0 : 0;
          const clamped = Math.max(0, Math.min(item.maxPoints, Math.round(rawScore * 10) / 10));
          evaluations[item.questionId] = {
            suggestedScore: clamped,
            maxPoints: item.maxPoints,
            isCorrect: clamped >= item.maxPoints * 0.65,
            verdict: hasStudentText ? match?.verdict || 'جيد جداً' : 'تحتاج مراجعة',
            feedback: hasStudentText
              ? match?.feedback || 'تم التقييم بنجاح — راجع الإجابة النموذجية.'
              : 'لم تُكتب إجابة لهذا السؤال بعد.',
            idealHint: match?.idealHint || item.modelAnswer || '',
          };
        }

        res.json({ evaluations, model: 'gemini-4-hydrogen' });
      } catch (err) {
        sendAiRouteError(res, err, 'تعذر التصحيح الآلي للإجابة المقالية');
      }
    }
  );

  // ============================================================================
  // Teacher Private Educational Diploma Hub (الدبلومة التربوية وتطوير المعلم)
  // ============================================================================
  app.post('/api/diploma/focus-points', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'قسم الدبلومة التربوية مخصص للمعلم الرئيسي وزملاء الدبلومة المصرّح لهم فقط.' });
        return;
      }

      const {
        mode = 'lesson_focus',
        departmentName = '',
        courseName = 'أساسيات التربوي',
        bookName = '',
        lessonName = '',
        sourceText = '',
        customQuestion = '',
      } = req.body as {
        mode?: 'lesson_focus' | 'pre_diploma_essentials' | 'book_lookup';
        departmentName?: string;
        courseName?: string;
        bookName?: string;
        lessonName?: string;
        sourceText?: string;
        customQuestion?: string;
      };

      const cleanText = String(sourceText || '').trim().slice(0, 60000);
      if (!cleanText && !bookName.trim() && !lessonName.trim() && !customQuestion.trim()) {
        res.status(400).json({ error: 'يرجى كتابة اسم الكتاب/الدرس أو رفع نص المحاضرة لاستخراج نقط التركيز.' });
        return;
      }

      const ai = getGeminiClient();
      let groundedNotes = '';
      let citations: Array<{ title: string; uri: string }> = [];

      // When the teacher gives a book/topic name without full text (or asks for pre-diploma readiness),
      // gather accurate Educational Diploma references with Google Search grounding first.
      if (cleanText.length < 150 || mode === 'pre_diploma_essentials' || mode === 'book_lookup') {
        try {
          const searchPrompt =
            mode === 'pre_diploma_essentials'
              ? `ابحث بدقة في مقررات الدبلومة العامة في التربية بالجامعات المصرية عن أهم المعلومات التأسيسية والمفاهيم المحورية التي يجب أن يعرفها المعلم قبل دخول الدبلومة التربوية في:
${departmentName ? `القسم / الشعبة التربوية: ${departmentName}\n` : ''}المقرر: "${courseName}".
${bookName ? `الكتاب أو المرجع: ${bookName}` : ''}
${customQuestion ? `تركيز خاص من المعلم: ${customQuestion}` : ''}
${cleanText ? `مادة مرفقة من المعلم:\n${cleanText.slice(0, 8000)}` : ''}
قدّم حقائق تربوية دقيقة ومحددة تصلح كمرجع مذاكرة وامتحانات بابل شيت.`
              : `ابحث في مقررات الدبلومة العامة في التربية (مصر) عن أهم النقاط الأساسية والفخاخ الامتحانية في:
${departmentName ? `القسم / الشعبة التربوية: ${departmentName}\n` : ''}المقرر: ${courseName}
الكتاب: ${bookName || courseName}
الدرس / الفصل: ${lessonName || 'عام'}
${customQuestion ? `سؤال المعلم: ${customQuestion}` : ''}
${cleanText ? `نص مرفق:\n${cleanText.slice(0, 8000)}` : ''}`;

          const searchOutcome = await searchEducationalContentWithFallback({
            ai,
            searchPrompt,
            fallbackQuery: `${courseName} ${bookName || ''} ${lessonName || ''} تربية`.trim(),
          });
          groundedNotes = searchOutcome.text;
          citations = searchOutcome.citations.slice(0, 8);
        } catch (searchErr) {
          console.warn('Diploma grounded search fallback:', searchErr);
        }
      }

      const structuringPrompt = `أنت مستشار أكاديمي وخبير امتحانات "الدبلومة العامة في التربية" (الجامعات المصرية) لمساعدة الأستاذ "𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜" على التفوق في دراسته التربوية.
المطلوب: استخراج **أهم النقط الأساسية والتركيزات الامتحانية عالية الأهمية** (High-Yield Exam Focus Points) بصياغة واضحة ومكثفة تصلح للمراجعة السريعة ولأسئلة البابل شيت (MCQ).

بيانات الدراسة:
${departmentName ? `- القسم / الشعبة التربوية: ${departmentName}\n` : ''}- المقرر: ${courseName}
- اسم الكتاب / المذكرة: ${bookName || courseName}
- الدرس / الفصل: ${lessonName || 'مراجعة شاملة'}
- الوضع المطلوب: ${
        mode === 'pre_diploma_essentials'
          ? 'تأهيل وتأسيس قبل دخول الدبلومة التربوية + أهم المعلومات الأساسية'
          : 'تلخيص أهم النقط الأساسية والتركيزات موضع الامتحان'
      }
${customQuestion ? `- طلب خاص من المعلم: ${customQuestion}` : ''}

${cleanText ? `النص المرفق من المعلم:\n"""\n${cleanText}\n"""` : ''}
${groundedNotes ? `\nمعلومات مرجعية تربوية إضافية:\n"""\n${groundedNotes.slice(0, 20000)}\n"""` : ''}

التعليمات الصارمة:
1. ضع خلاصة مركزة (3-5 جمل) في summary.
2. استخرج من 6 إلى 10 نقاط تركيز أساسية في focusPoints: لكل نقطة title قصير واضح، وdetail محدد (تعريف/عالم/تصنيف/مراحل/شروط)، وexamTrap يوضح كيف يوقع واضع الامتحان الممتحن في سؤال MCQ (مثل الخلط بين مفهومين أو اسم العالم أو الترتيب)، وimportance ('critical' أو 'high' أو 'medium').
3. استخرج 5 إلى 7 معلومات تأسيسية لا غنى عنها قبل دخول الدبلومة أو المحاضرة في preDiplomaEssentials.
4. استخرج 3 إلى 5 مقارنات سريعة (مفهوم أ vs مفهوم ب والفرق الجوهري بينهما) في comparisons لأنها من أشهر أسئلة الاختيار من متعدد في التربوي.`;

      const structuredResp = await generateContentWithSmartFallback(ai, {
        contents: structuringPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              focusPoints: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    examTrap: { type: Type.STRING },
                    importance: { type: Type.STRING },
                  },
                  required: ['title', 'detail', 'examTrap', 'importance'],
                },
              },
              preDiplomaEssentials: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              comparisons: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    conceptA: { type: Type.STRING },
                    conceptB: { type: Type.STRING },
                    difference: { type: Type.STRING },
                  },
                  required: ['conceptA', 'conceptB', 'difference'],
                },
              },
            },
            required: ['summary', 'focusPoints', 'preDiplomaEssentials', 'comparisons'],
          },
        },
      });

      const parsed = safeParseAiJson<{
        summary?: string;
        focusPoints?: Array<{ title: string; detail: string; examTrap?: string; importance?: string }>;
        preDiplomaEssentials?: string[];
        comparisons?: Array<{ conceptA: string; conceptB: string; difference: string }>;
      }>(structuredResp.text, {});

      const focusPoints = (parsed.focusPoints || []).map((fp, idx) => ({
        id: `fp_${Date.now()}_${idx}`,
        title: String(fp.title || '').trim(),
        detail: String(fp.detail || '').trim(),
        examTrap: String(fp.examTrap || '').trim(),
        importance: (fp.importance === 'critical' || fp.importance === 'medium' ? fp.importance : 'high') as
          | 'critical'
          | 'high'
          | 'medium',
        pinned: fp.importance === 'critical',
      }));

      res.json({
        summary: String(parsed.summary || '').trim(),
        focusPoints,
        preDiplomaEssentials: (parsed.preDiplomaEssentials || []).map((s) => String(s).trim()).filter(Boolean),
        comparisons: (parsed.comparisons || []).filter((c) => c.conceptA && c.conceptB && c.difference),
        citations,
      });
    } catch (err) {
      console.error('Diploma focus-points error:', err);
      sendAiRouteError(res, err, 'تعذر استخراج نقط التركيز للدبلومة');
    }
  });

  app.post('/api/diploma/generate-mcq-exam', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'توليد امتحانات الدبلومة مخصص للمعلم الرئيسي وزملاء الدبلومة المصرّح لهم فقط.' });
        return;
      }

      const {
        title = 'امتحان تدريبي - الدبلومة التربوية',
        departmentName = '',
        courseName = 'أصول التربية',
        bookName = '',
        lessonName = '',
        sourceText = '',
        questionCount = 15,
        mode = 'standard',
        questionStyle = 'mcq4',
        exactMcqCount,
        exactTrueFalseCount,
        avoidPrompts = [],
        dueMistakes = [],
      } = req.body as {
        title?: string;
        departmentName?: string;
        courseName?: string;
        bookName?: string;
        lessonName?: string;
        sourceText?: string;
        questionCount?: number;
        mode?: 'standard' | 'mistakes_drill' | 'pre_diploma';
        questionStyle?: 'mcq4' | 'true_false' | 'mixed';
        exactMcqCount?: number;
        exactTrueFalseCount?: number;
        avoidPrompts?: string[];
        dueMistakes?: Array<{
          id: string;
          prompt: string;
          options: string[];
          correctIndex: number;
          correctAnswer: string;
          explanation: string;
          focusTip: string;
          courseName?: string;
          bookName?: string;
          lessonName?: string;
        }>;
      };

      const targetCount = Math.min(150, Math.max(1, Number(questionCount) || 15));
      const cleanAvoidPrompts = Array.isArray(avoidPrompts)
        ? avoidPrompts.map((p) => String(p || '').trim()).filter(Boolean).slice(-80)
        : [];
      const seenNormalizedPrompts = new Set<string>(
        cleanAvoidPrompts.map((p) => normalizeArabicText(p))
      );

      const cleanMistakes = Array.isArray(dueMistakes)
        ? dueMistakes.filter((m) => m.prompt && Array.isArray(m.options) && m.options.length >= 2)
        : [];

      const mistakeQuota =
        mode === 'mistakes_drill'
          ? Math.min(cleanMistakes.length, targetCount)
          : Math.min(cleanMistakes.length, Math.max(0, Math.floor(targetCount * 0.35)));

      const selectedMistakeQuestions = cleanMistakes.slice(0, mistakeQuota).map((m, idx) => ({
        id: `dq_m_${Date.now()}_${idx}`,
        prompt: m.prompt,
        options: m.options.slice(0, 4),
        correctIndex: Math.min(m.options.length - 1, Math.max(0, Number(m.correctIndex) || 0)),
        correctAnswer: m.correctAnswer,
        explanation: m.explanation || 'سؤال متكرر من أخطائك السابقة لتثبيت المعلومة.',
        focusTip: m.focusTip || `تذكّر: ${m.correctAnswer}`,
        courseName: m.courseName || courseName,
        bookName: m.bookName || bookName,
        lessonName: m.lessonName || lessonName,
        fromMistakeId: m.id,
      }));
      for (const mq of selectedMistakeQuestions) {
        seenNormalizedPrompts.add(normalizeArabicText(mq.prompt));
      }

      const freshNeeded = Math.max(0, targetCount - selectedMistakeQuestions.length);
      const freshQuestions: Array<{
        id: string;
        prompt: string;
        options: string[];
        correctIndex: number;
        correctAnswer: string;
        explanation: string;
        focusTip: string;
        courseName: string;
        bookName: string;
        lessonName: string;
      }> = [];

      if (freshNeeded > 0) {
        const trimmedSource = String(sourceText || '').trim().slice(0, 65000);
        const structuredFallback = parseStructuredArabicQuestions(trimmedSource, courseName);

        const ai = getGeminiClient();
        const combinedAvoid = [
          ...selectedMistakeQuestions.map((q) => q.prompt),
          ...cleanAvoidPrompts,
        ].slice(0, 60);
        const mistakePromptsHint =
          combinedAvoid.length > 0
            ? `\nتجنب تكرار أي من هذه الأسئلة أو صياغة نفس الفكرة حرفياً:\n${combinedAvoid.map((p) => `- ${p.slice(0, 140)}`).join('\n')}`
            : '';

        const hasExactSplit =
          questionStyle === 'mixed' &&
          Number.isFinite(Number(exactTrueFalseCount)) &&
          Number.isFinite(Number(exactMcqCount)) &&
          Number(exactTrueFalseCount) >= 0 &&
          Number(exactMcqCount) >= 0 &&
          Number(exactTrueFalseCount) + Number(exactMcqCount) > 0;
        const desiredTf = hasExactSplit
          ? Math.max(0, Math.round(Number(exactTrueFalseCount)))
          : questionStyle === 'true_false'
          ? freshNeeded
          : questionStyle === 'mixed'
          ? Math.floor(freshNeeded / 2)
          : 0;
        const desiredMcq = Math.max(0, freshNeeded - desiredTf);

        const styleRule =
          questionStyle === 'true_false'
            ? `1. كل سؤال (${freshNeeded} سؤالاً) يجب أن يكون من نوع "صح أم خطأ" بحيث تحتوي مصفوفة options على خيارين فقط بالضبط: ["صح", "خطأ"].
2. اجعل نحو نصف العبارات صحيحة ونصفها خاطئة (مع تعديل مفهوم أو عالم أو مصطلح بدقة في العبارات الخاطئة لاختبار الفهم الحقيقي).
3. ضع رقم الإجابة الصحيحة (0 لـ "صح" أو 1 لـ "خطأ") في correctIndex.`
            : questionStyle === 'mixed'
            ? `1. أنشئ EXACTLY: ${desiredTf} سؤال "صح أم خطأ" (مصفوفة options: ["صح", "خطأ"] فقط) + ${desiredMcq} سؤال "اختر من متعدد" (مصفوفة options: 4 اختيارات دقيقة بدون كتابة حروف أ/ب/ج/د).
2. اجعل نحو نصف عبارات صح وخطأ صحيحة ونصفها خاطئة بمغالطة علمية/تربوية واضحة.
3. ضع رقم الإجابة الصحيحة في correctIndex (0..1 لصح وخطأ، و0..3 للاختيار من متعدد)، والنص الدقيق لها في correctAnswer.`
            : `1. كل سؤال يجب أن يحتوي على 4 اختيارات بالضبط في options (بدون كتابة حروف أ/ب/ج/د داخل النص نفسه).
2. ضع رقم الإجابة الصحيحة (0 أو 1 أو 2 أو 3) في correctIndex، والنص الدقيق لها في correctAnswer.`;

        const prompt = `أنت واضع امتحانات "بابل شيت" محترف لطلاب الدبلومة العامة في التربية بالجامعات المصرية.
أنشئ ${freshNeeded} سؤالاً جديداً ومتنوعاً.

البيانات:
- عنوان الامتحان: ${title}
${departmentName ? `- القسم / الشعبة التربوية: ${departmentName}\n` : ''}- المقرر: ${courseName}
- الكتاب: ${bookName || courseName}
- الدرس / الفصل: ${lessonName || 'شامل'}
- نوع التدريب: ${
          mode === 'pre_diploma'
            ? 'أساسيات ومفاهيم لا غنى عنها قبل دخول الدبلومة التربوية'
            : mode === 'mistakes_drill'
            ? 'أسئلة تعزيز وتثبيت مفاهيم شبيهة بالأخطاء السابقة'
            : 'امتحان بابل شيت يحاكي امتحانات كليات التربية'
        }
${mistakePromptsHint}

المحتوى المرجعي:
"""
${trimmedSource || `مقرر الدبلومة العامة في التربية: ${courseName} - ${bookName} - ${lessonName}`}
"""

قواعد إلزامية:
${styleRule}
4. التزم بالمحتوى المرجعي بدقة عالية؛ وإذا كان المحتوى يحتوي على أسئلة جاهزة مع مفتاح إجابات فاعتمد حقائقه ومعلوماته الدقيقة.
5. غطِّ أفكاراً ومفاهيم وتطبيقات تربوية متنوعة من كافة أجزاء النص ولا تكرر نفس الفكرة.
6. اكتب explanation واضحاً، وfocusTip من سطر واحد ("قاعدة ذهبية للتثبيت").`;

        let parsed: Array<{
          prompt: string;
          options: string[];
          correctIndex: number;
          correctAnswer: string;
          explanation: string;
          focusTip: string;
        }> = [];

        try {
          const resp = await generateContentWithSmartFallback(ai, {
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              maxOutputTokens: 8192,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    correctAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    focusTip: { type: Type.STRING },
                  },
                  required: ['prompt', 'options', 'correctIndex', 'correctAnswer', 'explanation', 'focusTip'],
                },
              },
            },
          });
          parsed = safeParseAiJson(resp.text, []);
        } catch (aiErr) {
          if (structuredFallback.questions.length >= 2 && !structuredFallback.hasMissingAnswers) {
            parsed = structuredFallback.questions.map((sq) => ({
              prompt: sq.prompt,
              options: sq.options,
              correctIndex: sq.correctIndex,
              correctAnswer: sq.correctAnswer,
              explanation: sq.explanation,
              focusTip: sq.focusTip,
            }));
          } else {
            throw aiErr;
          }
        }

        if (parsed.length === 0 && structuredFallback.questions.length >= 2 && !structuredFallback.hasMissingAnswers) {
          parsed = structuredFallback.questions.map((sq) => ({
            prompt: sq.prompt,
            options: sq.options,
            correctIndex: sq.correctIndex,
            correctAnswer: sq.correctAnswer,
            explanation: sq.explanation,
            focusTip: sq.focusTip,
          }));
        }

        for (let i = 0; i < parsed.length; i++) {
          const item = parsed[i];
          const promptText = String(item.prompt || '').trim();
          const opts = Array.isArray(item.options) ? item.options.map((o) => String(o).trim()).filter(Boolean) : [];
          if (!promptText || opts.length < 2) continue;

          const normPrompt = normalizeArabicText(promptText);
          if (normPrompt && seenNormalizedPrompts.has(normPrompt)) continue;

          const isTfCandidate =
            opts.length === 2 ||
            (opts.length >= 2 &&
              normalizeArabicText(opts[0]) === normalizeArabicText('صح') &&
              normalizeArabicText(opts[1]).includes(normalizeArabicText('خط')));

          const cleanOpts = isTfCandidate
            ? ['صح', 'خطأ']
            : opts.length >= 4
            ? opts.slice(0, 4)
            : opts.slice(0, 2);

          let cIdx = Number(item.correctIndex);
          if (!Number.isInteger(cIdx) || cIdx < 0 || cIdx >= cleanOpts.length) {
            const normAns = normalizeArabicText(item.correctAnswer || '');
            const foundIdx = cleanOpts.findIndex((o) => normalizeArabicText(o) === normAns);
            cIdx =
              foundIdx >= 0
                ? foundIdx
                : isTfCandidate && (normAns.includes('خط') || normAns === 'false' || normAns === 'لا')
                ? 1
                : 0;
          }

          if (normPrompt) seenNormalizedPrompts.add(normPrompt);
          freshQuestions.push({
            id: `dq_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
            prompt: promptText,
            options: cleanOpts,
            correctIndex: cIdx,
            correctAnswer: cleanOpts[cIdx],
            explanation: (item.explanation || '').trim(),
            focusTip: (item.focusTip || `تذكر أن الإجابة الصحيحة هي: ${cleanOpts[cIdx]}`).trim(),
            courseName,
            bookName,
            lessonName,
          });
          if (freshQuestions.length >= freshNeeded) break;
        }
      }

      const combined = [...selectedMistakeQuestions, ...freshQuestions];
      if (combined.length === 0) {
        res.status(422).json({
          error: 'تعذر توليد أسئلة صالحة من المحتوى المرفق. تأكد من وضوح النص أو حاول تقليل عدد الأسئلة المطلوبة.',
        });
        return;
      }
      res.json({
        questions: combined,
        includesMistakesCount: selectedMistakeQuestions.length,
      });
    } catch (err) {
      console.error('Diploma generate-mcq-exam error:', err);
      sendAiRouteError(res, err, 'تعذر توليد امتحان البابل شيت');
    }
  });

  app.post('/api/diploma/reinforce-mistake', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'تثبيت الأخطاء مخصص للمعلم الرئيسي وزملاء الدبلومة المصرّح لهم فقط.' });
        return;
      }
      const { prompt: qPrompt, correctAnswer, chosenAnswer, courseName, bookName, lessonName, explanation } = req.body as {
        prompt: string;
        correctAnswer: string;
        chosenAnswer?: string;
        courseName?: string;
        bookName?: string;
        lessonName?: string;
        explanation?: string;
      };
      if (!qPrompt || !correctAnswer) {
        res.status(400).json({ error: 'بيانات السؤال مطلوبة.' });
        return;
      }

      const ai = getGeminiClient();
      const resp = await generateContentWithSmartFallback(ai, {
        contents: `أنت مدرب ذاكرة تربوي للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 في الدبلومة التربوية.
المعلم أخطأ في هذا السؤال ونريد تثبيت المعلومة في ذهنه للأبد حتى لا يقع فيها ثانية:
- المقرر/الكتاب: ${courseName || ''} ${bookName ? `(${bookName})` : ''} ${lessonName ? `- ${lessonName}` : ''}
- السؤال: ${qPrompt}
- الاختيار الخاطئ الذي اختاره: ${chosenAnswer || 'غير محدد'}
- الإجابة الصحيحة: ${correctAnswer}
- التفسير الأولي: ${explanation || 'لا يوجد'}

اكتب في 3 نقاط قصيرة ومباشرة بالعربية:
1. لماذا يوقع هذا السؤال في الخطأ؟ (الفرق بين اختياره والإجابة الصحيحة).
2. المعلومة المؤكدة التي يجب حفظها بوضوح.
3. رابط ذهني / علامة سريعة تذكّره بالإجابة الصحيحة فوراً في امتحان البابل شيت.`,
      });

      res.json({
        reinforcementNote: (resp.text || '').trim(),
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر توليد ملاحظة التثبيت');
    }
  });

  app.post('/api/diploma/rephrase-exam', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'إعادة صياغة الامتحان مخصصة للمعلم الرئيسي وزملاء الدبلومة المصرّح لهم فقط.' });
        return;
      }

      const body = req.body as {
        examTitle?: string;
        courseName?: string;
        questions?: Array<{
          id?: string;
          questionType?: string;
          prompt?: string;
          options?: string[];
          correctIndex?: number;
          correctAnswer?: string;
          explanation?: string;
          focusTip?: string;
          marks?: number;
        }>;
      };

      const rawQuestions = Array.isArray(body.questions) ? body.questions.slice(0, 120) : [];
      if (rawQuestions.length === 0) {
        res.status(400).json({ error: 'لا توجد أسئلة لإعادة صياغتها.' });
        return;
      }

      const ai = getGeminiClient();
      const chunkSize = 15;
      const chunks: Array<typeof rawQuestions> = [];
      for (let i = 0; i < rawQuestions.length; i += chunkSize) {
        chunks.push(rawQuestions.slice(i, i + chunkSize));
      }

      const rephraseChunk = async (chunk: typeof rawQuestions) => {
        const inputItems = chunk.map((q, idx) => ({
          idx,
          questionType: q.questionType || 'mcq',
          prompt: String(q.prompt || '').trim(),
          options: Array.isArray(q.options) ? q.options : [],
          correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
          correctAnswer: String(q.correctAnswer || '').trim(),
        }));

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          store: false,
          system_instruction: `أنت أستاذ تربية وخبير قياس وتقويم أكاديمي في الدبلومة التربوية.
مهمتك: إعادة صياغة نفس الأسئلة بدقة علمية كاملة ولكن بصياغة عربية جديدة ومختلفة تماماً عن الأصل (تركيب جملة مختلف، مرادفات دقيقة، أسلوب سؤال متجدد أو موقف تطبيقي قصير مكافئ)، مع الحفاظ على نفس المفهوم العلمي ونفس مستوى الصعوبة.

قواعد إلزامية لكل سؤال:
1. حافظ على قيمة idx كما هي بالضبط لكل عنصر وبنفس عدد العناصر.
2. لا تنسخ صياغة السؤال الأصلية حرفياً؛ غيّر بنية الجملة وطريقة الطرح بشكل واضح وطبيعي باللغة العربية الفصحى السليمة.
3. لأسئلة صح أو خطأ (true_false):
   - options يجب أن تكون دائماً ["صح", "خطأ"].
   - أعد صياغة العبارة بوضوح (ويُفضّل تنويع بعض العبارات لتحويلها إلى صح أو خطأ بعكس دقيقة علمياً أو إبقائها مع صياغة مختلفة).
   - الأهم: اضبط correctIndex بدقة (0 إذا كانت العبارة الجديدة صحيحة، 1 إذا كانت العبارة الجديدة خاطئة) وتأكد 100% من صحتها العلمية!
   - اكتب explanation سطراً واحداً يشرح سبب الصواب أو الخطأ للعبارة الجديدة.
4. لأسئلة الاختيار من متعدد (mcq):
   - أعد صياغة السؤال وأعد صياغة الاختيارات بلغة عربية طبيعية مختلفة مع بقاء إجابة واحدة فقط صحيحة علمياً ومكافئة للأصل.
   - اضبط correctIndex (0-based) ليتطابق تماماً مع ترتيب الاختيار الصحيح في مصفوفة options الجديدة.
   - يجب أن يكون عدد الاختيارات 4 (أو نفس العدد الأصلي).
5. لأسئلة أكمل / قصيرة / مقالي:
   - أعد صياغة رأس السؤال فقط بطريقة مختلفة وواضحة تقيس نفس الإجابة.`,
          input: JSON.stringify({
            courseName: body.courseName || 'الدبلومة التربوية',
            examTitle: body.examTitle || '',
            questions: inputItems,
          }),
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  idx: { type: 'integer' },
                  prompt: { type: 'string' },
                  options: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                },
                required: ['idx', 'prompt', 'options', 'correctIndex'],
              },
            },
          },
        });

        const rawJson = (interaction.output_text || '')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/, '')
          .trim();
        if (!rawJson) {
          throw new Error('لم يصل رد من خدمة إعادة الصياغة.');
        }
        const parsed = JSON.parse(rawJson) as Array<{
          idx?: number;
          prompt?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
        }>;
        if (!Array.isArray(parsed)) {
          throw new Error('تنسيق استجابة إعادة الصياغة غير صالح.');
        }

        const byIdx = new Map(parsed.map((item) => [Number(item.idx), item]));
        return chunk.map((orig, idx) => {
          const item = byIdx.get(idx);
          const qType = orig.questionType || 'mcq';
          const newPrompt = item?.prompt?.trim() || String(orig.prompt || '').trim();
          let newOptions: string[] = Array.isArray(orig.options) ? [...orig.options] : [];
          let newCorrectIdx = typeof orig.correctIndex === 'number' ? orig.correctIndex : 0;

          if (qType === 'true_false') {
            newOptions = ['صح', 'خطأ'];
            newCorrectIdx = item?.correctIndex === 1 ? 1 : item?.correctIndex === 0 ? 0 : newCorrectIdx;
          } else if (qType === 'mcq' && Array.isArray(item?.options) && item.options.length >= 2) {
            const cleanOpts = item.options.map((o) => String(o || '').trim()).filter(Boolean);
            if (cleanOpts.length >= 2) {
              newOptions = cleanOpts.slice(0, 6);
              const rawIdx = typeof item.correctIndex === 'number' ? Math.round(item.correctIndex) : 0;
              newCorrectIdx = rawIdx >= 0 && rawIdx < newOptions.length ? rawIdx : 0;
            }
          }

          return {
            ...orig,
            id: `${orig.id || `q_${idx}`}_rp_${Date.now()}_${idx}`,
            questionType: qType,
            prompt: newPrompt,
            options: newOptions,
            correctIndex: newCorrectIdx,
            correctAnswer:
              qType === 'true_false'
                ? newOptions[newCorrectIdx] || 'صح'
                : qType === 'mcq'
                ? newOptions[newCorrectIdx] || orig.correctAnswer || ''
                : orig.correctAnswer || '',
            explanation: item?.explanation?.trim() || orig.explanation || '',
            marks: orig.marks || 1,
          };
        });
      };

      const chunkResults = await Promise.all(chunks.map((c) => rephraseChunk(c)));
      const rephrased = chunkResults.flat();

      res.json({
        questions: rephrased,
        count: rephrased.length,
      });
    } catch (err) {
      console.error('Diploma rephrase-exam error:', err);
      sendAiRouteError(res, err, 'تعذر إعادة صياغة أسئلة الامتحان');
    }
  });

  // ── Multimodal Exam Paper Solver (Diploma + All School Stages) ──────────────
  const ALLOWED_PAPER_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
  ]);

  const verifyPaperSolverAccess = async (
    token: string,
    user: VerifiedUser,
    scope: string
  ): Promise<boolean> => {
    if (scope === 'diploma') {
      const okDip = await verifyDiplomaAccessViaFirestore(token, user);
      if (okDip) return true;
    }
    const okTeacher = await verifyTeacherViaFirestore(token, user, 'exams');
    if (okTeacher) return true;
    return verifyDiplomaAccessViaFirestore(token, user);
  };

  app.post('/api/paper-solver/extract', verifyFirebaseBearer, rateLimitApi('paper_extract', 20, 60_000), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const body = req.body as {
        scope?: 'diploma' | 'general';
        stage?: string;
        grade?: string;
        subject?: string;
        courseName?: string;
        images?: Array<{ base64?: string; mimeType?: string }>;
      };
      const scope = body.scope === 'diploma' ? 'diploma' : 'general';
      const allowed = await verifyPaperSolverAccess(token, req.authUser!, scope);
      if (!allowed) {
        res.status(403).json({ error: 'هذه الميزة مخصصة للمعلم أو أعضاء الدبلومة التربوية المصرّح لهم فقط.' });
        return;
      }

      const rawImages = Array.isArray(body.images) ? body.images.slice(0, 6) : [];
      if (rawImages.length === 0) {
        res.status(400).json({ error: 'يرجى تصوير أو رفع صورة واحدة على الأقل لورقة الامتحان.' });
        return;
      }

      const imageBlocks: Array<{ type: 'image'; mime_type: string; data: string }> = [];
      let totalB64Len = 0;
      for (const img of rawImages) {
        const mime = String(img?.mimeType || 'image/jpeg').trim().toLowerCase();
        if (!ALLOWED_PAPER_IMAGE_MIMES.has(mime)) {
          res.status(400).json({ error: 'صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.' });
          return;
        }
        const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
        const rawB64 = String(img?.base64 || '').trim();
        const cleanB64 = rawB64.includes(',') ? rawB64.split(',')[1].trim() : rawB64;
        if (!cleanB64 || !/^[A-Za-z0-9+/=]+$/.test(cleanB64.slice(0, 128))) {
          res.status(400).json({ error: 'بيانات إحدى الصور غير صالحة، أعد رفعها.' });
          return;
        }
        totalB64Len += cleanB64.length;
        if (totalB64Len > 14_000_000) {
          res.status(400).json({ error: 'حجم الصور كبير جداً. ارفع صوراً أقل أو أصغر حجماً.' });
          return;
        }
        imageBlocks.push({ type: 'image', mime_type: normalizedMime, data: cleanB64 });
      }

      const ai = getGeminiClient();
      const contextLabel =
        scope === 'diploma'
          ? `قسم الدبلومة التربوية — المادة: ${String(body.courseName || 'عام').slice(0, 120)}`
          : `المرحلة: ${String(body.stage || 'عام').slice(0, 80)} — الصف: ${String(body.grade || 'عام').slice(0, 80)} — المادة: ${String(body.subject || 'عام').slice(0, 80)}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `أنت خبير قراءة وتحليل أوراق الامتحانات العربية بدقة عالية (مطبوعة وبخط اليد).
مهمتك: استخرج كل الأسئلة الموجودة في صور ورقة الامتحان المرفقة بالترتيب الصحيح دون تخطّي أي سؤال أو فرع.

قواعد إلزامية:
1. استخرج نص كل سؤال بدقة كاملة باللغة العربية كما يظهر في الورقة، مع تصحيح الأخطاء المطبعية الناتجة عن جودة الصورة فقط إن كانت مؤكدة.
2. حدد نوع السؤال questionType من القيم المسموحة فقط:
   - "mcq" (اختيار من متعدد) — وأضف جميع الاختيارات في options بدون رموز أ/ب/ج/د المكررة في البداية إن أمكن، أو نظّمها بشكل واضح.
   - "true_false" (صح أو خطأ) — ضع options دائماً ["صح", "خطأ"].
   - "fill_blank" (أكمل الفراغ)
   - "short_answer" (إجابة قصيرة / علل / بم تفسر / اذكر المصطلح / ماذا يحدث)
   - "essay" (سؤال مقالي / قارن / اشرح / ناقش)
   - "matching" (توصيل)
   - "ordering" (ترتيب)
3. إذا كانت هناك كلمة أو رقم غير واضح بسبب التصوير أو خط اليد، ضع needsReview: true واكتب السبب المختصر في reviewNote.
4. احتفظ بترقيم الورقة في label (مثل: "1"، "2-أ"، "س3").
5. لا تحل الأسئلة في هذه الخطوة — فقط استخرجها نظيفة ودقيقة.`,
        input: [
          ...imageBlocks,
          {
            type: 'text',
            text: `استخرج جميع الأسئلة من هذه الورقة (${contextLabel}). عدد الصفحات المرفقة: ${imageBlocks.length}.`,
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedTitle: { type: 'string' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    questionType: {
                      type: 'string',
                      enum: ['mcq', 'true_false', 'fill_blank', 'short_answer', 'essay', 'matching', 'ordering'],
                    },
                    prompt: { type: 'string' },
                    options: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    pageNumber: { type: 'integer' },
                    needsReview: { type: 'boolean' },
                    reviewNote: { type: 'string' },
                  },
                  required: ['label', 'questionType', 'prompt'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const rawJson = (interaction.output_text || '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      if (!rawJson) {
        throw new Error('لم يتمكن النظام من قراءة الأسئلة من الصورة. جرّب صورة أوضح وإضاءة أفضل.');
      }
      const parsed = JSON.parse(rawJson) as {
        detectedTitle?: string;
        questions?: Array<{
          label?: string;
          questionType?: string;
          prompt?: string;
          options?: string[];
          pageNumber?: number;
          needsReview?: boolean;
          reviewNote?: string;
        }>;
      };
      const validTypes = new Set(['mcq', 'true_false', 'fill_blank', 'short_answer', 'essay', 'matching', 'ordering']);
      const cleanQuestions = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .map((q, idx) => {
          const prompt = String(q?.prompt || '').trim().slice(0, 2000);
          if (!prompt) return null;
          const qType = validTypes.has(String(q?.questionType || ''))
            ? String(q.questionType)
            : 'short_answer';
          const opts =
            qType === 'true_false'
              ? ['صح', 'خطأ']
              : Array.isArray(q?.options)
              ? q.options.map((o) => String(o || '').trim().slice(0, 400)).filter(Boolean).slice(0, 6)
              : [];
          return {
            id: `ext_q_${Date.now()}_${idx}`,
            label: String(q?.label || `${idx + 1}`).trim().slice(0, 32),
            questionType: qType,
            prompt,
            options: opts,
            pageNumber: Number.isFinite(Number(q?.pageNumber)) ? Math.max(1, Math.min(6, Math.round(Number(q.pageNumber)))) : 1,
            needsReview: Boolean(q?.needsReview),
            reviewNote: String(q?.reviewNote || '').trim().slice(0, 300),
          };
        })
        .filter(Boolean);

      res.json({
        detectedTitle: String(parsed.detectedTitle || '').trim().slice(0, 180),
        questions: cleanQuestions,
        pagesCount: imageBlocks.length,
      });
    } catch (err) {
      console.error('Paper solver extract error:', err);
      sendAiRouteError(res, err, 'تعذر قراءة الأسئلة من صورة ورقة الامتحان');
    }
  });

  app.post('/api/paper-solver/solve', verifyFirebaseBearer, rateLimitApi('paper_solve', 20, 60_000), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const body = req.body as {
        scope?: 'diploma' | 'general';
        subjectLabel?: string;
        missingPolicy?: 'warn_only' | 'solve_with_badge';
        essayStyle?: 'concise_points' | 'full_model';
        questions?: Array<{
          id?: string;
          label?: string;
          questionType?: string;
          prompt?: string;
          options?: string[];
          bankCandidates?: Array<{
            id?: string;
            prompt?: string;
            correctAnswer?: string;
            explanation?: string;
            sourceLabel?: string;
            score?: number;
          }>;
          noteExcerpts?: Array<{
            sourceTitle?: string;
            snippet?: string;
          }>;
        }>;
      };
      const scope = body.scope === 'diploma' ? 'diploma' : 'general';
      const allowed = await verifyPaperSolverAccess(token, req.authUser!, scope);
      if (!allowed) {
        res.status(403).json({ error: 'هذه الميزة مخصصة للمعلم أو أعضاء الدبلومة التربوية المصرّح لهم فقط.' });
        return;
      }

      const rawQuestions = Array.isArray(body.questions) ? body.questions.slice(0, 50) : [];
      if (rawQuestions.length === 0) {
        res.status(400).json({ error: 'لا توجد أسئلة لحلّها.' });
        return;
      }

      const missingPolicy = body.missingPolicy === 'warn_only' ? 'warn_only' : 'solve_with_badge';
      const essayStyle = body.essayStyle === 'full_model' ? 'full_model' : 'concise_points';
      const ai = getGeminiClient();

      const chunkSize = 8;
      const chunks: Array<typeof rawQuestions> = [];
      for (let i = 0; i < rawQuestions.length; i += chunkSize) {
        chunks.push(rawQuestions.slice(i, i + chunkSize));
      }

      const solveChunk = async (chunk: typeof rawQuestions) => {
        const inputPayload = {
          subjectLabel: String(body.subjectLabel || 'المنهج الدراسي').slice(0, 140),
          missingPolicy,
          essayStyle,
          questions: chunk.map((q, idx) => ({
            idx,
            label: String(q.label || `${idx + 1}`).slice(0, 32),
            questionType: String(q.questionType || 'short_answer'),
            prompt: String(q.prompt || '').trim().slice(0, 1600),
            options: Array.isArray(q.options) ? q.options.slice(0, 6) : [],
            bankCandidates: Array.isArray(q.bankCandidates)
              ? q.bankCandidates.slice(0, 4).map((b) => ({
                  id: String(b.id || '').slice(0, 120),
                  prompt: String(b.prompt || '').slice(0, 500),
                  correctAnswer: String(b.correctAnswer || '').slice(0, 500),
                  explanation: String(b.explanation || '').slice(0, 400),
                  sourceLabel: String(b.sourceLabel || 'بنك الأسئلة').slice(0, 120),
                  matchScore: Number(b.score || 0),
                }))
              : [],
            noteExcerpts: Array.isArray(q.noteExcerpts)
              ? q.noteExcerpts.slice(0, 4).map((n) => ({
                  sourceTitle: String(n.sourceTitle || 'المذكرة').slice(0, 140),
                  snippet: String(n.snippet || '').slice(0, 900),
                }))
              : [],
          })),
        };

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          store: false,
          system_instruction: `أنت مصحّح ومحقق أكاديمي دقيق في اللغة العربية والمناهج المصرية والدبلومة التربوية.
مهمتك: حل كل سؤال في المصفوفة بالاعتماد الصارم على المصادر المرفقة لكل سؤال (bankCandidates أولاً، ثم noteExcerpts ثانياً).

ترتيب الأولوية الصارم لكل سؤال:
1. إذا تطابق السؤال مع أحد عناصر bankCandidates في المفهوم/المعنى (ولو بصياغة مختلفة قليلاً):
   - ضع sourceType: "bank"
   - اعتمد الإجابة الصحيحة من العنصر المطابق (مع ضبط correctIndex لو كان mcq أو true_false بدقة!)
   - ضع matchedBankId قيمة id المطابقة
   - ضع sourceTitle قيمة sourceLabel
   - اكتب evidenceQuote مقتبساً قصيراً من السؤال المطابق في البنك
2. إذا لم يوجد في البنك لكن توجد إجابته أو دليله في noteExcerpts:
   - ضع sourceType: "notes"
   - أجب بالاعتماد على المقتطف فقط دون تأليف حقائق غير مذكورة
   - ضع sourceTitle اسم المذكرة من المقتطف الذي استندت إليه
   - ضع evidenceQuote السطر أو العبارة الحقيقية من المقتطف (مختصرة، أقل من 260 حرفاً)
3. إذا لم توجد الإجابة لا في bankCandidates ولا في noteExcerpts:
   - ضع sourceType: "outside_notes"
   - ضع evidenceQuote: "" و sourceTitle: ""
   - إذا كان missingPolicy === "warn_only": اجعل answer: "غير موجود نصاً في المذكرة أو بنك الأسئلة المرفقين." و explanation يشرح ما المطلوب إضافته للمذكرة، و correctIndex: -1.
   - إذا كان missingPolicy === "solve_with_badge": قدم إجابة علمية صحيحة وواضحة وموسومة أنها إجابة استرشادية خارج المذكرة، واضبط correctIndex بدقة للأسئلة الموضوعية.

قواعد الصياغة:
- إذا كان essayStyle === "concise_points": في الأسئلة المقالية والقصيرة اكتب نقاط تصحيح مختصرة ومركزة.
- إذا كان essayStyle === "full_model": في الأسئلة المقالية والقصيرة اكتب إجابة نموذجية متكاملة جاهزة للكتابة.
- للأسئلة true_false: options = ["صح", "خطأ"]، correctIndex = 0 لـ"صح" و 1 لـ"خطأ" (أو -1 لو warn_only وغير موجود).
- للأسئلة mcq: اضبط correctIndex مطابقاً تماماً لترتيب الاختيار الصحيح داخل options المرفقة (0-based) (أو -1 لو warn_only وغير موجود).
- حافظ على قيمة idx كما هي لكل سؤال وبنفس العدد.`,
          input: JSON.stringify(inputPayload),
          generation_config: {
            thinking_level: 'medium',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  idx: { type: 'integer' },
                  answer: { type: 'string' },
                  correctIndex: { type: 'integer' },
                  sourceType: {
                    type: 'string',
                    enum: ['bank', 'notes', 'outside_notes'],
                  },
                  sourceTitle: { type: 'string' },
                  matchedBankId: { type: 'string' },
                  evidenceQuote: { type: 'string' },
                  explanation: { type: 'string' },
                  confidence: {
                    type: 'string',
                    enum: ['high', 'medium', 'low'],
                  },
                },
                required: ['idx', 'answer', 'correctIndex', 'sourceType', 'explanation', 'confidence'],
              },
            },
          },
        });

        const rawJson = (interaction.output_text || '')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/, '')
          .trim();
        if (!rawJson) {
          throw new Error('لم يصل رد من محرك الحل الموثّق.');
        }
        const parsed = JSON.parse(rawJson) as Array<{
          idx?: number;
          answer?: string;
          correctIndex?: number;
          sourceType?: 'bank' | 'notes' | 'outside_notes';
          sourceTitle?: string;
          matchedBankId?: string;
          evidenceQuote?: string;
          explanation?: string;
          confidence?: 'high' | 'medium' | 'low';
        }>;
        if (!Array.isArray(parsed)) {
          throw new Error('تنسيق استجابة الحل غير صالح.');
        }
        const byIdx = new Map(parsed.map((item) => [Number(item.idx), item]));

        return chunk.map((orig, idx) => {
          const item = byIdx.get(idx);
          const qType = String(orig.questionType || 'short_answer');
          const opts = qType === 'true_false' ? ['صح', 'خطأ'] : Array.isArray(orig.options) ? orig.options : [];
          const srcType: 'bank' | 'notes' | 'outside_notes' =
            item?.sourceType === 'bank' && Array.isArray(orig.bankCandidates) && orig.bankCandidates.length > 0
              ? 'bank'
              : item?.sourceType === 'notes' && Array.isArray(orig.noteExcerpts) && orig.noteExcerpts.length > 0
              ? 'notes'
              : 'outside_notes';

          let cIdx = typeof item?.correctIndex === 'number' ? Math.round(item.correctIndex) : -1;
          if (opts.length > 0 && cIdx >= opts.length) cIdx = -1;
          if (srcType === 'outside_notes' && missingPolicy === 'warn_only') {
            cIdx = -1;
          }

          return {
            id: String(orig.id || `sol_${idx}`),
            label: String(orig.label || `${idx + 1}`),
            questionType: qType,
            prompt: String(orig.prompt || ''),
            options: opts,
            answer:
              String(item?.answer || '').trim() ||
              (srcType === 'outside_notes' && missingPolicy === 'warn_only'
                ? 'غير موجود نصاً في المذكرة أو بنك الأسئلة المرفقين.'
                : opts[cIdx] || ''),
            correctIndex: cIdx,
            sourceType: srcType,
            sourceTitle:
              srcType === 'outside_notes' ? '' : String(item?.sourceTitle || '').trim().slice(0, 160),
            matchedBankId:
              srcType === 'bank' ? String(item?.matchedBankId || '').trim().slice(0, 128) : '',
            evidenceQuote:
              srcType === 'outside_notes' ? '' : String(item?.evidenceQuote || '').trim().slice(0, 320),
            explanation: String(item?.explanation || '').trim().slice(0, 1200),
            confidence:
              item?.confidence === 'high' || item?.confidence === 'medium' || item?.confidence === 'low'
                ? item.confidence
                : srcType === 'bank'
                ? 'high'
                : srcType === 'notes'
                ? 'medium'
                : 'low',
          };
        });
      };

      const chunkResults = await Promise.all(chunks.map((c) => solveChunk(c)));
      const solved = chunkResults.flat();

      res.json({
        results: solved,
        summary: {
          total: solved.length,
          fromBank: solved.filter((r) => r.sourceType === 'bank').length,
          fromNotes: solved.filter((r) => r.sourceType === 'notes').length,
          outsideNotes: solved.filter((r) => r.sourceType === 'outside_notes').length,
        },
      });
    } catch (err) {
      console.error('Paper solver solve error:', err);
      sendAiRouteError(res, err, 'تعذر حل ورقة الامتحان من المذكرة');
    }
  });


  app.post('/api/diploma/export-study-docx', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'تصدير ملخصات الدبلومة مخصص للمعلم الرئيسي وزملاء الدبلومة المصرّح لهم فقط.' });
        return;
      }

      const body = (req.body || {}) as {
        kind: 'source' | 'exam';
        title?: string;
        departmentName?: string;
        courseName?: string;
        bookName?: string;
        lessonName?: string;
        summary?: string;
        focusPoints?: Array<{
          title: string;
          detail: string;
          examTrap?: string;
          importance?: string;
        }>;
        comparisons?: Array<{ conceptA: string; conceptB: string; difference: string }>;
        preDiplomaEssentials?: string[];
        includeAnswers?: boolean;
        questions?: Array<{
          prompt: string;
          options: string[];
          correctIndex: number;
          correctAnswer: string;
          explanation?: string;
          focusTip?: string;
        }>;
      };

      const {
        AlignmentType,
        Document,
        Packer,
        Paragraph,
        TextRun,
      } = await import('docx');
      const children: Array<InstanceType<typeof Paragraph>> = [];
      const docTitle = String(body.title || 'ملخص الدبلومة التربوية').trim();
      const subtitleParts = [
        body.departmentName ? `الشعبة: ${body.departmentName}` : '',
        body.courseName ? `المقرر: ${body.courseName}` : '',
        body.bookName ? `الكتاب: ${body.bookName}` : '',
        body.lessonName ? `الدرس: ${body.lessonName}` : '',
      ].filter(Boolean);

      children.push(
        new Paragraph({
          bidirectional: true,
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [
            new TextRun({
              text: docTitle,
              bold: true,
              size: 30,
              color: '0A192F',
            }),
          ],
        })
      );

      if (subtitleParts.length > 0) {
        children.push(
          new Paragraph({
            bidirectional: true,
            alignment: AlignmentType.CENTER,
            spacing: { after: 220 },
            children: [
              new TextRun({
                text: subtitleParts.join('  ·  '),
                size: 20,
                color: '9A721C',
                bold: true,
              }),
            ],
          })
        );
      }

      if (body.kind === 'exam' && Array.isArray(body.questions)) {
        const optionLetters = ['أ', 'ب', 'ج', 'د'];
        body.questions.forEach((q, idx) => {
          children.push(
            new Paragraph({
              bidirectional: true,
              spacing: { before: 180, after: 70 },
              children: [
                new TextRun({ text: `س${idx + 1}: `, bold: true, size: 22, color: '0A192F' }),
                new TextRun({ text: String(q.prompt || ''), size: 22, color: '0F172A' }),
              ],
            })
          );
          (q.options || []).slice(0, 4).forEach((opt, optIdx) => {
            children.push(
              new Paragraph({
                bidirectional: true,
                indent: { right: 320 },
                spacing: { before: 30, after: 30 },
                children: [
                  new TextRun({
                    text: `${optionLetters[optIdx] || optIdx + 1}) ${opt}`,
                    size: 20,
                    color: '1E293B',
                  }),
                ],
              })
            );
          });
          if (body.includeAnswers) {
            children.push(
              new Paragraph({
                bidirectional: true,
                indent: { right: 240 },
                spacing: { before: 60, after: 60 },
                children: [
                  new TextRun({ text: 'الصواب: ', bold: true, size: 20, color: '15803D' }),
                  new TextRun({
                    text: q.correctAnswer || q.options?.[q.correctIndex] || '',
                    bold: true,
                    size: 20,
                    color: '166534',
                  }),
                ],
              })
            );
            if (q.focusTip || q.explanation) {
              children.push(
                new Paragraph({
                  bidirectional: true,
                  indent: { right: 240 },
                  spacing: { after: 90 },
                  children: [
                    new TextRun({ text: 'تأكيد المعلومة: ', bold: true, size: 18, color: '9A721C' }),
                    new TextRun({
                      text: q.focusTip || q.explanation || '',
                      size: 18,
                      color: '475569',
                    }),
                  ],
                })
              );
            }
          }
        });
      } else {
        if (body.summary) {
          children.push(
            new Paragraph({
              bidirectional: true,
              spacing: { before: 120, after: 80 },
              children: [new TextRun({ text: 'الخلاصة المركزة:', bold: true, size: 24, color: '0A192F' })],
            }),
            new Paragraph({
              bidirectional: true,
              spacing: { after: 180 },
              children: [new TextRun({ text: body.summary, size: 21, color: '1E293B' })],
            })
          );
        }

        if (Array.isArray(body.focusPoints) && body.focusPoints.length > 0) {
          children.push(
            new Paragraph({
              bidirectional: true,
              spacing: { before: 140, after: 100 },
              children: [
                new TextRun({
                  text: `أهم النقط والتركيزات موضع الامتحان (${body.focusPoints.length}):`,
                  bold: true,
                  size: 24,
                  color: '0A192F',
                }),
              ],
            })
          );
          body.focusPoints.forEach((fp, i) => {
            children.push(
              new Paragraph({
                bidirectional: true,
                spacing: { before: 120, after: 40 },
                children: [
                  new TextRun({ text: `${i + 1}. ${fp.title}`, bold: true, size: 22, color: '0A192F' }),
                ],
              }),
              new Paragraph({
                bidirectional: true,
                indent: { right: 240 },
                spacing: { after: fp.examTrap ? 40 : 100 },
                children: [new TextRun({ text: fp.detail, size: 20, color: '1E293B' })],
              })
            );
            if (fp.examTrap) {
              children.push(
                new Paragraph({
                  bidirectional: true,
                  indent: { right: 240 },
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: 'فخ امتحاني متكرر: ', bold: true, size: 19, color: 'B45309' }),
                    new TextRun({ text: fp.examTrap, size: 19, color: '92400E' }),
                  ],
                })
              );
            }
          });
        }

        if (Array.isArray(body.comparisons) && body.comparisons.length > 0) {
          children.push(
            new Paragraph({
              bidirectional: true,
              spacing: { before: 160, after: 100 },
              children: [new TextRun({ text: 'مقارنات وتمييزات سريعة:', bold: true, size: 24, color: '0A192F' })],
            })
          );
          body.comparisons.forEach((cmp) => {
            children.push(
              new Paragraph({
                bidirectional: true,
                spacing: { before: 60, after: 60 },
                children: [
                  new TextRun({ text: `• ${cmp.conceptA} × ${cmp.conceptB}: `, bold: true, size: 20, color: '0A192F' }),
                  new TextRun({ text: cmp.difference, size: 20, color: '334155' }),
                ],
              })
            );
          });
        }

        if (Array.isArray(body.preDiplomaEssentials) && body.preDiplomaEssentials.length > 0) {
          children.push(
            new Paragraph({
              bidirectional: true,
              spacing: { before: 160, after: 100 },
              children: [new TextRun({ text: 'أساسيات مهمة قبل المحاضرة / الامتحان:', bold: true, size: 24, color: '0A192F' })],
            })
          );
          body.preDiplomaEssentials.forEach((item) => {
            children.push(
              new Paragraph({
                bidirectional: true,
                spacing: { after: 60 },
                children: [new TextRun({ text: `— ${item}`, size: 20, color: '1E293B' })],
              })
            );
          });
        }
      }

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                size: { width: 11906, height: 16838 },
                margin: { top: 800, right: 850, bottom: 800, left: 850 },
              },
            },
            children,
          },
        ],
      });

      const buffer = await Packer.toBuffer(doc);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="diploma-${body.kind === 'exam' ? 'bubble-exam' : 'study-notes'}.docx"`
      );
      res.send(buffer);
    } catch (err) {
      console.error('Diploma Word export error:', err);
      res.status(500).json({ error: 'تعذر تصدير ملف Word للدبلومة.' });
    }
  });

  app.post('/api/diploma/parse-exam-text', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'تحويل نصوص الامتحانات مخصص لأعضاء الدبلومة التربوية المصرّح لهم فقط.' });
        return;
      }

      const {
        rawText = '',
        courseName = 'أصول التربية',
        departmentName = '',
      } = req.body as {
        rawText?: string;
        courseName?: string;
        departmentName?: string;
      };

      const cleaned = String(rawText || '').trim().slice(0, 80000);
      if (cleaned.length < 20) {
        res.status(400).json({ error: 'يرجى لصق نص الأسئلة أو الامتحان المراد تحويله أولاً.' });
        return;
      }

      // First try exact deterministic parser for structured Arabic MCQ / True-False banks + answer keys
      const structured = parseStructuredArabicQuestions(cleaned, courseName);
      if (structured.questions.length >= 2 && !structured.hasMissingAnswers) {
        res.json({
          questions: structured.questions.slice(0, 80).map((sq) => ({
            id: sq.id,
            prompt: sq.prompt,
            options: sq.options,
            correctIndex: sq.correctIndex,
            correctAnswer: sq.correctAnswer,
            explanation: sq.explanation,
            focusTip: sq.focusTip,
            courseName: sq.courseName,
          })),
          parserMethod: 'structured',
        });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `أنت خبير تحليل واستخراج أسئلة امتحانات الدبلومة العامة في التربية (بابل شيت اختيار من متعدد + صح وخطأ).
حوّل النص التالي المنسوخ من ملف PDF أو كتاب أو امتحان سابق إلى مصفوفة أسئلة منظمة بدقة:
${departmentName ? `- الشعبة التربوية: ${departmentName}\n` : ''}- المقرر: ${courseName}

النص الخام:
"""
${cleaned.slice(0, 60000)}
"""

القواعد الإلزامية:
1. استخرج كل سؤال واضح في النص (حد أقصى 60 سؤالاً).
2. إذا كان السؤال اختيار من متعدد، اجعل options تحتوي على 4 اختيارات نظيفة بدون ترقيم أ/ب/ج/د داخل النص.
3. إذا كان السؤال صح/خطأ، اجعل options تحتوي على ["صح", "خطأ"].
4. إذا كانت الإجابة الصحيحة مذكورة في النص أو في مفتاح الإجابات بنهايته فاعتمدها بدقة تامة، وإن لم تكن مذكورة فاستنتجها بدقة تربوية واكتب explanation وfocusTip من سطر واحد.
5. لا تخترع أسئلة غير مرتبطة بالنص.`;

      const resp = await generateContentWithSmartFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                correctAnswer: { type: Type.STRING },
                explanation: { type: Type.STRING },
                focusTip: { type: Type.STRING },
              },
              required: ['prompt', 'options', 'correctIndex', 'correctAnswer', 'explanation', 'focusTip'],
            },
          },
        },
      });

      const parsed = safeParseAiJson<
        Array<{
          prompt: string;
          options: string[];
          correctIndex: number;
          correctAnswer: string;
          explanation: string;
          focusTip: string;
        }>
      >(resp.text, []);

      let questions = parsed
        .map((item, idx) => {
          const opts = Array.isArray(item.options) ? item.options.map((o) => String(o).trim()).filter(Boolean) : [];
          if (!item.prompt || opts.length < 2) return null;
          const cleanOpts = opts.length >= 4 ? opts.slice(0, 4) : opts.slice(0, 2);
          let cIdx = Number(item.correctIndex);
          if (!Number.isInteger(cIdx) || cIdx < 0 || cIdx >= cleanOpts.length) {
            const foundIdx = cleanOpts.findIndex(
              (o) => normalizeArabicText(o) === normalizeArabicText(item.correctAnswer || '')
            );
            cIdx = foundIdx >= 0 ? foundIdx : 0;
          }
          return {
            id: `dqp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            prompt: item.prompt.trim(),
            options: cleanOpts,
            correctIndex: cIdx,
            correctAnswer: cleanOpts[cIdx],
            explanation: (item.explanation || '').trim(),
            focusTip: (item.focusTip || `الإجابة الصحيحة: ${cleanOpts[cIdx]}`).trim(),
            courseName,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      if (questions.length < structured.questions.length && structured.questions.length >= 2) {
        questions = structured.questions.map((sq) => ({
          id: sq.id,
          prompt: sq.prompt,
          options: sq.options,
          correctIndex: sq.correctIndex,
          correctAnswer: sq.correctAnswer,
          explanation: sq.explanation,
          focusTip: sq.focusTip,
          courseName: sq.courseName,
        }));
      }

      if (questions.length === 0) {
        res.status(422).json({
          error: 'لم يتم العثور على أسئلة واضحة قابلة للاستخراج داخل النص المرفق.',
        });
        return;
      }

      res.json({ questions });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تحويل نص الامتحان');
    }
  });

  app.post('/api/diploma/lesson-prep', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'استوديو تحضير الدروس مخصص لأعضاء الدبلومة التربوية المصرّح لهم فقط.' });
        return;
      }

      const {
        subject = 'اللغة العربية',
        gradeLevel = 'الصف الأول الإعدادي',
        lessonTitle = '',
        durationMinutes = 45,
        departmentName = '',
      } = req.body as {
        subject?: string;
        gradeLevel?: string;
        lessonTitle?: string;
        durationMinutes?: number;
        departmentName?: string;
      };

      if (!lessonTitle.trim()) {
        res.status(400).json({ error: 'يرجى كتابة عنوان الدرس أولاً.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `أنت موجّه وخبير تربية عملية في كليات التربية بالجامعات المصرية.
أعدّ خطة تحضير درس نموذجية متكاملة (مطابقة لمعايير دفتر التحضير في التربية العملية):
${departmentName ? `- الشعبة التربوية: ${departmentName}\n` : ''}- المادة: ${subject}
- الصف المستهدف: ${gradeLevel}
- عنوان الدرس: ${lessonTitle.trim()}
- زمن الحصة: ${Number(durationMinutes) || 45} دقيقة

المطلوب باللغة العربية الفصحى التربوية الدقيقة (تصنيف بلوم للأهداف السلوكية: أن + فعل مضارع قابل للقياس + الطالب + المحتوى):
1. cognitiveObjectives: 3 إلى 4 أهداف معرفية متدرجة (تذكر، فهم، تطبيق، تحليل).
2. skillObjectives: 2 إلى 3 أهداف مهارية (أدائية).
3. affectiveObjectives: 2 إلى 3 أهداف وجدانية (قيمية).
4. warmUp: تمهيد وتهيئة مشوقة للدرس (3 دقائق).
5. teachingStrategies: 3 استراتيجيات تدريس حديثة مناسبة (مثل التعلم التعاوني، العصف الذهني، خرائط المفاهيم).
6. teachingAids: 3 إلى 4 وسائل تعليمية مناسبة.
7. mainContentSteps: خطوات السير في الدرس وعرض المحتوى منظمة زمنياً (العرض، أسئلة الإثارة، الخلاصة).
8. evaluationQuestions: أسئلة التقويم البنائي والختامي لقياس تحقق الأهداف.
9. homework: الواجب المنزلي والنشاط الإثرائي.`;

      const resp = await generateContentWithSmartFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cognitiveObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
              skillObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
              affectiveObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
              warmUp: { type: Type.STRING },
              teachingStrategies: { type: Type.ARRAY, items: { type: Type.STRING } },
              teachingAids: { type: Type.ARRAY, items: { type: Type.STRING } },
              mainContentSteps: { type: Type.STRING },
              evaluationQuestions: { type: Type.STRING },
              homework: { type: Type.STRING },
            },
            required: [
              'cognitiveObjectives',
              'skillObjectives',
              'affectiveObjectives',
              'warmUp',
              'teachingStrategies',
              'teachingAids',
              'mainContentSteps',
              'evaluationQuestions',
              'homework',
            ],
          },
        },
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(resp.text, {});
      res.json(parsed);
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر توليد تحضير الدرس بالذكاء الاصطناعي');
    }
  });

  app.post('/api/diploma/theorists', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'موسوعة العلماء والنظريات مخصصة لأعضاء الدبلومة التربوية المصرّح لهم فقط.' });
        return;
      }

      const { queryText = '', departmentName = '' } = req.body as {
        queryText?: string;
        departmentName?: string;
      };

      const cleanQuery = String(queryText || '').trim();
      if (cleanQuery.length < 2) {
        res.status(400).json({ error: 'يرجى كتابة اسم العالم أو النظرية التربوية للبحث عنها.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `أنت موسوعة أكاديمية متخصصة في علماء التربية وعلم النفس التربوي ونظريات التعلم وطرق التدريس لطلاب الدبلومة العامة في التربية.
${departmentName ? `الشعبة: ${departmentName}\n` : ''}استفسار المستخدم: "${cleanQuery}"

أعدّ بطاقة علمية دقيقة ومركزة للامتحانات:
- theoristName: الاسم الكامل للعالم أو أصحاب النظرية (بالعربية والإنجليزية إن لزم).
- theoryName: اسم النظرية أو التصنيف العلمي.
- category: التصنيف (مثل: سلوكية / معرفية / بنائية / نمو / دافعية / مناهج).
- corePrinciples: 4 إلى 6 مبادئ وقوانين أساسية للنظرية (مباشرة ومرقمة ذهنياً).
- classroomApplications: 3 إلى 4 تطبيقات عملية داخل الفصل الدراسي.
- examTraps: 3 فخاخ امتحانية متكررة في أسئلة البابل شيت (مثل الخلط بينه وبين عالم آخر).
- keyTerms: قائمة بأهم 5 مصطلحات مفتاحية مرتبطة بالعالم.`;

      const resp = await generateContentWithSmartFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              theoristName: { type: Type.STRING },
              theoryName: { type: Type.STRING },
              category: { type: Type.STRING },
              corePrinciples: { type: Type.ARRAY, items: { type: Type.STRING } },
              classroomApplications: { type: Type.ARRAY, items: { type: Type.STRING } },
              examTraps: { type: Type.ARRAY, items: { type: Type.STRING } },
              keyTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'theoristName',
              'theoryName',
              'category',
              'corePrinciples',
              'classroomApplications',
              'examTraps',
              'keyTerms',
            ],
          },
        },
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(resp.text, {});
      res.json(parsed);
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر جلب بطاقة العالم التربوي');
    }
  });

  app.post('/api/diploma/study-plan', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'مولّد خطة المذاكرة مخصص لأعضاء الدبلومة التربوية المصرّح لهم فقط.' });
        return;
      }

      const {
        examDateTarget = '',
        dailyMinutesTarget = 90,
        departmentName = '',
        courses = [],
        unfinishedSources = [],
        weakCourses = [],
      } = req.body as {
        examDateTarget?: string;
        dailyMinutesTarget?: number;
        departmentName?: string;
        courses?: string[];
        unfinishedSources?: string[];
        weakCourses?: string[];
      };

      const minutes = Math.min(480, Math.max(20, Number(dailyMinutesTarget) || 90));
      const todayIso = new Date().toISOString().slice(0, 10);
      const ai = getGeminiClient();
      const prompt = `أنت مستشار تخطيط دراسي لطلاب الدبلومة التربوية.
أعدّ جدول مذاكرة يومي عملي من 7 إلى 14 يوماً يبدأ من اليوم (${todayIso}) وحتى موعد الامتحان (${examDateTarget || 'أسبوعين قادمين'}).
- الشعبة: ${departmentName || 'الدبلومة التربوية'}
- المدة المتاحة يومياً: ${minutes} دقيقة
- المقررات: ${(courses || []).join('، ') || 'أصول التربية، علم النفس التربوي، المناهج وطرق التدريس، التقويم والقياس'}
- مذكرات لم تكتمل قراءتها بعد: ${(unfinishedSources || []).slice(0, 12).join('، ') || 'لا يوجد'}
- مواد تحتاج أولوية مراجعة بناءً على الأخطاء: ${(weakCourses || []).join('، ') || 'متوازن'}

أنشئ مصفوفة studyPlanItems بها من 7 إلى 14 بنداً، كل بند يمثل يوماً واحداً واضحاً:
- dayLabel: مثل "اليوم 1 (السبت)"
- courseName: اسم المقرر
- topic: المهمة الدقيقة (مذاكرة مذكرة محددة + حل بابل شيت + مراجعة أخطاء)
- minutes: الرقم التقريبي بالدقائق (حوالي ${minutes})`;

      const resp = await generateContentWithSmartFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              studyPlanItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dayLabel: { type: Type.STRING },
                    courseName: { type: Type.STRING },
                    topic: { type: Type.STRING },
                    minutes: { type: Type.INTEGER },
                  },
                  required: ['dayLabel', 'courseName', 'topic', 'minutes'],
                },
              },
            },
            required: ['studyPlanItems'],
          },
        },
      });

      const parsed = safeParseAiJson<{
        studyPlanItems?: Array<{ dayLabel: string; courseName: string; topic: string; minutes: number }>;
      }>(resp.text, {});
      const items = (parsed.studyPlanItems || []).slice(0, 30).map((it, idx) => ({
        id: `sp_${Date.now()}_${idx}`,
        dayLabel: String(it.dayLabel || `اليوم ${idx + 1}`).trim(),
        courseName: String(it.courseName || 'عام').trim(),
        topic: String(it.topic || '').trim(),
        minutes: Math.max(15, Number(it.minutes) || minutes),
        done: false,
      }));

      res.json({ studyPlanItems: items });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر توليد جدول المذاكرة الذكي');
    }
  });

  app.post('/api/diploma/student-self-exam', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const ctx = await getDiplomaMemberContextViaFirestore(token, req.authUser!);
      if (!ctx.allowed) {
        res.status(403).json({ error: 'توليد الامتحان التدريبي الذاتي مخصص لأعضاء الدبلومة التربوية المصرّح لهم فقط.' });
        return;
      }

      const {
        courseId = '',
        courseName = 'أصول التربية',
        departmentId = '',
        departmentName = '',
        isSharedCourse = false,
        questionCount = 10,
        questionTypes = ['mcq', 'true_false'],
        difficulty = 'mixed',
        approvedMaterialsText = '',
      } = req.body as {
        courseId?: string;
        courseName?: string;
        departmentId?: string;
        departmentName?: string;
        isSharedCourse?: boolean;
        questionCount?: number;
        questionTypes?: string[];
        difficulty?: 'easy' | 'medium' | 'hard' | 'mixed';
        approvedMaterialsText?: string;
      };

      if (!ctx.isOwner && departmentId && !isSharedCourse) {
        const hasDeptAccess =
          ctx.departmentId === departmentId ||
          ctx.assignedDepartmentIds.includes(departmentId) ||
          (courseId ? ctx.assignedCourseIds.includes(courseId) : false);
        if (!hasDeptAccess) {
          res.status(403).json({ error: 'هذا التخصص خارج نطاق حسابك المصرح به.' });
          return;
        }
      }

      const safeCount = Math.min(150, Math.max(1, Number(questionCount) || 10));
      const allowedTypes = new Set([
        'mcq',
        'true_false',
        'fill_blank',
        'short_answer',
        'essay',
        'matching',
        'ordering',
      ]);
      const requestedTypes = (Array.isArray(questionTypes) ? questionTypes : ['mcq'])
        .map((t) => String(t).trim())
        .filter((t) => allowedTypes.has(t));
      const finalTypes = requestedTypes.length > 0 ? requestedTypes : ['mcq', 'true_false'];
      const cleanedMaterials = String(approvedMaterialsText || '').trim().slice(0, 65000);
      const preferExistingQuestions = Boolean((req.body as { preferExistingQuestions?: boolean }).preferExistingQuestions);

      if (cleanedMaterials.length < 30 && !courseName.trim()) {
        res.status(400).json({ error: 'يرجى تحديد المقرر أو اختيار مصادر/دروس معتمدة لتوليد التدريب منها.' });
        return;
      }

      const structuredDirect = parseStructuredArabicQuestions(cleanedMaterials, courseName);
      const now = new Date().toISOString();

      if (
        preferExistingQuestions &&
        structuredDirect.questions.length >= 2 &&
        !structuredDirect.hasMissingAnswers
      ) {
        const directRich = structuredDirect.questions.slice(0, safeCount).map((sq, idx) => {
          const isTf =
            sq.options.length === 2 && sq.options[0] === 'صح' && sq.options[1] === 'خطأ';
          const id = `selfq_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
          return {
            id,
            courseId: courseId || undefined,
            courseName,
            departmentId: departmentId || undefined,
            questionType: isTf ? 'true_false' : 'mcq',
            prompt: sq.prompt,
            options: sq.options,
            correctIndex: sq.correctIndex,
            correctAnswer: sq.correctAnswer,
            acceptedAnswers: undefined,
            matchingPairs: undefined,
            orderingItems: undefined,
            rubric: undefined,
            explanation: sq.explanation,
            focusTip: sq.focusTip,
            difficulty: 'medium',
            marks: 1,
            approvalStatus: 'approved',
            createdByUid: req.authUser!.uid,
            createdAt: now,
            updatedAt: now,
          };
        });
        const legacyDirect = directRich.map((rq) => ({
          id: rq.id,
          prompt: rq.prompt,
          options: rq.options,
          correctIndex: rq.correctIndex,
          correctAnswer: rq.correctAnswer,
          explanation: rq.explanation,
          focusTip: rq.focusTip,
          courseName,
          questionType: rq.questionType,
          marks: rq.marks,
        }));
        res.json({
          questions: legacyDirect,
          richQuestions: directRich,
          examOrigin: 'student_self',
          isPrivate: true,
        });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `أنت خبير تربوي وتقويم في كليات التربية بالجامعات المصرية.
أنشئ امتحاناً تدريبياً خاصاً بالطالب (Student Self-Exam) من المحتوى المعتمد التالي فقط:
- المقرر: ${courseName}
${departmentName ? `- التخصص/القسم: ${departmentName}\n` : ''}- عدد الأسئلة المطلوب: ${safeCount}
- أنواع الأسئلة المطلوبة (وزّع عليها بدقة): ${finalTypes.join('، ')}
- مستوى الصعوبة المطلوب: ${difficulty === 'easy' ? 'أساسي ومباشر' : difficulty === 'hard' ? 'تطبيقي وتحليلي متقدم' : difficulty === 'medium' ? 'متوسط ومتدرج' : 'متوازن بين السهل والمتوسط والمتقدم'}

النصوص والمحتوى المعتمد للمقرر:
"""
${cleanedMaterials || `موضوعات المقرر الأكاديمية المعتمدة لمادة: ${courseName}`}
"""

التزم الصارم بالقواعد التالية:
1. التزم فقط بالمفاهيم المعتمدة في المقرر ولا تخرج عن الإطار التربوي الصحيح.
2. الأنواع المسموحة لحقل questionType هي: ${finalTypes.join(', ')}.
3. لكل نوع:
   - mcq: ضع 4 خيارات واضحة في options وcorrectIndex (0-3) وcorrectAnswer المطابق.
   - true_false: ضع ["صح", "خطأ"] في options وcorrectIndex (0 أو 1) وcorrectAnswer.
   - fill_blank: اكتب الجملة مع فراغ (_____)، وضع في correctAnswer وacceptedAnswers الإجابات المقبولة.
   - short_answer أو essay: اكتب السؤال المقالي أو القصير وضع الإجابة النموذجية في correctAnswer ومعايير التقييم في rubric.
   - matching: ضع في matchingPairs 3 إلى 4 أزواج {left, right} مترابطة.
   - ordering: ضع في orderingItems 3 إلى 5 خطوات مرتبة ترتيباً صحيحاً.
4. أرفق explanation (تعليل علمي مختصر) وfocusTip (تنبيه امتحاني سريع) لكل سؤال.`;

      let raw: Array<{
        questionType?: string;
        prompt?: string;
        options?: string[];
        correctIndex?: number;
        correctAnswer?: string;
        acceptedAnswers?: string[];
        matchingPairs?: Array<{ left: string; right: string }>;
        orderingItems?: string[];
        rubric?: string;
        explanation?: string;
        focusTip?: string;
        difficulty?: string;
        marks?: number;
      }> = [];

      try {
        const resp = await generateContentWithSmartFallback(ai, {
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 8192,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionType: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  correctAnswer: { type: Type.STRING },
                  acceptedAnswers: { type: Type.ARRAY, items: { type: Type.STRING } },
                  matchingPairs: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        left: { type: Type.STRING },
                        right: { type: Type.STRING },
                      },
                      required: ['left', 'right'],
                    },
                  },
                  orderingItems: { type: Type.ARRAY, items: { type: Type.STRING } },
                  rubric: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  focusTip: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  marks: { type: Type.INTEGER },
                },
                required: ['questionType', 'prompt', 'correctAnswer', 'explanation', 'focusTip'],
              },
            },
          },
        });
        raw = safeParseAiJson(resp.text, []);
      } catch (aiErr) {
        if (structuredDirect.questions.length >= 2 && !structuredDirect.hasMissingAnswers) {
          raw = structuredDirect.questions.map((sq) => ({
            questionType:
              sq.options.length === 2 && sq.options[0] === 'صح' && sq.options[1] === 'خطأ'
                ? 'true_false'
                : 'mcq',
            prompt: sq.prompt,
            options: sq.options,
            correctIndex: sq.correctIndex,
            correctAnswer: sq.correctAnswer,
            explanation: sq.explanation,
            focusTip: sq.focusTip,
            difficulty: 'medium',
            marks: 1,
          }));
        } else {
          throw aiErr;
        }
      }

      if (raw.length === 0 && structuredDirect.questions.length >= 2 && !structuredDirect.hasMissingAnswers) {
        raw = structuredDirect.questions.map((sq) => ({
          questionType:
            sq.options.length === 2 && sq.options[0] === 'صح' && sq.options[1] === 'خطأ'
              ? 'true_false'
              : 'mcq',
          prompt: sq.prompt,
          options: sq.options,
          correctIndex: sq.correctIndex,
          correctAnswer: sq.correctAnswer,
          explanation: sq.explanation,
          focusTip: sq.focusTip,
          difficulty: 'medium',
          marks: 1,
        }));
      }

      const richQuestions = raw
        .filter((q) => q.prompt && String(q.prompt).trim().length >= 3)
        .slice(0, safeCount)
        .map((q, idx) => {
          const qType = allowedTypes.has(String(q.questionType || '')) ? String(q.questionType) : 'mcq';
          const opts =
            qType === 'true_false'
              ? ['صح', 'خطأ']
              : qType === 'mcq'
                ? (Array.isArray(q.options) ? q.options.slice(0, 4) : []).map((o) => String(o).trim()).filter(Boolean)
                : [];
          const safeOpts = qType === 'mcq' && opts.length < 2 ? ['الخيار الأول', 'الخيار الثاني', 'الخيار الثالث', 'الخيار الرابع'] : opts;
          let cIdx = Number(q.correctIndex);
          if (safeOpts.length > 0 && (!Number.isInteger(cIdx) || cIdx < 0 || cIdx >= safeOpts.length)) {
            const matchedOpt = safeOpts.findIndex(
              (o) => normalizeArabicText(o) === normalizeArabicText(String(q.correctAnswer || ''))
            );
            cIdx = matchedOpt >= 0 ? matchedOpt : 0;
          }
          const id = `selfq_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
          return {
            id,
            courseId: courseId || undefined,
            courseName,
            departmentId: departmentId || undefined,
            questionType: qType,
            prompt: String(q.prompt || '').trim(),
            options: safeOpts.length > 0 ? safeOpts : undefined,
            correctIndex: safeOpts.length > 0 ? cIdx : undefined,
            correctAnswer:
              safeOpts.length > 0
                ? safeOpts[cIdx]
                : String(q.correctAnswer || '').trim(),
            acceptedAnswers: Array.isArray(q.acceptedAnswers)
              ? q.acceptedAnswers.map((a) => String(a).trim()).filter(Boolean)
              : undefined,
            matchingPairs: Array.isArray(q.matchingPairs) ? q.matchingPairs.slice(0, 6) : undefined,
            orderingItems: Array.isArray(q.orderingItems) ? q.orderingItems.slice(0, 8) : undefined,
            rubric: q.rubric ? String(q.rubric).trim() : undefined,
            explanation: String(q.explanation || '').trim(),
            focusTip: String(q.focusTip || '').trim(),
            difficulty: q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium',
            marks: Math.max(1, Number(q.marks) || 1),
            approvalStatus: 'approved',
            createdByUid: req.authUser!.uid,
            createdAt: now,
            updatedAt: now,
          };
        });

      if (richQuestions.length === 0) {
        res.status(422).json({
          error: 'تعذر توليد أسئلة صالحة للامتحان الذاتي من المحتوى المرفق. يرجى مراجعة النص أو إضافة تفاصيل أكثر.',
        });
        return;
      }

      const legacyMcqQuestions = richQuestions.map((rq) => ({
        id: rq.id,
        prompt: rq.prompt,
        options: rq.options && rq.options.length >= 2 ? rq.options : [rq.correctAnswer || 'الإجابة النموذجية', 'مراجعة مفتوحة'],
        correctIndex: rq.correctIndex ?? 0,
        correctAnswer: rq.correctAnswer || '',
        explanation: rq.explanation,
        focusTip: rq.focusTip,
        courseName,
        questionType: rq.questionType,
        acceptedAnswers: rq.acceptedAnswers,
        matchingPairs: rq.matchingPairs,
        orderingItems: rq.orderingItems,
        rubric: rq.rubric,
        marks: rq.marks,
      }));

      res.json({
        questions: legacyMcqQuestions,
        richQuestions,
        examOrigin: 'student_self',
        isPrivate: true,
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر توليد الامتحان التدريبي الخاص');
    }
  });

  app.post('/api/diploma/evaluate-essay', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowedDiploma = await verifyDiplomaAccessViaFirestore(token, req.authUser!);
      if (!allowedDiploma) {
        res.status(403).json({ error: 'التقييم المساعد للإجابات مخصص لأعضاء الدبلومة التربوية المصرّح لهم فقط.' });
        return;
      }

      const {
        prompt = '',
        studentAnswer = '',
        modelAnswer = '',
        rubric = '',
        maxMarks = 5,
        courseName = '',
      } = req.body as {
        prompt?: string;
        studentAnswer?: string;
        modelAnswer?: string;
        rubric?: string;
        maxMarks?: number;
        courseName?: string;
      };

      if (!String(prompt).trim() || !String(studentAnswer).trim()) {
        res.status(400).json({ error: 'يرجى توفير نص السؤال وإجابة الطالب لتقديم تقييم استرشادي.' });
        return;
      }

      const safeMaxMarks = Math.min(100, Math.max(1, Number(maxMarks) || 5));
      const ai = getGeminiClient();
      const evalPrompt = `أنت مقوّم تربوي مساعد في كلية التربية. قيّم إجابة الطالب التالية تقييماً استرشادياً موضوعياً بناءً على السؤال ومعيار التصحيح:
- المقرر: ${courseName || 'تربوي'}
- الدرجة العظمى: ${safeMaxMarks}
- السؤال: ${String(prompt).trim().slice(0, 2000)}
- الإجابة النموذجية المرجعية: ${String(modelAnswer || 'غير محددة').trim().slice(0, 2500)}
- معايير التقييم (Rubric): ${String(rubric || 'وضوح الأفكار، دقة المصطلحات التربوية، التمثيل العملي').trim().slice(0, 1500)}
- إجابة الطالب: """${String(studentAnswer).trim().slice(0, 5000)}"""

أعد JSON فقط:
- suggestedScore: رقم من 0 إلى ${safeMaxMarks}
- feedback: نقد بنّاء بالعربية يوضح نقاط القوة والنقاط الناقصة في الإجابة وكيفية تحسينها.`;

      const resp = await generateContentWithSmartFallback(ai, {
        contents: evalPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedScore: { type: Type.NUMBER },
              feedback: { type: Type.STRING },
            },
            required: ['suggestedScore', 'feedback'],
          },
        },
      });

      const parsed = JSON.parse((resp.text || '{}').trim()) as {
        suggestedScore?: number;
        feedback?: string;
      };
      const clampedScore = Math.min(
        safeMaxMarks,
        Math.max(0, Math.round((Number(parsed.suggestedScore) || 0) * 10) / 10)
      );

      res.json({
        suggestedScore: clampedScore,
        maxMarks: safeMaxMarks,
        feedback: String(parsed.feedback || '').trim(),
        isAdvisory: true,
        advisoryNote:
          'تقييم استرشادي آلي للمساعدة فقط — الدرجة النهائية تُعتمد من مسؤول المقرر أو المراجعة اليدوية',
      });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر إجراء التقييم المساعد');
    }
  });


  // Seal answer keys server-side (AES-256-GCM) so students cannot read answers from Firestore
  app.post('/api/exams/seal-key', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'صلاحية المدرس مطلوبة.' });
        return;
      }
      const { examId, answers } = req.body as {
        examId: string;
        answers: SealedAnswerEntry[];
      };
      if (!examId || !Array.isArray(answers)) {
        res.status(400).json({ error: 'بيانات نموذج الإجابة غير مكتملة.' });
        return;
      }
      const sealedKey = sealData({ examId, answers });
      res.json({ sealedKey });
    } catch (err) {
      console.error('Seal key error:', err);
      res.status(500).json({ error: 'فشل تشفير نموذج الإجابة.' });
    }
  });

  // Server-side exam submission grading & timing verification + rich item breakdown
  app.post(
    '/api/exams/grade-submission',
    verifyFirebaseBearer,
    rateLimitApi('exam_grade', 40, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          examId,
          attemptId,
          studentId,
          sealedKey,
          answers,
          serverStartedMs,
          durationMinutes,
          endAt,
          showAnswersToStudents,
        } = req.body as {
          examId: string;
          attemptId: string;
          studentId: string;
          sealedKey: string;
          answers: Record<string, string>;
          serverStartedMs: number;
          durationMinutes: number;
          endAt?: string;
          showAnswersToStudents?: boolean;
        };

        if (!examId || !attemptId || !sealedKey || !studentId) {
          res.status(400).json({ error: 'بيانات تسليم الامتحان غير مكتملة.' });
          return;
        }

        const token = req.headers.authorization!.slice(7).trim();
        const access = await verifyPortalOrStaffAccessViaFirestore(token, req.authUser!, {
          allowParent: false,
          requiredStudentId: studentId,
        });
        if (!access.allowed) {
          res.status(403).json({
            error: access.reason || 'غير مصرح بتسليم أو تصحيح هذا الامتحان من هذا الحساب.',
          });
          return;
        }

      const nowMs = Date.now();
      const allowedWindowMs = (Number(durationMinutes) || 30) * 60 * 1000 + 60 * 1000;
      const timedOut = serverStartedMs > 0 && nowMs - serverStartedMs > allowedWindowMs;
      const pastEndDate = endAt ? nowMs > new Date(endAt).getTime() + 60 * 1000 : false;

      const unsealed = unsealData<{
        examId: string;
        answers: SealedAnswerEntry[];
      }>(sealedKey);

      if (unsealed.examId !== examId) {
        res.status(400).json({ error: 'نموذج الإجابة لا يطابق هذا الامتحان.' });
        return;
      }

      let objectiveScore = 0;
      let maxObjectiveScore = 0;
      let hasEssayQuestions = false;
      const breakdown: Array<{
        questionId: string;
        prompt?: string;
        type?: string;
        skill?: string;
        lesson?: string;
        unit?: string;
        difficulty?: 'easy' | 'medium' | 'hard';
        isObjective: boolean;
        isCorrect: boolean | null;
        earnedPoints: number;
        maxPoints: number;
        studentAnswer?: string;
        correctAnswer?: string;
        explanation?: string;
      }> = [];

      for (const item of unsealed.answers) {
        const pts = Number(item.points) || 1;
        const studentAns = (answers && answers[item.id]) || '';
        const isObj = OBJECTIVE_TYPES.has(item.type);

        if (isObj) {
          maxObjectiveScore += pts;
          const isCorrect =
            studentAns.trim().length > 0 &&
            normalizeArabicText(studentAns) === normalizeArabicText(item.correctAnswer);
          const earned = isCorrect ? pts : 0;
          objectiveScore += earned;
          breakdown.push({
            questionId: item.id,
            prompt: item.prompt,
            type: item.type,
            skill: item.skill || 'الفهم والاستيعاب',
            lesson: item.lesson || '',
            unit: item.unit || '',
            difficulty: item.difficulty || 'medium',
            isObjective: true,
            isCorrect,
            earnedPoints: earned,
            maxPoints: pts,
            studentAnswer: studentAns,
            ...(showAnswersToStudents
              ? { correctAnswer: item.correctAnswer, explanation: item.explanation }
              : {}),
          });
        } else {
          hasEssayQuestions = true;
          breakdown.push({
            questionId: item.id,
            prompt: item.prompt,
            type: item.type,
            skill: item.skill || 'التفسير والسببية',
            lesson: item.lesson || '',
            unit: item.unit || '',
            difficulty: item.difficulty || 'medium',
            isObjective: false,
            isCorrect: null,
            earnedPoints: 0,
            maxPoints: pts,
            studentAnswer: studentAns,
            ...(showAnswersToStudents
              ? { correctAnswer: item.correctAnswer, explanation: item.explanation }
              : {}),
          });
        }
      }

      const gradingReceipt = signReceipt({
        attemptId,
        examId,
        studentId,
        studentUid: req.authUser!.uid,
        objectiveScore: Number(objectiveScore.toFixed(2)),
        maxObjectiveScore: Number(maxObjectiveScore.toFixed(2)),
        gradedAtMs: nowMs,
      });

      res.json({
        objectiveScore: Number(objectiveScore.toFixed(2)),
        maxObjectiveScore: Number(maxObjectiveScore.toFixed(2)),
        hasEssayQuestions,
        timedOut,
        pastEndDate,
        submittedAt: new Date(nowMs).toISOString(),
        gradingReceipt,
        breakdown,
      });
    } catch (err) {
      console.error('Grade submission error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء التصحيح التلقائي على الخادم.' });
    }
  });

  app.post(
    '/api/exams/verify-receipt',
    verifyFirebaseBearer,
    rateLimitApi('verify_receipt', 60, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      const { gradingReceipt } = req.body as { gradingReceipt?: string };
      if (!gradingReceipt || typeof gradingReceipt !== 'string') {
        res.status(400).json({ valid: false, error: 'إيصال التقييم مطلوب.' });
        return;
      }
      const verified = verifyReceiptSignature(gradingReceipt);
      if (!verified.valid || !verified.payload) {
        res.json(verified);
        return;
      }
      const payload = verified.payload as { studentUid?: string; studentId?: string };
      const token = req.headers.authorization!.slice(7).trim();
      const ctx = await resolveServerUserContext(token, req.authUser!);
      const isAuthorized =
        ctx.isOwner ||
        (ctx.role === 'teacher' && ctx.teacherPermissions.includes('exams')) ||
        (ctx.emailVerified && payload.studentUid === ctx.uid) ||
        (ctx.emailVerified &&
          Boolean(payload.studentId) &&
          ctx.linkedStudentIds.includes(String(payload.studentId)));
      if (!isAuthorized) {
        res.status(403).json({ valid: false, error: 'غير مصرح بالتحقق من إيصال طالب آخر.' });
        return;
      }
      res.json(verified);
    }
  );

  // Export A4 RTL Arabic Word (.docx) Exam or Answer Key honoring Paper Design Studio config
  app.post('/api/exams/export-docx', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const isAllowedTeacher = await verifyTeacherViaFirestore(token, req.authUser!, 'exams');
      if (!isAllowedTeacher) {
        res.status(403).json({ error: 'تصدير ملفات Word مخصص للمدرس فقط.' });
        return;
      }

      const { exam, includeAnswers, variantLabel, paperDesign } = req.body as {
        exam: {
          title: string;
          subject: string;
          grade: string;
          system: string;
          durationMinutes: number;
          totalMarks: number;
          instructions?: string;
          questions: Array<{
            type: string;
            prompt: string;
            options?: string[];
            correctAnswer?: string;
            explanation?: string;
            points: number;
            imageDataUrl?: string;
            imageCaption?: string;
          }>;
        };
        includeAnswers?: boolean;
        variantLabel?: string;
        paperDesign?: {
          templateStyle?:
            | 'classic'
            | 'compact'
            | 'bubble_sheet'
            | 'luxury_navy_gold'
            | 'final_revision'
            | 'oral_exam';
          fontSize?: number;
          questionSpacing?: number;
          marginMm?: number;
          logoFirstPageOnly?: boolean;
          showStudentBox?: boolean;
          showBubbleGrid?: boolean;
          customHeaderNote?: string;
        };
      };

      const marginMm = Math.min(24, Math.max(8, Number(paperDesign?.marginMm) || 14));
      const marginTwips = Math.round(marginMm * 56.7);
      const basePx = Math.min(18, Math.max(10, Number(paperDesign?.fontSize) || 13));
      const qHalfPt = Math.round(basePx * 1.65);
      const optHalfPt = Math.max(16, qHalfPt - 2);
      const qSpacingTwips = Math.round((Number(paperDesign?.questionSpacing) || 14) * 14);
      const logoFirstPageOnly = paperDesign?.logoFirstPageOnly !== false;
      const showStudentBox = paperDesign?.showStudentBox !== false;
      const showBubbleGrid =
        !includeAnswers &&
        (paperDesign?.showBubbleGrid || paperDesign?.templateStyle === 'bubble_sheet');

      const {
        AlignmentType,
        BorderStyle,
        Document,
        Footer,
        Header,
        ImageRun,
        Packer,
        PageNumber,
        Paragraph,
        Table,
        TableCell,
        TableRow,
        TextRun,
        WidthType,
      } = await import('docx');
      const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

      // Masthead Info Table (Page 1 Brand Identity)
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          visuallyRightToLeft: true,
          borders: {
            top: { style: BorderStyle.SINGLE, size: 12, color: '0A192F' },
            bottom: { style: BorderStyle.DOUBLE, size: 12, color: 'C89B3C' },
            left: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
            right: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
            insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  children: [
                    new Paragraph({
                      bidirectional: true,
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: 'منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 التعليمية',
                          bold: true,
                          size: 28,
                          color: '0A192F',
                        }),
                      ],
                    }),
                    new Paragraph({
                      bidirectional: true,
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: paperDesign?.customHeaderNote
                            ? `${paperDesign.customHeaderNote}  |  01069128848  |  01120296310`
                            : `تواصل: 01069128848  |  01120296310`,
                          size: 20,
                          color: '8A661B',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  children: [
                    new Paragraph({
                      bidirectional: true,
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: `${exam.title}${variantLabel ? ` (نموذج ${variantLabel})` : ''}${
                            includeAnswers ? ' — نموذج الإجابة' : ''
                          }`,
                          bold: true,
                          size: 26,
                          color: '0A192F',
                        }),
                      ],
                    }),
                    new Paragraph({
                      bidirectional: true,
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: `المادة: ${exam.subject}   |   الصف: ${exam.grade} (${exam.system})   |   الزمن: ${exam.durationMinutes} دقيقة   |   الدرجة: ${exam.totalMarks}`,
                          size: 20,
                          color: '334155',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );

      if (!includeAnswers && showStudentBox) {
        children.push(
          new Paragraph({
            bidirectional: true,
            spacing: { before: 160, after: 120 },
            children: [
              new TextRun({
                text: 'اسم الطالب: .........................................................    المجموعة: .........................    الدرجة: ....... / ' + exam.totalMarks,
                bold: true,
                size: 20,
              }),
            ],
          })
        );
      }

      if (exam.instructions) {
        children.push(
          new Paragraph({
            bidirectional: true,
            spacing: { before: 80, after: 140 },
            children: [
              new TextRun({ text: 'تعليمات الامتحان: ', bold: true, size: 20, color: '0A192F' }),
              new TextRun({ text: exam.instructions, size: 20, color: '475569' }),
            ],
          })
        );
      }

      exam.questions.forEach((q, idx) => {
        children.push(
          new Paragraph({
            bidirectional: true,
            keepNext: true,
            keepLines: true,
            spacing: { before: qSpacingTwips, after: 60 },
            children: [
              new TextRun({
                text: `س${idx + 1} (${q.points} درجة) [${q.type}]: `,
                bold: true,
                size: qHalfPt,
                color: '0A192F',
              }),
              new TextRun({ text: q.prompt, size: qHalfPt, color: '0F172A' }),
            ],
          })
        );

        if (q.imageDataUrl && /^data:image\/(png|jpeg|jpg|gif|bmp);base64,/.test(q.imageDataUrl)) {
          try {
            const imgMatch = q.imageDataUrl.match(/^data:image\/(png|jpeg|jpg|gif|bmp);base64,(.+)$/);
            if (imgMatch) {
              const rawType = imgMatch[1] === 'jpeg' ? 'jpg' : imgMatch[1];
              const imgBuf = Buffer.from(imgMatch[2], 'base64');
              if (imgBuf.length > 0 && imgBuf.length <= 2_500_000) {
                children.push(
                  new Paragraph({
                    bidirectional: true,
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 60, after: 40 },
                    children: [
                      new ImageRun({
                        type: rawType as 'png' | 'jpg' | 'gif' | 'bmp',
                        data: imgBuf,
                        transformation: { width: 320, height: 210 },
                      }),
                    ],
                  })
                );
              }
            }
          } catch {
            // Keep export resilient if image bytes are malformed
          }
        }
        if (q.imageCaption) {
          children.push(
            new Paragraph({
              bidirectional: true,
              alignment: AlignmentType.CENTER,
              spacing: { after: 60 },
              children: [
                new TextRun({
                  text: `(${q.imageCaption})`,
                  italics: true,
                  size: Math.max(16, optHalfPt - 2),
                  color: '475569',
                }),
              ],
            })
          );
        }

        if (q.options && q.options.length > 0) {
          q.options.forEach((opt, optIdx) => {
            const letter = ['أ', 'ب', 'ج', 'د', 'هـ'][optIdx] || String(optIdx + 1);
            children.push(
              new Paragraph({
                bidirectional: true,
                keepLines: true,
                spacing: { before: 25, after: 25 },
                indent: { right: 360 },
                children: [new TextRun({ text: `${letter}) ${opt}`, size: optHalfPt, color: '1E293B' })],
              })
            );
          });
        } else if (!includeAnswers) {
          children.push(
            new Paragraph({
              bidirectional: true,
              spacing: { before: 70, after: 120 },
              children: [
                new TextRun({
                  text: 'الإجابة: ........................................................................................................................',
                  size: optHalfPt,
                  color: '94A3B8',
                }),
              ],
            })
          );
        }

        if (includeAnswers) {
          children.push(
            new Paragraph({
              bidirectional: true,
              spacing: { before: 60, after: 80 },
              indent: { right: 240 },
              children: [
                new TextRun({ text: 'الإجابة النموذجية: ', bold: true, size: optHalfPt, color: '15803D' }),
                new TextRun({ text: q.correctAnswer || '—', bold: true, size: optHalfPt, color: '166534' }),
              ],
            })
          );
          if (q.explanation) {
            children.push(
              new Paragraph({
                bidirectional: true,
                spacing: { after: 80 },
                indent: { right: 240 },
                children: [
                  new TextRun({ text: 'التوضيح: ', bold: true, size: Math.max(16, optHalfPt - 2), color: '475569' }),
                  new TextRun({ text: q.explanation, size: Math.max(16, optHalfPt - 2), color: '64748B' }),
                ],
              })
            );
          }
        }
      });

      if (showBubbleGrid) {
        const objectiveQs = exam.questions
          .map((q, idx) => ({ q, num: idx + 1 }))
          .filter((item) => item.q.options && item.q.options.length > 0);
        if (objectiveQs.length > 0) {
          children.push(
            new Paragraph({
              bidirectional: true,
              spacing: { before: 240, after: 100 },
              children: [
                new TextRun({
                  text: 'ورقة تظليل الإجابات (Bubble Sheet):',
                  bold: true,
                  size: 22,
                  color: '0A192F',
                }),
              ],
            })
          );
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              visuallyRightToLeft: true,
              rows: objectiveQs.map(
                (item) =>
                  new TableRow({
                    children: [
                      new TableCell({
                        children: [
                          new Paragraph({
                            bidirectional: true,
                            children: [new TextRun({ text: `س${item.num}`, bold: true, size: 18 })],
                          }),
                        ],
                      }),
                      ...['أ', 'ب', 'ج', 'د'].map(
                        (letter) =>
                          new TableCell({
                            children: [
                              new Paragraph({
                                alignment: AlignmentType.CENTER,
                                children: [new TextRun({ text: `◯ ${letter}`, size: 18 })],
                              }),
                            ],
                          })
                      ),
                    ],
                  })
              ),
            })
          );
        }
      }

      const compactHeader = new Header({
        children: [
          new Paragraph({
            bidirectional: true,
            alignment: AlignmentType.LEFT,
            children: [
              new TextRun({
                text: `${exam.title} — ${exam.subject} (${exam.grade})`,
                size: 16,
                color: '64748B',
              }),
            ],
          }),
        ],
      });

      const doc = new Document({
        sections: [
          {
            properties: {
              titlePage: logoFirstPageOnly,
              page: {
                size: { width: 11906, height: 16838 }, // A4
                margin: {
                  top: marginTwips,
                  right: marginTwips,
                  bottom: marginTwips,
                  left: marginTwips,
                },
              },
            },
            headers: {
              first: new Header({ children: [] }),
              default: logoFirstPageOnly
                ? compactHeader
                : new Header({
                    children: [
                      new Paragraph({
                        bidirectional: true,
                        alignment: AlignmentType.LEFT,
                        children: [
                          new TextRun({
                            text: `𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 — ${exam.subject} — ${exam.grade}`,
                            size: 16,
                            color: '64748B',
                          }),
                        ],
                      }),
                    ],
                  }),
            },
            footers: {
              default: new Footer({
                children: [
                  new Paragraph({
                    bidirectional: true,
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({ text: 'صفحة ', size: 16, color: '64748B' }),
                      new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }),
                      new TextRun({ text: ' — مع تمنيات الأستاذ أحمد أبو بالتوفيق والتفوق', size: 16, color: '64748B' }),
                    ],
                  }),
                ],
              }),
            },
            children,
          },
        ],
      });

      const buffer = await Packer.toBuffer(doc);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="exam-${includeAnswers ? 'answers' : 'questions'}.docx"`
      );
      res.send(buffer);
    } catch (err) {
      console.error('Word export error:', err);
      res.status(500).json({ error: 'فشل تصدير ملف Word.' });
    }
  });

  // ---------------- Owner-Only Complete Project Source Vault & ZIP Exporter ----------------
  const PROJECT_SOURCE_ROOT = fs.realpathSync(process.cwd());
  const SOURCE_EXCLUDED_DIRS = new Set([
    'node_modules',
    '.git',
    'dist',
    'build',
    'coverage',
    '.next',
    '.aistudio',
    '.cache',
    'tmp',
    '.vscode',
    '.idea',
    '.firebase',
  ]);
  const SOURCE_BINARY_EXTS = new Set([
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.gif',
    '.ico',
    '.woff',
    '.woff2',
    '.ttf',
    '.eot',
    '.pdf',
  ]);

  type SourceFileCategory = 'frontend' | 'services' | 'backend' | 'firebase' | 'config' | 'assets';

  interface CollectedSourceFile {
    path: string;
    name: string;
    directory: string;
    ext: string;
    sizeBytes: number;
    isBinary: boolean;
    category: SourceFileCategory;
    absPath: string;
  }

  function isBlockedSourceName(fileName: string): boolean {
    const lower = fileName.toLowerCase();
    if (lower === '.ds_store' || lower === 'thumbs.db') return true;
    if (lower.endsWith('.log')) return true;
    if (lower === '.env' || (lower.startsWith('.env.') && lower !== '.env.example')) return true;
    if (
      lower.endsWith('.pem') ||
      lower.endsWith('.key') ||
      lower.endsWith('.p12') ||
      lower.endsWith('.pfx') ||
      lower.endsWith('.crt') ||
      lower.endsWith('.secret')
    ) {
      return true;
    }
    if (
      lower.includes('serviceaccount') ||
      lower.includes('service-account') ||
      lower.includes('credentials') ||
      lower.includes('private-key')
    ) {
      return true;
    }
    return false;
  }

  function categorizeSourceFile(relPath: string, ext: string): SourceFileCategory {
    if (
      relPath.startsWith('public/') ||
      relPath.startsWith('src/assets/') ||
      SOURCE_BINARY_EXTS.has(ext)
    ) {
      return 'assets';
    }
    if (
      relPath.includes('firebase') ||
      relPath === 'firestore.rules' ||
      relPath === 'security_spec.md'
    ) {
      return 'firebase';
    }
    if (relPath === 'server.ts') {
      return 'backend';
    }
    if (relPath.startsWith('src/services/') || relPath.startsWith('src/lib/') || relPath.startsWith('src/hooks/')) {
      return 'services';
    }
    if (relPath.startsWith('src/')) {
      return 'frontend';
    }
    return 'config';
  }

  function collectProjectSourceFiles(
    dirAbs: string = PROJECT_SOURCE_ROOT,
    relBase = '',
    out: CollectedSourceFile[] = []
  ): CollectedSourceFile[] {
    const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const name = entry.name;
      const nextRel = relBase ? `${relBase}/${name}` : name;
      const nextAbs = path.join(dirAbs, name);

      if (entry.isDirectory()) {
        if (SOURCE_EXCLUDED_DIRS.has(name) || name.startsWith('.git')) continue;
        collectProjectSourceFiles(nextAbs, nextRel, out);
        continue;
      }

      if (!entry.isFile()) continue;
      if (isBlockedSourceName(name)) continue;

      const stat = fs.statSync(nextAbs);
      if (stat.size > 25 * 1024 * 1024) continue;
      const ext = path.extname(name).toLowerCase();
      const directory = relBase || '.';
      out.push({
        path: nextRel,
        name,
        directory,
        ext,
        sizeBytes: stat.size,
        isBinary: SOURCE_BINARY_EXTS.has(ext),
        category: categorizeSourceFile(nextRel, ext),
        absPath: nextAbs,
      });
    }

    if (relBase === '') {
      out.sort((a, b) => a.path.localeCompare(b.path));
    }
    return out;
  }

  function resolveSafeProjectFile(rawRelPath: string): { safeRel: string; absPath: string } | null {
    if (typeof rawRelPath !== 'string' || !rawRelPath.trim() || rawRelPath.includes('\0')) {
      return null;
    }
    const normalized = rawRelPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (!normalized || normalized.split('/').some((seg) => seg === '..' || seg === '.')) {
      return null;
    }
    const segments = normalized.split('/');
    if (segments.some((seg) => SOURCE_EXCLUDED_DIRS.has(seg) || isBlockedSourceName(seg))) {
      return null;
    }
    const resolved = path.resolve(PROJECT_SOURCE_ROOT, normalized);
    if (!resolved.startsWith(PROJECT_SOURCE_ROOT + path.sep)) {
      return null;
    }
    if (!fs.existsSync(resolved)) return null;
    const realResolved = fs.realpathSync(resolved);
    if (!realResolved.startsWith(PROJECT_SOURCE_ROOT + path.sep)) {
      return null;
    }
    const stat = fs.statSync(realResolved);
    if (!stat.isFile()) return null;
    return { safeRel: normalized, absPath: realResolved };
  }

  function buildPlatformRunGuideMarkdown(fileCount: number): string {
    return `# منصة الأستاذ أحمد أبو التعليمية والإدارية — دليل التشغيل الكامل

هذه الحزمة تحتوي على **الكود المصدري الكامل للمنصة (${fileCount} ملفاً)** شاملاً جميع الإضافات والواجهات والخدمات:
- الواجهة الأمامية الكاملة (React 19 + TypeScript + Tailwind CSS v4 + PWA)
- الخادم الخلفي (\`server.ts\`) مع نقاط نهاية الذكاء الاصطناعي، OCR، تصدير Word، التصحيح المشفّر، وساحة التحدي المباشر (WebSocket)
- إعدادات Firebase Firestore ومخطط البيانات وقواعد الأمان (\`firestore.rules\` و \`firebase-blueprint.json\` و \`firebase-applet-config.json\`)
- الأصول والصور والأيقونات الكاملة (\`src/assets/\` و \`public/\`)

## خطوات التشغيل على أي جهاز أو خادم آخر

1. **تثبيت Node.js** (الإصدار 20 أو أحدث).
2. **تثبيت الحزم والاعتماديات:**
   \`\`\`bash
   npm install
   \`\`\`
3. **إعداد متغيرات البيئة (ملف \`.env\`):**
   انسخ ملف \`.env.example\` إلى ملف جديد باسم \`.env\` وأضف القيم التالية:
   \`\`\`env
   GEMINI_API_KEY="ضع_مفتاح_جيميني_هنا"
   EXAM_SEAL_SECRET="اكتب_عبارة_سرية_طويلة_لتشفير_الامتحانات"
   \`\`\`
   *(ملاحظة أمنية: هذا الملف مستثنى من حزمة ZIP تلقائياً للحفاظ على سرية مفاتيحك؛ أنشئه يدوياً في بيئة الاستضافة الجديدة فقط).*

4. **التشغيل في وضع التطوير:**
   \`\`\`bash
   npm run dev
   \`\`\`
   سيعمل الموقع والخادم معاً على المنفذ \`3000\` (\`http://localhost:3000\`).

5. **البناء والتشغيل في وضع الإنتاج (Production / VPS / Render / Railway):**
   \`\`\`bash
   npm run build
   NODE_ENV=production npm start
   \`\`\`

6. **نشر قواعد أمان Firebase (عند الحاجة):**
   \`\`\`bash
   firebase deploy --only firestore:rules
   \`\`\`
`;
  }

  app.get('/api/project-source/tree', verifyFirebaseBearer, (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser?.isOwner) {
      res.status(403).json({ error: 'استعراض وتنزيل الأكواد المصدرية مخصص لمالك المنصة فقط.' });
      return;
    }
    try {
      const files = collectProjectSourceFiles();
      const totalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
      const countsByCategory: Record<SourceFileCategory, number> = {
        frontend: 0,
        services: 0,
        backend: 0,
        firebase: 0,
        config: 0,
        assets: 0,
      };
      for (const f of files) {
        countsByCategory[f.category] += 1;
      }
      res.json({
        projectName: 'mr-ahmed-aboo-platform',
        generatedAt: new Date().toISOString(),
        totalFiles: files.length,
        totalBytes,
        countsByCategory,
        files: files.map(({ absPath: _abs, ...rest }) => rest),
      });
    } catch (err) {
      console.error('Source tree error:', err);
      res.status(500).json({ error: 'تعذر قراءة قائمة ملفات المشروع.' });
    }
  });

  app.get('/api/project-source/file', verifyFirebaseBearer, (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser?.isOwner) {
      res.status(403).json({ error: 'استعراض الأكواد المصدرية مخصص لمالك المنصة فقط.' });
      return;
    }
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    const resolved = resolveSafeProjectFile(rawPath);
    if (!resolved) {
      res.status(400).json({ error: 'المسار المطلوب غير صالح أو محظور لأسباب أمنية.' });
      return;
    }
    try {
      const stat = fs.statSync(resolved.absPath);
      const ext = path.extname(resolved.safeRel).toLowerCase();
      const isBinary = SOURCE_BINARY_EXTS.has(ext);
      if (isBinary) {
        let previewDataUrl: string | undefined;
        const imageMimeMap: Record<string, string> = {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.gif': 'image/gif',
          '.ico': 'image/x-icon',
        };
        const mime = imageMimeMap[ext];
        if (mime && stat.size <= 512 * 1024) {
          const b64 = fs.readFileSync(resolved.absPath).toString('base64');
          previewDataUrl = `data:${mime};base64,${b64}`;
        }
        res.json({
          path: resolved.safeRel,
          isBinary: true,
          sizeBytes: stat.size,
          lineCount: 0,
          content: '',
          previewDataUrl,
        });
        return;
      }
      if (stat.size > 2 * 1024 * 1024) {
        res.status(413).json({ error: 'حجم الملف كبير للعرض المباشر؛ يمكنك تنزيله ضمن حزمة ZIP الكاملة.' });
        return;
      }
      const content = fs.readFileSync(resolved.absPath, 'utf8');
      res.json({
        path: resolved.safeRel,
        isBinary: false,
        sizeBytes: stat.size,
        lineCount: content.split('\n').length,
        content,
      });
    } catch (err) {
      console.error('Source file read error:', err);
      res.status(500).json({ error: 'تعذر قراءة محتوى الملف.' });
    }
  });

  async function handleZipArchiveDownload(
    req: AuthenticatedRequest,
    res: Response,
    scope: string,
    selectedPaths?: string[]
  ) {
    if (!req.authUser?.isOwner) {
      res.status(403).json({ error: 'تصدير حزمة الأكواد الكاملة مخصص لمالك المنصة فقط.' });
      return;
    }
    try {
      const allFiles = collectProjectSourceFiles();
      let targetFiles = allFiles;

      if (scope === 'selected' && Array.isArray(selectedPaths) && selectedPaths.length > 0) {
        const selectedSet = new Set(selectedPaths.map((p) => String(p).replace(/\\/g, '/').replace(/^\/+/, '')));
        targetFiles = allFiles.filter((f) => selectedSet.has(f.path));
      } else if (scope === 'frontend') {
        targetFiles = allFiles.filter(
          (f) => f.path.startsWith('src/') || f.path === 'index.html' || f.path === 'package.json'
        );
      } else if (scope === 'backend') {
        targetFiles = allFiles.filter(
          (f) =>
            f.category === 'backend' ||
            f.category === 'firebase' ||
            f.category === 'config'
        );
      } else if (scope === 'code_only') {
        targetFiles = allFiles.filter((f) => !f.isBinary);
      }

      if (targetFiles.length === 0) {
        res.status(400).json({ error: 'لا توجد ملفات مطابقة لنطاق التصدير المحدد.' });
        return;
      }

      const zip = new JSZip();
      const rootFolderName = 'mr-ahmed-aboo-platform';
      const rootFolder = zip.folder(rootFolderName) || zip;

      for (const f of targetFiles) {
        const safe = resolveSafeProjectFile(f.path);
        if (!safe) continue;
        const data = fs.readFileSync(safe.absPath);
        rootFolder.file(safe.safeRel, data, { binary: f.isBinary });
      }

      rootFolder.file('PLATFORM_RUN_GUIDE.md', buildPlatformRunGuideMarkdown(targetFiles.length));
      rootFolder.file(
        'PLATFORM_MODULES_MANIFEST.json',
        JSON.stringify(
          {
            projectName: 'mr-ahmed-aboo-platform',
            exportedAt: new Date().toISOString(),
            scope,
            totalFiles: targetFiles.length,
            includedModules: [
              'Student & Group Management + QR Attendance + Smart Payments',
              'Smart Curriculum Library + AI Auto-Classification & Lesson Splitting',
              'AI Exam Factory + Sealed Keys + Live Timed Exam Runner + Word (.docx) Export',
              'Educational Diploma Hub + Custom Diploma Departments + Timed Bubble Sheet + Mistakes Bank',
              'Live Classroom Quiz Arena (WebSocket) + Interactive Activities + Excellence Store',
              'Firestore Persistent Platform Invite Links + Student/Parent Isolated Portals',
              'Offline IndexedDB Snapshot Cache + PWA + Complete Project Source Vault ZIP',
            ],
            files: targetFiles.map((f) => ({
              path: f.path,
              category: f.category,
              sizeBytes: f.sizeBytes,
            })),
          },
          null,
          2
        )
      );

      const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      const dateTag = new Date().toISOString().slice(0, 10);
      const scopeSuffix =
        scope === 'all'
          ? 'full-source'
          : scope === 'selected'
          ? 'selected'
          : scope.replace(/[^a-z0-9_-]/gi, '');

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="mr-ahmed-aboo-platform-${scopeSuffix}-${dateTag}.zip"`
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.send(zipBuffer);
    } catch (err) {
      console.error('Project ZIP export error:', err);
      res.status(500).json({ error: 'تعذر إنشاء ملف ZIP للمشروع.' });
    }
  }

  app.get('/api/project-source/download-zip', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'all';
    await handleZipArchiveDownload(req, res, scope);
  });

  app.post('/api/project-source/download-zip', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body || {}) as { scope?: string; paths?: string[] };
    const scope = typeof body.scope === 'string' ? body.scope : 'all';
    await handleZipArchiveDownload(req, res, scope, Array.isArray(body.paths) ? body.paths : undefined);
  });

  // WhatsApp Cloud API status & dispatch (honest fallback to wa.me when env vars are unset)
  app.get('/api/whatsapp/status', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '') || '';
    const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
    const dipCtx = isTeacher ? null : await getDiplomaMemberContextViaFirestore(token, req.authUser!);
    if (!isTeacher && !(dipCtx?.allowed && dipCtx.role !== 'member')) {
      res.status(403).json({ error: 'صلاحية الإرسال متاحة للمالك والمساعدين وأدمن الدبلومة فقط.' });
      return;
    }
    const configured = Boolean(
      process.env.WHATSAPP_CLOUD_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
    );
    res.json({
      configured,
      mode: configured ? 'cloud_api' : 'wa_me_fallback',
    });
  });

  app.post('/api/whatsapp/send', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '') || '';
    const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
    const dipCtx = isTeacher ? null : await getDiplomaMemberContextViaFirestore(token, req.authUser!);
    const canDipSend = Boolean(
      dipCtx?.allowed &&
      dipCtx.role !== 'member' &&
      (dipCtx.adminPermissions.includes('students_manage') || dipCtx.adminPermissions.includes('notices'))
    );
    if (!isTeacher && !canDipSend) {
      res.status(403).json({ error: 'غير مصرح بإرسال رسائل واتساب من هذا الحساب.' });
      return;
    }

    const body = (req.body || {}) as { toPhone?: string; text?: string };
    const rawDigits = String(body.toPhone || '').replace(/\D+/g, '');
    let internationalDigits = rawDigits;
    if (rawDigits.length === 11 && rawDigits.startsWith('01')) {
      internationalDigits = `2${rawDigits}`;
    } else if (rawDigits.length === 10 && rawDigits.startsWith('1')) {
      internationalDigits = `20${rawDigits}`;
    } else if (rawDigits.startsWith('00')) {
      internationalDigits = rawDigits.slice(2);
    }
    if (internationalDigits.length < 10 || internationalDigits.length > 15) {
      res.status(400).json({ error: 'رقم الهاتف الدولي غير صالح لإرسال رسالة واتساب.' });
      return;
    }

    const messageText = String(body.text || '').trim().slice(0, 4000);
    if (!messageText) {
      res.status(400).json({ error: 'نص الرسالة مطلوب.' });
      return;
    }

    const waToken = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
    const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    if (!waToken || !waPhoneId) {
      res.json({
        ok: false,
        configured: false,
        mode: 'wa_me_fallback',
        message: 'لم يتم ضبط مفاتيح WhatsApp Cloud API على الخادم — يرجى الإرسال عبر رابط المحادثة المباشر wa.me.',
      });
      return;
    }

    try {
      const apiResp = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(waPhoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: internationalDigits,
            type: 'text',
            text: { body: messageText },
          }),
        }
      );
      const apiJson = (await apiResp.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (!apiResp.ok) {
        res.status(502).json({
          ok: false,
          configured: true,
          mode: 'cloud_api',
          error: apiJson?.error?.message || 'رفض مزود Meta WhatsApp Cloud API الطلب.',
        });
        return;
      }
      res.json({
        ok: true,
        configured: true,
        mode: 'cloud_api',
        providerMessageId: apiJson?.messages?.[0]?.id || '',
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        configured: true,
        mode: 'cloud_api',
        error: err instanceof Error ? err.message : 'تعذر الاتصال بخدمة WhatsApp Cloud API.',
      });
    }
  });

  // ============================================================================
  // Smart Curriculum Hub + Design Catalog Unified Endpoints
  // ============================================================================

  const isPrivateOrReservedIp = (ipRaw: string): boolean => {
    const ip = ipRaw.trim().toLowerCase();
    if (!ip) return true;
    const cleaned = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
    if (net.isIPv4(cleaned)) {
      const parts = cleaned.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a >= 224) return true;
      return false;
    }
    if (net.isIPv6(cleaned)) {
      if (cleaned === '::' || cleaned === '::1') return true;
      if (cleaned.startsWith('fc') || cleaned.startsWith('fd') || cleaned.startsWith('fe80')) return true;
      return false;
    }
    return true;
  };

  const validateExternalHttpUrl = async (rawUrl: string): Promise<{ ok: true; url: URL } | { ok: false; reason: string }> => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      return { ok: false, reason: 'رابط غير صالح.' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, reason: 'يُسمح فقط بروابط HTTP/HTTPS الرسمية.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost') ||
      host === 'metadata.google.internal'
    ) {
      return { ok: false, reason: 'تم حظر النطاق الداخلي لأسباب أمنية.' };
    }
    if (net.isIP(host)) {
      if (isPrivateOrReservedIp(host)) {
        return { ok: false, reason: 'تم حظر عنوان IP داخلي أو محجوز.' };
      }
      return { ok: true, url: parsed };
    }
    try {
      const resolved = await dns.lookup(host, { all: true });
      if (!resolved || resolved.length === 0) {
        return { ok: false, reason: 'تعذر الوصول إلى عنوان الخادم (DNS).' };
      }
      if (resolved.some((r) => isPrivateOrReservedIp(r.address))) {
        return { ok: false, reason: 'النطاق يشير إلى عنوان شبكة داخلية محظور.' };
      }
    } catch {
      return { ok: false, reason: 'تعذر حل اسم النطاق الخاص بالرابط.' };
    }
    return { ok: true, url: parsed };
  };

  const classifyEducationalDomain = (domain: string): {
    tier: 'official_moe' | 'official_azhar' | 'trusted_edu';
    reliabilityScore: number;
  } => {
    const d = domain.toLowerCase();
    if (d === 'moe.gov.eg' || d.endsWith('.moe.gov.eg')) {
      return { tier: 'official_moe', reliabilityScore: 96 };
    }
    if (d === 'azhar.eg' || d.endsWith('.azhar.eg')) {
      return { tier: 'official_azhar', reliabilityScore: 95 };
    }
    if (d.endsWith('.gov.eg') || d.endsWith('.edu.eg')) {
      return { tier: 'trusted_edu', reliabilityScore: 88 };
    }
    return { tier: 'trusted_edu', reliabilityScore: 70 };
  };

  async function safeFetchOfficialCurriculumSource(rawUrl: string): Promise<{
    ok: boolean;
    url: string;
    domain: string;
    tier: 'official_moe' | 'official_azhar' | 'trusted_edu';
    reliabilityScore: number;
    fileType: 'pdf' | 'html' | 'docx' | 'text';
    extractedText: string;
    excerpt: string;
    checksum: string;
    status: 'extracted' | 'missing' | 'failed';
    missingReason?: string;
  }> {
    let currentUrl = rawUrl.trim();
    const initialCheck = await validateExternalHttpUrl(currentUrl);
    if (!initialCheck.ok) {
      return {
        ok: false,
        url: currentUrl,
        domain: '',
        tier: 'trusted_edu',
        reliabilityScore: 0,
        fileType: 'html',
        extractedText: '',
        excerpt: '',
        checksum: '',
        status: 'failed',
        missingReason: initialCheck.reason,
      };
    }

    const domain = initialCheck.url.hostname.toLowerCase();
    const { tier, reliabilityScore } = classifyEducationalDomain(domain);

    try {
      let response: globalThis.Response | null = null;
      for (let hop = 0; hop < 4; hop++) {
        const check = await validateExternalHttpUrl(currentUrl);
        if (!check.ok) {
          return {
            ok: false,
            url: currentUrl,
            domain,
            tier,
            reliabilityScore,
            fileType: 'html',
            extractedText: '',
            excerpt: '',
            checksum: '',
            status: 'failed',
            missingReason: check.reason,
          };
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        try {
          response = await fetch(check.url.toString(), {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': 'MR-Ahmed-Aboo-Curriculum-Bot/1.0 (+https://moe.gov.eg)',
              Accept: 'application/pdf,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain;q=0.9,*/*;q=0.5',
            },
          });
        } finally {
          clearTimeout(timer);
        }

        if (response.status >= 300 && response.status < 400) {
          const loc = response.headers.get('location');
          if (!loc) break;
          currentUrl = new URL(loc, check.url).toString();
          continue;
        }
        break;
      }

      if (!response || !response.ok) {
        return {
          ok: false,
          url: currentUrl,
          domain,
          tier,
          reliabilityScore,
          fileType: currentUrl.toLowerCase().includes('.pdf') ? 'pdf' : 'html',
          extractedText: '',
          excerpt: '',
          checksum: '',
          status: 'missing',
          missingReason: response
            ? `تعذر تحميل الملف من المصدر (رمز HTTP ${response.status}).`
            : 'تعذر الوصول إلى الرابط الرسمي.',
        };
      }

      const contentLength = Number(response.headers.get('content-length') || 0);
      if (contentLength > 10 * 1024 * 1024) {
        return {
          ok: false,
          url: currentUrl,
          domain,
          tier,
          reliabilityScore,
          fileType: 'pdf',
          extractedText: '',
          excerpt: '',
          checksum: '',
          status: 'failed',
          missingReason: 'حجم الملف الرسمي يتجاوز 10 ميجابايت — يرجى رفعه يدوياً.',
        };
      }

      const arrayBuf = await response.arrayBuffer();
      if (arrayBuf.byteLength > 10 * 1024 * 1024) {
        return {
          ok: false,
          url: currentUrl,
          domain,
          tier,
          reliabilityScore,
          fileType: 'pdf',
          extractedText: '',
          excerpt: '',
          checksum: '',
          status: 'failed',
          missingReason: 'حجم الملف المستلم تجاوز الحد الأقصى (10 ميجابايت).',
        };
      }

      const buf = Buffer.from(arrayBuf);
      const checksum = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
      const ctype = (response.headers.get('content-type') || '').toLowerCase();
      const lowerUrl = currentUrl.toLowerCase();

      let fileType: 'pdf' | 'html' | 'docx' | 'text' = 'html';
      let extractedText = '';

      if (
        ctype.includes('pdf') ||
        lowerUrl.endsWith('.pdf') ||
        buf.subarray(0, Math.min(buf.length, 4096)).indexOf(Buffer.from('%PDF-')) !== -1
      ) {
        fileType = 'pdf';
        try {
          extractedText = await extractPdfBufferWithPdfParse(buf);
        } catch {
          extractedText = '';
        }
      } else if (ctype.includes('wordprocessingml') || lowerUrl.endsWith('.docx')) {
        fileType = 'docx';
        try {
          const mammoth = (await import('mammoth')).default;
          const result = await mammoth.extractRawText({ buffer: buf });
          extractedText = (result.value || '').trim();
        } catch {
          extractedText = '';
        }
      } else if (ctype.includes('text/plain')) {
        fileType = 'text';
        extractedText = decodeTextBuffer(buf).trim();
      } else {
        fileType = 'html';
        const rawHtml = decodeTextBuffer(buf);
        const strippedBody = rawHtml
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
          .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
        extractedText = extractRtfOrHtmlText(strippedBody, '.html');
      }

      const cleanText = extractedText.replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 60000);
      if (cleanText.length < 30) {
        return {
          ok: false,
          url: currentUrl,
          domain,
          tier,
          reliabilityScore,
          fileType,
          extractedText: '',
          excerpt: '',
          checksum,
          status: 'missing',
          missingReason:
            fileType === 'pdf'
              ? 'ملف PDF ممسوح ضوئياً أو فارغ من النص القابل للاستخراج — يرجى المراجعة أو الرفع اليدوي.'
              : 'لم يتم العثور على محتوى نصي كافٍ في الرابط.',
        };
      }

      return {
        ok: true,
        url: currentUrl,
        domain,
        tier,
        reliabilityScore,
        fileType,
        extractedText: cleanText,
        excerpt: cleanText.slice(0, 600),
        checksum,
        status: 'extracted',
      };
    } catch (err) {
      return {
        ok: false,
        url: currentUrl,
        domain,
        tier,
        reliabilityScore,
        fileType: currentUrl.toLowerCase().includes('.pdf') ? 'pdf' : 'html',
        extractedText: '',
        excerpt: '',
        checksum: '',
        status: 'missing',
        missingReason: err instanceof Error ? `تعذر جلب الملف: ${err.message}` : 'تعذر الاتصال بالمصدر الرسمي.',
      };
    }
  }

  const computeCurriculumDiffSummary = (
    oldText: string,
    oldConcepts: string[],
    newText: string,
    newConcepts: string[],
    prevVersion: number
  ) => {
    const normA = normalizeArabicText(oldText || '');
    const normB = normalizeArabicText(newText || '');
    const setA = new Set(normA.split(' ').filter((w) => w.length > 2));
    const setB = new Set(normB.split(' ').filter((w) => w.length > 2));
    let inter = 0;
    for (const w of setA) {
      if (setB.has(w)) inter++;
    }
    const union = setA.size + setB.size - inter;
    const textSimilarityPct = union > 0 ? Math.round((inter / union) * 100) : normA === normB ? 100 : 0;

    const normOldConcepts = new Set(oldConcepts.map((c) => normalizeArabicText(c)));
    const normNewConcepts = new Set(newConcepts.map((c) => normalizeArabicText(c)));
    const addedConcepts = newConcepts.filter((c) => !normOldConcepts.has(normalizeArabicText(c)));
    const removedConcepts = oldConcepts.filter((c) => !normNewConcepts.has(normalizeArabicText(c)));

    const changedFields: string[] = [];
    if (textSimilarityPct < 92) changedFields.push('النص المستخرج');
    if (addedConcepts.length > 0 || removedConcepts.length > 0) changedFields.push('المفاهيم والمصطلحات');

    const hasChanges = changedFields.length > 0;
    const summary = hasChanges
      ? `تم رصد فروقات عن الإصدار المعتمد v${prevVersion} (تشابه النص ${textSimilarityPct}%، مفاهيم مضافة: ${addedConcepts.length}، مفاهيم محذوفة: ${removedConcepts.length}).`
      : `متطابق بنسبة ${textSimilarityPct}% مع الإصدار المعتمد v${prevVersion}.`;

    return {
      previousVersionNumber: prevVersion,
      hasChanges,
      addedConcepts: addedConcepts.slice(0, 12),
      removedConcepts: removedConcepts.slice(0, 12),
      changedFields,
      textSimilarityPct,
      summary,
    };
  };

  // Fetch & Extract Official Curriculum File/URL or Uploaded Document
  app.post(
    '/api/curriculum/fetch-source',
    verifyFirebaseBearer,
    rateLimitApi('curriculum_fetch', 30, 60_000),
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      if (req.is('multipart/form-data')) {
        upload.single('file')(req, res, (err) => {
          if (err) {
            handleMulterUploadError(err, res);
            return;
          }
          next();
        });
        return;
      }
      next();
    },
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!, [
          'library',
          'exams',
          'settings',
        ]);
        if (!isTeacher) {
          res.status(403).json({ error: 'إدارة مصادر المناهج مقتصرة على المعلم والمساعدين المصرح لهم.' });
          return;
        }

        if (req.file) {
          const extracted = await extractDocumentTextFromUpload(req.file);
          const checksum = crypto.createHash('sha256').update(req.file.buffer).digest('hex').slice(0, 16);
          const ext = path.extname((req.file.originalname || '').trim()).toLowerCase();
          const hasPdfSig =
            req.file.buffer.subarray(0, Math.min(req.file.buffer.length, 4096)).indexOf(Buffer.from('%PDF-')) !== -1;
          const fileType =
            ext === '.pdf' || hasPdfSig || (req.file.mimetype || '').toLowerCase().includes('pdf')
              ? 'pdf'
              : ext === '.docx'
              ? 'docx'
              : 'manual';
          res.json({
            ok: Boolean(extracted.extractedText),
            url: '',
            domain: 'manual_upload',
            tier: 'manual_upload',
            reliabilityScore: 100,
            fileType,
            checksum,
            extractedText: extracted.extractedText,
            excerpt: extracted.extractedText.slice(0, 600),
            status: extracted.extractedText ? 'extracted' : 'missing',
            missingReason: extracted.warning || (!extracted.extractedText ? 'تعذر استخراج نص من الملف المرفوع.' : undefined),
          });
          return;
        }

        const { url } = (req.body || {}) as { url?: string };
        if (!url || !url.trim()) {
          res.status(400).json({ error: 'يرجى إدخال رابط المصدر أو إرفاق ملف.' });
          return;
        }

        const result = await safeFetchOfficialCurriculumSource(url.trim());
        res.json(result);
      } catch (err) {
        sendAiRouteError(res, err, 'تعذر جلب المصدر التعليمي');
      }
    }
  );

  // Discover & Verify Official Curriculum Updates (Google Search Grounding + SSRF-safe Source Fetch + Diff vs Approved)
  app.post(
    '/api/curriculum/discover-updates',
    verifyFirebaseBearer,
    rateLimitApi('curriculum_discover', 12, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!, [
          'library',
          'exams',
          'settings',
        ]);
        if (!isTeacher) {
          res.status(403).json({ error: 'تحديث المناهج الدراسية مقتصر على المعلم والمساعدين المصرح لهم.' });
          return;
        }

        const defaultAcademicYear = getRealtimeDateContext().academicYearNow;
        const {
          academicYear = defaultAcademicYear,
          educationSystem = 'التعليم العام',
          branch = 'عام',
          stage = 'المرحلة الإعدادية',
          grade = 'الصف الأول الإعدادي',
          term = 'الترم الأول',
          subject = 'الدراسات الاجتماعية',
          customSearchHints = '',
          customUrls = [],
          existingEntries = [],
        } = (req.body || {}) as {
          academicYear?: string;
          educationSystem?: string;
          branch?: string;
          stage?: string;
          grade?: string;
          term?: string;
          subject?: string;
          customSearchHints?: string;
          customUrls?: string[];
          existingEntries?: Array<{
            id: string;
            unit: string;
            lesson: string;
            lessonOrder?: number;
            summary?: string;
            keyConcepts?: string[];
            extractedText?: string;
            approvedForOutputs?: boolean;
            activeVersionNumber?: number;
          }>;
        };

        const ai = getGeminiClient();
        const isAzhar = educationSystem.includes('الأزهر');
        const priorityDomains = isAzhar
          ? 'azhar.eg وموقع قطاع المعاهد الأزهرية الرسمي'
          : 'moe.gov.eg و elearning.moe.gov.eg و ellibrary.moe.gov.eg والمكتبة الإلكترونية لوزارة التربية والتعليم المصرية';

        // 1. Grounded Official Web Search via Gemini Google Search tool
        const searchPrompt = `أنت باحث مناهج رسمي للأستاذ "MR. Ahmed Aboo".
ابحث بدقة وموثوقية تامة عن خريطة الدروس والوحدات الرسمية والمحتوى المعتمد من المصادر الرسمية فقط:
- العام الدراسي: ${academicYear}
- النظام التعليمي (مفصول تماماً): ${educationSystem}
- الشعبة/التخصص: ${branch}
- المرحلة والصف: ${stage} — ${grade}
- الفصل الدراسي: ${term}
- المادة الدراسية: ${subject}
${customSearchHints ? `- توجيه بحث إضافي من المعلم: ${customSearchHints}` : ''}

تعليمات صارمة للموثوقية:
1. أعطِ الأولوية القصوى لروابط ${priorityDomains}.
2. التزم بالنظام التعليمي "${educationSystem}" فقط ولا تخلطه بأي نظام آخر.
3. إذا لم تتوفر ملفات أو تفاصيل رسمية موثوقة لهذا العام الدراسي (${academicYear}) أو المادة، فاذكر ذلك بوضوح ولا تخترع عناوين دروس غير حقيقية.
4. اذكر أسماء الوحدات والدروس الحقيقية بالترتيب مع أهم المفاهيم والأهداف وملخص كل درس.`;

        const searchOutcome = await searchEducationalContentWithFallback({
          ai,
          searchPrompt,
          fallbackQuery: `منهج ${subject} ${grade} ${educationSystem} ${academicYear} مصر`,
          rawQuery: `منهج ${subject} ${grade} ${term} ${academicYear} ${educationSystem}`,
        });

        const citations = searchOutcome.citations;

        // 2. Attempt SSRF-safe fetching of customUrls + top 2 grounded official URLs
        const urlsToFetch = Array.from(
          new Set([
            ...(Array.isArray(customUrls) ? customUrls : []).filter((u) => typeof u === 'string' && u.trim()),
            ...citations
              .filter((c) => {
                const lower = c.uri.toLowerCase();
                return lower.includes('moe.gov.eg') || lower.includes('azhar.eg') || lower.endsWith('.pdf');
              })
              .slice(0, 2)
              .map((c) => c.uri),
          ])
        ).slice(0, 4);

        const fetchedResults = await Promise.all(
          urlsToFetch.map((u) => safeFetchOfficialCurriculumSource(u))
        );

        const fetchedTextBlock = fetchedResults
          .filter((r) => r.ok && r.extractedText)
          .map((r) => `المصدر (${r.domain} — موثوقية ${r.reliabilityScore}%):\n${r.extractedText.slice(0, 6000)}`)
          .join('\n\n---\n\n');

        // 3. Structure candidate curriculum entries honestly without inventing content
        const structuringPrompt = `حوّل نتائج البحث الرسمية والنصوص المستخرجة أدناه إلى قائمة دروس منظمة بصيغة JSON للمنهج:
- العام الدراسي: ${academicYear} | النظام: ${educationSystem} | الشعبة: ${branch}
- المرحلة: ${stage} | الصف: ${grade} | الترم: ${term} | المادة: ${subject}

تقرير البحث الموثوق:
${searchOutcome.text.slice(0, 12000)}

${fetchedTextBlock ? `نصوص مستخرجة مباشرة من الروابط الرسمية:\n${fetchedTextBlock.slice(0, 12000)}` : 'لم تُسحب ملفات PDF مباشرة في هذه الجلسة.'}

قواعد الإخراج الحاسمة:
- إذا لم تتوفر معلومات كافية أو موثوقة، أرجع lessons فارغة أو عنصراً واحداً بحالة availability = "missing" مع توضيح missingReason.
- لا تخترع دروساً وهمية.
- لكل درس متاح: اكتب unit, unitOrder, lesson, lessonOrder, summary, objectives (3-5 أهداف), keyConcepts (4-8 مفاهيم), contentText (نص الدرس التفصيلي الموثوق), availability ("extracted" | "found_link_only" | "needs_review" | "missing"), missingReason (إن وُجد), sourceTitle, sourceUrl.`;

        const structResp = await generateContentWithSmartFallback(ai, {
          contents: structuringPrompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overallNote: { type: Type.STRING },
                lessons: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      unit: { type: Type.STRING },
                      unitOrder: { type: Type.NUMBER },
                      lesson: { type: Type.STRING },
                      lessonOrder: { type: Type.NUMBER },
                      summary: { type: Type.STRING },
                      objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
                      keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                      contentText: { type: Type.STRING },
                      availability: { type: Type.STRING },
                      missingReason: { type: Type.STRING },
                      sourceTitle: { type: Type.STRING },
                      sourceUrl: { type: Type.STRING },
                    },
                    required: ['unit', 'lesson', 'summary', 'contentText', 'availability'],
                  },
                },
              },
              required: ['overallNote', 'lessons'],
            },
          },
        });

        const parsed = safeParseAiJson<{
          overallNote?: string;
          lessons?: Array<{
            unit?: string;
            unitOrder?: number;
            lesson?: string;
            lessonOrder?: number;
            summary?: string;
            objectives?: string[];
            keyConcepts?: string[];
            contentText?: string;
            availability?: string;
            missingReason?: string;
            sourceTitle?: string;
            sourceUrl?: string;
          }>;
        }>(structResp.text, { overallNote: '', lessons: [] });

        const nowIso = new Date().toISOString();
        let foundCount = 0;
        let missingCount = 0;
        let diffCount = 0;

        const candidates = (parsed.lessons || []).slice(0, 18).map((item, idx) => {
          const unit = String(item.unit || 'الوحدة الأولى').trim();
          const lesson = String(item.lesson || `الدرس ${idx + 1}`).trim();
          const summary = String(item.summary || '').trim();
          const contentText = String(item.contentText || summary || '').trim();
          const objectives = Array.isArray(item.objectives) ? item.objectives.map(String).filter(Boolean) : [];
          const keyConcepts = Array.isArray(item.keyConcepts) ? item.keyConcepts.map(String).filter(Boolean) : [];
          const availability = String(item.availability || 'needs_review');

          const matchedFetched = fetchedResults.find(
            (r) => (item.sourceUrl && r.url === item.sourceUrl) || r.ok
          );
          const candidateUrl = item.sourceUrl || matchedFetched?.url || citations[0]?.uri || '';
          let domain = 'google_search';
          try {
            if (candidateUrl) domain = new URL(candidateUrl).hostname.toLowerCase();
          } catch {
            domain = 'google_search';
          }
          const { tier, reliabilityScore } = classifyEducationalDomain(domain);

          const isMissing = availability === 'missing' || contentText.length < 25;
          const isExtracted = !isMissing && (availability === 'extracted' || Boolean(matchedFetched?.ok));
          if (isMissing) missingCount++;
          else foundCount++;

          const sourceItem = {
            id: `src_${Date.now()}_${idx}`,
            title: String(item.sourceTitle || citations[0]?.title || `مصدر ${subject} — ${educationSystem}`),
            url: candidateUrl,
            domain,
            tier,
            fileType: matchedFetched?.fileType || ('html' as const),
            reliabilityScore: matchedFetched?.reliabilityScore || reliabilityScore,
            fetchedAt: nowIso,
            status: isMissing
              ? ('missing' as const)
              : isExtracted
              ? ('extracted' as const)
              : ('found' as const),
            checksum: matchedFetched?.checksum,
            excerpt: (matchedFetched?.excerpt || contentText).slice(0, 500),
            notes: item.missingReason || undefined,
          };

          const existingMatch = existingEntries.find(
            (e) =>
              normalizeArabicText(e.unit || '') === normalizeArabicText(unit) &&
              normalizeArabicText(e.lesson || '') === normalizeArabicText(lesson)
          );

          if (existingMatch && existingMatch.approvedForOutputs) {
            const diffReport = computeCurriculumDiffSummary(
              existingMatch.extractedText || existingMatch.summary || '',
              existingMatch.keyConcepts || [],
              contentText,
              keyConcepts,
              existingMatch.activeVersionNumber || 1
            );
            if (diffReport.hasChanges) diffCount++;

            return {
              actionType: diffReport.hasChanges ? 'update_diff' : 'unchanged_approved',
              existingEntryId: existingMatch.id,
              academicYear,
              educationSystem,
              branch,
              stage,
              grade,
              term,
              subject,
              unit,
              unitOrder: Number(item.unitOrder) || 1,
              lesson,
              lessonOrder: Number(item.lessonOrder) || idx + 1,
              summary,
              objectives,
              keyConcepts,
              extractedText: contentText,
              sources: [sourceItem],
              status: diffReport.hasChanges
                ? ('توجد اختلافات مع النسخة السابقة' as const)
                : ('معتمد' as const),
              approvalStatus: diffReport.hasChanges ? ('pending_review' as const) : ('approved' as const),
              diffReport,
              missingReason: item.missingReason || undefined,
            };
          }

          return {
            actionType: existingMatch ? 'update_unapproved' : 'new_entry',
            existingEntryId: existingMatch?.id,
            academicYear,
            educationSystem,
            branch,
            stage,
            grade,
            term,
            subject,
            unit,
            unitOrder: Number(item.unitOrder) || 1,
            lesson,
            lessonOrder: Number(item.lessonOrder) || idx + 1,
            summary,
            objectives,
            keyConcepts,
            extractedText: contentText,
            sources: [sourceItem],
            status: isMissing
              ? ('تعذر العثور على الملف' as const)
              : isExtracted
              ? ('تم استخراج النص' as const)
              : ('يحتاج مراجعة' as const),
            approvalStatus: isMissing ? ('needs_revision' as const) : ('pending_review' as const),
            missingReason: isMissing
              ? item.missingReason || 'تعذر العثور على ملف رسمي مستخرج لهذا الدرس — يحتاج مراجعة أو رفع يدوي.'
              : undefined,
          };
        });

        const failedUrls = fetchedResults.filter((r) => !r.ok);
        res.json({
          candidates,
          citations,
          fetchedSources: fetchedResults.map((r) => ({
            url: r.url,
            domain: r.domain,
            status: r.status,
            reliabilityScore: r.reliabilityScore,
            missingReason: r.missingReason,
          })),
          runSummary: {
            academicYear,
            educationSystem,
            stage,
            grade,
            subject,
            foundCount,
            missingCount: missingCount + failedUrls.length,
            diffCount,
            status:
              candidates.length === 0
                ? ('failed' as const)
                : missingCount > 0 || failedUrls.length > 0
                ? ('partial' as const)
                : ('completed' as const),
            notes: parsed.overallNote || `تم فحص ${citations.length} رابطاً واستخراج ${foundCount} درساً للمراجعة.`,
            sourcesChecked: Array.from(
              new Set([...fetchedResults.map((r) => r.domain || r.url), ...citations.map((c) => c.uri)])
            ).slice(0, 30),
          },
        });
      } catch (err) {
        sendAiRouteError(res, err, 'تعذر تحديث المناهج الدراسية');
      }
    }
  );

  // One-Click Stage / Subject Library & Curriculum Auto-Populator (Live Google Search Grounding on Official Egyptian Sources)
  app.post(
    '/api/curriculum/auto-populate-stage',
    verifyFirebaseBearer,
    rateLimitApi('curriculum_autopopulate', 15, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!, [
          'library',
          'exams',
          'settings',
        ]);
        if (!isTeacher) {
          res.status(403).json({
            error: 'تعبئة مكتبات المراحل الدراسية مقتصرة على المعلم والمساعدين المصرح لهم.',
          });
          return;
        }

        const defaultPopulateYear = getRealtimeDateContext().academicYearNow;
        const {
          academicYear = defaultPopulateYear,
          educationSystem = 'التعليم العام',
          branch = 'عام',
          stage = 'المرحلة الإعدادية',
          grade = 'الصف الثاني الإعدادي',
          term = 'الترم الأول',
          subject = 'الدراسات الاجتماعية',
          lessonCount = 4,
          customFocus = '',
        } = (req.body || {}) as {
          academicYear?: string;
          educationSystem?: string;
          branch?: string;
          stage?: string;
          grade?: string;
          term?: string;
          subject?: string;
          lessonCount?: number;
          customFocus?: string;
        };

        const safeCount = Math.min(8, Math.max(2, Number(lessonCount) || 4));
        const ai = getGeminiClientOptional();
        const isAzhar = educationSystem.includes('الأزهر');
        const priorityDomains = isAzhar
          ? 'azhar.eg وموقع قطاع المعاهد الأزهرية الرسمي'
          : 'moe.gov.eg و elearning.moe.gov.eg و ellibrary.moe.gov.eg وبوابة التعليم الإلكتروني لوزارة التربية والتعليم المصرية و ekb.eg';

        // 1. Live Google Search Grounding against official Egyptian portals
        const searchPrompt = `ابحث عبر Google عن المنهج الرسمي المصري الفعلي والمعتمد حالياً في المصادر الرسمية التالية (${priorityDomains}):
- العام الدراسي: ${academicYear}
- النظام التعليمي (مفصول تماماً ولا يُخلط مع أي نظام آخر): ${educationSystem}
- الشعبة/التخصص: ${branch}
- المرحلة والصف: ${stage} — ${grade}
- الفصل الدراسي: ${term}
- المادة الدراسية: ${subject}
${customFocus ? `- تركيز إضافي مطلوب من المعلم: ${customFocus}` : ''}

المطلوب بدقة وموثوقية عالية:
1. استخرج أسماء الوحدات والدروس الحقيقية المقررة رسمياً لهذه المادة وهذا الصف في المنهج المصري (ولا تخترع دروساً عامة غير موجودة في الكتاب الرسمي).
2. اذكر عناوين الدروس الفعلية بالترتيب مع الملخص العلمي الدقيق، الأهداف، والمفاهيم الأساسية كما وردت في المصادر الرسمية.`;

        const searchOutcome = await searchEducationalContentWithFallback({
          ai,
          searchPrompt,
          fallbackQuery: `منهج ${subject} ${grade} ${educationSystem} ${academicYear} مصر`,
          rawQuery: `منهج ${subject} ${grade} ${term} ${academicYear} ${educationSystem}`,
        });

        const citations = searchOutcome.citations;

        // 2. SSRF-safe fetch of up to 2 grounded official URLs if returned
        const officialUrls = Array.from(
          new Set(
            citations
              .filter((c) => {
                const lower = c.uri.toLowerCase();
                return (
                  lower.includes('moe.gov.eg') ||
                  lower.includes('azhar.eg') ||
                  lower.includes('ekb.eg') ||
                  lower.endsWith('.pdf')
                );
              })
              .map((c) => c.uri)
          )
        ).slice(0, 2);

        const fetchedResults =
          officialUrls.length > 0
            ? await Promise.all(officialUrls.map((u) => safeFetchOfficialCurriculumSource(u)))
            : [];

        const fetchedTextBlock = fetchedResults
          .filter((r) => r.ok && r.extractedText)
          .map((r) => `المصدر الرسمي (${r.domain} — موثوقية ${r.reliabilityScore}%):\n${r.extractedText.slice(0, 5000)}`)
          .join('\n\n---\n\n');

        const citationsContext = citations
          .slice(0, 8)
          .map((c, i) => `${i + 1}. ${c.title} => ${c.uri}`)
          .join('\n');

        // 3. Structure grounded JSON strictly from retrieved search results & fetched texts
        const structPrompt = `حوّل نتائج البحث الرسمية التالية إلى قائمة من ${safeCount} دروس معتمدة وموثوقة بالضبط كما هي في المنهج المصري (بدون أي اختراع أو خلط أنظمة):
- العام الدراسي: ${academicYear} | النظام: ${educationSystem} | الشعبة: ${branch}
- المرحلة: ${stage} | الصف: ${grade} | الترم: ${term} | المادة: ${subject}

نتائج البحث:
${searchOutcome.text.slice(0, 12000)}

${citationsContext ? `الروابط المستشهد بها:\n${citationsContext}` : 'لا توجد روابط مباشرة في مخرجات البحث.'}

${fetchedTextBlock ? `نصوص مستخرجة مباشرة من الروابط الرسمية:\n${fetchedTextBlock.slice(0, 10000)}` : ''}

شروط الإخراج لكل درس:
- unit (اسم الوحدة الحقيقي) و unitOrder (رقم الوحدة)
- lesson (عنوان الدرس المعتمد فعلياً في المنهج المصري لهذا الصف والنظام) و lessonOrder
- summary (ملخص علمي دقيق 2-3 جمل)
- objectives (3 أهداف تعليمية محددة)
- keyConcepts (4 إلى 6 مفاهيم ومصطلحات أصلية من الدرس)
- extractedText (شرح منسق ومنظم باللغة العربية الفصحى مقسم إلى: أولاً / ثانياً / ثالثاً + أهم النقاط والأسئلة المتوقعة ليصلح لتوليد بوستر أو امتحان)
- sourceUrl (ضع فقط رابطاً حقيقياً ورد في القائمة أعلاه إن وجد، أو اتركه فارغاً)
- sourceTitle (عنوان المصدر المرتبط به إن وجد)`;

        let parsed: {
          packNote?: string;
          lessons?: Array<{
            unit?: string;
            unitOrder?: number;
            lesson?: string;
            lessonOrder?: number;
            summary?: string;
            objectives?: string[];
            keyConcepts?: string[];
            extractedText?: string;
            sourceUrl?: string;
            sourceTitle?: string;
          }>;
        } = { lessons: [] };

        if (ai) {
          try {
            const resp = await generateContentWithSmartFallback(ai, {
              contents: structPrompt,
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                maxOutputTokens: 8192,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    packNote: { type: Type.STRING },
                    lessons: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          unit: { type: Type.STRING },
                          unitOrder: { type: Type.NUMBER },
                          lesson: { type: Type.STRING },
                          lessonOrder: { type: Type.NUMBER },
                          summary: { type: Type.STRING },
                          objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
                          keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                          extractedText: { type: Type.STRING },
                          sourceUrl: { type: Type.STRING },
                          sourceTitle: { type: Type.STRING },
                        },
                        required: ['unit', 'lesson', 'summary', 'objectives', 'keyConcepts', 'extractedText'],
                      },
                    },
                  },
                  required: ['lessons'],
                },
              },
            });

            parsed = safeParseAiJson<typeof parsed>(resp.text, { lessons: [] });
          } catch (structErr) {
            if (!isQuotaOrRateError(structErr) && !isTransientAiError(structErr)) {
              throw structErr;
            }
          }
        }

        if (!parsed.lessons || parsed.lessons.length === 0) {
          // Deterministic structuring fallback from fetched official text & Wikipedia Arabic extracts
          const rawBlocks = (fetchedTextBlock || searchOutcome.text || '')
            .split(/\n{2,}|(?=###\s)/)
            .map((b) => b.trim())
            .filter((b) => b.length >= 40);
          const fallbackLessons = (rawBlocks.length > 0 ? rawBlocks : [`${subject} — ${grade} (${term})`])
            .slice(0, safeCount)
            .map((blk, i) => {
              const firstLine = blk.split('\n')[0].replace(/^#+\s*/, '').trim().slice(0, 75);
              return {
                unit: 'الوحدة الأولى',
                unitOrder: 1,
                lesson: firstLine || `درس ${subject} (${i + 1})`,
                lessonOrder: i + 1,
                summary: blk.replace(/^#+.*\n?/, '').trim().slice(0, 220) || `محتوى مرجعي لدرس ${subject}`,
                objectives: [`فهم المحاور الرئيسية في ${subject}`, `تطبيق مفاهيم ${grade}`],
                keyConcepts: [subject, grade, term].filter(Boolean),
                extractedText: blk.slice(0, 3500),
                sourceUrl: citations[i]?.uri || citations[0]?.uri || '',
                sourceTitle: citations[i]?.title || citations[0]?.title || '',
              };
            });
          parsed = {
            packNote:
              searchOutcome.fallbackNotice ||
              `تم إنشاء ${fallbackLessons.length} دروس مرجعية من المصادر المتاحة في ظل ضغط الحصة المجانية.`,
            lessons: fallbackLessons,
          };
        }

        const nowIso = new Date().toISOString();
        const validCitationUrls = new Set(citations.map((c) => c.uri));

        const buildGroundedSourcesForLesson = (
          item: { sourceUrl?: string; sourceTitle?: string; summary?: string },
          idx: number
        ) => {
          const requestedUrl = String(item.sourceUrl || '').trim();
          const chosenUri =
            requestedUrl && validCitationUrls.has(requestedUrl)
              ? requestedUrl
              : citations[0]?.uri || '';
          const fetchedMatch = fetchedResults.find((f) => f.ok && f.url === chosenUri);
          if (chosenUri) {
            let domain = '';
            try {
              domain = new URL(chosenUri).hostname.replace(/^www\./, '').toLowerCase();
            } catch {
              domain = 'google.search';
            }
            const tier: 'official_moe' | 'official_azhar' | 'trusted_edu' = domain.includes('azhar.eg')
              ? 'official_azhar'
              : domain.includes('moe.gov.eg')
              ? 'official_moe'
              : 'trusted_edu';
            const reliabilityScore =
              tier === 'official_moe' || tier === 'official_azhar'
                ? fetchedMatch
                  ? 98
                  : 92
                : fetchedMatch
                ? 85
                : 78;
            return [
              {
                id: `gs_src_${Date.now()}_${idx}`,
                title:
                  String(item.sourceTitle || '').trim() ||
                  citations.find((c) => c.uri === chosenUri)?.title ||
                  `نتيجة بحث Google — ${subject}`,
                url: chosenUri,
                domain,
                tier,
                fileType: (fetchedMatch?.fileType || (chosenUri.toLowerCase().endsWith('.pdf') ? 'pdf' : 'html')) as
                  | 'html'
                  | 'pdf',
                reliabilityScore,
                fetchedAt: nowIso,
                status: (fetchedMatch?.ok ? 'extracted' : 'found') as 'extracted' | 'found',
                excerpt: (fetchedMatch?.excerpt || item.summary || '').slice(0, 350),
              },
            ];
          }
          return [];
        };

        const entries = (parsed.lessons || []).slice(0, safeCount).map((item, idx) => {
          const unit = String(item.unit || 'الوحدة الأولى').trim();
          const lesson = String(item.lesson || `الدرس ${idx + 1}`).trim();
          const summary = String(item.summary || '').trim();
          const objectives = Array.isArray(item.objectives)
            ? item.objectives.map(String).filter(Boolean)
            : [];
          const keyConcepts = Array.isArray(item.keyConcepts)
            ? item.keyConcepts.map(String).filter(Boolean)
            : [];
          const extractedText = String(item.extractedText || summary || '').trim();

          return {
            unit,
            unitOrder: Number(item.unitOrder) || 1,
            lesson,
            lessonOrder: Number(item.lessonOrder) || idx + 1,
            summary,
            objectives,
            keyConcepts,
            extractedText,
            academicYear,
            educationSystem,
            branch,
            stage,
            grade,
            term,
            subject,
            sources: buildGroundedSourcesForLesson(item, idx),
          };
        });

        res.json({
          entries,
          lessons: entries,
          citations,
          note:
            parsed.packNote ||
            `تم البحث عبر Google وجلب ${entries.length} دروس موثقة لـ ${grade} — ${subject} (${educationSystem}).`,
        });
      } catch (err) {
        sendAiRouteError(res, err, 'تعذر تعبئة مكتبة المرحلة');
      }
    }
  );


  // Unified Curriculum + Design Catalog Output Generator (All 13 Output Types, Strictly Grounded in Approved Curriculum)
  app.post(
    '/api/curriculum/generate-output',
    verifyFirebaseBearer,
    rateLimitApi('curriculum_generate', 25, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isAllowed =
          (await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams', 'settings'])) ||
          (await verifyDiplomaAccessViaFirestore(token, req.authUser!));
        if (!isAllowed) {
          res.status(403).json({ error: 'التوليد الموحد للمناهج متاح للمعلم والمصرح لهم فقط.' });
          return;
        }

        const {
          prompt = '',
          outputType = 'final_revision',
          academicYear = '',
          educationSystem = '',
          branch = '',
          stage = '',
          grade = '',
          term = '',
          subject = '',
          unit = '',
          lesson = '',
          selectedEntryIds = [],
          curriculumEntries = [],
          selectedTemplateId = '',
          catalogTemplates = [],
          questionCount = 8,
          teacherName = 'MR. Ahmed Aboo',
          phonePrimary = '01069128848',
          phoneSecondary = '01120296310',
          density = 'balanced',
          fidelityMode = 'light_rephrase',
          targetPages = 0,
          pageSize = 'a4_portrait',
          includeIllustrations = true,
        } = (req.body || {}) as {
          prompt?: string;
          outputType?: string;
          academicYear?: string;
          educationSystem?: string;
          branch?: string;
          stage?: string;
          grade?: string;
          term?: string;
          subject?: string;
          unit?: string;
          lesson?: string;
          selectedEntryIds?: string[];
          curriculumEntries?: Array<{
            id: string;
            academicYear: string;
            educationSystem: string;
            branch?: string;
            stage: string;
            grade: string;
            term: string;
            subject: string;
            unit: string;
            lesson: string;
            summary: string;
            objectives?: string[];
            keyConcepts?: string[];
            extractedText: string;
            activeVersionNumber: number;
            approvedForOutputs: boolean;
            sources?: Array<{ id: string; title: string; domain: string; url?: string }>;
          }>;
          selectedTemplateId?: string;
          catalogTemplates?: Array<{
            id: string;
            name: string;
            outputType: string;
            engineTarget: string;
            posterMode?: string;
            themeId?: string;
            applicableStages: string[];
            applicableSystems: string[];
            applicableSubjects: string[];
            promptInstructions: string;
            visualRules?: Record<string, unknown>;
            enabled: boolean;
            isDefaultForType: boolean;
          }>;
          questionCount?: number;
          teacherName?: string;
          phonePrimary?: string;
          phoneSecondary?: string;
          density?: PosterDensityMode;
          fidelityMode?: PosterFidelityMode;
          targetPages?: number;
          pageSize?: PosterPageSize;
          includeIllustrations?: boolean;
        };

        const ai = getGeminiClient();

        // 1. Parse natural language prompt if structured fields are partially empty
        let resolved = {
          outputType,
          academicYear,
          educationSystem,
          branch,
          stage,
          grade,
          term,
          subject,
          unit,
          lesson,
        };

        if (prompt.trim().length >= 5) {
          const parsePrompt = `استخرج نية المعلم من الطلب التالي بصيغة JSON:
"${prompt.trim()}"
القيم المتاحة حالياً: ${JSON.stringify(resolved)}
أنواع المخرجات: exam | final_revision | summary | infographic | mind_map | lesson_explanation | qa_cards | drill | worksheet | certificate | report | announcement | educational_design
أرجع القيم المستخرجة فقط دون مسح القيم المحددة مسبقاً إن وُجدت.`;
          const parseResp = await generateContentWithSmartFallback(ai, {
            contents: parsePrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  outputType: { type: Type.STRING },
                  academicYear: { type: Type.STRING },
                  educationSystem: { type: Type.STRING },
                  stage: { type: Type.STRING },
                  grade: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  lesson: { type: Type.STRING },
                },
              },
            },
          });
          const pJson = safeParseAiJson<Record<string, string>>(parseResp.text, {});
          resolved = {
            outputType: outputType || pJson.outputType || 'final_revision',
            academicYear: academicYear || pJson.academicYear || '',
            educationSystem: educationSystem || pJson.educationSystem || '',
            branch: branch || '',
            stage: stage || pJson.stage || '',
            grade: grade || pJson.grade || '',
            term: term || '',
            subject: subject || pJson.subject || '',
            unit: unit || pJson.unit || '',
            lesson: lesson || pJson.lesson || '',
          };
        }

        // 2. Match approved Curriculum Entries strictly within requested System & Year
        const hasExplicitIds = Array.isArray(selectedEntryIds) && selectedEntryIds.length > 0;
        const matchedEntries = curriculumEntries.filter((e) => {
          if (hasExplicitIds) return selectedEntryIds.includes(e.id);
          if (!e.approvedForOutputs) return false;
          if (resolved.academicYear && !e.academicYear.includes(resolved.academicYear) && !resolved.academicYear.includes(e.academicYear)) {
            return false;
          }
          if (resolved.educationSystem && normalizeArabicText(e.educationSystem) !== normalizeArabicText(resolved.educationSystem)) {
            return false;
          }
          if (resolved.grade && normalizeArabicText(e.grade) !== normalizeArabicText(resolved.grade)) {
            return false;
          }
          if (resolved.subject && normalizeArabicText(e.subject) !== normalizeArabicText(resolved.subject)) {
            return false;
          }
          if (resolved.unit && !normalizeArabicText(e.unit).includes(normalizeArabicText(resolved.unit))) {
            return false;
          }
          if (resolved.lesson && !normalizeArabicText(e.lesson).includes(normalizeArabicText(resolved.lesson))) {
            return false;
          }
          return true;
        });

        if (matchedEntries.length === 0) {
          res.status(422).json({
            ok: false,
            noApprovedCurriculum: true,
            resolvedQuery: resolved,
            error:
              'لا توجد دروس معتمدة في مركز المناهج تطابق هذا الصف/النظام/العام الدراسي. يرجى اعتماد الدروس المطلوبة أولاً في طابور المراجعة أو تحديدها يدوياً.',
          });
          return;
        }

        const primaryEntry = matchedEntries[0];
        resolved.academicYear = resolved.academicYear || primaryEntry.academicYear;
        resolved.educationSystem = resolved.educationSystem || primaryEntry.educationSystem;
        resolved.stage = resolved.stage || primaryEntry.stage;
        resolved.grade = resolved.grade || primaryEntry.grade;
        resolved.subject = resolved.subject || primaryEntry.subject;
        resolved.term = resolved.term || primaryEntry.term;

        // 3. Select Design Catalog Template
        const enabledTemplates = catalogTemplates.filter((t) => t.enabled !== false);
        let selectedTemplate =
          enabledTemplates.find((t) => selectedTemplateId && t.id === selectedTemplateId) || null;
        if (!selectedTemplate) {
          const sameType = enabledTemplates.filter((t) => t.outputType === resolved.outputType);
          const candidates = sameType.length > 0 ? sameType : enabledTemplates;
          selectedTemplate =
            candidates.sort((a, b) => {
              const scoreTpl = (t: typeof candidates[0]) => {
                let sc = t.isDefaultForType ? 2 : 0;
                if (t.applicableSubjects.includes(resolved.subject)) sc += 20;
                if (t.applicableSystems.includes(resolved.educationSystem)) sc += 15;
                if (t.applicableStages.includes(resolved.stage)) sc += 10;
                return sc;
              };
              return scoreTpl(b) - scoreTpl(a);
            })[0] || null;
        }

        const curriculumContextText = matchedEntries
          .map(
            (e, i) =>
              `### درس ${i + 1}: ${e.unit} — ${e.lesson} (الإصدار المعتمد v${e.activeVersionNumber})
الأهداف: ${(e.objectives || []).join(' • ')}
المفاهيم: ${(e.keyConcepts || []).join(' • ')}
الملخص المعتمد: ${e.summary}
النص المعتمد:\n${e.extractedText || ''}`
          )
          .join('\n\n====================\n\n');

        const sourceIds = Array.from(
          new Set(matchedEntries.flatMap((e) => (e.sources || []).map((s) => s.id)))
        ).slice(0, 30);

        const lineage = {
          academicYear: resolved.academicYear,
          educationSystem: resolved.educationSystem,
          curriculumId: primaryEntry.id,
          curriculumVersionId: primaryEntry.activeVersionNumber,
          curriculumSourceIds: sourceIds,
          designTemplateId: selectedTemplate?.id || '',
          designTemplateName: selectedTemplate?.name || 'القالب الافتراضي',
          matchedEntryCount: matchedEntries.length,
        };

        const tplPromptGuide = selectedTemplate
          ? `قواعد التصميم والتوليد من كتالوج التصميم (${selectedTemplate.name}):
${selectedTemplate.promptInstructions}`
          : '';

        // 4. Generate exact format based on outputType
        if (['exam', 'drill', 'worksheet'].includes(resolved.outputType)) {
          const safeCount = Math.min(25, Math.max(4, Number(questionCount) || 8));
          const examPrompt = `أنت خبير وضع الامتحانات للأستاذ "${teacherName}".
${tplPromptGuide}
التزم التزاماً صارماً بالنصوص المعتمدة التالية من مركز المناهج الدراسية ولا تخرج عنها:
- العام الدراسي: ${resolved.academicYear} | النظام: ${resolved.educationSystem}
- الصف: ${resolved.grade} | المادة: ${resolved.subject}

المحتوى المعتمد:
${curriculumContextText.slice(0, 26000)}

أنشئ ${safeCount} سؤالاً متنوعاً (اختر الإجابة الصحيحة، صح وخطأ، أكمل، بم تفسر؟، أسئلة مقالية) مع الإجابة النموذجية والشرح والدرجة والمهارة والوحدة والدرس.`;

          const qResp = await generateContentWithSmartFallback(ai, {
            contents: examPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  instructions: { type: Type.STRING },
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        type: { type: Type.STRING },
                        prompt: { type: Type.STRING },
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctAnswer: { type: Type.STRING },
                        explanation: { type: Type.STRING },
                        difficulty: { type: Type.STRING },
                        points: { type: Type.NUMBER },
                        skill: { type: Type.STRING },
                        unit: { type: Type.STRING },
                        lesson: { type: Type.STRING },
                      },
                      required: ['type', 'prompt', 'correctAnswer', 'difficulty', 'points'],
                    },
                  },
                },
                required: ['title', 'questions'],
              },
            },
          });

          const qData = safeParseAiJson<{
            title?: string;
            instructions?: string;
            questions?: Array<Record<string, unknown>>;
          }>(qResp.text, { questions: [] });

          const questions = (qData.questions || []).map((q, idx) => ({
            id: `q_cur_${Date.now()}_${idx}`,
            type: String(q.type || 'اختر الإجابة الصحيحة'),
            prompt: String(q.prompt || ''),
            options: Array.isArray(q.options) ? q.options.map(String) : [],
            correctAnswer: String(q.correctAnswer || ''),
            explanation: String(q.explanation || ''),
            difficulty: (['easy', 'medium', 'hard'].includes(String(q.difficulty))
              ? String(q.difficulty)
              : 'medium') as 'easy' | 'medium' | 'hard',
            points: Number(q.points) || 2,
            skill: String(q.skill || 'الفهم والتطبيق'),
            unit: String(q.unit || primaryEntry.unit),
            lesson: String(q.lesson || primaryEntry.lesson),
          }));

          res.json({
            ok: true,
            outputType: resolved.outputType,
            resolvedQuery: resolved,
            matchedEntries: matchedEntries.map((e) => ({
              id: e.id,
              unit: e.unit,
              lesson: e.lesson,
              activeVersionNumber: e.activeVersionNumber,
            })),
            matchedTemplate: selectedTemplate,
            title: qData.title || `${resolved.subject} — ${resolved.grade}`,
            instructions: qData.instructions || '',
            examQuestions: questions,
            lineage,
          });
          return;
        }

        if (resolved.outputType === 'mind_map') {
          const mapPrompt = `أنت مصمم خرائط ذهنية تعليمية للأستاذ "${teacherName}".
${tplPromptGuide}
أنشئ خريطة ذهنية شاملة وهرمية معتمدة فقط على الدروس المعتمدة التالية (${resolved.academicYear} — ${resolved.educationSystem} — ${resolved.grade} — ${resolved.subject}):
${curriculumContextText.slice(0, 26000)}

رتب الخريطة في جذر مركزي وفروع رئيسية ملونة (4 إلى 6 فروع) وتحت كل فرع عقد فرعية ونقاط مركزة واضحة للحفظ والفهم.`;

          const mResp = await generateContentWithSmartFallback(ai, {
            contents: mapPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  rootLabel: { type: Type.STRING },
                  markdownSummary: { type: Type.STRING },
                  branches: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        color: { type: Type.STRING },
                        summary: { type: Type.STRING },
                        nodes: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              title: { type: Type.STRING },
                              details: { type: Type.STRING },
                              children: { type: Type.ARRAY, items: { type: Type.STRING } },
                            },
                            required: ['title'],
                          },
                        },
                      },
                      required: ['title', 'nodes'],
                    },
                  },
                },
                required: ['title', 'rootLabel', 'branches'],
              },
            },
          });

          const mData = safeParseAiJson<Record<string, unknown>>(mResp.text, {});
          res.json({
            ok: true,
            outputType: 'mind_map',
            resolvedQuery: resolved,
            matchedEntries: matchedEntries.map((e) => ({
              id: e.id,
              unit: e.unit,
              lesson: e.lesson,
              activeVersionNumber: e.activeVersionNumber,
            })),
            matchedTemplate: selectedTemplate,
            mindMap: mData,
            markdownSummary: String(mData.markdownSummary || ''),
            lineage,
          });
          return;
        }

        // Infographic / Final Revision / Summary / Cards / Certificate / Report / Announcement / Explanation
        const themeId = selectedTemplate?.themeId || 'royal_navy_gold';
        const posterMode =
          selectedTemplate?.posterMode ||
          (resolved.outputType === 'final_revision'
            ? 'final_revision'
            : resolved.outputType === 'lesson_explanation' || resolved.outputType === 'qa_cards'
            ? 'lesson_cards'
            : 'infographic_split');
        const composedCur = await composeMultiPagePosterBlueprint({
          ai,
          generateSmart: generateContentWithSmartFallback,
          combinedText: curriculumContextText,
          mode: posterMode,
          titleInput: `${resolved.subject} — ${resolved.grade}`,
          subject: resolved.subject,
          grade: resolved.grade,
          stage: resolved.stage,
          term: resolved.term || resolved.academicYear,
          teacherName,
          teacherSubtitle: `معلم ${resolved.subject} (${resolved.educationSystem})`,
          phonePrimary,
          phoneSecondary,
          themeId,
          includeAnswerKey: true,
          targetPagesRaw: Number(targetPages) || 0,
          density,
          fidelityMode,
          pageSize,
          includeIllustrations,
          catalogTemplateId: selectedTemplate?.id,
          catalogTemplateName: selectedTemplate?.name,
          extraTemplateGuide: `${tplPromptGuide}\nنوع المخرج المطلوب: ${resolved.outputType} (${resolved.academicYear} — ${resolved.educationSystem}). التزم بالمحتوى المعتمد كاملاً دون حذف.`,
        });

        res.json({
          ok: true,
          outputType: resolved.outputType,
          resolvedQuery: resolved,
          matchedEntries: matchedEntries.map((e) => ({
            id: e.id,
            unit: e.unit,
            lesson: e.lesson,
            activeVersionNumber: e.activeVersionNumber,
          })),
          matchedTemplate: selectedTemplate,
          posterBlueprint: {
            title: composedCur.title || `${resolved.subject} — ${resolved.grade}`,
            subject: resolved.subject,
            grade: resolved.grade,
            stage: resolved.stage,
            term: resolved.term || resolved.academicYear,
            teacherName,
            teacherSubtitle: `معلم ${resolved.subject} (${resolved.educationSystem})`,
            phonePrimary,
            phoneSecondary,
            themeId,
            includeAnswerKey: true,
            pageSize,
            includeIllustrations,
            fidelityMode,
            density,
            catalogTemplateId: selectedTemplate?.id,
            catalogTemplateName: selectedTemplate?.name,
            auditReport: composedCur.auditReport,
            extractionManifest: composedCur.extractionManifest,
            pages: composedCur.pages,
          },
          markdownSummary: composedCur.markdownSummary || '',
          extractionManifest: composedCur.extractionManifest,
          auditReport: composedCur.auditReport,
          lineage,
        });
      } catch (err) {
        sendAiRouteError(res, err, 'تعذر توليد المخرج المعتمد');
      }
    }
  );

  // ───────────────────────────────────────────────────────────────────────────
  // Smart Central Library, Master Notebooks, 15-Product Factory & Free-Tier Monitor
  // ───────────────────────────────────────────────────────────────────────────

  app.get('/api/ai/usage-status', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowed = await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams', 'settings']);
      if (!allowed) {
        res.status(403).json({ error: 'هذا القسم مخصص للمعلم فقط.' });
        return;
      }
      res.json({ ok: true, status: getGeminiQuotaStatus() });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر قراءة حالة الحصة المجانية');
    }
  });

  app.post('/api/library/smart-classify-merge', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowed = await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams']);
      if (!allowed) {
        res.status(403).json({ error: 'التحليل الذكي للمكتبة مخصص للمعلم فقط.' });
        return;
      }
      const { rawText = '', titleHint = '', preferences = [], existingEntries = [] } = req.body as {
        rawText?: string;
        titleHint?: string;
        preferences?: ClassificationPreference[];
        existingEntries?: Array<{
          id: string;
          academicYear: string;
          educationSystem: string;
          stage: string;
          grade: string;
          term: string;
          subject: string;
          unit: string;
          lesson: string;
          approvedForOutputs: boolean;
          activeVersionNumber: number;
        }>;
      };
      if (!String(rawText).trim()) {
        res.status(400).json({ error: 'يرجى إرسال النص المراد تحليله وتصنيفه.' });
        return;
      }

      const ai = getGeminiClientOptional();
      const suggestion = await analyzeContentForSmartLibrary({
        ai,
        runWithFallback: async (r) =>
          ai ? generateContentWithSmartFallback(ai, r) : { text: '{}' },
        rawText: String(rawText),
        titleHint: String(titleHint || ''),
        preferences: Array.isArray(preferences) ? preferences : [],
        existingEntries: Array.isArray(existingEntries) ? existingEntries : [],
      });
      res.json({ ok: true, suggestion, quotaStatus: getGeminiQuotaStatus() });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر تحليل النص وتصنيفه للمكتبة المركزية');
    }
  });

  app.post('/api/curriculum/notebook/build', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowed = await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams']);
      if (!allowed) {
        res.status(403).json({ error: 'بناء المذكرة الرئيسية مخصص للمعلم فقط.' });
        return;
      }
      const body = req.body as {
        curriculumKey: string;
        title?: string;
        academicYear: string;
        educationSystem: string;
        branch?: string;
        stage: string;
        grade: string;
        term: string;
        subject: string;
        entries: CurriculumEntry[];
        existingNotebook?: CurriculumNotebook | null;
        designTemplate?: DesignCatalogTemplate | null;
        libraryItemsCount?: number;
        forceRebuildAll?: boolean;
      };

      if (!body.subject || !body.grade || !Array.isArray(body.entries)) {
        res.status(400).json({ error: 'بيانات المنهج والدروس مطلوبة لبناء المذكرة.' });
        return;
      }

      const ai = getGeminiClientOptional();
      const notebook = await buildLivingMasterNotebookServer({
        ai,
        runWithFallback: async (r) =>
          ai ? generateContentWithSmartFallback(ai, r) : { text: '{}' },
        curriculumKey: body.curriculumKey,
        title: body.title,
        academicYear: body.academicYear || '2026-2027',
        educationSystem: body.educationSystem || 'عام',
        branch: body.branch,
        stage: body.stage || 'المرحلة الإعدادية',
        grade: body.grade,
        term: body.term || 'الترم الأول',
        subject: body.subject,
        entries: body.entries,
        existingNotebook: body.existingNotebook,
        designTemplate: body.designTemplate,
        libraryItemsCount: body.libraryItemsCount,
        forceRebuildAll: Boolean(body.forceRebuildAll),
      });
      res.json({ ok: true, notebook, quotaStatus: getGeminiQuotaStatus() });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر بناء أو تحديث المذكرة الرئيسية');
    }
  });

  app.post('/api/production/generate', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowed = await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams']);
      if (!allowed) {
        res.status(403).json({ error: 'توليد المخرجات التعليمية مخصص للمعلم فقط.' });
        return;
      }
      const body = req.body as {
        productType: ProductionProductType;
        title: string;
        stage: string;
        grade: string;
        educationSystem: string;
        subject: string;
        unit?: string;
        lesson?: string;
        combinedSourceText: string;
        designTemplate?: DesignCatalogTemplate | null;
        posterDensity?: PosterDensityMode;
        posterFidelity?: PosterFidelityMode;
      };

      if (!body.productType || !String(body.combinedSourceText || '').trim()) {
        res.status(400).json({ error: 'نوع المخرج والمحتوى المصدري مطلوبان لإتمام الإنتاج.' });
        return;
      }

      const ai = getGeminiClientOptional();
      const result = await generateUnifiedEducationalProduct({
        ai,
        runWithFallback: async (r) =>
          ai ? generateContentWithSmartFallback(ai, r) : { text: '{}' },
        productType: body.productType,
        title: body.title || `مخرج ${body.subject}`,
        stage: body.stage || 'المرحلة الإعدادية',
        grade: body.grade || 'الصف الثالث الإعدادي',
        educationSystem: body.educationSystem || 'عام',
        subject: body.subject || 'المادة',
        unit: body.unit,
        lesson: body.lesson,
        combinedSourceText: String(body.combinedSourceText),
        designTemplate: body.designTemplate,
        posterDensity: body.posterDensity,
        posterFidelity: body.posterFidelity,
      });

      res.json({ ok: true, ...result, quotaStatus: getGeminiQuotaStatus() });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر توليد المخرج التعليمي المطلوب');
    }
  });

  app.post('/api/design-catalog/analyze-image', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowed = await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams', 'settings']);
      if (!allowed) {
        res.status(403).json({ error: 'تحليل قوالب التصميم مخصص للمعلم فقط.' });
        return;
      }
      const { imageDataUrl = '', templateName = '' } = req.body as {
        imageDataUrl?: string;
        templateName?: string;
      };
      if (typeof imageDataUrl !== 'string' || !/^data:image\/[a-zA-Z0-9+.-]+;base64,/.test(imageDataUrl) || imageDataUrl.length > 600_000) {
        res.status(400).json({ error: 'يرجى إرسال صورة قالب صالحة بحجم مضغوط.' });
        return;
      }
      const ai = getGeminiClientOptional();
      const tokens = await analyzeTemplateReferenceImage({
        ai,
        runWithFallback: async (r) =>
          ai ? generateContentWithSmartFallback(ai, r) : { text: '{}' },
        imageDataUrl,
        templateName,
      });
      res.json({ ok: true, tokens, quotaStatus: getGeminiQuotaStatus() });
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر استخراج خصائص التنسيق من صورة القالب');
    }
  });

  app.post('/api/production/export-docx', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const token = req.headers.authorization!.slice(7).trim();
      const allowed = await verifyTeacherViaFirestore(token, req.authUser!, ['library', 'exams']);
      if (!allowed) {
        res.status(403).json({ error: 'تصدير ملفات Word مخصص للمعلم فقط.' });
        return;
      }
      const body = req.body as {
        title: string;
        subtitle?: string;
        stage?: string;
        grade?: string;
        subject?: string;
        academicYear?: string;
        tocItems?: string[];
        sections: Array<{
          heading: string;
          body: string;
          keyPoints?: string[];
          tableHeaders?: string[];
          tableRows?: string[][];
        }>;
        identity?: IdentityPrintConfig;
        primaryHex?: string;
        accentHex?: string;
      };

      if (!body.title || !Array.isArray(body.sections)) {
        res.status(400).json({ error: 'العنوان والأقسام مطلوبة لتصدير ملف Word.' });
        return;
      }

      const buffer = await buildCustomProductionDocxBuffer(body);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="mr-ahmed-aboo-${Date.now()}.docx"`
      );
      res.send(buffer);
    } catch (err) {
      sendAiRouteError(res, err, 'تعذر إنشاء ملف Word القابل للتعديل');
    }
  });

  // Automated Sequential Production Pipeline: Single-Page Grounded Lesson Pack (2026/2027)
  app.post(
    '/api/production/page-pack',
    verifyFirebaseBearer,
    rateLimitApi('prod_page_pack', 40, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          res.status(403).json({ error: 'خط الإنتاج الآلي مخصص للمعلم فقط.' });
          return;
        }
        const ai = getGeminiClientOptional();
        if (!ai) {
          res.status(503).json({ error: 'مفتاح الذكاء الاصطناعي غير مضبوط على الخادم.' });
          return;
        }

        const body = req.body as {
          pageNumber?: number;
          totalPages?: number;
          pageText?: string;
          title?: string;
          subject?: string;
          grade?: string;
          stage?: string;
          sourceUrls?: string[];
          enableWebSearch?: boolean;
          questionCount?: number;
          clientDate?: string;
          clientTimeZone?: string;
        };

        const pageNumber = Math.max(1, Number(body.pageNumber) || 1);
        const totalPages = Math.max(pageNumber, Number(body.totalPages) || 1);
        const pageText = String(body.pageText || '').trim().slice(0, 12000);
        const title = String(body.title || 'درس تعليمي').trim().slice(0, 160);
        const subject = String(body.subject || 'الدراسات الاجتماعية').trim().slice(0, 80);
        const grade = String(body.grade || 'الصف الثالث الإعدادي').trim().slice(0, 80);
        const stage = String(body.stage || 'المرحلة الإعدادية').trim().slice(0, 80);
        const questionCount = Math.min(10, Math.max(3, Number(body.questionCount) || 5));
        const sourceUrls = Array.isArray(body.sourceUrls)
          ? body.sourceUrls
              .map((u) => String(u || '').trim())
              .filter((u) => /^https?:\/\//i.test(u))
              .slice(0, 5)
          : [];
        const enableWebSearch = body.enableWebSearch !== false;

        if (!pageText && sourceUrls.length === 0) {
          res.status(400).json({ error: 'محتوى الصفحة فارغ ولا توجد روابط للمعالجة.' });
          return;
        }

        const dateCtx = getRealtimeDateContext(body.clientDate, body.clientTimeZone);
        const systemInstruction = `التاريخ الفعلي اليوم هو: ${dateCtx.todayArabic} (${dateCtx.todayIso}).
أنت مساعد تعليمي مصري خبير بالمناهج الحديثة للعام الدراسي 2026/2027. عند طلب أي منهج، شرح، أو امتحان (مثل الدراسات الاجتماعية أو غيرها)، ابحث فوراً في جوجل للتأكد من أحدث التعديلات والدروس المقررة والمحذوفة لهذا العام، وصمم الأسئلة طبقاً لأحدث مواصفات الورقة الامتحانية.
قاعدة صارمة: لا تحذف أو تختصر أي فكرة من محتوى الصفحة المرسل لك، وأخرج النتيجة في صيغة JSON صالحة فقط بدون أي نص خارجها أو علامات Markdown.`;

        const urlsBlock =
          sourceUrls.length > 0 ? `\nروابط مرجعية لقراءتها مباشرة:\n${sourceUrls.join('\n')}` : '';

        const userPrompt = `المادة: ${subject} | المرحلة: ${stage} | الصف: ${grade}
عنوان المذكرة: ${title}
الصفحة الحالية: ${pageNumber} من ${totalPages}
تاريخ اليوم: ${dateCtx.todayArabic} (${dateCtx.todayIso})
${urlsBlock}

نص هذه الصفحة الكامل (حوّله بالكامل إلى شرح منظم وأسئلة مطابقة لمواصفات 2027 ووصف صورة تعليمية دقيقة):
"""
${pageText}
"""

أعد JSON فقط بهذه البنية الدقيقة:
{
  "pageTitle": "عنوان واضح ودقيق لهذه الصفحة",
  "summary": "ملخص سريع من سطرين يربط الصفحة بمنهج 2026/2027",
  "curriculumStatusNote": "ملاحظة موجزة عن مطابقة المحتوى لمقرر 2026/2027 (أو أي تعديل/محذوفات تم العثور عليها)",
  "explanationBullets": [
    { "heading": "العنوان الفرعي", "point": "شرح مبسّط ووافي لا يفوّت أي معلومة من الصفحة" }
  ],
  "keyTerms": [
    { "term": "المصطلح أو التاريخ أو المفهوم", "definition": "تعريفه أو دلالته باختصار واضح" }
  ],
  "examQuestions": [
    {
      "type": "اختر من متعدد | صح أم خطأ | بم تفسر / مقالي قصير",
      "prompt": "نص السؤال المطابق لمواصفات 2027",
      "options": ["اختيار 1", "اختيار 2", "اختيار 3", "اختيار 4"],
      "correctAnswer": "الإجابة النموذجية الدقيقة",
      "explanation": "تفسير مختصر للطالب"
    }
  ],
  "imagePrompt": "Detailed English prompt describing a clean, bright, high-resolution educational illustration, map, or visual infographic matching this exact page topic for Egyptian students (no garbled Arabic text inside the image, calm navy/ivory/gold/sage colors, vector/editorial textbook style)",
  "imageCaption": "تعليق عربي قصير يظهر أسفل الصورة داخل المذكرة"
}
اكتب ما لا يقل عن 4 إلى 8 نقاط شرح، ومن 2 إلى 6 مصطلحات، و${questionCount} أسئلة متنوعة تغطي كامل الصفحة.`;

        let rawText = '';
        let citations: Array<{ title: string; uri: string }> = [];
        let grounded = false;

        if (enableWebSearch || sourceUrls.length > 0) {
          try {
            recordGeminiUsage();
            const tools: Array<Record<string, unknown>> = [];
            if (enableWebSearch) tools.push({ googleSearch: {} });
            if (sourceUrls.length > 0 || enableWebSearch) tools.push({ urlContext: {} });

            const groundedResp = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: userPrompt,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                tools: tools as never,
              },
            });
            rawText = (groundedResp.text || '').trim();
            const meta = groundedResp.candidates?.[0]?.groundingMetadata;
            const rawChunks = meta?.groundingChunks || [];
            const seenUris = new Set<string>();
            for (const ch of rawChunks) {
              const web = (ch as { web?: { uri?: string; title?: string } }).web;
              if (web?.uri && !seenUris.has(web.uri)) {
                seenUris.add(web.uri);
                citations.push({ title: web.title || web.uri, uri: web.uri });
              }
            }
            grounded = citations.length > 0 || (Array.isArray(meta?.webSearchQueries) && meta.webSearchQueries.length > 0);
          } catch {
            rawText = '';
          }
        }

        if (!rawText) {
          recordGeminiUsage();
          const fallbackResp = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: userPrompt,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          rawText = (fallbackResp.text || '').trim();
        }

        const cleanedJson = rawText
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        const jsonStart = cleanedJson.indexOf('{');
        const jsonEnd = cleanedJson.lastIndexOf('}');
        const sliceJson =
          jsonStart !== -1 && jsonEnd > jsonStart ? cleanedJson.slice(jsonStart, jsonEnd + 1) : cleanedJson;

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(sliceJson) as Record<string, unknown>;
        } catch {
          const lines = pageText
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.length >= 6);
          parsed = {
            pageTitle: lines[0]?.slice(0, 70) || `${title} — صفحة ${pageNumber}`,
            summary: lines.slice(0, 2).join(' — ').slice(0, 180),
            curriculumStatusNote: 'تم استخلاص المحتوى مباشرة من النص المرفق بدون حذف.',
            explanationBullets: lines.slice(0, 8).map((l, idx) => ({
              heading: `نقطة ${idx + 1}`,
              point: l,
            })),
            keyTerms: [],
            examQuestions: [],
            imagePrompt: `Clean calm educational textbook illustration for ${subject}, topic: ${title}, soft navy and ivory palette, no text`,
            imageCaption: `شكل توضيحي — ${title} (صفحة ${pageNumber})`,
          };
        }

        res.json({
          pageNumber,
          totalPages,
          pageTitle: String(parsed.pageTitle || `${title} — صفحة ${pageNumber}`),
          summary: String(parsed.summary || ''),
          curriculumStatusNote: String(parsed.curriculumStatusNote || ''),
          explanationBullets: Array.isArray(parsed.explanationBullets) ? parsed.explanationBullets : [],
          keyTerms: Array.isArray(parsed.keyTerms) ? parsed.keyTerms : [],
          examQuestions: Array.isArray(parsed.examQuestions) ? parsed.examQuestions : [],
          imagePrompt: String(parsed.imagePrompt || ''),
          imageCaption: String(parsed.imageCaption || `شكل توضيحي — صفحة ${pageNumber}`),
          citations,
          grounded,
          dateIso: dateCtx.todayIso,
          dateArabic: dateCtx.todayArabic,
          model: 'gemini-4-hydrogen',
        });
      } catch (err) {
        sendAiRouteError(res, err, 'تعذر معالجة هذه الصفحة عبر خط الإنتاج الآلي');
      }
    }
  );

  // Automated Educational Illustration Generator (Nano Banana / gemini-3.1-flash-lite-image)
  app.post(
    '/api/production/generate-image',
    verifyFirebaseBearer,
    rateLimitApi('prod_gen_img', 25, 60_000),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = req.headers.authorization!.slice(7).trim();
        const isTeacher = await verifyTeacherViaFirestore(token, req.authUser!);
        if (!isTeacher) {
          res.status(403).json({ error: 'توليد الصور التعليمية مخصص للمعلم فقط.' });
          return;
        }
        const ai = getGeminiClientOptional();
        if (!ai) {
          res.json({
            imageDataUrl: null,
            requiresPaidKey: true,
            imageNotice: 'مفتاح الذكاء الاصطناعي غير مضبوط على الخادم.',
          });
          return;
        }

        const body = req.body as {
          prompt?: string;
          aspectRatio?: '1:1' | '4:3' | '3:2' | '16:9';
          title?: string;
          subject?: string;
        };

        const rawPrompt = String(body.prompt || '').trim();
        const finalPrompt = rawPrompt
          ? `${rawPrompt}. Clean textbook educational illustration style, calm eye-friendly colors (soft navy #1E3A5F, warm ivory #FAF8F4, muted gold #B59449, sage green #4D7C6F), high clarity, crisp composition, avoid illegible text.`
          : `Clean textbook educational diagram or illustration for ${body.subject || 'Social Studies'} lesson titled "${body.title || 'Educational Lesson'}", calm soft navy ivory and sage palette, crisp editorial style, no text.`;

        const allowedAspect =
          body.aspectRatio === '1:1' ||
          body.aspectRatio === '4:3' ||
          body.aspectRatio === '3:2' ||
          body.aspectRatio === '16:9'
            ? body.aspectRatio
            : '16:9';

        recordGeminiUsage();
        const interaction = await (ai as unknown as {
          interactions: {
            create: (opts: Record<string, unknown>) => Promise<{
              steps?: Array<{
                type?: string;
                content?: Array<{ type?: string; data?: string; mime_type?: string }>;
              }>;
            }>;
          };
        }).interactions.create({
          model: 'gemini-3.1-flash-lite-image',
          input: finalPrompt,
          response_format: {
            type: 'image',
            aspect_ratio: allowedAspect,
            image_size: '1K',
          },
        });

        let imageDataUrl: string | null = null;
        let mimeType = 'image/png';
        for (const step of interaction.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'image' && block.data) {
                mimeType = block.mime_type || 'image/png';
                imageDataUrl = `data:${mimeType};base64,${block.data}`;
                break;
              }
            }
          }
          if (imageDataUrl) break;
        }

        if (!imageDataUrl) {
          res.json({
            imageDataUrl: null,
            imageNotice: 'لم يُرجع نموذج الصور صورة لهذه الصفحة.',
          });
          return;
        }

        res.json({
          imageDataUrl,
          mimeType,
          model: 'gemini-3.1-flash-lite-image',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || '');
        const needsPaid =
          /403|402|404|billing|quota|paid|permission|not supported|invalid/i.test(msg);
        res.json({
          imageDataUrl: null,
          requiresPaidKey: needsPaid,
          imageNotice: needsPaid
            ? 'توليد الصور (Nano Banana) يتطلب مفتاح API مدفوعاً مفعّلاً على الخادم — تم إكمال الشرح والأسئلة للصفحة بنجاح.'
            : 'تعذر توليد صورة لهذه الصفحة حالياً — تم إكمال باقي محتوى الصفحة.',
        });
      }
    }
  );

  const httpServer = http.createServer(app);

  // Real-Time Live Classroom Quiz Arena WebSocket (/ws/live-quiz)
  interface LiveQuizQuestionInternal {
    id: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation?: string;
    points: number;
  }
  interface LiveQuizParticipantInternal {
    studentId: string;
    studentName: string;
    groupId?: string;
    uid: string;
    score: number;
    correctCount: number;
    answeredCurrent: boolean;
    lastCorrect?: boolean;
    lastPointsEarned?: number;
    ws: WebSocket | null;
  }
  interface LiveQuizRoom {
    pin: string;
    title: string;
    subject: string;
    grade: string;
    hostUid: string;
    hostWs: WebSocket | null;
    status: 'lobby' | 'question' | 'reveal' | 'ended';
    currentIndex: number;
    questionStartedAtMs: number;
    durationSec: number;
    questions: LiveQuizQuestionInternal[];
    participants: Map<string, LiveQuizParticipantInternal>;
    answersByQuestion: Map<number, Map<string, { answer: string; elapsedMs: number }>>;
    createdAtMs: number;
  }

  const liveQuizRooms = new Map<string, LiveQuizRoom>();
  const wssLiveQuiz = new WebSocketServer({ server: httpServer, path: '/ws/live-quiz' });

  const buildPublicLeaderboard = (room: LiveQuizRoom) =>
    Array.from(room.participants.values())
      .map((p) => ({
        studentId: p.studentId,
        studentName: p.studentName,
        groupId: p.groupId || '',
        score: p.score,
        correctCount: p.correctCount,
        answeredCurrent: p.answeredCurrent,
        lastCorrect: p.lastCorrect,
        lastPointsEarned: p.lastPointsEarned || 0,
      }))
      .sort((a, b) => b.score - a.score || b.correctCount - a.correctCount);

  const buildRoomSnapshot = (room: LiveQuizRoom, forHost: boolean) => {
    const q = room.currentIndex >= 0 ? room.questions[room.currentIndex] : null;
    const answeredCount = Array.from(room.participants.values()).filter((p) => p.answeredCurrent).length;
    return {
      type: 'room_state',
      pin: room.pin,
      title: room.title,
      subject: room.subject,
      grade: room.grade,
      status: room.status,
      currentIndex: room.currentIndex,
      totalQuestions: room.questions.length,
      durationSec: room.durationSec,
      questionStartedAtMs: room.questionStartedAtMs,
      answeredCount,
      participantCount: room.participants.size,
      leaderboard: buildPublicLeaderboard(room),
      question: q
        ? {
            id: q.id,
            prompt: q.prompt,
            options: q.options,
            points: q.points,
            ...(room.status === 'reveal' || room.status === 'ended' || forHost
              ? { correctAnswer: q.correctAnswer, explanation: q.explanation || '' }
              : {}),
          }
        : null,
    };
  };

  const broadcastRoomState = (room: LiveQuizRoom) => {
    if (room.hostWs && room.hostWs.readyState === 1) {
      room.hostWs.send(JSON.stringify(buildRoomSnapshot(room, true)));
    }
    const studentPayload = JSON.stringify(buildRoomSnapshot(room, false));
    for (const p of room.participants.values()) {
      if (p.ws && p.ws.readyState === 1) {
        p.ws.send(studentPayload);
      }
    }
  };

  const revealRoomQuestion = (room: LiveQuizRoom) => {
    if (room.status !== 'question') return;
    const q = room.questions[room.currentIndex];
    if (!q) return;
    const ansMap = room.answersByQuestion.get(room.currentIndex) || new Map();
    const normCorrect = normalizeArabicText(q.correctAnswer);

    for (const p of room.participants.values()) {
      const sub = ansMap.get(p.studentId);
      if (!sub) {
        p.lastCorrect = false;
        p.lastPointsEarned = 0;
        continue;
      }
      const isRight = normalizeArabicText(sub.answer) === normCorrect;
      if (isRight) {
        const maxMs = Math.max(5000, room.durationSec * 1000);
        const speedRatio = Math.max(0, Math.min(1, (maxMs - sub.elapsedMs) / maxMs));
        const earned = Math.round(100 + speedRatio * 100);
        p.score += earned;
        p.correctCount += 1;
        p.lastCorrect = true;
        p.lastPointsEarned = earned;
      } else {
        p.lastCorrect = false;
        p.lastPointsEarned = 0;
      }
    }
    room.status = 'reveal';
    broadcastRoomState(room);
  };

  wssLiveQuiz.on('connection', (ws) => {
    let boundUser: VerifiedUser | null = null;
    let boundToken = '';
    let boundPin: string | null = null;
    let boundStudentId: string | null = null;
    let isRoomHost = false;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          token?: string;
          pin?: string;
          title?: string;
          subject?: string;
          grade?: string;
          durationSec?: number;
          questions?: LiveQuizQuestionInternal[];
          studentId?: string;
          studentName?: string;
          groupId?: string;
          answer?: string;
        };

        if (msg.token && !boundUser) {
          const decoded = await adminAuth.verifyIdToken(msg.token);
          const email = (decoded.email || '').toLowerCase();
          boundToken = msg.token;
          boundUser = {
            uid: decoded.uid,
            email,
            emailVerified: Boolean(decoded.email_verified),
            isOwner: email === OWNER_EMAIL && Boolean(decoded.email_verified),
          };
        }

        if (!boundUser) {
          ws.send(JSON.stringify({ type: 'error', message: 'يرجى التحقق من الهوية للانضمام إلى الساحة.' }));
          return;
        }

        if (msg.type === 'teacher_create_room') {
          const token = msg.token || boundToken;
          const allowed = await verifyTeacherViaFirestore(token, boundUser, 'exams');
          if (!allowed) {
            ws.send(JSON.stringify({ type: 'error', message: 'إنشاء مسابقة الحصة مخصص للمعلم فقط.' }));
            return;
          }
          const qs = Array.isArray(msg.questions) ? msg.questions.filter((q) => q.prompt && q.options?.length >= 2) : [];
          if (qs.length === 0) {
            ws.send(JSON.stringify({ type: 'error', message: 'يرجى اختيار أسئلة موضوعية صالحة (خياران فأكثر).' }));
            return;
          }
          let pin = String(Math.floor(100000 + Math.random() * 900000));
          while (liveQuizRooms.has(pin)) {
            pin = String(Math.floor(100000 + Math.random() * 900000));
          }
          const room: LiveQuizRoom = {
            pin,
            title: msg.title || 'تحدي الحصة المباشر',
            subject: msg.subject || 'عام',
            grade: msg.grade || 'عام',
            hostUid: boundUser.uid,
            hostWs: ws,
            status: 'lobby',
            currentIndex: -1,
            questionStartedAtMs: 0,
            durationSec: Math.min(90, Math.max(10, Number(msg.durationSec) || 25)),
            questions: qs.slice(0, 30),
            participants: new Map(),
            answersByQuestion: new Map(),
            createdAtMs: Date.now(),
          };
          liveQuizRooms.set(pin, room);
          boundPin = pin;
          isRoomHost = true;
          broadcastRoomState(room);
          return;
        }

        if (msg.type === 'student_join') {
          const pin = String(msg.pin || '').trim();
          const room = liveQuizRooms.get(pin);
          if (!room) {
            ws.send(JSON.stringify({ type: 'error', message: 'رمز المسابقة (PIN) غير صحيح أو انتهت المسابقة.' }));
            return;
          }
          if (room.status === 'ended') {
            ws.send(JSON.stringify({ type: 'error', message: 'لقد انتهى هذا التحدي بالفعل.' }));
            return;
          }
          const token = msg.token || boundToken;
          const userCtx = await resolveServerUserContext(token, boundUser);
          if (!userCtx.emailVerified || userCtx.role === 'unlinked' || userCtx.role === 'parent') {
            ws.send(JSON.stringify({
              type: 'error',
              message:
                userCtx.role === 'parent'
                  ? 'المسابقة الحية متاحة للطلاب المسجلين فقط وليس لحساب ولي الأمر.'
                  : 'يجب تأكيد البريد وربط حسابك بالطالب أولاً قبل دخول المسابقة الحية.',
            }));
            return;
          }
          let sid = String(msg.studentId || '').trim();
          if (userCtx.role === 'student') {
            if (!sid) {
              sid = userCtx.linkedStudentId || boundUser.uid;
            } else if (!userCtx.linkedStudentIds.includes(sid) && sid !== boundUser.uid) {
              ws.send(JSON.stringify({ type: 'error', message: 'معرف الطالب لا يطابق حسابك المسجل.' }));
              return;
            }
          } else {
            sid = sid || boundUser.uid;
          }
          boundPin = pin;
          boundStudentId = sid;
          const existing = room.participants.get(sid);
          if (existing) {
            existing.ws = ws;
            existing.uid = boundUser.uid;
          } else {
            room.participants.set(sid, {
              studentId: sid,
              studentName: msg.studentName || 'طالب مشارك',
              groupId: msg.groupId || '',
              uid: boundUser.uid,
              score: 0,
              correctCount: 0,
              answeredCurrent: false,
              ws,
            });
          }
          broadcastRoomState(room);
          return;
        }

        const room = boundPin ? liveQuizRooms.get(boundPin) : undefined;
        if (!room) {
          ws.send(JSON.stringify({ type: 'error', message: 'الغرفة غير موجودة.' }));
          return;
        }

        if (msg.type === 'teacher_next_question' && isRoomHost && boundUser.uid === room.hostUid) {
          const nextIdx = room.currentIndex + 1;
          if (nextIdx >= room.questions.length) {
            room.status = 'ended';
            broadcastRoomState(room);
            return;
          }
          room.currentIndex = nextIdx;
          room.status = 'question';
          room.questionStartedAtMs = Date.now();
          for (const p of room.participants.values()) {
            p.answeredCurrent = false;
            p.lastCorrect = undefined;
            p.lastPointsEarned = 0;
          }
          broadcastRoomState(room);
          return;
        }

        if (msg.type === 'teacher_reveal_answer' && isRoomHost && boundUser.uid === room.hostUid) {
          revealRoomQuestion(room);
          return;
        }

        if (msg.type === 'teacher_end_session' && isRoomHost && boundUser.uid === room.hostUid) {
          if (room.status === 'question') {
            revealRoomQuestion(room);
          }
          room.status = 'ended';
          broadcastRoomState(room);
          return;
        }

        if (msg.type === 'student_submit_answer' && boundStudentId) {
          if (room.status !== 'question') return;
          const participant = room.participants.get(boundStudentId);
          if (!participant || participant.answeredCurrent) return;
          const qMap = room.answersByQuestion.get(room.currentIndex) || new Map();
          if (qMap.has(boundStudentId)) return;
          const elapsedMs = Math.max(0, Date.now() - room.questionStartedAtMs);
          qMap.set(boundStudentId, { answer: String(msg.answer || ''), elapsedMs });
          room.answersByQuestion.set(room.currentIndex, qMap);
          participant.answeredCurrent = true;

          // If everyone answered, auto-reveal!
          const allAnswered =
            room.participants.size > 0 &&
            Array.from(room.participants.values()).every((p) => p.answeredCurrent);
          if (allAnswered) {
            revealRoomQuestion(room);
          } else {
            broadcastRoomState(room);
          }
        }
      } catch (err) {
        console.warn('LiveQuiz WS error:', err);
        ws.send(JSON.stringify({ type: 'error', message: 'حدث خطأ في الاتصال بساحة التحدي.' }));
      }
    });

    ws.on('close', () => {
      if (boundPin) {
        const room = liveQuizRooms.get(boundPin);
        if (room) {
          if (isRoomHost && room.hostWs === ws) {
            room.hostWs = null;
          } else if (boundStudentId) {
            const p = room.participants.get(boundStudentId);
            if (p && p.ws === ws) p.ws = null;
          }
        }
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : { server: httpServer, path: '/vite-hmr' },
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) return next();
          const safeCode = transformed.code.replace(
            /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
            'let wsTransport = { connect: async () => {}, disconnect: async () => {}, send: () => {} };'
          );
          res.type('application/javascript').send(safeCode);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MR. Ahmed Aboo Platform running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
