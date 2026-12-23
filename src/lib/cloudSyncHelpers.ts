import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import type { StudentAchievementState, StudentQuestion } from '../types';

export interface CloudPulseEntry {
  id: string;
  studentId: string;
  studentName: string;
  rating: 'great' | 'partial' | 'confused';
  note?: string;
  date: string;
}

const PULSE_SUBJECT = 'استطلاع الحصة';
const PULSE_PREFIX = '[استطلاع فهم:';

/**
 * Syncs a student's 10-second post-session understanding check straight to Firestore
 * using the existing `studentQuestions` collection (strictly valid under current rules).
 */
export async function syncSessionPulseToCloud(params: {
  studentId: string;
  studentName: string;
  studentUid: string;
  grade: string;
  rating: 'great' | 'partial' | 'confused';
  note?: string;
}): Promise<boolean> {
  const dateIso = new Date().toISOString().slice(0, 10);
  const label =
    params.rating === 'confused'
      ? 'محتاج إعادة شرح'
      : params.rating === 'partial'
      ? 'فهمت جزء'
      : 'فهمت ممتاز';
  const cleanNote = (params.note || '').trim();
  const questionText = `${PULSE_PREFIX}${params.rating}] ${label}${cleanNote ? ` — ${cleanNote}` : ''}`.slice(0, 2500);
  const id = `pulse_${params.studentId}_${Date.now()}`.slice(0, 120);

  // Always cache locally for instant feedback
  try {
    const raw = localStorage.getItem('session_pulse_feed');
    const feed = raw ? (JSON.parse(raw) as CloudPulseEntry[]) : [];
    const localEntry: CloudPulseEntry = {
      id,
      studentId: params.studentId,
      studentName: params.studentName,
      rating: params.rating,
      note: cleanNote,
      date: dateIso,
    };
    localStorage.setItem('session_pulse_feed', JSON.stringify([localEntry, ...feed.slice(0, 49)]));
  } catch {
    // ignore storage errors
  }

  if (!params.studentUid) return false;
  try {
    const payload: StudentQuestion = {
      id,
      studentId: params.studentId,
      studentName: params.studentName,
      studentUid: params.studentUid,
      grade: params.grade || 'عام',
      subject: PULSE_SUBJECT,
      lesson: dateIso,
      questionText,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'studentQuestions', id), payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads post-session understanding checks from Firestore (with localStorage fallback).
 */
export async function loadCloudPulseFeed(): Promise<CloudPulseEntry[]> {
  const parsed: CloudPulseEntry[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, 'studentQuestions'), where('subject', '==', PULSE_SUBJECT))
    );
    snap.docs.forEach((d) => {
      const data = d.data() as StudentQuestion;
      if (!data.questionText || !data.questionText.startsWith(PULSE_PREFIX)) return;
      const ratingMatch = data.questionText.match(/^\[استطلاع فهم:(great|partial|confused)\]/);
      const rating = (ratingMatch?.[1] as CloudPulseEntry['rating']) || 'partial';
      const noteParts = data.questionText.split('—');
      const note = noteParts.length > 1 ? noteParts.slice(1).join('—').trim() : '';
      parsed.push({
        id: data.id,
        studentId: data.studentId,
        studentName: data.studentName,
        rating,
        note,
        date: (data.lesson || data.createdAt || '').slice(0, 10),
      });
    });
    parsed.sort((a, b) => b.date.localeCompare(a.date));
  } catch {
    // Fall back to local cache gracefully
  }

  if (parsed.length > 0) return parsed.slice(0, 30);
  try {
    const raw = localStorage.getItem('session_pulse_feed');
    return raw ? (JSON.parse(raw) as CloudPulseEntry[]) : [];
  } catch {
    return [];
  }
}

/**
 * Persists a lightweight student activity marker (e.g., focus:YYYY-MM-DD or radar:lessonId)
 * inside existing `studentAchievements.completedActivityIds` (allowed by rules).
 */
export async function syncStudentActivityMarkerToCloud(
  studentId: string,
  marker: string
): Promise<boolean> {
  if (!studentId || !marker) return false;
  try {
    const ref = doc(db, 'studentAchievements', studentId);
    const snap = await getDoc(ref);
    const now = new Date().toISOString();
    if (!snap.exists()) {
      const initDoc: StudentAchievementState = {
        studentId,
        points: 0,
        weeklyGoalSessions: 4,
        weeklyCompletedSessions: marker.startsWith('focus:') ? 1 : 0,
        streakDays: marker.startsWith('focus:') ? 1 : 0,
        earnedBadges: [],
        certificates: [],
        savedLibraryIds: [],
        completedActivityIds: [marker],
        recentRewards: [],
        updatedAt: now,
      };
      await setDoc(ref, initDoc);
      return true;
    }
    const existing = snap.data() as StudentAchievementState;
    const prevIds = Array.isArray(existing.completedActivityIds) ? existing.completedActivityIds : [];
    if (prevIds.includes(marker)) return true;
    const nextIds = [...prevIds, marker].slice(-120);
    const focusDaysCount = nextIds.filter((x) => x.startsWith('focus:')).length;
    await setDoc(ref, {
      ...existing,
      studentId,
      points: typeof existing.points === 'number' ? existing.points : 0,
      completedActivityIds: nextIds,
      weeklyCompletedSessions: Math.max(existing.weeklyCompletedSessions || 0, Math.min(7, focusDaysCount)),
      streakDays: marker.startsWith('focus:')
        ? Math.max(existing.streakDays || 0, Math.min(30, focusDaysCount))
        : existing.streakDays || 0,
      updatedAt: now,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads cloud-synced activity markers (`focus:*` or `radar:*`) for a student.
 */
export async function loadStudentActivityMarkersFromCloud(studentId: string): Promise<string[]> {
  if (!studentId) return [];
  try {
    const snap = await getDoc(doc(db, 'studentAchievements', studentId));
    if (!snap.exists()) return [];
    const data = snap.data() as StudentAchievementState;
    return Array.isArray(data.completedActivityIds) ? data.completedActivityIds : [];
  } catch {
    return [];
  }
}
