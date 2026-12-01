import type {
  AssistantActionLogEntry,
  AssistantConversation,
  AssistantFavoriteCommand,
  AssistantGeneratedArtifact,
  BackupHistoryRecord,
  DashboardTask,
  NotificationHistoryEntry,
  SystemErrorLogEntry,
} from '../types';

export interface PendingSyncOp {
  id: string;
  collection: string;
  docId: string;
  action: 'set' | 'delete';
  payload?: Record<string, unknown>;
  label: string;
  createdAt: string;
  attempts: number;
}

const STORAGE_KEY = 'mr_ahmed_aboo_pending_sync_v1';
const LOCAL_DRAFT_PREFIX = 'mr_ahmed_aboo_draft_';
const LAST_SYNC_KEY = 'mr_ahmed_aboo_last_sync_at';

const IDB_NAME = 'mr_ahmed_aboo_idb_v1';
const IDB_VERSION = 3;
const IDB_STORE = 'snapshots';
const STORE_CONVERSATIONS = 'assistant_conversations';
const STORE_ACTION_LOGS = 'assistant_action_logs';
const STORE_ARTIFACTS = 'assistant_files';
const STORE_FAVORITES = 'assistant_favorites';
const STORE_BACKUPS = 'backup_history';
const STORE_DASHBOARD_TASKS = 'dashboard_tasks';
const STORE_NOTIFICATION_HISTORY = 'notification_history';
const VERIFIED_SAVE_KEY = 'mr_aboo_verified_idb_save_v1';
const SYSTEM_ERRORS_KEY = 'mr_aboo_system_errors_v1';

function hasWindow(): boolean {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
}

export function getPendingSyncOps(): PendingSyncOp[] {
  if (!hasWindow()) return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingSyncOp[]) : [];
  } catch {
    return [];
  }
}

export function enqueuePendingSync(
  op: Omit<PendingSyncOp, 'id' | 'createdAt' | 'attempts'>
): PendingSyncOp {
  const list = getPendingSyncOps();
  const filtered = list.filter(
    (item) => !(item.collection === op.collection && item.docId === op.docId)
  );
  const newOp: PendingSyncOp = {
    ...op,
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  filtered.push(newOp);
  if (hasWindow()) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      window.dispatchEvent(new CustomEvent('mr-aboo-sync-changed'));
    } catch {
      // Ignore storage quota errors
    }
  }
  return newOp;
}

export function removePendingSync(id: string) {
  if (!hasWindow()) return;
  const list = getPendingSyncOps().filter((item) => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('mr-aboo-sync-changed'));
  } catch {
    // Ignore
  }
}

export function clearAllPendingSync() {
  if (!hasWindow()) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('mr-aboo-sync-changed'));
  } catch {
    // Ignore
  }
}

export function saveLocalDraft(key: string, data: unknown) {
  if (!hasWindow()) return;
  try {
    localStorage.setItem(
      `${LOCAL_DRAFT_PREFIX}${key}`,
      JSON.stringify({ data, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalDraft<T>(key: string): T | null {
  if (!hasWindow()) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_DRAFT_PREFIX}${key}`);
    if (!raw) return null;
    return (JSON.parse(raw) as { data: T }).data;
  } catch {
    return null;
  }
}

export function clearLocalDraft(key: string) {
  if (!hasWindow()) return;
  try {
    localStorage.removeItem(`${LOCAL_DRAFT_PREFIX}${key}`);
  } catch {
    // Ignore
  }
}

export function setLastSyncTimestamp(iso = new Date().toISOString()) {
  if (!hasWindow()) return;
  try {
    localStorage.setItem(LAST_SYNC_KEY, iso);
    window.dispatchEvent(new CustomEvent('mr-aboo-sync-changed'));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastSyncTimestamp(): string | null {
  if (!hasWindow()) return null;
  try {
    return localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

function openPlatformIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
        db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ACTION_LOGS)) {
        db.createObjectStore(STORE_ACTION_LOGS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ARTIFACTS)) {
        db.createObjectStore(STORE_ARTIFACTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FAVORITES)) {
        db.createObjectStore(STORE_FAVORITES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
        db.createObjectStore(STORE_BACKUPS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_DASHBOARD_TASKS)) {
        db.createObjectStore(STORE_DASHBOARD_TASKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_NOTIFICATION_HISTORY)) {
        db.createObjectStore(STORE_NOTIFICATION_HISTORY, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
  });
}

function markVerifiedLocalSave(label: string) {
  if (!hasWindow()) return;
  try {
    const info = { savedAt: new Date().toISOString(), label, engine: 'indexeddb' as const };
    localStorage.setItem(VERIFIED_SAVE_KEY, JSON.stringify(info));
    window.dispatchEvent(new CustomEvent('mr-aboo-sync-changed'));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastVerifiedSaveInfo(): { savedAt: string; label: string; engine: 'indexeddb' | 'none' } | null {
  if (!hasWindow()) return null;
  try {
    const raw = localStorage.getItem(VERIFIED_SAVE_KEY);
    return raw ? (JSON.parse(raw) as { savedAt: string; label: string; engine: 'indexeddb' | 'none' }) : null;
  } catch {
    return null;
  }
}

export function recordSystemError(source: string, err: unknown) {
  if (!hasWindow()) return;
  const message = err instanceof Error ? err.message : String(err || 'خطأ غير محدد');
  try {
    const raw = localStorage.getItem(SYSTEM_ERRORS_KEY);
    const list = raw ? (JSON.parse(raw) as SystemErrorLogEntry[]) : [];
    const entry: SystemErrorLogEntry = {
      id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      source,
      message,
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...list].slice(0, 30);
    localStorage.setItem(SYSTEM_ERRORS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('mr-aboo-sync-changed'));
  } catch {
    // Ignore
  }
}

export function getSystemErrorLog(): SystemErrorLogEntry[] {
  if (!hasWindow()) return [];
  try {
    const raw = localStorage.getItem(SYSTEM_ERRORS_KEY);
    return raw ? (JSON.parse(raw) as SystemErrorLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function clearSystemErrorLog() {
  if (!hasWindow()) return;
  try {
    localStorage.removeItem(SYSTEM_ERRORS_KEY);
    window.dispatchEvent(new CustomEvent('mr-aboo-sync-changed'));
  } catch {
    // Ignore
  }
}

export async function saveIdbSnapshot<T>(key: string, data: T): Promise<void> {
  try {
    const idb = await openPlatformIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ key, data, updatedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
    markVerifiedLocalSave(`حفظ ${key}`);
  } catch (err) {
    recordSystemError(`IDB:${key}`, err);
  }
}

export async function loadIdbSnapshot<T>(
  key: string
): Promise<{ data: T; updatedAt: string } | null> {
  try {
    const idb = await openPlatformIdb();
    const res = await new Promise<
      { key: string; data: T; updatedAt: string } | undefined
    >((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () =>
        resolve(req.result as { key: string; data: T; updatedAt: string } | undefined);
      req.onerror = () => reject(req.error);
    });
    idb.close();
    return res ? { data: res.data, updatedAt: res.updatedAt } : null;
  } catch {
    return null;
  }
}

export async function listIdbSnapshotInfo(): Promise<
  Array<{ key: string; updatedAt: string }>
> {
  try {
    const idb = await openPlatformIdb();
    const res = await new Promise<Array<{ key: string; updatedAt: string }>>(
      (resolve, reject) => {
        const tx = idb.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = (req.result || []) as Array<{ key: string; updatedAt: string }>;
          resolve(rows.map((r) => ({ key: r.key, updatedAt: r.updatedAt })));
        };
        req.onerror = () => reject(req.error);
      }
    );
    idb.close();
    return res;
  } catch {
    return [];
  }
}

export async function upsertOfflineSnapshotRecord(
  collectionKey: string,
  record: Record<string, unknown>,
  idField = 'id'
): Promise<void> {
  if (collectionKey === 'settings') {
    const docId = String(record[idField] || record.docId || 'platform');
    if (docId === 'platform') {
      await saveIdbSnapshot('settings', record);
    }
    return;
  }
  const snap = await loadIdbSnapshot<Array<Record<string, unknown>>>(collectionKey);
  const existing = Array.isArray(snap?.data) ? snap.data : [];
  const targetId = String(record[idField] || '');
  if (!targetId) return;
  const idx = existing.findIndex((item) => String(item[idField] || '') === targetId);
  const next = [...existing];
  if (idx >= 0) {
    next[idx] = record;
  } else {
    next.unshift(record);
  }
  await saveIdbSnapshot(collectionKey, next);
}

export async function removeOfflineSnapshotRecord(
  collectionKey: string,
  docId: string,
  idField = 'id'
): Promise<void> {
  const snap = await loadIdbSnapshot<Array<Record<string, unknown>>>(collectionKey);
  if (!snap || !Array.isArray(snap.data)) return;
  const next = snap.data.filter((item) => String(item[idField] || '') !== docId);
  await saveIdbSnapshot(collectionKey, next);
}

// Generic IndexedDB Store Helpers with localStorage fallback
async function idbGetAll<T>(storeName: string, lsFallbackKey: string): Promise<T[]> {
  try {
    const idb = await openPlatformIdb();
    const res = await new Promise<T[]>((resolve, reject) => {
      const tx = idb.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => reject(req.error);
    });
    idb.close();
    return res;
  } catch {
    if (!hasWindow()) return [];
    try {
      const raw = localStorage.getItem(lsFallbackKey);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }
}

async function idbPut<T extends { id: string }>(
  storeName: string,
  lsFallbackKey: string,
  item: T
): Promise<void> {
  try {
    const idb = await openPlatformIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
    markVerifiedLocalSave(storeName);
  } catch {
    if (!hasWindow()) return;
    try {
      const raw = localStorage.getItem(lsFallbackKey);
      const list = raw ? (JSON.parse(raw) as T[]) : [];
      const next = [item, ...list.filter((x) => x.id !== item.id)];
      localStorage.setItem(lsFallbackKey, JSON.stringify(next));
    } catch {
      // Ignore quota
    }
  }
}

async function idbDelete(
  storeName: string,
  lsFallbackKey: string,
  id: string
): Promise<void> {
  try {
    const idb = await openPlatformIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
  } catch {
    if (!hasWindow()) return;
    try {
      const raw = localStorage.getItem(lsFallbackKey);
      const list = raw ? (JSON.parse(raw) as Array<{ id: string }>) : [];
      localStorage.setItem(
        lsFallbackKey,
        JSON.stringify(list.filter((x) => x.id !== id))
      );
    } catch {
      // Ignore
    }
  }
}

export async function loadAssistantConversations(): Promise<AssistantConversation[]> {
  const rows = await idbGetAll<AssistantConversation>(
    STORE_CONVERSATIONS,
    'mr_aboo_assistant_convs_v1'
  );
  return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveAssistantConversation(conv: AssistantConversation): Promise<void> {
  await idbPut(STORE_CONVERSATIONS, 'mr_aboo_assistant_convs_v1', conv);
}

export async function deleteAssistantConversation(id: string): Promise<void> {
  await idbDelete(STORE_CONVERSATIONS, 'mr_aboo_assistant_convs_v1', id);
}

export async function loadAssistantActionLogs(): Promise<AssistantActionLogEntry[]> {
  const rows = await idbGetAll<AssistantActionLogEntry>(
    STORE_ACTION_LOGS,
    'mr_aboo_assistant_logs_v1'
  );
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveAssistantActionLog(log: AssistantActionLogEntry): Promise<void> {
  await idbPut(STORE_ACTION_LOGS, 'mr_aboo_assistant_logs_v1', log);
}

export async function loadAssistantArtifacts(): Promise<AssistantGeneratedArtifact[]> {
  const rows = await idbGetAll<AssistantGeneratedArtifact>(
    STORE_ARTIFACTS,
    'mr_aboo_assistant_files_v1'
  );
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveAssistantArtifact(
  artifact: AssistantGeneratedArtifact
): Promise<void> {
  await idbPut(STORE_ARTIFACTS, 'mr_aboo_assistant_files_v1', artifact);
}

export async function deleteAssistantArtifact(id: string): Promise<void> {
  await idbDelete(STORE_ARTIFACTS, 'mr_aboo_assistant_files_v1', id);
}

export async function loadAssistantFavorites(): Promise<AssistantFavoriteCommand[]> {
  const rows = await idbGetAll<AssistantFavoriteCommand>(
    STORE_FAVORITES,
    'mr_aboo_assistant_favs_v1'
  );
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveAssistantFavorite(fav: AssistantFavoriteCommand): Promise<void> {
  await idbPut(STORE_FAVORITES, 'mr_aboo_assistant_favs_v1', fav);
}

export async function deleteAssistantFavorite(id: string): Promise<void> {
  await idbDelete(STORE_FAVORITES, 'mr_aboo_assistant_favs_v1', id);
}

export async function getBackupHistory(): Promise<BackupHistoryRecord[]> {
  const rows = await idbGetAll<BackupHistoryRecord>(
    STORE_BACKUPS,
    'mr_aboo_backup_history_v1'
  );
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function recordBackupEvent(entry: BackupHistoryRecord): Promise<void> {
  await idbPut(STORE_BACKUPS, 'mr_aboo_backup_history_v1', entry);
}

export async function loadDashboardTasks(): Promise<DashboardTask[]> {
  const rows = await idbGetAll<DashboardTask>(
    STORE_DASHBOARD_TASKS,
    'mr_aboo_dashboard_tasks_v1'
  );
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveDashboardTask(task: DashboardTask): Promise<void> {
  await idbPut(STORE_DASHBOARD_TASKS, 'mr_aboo_dashboard_tasks_v1', task);
}

export async function deleteDashboardTask(id: string): Promise<void> {
  await idbDelete(STORE_DASHBOARD_TASKS, 'mr_aboo_dashboard_tasks_v1', id);
}

export async function loadNotificationHistory(): Promise<NotificationHistoryEntry[]> {
  const rows = await idbGetAll<NotificationHistoryEntry>(
    STORE_NOTIFICATION_HISTORY,
    'mr_aboo_notif_history_v1'
  );
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveNotificationHistoryEntry(entry: NotificationHistoryEntry): Promise<void> {
  await idbPut(STORE_NOTIFICATION_HISTORY, 'mr_aboo_notif_history_v1', entry);
}

// ---------- Session Cloud Ops Telemetry (Owner-Only Monitor) & UX Last-Route ----------

export interface CloudOpsMetrics {
  reads: number;
  writes: number;
  cacheHits: number;
  sessionStartedAt: string;
}

const cloudOpsState: CloudOpsMetrics = {
  reads: 0,
  writes: 0,
  cacheHits: 0,
  sessionStartedAt: new Date().toISOString(),
};

export function recordCloudOp(kind: 'read' | 'write' | 'cache', count = 1): void {
  const safeCount = Number.isFinite(count) && count > 0 ? count : 1;
  if (kind === 'read') cloudOpsState.reads += safeCount;
  else if (kind === 'write') cloudOpsState.writes += safeCount;
  else cloudOpsState.cacheHits += safeCount;
}

export function getCloudOpsMetrics(): CloudOpsMetrics {
  return { ...cloudOpsState };
}

export function estimateLocalCacheSizeKb(): number {
  if (!hasWindow()) return 0;
  try {
    let totalBytes = 0;
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('mr_aboo_')) continue;
      const v = localStorage.getItem(k) || '';
      totalBytes += (k.length + v.length) * 2;
    }
    return Math.round(totalBytes / 1024);
  } catch {
    return 0;
  }
}

const LAST_ROUTE_PREFIX = 'mr_aboo_last_route_v1_';

export function saveLastVisitedRoute(uid: string, section: string, subAction?: string): void {
  if (!hasWindow() || !uid) return;
  try {
    localStorage.setItem(
      `${LAST_ROUTE_PREFIX}${uid}`,
      JSON.stringify({ section, subAction: subAction || '', savedAt: Date.now() })
    );
  } catch {
    // ignore storage limits
  }
}

export function loadLastVisitedRoute(uid: string): { section: string; subAction?: string } | null {
  if (!hasWindow() || !uid) return null;
  try {
    const raw = localStorage.getItem(`${LAST_ROUTE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { section?: string; subAction?: string };
    if (!parsed.section) return null;
    return {
      section: parsed.section,
      subAction: parsed.subAction || undefined,
    };
  } catch {
    return null;
  }
}
