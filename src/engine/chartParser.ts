import type { ChartEvent, ChartNote, KeyCount, NoteDirection, ParsedChart, TimeChange } from './types';
import { buildMultiKeyDirections, clampKeyCount } from './inputUtils';

function inferKeyCount(rawKeyCount: unknown, maxRawLane: number): KeyCount {
  if (typeof rawKeyCount === 'number' && Number.isFinite(rawKeyCount) && rawKeyCount >= 1) {
    return clampKeyCount(rawKeyCount);
  }
  if (maxRawLane >= 14) return Math.min(20, Math.max(9, Math.floor((maxRawLane + 2) / 2)));
  if (maxRawLane >= 12) return 7;
  if (maxRawLane >= 8) return 6;
  return 4;
}

export interface VSliceMetadataRaw {
  version?: string;
  songName?: string;
  artist?: string;
  charter?: string;
  timeChanges?: TimeChange[];
  playData?: {
    songVariations?: string[];
    difficulties?: string[];
    characters?: {
      player?: string;
      girlfriend?: string;
      opponent?: string;
      instrumental?: string;
      playerVocals?: string[];
      opponentVocals?: string[];
    };
    stage?: string;
  };
}

export interface VSliceChartRaw {
  version?: string;
  keyCount?: KeyCount;
  scrollSpeed?: Record<string, number> | number;
  events?: ChartEvent[];
  notes?: Record<
    string,
    Array<{
      t: number;
      d: number;
      l?: number;
      k?: string;
    }>
  >;
}

export interface LegacyFNFChartRaw {
  song: {
    song: string;
    bpm: number;
    speed?: number;
    keyCount?: number;
    mania?: number;
    player1?: string;
    player2?: string;
    gfVersion?: string;
    stage?: string;
    events?: Array<[number, unknown, ...unknown[]]>;
    notes: Array<{
      mustHitSection?: boolean;
      gfSection?: boolean;
      altAnim?: boolean;
      bpm?: number;
      changeBPM?: boolean;
      sectionNotes: Array<[number, number, number, string?]>;
    }>;
  };
}

export function parseVSliceChart(
  songId: string,
  metadata: VSliceMetadataRaw,
  chartRaw: VSliceChartRaw,
  difficulty = 'normal',
  variation = 'default'
): ParsedChart {
  const timeChanges: TimeChange[] =
    metadata.timeChanges && metadata.timeChanges.length > 0
      ? metadata.timeChanges
      : [{ t: 0, b: 0, bpm: 120, bt: [4, 4, 4, 4] }];

  const bpm = timeChanges[0]?.bpm ?? 120;

  let scrollSpeed = 1.6;
  if (typeof chartRaw.scrollSpeed === 'number') {
    scrollSpeed = chartRaw.scrollSpeed;
  } else if (chartRaw.scrollSpeed && typeof chartRaw.scrollSpeed === 'object') {
    scrollSpeed =
      chartRaw.scrollSpeed[difficulty] ??
      chartRaw.scrollSpeed['normal'] ??
      Object.values(chartRaw.scrollSpeed)[0] ??
      1.6;
  }

  const diffNotes =
    chartRaw.notes?.[difficulty] ??
    chartRaw.notes?.['normal'] ??
    chartRaw.notes?.[Object.keys(chartRaw.notes || {})[0] || ''] ??
    [];

  const maxRawLane = diffNotes.reduce((m, r) => Math.max(m, Number(r.d) || 0), 0);
  const keyCount = inferKeyCount(chartRaw.keyCount, maxRawLane);
  const dirs = buildMultiKeyDirections(keyCount);

  const notes: ChartNote[] = diffNotes
    .map((raw, idx) => {
      const lane = Math.max(0, Math.min(keyCount * 2 - 1, Number(raw.d) || 0));
      const isPlayer = lane < keyCount;
      const localLane = isPlayer ? lane : lane - keyCount;
      const direction = (dirs[localLane] ?? (localLane % 4)) as NoteDirection;
      return {
        id: `${songId}-${difficulty}-${idx}-${raw.t}-${lane}`,
        timeMs: Number(raw.t) || 0,
        lane,
        direction,
        isPlayer,
        sustainLengthMs: Math.max(0, Number(raw.l) || 0),
        kind: raw.k,
        hit: false,
        missed: false,
        sustainProgressMs: 0,
        holding: false,
        sustainCompleted: false,
      };
    })
    .sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);

  const events: ChartEvent[] = [...(chartRaw.events || [])].sort((a, b) => a.t - b.t);
  const lastNoteEnd = notes.reduce(
    (max, n) => Math.max(max, n.timeMs + n.sustainLengthMs),
    0
  );

  const chars = metadata.playData?.characters;
  return {
    songId,
    songName: metadata.songName || songId,
    artist: metadata.artist || 'Kawai Sprite',
    charter: metadata.charter || 'ninjamuffin99',
    difficulty,
    variation,
    instVariation: chars?.instrumental ?? (variation !== 'default' ? variation : ''),
    bpm,
    timeChanges,
    scrollSpeed,
    stageId: metadata.playData?.stage || 'mainStage',
    playerId: chars?.player || 'bf',
    opponentId: chars?.opponent || 'dad',
    girlfriendId: chars?.girlfriend || 'gf',
    playerVocalsId: chars?.playerVocals?.[0] || chars?.player || 'bf',
    opponentVocalsId: chars?.opponentVocals?.[0] || chars?.opponent || 'dad',
    keyCount,
    notes,
    events,
    durationMs: Math.max(lastNoteEnd + 2500, 15000),
  };
}

export function mapIndieCrossNoteType(noteType: number): string | undefined {
  switch (noteType) {
    case 1:
      return 'blue_bone';
    case 2:
      return 'orange_bone';
    case 3:
    case 9:
    case 10:
      return 'ink';
    case 4:
    case 11:
    case 12:
      return 'hurt';
    case 5:
      return 'parry';
    case 7:
      return 'dodge';
    case 13:
      return 'orange_bone';
    default:
      return undefined;
  }
}

export function parseLegacyFNFChart(
  raw: LegacyFNFChartRaw,
  difficulty = 'normal',
  options?: { indieCrossDataJump?: boolean }
): ParsedChart {
  const s = raw.song;
  let currentBpm = s.bpm || 120;
  const timeChanges: TimeChange[] = [{ t: 0, b: 0, bpm: currentBpm, bt: [4, 4, 4, 4] }];
  const notes: ChartNote[] = [];
  const events: ChartEvent[] = [];

  // In FNF / Vs. Shaggy legacy charts: mania 0=4K, 1=6K, 2=7K, 3=9K
  const maniaKeyMap: Record<number, KeyCount> = { 0: 4, 1: 6, 2: 7, 3: 9, 4: 4, 6: 6, 7: 7, 9: 9 };
  const isIC = Boolean(options?.indieCrossDataJump);
  const maxSectionLane = isIC
    ? 7
    : (s.notes || []).reduce(
        (max, sec) => Math.max(max, ...(sec.sectionNotes || []).map((n) => Number(n[1]) || 0)),
        0
      );
  const legacyKeyCount: KeyCount = isIC
    ? 4
    : typeof s.keyCount === 'number' && s.keyCount >= 1
      ? clampKeyCount(s.keyCount)
      : s.mania !== undefined && maniaKeyMap[s.mania]
        ? maniaKeyMap[s.mania]
        : maxSectionLane >= 14
          ? clampKeyCount(Math.max(9, Math.floor((maxSectionLane + 2) / 2)))
          : maxSectionLane >= 12
            ? 7
            : maxSectionLane >= 8
              ? 6
              : 4;
  const legacyDirs = buildMultiKeyDirections(legacyKeyCount);

  let sectionTime = 0;
  let beatCounter = 0;

  for (let secIdx = 0; secIdx < (s.notes || []).length; secIdx++) {
    const section = s.notes[secIdx];
    if (section.changeBPM && section.bpm && section.bpm !== currentBpm) {
      currentBpm = section.bpm;
      timeChanges.push({ t: sectionTime, b: beatCounter, bpm: currentBpm, bt: [4, 4, 4, 4] });
    }

    const mustHit = section.mustHitSection !== false;
    const gfSec = Boolean(section.gfSection);
    events.push({
      t: sectionTime,
      e: 'FocusCamera',
      v: gfSec ? 2 : mustHit ? 0 : 1,
    });

    for (let nIdx = 0; nIdx < (section.sectionNotes || []).length; nIdx++) {
      const [t, rawLaneVal, sustainLen, kind] = section.sectionNotes[nIdx];
      const rawNum = Number(rawLaneVal);
      if (rawNum < 0 || Number.isNaN(rawNum)) continue;

      const icType = isIC ? Math.floor(rawNum / 8) : 0;
      const effectiveRawLane = isIC ? rawNum % 8 : rawNum;

      const isPlayer = mustHit
        ? effectiveRawLane < legacyKeyCount
        : effectiveRawLane >= legacyKeyCount;
      const localLane = effectiveRawLane % legacyKeyCount;
      const direction = (legacyDirs[localLane] ?? (localLane % 4)) as NoteDirection;
      const lane = isPlayer ? localLane : localLane + legacyKeyCount;

      const autoGf = gfSec && effectiveRawLane < legacyKeyCount;
      const resolvedKind =
        isIC && icType > 0
          ? mapIndieCrossNoteType(icType)
          : kind === 'GF Sing' || (!kind && autoGf)
            ? 'gf'
            : section.altAnim || kind === 'Alt Animation'
              ? 'alt'
              : typeof kind === 'string' && kind.length > 0
                ? kind
                : undefined;

      notes.push({
        id: `legacy-${secIdx}-${nIdx}-${t}-${lane}`,
        timeMs: Number(t) || 0,
        lane,
        direction,
        isPlayer,
        sustainLengthMs: Math.max(0, Number(sustainLen) || 0),
        kind: resolvedKind,
        hit: false,
        missed: false,
        sustainProgressMs: 0,
        holding: false,
        sustainCompleted: false,
      });
    }

    const crochet = (60 / currentBpm) * 1000;
    sectionTime += crochet * 4;
    beatCounter += 4;
  }

  if (Array.isArray(s.events)) {
    for (const rawEv of s.events) {
      if (!Array.isArray(rawEv) || rawEv.length < 2) continue;
      const evTime = Number(rawEv[0]) || 0;
      const payload = rawEv[1];
      if (Array.isArray(payload)) {
        for (const sub of payload) {
          if (Array.isArray(sub) && sub.length >= 1) {
            events.push({
              t: evTime,
              e: String(sub[0]),
              v: {
                value1: sub[1] ?? '',
                value2: sub[2] ?? '',
              },
            });
          }
        }
      } else if (typeof payload === 'string') {
        events.push({
          t: evTime,
          e: payload,
          v: {
            value1: rawEv[2] ?? '',
            value2: rawEv[3] ?? '',
          },
        });
      }
    }
  }

  notes.sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);
  events.sort((a, b) => a.t - b.t);
  const lastNoteEnd = notes.reduce((max, n) => Math.max(max, n.timeMs + n.sustainLengthMs), 0);

  return {
    songId: s.song.toLowerCase().replace(/\s+/g, '-'),
    songName: s.song,
    artist: 'Custom Chart',
    charter: 'Community',
    difficulty,
    variation: 'default',
    bpm: s.bpm || 120,
    timeChanges,
    scrollSpeed: s.speed || 1.8,
    stageId: s.stage || 'mainStage',
    playerId: s.player1 || 'bf',
    opponentId: s.player2 || 'dad',
    girlfriendId: s.gfVersion || 'gf',
    playerVocalsId: 'bf',
    opponentVocalsId: s.player2 || 'dad',
    keyCount: legacyKeyCount,
    notes,
    events,
    durationMs: Math.max(lastNoteEnd + 2500, 15000),
  };
}

export function serializeToVSliceChart(chart: ParsedChart): {
  metadata: VSliceMetadataRaw;
  chart: VSliceChartRaw;
} {
  return {
    metadata: {
      version: '2.2.4',
      songName: chart.songName,
      artist: chart.artist,
      charter: chart.charter,
      timeChanges: chart.timeChanges,
      playData: {
        songVariations: [chart.variation],
        difficulties: [chart.difficulty],
        characters: {
          player: chart.playerId,
          girlfriend: chart.girlfriendId,
          opponent: chart.opponentId,
          playerVocals: [chart.playerVocalsId],
          opponentVocals: [chart.opponentVocalsId],
        },
        stage: chart.stageId,
      },
    },
    chart: {
      version: '2.0.0',
      ...(chart.keyCount && chart.keyCount !== 4 ? { keyCount: chart.keyCount } : {}),
      scrollSpeed: {
        [chart.difficulty]: chart.scrollSpeed,
      },
      events: chart.events,
      notes: {
        [chart.difficulty]: chart.notes.map((n) => {
          const item: { t: number; d: number; l?: number; k?: string } = {
            t: Math.round(n.timeMs),
            d: n.lane,
          };
          if (n.sustainLengthMs > 0) item.l = Math.round(n.sustainLengthMs);
          if (n.kind && n.kind !== 'normal') item.k = n.kind;
          return item;
        }),
      },
    },
  };
}

export function resetChartNoteStates(notes: ChartNote[]): ChartNote[] {
  return notes.map((n) => ({
    ...n,
    hit: false,
    missed: false,
    sustainProgressMs: 0,
    holding: false,
    sustainCompleted: false,
  }));
}
