import { loadSongData, resolveEffectiveVariation, resolveFnfUrl, resolveGithubModUrl, resolveIconId } from './assetLoader';
import { expandNotesToKeyCount } from './inputUtils';
import { SONGS_CATALOG } from './songsCatalog';
import type {
  ChartEvent,
  ChartNote,
  DifficultyId,
  KeyCount,
  ModchartPreset,
  NoteDirection,
  ParsedChart,
  SongCatalogEntry,
} from './types';

export const RANDOMIZER_KEY_COUNTS: KeyCount[] = [4, 6, 7, 9];

export const RANDOMIZER_DIFFICULTIES: DifficultyId[] = [
  'easy',
  'normal',
  'hard',
  'erect',
  'nightmare',
];

export const RANDOMIZER_MODCHARTS: ModchartPreset[] = ['none', 'wave', 'bounce', 'drunk'];

export const RANDOMIZER_STAGE_POOL: string[] = [
  'mainStage',
  'mainStageErect',
  'spookyMansion',
  'spookyMansionErect',
  'phillyTrain',
  'phillyTrainErect',
  'limoRide',
  'limoRideErect',
  'mallXmas',
  'mallEvil',
  'school',
  'schoolErect',
  'schoolEvil',
  'tankmanBattlefield',
  'phillyStreets',
  'phillyBlazin',
  'sserafim',
  'babsBackyard',
  'cupField',
  'devilHall',
  'sansHall',
  'bendyFactory',
  'bendyChase',
  'whittyAlley',
  'whittyAlleyBallistic',
  'shaggySky',
  'daveHouse',
  'bambiFarm',
  'dave3d',
];

export const RANDOMIZER_PLAYER_POOL: string[] = [
  'bf',
  'bf-car',
  'bf-christmas',
  'bf-pixel',
  'bf-holding-gf',
  'bf-dark',
  'pico-playable',
  'pico-dark',
  'pico-pixel',
  'sserafim-sakura',
  'bloom',
  'bf-chase',
  'charabattle',
];

export const RANDOMIZER_OPPONENT_POOL: string[] = [
  'dad',
  'spooky',
  'monster',
  'pico',
  'mom-car',
  'parents-christmas',
  'senpai',
  'senpai-angry',
  'spirit',
  'tankman',
  'darnell',
  'darnell-blazin',
  'sserafim-kazuha',
  'babs',
  'cuphead',
  'cuphead-pissed',
  'nm-cuphead',
  'sans',
  'sans-phase3',
  'sansNightmare',
  'sansbattle',
  'bendy',
  'bendy-run',
  'whitty',
  'whittyCrazy',
  'shaggy',
  'sshaggy',
  'wbshaggy',
  'pshaggy',
  'tricky',
  'garcello',
  'gardead',
  'garghost',
  'dave',
  'dave-3d',
  'bambi',
  'bambi-unfair',
];

export const RANDOMIZER_GF_POOL: string[] = [
  'gf',
  'gf-car',
  'gf-christmas',
  'gf-pixel',
  'gf-tankmen',
  'gf-whitty',
  'nene',
  'nene-dark',
  'nene-pixel',
  'scootaloo',
  'sserafim-gf',
];

export const RANDOMIZER_MECHANIC_POOL: string[] = [
  'orange_bone',
  'blue_bone',
  'hurt',
  'ink',
  'parry',
  'heal',
  'spraycan',
  'hey',
  'dodge',
  'alt',
];

export interface RandomizedMashupResult {
  chart: ParsedChart;
  catalogEntry: SongCatalogEntry;
  keyCount: KeyCount;
  modchartPreset: ModchartPreset;
  activeMechanics: string[];
  summaryLabel: string;
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0 || 1337;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function pickRandom<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

export function resolveCatalogInstUrl(
  entry: SongCatalogEntry,
  difficulty: DifficultyId,
  variation = 'default'
): string {
  if (entry.localMod) {
    return `${entry.localMod.baseUrl}/${entry.localMod.instPath}`;
  }
  if (entry.githubMod) {
    return resolveGithubModUrl(entry.githubMod.repo, entry.githubMod.branch, entry.githubMod.instPath);
  }
  const effVar = resolveEffectiveVariation(difficulty, variation);
  const suffix = effVar && effVar !== 'default' ? `-${effVar}` : '';
  return resolveFnfUrl(`songs/${entry.id}/Inst${suffix}.mp3`);
}

export function buildAllWeekVocalPool(): Array<{ url: string; label: string; kind: 'player' | 'opponent' | 'shared' }> {
  const pool: Array<{ url: string; label: string; kind: 'player' | 'opponent' | 'shared' }> = [];

  for (const entry of SONGS_CATALOG) {
    if (entry.id === 'blazin') continue;

    if (entry.localMod?.voicesPath) {
      pool.push({
        url: `${entry.localMod.baseUrl}/${entry.localMod.voicesPath}`,
        label: entry.name,
        kind: 'shared',
      });
      continue;
    }

    if (entry.githubMod) {
      if (entry.githubMod.voicesPath) {
        pool.push({
          url: resolveGithubModUrl(entry.githubMod.repo, entry.githubMod.branch, entry.githubMod.voicesPath),
          label: `${entry.name} (P1)`,
          kind: 'player',
        });
      }
      if (entry.githubMod.opponentVocalsPath) {
        pool.push({
          url: resolveGithubModUrl(entry.githubMod.repo, entry.githubMod.branch, entry.githubMod.opponentVocalsPath),
          label: `${entry.name} (Opp)`,
          kind: 'opponent',
        });
      }
      continue;
    }

    // Official V-Slice song vocals across all weeks
    if (entry.id === 'spaghetti') {
      pool.push({
        url: resolveFnfUrl('songs/spaghetti/Voices.mp3'),
        label: 'SPAGHETTI',
        kind: 'shared',
      });
      continue;
    }

    const oppVoiceId =
      entry.opponentId === 'parents-christmas'
        ? 'parents'
        : entry.opponentId === 'monster-christmas'
          ? 'monster'
          : entry.opponentId === 'mom-car'
            ? 'mom'
            : entry.opponentId === 'senpai-angry'
              ? 'senpai'
              : entry.opponentId === 'darnell-blazin'
                ? 'darnell'
                : entry.opponentId;

    const playerVoiceId = entry.weekId === 'weekend1' ? 'pico' : 'bf';

    pool.push({
      url: resolveFnfUrl(`songs/${entry.id}/Voices-${playerVoiceId}.mp3`),
      label: `${entry.name} (${playerVoiceId.toUpperCase()})`,
      kind: 'player',
    });
    pool.push({
      url: resolveFnfUrl(`songs/${entry.id}/Voices-${oppVoiceId}.mp3`),
      label: `${entry.name} (${entry.opponentName})`,
      kind: 'opponent',
    });
  }

  return pool;
}

export function resolveChartAudioUrls(chart: ParsedChart): {
  instUrl: string;
  playerVocalsUrl?: string;
  opponentVocalsUrl?: string;
} {
  const suffix =
    chart.instVariation !== undefined
      ? chart.instVariation
        ? `-${chart.instVariation}`
        : ''
      : chart.variation && chart.variation !== 'default'
        ? `-${chart.variation}`
        : '';
  const songId = chart.songId;

  const isModInst = Boolean(chart.instUrl && !chart.instUrl.includes('/api/fnf/songs/'));
  const instUrl = chart.instUrl || resolveFnfUrl(`songs/${songId}/Inst${suffix}.mp3`);
  const playerVocalsUrl =
    chart.songId === 'blazin'
      ? undefined
      : chart.playerVocalsUrl ||
        (isModInst ? undefined : resolveFnfUrl(`songs/${songId}/Voices-${chart.playerVocalsId}${suffix}.mp3`));
  const opponentVocalsUrl =
    chart.songId === 'spaghetti' || chart.songId === 'blazin'
      ? undefined
      : chart.opponentVocalsUrl ||
        (!isModInst && chart.opponentVocalsId && chart.opponentVocalsId !== chart.playerVocalsId
          ? resolveFnfUrl(`songs/${songId}/Voices-${chart.opponentVocalsId}${suffix}.mp3`)
          : undefined);

  return { instUrl, playerVocalsUrl, opponentVocalsUrl };
}

export function resolveRandomizerOpponentMeta(opponentId: string): {
  iconId: string;
  iconConfig?: SongCatalogEntry['iconConfig'];
  opponentColor: string;
} {
  const targetIcon = resolveIconId(opponentId);
  const exact = SONGS_CATALOG.find((s) => s.opponentId === opponentId || s.iconId === opponentId);
  const byIcon =
    exact ||
    SONGS_CATALOG.find((s) => resolveIconId(s.opponentId) === targetIcon && Boolean(s.iconConfig)) ||
    SONGS_CATALOG.find((s) => resolveIconId(s.opponentId) === targetIcon);
  return {
    iconId: byIcon?.iconId || targetIcon || opponentId,
    iconConfig: byIcon?.iconConfig,
    opponentColor: byIcon?.opponentColor || '#ff2a6d',
  };
}

export interface SpliceRandomChartParams {
  baseChart: ParsedChart;
  donorCharts: ParsedChart[];
  playerVocalsUrl?: string;
  opponentVocalsUrl?: string;
  stageId: string;
  playerId: string;
  opponentId: string;
  girlfriendId: string;
  keyCount: KeyCount;
  difficulty: DifficultyId;
  scrollSpeed: number;
  modchartPreset: ModchartPreset;
  enabledMechanics: string[];
  enableDodgeEvents: boolean;
  enableCupPew: boolean;
  rng?: () => number;
}

export function spliceRandomChartData(params: SpliceRandomChartParams): ParsedChart {
  const {
    baseChart,
    donorCharts,
    playerVocalsUrl,
    opponentVocalsUrl,
    stageId,
    playerId,
    opponentId,
    girlfriendId,
    keyCount,
    difficulty,
    scrollSpeed,
    modchartPreset,
    enabledMechanics,
    enableDodgeEvents,
    enableCupPew,
    rng = Math.random,
  } = params;

  const allPoolCharts = [baseChart, ...donorCharts].filter((c) => c.notes.length > 0);
  const effectivePool = allPoolCharts.length > 0 ? allPoolCharts : [baseChart];

  const targetDurationMs = Math.max(45000, Math.min(210000, baseChart.durationMs || 95000));
  const splicedRawNotes: ChartNote[] = [];
  const events: ChartEvent[] = [];

  const startMs = 1600;
  const endMs = Math.max(startMs + 8000, targetDurationMs - 1400);
  let cursorMs = startMs;
  let segIdx = 0;

  // Initial Focus & Modchart
  events.push({ t: 0, e: 'FocusCamera', v: { char: rng() > 0.5 ? 1 : 0 } });
  if (modchartPreset !== 'none') {
    events.push({ t: 200, e: 'SetModchart', v: modchartPreset });
  }

  while (cursorMs < endMs) {
    const segLen = 2400 + Math.floor(rng() * 2400);
    const segEnd = Math.min(endMs, cursorMs + segLen);
    const actualLen = segEnd - cursorMs;

    const oppDonor = pickRandom(effectivePool, rng);
    const plrDonor = pickRandom(effectivePool, rng);

    const oppSourceNotes = oppDonor.notes.filter((n) => !n.isPlayer);
    const fallbackOppNotes = oppSourceNotes.length >= 4 ? oppSourceNotes : oppDonor.notes;
    if (fallbackOppNotes.length > 0) {
      const donorDur = Math.max(4000, oppDonor.durationMs || 60000);
      const winStart = Math.max(0, Math.min(donorDur - actualLen, Math.floor(rng() * Math.max(1000, donorDur - actualLen))));
      const winEnd = winStart + actualLen;
      const slice = fallbackOppNotes.filter((n) => n.timeMs >= winStart && n.timeMs < winEnd);
      const sourceSlice = slice.length > 0 ? slice : fallbackOppNotes.slice(0, Math.min(8, fallbackOppNotes.length));
      const anchorT = sourceSlice[0]?.timeMs ?? winStart;

      for (let i = 0; i < sourceSlice.length; i++) {
        const src = sourceSlice[i];
        const t = cursorMs + Math.max(0, src.timeMs - anchorT);
        if (t >= segEnd) continue;
        const dir = ((src.direction % 4) as NoteDirection);
        splicedRawNotes.push({
          id: `rand-o-${segIdx}-${i}-${Math.round(t)}`,
          timeMs: Math.round(t),
          lane: dir + 4,
          direction: dir,
          isPlayer: false,
          sustainLengthMs: Math.min(1200, Math.round(src.sustainLengthMs * (rng() > 0.7 ? 0.5 : 1))),
          kind: enabledMechanics.includes('alt') && rng() < 0.25 ? 'alt' : src.kind,
          hit: false,
          missed: false,
          sustainProgressMs: 0,
          holding: false,
          sustainCompleted: false,
        });
      }
    }

    const plrSourceNotes = plrDonor.notes.filter((n) => n.isPlayer);
    const fallbackPlrNotes = plrSourceNotes.length >= 4 ? plrSourceNotes : plrDonor.notes;
    if (fallbackPlrNotes.length > 0) {
      const donorDur = Math.max(4000, plrDonor.durationMs || 60000);
      const winStart = Math.max(0, Math.min(donorDur - actualLen, Math.floor(rng() * Math.max(1000, donorDur - actualLen))));
      const winEnd = winStart + actualLen;
      const slice = fallbackPlrNotes.filter((n) => n.timeMs >= winStart && n.timeMs < winEnd);
      const sourceSlice = slice.length > 0 ? slice : fallbackPlrNotes.slice(0, Math.min(8, fallbackPlrNotes.length));
      const anchorT = sourceSlice[0]?.timeMs ?? winStart;

      for (let i = 0; i < sourceSlice.length; i++) {
        const src = sourceSlice[i];
        const t = cursorMs + Math.max(0, src.timeMs - anchorT);
        if (t >= segEnd) continue;
        const dir = ((src.direction % 4) as NoteDirection);
        let noteKind = src.kind && src.kind !== 'hurt' && src.kind !== 'mine' ? src.kind : 'normal';
        if (enabledMechanics.length > 0 && rng() < 0.16 && src.sustainLengthMs === 0) {
          noteKind = pickRandom(enabledMechanics, rng);
        }
        splicedRawNotes.push({
          id: `rand-p-${segIdx}-${i}-${Math.round(t)}`,
          timeMs: Math.round(t),
          lane: dir,
          direction: dir,
          isPlayer: true,
          sustainLengthMs:
            noteKind === 'hurt' || noteKind === 'blue_bone' || noteKind === 'orange_bone'
              ? 0
              : Math.min(1200, Math.round(src.sustainLengthMs)),
          kind: noteKind,
          hit: false,
          missed: false,
          sustainProgressMs: 0,
          holding: false,
          sustainCompleted: false,
        });
      }
    }

    // Random camera focus + random mid-song mechanic / camera juice events
    events.push({
      t: Math.round(cursorMs),
      e: 'FocusCamera',
      v: { char: segIdx % 3 === 2 && rng() < 0.35 ? 2 : segIdx % 2 },
    });

    if (rng() < 0.4) {
      events.push({
        t: Math.round(cursorMs + actualLen * 0.5),
        e: 'AddCameraZoom',
        v: { cam: 0.045, hud: 0.06 },
      });
    }
    if (rng() < 0.28) {
      events.push({
        t: Math.round(cursorMs + actualLen * 0.25),
        e: 'ScreenShake',
        v: { intensity: 0.28 },
      });
    }
    if (segIdx > 1 && segIdx % 4 === 0 && rng() < 0.65) {
      events.push({
        t: Math.round(cursorMs),
        e: 'SetModchart',
        v: pickRandom(RANDOMIZER_MODCHARTS, rng),
      });
    }
    if (enableDodgeEvents && segIdx > 0 && segIdx % 3 === 1) {
      const dodgeKind = rng() < 0.36 ? 'blue' : rng() < 0.68 ? 'orange' : 'sans';
      events.push({
        t: Math.round(cursorMs + 450),
        e: 'TriggerRandomDodge',
        v: { kind: dodgeKind },
      });
    }
    if (enableCupPew && segIdx > 0 && segIdx % 4 === 2) {
      events.push({
        t: Math.round(cursorMs + 600),
        e: 'TriggerRandomCupShot',
        v: { type: rng() < 0.45 ? 'roundabout' : rng() < 0.8 ? 'hadoken' : 'pew' },
      });
    }

    cursorMs = segEnd;
    segIdx++;
  }

  // Deduplicate close-identical timestamps in same lane so spliced chords never double-stack cleanly
  splicedRawNotes.sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);
  const deduped: ChartNote[] = [];
  const lastSeen = new Map<string, number>();
  for (const n of splicedRawNotes) {
    const k = `${n.isPlayer ? 'p' : 'o'}-${n.lane}`;
    const prevT = lastSeen.get(k);
    if (prevT !== undefined && Math.abs(n.timeMs - prevT) < 55) continue;
    lastSeen.set(k, n.timeMs);
    deduped.push(n);
  }

  const expanded = expandNotesToKeyCount(deduped, keyCount);
  const instResolved = resolveChartAudioUrls(baseChart).instUrl;

  events.sort((a, b) => a.t - b.t);

  return {
    songId: 'randomizer-mix',
    songName: `🎲 Remix: ${baseChart.songName}`,
    artist: `${baseChart.artist} (Randomizer)`,
    charter: 'AI Randomizer',
    difficulty,
    variation: 'default',
    bpm: baseChart.bpm || 140,
    timeChanges: baseChart.timeChanges?.length ? baseChart.timeChanges : [{ t: 0, b: 0, bpm: baseChart.bpm || 140 }],
    scrollSpeed,
    stageId,
    playerId,
    opponentId,
    girlfriendId,
    playerVocalsId: baseChart.playerVocalsId,
    opponentVocalsId: baseChart.opponentVocalsId,
    keyCount,
    instUrl: instResolved,
    playerVocalsUrl,
    opponentVocalsUrl,
    playerColor: baseChart.playerColor || '#31b0d1',
    opponentColor: baseChart.opponentColor || '#ff2a6d',
    notes: expanded,
    events,
    durationMs: targetDurationMs,
  };
}

export async function generateRandomizedMashup(seed = Date.now()): Promise<RandomizedMashupResult> {
  const rng = createSeededRng(seed);

  // Pick a guaranteed fast bundled or reliable song as candidate fallback, plus full catalog pool
  const bundledSongs = SONGS_CATALOG.filter((s) => s.bundled && s.id !== 'blazin');
  const fullAudioSongs = SONGS_CATALOG.filter((s) => s.id !== 'blazin');

  const baseEntry = pickRandom(fullAudioSongs, rng);
  const baseDiff = pickRandom(baseEntry.difficulties, rng);
  const baseVar = pickRandom(baseEntry.variations, rng);

  // Sample 5 additional distinct songs for chart slicing & vocal track mixing
  const donorCandidates: SongCatalogEntry[] = [];
  const shuffled = [...fullAudioSongs].sort(() => rng() - 0.5);
  for (const s of shuffled) {
    if (s.id !== baseEntry.id) donorCandidates.push(s);
    if (donorCandidates.length >= 5) break;
  }

  const [baseSettled, ...donorSettleds] = await Promise.allSettled([
    loadSongData(baseEntry.id, baseDiff, baseVar, baseEntry),
    ...donorCandidates.map((s) =>
      loadSongData(
        s.id,
        pickRandom(s.difficulties, rng),
        pickRandom(s.variations, rng),
        s
      )
    ),
  ]);

  let baseChart: ParsedChart | null =
    baseSettled.status === 'fulfilled' ? baseSettled.value : null;

  const loadedDonors: ParsedChart[] = [];
  for (const res of donorSettleds) {
    if (res.status === 'fulfilled') loadedDonors.push(res.value);
  }

  // Fallback to a guaranteed bundled song if base network load failed
  if (!baseChart) {
    if (loadedDonors.length > 0) {
      baseChart = loadedDonors[0];
    } else {
      const fb = pickRandom(bundledSongs, rng);
      baseChart = await loadSongData(fb.id, 'normal', 'default', fb);
    }
  }

  // Pick random player & opponent vocals from the full pool across all loaded + catalog tracks
  const vocalPool = buildAllWeekVocalPool();
  const donorAudioUrls: string[] = [];
  for (const ch of [baseChart, ...loadedDonors]) {
    const urls = resolveChartAudioUrls(ch);
    if (urls.playerVocalsUrl) donorAudioUrls.push(urls.playerVocalsUrl);
    if (urls.opponentVocalsUrl) donorAudioUrls.push(urls.opponentVocalsUrl);
  }

  const playerVocalPool = Array.from(
    new Set([
      ...vocalPool.filter((v) => v.kind === 'player' || v.kind === 'shared').map((v) => v.url),
      ...donorAudioUrls,
    ])
  );
  const opponentVocalPool = Array.from(
    new Set([
      ...vocalPool.filter((v) => v.kind === 'opponent' || v.kind === 'shared').map((v) => v.url),
      ...donorAudioUrls,
    ])
  );

  const pickedPlayerVocal =
    playerVocalPool.length > 0 ? pickRandom(playerVocalPool, rng) : resolveChartAudioUrls(baseChart).playerVocalsUrl;
  let pickedOpponentVocal =
    opponentVocalPool.length > 0 ? pickRandom(opponentVocalPool, rng) : resolveChartAudioUrls(baseChart).opponentVocalsUrl;
  if (opponentVocalPool.length > 1 && pickedOpponentVocal === pickedPlayerVocal) {
    const alt = opponentVocalPool.filter((u) => u !== pickedPlayerVocal);
    if (alt.length > 0) pickedOpponentVocal = pickRandom(alt, rng);
  }

  const stageId = pickRandom(RANDOMIZER_STAGE_POOL, rng);
  const playerId = pickRandom(RANDOMIZER_PLAYER_POOL, rng);
  let opponentId = pickRandom(RANDOMIZER_OPPONENT_POOL, rng);
  if (opponentId === playerId) opponentId = 'dad';
  const girlfriendId = rng() < 0.08 ? 'none' : pickRandom(RANDOMIZER_GF_POOL, rng);

  const keyCount = pickRandom(RANDOMIZER_KEY_COUNTS, rng);
  const difficulty = pickRandom(RANDOMIZER_DIFFICULTIES, rng);
  const modchartPreset = pickRandom(RANDOMIZER_MODCHARTS, rng);
  const scrollSpeed = Number((1.6 + rng() * 1.15).toFixed(2));

  // Pick 2..5 random mechanics from pool
  const shuffledMechs = [...RANDOMIZER_MECHANIC_POOL].sort(() => rng() - 0.5);
  const mechCount = 2 + Math.floor(rng() * 4);
  const enabledMechanics = shuffledMechs.slice(0, mechCount);
  const enableDodgeEvents = rng() < 0.65;
  const enableCupPew = rng() < 0.45;

  const chart = spliceRandomChartData({
    baseChart,
    donorCharts: loadedDonors,
    playerVocalsUrl: pickedPlayerVocal,
    opponentVocalsUrl: pickedOpponentVocal,
    stageId,
    playerId,
    opponentId,
    girlfriendId,
    keyCount,
    difficulty,
    scrollSpeed,
    modchartPreset,
    enabledMechanics,
    enableDodgeEvents,
    enableCupPew,
    rng,
  });

  const activeMechanics = [
    ...enabledMechanics,
    ...(enableDodgeEvents ? ['bone_dodge'] : []),
    ...(enableCupPew ? ['cup_attacks'] : []),
    ...(modchartPreset !== 'none' ? [`mod:${modchartPreset}`] : []),
  ];

  const oppMeta = resolveRandomizerOpponentMeta(opponentId);
  const catalogEntry: SongCatalogEntry = {
    id: 'randomizer-mix',
    name: chart.songName,
    weekId: 'randomizer',
    weekName: `🎲 Random Mix (${keyCount}K · ${stageId})`,
    category: 'mod',
    bpm: chart.bpm,
    artist: `${baseEntry.name} Inst · ${opponentId} vs ${playerId}`,
    stageId,
    opponentId,
    opponentName: opponentId,
    opponentColor: oppMeta.opponentColor,
    playerColor: '#31b0d1',
    iconId: oppMeta.iconId,
    iconConfig: oppMeta.iconConfig,
    difficulties: [difficulty],
    variations: ['default'],
    bundled: true,
  };

  return {
    chart,
    catalogEntry,
    keyCount,
    modchartPreset,
    activeMechanics,
    summaryLabel: `${baseEntry.name} Inst · ${keyCount}K · ${stageId} · ${opponentId} vs ${playerId}`,
  };
}
