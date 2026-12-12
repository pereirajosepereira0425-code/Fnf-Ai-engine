import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeAccuracy,
  computeRank,
  evaluateConductor,
  judgeNoteTiming,
} from './conductor';
import {
  parseLegacyFNFChart,
  parseVSliceChart,
  serializeToVSliceChart,
} from './chartParser';
import { getFramesByPrefix, parsePackerTxt, parseSparrowXml } from './sparrowParser';
import {
  boostYourMixWithVocalPcm,
  buildMultiKeyDirections,
  canTriggerCupAttack,
  clampKeyCount,
  clampYourMixDisplayKeys,
  computeCameraFocusTarget,
  computeEffectiveSongTimeMs,
  computeParallaxScreenCoord,
  computeRenderCooldownMs,
  computeSeamlessHallwayScroll,
  computeStrumlineScrollSpeed,
  computeYourMixScaledHits,
  evaluateSansBoneDodgeResult,
  expandNotesToKeyCount,
  getContainedRect,
  getKeyLaneSpecs,
  getStrumlineMetrics,
  isHazardMineKind,
  mapCanvasXToLane,
  mapStripXToLane,
  pickStagePropFrames,
  psychTopLeftToBottomCenter,
  resolveActiveKeyCountForChart,
  resolveTargetKeyCount,
  resolveVorexBotAction,
  resolveYourMixKeySpec,
  selectDancerPropAnimName,
  selectSchoolFreaksAnim,
  shouldBotplayTriggerCupAttack,
  shouldDrawShaggySoloLegs,
  shouldFlipCharacter,
  generateSoniYourMixNotes,
  computeEyeJumpscarePose,
  computeYourMixScaledHitsBig,
  YOUR_MIX_5252_DIGITS,
  YOUR_MIX_5252_STR,
  YOUR_MIX_5252_TARGET_NOTES,
  YOUR_MIX_5252_TARGET_NOTES_BIG_STR,
  YOUR_MIX_777_DIGITS,
  YOUR_MIX_MAX_DISPLAY_KEYS,
  YOUR_MIX_MAX_ENGINE_LANES,
  YOUR_MIX_QUINTILLION_STR,
  YOUR_MIX_QUINTILLION_TARGET_NOTES,
  YOUR_MIX_QUINTILLION_TARGET_NOTES_BIG_STR,
  YOUR_MIX_STANDARD_ENGINE_LANES,
  YOUR_MIX_TARGET_NOTES,
  YOUR_MIX_TARGET_NOTES_BIG_STR,
  YOUR_MIX_ULTRA_NINES_STR,
} from './inputUtils';
import { FNF_MOD_MECHANICS, FNF_MOD_MECHANICS_COUNT, pickModMechanicAtTime } from './fnfModMechanics';
import { applySoniYourMixToChart, resolveEffectiveVariation, resolveIconId } from './assetLoader';
import {
  buildAllWeekVocalPool,
  createSeededRng,
  pickDistinctRandomizerVocals,
  RANDOMIZER_KEY_COUNTS,
  RANDOMIZER_SPRITE_POOL,
  RANDOMIZER_STAGE_MECHANIC_POOL,
  RANDOMIZER_STAGE_POOL,
  resolveChartAudioUrls,
  resolveRandomizerOpponentMeta,
  spliceRandomChartData,
} from './randomizer';
import { SONGS_CATALOG } from './songsCatalog';
import { computeBeatBattleMsPoints } from './multiplayerTypes';
import {
  DEFAULT_SKILL_PROFILE,
  sampleMatchedOpponentJudgement,
  updateSkillProfileWithResult,
} from './skillProfile';
import {
  chartNotesToCompactTuples,
  compactTuplesToChartNotes,
  noteMapsToCompactTuples,
  sanitizeNoteMapsForFirestore,
} from './communityService';
import {
  buildRecordingQualityLadder,
  computeAudioMasterVideoTimestampUs,
  computeMonotonicFrameTimestampUs,
  computeSyncedAudioTimestampUs,
  formatRecDuration,
  pickWebCodecsVideoCandidates,
  sanitizeRecordingFilename,
} from './recorder';
import { getVaultRenderDimensions, isOwnerVaultUser, YOUR_MIX_VAULT_CLIPS } from './yourMixOfflineExporter';
import {
  buildVorexWarningSoundSchedule,
  computeVorexFireballMotion,
  resolveVorexFireballAssets,
  shouldCleanOblivionGreenMatte,
  VOREX_HOLD_END_PREFIXES,
  VOREX_HOLD_PIECE_PREFIXES,
  VOREX_NOTE_PREFIXES,
  VOREX_SPLASH_PREFIXES,
  VOREX_STRUM_CONFIRM_PREFIXES,
  VOREX_STRUM_PRESS_PREFIXES,
  VOREX_STRUM_STATIC_PREFIXES,
} from './vorexHelpers';

test('Conductor timing calculates beats, steps, and BPM changes accurately', () => {
  const snap0 = evaluateConductor(0, [{ t: 0, b: 0, bpm: 120 }]);
  assert.equal(snap0.bpm, 120);
  assert.equal(snap0.crochetMs, 500);
  assert.equal(snap0.stepCrochetMs, 125);
  assert.equal(snap0.curBeat, 0);

  const snapMid = evaluateConductor(1500, [{ t: 0, b: 0, bpm: 120 }]);
  assert.equal(snapMid.curBeat, 3);
  assert.equal(snapMid.curStep, 12);

  // BPM change at 2000ms (beat 4) from 120 to 240 BPM (crochet = 250ms)
  const snapAfterChange = evaluateConductor(2500, [
    { t: 0, b: 0, bpm: 120 },
    { t: 2000, b: 4, bpm: 240 },
  ]);
  assert.equal(snapAfterChange.bpm, 240);
  assert.equal(snapAfterChange.curBeat, 6);
});

test('Judgement timing windows classify sick, good, bad, shit, and miss', () => {
  assert.equal(judgeNoteTiming(12).rating, 'sick');
  assert.equal(judgeNoteTiming(45).rating, 'sick');
  assert.equal(judgeNoteTiming(70).rating, 'good');
  assert.equal(judgeNoteTiming(110).rating, 'bad');
  assert.equal(judgeNoteTiming(150).rating, 'shit');
  assert.equal(judgeNoteTiming(170).rating, 'miss');

  assert.equal(computeAccuracy({ sick: 10, good: 0, bad: 0, shit: 0, misses: 0 }), 100);
  assert.equal(computeRank(100, 0), 'S+');
  assert.equal(computeRank(95, 1), 'S');
  assert.equal(computeRank(86, 2), 'A');
});

test('V-Slice chart parser loads real Bopeebo chart from public/fnf', () => {
  const metaPath = path.join(
    process.cwd(),
    'public/fnf/preload/data/songs/bopeebo/bopeebo-metadata.json'
  );
  const chartPath = path.join(
    process.cwd(),
    'public/fnf/preload/data/songs/bopeebo/bopeebo-chart.json'
  );
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const chartRaw = JSON.parse(fs.readFileSync(chartPath, 'utf8'));

  const parsed = parseVSliceChart('bopeebo', meta, chartRaw, 'normal');
  assert.equal(parsed.songName, 'Bopeebo');
  assert.equal(parsed.bpm, 100);
  assert.equal(parsed.stageId, 'mainStage');
  assert.equal(parsed.keyCount, 4);
  assert.ok(parsed.notes.length > 50);
  assert.ok(parsed.notes.some((n) => n.isPlayer));
  assert.ok(parsed.notes.some((n) => !n.isPlayer));

  const roundtrip = serializeToVSliceChart(parsed);
  assert.equal(roundtrip.metadata.songName, 'Bopeebo');
  assert.equal(roundtrip.chart.notes?.normal?.length, parsed.notes.length);
});

test('Legacy FNF chart parser maps mustHitSection lanes & Indie Cross special notes properly', () => {
  const legacy = parseLegacyFNFChart({
    song: {
      song: 'Test Song',
      bpm: 150,
      speed: 2.2,
      notes: [
        {
          mustHitSection: true,
          sectionNotes: [
            [0, 0, 0],
            [400, 4, 200],
          ],
        },
        {
          mustHitSection: false,
          sectionNotes: [
            [1600, 1, 0], // Opponent down (since mustHitSection = false)
            [2000, 6, 0], // Player up (since mustHitSection = false & lane >= 4)
          ],
        },
      ],
    },
  });

  assert.equal(legacy.notes.length, 4);
  assert.equal(legacy.notes[0].isPlayer, true);
  assert.equal(legacy.notes[0].direction, 0);
  assert.equal(legacy.notes[1].isPlayer, false);
  assert.equal(legacy.notes[1].direction, 0);
  assert.equal(legacy.notes[2].isPlayer, false);
  assert.equal(legacy.notes[2].direction, 1);
  assert.equal(legacy.notes[3].isPlayer, true);
  assert.equal(legacy.notes[3].direction, 2);

  // Indie Cross rawNum >= 8 dataJump mapping (0..3 player, 4..7 opponent, 8+ special)
  const ic = parseLegacyFNFChart(
    {
      song: {
        song: 'Whoopee',
        bpm: 135,
        notes: [
          {
            mustHitSection: true,
            sectionNotes: [
              [500, 8, 0], // icType 1 -> blue_bone
              [900, 16, 0], // icType 2 -> orange_bone
              [1300, 24, 0], // icType 3 -> ink
            ],
          },
        ],
      },
    },
    'hard',
    { indieCrossDataJump: true }
  );
  assert.equal(ic.notes.length, 3);
  assert.equal(ic.notes[0].kind, 'blue_bone');
  assert.equal(ic.notes[1].kind, 'orange_bone');
  assert.equal(ic.notes[2].kind, 'ink');
});

test('Sparrow XML and Packer TXT parsers parse spritesheet frames accurately', () => {
  const xmlPath = path.join(process.cwd(), 'public/fnf/preload/images/NOTE_assets.xml');
  const xml = fs.readFileSync(xmlPath, 'utf8');
  const frames = parseSparrowXml(xml);
  assert.ok(frames.length > 20);
  const purple = getFramesByPrefix(frames, 'purple instance 1');
  assert.ok(purple.length >= 1);
  assert.ok(purple[0].width > 50);

  const packerSample = `
trees0000 = 10 20 120 240
trees0001 = 134 20 120 240
  `;
  const packerFrames = parsePackerTxt(packerSample);
  assert.equal(packerFrames.length, 2);
  assert.equal(packerFrames[0].name, 'trees0000');
  assert.equal(packerFrames[1].x, 134);
  assert.equal(packerFrames[1].height, 240);
});

test('shouldFlipCharacter faces BF left toward opponent and opponent right toward BF', () => {
  assert.equal(shouldFlipCharacter(true, true), false);
  assert.equal(shouldFlipCharacter(false, true), true);
  assert.equal(shouldFlipCharacter(false, false), false);
  assert.equal(shouldFlipCharacter(false, undefined), false);
  assert.equal(shouldFlipCharacter(true, false), true);
});

test('Touch coordinate mapping & Leather multi-key 4K/6K/7K/9K expansion work accurately', () => {
  const rect = getContainedRect(390, 844, 1280, 720);
  assert.equal(rect.width, 390);
  assert.ok(Math.abs(rect.height - 219.375) < 0.1);
  assert.ok(rect.y > 300);

  assert.equal(mapCanvasXToLane(849, 1280, false, 4, true), 0);
  assert.equal(mapCanvasXToLane(1185, 1280, false, 4, true), 3);

  assert.equal(mapStripXToLane(10, 0, 400, 4), 0);
  assert.equal(mapStripXToLane(390, 0, 400, 4), 3);
  assert.equal(mapStripXToLane(200, 0, 450, 9), 4);
  assert.equal(getKeyLaneSpecs(9).length, 9);

  const expanded = expandNotesToKeyCount(
    [
      {
        id: '1',
        timeMs: 1000,
        lane: 0,
        direction: 0,
        isPlayer: true,
        sustainLengthMs: 0,
        hit: false,
        missed: false,
        sustainProgressMs: 0,
        holding: false,
        sustainCompleted: false,
      },
      {
        id: '2',
        timeMs: 1200,
        lane: 7,
        direction: 3,
        isPlayer: false,
        sustainLengthMs: 0,
        hit: false,
        missed: false,
        sustainProgressMs: 0,
        holding: false,
        sustainCompleted: false,
      },
    ],
    9
  );
  assert.ok(expanded[0].isPlayer && expanded[0].lane >= 0 && expanded[0].lane < 9);
  assert.ok(!expanded[1].isPlayer && expanded[1].lane >= 9 && expanded[1].lane < 18);
});

test('NIGHT difficulty, Pico Mix, cutscenes, Babs Sneed, Indie Cross & Spamtracks catalog checks', () => {
  assert.equal(resolveEffectiveVariation('nightmare', 'default'), 'erect');
  assert.equal(resolveEffectiveVariation('erect', 'default'), 'erect');
  assert.equal(resolveEffectiveVariation('hard', 'pico'), 'pico');

  assert.equal(resolveIconId('pico-playable'), 'pico');
  assert.equal(resolveIconId('sserafim-kazuha'), 'kazuha');
  assert.equal(resolveIconId('sserafim-sakura'), 'sakura');
  assert.equal(resolveIconId('babs'), 'babs');
  assert.equal(resolveIconId('cuphead'), 'cuphead');
  assert.equal(resolveIconId('bambi-unfair'), 'bambi');

  const sh6 = parseLegacyFNFChart({ song: { song: 'Kaio', bpm: 170, mania: 1, notes: [] } });
  const sh7 = parseLegacyFNFChart({ song: { song: 'Astral', bpm: 170, mania: 2, notes: [] } });
  const sh9 = parseLegacyFNFChart({ song: { song: 'GodEater', bpm: 200, mania: 3, notes: [] } });
  assert.equal(sh6.keyCount, 6);
  assert.equal(sh7.keyCount, 7);
  assert.equal(sh9.keyCount, 9);

  const bopeebo = SONGS_CATALOG.find((s) => s.id === 'bopeebo');
  assert.ok(bopeebo?.difficulties.includes('nightmare'));
  assert.ok(bopeebo?.variations.includes('pico'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'spaghetti' && s.category === 'collab'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'roses' && s.cutsceneId === 'roses'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'stress' && s.cutsceneId === 'stress'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === '2hot' && s.cutsceneId === '2hot'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'blazin' && s.stageId === 'phillyBlazin'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'babs-sneed' && s.localMod && s.iconConfig?.url));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'whoopee' && s.iconConfig?.type === 'sparrow'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'unfairness' && s.iconConfig?.type === 'grid'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'thearchy' && s.iconConfig?.type === 'url'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'ballistic' && s.githubMod?.repo === 'FirePlayz132/FnfVsWhittyV2'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'god-eater' && s.githubMod?.keyCountOverride === 9));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'madness' && s.githubMod?.repo === 'FirePlayz132/FnfVsTricky'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'headache' && s.githubMod?.repo === 'Superman60201/garcello'));

  // 9K strumline stays cleanly within 1280px bounds with clear center gap
  const m9 = getStrumlineMetrics(9, 1280, false);
  const oppRightEdge = m9.opponentBaseX + 8 * m9.spacing;
  const plrRightEdge = m9.playerBaseX + 8 * m9.spacing;
  assert.ok(m9.opponentBaseX >= 50);
  assert.ok(plrRightEdge <= 1230);
  assert.ok(m9.playerBaseX - oppRightEdge > 350);

  // Camera focus keeps Darnell & Pico framed on phillyStreets even when focusing BF/Pico
  const camPhillyBf = computeCameraFocusTarget({
    target: 'bf',
    stageId: 'phillyStreets',
    stageZoom: 0.77,
    bfPos: [2151, 1228],
    dadPos: [920, 1310],
    gfPos: [1453, 1100],
    bfOff: [-350, -100],
    dadOff: [500, -100],
  });
  const camLeft = camPhillyBf.x - 1280 / (2 * 0.77);
  assert.ok(camLeft < 920 - 100);

  // Wide sserafim stage frames Kazuha, GF, and Sakura inside diner without white gap
  const camSserafim = computeCameraFocusTarget({
    target: 'dad',
    stageId: 'sserafim',
    stageZoom: 0.5,
    bfPos: [1530, 970],
    dadPos: [70, 470],
    gfPos: [938.5, 392],
  });
  assert.ok(camSserafim.x >= -100 && camSserafim.x <= 400);
  assert.ok(camSserafim.y <= 300);
});

test('Multi-key preservation, audio latency sync, Psych alignment, Week 6 Roses/trees, Alt Animation, and Indie Cross stages', () => {
  // User 6K/7K/9K selection applies to 4K songs; native multi-key charts override user lower keyCount
  assert.equal(resolveTargetKeyCount(4, 6), 6);
  assert.equal(resolveTargetKeyCount(4, 9), 9);
  assert.equal(resolveTargetKeyCount(undefined, 7), 7);
  assert.equal(resolveTargetKeyCount(9, 4), 9);
  assert.equal(resolveTargetKeyCount(6, 4), 6);

  // Audio latency compensation holds cleanly before startAudioTimeSec and subtracts outputLatencySec
  assert.equal(computeEffectiveSongTimeMs(0, 10.0, 10.015, 1, 0.03), 0);
  const syncedMs = computeEffectiveSongTimeMs(0, 10.515, 10.015, 1, 0.03);
  assert.ok(Math.abs(syncedMs - 470) < 0.001);

  // Psych top-left to bottom-center conversion (Bloom 149x181 at [991.75, 202] -> [1066, 383])
  assert.deepEqual(psychTopLeftToBottomCenter(991.75, 202, 149, 181), [1066, 383]);

  // Week 6 Roses selects scared background girls, Senpai uses smiling girls
  assert.equal(selectSchoolFreaksAnim('roses').isScared, true);
  assert.equal(selectSchoolFreaksAnim('roses').leftPrefix, 'BG fangirls dissuaded');
  assert.equal(selectSchoolFreaksAnim('senpai').isScared, false);
  assert.equal(selectSchoolFreaksAnim('senpai').leftPrefix, 'BG girls group');

  // Prefix-less packer sheets (like weebTrees) still return frameIndices slice
  const fakePacker = Array.from({ length: 20 }, (_, i) => ({ name: `tree_${i}` }));
  const picked = pickStagePropFrames(fakePacker, undefined, [0, 1, 2, 18]);
  assert.deepEqual(picked.map((f) => f.name), ['tree_0', 'tree_1', 'tree_2', 'tree_18']);

  // Legacy Psych section altAnim / note kind "Alt Animation" normalizes to 'alt'
  const babsAltChart = parseLegacyFNFChart({
    song: {
      song: 'Babs Seed',
      bpm: 135,
      notes: [
        { mustHitSection: false, altAnim: true, sectionNotes: [[1000, 0, 0]] },
        { mustHitSection: false, altAnim: false, sectionNotes: [[1500, 1, 0, 'Alt Animation']] },
      ],
    },
  });
  assert.equal(babsAltChart.notes[0].kind, 'alt');
  assert.equal(babsAltChart.notes[1].kind, 'alt');

  // Indie Cross Nightmare Run (Hard-only) & Burning In Hell stage mappings
  const nmRun = SONGS_CATALOG.find((s) => s.id === 'nightmare-run');
  assert.equal(nmRun?.stageId, 'bendyChase');
  assert.deepEqual(nmRun?.difficulties, ['hard']);
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'burning-in-hell' && s.stageId === 'sansHall'));

  // Vs. Whitty songs assign standing GF holding speaker (gf-whitty)
  for (const id of ['lo-fight', 'overhead', 'ballistic']) {
    const entry = SONGS_CATALOG.find((s) => s.id === id);
    assert.equal(entry?.githubMod?.girlfriendIdOverride, 'gf-whitty');
  }
});

test('Flixel parallax projection, limoDancer left/right alternation, and babsBackyard focus', () => {
  // scroll=1 matches (world - (cam - vp/(2*z)))*z identically
  const sx1 = computeParallaxScreenCoord(400, 750, 0.9, 1.0, 1280);
  const expected1 = (400 - (750 - 1280 / (2 * 0.9))) * 0.9;
  assert.ok(Math.abs(sx1 - expected1) < 0.001);

  // scroll=0.1 limoSunset stays anchored near left edge (-53.9px) instead of shifting +460px right
  const sunsetX = computeParallaxScreenCoord(-120, 750, 0.9, 0.1, 1280);
  assert.ok(sunsetX < 0 && sunsetX > -120);

  // limoDancer alternates danceLeft (even beats) and danceRight (odd beats)
  const dancerAnims = [{ name: 'danceLeft' }, { name: 'danceRight' }];
  assert.equal(selectDancerPropAnimName(dancerAnims, 0, 'satin-panties'), 'danceLeft');
  assert.equal(selectDancerPropAnimName(dancerAnims, 1, 'satin-panties'), 'danceRight');
  assert.equal(selectDancerPropAnimName(dancerAnims, 2, 'high'), 'danceLeft');
  assert.equal(selectDancerPropAnimName(dancerAnims, 3, 'milf'), 'danceRight');

  // babsBackyard focus frames full Babs (ears to hooves) cleanly inside viewport at 0.58 dad zoom
  const camBabs = computeCameraFocusTarget({
    target: 'dad',
    stageId: 'babsBackyard',
    stageZoom: 0.58,
    bfPos: [1066, 383],
    dadPos: [426, 806],
    gfPos: [942, 340],
  });
  const babsFootY = computeParallaxScreenCoord(806, camBabs.y, 0.58, 1.1, 720);
  assert.ok(babsFootY > 540 && babsFootY < 680);
});

test('Sans Blue vs Orange bones, Nightmare Run seamless scroll, Shaggy solo_legs, Hellbreaker & Ballistic catalog fixes', () => {
  assert.equal(evaluateSansBoneDodgeResult('orange', true), 'dodged');
  assert.equal(evaluateSansBoneDodgeResult('orange', false), 'hit');
  assert.equal(evaluateSansBoneDodgeResult('sans', true), 'dodged');
  assert.equal(evaluateSansBoneDodgeResult('sans', false), 'hit');
  assert.equal(evaluateSansBoneDodgeResult('hadoken', false), 'hit');
  assert.equal(evaluateSansBoneDodgeResult('roundabout', true), 'dodged');
  assert.equal(evaluateSansBoneDodgeResult('blue', false), 'safe');
  assert.equal(evaluateSansBoneDodgeResult('blue', true), 'hit');

  const s1 = computeSeamlessHallwayScroll(2300, 50, 2400);
  assert.equal(s1.wrapped, false);
  assert.equal(s1.offset, 2350);
  const s2 = computeSeamlessHallwayScroll(2350, 100, 2400);
  assert.equal(s2.wrapped, true);
  assert.equal(s2.offset, 50);

  assert.equal(shouldDrawShaggySoloLegs('pshaggy', 'idle'), true);
  assert.equal(shouldDrawShaggySoloLegs('pshaggy', 'singUP'), false);
  assert.equal(shouldDrawShaggySoloLegs('shaggy', 'idle'), false);

  const hellbreaker = SONGS_CATALOG.find((s) => s.id === 'hellbreaker-remake');
  assert.ok(hellbreaker?.githubMod?.opponentVocalsPath?.includes('Voices-Opponent.ogg'));
  assert.ok(SONGS_CATALOG.some((s) => s.id === 'ballistic-old' && s.bpm === 210));
  assert.equal(SONGS_CATALOG.find((s) => s.id === 'devils-gambit')?.stageId, 'devilHall');
  assert.equal(SONGS_CATALOG.find((s) => s.id === 'bad-time')?.opponentId, 'sansNightmare');
});

test('Randomizer builds full-week vocal pool and splices random charts, keys, difficulty, stage, characters & mechanics', () => {
  const vocalPool = buildAllWeekVocalPool();
  assert.ok(vocalPool.length >= 30);
  assert.ok(vocalPool.some((v) => v.url.includes('bopeebo')));
  assert.ok(vocalPool.some((v) => v.url.includes('spookeez')));
  assert.ok(vocalPool.some((v) => v.url.includes('Voices-Opponent.ogg')));
  assert.ok(RANDOMIZER_STAGE_POOL.includes('devilHall'));
  assert.equal(RANDOMIZER_KEY_COUNTS.length, 20);
  assert.equal(RANDOMIZER_KEY_COUNTS[0], 1);
  assert.equal(RANDOMIZER_KEY_COUNTS[19], 20);
  assert.ok(RANDOMIZER_STAGE_MECHANIC_POOL.includes('spooky_flash'));
  assert.ok(RANDOMIZER_SPRITE_POOL.length >= 25);

  const makeMockChart = (songId: string, durationMs: number, count: number) => ({
    songId,
    songName: songId,
    artist: 'Test',
    charter: 'Test',
    difficulty: 'hard',
    variation: 'default',
    bpm: 150,
    timeChanges: [{ t: 0, b: 0, bpm: 150 }],
    scrollSpeed: 2.0,
    stageId: 'mainStage',
    playerId: 'bf',
    opponentId: 'dad',
    girlfriendId: 'gf',
    playerVocalsId: 'bf',
    opponentVocalsId: 'dad',
    durationMs,
    events: [],
    notes: Array.from({ length: count }, (_, i) => ({
      id: `${songId}-${i}`,
      timeMs: 1000 + i * 350,
      lane: i % 2 === 0 ? i % 4 : (i % 4) + 4,
      direction: (i % 4) as 0 | 1 | 2 | 3,
      isPlayer: i % 2 === 0,
      sustainLengthMs: 0,
      hit: false,
      missed: false,
      sustainProgressMs: 0,
      holding: false,
      sustainCompleted: false,
    })),
  });

  const rng = createSeededRng(42);
  const mashed = spliceRandomChartData({
    baseChart: makeMockChart('bopeebo', 60000, 120),
    donorCharts: [makeMockChart('spookeez', 60000, 120), makeMockChart('ballistic', 60000, 120)],
    playerVocalsUrl: '/api/fnf/songs/spookeez/Voices-bf.mp3',
    opponentVocalsUrl: '/api/fnf/songs/dad/Voices-dad.mp3',
    stageId: 'devilHall',
    playerId: 'pico-playable',
    opponentId: 'sansNightmare',
    girlfriendId: 'scootaloo',
    keyCount: 7,
    difficulty: 'nightmare',
    scrollSpeed: 2.45,
    modchartPreset: 'wave',
    enabledMechanics: ['orange_bone', 'blue_bone', 'parry'],
    enableDodgeEvents: true,
    enableCupPew: true,
    rng,
  });

  assert.equal(mashed.stageId, 'devilHall');
  assert.equal(mashed.playerId, 'pico-playable');
  assert.equal(mashed.opponentId, 'sansNightmare');
  assert.equal(mashed.girlfriendId, 'scootaloo');
  assert.equal(mashed.keyCount, 7);
  assert.equal(mashed.difficulty, 'nightmare');
  assert.equal(mashed.scrollSpeed, 2.45);
  assert.equal(mashed.playerVocalsUrl, '/api/fnf/songs/spookeez/Voices-bf.mp3');
  assert.equal(mashed.opponentVocalsUrl, '/api/fnf/songs/dad/Voices-dad.mp3');
  assert.ok(mashed.notes.some((n) => n.isPlayer));
  assert.ok(mashed.notes.some((n) => !n.isPlayer));
  assert.ok(mashed.notes.some((n) => n.kind === 'orange_bone' || n.kind === 'blue_bone' || n.kind === 'parry'));
  assert.ok(mashed.events.some((e) => e.e === 'TriggerRandomDodge'));
  assert.ok(mashed.events.some((e) => e.e === 'SetModchart'));
  assert.ok(mashed.events.some((e) => e.e === 'TriggerRandomCupShot'));
});

test('Botplay counters all Cuphead attacks without cooldown spam, supports 1K-20K keys, mixes distinct vocals, and preserves GF Sing', () => {
  // Cuphead attack triggers ONLY at 100% card charge with zero cooldown (prevents spam in manual & Botplay!)
  assert.equal(canTriggerCupAttack(99, 0), false);
  assert.equal(canTriggerCupAttack(100, 500), false);
  assert.equal(canTriggerCupAttack(100, 0), true);
  assert.equal(shouldBotplayTriggerCupAttack(true, 39, 0), false);
  assert.equal(shouldBotplayTriggerCupAttack(true, 99, 0), false);
  assert.equal(shouldBotplayTriggerCupAttack(true, 100, 1200), false);
  assert.equal(shouldBotplayTriggerCupAttack(true, 100, 0), true);
  assert.equal(shouldBotplayTriggerCupAttack(false, 100, 0), true);

  // Full 1K..20K key mode expansion & bounded 1280px strumline geometry
  assert.equal(clampKeyCount(0), 1);
  assert.equal(clampKeyCount(25), 20);
  for (const kc of [1, 2, 3, 5, 10, 15, 20]) {
    assert.equal(buildMultiKeyDirections(kc).length, kc);
    const specs = getKeyLaneSpecs(kc);
    assert.equal(specs.length, kc);
    const metrics = getStrumlineMetrics(kc, 1280, false);
    const plrRight = metrics.playerBaseX + (kc - 1) * metrics.spacing;
    assert.ok(metrics.opponentBaseX >= 20, `${kc}K opponentBaseX >= 20`);
    assert.ok(plrRight <= 1260, `${kc}K player right <= 1260`);
    const expanded = expandNotesToKeyCount(
      [
        {
          id: 'k1',
          timeMs: 1000,
          lane: 0,
          direction: 0,
          isPlayer: true,
          sustainLengthMs: 0,
          hit: false,
          missed: false,
          sustainProgressMs: 0,
          holding: false,
          sustainCompleted: false,
        },
      ],
      kc
    );
    assert.ok(expanded[0].lane >= 0 && expanded[0].lane < kc);
  }

  // Randomizer picks player/opponent vocals distinct from base song instrumental
  const distinct = pickDistinctRandomizerVocals({
    baseSongId: 'devils-gambit',
    baseInstUrl: '/api/gh/brightfyregit/Indie-Cross-Public/master/assets/songs/devils-gambit/Inst.ogg',
    playerPool: [
      '/api/gh/brightfyregit/Indie-Cross-Public/master/assets/songs/devils-gambit/Voices.ogg',
      '/api/fnf/songs/bopeebo/Voices-bf.mp3',
    ],
    opponentPool: [
      '/api/gh/brightfyregit/Indie-Cross-Public/master/assets/songs/devils-gambit/Voices.ogg',
      '/api/fnf/songs/spookeez/Voices-spooky.mp3',
    ],
    rng: createSeededRng(7),
  });
  assert.equal(distinct.playerVocalsUrl, '/api/fnf/songs/bopeebo/Voices-bf.mp3');
  assert.equal(distinct.opponentVocalsUrl, '/api/fnf/songs/spookeez/Voices-spooky.mp3');

  // 'GF Sing' legacy note type maps to 'gf' so Babs Sneed / Cheerleader notes trigger GF singing
  const gfChart = parseLegacyFNFChart({
    song: {
      song: 'GF Test',
      bpm: 120,
      notes: [
        {
          mustHitSection: true,
          sectionNotes: [[500, 0, 0, 'GF Sing']],
        },
      ],
    },
  });
  assert.equal(gfChart.notes[0].kind, 'gf');

  // Hazard mines detected across base + mod note kinds while orange_bone/parry/heal remain playable
  assert.equal(isHazardMineKind('hurt'), true);
  assert.equal(isHazardMineKind('mine'), true);
  assert.equal(isHazardMineKind('blue_bone'), true);
  assert.equal(isHazardMineKind('tiaraMine'), true);
  assert.equal(isHazardMineKind('spoonMine'), true);
  assert.equal(isHazardMineKind('orange_bone'), false);
  assert.equal(isHazardMineKind('parry'), false);
  assert.equal(isHazardMineKind('heal'), false);
  assert.equal(isHazardMineKind('normal'), false);

  // Randomizer resolves mod opponent icons (e.g. garghost, tricky, nm-cuphead) with real iconConfig
  assert.equal(resolveIconId('charabattle'), 'bf');
  const garMeta = resolveRandomizerOpponentMeta('garghost');
  assert.ok(garMeta.iconConfig?.url?.includes('garcello'));
  const cupMeta = resolveRandomizerOpponentMeta('nm-cuphead');
  assert.ok(cupMeta.iconConfig?.url);

  // Mod charts with instUrl set never fabricate nonexistent /api/fnf/songs/<mod>/Voices-... URLs
  const modResolved = resolveChartAudioUrls({
    songId: 'last-reel',
    songName: 'Last Reel',
    artist: 'Indie Cross',
    charter: 'Test',
    difficulty: 'hard',
    variation: 'default',
    bpm: 180,
    timeChanges: [{ t: 0, b: 0, bpm: 180 }],
    scrollSpeed: 2.5,
    stageId: 'bendyFactory',
    playerId: 'bf',
    opponentId: 'bendy',
    girlfriendId: 'gf',
    playerVocalsId: 'bf',
    opponentVocalsId: 'bendo',
    instUrl: '/api/gh/brightfyregit/Indie-Cross-Public/master/assets/songs/last-reel/Inst.ogg',
    playerVocalsUrl: '/api/gh/brightfyregit/Indie-Cross-Public/master/assets/songs/last-reel/Voices.ogg',
    durationMs: 120000,
    notes: [],
    events: [],
  });
  assert.equal(modResolved.opponentVocalsUrl, undefined);
});

test('SoniBuild36 V-Slice mod catalog, chart events, character/stage assets, and Spaghetti/headless fixes', () => {
  const soniEntry = SONGS_CATALOG.find((s) => s.id === 'sonibuild36');
  assert.ok(soniEntry, 'sonibuild36 catalog entry exists');
  assert.equal(soniEntry.weekId, 'mod-sonic');
  assert.equal(soniEntry.stageId, 'fakehill');
  assert.equal(soniEntry.opponentId, 'sonic-exe');
  assert.equal(soniEntry.localMod?.format, 'vslice');
  assert.equal(resolveIconId('sonic-exe'), 'carlos');
  assert.equal(resolveIconId('javier_quieto'), 'carlos');
  assert.equal(resolveIconId('javier'), 'carlos');

  assert.ok(RANDOMIZER_STAGE_POOL.includes('fakehill'));
  assert.ok(RANDOMIZER_STAGE_POOL.includes('glitchill'));

  const baseDir = path.resolve(process.cwd(), 'public/mods/sonibuild36');
  const meta = JSON.parse(
    fs.readFileSync(path.join(baseDir, 'data/songs/song342/song342-metadata.json'), 'utf8')
  );
  const rawChart = JSON.parse(
    fs.readFileSync(path.join(baseDir, 'data/songs/song342/song342-chart.json'), 'utf8')
  );
  const parsed = parseVSliceChart('sonibuild36', meta, rawChart, 'hard', 'default');
  assert.equal(parsed.bpm, 200);
  assert.equal(parsed.stageId, 'fakehill');
  assert.equal(parsed.opponentId, 'sonic-exe');
  assert.equal(parsed.girlfriendId, 'gfjav');
  assert.ok(parsed.notes.length > 500);
  assert.ok(parsed.events.some((e) => e.e === 'CharacterChange+' && (e.v as { newchar?: string })?.newchar === 'javier_quieto'));
  assert.ok(parsed.events.some((e) => e.e === 'ChangeStage' && (e.v as { stageid?: string })?.stageid === 'glitchill'));
  assert.ok(parsed.events.some((e) => e.e === 'Jumpscare'));

  for (const rel of [
    'data/stages/fakehill.json',
    'data/stages/glitchill.json',
    'data/characters/sonic-exe.json',
    'data/characters/javier_quieto.json',
    'data/characters/javier.json',
    'data/characters/gfjav.json',
    'images/javiergrito_rebuilt.png',
    'images/javiergrito_rebuilt.xml',
    'images/icons/icon-carlos.png',
    'images/s1titlecard/ZoneCircle.png',
    'images/s1titlecard/Week.png',
    'sounds/scrimer.ogg',
  ]) {
    assert.ok(fs.existsSync(path.join(baseDir, rel)), `Missing mod asset: ${rel}`);
  }

  // Updated Spaghetti camera framing & headless cooldown logic
  const camSserafim = computeCameraFocusTarget({
    target: 'mid',
    stageId: 'sserafim',
    stageZoom: 0.5,
    bfPos: [1530, 970],
    dadPos: [70, 470],
    gfPos: [938.5, 392],
  });
  assert.deepEqual(camSserafim, { x: 460, y: 290 });
  assert.equal(computeRenderCooldownMs(8, true), 90);
  assert.equal(computeRenderCooldownMs(200, true), 260);
  assert.equal(computeRenderCooldownMs(6, false), 0);
  assert.equal(computeRenderCooldownMs(20, false), 28);
});

test('Babs Seed gfSection routing, SoniBuild36 ScrollSpeed, and exclusive Your Mix config', () => {
  // 1. ScrollSpeed relative vs absolute math
  assert.equal(computeStrumlineScrollSpeed(3.2, 2, false), 6.4);
  assert.equal(computeStrumlineScrollSpeed(3.2, 4.5, true), 4.5);

  // 2. Babs Seed gfSection FocusCamera & GF-only note assignment
  const gfSecChart = parseLegacyFNFChart({
    song: {
      song: 'Babs GF Section Test',
      bpm: 160,
      notes: [
        {
          mustHitSection: false,
          gfSection: true,
          sectionNotes: [
            [1000, 1, 0], // section owner note -> gf
            [1250, 5, 0], // player note -> remains player
          ],
        },
      ],
    },
  });
  assert.equal(gfSecChart.events[0].v, 2);
  assert.equal(gfSecChart.notes[0].isPlayer, false);
  assert.equal(gfSecChart.notes[0].kind, 'gf');
  assert.equal(gfSecChart.notes[1].isPlayer, true);
  assert.equal(gfSecChart.notes[1].kind, undefined);

  // Verify real Babs Seed chart produces Scootaloo GF focus sections
  const babsPath = path.resolve(
    process.cwd(),
    'public/mods/babs-sneed/The Real Babs Seed Song/data/the-real-babs-seed-song/the-real-babs-seed-song.json'
  );
  const babsRaw = JSON.parse(fs.readFileSync(babsPath, 'utf8'));
  const babsParsed = parseLegacyFNFChart(babsRaw, 'hard');
  assert.ok(babsParsed.events.some((e) => e.e === 'FocusCamera' && e.v === 2));
  assert.ok(babsParsed.notes.some((n) => n.kind === 'gf' && !n.isPlayer));

  // 3. 'your' variation exists ONLY on sonibuild36
  const songsWithYour = SONGS_CATALOG.filter((s) => s.variations.includes('your'));
  assert.deepEqual(
    songsWithYour.map((s) => s.id),
    ['sonibuild36']
  );

  const soniBase = path.resolve(process.cwd(), 'public/mods/sonibuild36');
  const soniMeta = JSON.parse(
    fs.readFileSync(path.join(soniBase, 'data/songs/song342/song342-metadata.json'), 'utf8')
  );
  const soniChart = JSON.parse(
    fs.readFileSync(path.join(soniBase, 'data/songs/song342/song342-chart.json'), 'utf8')
  );
  const soniYour = applySoniYourMixToChart(
    parseVSliceChart('sonibuild36', soniMeta, soniChart, 'hard', 'your')
  );
  assert.equal(soniYour.yourMixMode, true);
  assert.equal(soniYour.opponentId, 'yourmix-opp');
  assert.equal(soniYour.girlfriendId, 'none');
  assert.equal(soniYour.playerId, 'bf-yourmix');
  assert.equal(soniYour.keyCount, YOUR_MIX_STANDARD_ENGINE_LANES);
  assert.equal(soniYour.yourMixKeyCount, YOUR_MIX_MAX_DISPLAY_KEYS);
  assert.equal(soniYour.scrollSpeed, 999999);
  assert.equal(resolveIconId(soniYour.opponentId), 'yourmix');
  assert.equal(soniYour.displayKeysCount, '5,484,094,245');
  assert.equal(soniYour.displayBpm, '5,484,094,245');
  assert.ok(soniYour.displayNotesCount?.includes('(60 digits)'), `Expected 60-digit note label, got ${soniYour.displayNotesCount}`);
  assert.equal(YOUR_MIX_TARGET_NOTES_BIG_STR.length, 60);
  assert.ok(soniYour.displayScrollSpeed?.startsWith('999'));

  // Exclusive Your Mix key scroller keeps 5,484,094,245 at 128 lanes, and unlocks 512 1px lanes ONLY for multi-nine (285x9)
  assert.equal(resolveActiveKeyCountForChart(soniYour, 4), 128);
  assert.equal(resolveActiveKeyCountForChart({ keyCount: 4 }, 20), 20);
  assert.equal(clampYourMixDisplayKeys(20), 21);
  assert.equal(clampYourMixDisplayKeys(5_484_094_245), 5_484_094_245);
  const customYour = applySoniYourMixToChart(
    parseVSliceChart('sonibuild36', soniMeta, soniChart, 'hard', 'your'),
    64
  );
  assert.equal(customYour.keyCount, 64);
  assert.equal(customYour.displayKeysCount, '64');
  assert.equal(resolveActiveKeyCountForChart(customYour, 4), 64);
  const hyperMetrics = getStrumlineMetrics(128, 1280, false);
  assert.ok(hyperMetrics.opponentBaseX >= 20);
  assert.ok(hyperMetrics.playerBaseX + 127 * hyperMetrics.spacing <= 1260);

  // Ultra-Nines (285x9) activates 512 true 1px-spaced engine lanes distinct from 5,484,094,245
  const ultraYour = applySoniYourMixToChart(
    parseVSliceChart('sonibuild36', soniMeta, soniChart, 'hard', 'your'),
    YOUR_MIX_ULTRA_NINES_STR
  );
  assert.equal(ultraYour.keyCount, YOUR_MIX_MAX_ENGINE_LANES);
  assert.equal(ultraYour.keyCount, 512);
  assert.equal(ultraYour.displayKeysCount, YOUR_MIX_ULTRA_NINES_STR);
  assert.equal(resolveActiveKeyCountForChart(ultraYour, 4), 512);
  const pixelMetrics = getStrumlineMetrics(512, 1280, false);
  assert.equal(pixelMetrics.spacing, 1);
  assert.ok(pixelMetrics.opponentBaseX >= 20);
  assert.ok(pixelMetrics.playerBaseX + 511 * pixelMetrics.spacing <= 1260);
  assert.ok(ultraYour.notes.some((n) => n.isPlayer && n.lane >= 256 && n.lane < 512));

  // Scaled Your Mix hit counter reaches 700,000,000,000,000 cleanly across full chart clears
  assert.equal(computeYourMixScaledHits(0, 1000), 0);
  assert.equal(computeYourMixScaledHits(500, 1000), 350_000_000_000_000);
  assert.equal(computeYourMixScaledHits(1000, 1000), YOUR_MIX_TARGET_NOTES);

  // Cruel Whispers Oblivion Botplay ONLY presses Jump/Duck inside active hazard window / Hold QTE and releases cleanly otherwise
  assert.equal(resolveVorexBotAction(null, null, 0), 'release');
  assert.equal(
    resolveVorexBotAction({ active: true, kind: 'jump', elapsedMs: 100, impactMs: 900, hitEvaluated: false }, null, 0),
    'release'
  );
  assert.equal(
    resolveVorexBotAction({ active: true, kind: 'jump', elapsedMs: 720, impactMs: 900, hitEvaluated: false }, null, 0),
    'jump'
  );
  assert.equal(
    resolveVorexBotAction({ active: true, kind: 'duck', elapsedMs: 850, impactMs: 900, hitEvaluated: false }, null, 0),
    'duck'
  );
  assert.equal(
    resolveVorexBotAction({ active: true, kind: 'duck', elapsedMs: 1080, impactMs: 900, hitEvaluated: true }, null, 0),
    'release'
  );
  assert.equal(resolveVorexBotAction(null, 'hold', 42), 'jump');
  assert.equal(resolveVorexBotAction(null, 'hold', 100), 'release');
  assert.equal(resolveVorexBotAction(null, 'mash', 50), 'release');

  // Heavily overcharted across 128 real engine keys while strictly synced to real BF (>=9600ms) and Javier (>=19200ms) vocals
  assert.ok(soniYour.notes.length > 5000 && soniYour.notes.length <= 16500);
  assert.equal(soniYour.notes.some((n) => n.timeMs < 9600), false);
  assert.equal(soniYour.notes.some((n) => !n.isPlayer && n.timeMs < 19200), false);
  assert.ok(soniYour.notes.some((n) => n.isPlayer && n.lane >= 64 && n.lane < 128));
  assert.ok(soniYour.notes.some((n) => !n.isPlayer && n.lane >= 128 && n.lane < 256));
  assert.ok(soniYour.notes.some((n) => n.kind === 'hurt' && n.isPlayer));

  // PCM vocal envelope helper adds chords ONLY where genuine vocal waveform RMS is energetic
  const silentBuf = new Float32Array(44100 * 12);
  const noBoost = boostYourMixWithVocalPcm(soniYour.notes.slice(0, 50), silentBuf, 44100, 128);
  assert.equal(noBoost.length, 50);
  const activeBuf = new Float32Array(44100 * 12);
  for (let i = Math.floor(44100 * 9.5); i < Math.floor(44100 * 9.8); i++) {
    activeBuf[i] = 0.45 * Math.sin(i * 0.25);
  }
  const boosted = boostYourMixWithVocalPcm(soniYour.notes.slice(0, 50), activeBuf, 44100, 128);
  assert.ok(boosted.length > 50);
  assert.ok(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/20261203_132549_a7a4a9b8.png')),
    'Uploaded Your Mix opponent PNG exists'
  );
});

test('SoniBuild36 Your Mix 777-digit mode maps to 512 1px lanes, 3x density, and 80x mechanics', () => {
  assert.equal(YOUR_MIX_QUINTILLION_STR.length, YOUR_MIX_777_DIGITS);
  assert.equal(YOUR_MIX_777_DIGITS, 777);

  const spec = resolveYourMixKeySpec(YOUR_MIX_QUINTILLION_STR);
  assert.equal(spec.isQuintillion, true);
  assert.equal(spec.isUltraNines, false);
  assert.equal(spec.engineLanes, 512);
  assert.equal(spec.notesTarget, YOUR_MIX_QUINTILLION_TARGET_NOTES);
  assert.equal(spec.notesTarget, 2_100_000_000_000_000);
  assert.ok(spec.formattedStr.includes('(777 digits)'));

  const soniBase = path.resolve(process.cwd(), 'public/mods/sonibuild36');
  const soniMeta = JSON.parse(
    fs.readFileSync(path.join(soniBase, 'data/songs/song342/song342-metadata.json'), 'utf8')
  );
  const soniChart = JSON.parse(
    fs.readFileSync(path.join(soniBase, 'data/songs/song342/song342-chart.json'), 'utf8')
  );

  const stdYour = applySoniYourMixToChart(
    parseVSliceChart('sonibuild36', soniMeta, soniChart, 'hard', 'your'),
    YOUR_MIX_MAX_DISPLAY_KEYS
  );
  const q777Your = applySoniYourMixToChart(
    parseVSliceChart('sonibuild36', soniMeta, soniChart, 'hard', 'your'),
    YOUR_MIX_QUINTILLION_STR
  );

  assert.equal(q777Your.keyCount, 512);
  assert.equal(q777Your.bpm, 6000);
  assert.equal(q777Your.displayBpm, '164,522,827,350');
  assert.ok(q777Your.displayNotesCount?.includes('(90 digits)'), `Expected 90-digit note label, got ${q777Your.displayNotesCount}`);
  assert.equal(YOUR_MIX_QUINTILLION_TARGET_NOTES_BIG_STR.length, 90);

  const q777Mechs = q777Your.notes.filter((n) => n.kind && n.kind !== 'normal').length;
  const stdMechs = stdYour.notes.filter((n) => n.kind && n.kind !== 'normal').length;
  assert.ok(
    q777Your.notes.length >= stdYour.notes.length * 2.5,
    `777-digit chart should have >= 2.5x notes (${q777Your.notes.length} vs ${stdYour.notes.length})`
  );
  assert.ok(q777Mechs > stdMechs * 4, `Expected amplified mechanics (${q777Mechs} > ${stdMechs * 4})`);

  // Ensure 777-digit chart covers all quarters of the song without stopping mid-song
  const q1 = q777Your.notes.filter((n) => n.timeMs < 45_000).length;
  const q2 = q777Your.notes.filter((n) => n.timeMs >= 45_000 && n.timeMs < 90_000).length;
  const q3 = q777Your.notes.filter((n) => n.timeMs >= 90_000 && n.timeMs < 135_000).length;
  const q4 = q777Your.notes.filter((n) => n.timeMs >= 135_000).length;
  assert.ok(q1 > 5000 && q2 > 5000 && q3 > 5000 && q4 > 5000, `777-digit chart must span all quarters: ${q1}/${q2}/${q3}/${q4}`);

  const fallbackGenerated = generateSoniYourMixNotes(60000, 60000, 512, { isQuintillion: true });
  assert.ok(fallbackGenerated.length > 500);
});

test('SoniBuild36 Your Mix 5,252-digit mode uses strictly 5 and 2 digits, full-song coverage, and 180 mod mechanics', () => {
  assert.equal(YOUR_MIX_5252_DIGITS, 5252);
  assert.equal(YOUR_MIX_5252_STR.length, 5252);
  assert.match(YOUR_MIX_5252_STR, /^[52]{5252}$/, 'Every digit of 5,252-digit key count must be 5 or 2');

  const spec = resolveYourMixKeySpec(YOUR_MIX_5252_STR);
  assert.equal(spec.isHyper5252, true);
  assert.equal(spec.isQuintillion, false);
  assert.equal(spec.isUltraNines, false);
  assert.equal(spec.engineLanes, 512);
  assert.equal(spec.notesTarget, YOUR_MIX_5252_TARGET_NOTES);
  assert.ok(spec.formattedStr.includes('(5252 digits)'));
  assert.ok(spec.compactBadgeStr.startsWith('525252525252'));

  // Formatted badge string round-trips back to the 5,252-digit spec with only 5s and 2s
  const roundTrip = resolveYourMixKeySpec(spec.formattedStr);
  assert.equal(roundTrip.isHyper5252, true);
  assert.match(roundTrip.rawDigitsStr, /^[52]{5252}$/);

  const soniBase = path.resolve(process.cwd(), 'public/mods/sonibuild36');
  const soniMeta = JSON.parse(
    fs.readFileSync(path.join(soniBase, 'data/songs/song342/song342-metadata.json'), 'utf8')
  );
  const soniChart = JSON.parse(
    fs.readFileSync(path.join(soniBase, 'data/songs/song342/song342-chart.json'), 'utf8')
  );
  const h5252Your = applySoniYourMixToChart(
    parseVSliceChart('sonibuild36', soniMeta, soniChart, 'hard', 'your'),
    YOUR_MIX_5252_STR
  );
  assert.equal(h5252Your.isHyper5252, true);
  assert.equal(h5252Your.keyCount, 512);
  assert.equal(h5252Your.bpm, 120_000);
  assert.equal(h5252Your.displayBpm, '3,290,456,547,000');
  assert.ok(h5252Your.displayNotesCount?.includes('(120 digits)'), `Expected 120-digit note label, got ${h5252Your.displayNotesCount}`);
  assert.equal(YOUR_MIX_5252_TARGET_NOTES_BIG_STR.length, 120);
  const target5252Big = BigInt(YOUR_MIX_5252_TARGET_NOTES_BIG_STR);
  const hit1Big = computeYourMixScaledHitsBig(1, 90_000, target5252Big);
  const hitFullBig = computeYourMixScaledHitsBig(90_000, 90_000, target5252Big);
  assert.ok(hit1Big.toString().length >= 114, `Expected >= 114 combo digits from hit #1, got ${hit1Big.toString().length}`);
  assert.equal(hitFullBig, target5252Big);
  assert.equal(computeYourMixScaledHitsBig(0, 90_000, target5252Big), 0n);

  const q1 = h5252Your.notes.filter((n) => n.timeMs < 45_000).length;
  const q2 = h5252Your.notes.filter((n) => n.timeMs >= 45_000 && n.timeMs < 90_000).length;
  const q3 = h5252Your.notes.filter((n) => n.timeMs >= 90_000 && n.timeMs < 135_000).length;
  const q4 = h5252Your.notes.filter((n) => n.timeMs >= 135_000).length;
  assert.ok(q1 > 6000 && q2 > 6000 && q3 > 6000 && q4 > 6000, `5252-digit chart must span all quarters: ${q1}/${q2}/${q3}/${q4}`);

  // 180-mod mechanics roster
  assert.equal(FNF_MOD_MECHANICS_COUNT, FNF_MOD_MECHANICS.length);
  assert.ok(FNF_MOD_MECHANICS_COUNT >= 170, `Expected full mod mechanics roster, got ${FNF_MOD_MECHANICS_COUNT}`);
  const m0 = pickModMechanicAtTime(0, 950);
  const m1 = pickModMechanicAtTime(950, 950);
  assert.equal(m0.id, 1);
  assert.equal(m1.id, 2);
});

test('Beat Battle MS precision scoring rewards lower millisecond offsets strictly', () => {
  const p0 = computeBeatBattleMsPoints(0);
  const p25 = computeBeatBattleMsPoints(25);
  const p90 = computeBeatBattleMsPoints(90);
  const p165 = computeBeatBattleMsPoints(165);
  const pMiss = computeBeatBattleMsPoints(170);

  assert.equal(p0, 500);
  assert.ok(p0 > p25);
  assert.ok(p25 > p90);
  assert.ok(p90 > p165);
  assert.ok(p165 >= 25);
  assert.equal(pMiss, 0);
  assert.equal(computeBeatBattleMsPoints(-5), 0);
});

test('Adaptive Opponent Skill Profile blends history and samples misses realistically', () => {
  const updated = updateSkillProfileWithResult(DEFAULT_SKILL_PROFILE, {
    sick: 20,
    good: 30,
    bad: 20,
    shit: 10,
    misses: 20,
    accuracy: 68.5,
    score: 12000,
  });
  assert.equal(updated.gamesPlayed, 1);
  assert.ok(Math.abs(updated.missRate - 0.2) < 1e-6);
  assert.ok(Math.abs(updated.sickRate + updated.goodRate + updated.badRate + updated.shitRate + updated.missRate - 1) < 1e-6);

  let missHits = 0;
  let sickHits = 0;
  for (let i = 1; i <= 200; i++) {
    const res = sampleMatchedOpponentJudgement(updated, i);
    if (res.isMiss) missHits++;
    if (res.rating === 'sick') sickHits++;
  }
  assert.ok(missHits > 15 && missHits < 80, `Expected realistic miss count (~40), got ${missHits}`);
  assert.ok(sickHits > 15 && sickHits < 80, `Expected realistic sick count (~40), got ${sickHits}`);
});

test('Community Firestore note tuple serialization avoids nested arrays and round-trips cleanly', () => {
  const sampleNotes = compactTuplesToChartNotes(
    [
      [1200, 0, 0],
      [1500, 2, 240, 'hurt'],
      [1800, 5, 100],
    ],
    4
  );
  assert.equal(sampleNotes.length, 3);
  assert.equal(sampleNotes[0].isPlayer, true);
  assert.equal(sampleNotes[1].kind, 'hurt');
  assert.equal(sampleNotes[2].isPlayer, false);

  const tuples = chartNotesToCompactTuples(sampleNotes);
  assert.equal(tuples.length, 3);
  const flatMaps = sanitizeNoteMapsForFirestore(tuples);
  assert.equal(flatMaps.length, 3);
  assert.equal(Array.isArray(flatMaps[0]), false);
  assert.deepEqual(flatMaps[1], { t: 1500, l: 2, s: 240, k: 'hurt' });

  const roundTripped = noteMapsToCompactTuples(flatMaps);
  assert.deepEqual(roundTripped, tuples);
});

test('Gameplay Recorder selects HD-capable MP4 codecs, monotonic timestamps, and safe MP4 filenames', () => {
  assert.equal(formatRecDuration(0), '0:00');
  assert.equal(formatRecDuration(65400), '1:05');
  assert.equal(sanitizeRecordingFilename('Oblivion (Cruel Whispers)!'), 'fnf-ai-engine-oblivion-cruel-whispers.mp4');
  assert.equal(sanitizeRecordingFilename('   '), 'fnf-ai-engine-gameplay.mp4');

  const fhdCandidates = pickWebCodecsVideoCandidates(1920, 1080);
  assert.equal(fhdCandidates[0].codec, 'avc1.64002A', '1080p60 must prefer H.264 High Level 4.2');
  assert.equal(fhdCandidates.some((c) => c.codec === 'avc1.42E01E'), false);

  const hdCandidates = pickWebCodecsVideoCandidates(1280, 720);
  assert.equal(hdCandidates[0].codec, 'avc1.420028');
  assert.equal(
    hdCandidates.some((c) => c.codec === 'avc1.42E01E'),
    false,
    'HD 1280x720 must exclude H.264 Level 3.0 (avc1.42E01E)'
  );

  assert.equal(computeMonotonicFrameTimestampUs(-1, 0), 0);
  assert.equal(computeMonotonicFrameTimestampUs(0, 16_667), 16_667);
  assert.equal(computeMonotonicFrameTimestampUs(16_667, 16_667), 17_667);
  assert.equal(computeMonotonicFrameTimestampUs(17_667, 4_200_000), 4_200_000);

  // Small jitter keeps contiguous audio crackle-free; large lag snaps tightly to shared video clock
  assert.equal(computeSyncedAudioTimestampUs(100_000, 140_000, 80_000), 100_000);
  assert.equal(computeSyncedAudioTimestampUs(100_000, 350_000, 80_000), 350_000);

  // Quality ladder opens at 12K 240fps and steps down smoothly to the GPU/browser max
  const ladderYT = buildRecordingQualityLadder('max-12k-240', false, true);
  assert.equal(ladderYT[0].width, 11520);
  assert.equal(ladderYT[0].height, 6480);
  assert.equal(ladderYT[0].fps, 240);
  const ladderTT = buildRecordingQualityLadder('max-12k-240', true, false);
  assert.equal(ladderTT[0].width, 6480);
  assert.equal(ladderTT[0].height, 11520);

  // Audio-Master-Clock interpolation stays strictly locked to encoded audio + capped 100ms delta
  assert.equal(computeAudioMasterVideoTimestampUs(-1, 0, 0), 0);
  assert.equal(computeAudioMasterVideoTimestampUs(0, 20_000, 12), 32_000);
  assert.equal(computeAudioMasterVideoTimestampUs(32_000, 20_000, 5_000), 120_000);

  // Private Creator Vault is strictly restricted to the owner account
  assert.equal(isOwnerVaultUser('pereirajosepereira0425@gmail.com'), true);
  assert.equal(isOwnerVaultUser('  PEREIRAJOSEPEREIRA0425@GMAIL.COM '), true);
  assert.equal(isOwnerVaultUser(null), false);
  assert.equal(isOwnerVaultUser(''), false);
  assert.equal(isOwnerVaultUser('randomplayer@gmail.com'), false);
  assert.deepEqual(getVaultRenderDimensions('youtube'), { width: 1920, height: 1080, fps: 60, bitrate: 22_000_000 });
  assert.deepEqual(getVaultRenderDimensions('tiktok'), { width: 1080, height: 1920, fps: 60, bitrate: 22_000_000 });
  assert.equal(YOUR_MIX_VAULT_CLIPS.length, 3);
});

test('Your Mix eye jumpscare mirrors javiergrito_rebuilt Sparrow rig cadence and preserves chart events', () => {
  const soniBase = path.resolve(process.cwd(), 'public/mods/sonibuild36');
  const xmlText = fs.readFileSync(path.join(soniBase, 'images/javiergrito_rebuilt.xml'), 'utf8');
  const atlasFrames = parseSparrowXml(xmlText);
  const screamer = atlasFrames.filter((f) => f.name.startsWith('Screamer'));
  assert.equal(screamer.length, 39);

  // Frame 0 rises from the bottom-center trim rect (-frameX=416, -frameY=498, 512x222)
  const p0 = computeEyeJumpscarePose(screamer[0], 0, screamer.length, 1280, 720);
  assert.equal(p0.isFullScream, false);
  assert.ok(p0.cy > 550, `Expected rising frame 0 near bottom edge, got cy=${p0.cy}`);

  // Frame 13 lunges huge across screen approaching full scream
  const p13 = computeEyeJumpscarePose(screamer[13], 13, screamer.length, 1280, 720);
  assert.ok(p13.drawW > p0.drawW * 2, 'Expected frame 13 eye lunge to scale dramatically wider than frame 0');

  // Held full-screen frames 24 & 25 share the exact atlas tile (x=2560, y=0) so tilt/shake stay synchronized
  const p24 = computeEyeJumpscarePose(screamer[24], 24, screamer.length, 1280, 720);
  const p25 = computeEyeJumpscarePose(screamer[25], 25, screamer.length, 1280, 720);
  const p28 = computeEyeJumpscarePose(screamer[28], 28, screamer.length, 1280, 720);
  assert.equal(p24.isFullScream, true);
  assert.equal(Math.sign(p24.rotationRad), Math.sign(p25.rotationRad));
  assert.notEqual(p24.cx, p28.cx, 'Distinct Screamer keyframe tiles must snap to new jitter positions');

  const soniMeta = JSON.parse(fs.readFileSync(path.join(soniBase, 'data/songs/song342/song342-metadata.json'), 'utf8'));
  const soniChart = JSON.parse(fs.readFileSync(path.join(soniBase, 'data/songs/song342/song342-chart.json'), 'utf8'));
  const h5252Your = applySoniYourMixToChart(
    parseVSliceChart('sonibuild36', soniMeta, soniChart, 'hard', 'your'),
    YOUR_MIX_5252_STR
  );
  const jumpscares = h5252Your.events.filter((ev) => ev.e === 'Jumpscare').map((ev) => ev.t);
  assert.deepEqual(jumpscares, [66450, 174900]);
});

test('Cruel Whispers Oblivion (vorex) authentic fireballs, NOTE_assets XML, real OGG schedules, and matte scoping', () => {
  const obBase = path.resolve(process.cwd(), 'public/mods/oblivion');
  const noteFrames = parseSparrowXml(fs.readFileSync(path.join(obBase, 'images/fx/NOTE_assets.xml'), 'utf8'));
  const splashFrames = parseSparrowXml(fs.readFileSync(path.join(obBase, 'images/fx/noteSplashes.xml'), 'utf8'));
  const energyFrames = parseSparrowXml(fs.readFileSync(path.join(obBase, 'images/fx/Energy_flares.xml'), 'utf8'));
  const flareFrames = parseSparrowXml(fs.readFileSync(path.join(obBase, 'images/fx/Flares.xml'), 'utf8'));

  for (const dir of [0, 1, 2, 3] as const) {
    assert.ok(getFramesByPrefix(noteFrames, VOREX_NOTE_PREFIXES[dir]).length > 0, `Missing note prefix for ${dir}`);
    assert.ok(getFramesByPrefix(noteFrames, VOREX_STRUM_STATIC_PREFIXES[dir]).length > 0, `Missing strum static for ${dir}`);
    assert.ok(getFramesByPrefix(noteFrames, VOREX_STRUM_PRESS_PREFIXES[dir]).length > 0, `Missing strum press for ${dir}`);
    assert.ok(getFramesByPrefix(noteFrames, VOREX_STRUM_CONFIRM_PREFIXES[dir]).length > 0, `Missing strum confirm for ${dir}`);
    assert.ok(getFramesByPrefix(noteFrames, VOREX_HOLD_PIECE_PREFIXES[dir]).length > 0, `Missing hold piece for ${dir}`);
    assert.ok(getFramesByPrefix(noteFrames, VOREX_HOLD_END_PREFIXES[dir]).length > 0, `Missing hold end for ${dir}`);
    assert.ok(getFramesByPrefix(splashFrames, VOREX_SPLASH_PREFIXES[dir]).length > 0, `Missing splash prefix for ${dir}`);
  }
  assert.equal(VOREX_HOLD_END_PREFIXES[0], 'pruple end hold');

  const jumpAssets = resolveVorexFireballAssets('jump');
  assert.equal(jumpAssets.energyPrefix, 'Flare Pink instance 1');
  assert.equal(jumpAssets.orbPrefix, 'FlareJump instance 1');
  assert.equal(jumpAssets.glowKey, 'glowPink');
  assert.ok(getFramesByPrefix(energyFrames, jumpAssets.energyPrefix).length > 0);
  assert.ok(getFramesByPrefix(flareFrames, jumpAssets.orbPrefix).length > 0);

  const duckAssets = resolveVorexFireballAssets('duck');
  assert.equal(duckAssets.energyPrefix, 'Flare Yellow instance 1');
  assert.equal(duckAssets.orbPrefix, 'FlareDuck instance 1');
  assert.equal(duckAssets.glowKey, 'glowYellow');
  assert.ok(getFramesByPrefix(energyFrames, duckAssets.energyPrefix).length > 0);
  assert.ok(getFramesByPrefix(flareFrames, duckAssets.orbPrefix).length > 0);
  assert.ok(duckAssets.laneY < jumpAssets.laneY, 'Duck fireball lane must fly higher (smaller Y) than Jump fireball lane');

  const flareCues = buildVorexWarningSoundSchedule('flare', 315.79, 1);
  assert.deepEqual(
    flareCues.map((c) => c.key),
    ['vorexBap1', 'vorexBap2', 'vorexBap3', 'fireBallCloseIn', 'fireAttack1', 'fireBallThrow']
  );
  assert.ok(flareCues[1].delaySec > flareCues[0].delaySec && flareCues[2].delaySec > flareCues[1].delaySec);

  const handCues = buildVorexWarningSoundSchedule('hand', 315.79, 1);
  assert.deepEqual(
    handCues.map((c) => c.key),
    ['vorexBap1', 'vorexBap2', 'vorexBap3', 'powerWaveCharge']
  );

  for (const cue of [...flareCues, ...handCues]) {
    const fileMap: Record<string, string> = {
      vorexBap1: 'sounds/bap.ogg',
      vorexBap2: 'sounds/bap2.ogg',
      vorexBap3: 'sounds/bap3.ogg',
      fireBallCloseIn: 'sounds/fireBallCloseIn.ogg',
      fireAttack1: 'sounds/FireAttack1.ogg',
      fireBallThrow: 'sounds/fireBallThrow.ogg',
      powerWaveCharge: 'sounds/powerWaveCharge.ogg',
    };
    assert.ok(fs.existsSync(path.join(obBase, fileMap[cue.key])), `Missing Oblivion sound ${fileMap[cue.key]}`);
  }

  const mWindup = computeVorexFireballMotion('jump', 200, 900, 1250);
  const mSweep = computeVorexFireballMotion('jump', 900, 900, 1250);
  assert.equal(mWindup.inWindup, true);
  assert.equal(mWindup.showStreak, false);
  assert.equal(mSweep.inWindup, false);
  assert.equal(mSweep.showStreak, true);
  assert.ok(mSweep.x > mWindup.x + 250, 'Fireball must launch sharply rightward toward BF');
  assert.ok(Math.abs(mSweep.y - jumpAssets.laneY) <= 15, 'Fireball stays horizontally locked on target lane');

  assert.equal(shouldCleanOblivionGreenMatte('/mods/oblivion/images/icons/icon-vorex.png'), true);
  assert.equal(shouldCleanOblivionGreenMatte('/mods/oblivion/images/fx/NOTE_assets.png'), false);
  assert.equal(shouldCleanOblivionGreenMatte('/mods/oblivion/images/fx/noteSplashes.png'), false);
  assert.equal(shouldCleanOblivionGreenMatte('/mods/oblivion/images/ui/cornerPiece.png'), false);
});




