import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ChartEvent,
  ChartNote,
  CommunitySong,
  CommunityWeek,
  CompactNoteTuple,
  NoteDirection,
  ParsedChart,
} from './types';

export interface FirestoreNoteMap {
  t: number;
  l: number;
  s: number;
  k?: string;
}

export interface FirestoreEventMap {
  t: number;
  e: string;
  vStr?: string;
}

const SONGS_COLLECTION = 'community_songs';
const WEEKS_COLLECTION = 'community_weeks';
const LIKES_COLLECTION = 'community_likes';

function clampStr(value: string | undefined | null, fallback: string, maxLen: number): string {
  const cleaned = String(value ?? '').trim() || fallback;
  return cleaned.slice(0, maxLen);
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `item_${Date.now()}`;
}

export function chartNotesToCompactTuples(notes: ChartNote[], maxNotes = 4500): CompactNoteTuple[] {
  const sorted = [...notes].sort((a, b) => a.timeMs - b.timeMs).slice(0, maxNotes);
  return sorted.map((n) => {
    const t = Math.max(0, Math.round(n.timeMs));
    const l = Math.max(0, Math.round(n.lane));
    const s = Math.max(0, Math.round(n.sustainLengthMs || 0));
    if (n.kind && n.kind !== 'normal') {
      return [t, l, s, String(n.kind).slice(0, 32)];
    }
    return [t, l, s];
  });
}

export function compactTuplesToChartNotes(
  tuples: CompactNoteTuple[],
  keyCount = 4
): ChartNote[] {
  const kc = Math.max(1, Math.min(512, Math.round(keyCount)));
  return tuples.map((tuple, idx) => {
    const timeMs = Math.max(0, Number(tuple[0]) || 0);
    const lane = Math.max(0, Math.round(Number(tuple[1]) || 0));
    const sustainLengthMs = Math.max(0, Number(tuple[2]) || 0);
    const kind = typeof tuple[3] === 'string' && tuple[3] ? tuple[3] : 'normal';
    const isPlayer = lane < kc;
    const localLane = isPlayer ? lane : lane - kc;
    const direction = (((localLane % 4) + 4) % 4) as NoteDirection;
    return {
      id: `cn-${idx}-${timeMs}-${lane}`,
      timeMs,
      lane,
      direction,
      isPlayer,
      sustainLengthMs,
      kind,
      hit: false,
      missed: false,
      sustainProgressMs: 0,
      holding: false,
      sustainCompleted: false,
    };
  });
}

export function sanitizeNoteMapsForFirestore(
  tuples: CompactNoteTuple[],
  maxNotes = 4500
): FirestoreNoteMap[] {
  return tuples.slice(0, maxNotes).map((tuple) => {
    const item: FirestoreNoteMap = {
      t: Math.max(0, Math.round(Number(tuple[0]) || 0)),
      l: Math.max(0, Math.round(Number(tuple[1]) || 0)),
      s: Math.max(0, Math.round(Number(tuple[2]) || 0)),
    };
    if (typeof tuple[3] === 'string' && tuple[3].trim()) {
      item.k = tuple[3].trim().slice(0, 32);
    }
    return item;
  });
}

export function noteMapsToCompactTuples(raw: unknown): CompactNoteTuple[] {
  if (!Array.isArray(raw)) return [];
  const out: CompactNoteTuple[] = [];
  for (const item of raw) {
    if (Array.isArray(item)) {
      const t = Number(item[0]) || 0;
      const l = Number(item[1]) || 0;
      const s = Number(item[2]) || 0;
      if (typeof item[3] === 'string' && item[3]) {
        out.push([t, l, s, item[3]]);
      } else {
        out.push([t, l, s]);
      }
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const t = Number(rec.t) || 0;
      const l = Number(rec.l) || 0;
      const s = Number(rec.s) || 0;
      if (typeof rec.k === 'string' && rec.k) {
        out.push([t, l, s, rec.k]);
      } else {
        out.push([t, l, s]);
      }
    }
  }
  return out;
}

function serializeEventsForFirestore(events: ChartEvent[]): FirestoreEventMap[] {
  return (events || []).slice(0, 300).map((ev) => {
    let vStr = '';
    try {
      vStr = ev.v !== undefined ? JSON.stringify(ev.v).slice(0, 240) : '';
    } catch {
      vStr = '';
    }
    return {
      t: Math.max(0, Math.round(Number(ev.t) || 0)),
      e: String(ev.e || 'Event').slice(0, 64),
      ...(vStr ? { vStr } : {}),
    };
  });
}

function deserializeEvents(raw: unknown): ChartEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const rec = (item || {}) as Record<string, unknown>;
    let parsedV: unknown = undefined;
    if (typeof rec.vStr === 'string' && rec.vStr) {
      try {
        parsedV = JSON.parse(rec.vStr);
      } catch {
        parsedV = rec.vStr;
      }
    } else if ('v' in rec) {
      parsedV = rec.v;
    }
    return {
      t: Number(rec.t) || 0,
      e: String(rec.e || ''),
      v: parsedV,
    };
  });
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export function communitySongToParsedChart(song: CommunitySong): ParsedChart {
  const keyCount = Math.max(1, Math.min(512, Math.round(song.keyCount || 4)));
  const instUrl =
    song.instUrl ||
    '/api/fnf/songs/bopeebo/Inst.mp3';
  const playerVocalsUrl =
    song.voicesUrl ||
    '/api/fnf/songs/bopeebo/Voices-bf.mp3';

  return {
    songId: `community_${song.id}`,
    songName: song.title,
    artist: song.artist || song.authorName,
    charter: song.charter || song.authorName,
    difficulty: song.difficulty || 'hard',
    variation: song.sourceVariation || 'default',
    bpm: Math.max(20, song.bpm || 120),
    timeChanges: [{ t: 0, b: 0, bpm: Math.max(20, song.bpm || 120) }],
    scrollSpeed: Math.max(0.5, song.scrollSpeed || 2.0),
    stageId: song.stageId || 'mainStage',
    playerId: song.playerId || 'bf',
    opponentId: song.opponentId || 'dad',
    girlfriendId: song.girlfriendId || 'gf',
    playerVocalsId: song.playerId || 'bf',
    opponentVocalsId: song.opponentId || 'dad',
    keyCount,
    instUrl,
    playerVocalsUrl,
    opponentVocalsUrl: playerVocalsUrl,
    notes: compactTuplesToChartNotes(song.compactNotes, keyCount),
    events: song.events || [],
    durationMs: Math.max(5000, song.durationMs || 90000),
  };
}

export async function fetchCommunitySongs(limitCount = 40): Promise<CommunitySong[]> {
  try {
    const q = query(
      collection(db, SONGS_COLLECTION),
      orderBy('createdAt', 'desc'),
      orderBy(documentId()),
      limit(Math.min(50, Math.max(1, limitCount)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        title: String(data.title || 'Untitled'),
        artist: String(data.artist || 'Community'),
        charter: String(data.charter || 'Creator'),
        difficulty: String(data.difficulty || 'hard'),
        bpm: Number(data.bpm) || 120,
        scrollSpeed: Number(data.scrollSpeed) || 2.0,
        keyCount: Number(data.keyCount) || 4,
        stageId: String(data.stageId || 'mainStage'),
        playerId: String(data.playerId || 'bf'),
        opponentId: String(data.opponentId || 'dad'),
        girlfriendId: String(data.girlfriendId || 'gf'),
        durationMs: Number(data.durationMs) || 60000,
        noteCount: Number(data.noteCount) || 0,
        sourceSongId: typeof data.sourceSongId === 'string' ? data.sourceSongId : undefined,
        sourceVariation: typeof data.sourceVariation === 'string' ? data.sourceVariation : undefined,
        instUrl: typeof data.instUrl === 'string' ? data.instUrl : undefined,
        voicesUrl: typeof data.voicesUrl === 'string' ? data.voicesUrl : undefined,
        compactNotes: noteMapsToCompactTuples(data.compactNotes),
        events: deserializeEvents(data.events),
        authorUid: String(data.authorUid || ''),
        authorName: String(data.authorName || 'Player'),
        authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : undefined,
        likesCount: Number(data.likesCount) || 0,
        playsCount: Number(data.playsCount) || 0,
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, SONGS_COLLECTION);
  }
}

export async function fetchCommunitySongById(songId: string): Promise<CommunitySong | null> {
  const path = `${SONGS_COLLECTION}/${songId}`;
  try {
    const snap = await getDoc(doc(db, SONGS_COLLECTION, songId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      id: snap.id,
      title: String(data.title || 'Untitled'),
      artist: String(data.artist || 'Community'),
      charter: String(data.charter || 'Creator'),
      difficulty: String(data.difficulty || 'hard'),
      bpm: Number(data.bpm) || 120,
      scrollSpeed: Number(data.scrollSpeed) || 2.0,
      keyCount: Number(data.keyCount) || 4,
      stageId: String(data.stageId || 'mainStage'),
      playerId: String(data.playerId || 'bf'),
      opponentId: String(data.opponentId || 'dad'),
      girlfriendId: String(data.girlfriendId || 'gf'),
      durationMs: Number(data.durationMs) || 60000,
      noteCount: Number(data.noteCount) || 0,
      sourceSongId: typeof data.sourceSongId === 'string' ? data.sourceSongId : undefined,
      sourceVariation: typeof data.sourceVariation === 'string' ? data.sourceVariation : undefined,
      instUrl: typeof data.instUrl === 'string' ? data.instUrl : undefined,
      voicesUrl: typeof data.voicesUrl === 'string' ? data.voicesUrl : undefined,
      compactNotes: noteMapsToCompactTuples(data.compactNotes),
      events: deserializeEvents(data.events),
      authorUid: String(data.authorUid || ''),
      authorName: String(data.authorName || 'Player'),
      authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : undefined,
      likesCount: Number(data.likesCount) || 0,
      playsCount: Number(data.playsCount) || 0,
      createdAtMs: tsToMs(data.createdAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchCommunityWeeks(limitCount = 30): Promise<CommunityWeek[]> {
  try {
    const q = query(
      collection(db, WEEKS_COLLECTION),
      orderBy('createdAt', 'desc'),
      orderBy(documentId()),
      limit(Math.min(40, Math.max(1, limitCount)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        title: String(data.title || 'Community Week'),
        description: String(data.description || ''),
        bannerColor: String(data.bannerColor || '#ff2a6d'),
        songIds: Array.isArray(data.songIds) ? data.songIds.map(String) : [],
        songSummaries: Array.isArray(data.songSummaries)
          ? (data.songSummaries as CommunityWeek['songSummaries'])
          : [],
        authorUid: String(data.authorUid || ''),
        authorName: String(data.authorName || 'Player'),
        authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : undefined,
        likesCount: Number(data.likesCount) || 0,
        playsCount: Number(data.playsCount) || 0,
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, WEEKS_COLLECTION);
  }
}

export async function fetchUserLikedIds(): Promise<Set<string>> {
  const uid = auth.currentUser?.uid;
  if (!uid) return new Set();
  try {
    const q = query(
      collection(db, LIKES_COLLECTION),
      where('userId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return `${String(data.targetType)}:${String(data.targetId)}`;
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, LIKES_COLLECTION);
  }
}

export async function publishCommunitySong(
  chart: ParsedChart,
  metaOverride?: { title?: string; artist?: string; charter?: string }
): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to publish songs.');
  }

  const tuples = chartNotesToCompactTuples(chart.notes, 4500);
  const compactNotes = sanitizeNoteMapsForFirestore(tuples, 4500);
  const events = serializeEventsForFirestore(chart.events);
  const id = sanitizeDocId(`song_${Date.now()}_${user.uid.slice(0, 6)}`);
  const docPath = `${SONGS_COLLECTION}/${id}`;

  const payload: Record<string, unknown> = {
    title: clampStr(metaOverride?.title || chart.songName, 'Custom Mix', 100),
    artist: clampStr(metaOverride?.artist || chart.artist, user.displayName || 'Community Artist', 100),
    charter: clampStr(metaOverride?.charter || chart.charter || user.displayName, 'Creator', 100),
    difficulty: clampStr(chart.difficulty, 'hard', 32),
    bpm: Math.max(10, Math.min(10000, Number(chart.bpm) || 120)),
    scrollSpeed: Math.max(0.1, Math.min(20, Number(chart.scrollSpeed) || 2.0)),
    keyCount: Math.max(1, Math.min(512, Math.round(Number(chart.keyCount) || 4))),
    stageId: clampStr(chart.stageId, 'mainStage', 64),
    playerId: clampStr(chart.playerId, 'bf', 64),
    opponentId: clampStr(chart.opponentId, 'dad', 64),
    girlfriendId: clampStr(chart.girlfriendId, 'gf', 64),
    durationMs: Math.max(1000, Math.min(3600000, Math.round(chart.durationMs || 60000))),
    noteCount: Math.max(0, Math.min(50000, compactNotes.length)),
    compactNotes,
    events,
    authorUid: user.uid,
    authorName: clampStr(user.displayName, 'Funkin Creator', 80),
    likesCount: 0,
    playsCount: 0,
    createdAt: serverTimestamp(),
  };

  if (chart.songId) payload.sourceSongId = clampStr(chart.songId, 'bopeebo', 64);
  if (chart.variation) payload.sourceVariation = clampStr(chart.variation, 'default', 32);
  if (chart.instUrl && !chart.instUrl.startsWith('blob:')) {
    payload.instUrl = clampStr(chart.instUrl, '', 500);
  }
  if (chart.playerVocalsUrl && !chart.playerVocalsUrl.startsWith('blob:')) {
    payload.voicesUrl = clampStr(chart.playerVocalsUrl, '', 500);
  }
  if (user.photoURL) {
    payload.authorPhotoUrl = clampStr(user.photoURL, '', 500);
  }

  try {
    await setDoc(doc(db, SONGS_COLLECTION, id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function publishCommunityWeek(input: {
  title: string;
  description: string;
  bannerColor: string;
  songs: CommunitySong[];
}): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to publish weeks.');
  }

  const chosen = input.songs.slice(0, 8);
  if (chosen.length === 0) {
    throw new Error('Pick at least 1 community song for the week.');
  }

  const id = sanitizeDocId(`week_${Date.now()}_${user.uid.slice(0, 6)}`);
  const docPath = `${WEEKS_COLLECTION}/${id}`;
  const validColor = /^#[0-9a-fA-F]{3,8}$/.test(input.bannerColor.trim())
    ? input.bannerColor.trim()
    : '#ff2a6d';

  const payload: Record<string, unknown> = {
    title: clampStr(input.title, 'Custom Community Week', 100),
    description: String(input.description || '').trim().slice(0, 400),
    bannerColor: validColor,
    songIds: chosen.map((s) => s.id),
    songSummaries: chosen.map((s) => ({
      id: s.id,
      title: clampStr(s.title, 'Track', 100),
      bpm: Number(s.bpm) || 120,
      keyCount: Number(s.keyCount) || 4,
      opponentId: clampStr(s.opponentId, 'dad', 64),
    })),
    authorUid: user.uid,
    authorName: clampStr(user.displayName, 'Funkin Creator', 80),
    likesCount: 0,
    playsCount: 0,
    createdAt: serverTimestamp(),
  };

  if (user.photoURL) {
    payload.authorPhotoUrl = clampStr(user.photoURL, '', 500);
  }

  try {
    await setDoc(doc(db, WEEKS_COLLECTION, id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function toggleLikeCommunityItem(
  targetType: 'song' | 'week',
  targetId: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with Google to like community creations.');
  }
  const colName = targetType === 'song' ? SONGS_COLLECTION : WEEKS_COLLECTION;
  const likeId = `${targetType}_${targetId}_${user.uid}`;
  const targetRef = doc(db, colName, targetId);
  const likeRef = doc(db, LIKES_COLLECTION, likeId);

  try {
    return await runTransaction(db, async (tx) => {
      const [targetSnap, likeSnap] = await Promise.all([tx.get(targetRef), tx.get(likeRef)]);
      if (!targetSnap.exists()) throw new Error('Target item no longer exists.');
      const curLikes = Number(targetSnap.data()?.likesCount || 0);

      if (likeSnap.exists()) {
        tx.delete(likeRef);
        tx.update(targetRef, { likesCount: Math.max(0, curLikes - 1) });
        return false;
      } else {
        tx.set(likeRef, {
          userId: user.uid,
          targetType,
          targetId,
          createdAt: serverTimestamp(),
        });
        tx.update(targetRef, { likesCount: curLikes + 1 });
        return true;
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${colName}/${targetId}`);
  }
}

export async function incrementPlayCount(
  targetType: 'song' | 'week',
  targetId: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const colName = targetType === 'song' ? SONGS_COLLECTION : WEEKS_COLLECTION;
  const path = `${colName}/${targetId}`;
  try {
    await updateDoc(doc(db, colName, targetId), { playsCount: increment(1) });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCommunityItem(
  targetType: 'song' | 'week',
  targetId: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in to delete your content.');
  }
  const colName = targetType === 'song' ? SONGS_COLLECTION : WEEKS_COLLECTION;
  const path = `${colName}/${targetId}`;
  try {
    await deleteDoc(doc(db, colName, targetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
