import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { platformRecords, platformSyncSnapshots } from './schema.ts';
import { getOrCreateUser } from './users.ts';

export const ALLOWED_SQL_PLATFORM_COLLECTIONS = new Set<string>([
  'settings',
  'groups',
  'students',
  'attendance',
  'payments',
  'expenses',
  'exams',
  'questionBank',
  'libraryItems',
  'curriculumEntries',
  'curriculumNotebooks',
  'generatedProducts',
  'productionJobs',
  'classificationPreferences',
  'designCatalogTemplates',
  'publishedPosterDecks',
  'scheduleSlots',
  'announcements',
  'evaluations',
  'videoLessons',
  'interactiveActivities',
  'backupSnapshots',
]);

function extractIndexedMeta(payload: Record<string, unknown>) {
  const rawTitle =
    payload.title ||
    payload.name ||
    payload.lesson ||
    payload.studentName ||
    payload.teacherName ||
    payload.label ||
    '';
  const rawStage = payload.stage || '';
  const rawGrade = payload.grade || '';
  const rawSubject = payload.subject || '';
  return {
    title: rawTitle ? String(rawTitle).trim().slice(0, 200) : null,
    stage: rawStage ? String(rawStage).trim().slice(0, 120) : null,
    grade: rawGrade ? String(rawGrade).trim().slice(0, 120) : null,
    subject: rawSubject ? String(rawSubject).trim().slice(0, 120) : null,
  };
}

function getSafeExternalSupabaseConfig(): { url: string; key: string } | null {
  const rawUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const rawKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!rawUrl || !rawKey) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return null;
    }
    return { url: parsed.origin, key: rawKey };
  } catch {
    return null;
  }
}

async function mirrorToExternalSupabaseIfConfigured(
  op: 'upsert' | 'delete',
  params: {
    collectionName: string;
    docId: string;
    payload?: Record<string, unknown>;
    meta?: { title: string | null; stage: string | null; grade: string | null; subject: string | null };
  }
): Promise<void> {
  const cfg = getSafeExternalSupabaseConfig();
  if (!cfg) return;
  try {
    if (op === 'upsert' && params.payload) {
      await fetch(`${cfg.url}/rest/v1/platform_records?on_conflict=collection_name,doc_id`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          collection_name: params.collectionName,
          doc_id: params.docId,
          title: params.meta?.title || null,
          stage: params.meta?.stage || null,
          grade: params.meta?.grade || null,
          subject: params.meta?.subject || null,
          payload: params.payload,
          updated_at: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(4500),
      });
    } else if (op === 'delete') {
      const q = `${cfg.url}/rest/v1/platform_records?collection_name=eq.${encodeURIComponent(
        params.collectionName
      )}&doc_id=eq.${encodeURIComponent(params.docId)}`;
      await fetch(q, {
        method: 'DELETE',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
        signal: AbortSignal.timeout(4500),
      });
    }
  } catch {
    // Non-blocking external mirror
  }
}

export async function upsertPlatformRecord(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  collectionName: string;
  docId: string;
  payload: Record<string, unknown>;
}) {
  if (!ALLOWED_SQL_PLATFORM_COLLECTIONS.has(params.collectionName)) {
    throw new Error('Invalid collection name.');
  }
  const cleanDocId = String(params.docId || '').trim().slice(0, 180);
  if (!cleanDocId) {
    throw new Error('Document ID is required.');
  }
  const meta = extractIndexedMeta(params.payload);

  try {
    const userRow = await getOrCreateUser(params.uid, params.email, params.displayName);
    const now = new Date();
    const [saved] = await db
      .insert(platformRecords)
      .values({
        userId: userRow.id,
        collectionName: params.collectionName,
        docId: cleanDocId,
        title: meta.title,
        stage: meta.stage,
        grade: meta.grade,
        subject: meta.subject,
        payload: params.payload,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [platformRecords.collectionName, platformRecords.docId],
        set: {
          title: meta.title,
          stage: meta.stage,
          grade: meta.grade,
          subject: meta.subject,
          payload: params.payload,
          updatedAt: now,
        },
      })
      .returning({
        id: platformRecords.id,
        collectionName: platformRecords.collectionName,
        docId: platformRecords.docId,
        updatedAt: platformRecords.updatedAt,
      });

    void mirrorToExternalSupabaseIfConfigured('upsert', {
      collectionName: params.collectionName,
      docId: cleanDocId,
      payload: params.payload,
      meta,
    });

    return saved;
  } catch (error) {
    console.error('Failed to upsert platform SQL record:', error);
    throw new Error('Database write failed. Please try again later.', { cause: error });
  }
}

export async function deletePlatformRecord(params: {
  collectionName: string;
  docId: string;
}) {
  if (!ALLOWED_SQL_PLATFORM_COLLECTIONS.has(params.collectionName)) {
    throw new Error('Invalid collection name.');
  }
  const cleanDocId = String(params.docId || '').trim().slice(0, 180);
  if (!cleanDocId) {
    throw new Error('Document ID is required.');
  }

  try {
    await db
      .delete(platformRecords)
      .where(
        and(
          eq(platformRecords.collectionName, params.collectionName),
          eq(platformRecords.docId, cleanDocId)
        )
      );

    void mirrorToExternalSupabaseIfConfigured('delete', {
      collectionName: params.collectionName,
      docId: cleanDocId,
    });
  } catch (error) {
    console.error('Failed to delete platform SQL record:', error);
    throw new Error('Database delete failed. Please try again later.', { cause: error });
  }
}

export async function listPlatformRecords(params: {
  collectionName?: string;
  limit?: number;
}) {
  const safeLimit = Math.min(250, Math.max(1, Number(params.limit) || 100));
  if (params.collectionName && !ALLOWED_SQL_PLATFORM_COLLECTIONS.has(params.collectionName)) {
    throw new Error('Invalid collection name.');
  }
  try {
    if (params.collectionName) {
      return await db
        .select({
          id: platformRecords.id,
          collectionName: platformRecords.collectionName,
          docId: platformRecords.docId,
          title: platformRecords.title,
          stage: platformRecords.stage,
          grade: platformRecords.grade,
          subject: platformRecords.subject,
          payload: platformRecords.payload,
          updatedAt: platformRecords.updatedAt,
        })
        .from(platformRecords)
        .where(eq(platformRecords.collectionName, params.collectionName))
        .orderBy(desc(platformRecords.updatedAt))
        .limit(safeLimit);
    }

    return await db
      .select({
        id: platformRecords.id,
        collectionName: platformRecords.collectionName,
        docId: platformRecords.docId,
        title: platformRecords.title,
        stage: platformRecords.stage,
        grade: platformRecords.grade,
        subject: platformRecords.subject,
        payload: platformRecords.payload,
        updatedAt: platformRecords.updatedAt,
      })
      .from(platformRecords)
      .orderBy(desc(platformRecords.updatedAt))
      .limit(safeLimit);
  } catch (error) {
    console.error('Failed to query platform SQL records:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function batchSyncPlatformCollections(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  collections: Record<string, Array<Record<string, unknown>>>;
  saveSnapshot?: boolean;
  snapshotLabel?: string;
}) {
  try {
    const userRow = await getOrCreateUser(params.uid, params.email, params.displayName);
    const now = new Date();
    let totalUpserted = 0;

    for (const [colName, docs] of Object.entries(params.collections || {})) {
      if (!ALLOWED_SQL_PLATFORM_COLLECTIONS.has(colName) || !Array.isArray(docs)) continue;
      const chunkRows = docs
        .filter((d) => d && typeof d === 'object')
        .map((d, idx) => {
          const docId = String(d.id || d.docId || `${colName}_${idx}`).trim().slice(0, 180);
          const meta = extractIndexedMeta(d);
          return {
            userId: userRow.id,
            collectionName: colName,
            docId,
            title: meta.title,
            stage: meta.stage,
            grade: meta.grade,
            subject: meta.subject,
            payload: d,
            createdAt: now,
            updatedAt: now,
          };
        });

      for (let i = 0; i < chunkRows.length; i += 40) {
        const slice = chunkRows.slice(i, i + 40);
        await db
          .insert(platformRecords)
          .values(slice)
          .onConflictDoUpdate({
            target: [platformRecords.collectionName, platformRecords.docId],
            set: {
              title: sql`excluded.title`,
              stage: sql`excluded.stage`,
              grade: sql`excluded.grade`,
              subject: sql`excluded.subject`,
              payload: sql`excluded.payload`,
              updatedAt: now,
            },
          });
        totalUpserted += slice.length;
      }
    }

    let snapshotId: number | null = null;
    if (params.saveSnapshot) {
      const [snap] = await db
        .insert(platformSyncSnapshots)
        .values({
          userId: userRow.id,
          label: (params.snapshotLabel || 'لقطة مزامنة كاملة').trim().slice(0, 140),
          recordCount: totalUpserted,
          payload: params.collections as Record<string, unknown>,
          createdAt: now,
        })
        .returning({ id: platformSyncSnapshots.id });
      snapshotId = snap?.id ?? null;
    }

    return { totalUpserted, snapshotId };
  } catch (error) {
    console.error('Failed to batch sync platform SQL records:', error);
    throw new Error('Database batch sync failed. Please try again later.', { cause: error });
  }
}

export async function getSqlDatabaseSummary() {
  try {
    const counts = await db
      .select({
        collectionName: platformRecords.collectionName,
        total: sql<number>`count(*)::int`,
      })
      .from(platformRecords)
      .groupBy(platformRecords.collectionName);

    const latestSnapshots = await db
      .select({
        id: platformSyncSnapshots.id,
        label: platformSyncSnapshots.label,
        recordCount: platformSyncSnapshots.recordCount,
        createdAt: platformSyncSnapshots.createdAt,
      })
      .from(platformSyncSnapshots)
      .orderBy(desc(platformSyncSnapshots.createdAt))
      .limit(10);

    return {
      counts,
      latestSnapshots,
      externalSupabaseConfigured: Boolean(getSafeExternalSupabaseConfig()),
    };
  } catch (error) {
    console.error('Failed to query SQL summary:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getLatestSqlSyncSnapshot() {
  try {
    const rows = await db
      .select({
        id: platformSyncSnapshots.id,
        label: platformSyncSnapshots.label,
        recordCount: platformSyncSnapshots.recordCount,
        payload: platformSyncSnapshots.payload,
        createdAt: platformSyncSnapshots.createdAt,
      })
      .from(platformSyncSnapshots)
      .orderBy(desc(platformSyncSnapshots.createdAt))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Failed to load latest SQL snapshot:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
