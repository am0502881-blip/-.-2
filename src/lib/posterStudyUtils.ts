import type {
  PosterDeckBlueprint,
  PosterPage,
  PublishedPosterDeck,
} from '../types/poster';

export interface PosterFlashcard {
  id: string;
  front: string;
  back: string;
  badge: string;
}

export interface PosterQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

function cleanText(raw?: string): string {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

export function extractFlashcardsFromDeck(blueprint: PosterDeckBlueprint): PosterFlashcard[] {
  const cards: PosterFlashcard[] = [];
  const seen = new Set<string>();

  const pushCard = (id: string, front: string, back: string, badge: string) => {
    const f = cleanText(front);
    const b = cleanText(back);
    if (f.length < 4 || b.length < 2) return;
    const key = f.slice(0, 70);
    if (seen.has(key)) return;
    seen.add(key);
    cards.push({ id, front: f, back: b, badge });
  };

  (blueprint.pages || []).forEach((page: PosterPage, pIdx) => {
    const pageLabel = cleanText(page.heroTitle || page.ribbonTitle || `صفحة ${pIdx + 1}`);

    // 1. Exam tricks (Q -> A)
    (page.tricks || []).forEach((tr, tIdx) => {
      pushCard(
        `fc_trick_${pIdx}_${tIdx}`,
        tr.q,
        tr.a,
        'تريكة وسؤال متوقع'
      );
    });

    // 2. Questions with answers
    (page.sections || []).forEach((sec, sIdx) => {
      (sec.questions || []).forEach((q, qIdx) => {
        if (q.answer) {
          pushCard(
            `fc_q_${pIdx}_${sIdx}_${qIdx}`,
            q.prompt,
            q.answer,
            q.questionType || sec.title || 'تدريب س/ج'
          );
        }
      });

      // 3. Comparison columns -> "ما أهم خصائص [Title]؟"
      (sec.comparisonColumns || []).forEach((col, cIdx) => {
        if (col.bullets && col.bullets.length > 0) {
          pushCard(
            `fc_col_${pIdx}_${sIdx}_${cIdx}`,
            `${sec.title}: اذكر أهم ما يميز "${col.title}"`,
            col.bullets.join(' · '),
            col.subtitle || sec.title || 'مقارنة مركزة'
          );
        }
      });

      // 4. Bullets with label -> "ما المقصود بـ / اذكر تفاصيل [label]"
      (sec.bullets || []).forEach((b, bIdx) => {
        if (b.label && b.text) {
          pushCard(
            `fc_bul_${pIdx}_${sIdx}_${bIdx}`,
            `${sec.title} — ${b.label}:`,
            b.text,
            pageLabel
          );
        } else if (b.text && b.text.includes(':')) {
          const [head, ...rest] = b.text.split(':');
          if (head.trim().length >= 3 && rest.join(':').trim().length >= 3) {
            pushCard(
              `fc_bul_split_${pIdx}_${sIdx}_${bIdx}`,
              `${head.trim()}؟`,
              rest.join(':').trim(),
              sec.title || 'معلومة مفتاحية'
            );
          }
        }
      });
    });

    // 5. Highlights
    (page.highlights || []).forEach((hl, hIdx) => {
      if (hl.includes(':')) {
        const [head, ...rest] = hl.split(':');
        pushCard(
          `fc_hl_${pIdx}_${hIdx}`,
          `نقطة للحفظ: ${head.trim()}`,
          rest.join(':').trim(),
          page.highlightsTitle || 'أهم النقاط للحفظ'
        );
      } else {
        pushCard(
          `fc_hl_${pIdx}_${hIdx}`,
          `أكمل المعلومة الهامة في (${pageLabel}): ${hl.slice(0, Math.min(34, Math.floor(hl.length / 2)))}...`,
          hl,
          page.highlightsTitle || 'أهم النقاط للحفظ'
        );
      }
    });
  });

  if (cards.length === 0) {
    pushCard(
      'fc_fallback_1',
      `عنوان الدرس / الملخص: ${blueprint.title}`,
      `${blueprint.subject} — ${blueprint.grade} (${blueprint.term})`,
      blueprint.subject
    );
  }

  return cards.slice(0, 36);
}

export function buildAudioNarrationScript(blueprint: PosterDeckBlueprint): string {
  const parts: string[] = [];
  parts.push(
    `ملخص مسموع من منصة ${blueprint.teacherName || 'الأستاذ'}. ${blueprint.title}. المادة: ${blueprint.subject}، ${blueprint.grade}.`
  );

  (blueprint.pages || []).forEach((page, pIdx) => {
    if (page.layoutType === 'cover') return;
    parts.push(`الصفحة ${pIdx + 1}: ${page.heroTitle || page.ribbonTitle}.`);

    (page.sections || []).forEach((sec) => {
      if (sec.title) parts.push(`${sec.title}.`);
      (sec.comparisonColumns || []).forEach((col) => {
        parts.push(`${col.title}: ${(col.bullets || []).join('، ')}.`);
      });
      (sec.bullets || []).forEach((b) => {
        parts.push(b.label ? `${b.label}: ${b.text}.` : `${b.text}.`);
      });
      (sec.questions || []).slice(0, 5).forEach((q) => {
        if (q.answer) {
          parts.push(`سؤال: ${q.prompt}. الإجابة: ${q.answer}.`);
        }
      });
    });

    if (page.highlights && page.highlights.length > 0) {
      parts.push(`أهم النقاط للحفظ: ${page.highlights.join('. ')}.`);
    }
    if (page.tricks && page.tricks.length > 0) {
      parts.push(
        `تريكات الامتحان: ${page.tricks.map((t) => `${t.q}، والإجابة: ${t.a}`).join('. ')}.`
      );
    }
  });

  parts.push(blueprint.pages?.[0]?.footerWish || 'مع تمنياتي لكم بالتوفيق والنجاح.');
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function buildQuickQuizFromDeck(blueprint: PosterDeckBlueprint): PosterQuizQuestion[] {
  const result: PosterQuizQuestion[] = [];
  const seenPrompts = new Set<string>();
  const answerPool: string[] = [];

  // Collect candidate answers for realistic MCQ distractors
  (blueprint.pages || []).forEach((page) => {
    (page.tricks || []).forEach((t) => {
      if (t.a && t.a.length <= 90) answerPool.push(cleanText(t.a));
    });
    (page.sections || []).forEach((sec) => {
      (sec.questions || []).forEach((q) => {
        if (q.answer && q.answer.length <= 90) answerPool.push(cleanText(q.answer));
      });
      (sec.bullets || []).forEach((b) => {
        if (b.text && b.text.length <= 90) answerPool.push(cleanText(b.text));
      });
    });
  });

  const makeDistractors = (correct: string, extraSeed: string[]): string[] => {
    const uniq = new Set<string>([correct]);
    const pool = [...extraSeed, ...answerPool, 'جميع ما سبق', 'لا شيء مما سبق', 'يختلف حسب الظروف والموقع'];
    for (const candidate of pool) {
      const clean = cleanText(candidate);
      if (clean && clean !== correct && !uniq.has(clean)) {
        uniq.add(clean);
      }
      if (uniq.size >= 4) break;
    }
    const arr = Array.from(uniq);
    // Deterministic slight shuffle keeping options readable
    return arr.sort((a, b) => a.length - b.length || a.localeCompare(b, 'ar'));
  };

  (blueprint.pages || []).forEach((page, pIdx) => {
    (page.sections || []).forEach((sec, sIdx) => {
      (sec.questions || []).forEach((q, qIdx) => {
        const prompt = cleanText(q.prompt);
        const ans = cleanText(q.answer);
        if (!prompt || !ans || seenPrompts.has(prompt)) return;
        seenPrompts.add(prompt);
        const opts =
          q.options && q.options.length >= 2
            ? Array.from(new Set(q.options.map((o) => cleanText(o))))
            : makeDistractors(ans, []);
        if (!opts.includes(ans)) opts[0] = ans;
        result.push({
          id: `pq_${pIdx}_${sIdx}_${qIdx}`,
          prompt,
          options: opts.slice(0, 4),
          correctAnswer: ans,
          explanation: `من قسم "${sec.title || page.heroTitle}"`,
        });
      });
    });

    (page.tricks || []).forEach((tr, tIdx) => {
      const prompt = cleanText(tr.q);
      const ans = cleanText(tr.a);
      if (!prompt || !ans || seenPrompts.has(prompt)) return;
      seenPrompts.add(prompt);
      result.push({
        id: `pq_tr_${pIdx}_${tIdx}`,
        prompt,
        options: makeDistractors(ans, []),
        correctAnswer: ans,
        explanation: `من تريكات الامتحان (${page.heroTitle || blueprint.title})`,
      });
    });

    if (result.length < 6) {
      (page.highlights || []).forEach((hl, hIdx) => {
        if (!hl.includes(':')) return;
        const [head, ...rest] = hl.split(':');
        const ans = cleanText(rest.join(':'));
        const prompt = `اختر العبارة الصحيحة المكملة لـ "${cleanText(head)}":`;
        if (!ans || seenPrompts.has(prompt)) return;
        seenPrompts.add(prompt);
        result.push({
          id: `pq_hl_${pIdx}_${hIdx}`,
          prompt,
          options: makeDistractors(ans, []),
          correctAnswer: ans,
          explanation: `ملخص ${blueprint.title}`,
        });
      });
    }
  });

  // Fallback from cards if deck had comparison columns only
  if (result.length < 3) {
    const cards = extractFlashcardsFromDeck(blueprint);
    cards.slice(0, 6).forEach((card, idx) => {
      if (seenPrompts.has(card.front)) return;
      seenPrompts.add(card.front);
      result.push({
        id: `pq_fc_${idx}`,
        prompt: card.front,
        options: makeDistractors(card.back, cards.map((c) => c.back)),
        correctAnswer: card.back,
        explanation: card.badge,
      });
    });
  }

  return result.slice(0, 8);
}

export function assembleCoverBlueprintFromPosters(
  decks: PublishedPosterDeck[],
  bookletTitle: string
): PosterDeckBlueprint {
  const first = decks[0]?.blueprint;
  const totalPages = decks.reduce((sum, d) => sum + (d.blueprint?.pages?.length || 0), 0) + 1;
  return {
    title: bookletTitle,
    subject: decks[0]?.subject || first?.subject || 'المذكرة الشاملة',
    grade: decks[0]?.grade || first?.grade || '',
    stage: decks[0]?.stage || first?.stage || '',
    term: decks[0]?.term || first?.term || '2026 / 2027',
    teacherName: first?.teacherName || 'MR. Ahmed Aboo',
    teacherSubtitle: first?.teacherSubtitle || `مذكرة ${decks[0]?.subject || 'شاملة'}`,
    phonePrimary: first?.phonePrimary || '01069128848',
    phoneSecondary: first?.phoneSecondary || '01120296310',
    themeId: first?.themeId || 'royal_navy_gold',
    includeAnswerKey: false,
    pages: [
      {
        id: 'booklet_cover_auto',
        pageNumber: 1,
        layoutType: 'cover',
        ribbonTitle: bookletTitle,
        heroTitle: 'المذكرة المجمّعة الكاملة',
        lessonBadge: decks[0]?.unit || 'باقة الوحدة المجمعة',
        lessonSubtitle: `${decks.length} بوسترات تعليمية مصوّرة جاهزة للمذاكرة والطباعة`,
        gradeBadge: decks[0]?.grade || first?.grade || 'جميع الصفوف',
        termBadge: decks[0]?.term || first?.term || '2026 / 2027',
        subjectTag: decks[0]?.subject || 'ملخصات',
        stampText: `${totalPages} صفحة`,
        sections: [
          {
            id: 'cover_index_sec',
            title: 'فهرس محتويات المذكرة',
            colorTheme: 'navy',
            layoutVariant: 'index_list',
            bullets: decks.map((d, idx) => ({
              label: `القسم ${idx + 1}`,
              text: `${d.title} (${d.blueprint?.pages?.length || 1} صفحات)`,
            })),
          },
        ],
        highlightsTitle: 'محتويات الباقة',
        highlights: [
          'ملخصات مركزة ومقارنات مصورة',
          'أهم النقاط للحفظ وتريكات الامتحان',
          'نسخة مهيأة للطباعة والمذاكرة من الهاتف',
        ],
        footerWish: 'مع تمنياتي لكم بالتوفيق والنجاح والتفوق الدائم',
        totalBookletPagesLabel: `النسخة الكاملة ${totalPages} صفحة`,
      },
    ],
  };
}

// Local Study Progress & Flashcard Mastery helpers (safe across School & Diploma without Firestore rule errors)
export function getStudiedItemIdsLocal(userKey: string): string[] {
  if (typeof window === 'undefined' || !userKey) return [];
  try {
    const raw = window.localStorage.getItem(`smart_studied_items_${userKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markItemStudiedLocal(userKey: string, itemId: string): string[] {
  if (typeof window === 'undefined' || !userKey || !itemId) return [];
  const current = getStudiedItemIdsLocal(userKey);
  if (current.includes(itemId)) return current;
  const next = [itemId, ...current].slice(0, 300);
  try {
    window.localStorage.setItem(`smart_studied_items_${userKey}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function getFlashcardMasteryLocal(
  userKey: string,
  posterId: string
): Record<string, 'mastered' | 'review'> {
  if (typeof window === 'undefined' || !userKey || !posterId) return {};
  try {
    const raw = window.localStorage.getItem(`smart_fc_mastery_${userKey}_${posterId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, 'mastered' | 'review'>) : {};
  } catch {
    return {};
  }
}

export function saveFlashcardMasteryLocal(
  userKey: string,
  posterId: string,
  map: Record<string, 'mastered' | 'review'>
) {
  if (typeof window === 'undefined' || !userKey || !posterId) return;
  try {
    window.localStorage.setItem(`smart_fc_mastery_${userKey}_${posterId}`, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
}

export async function requestTtsRecapAudio(opts: {
  text: string;
  title?: string;
  getAuthHeader: () => Promise<Record<string, string>>;
}): Promise<{
  audioUrl?: string;
  mimeType?: string;
  fallbackSpeech: boolean;
  spokenText: string;
  notice?: string;
}> {
  const cleanText = String(opts.text || '').replace(/\s+/g, ' ').trim().slice(0, 2600);
  try {
    const authHeader = await opts.getAuthHeader();
    const resp = await fetch('/api/ai/tts-recap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({
        text: cleanText,
        title: opts.title,
        voiceName: 'Kore',
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      audioBase64?: string;
      mimeType?: string;
      fallbackSpeech?: boolean;
      spokenText?: string;
      notice?: string;
    };
    if (resp.ok && data.audioBase64 && !data.fallbackSpeech) {
      const mime = data.mimeType || 'audio/wav';
      const byteString = atob(data.audioBase64);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([ab], { type: mime });
      const audioUrl = URL.createObjectURL(blob);
      return {
        audioUrl,
        mimeType: mime,
        fallbackSpeech: false,
        spokenText: cleanText,
      };
    }
    return {
      fallbackSpeech: true,
      spokenText: data.spokenText || cleanText,
      notice: data.notice,
    };
  } catch {
    return {
      fallbackSpeech: true,
      spokenText: cleanText,
    };
  }
}

