import { useCallback, useEffect, useRef, useState } from 'react';
import { ChartEditor } from './components/ChartEditor';
import { CommunityModal } from './components/CommunityModal';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { FreeplayModal } from './components/FreeplayModal';
import { GameViewport } from './components/GameViewport';
import {
  loadSavedBeatBattleProfile,
  MultiplayerModal,
  saveBeatBattleProfile,
} from './components/MultiplayerModal';
import { PauseModal } from './components/PauseModal';
import { ResultsModal } from './components/ResultsModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { loadSongData, resolveFnfUrl } from './engine/assetLoader';
import { RhythmAudioEngine } from './engine/audioEngine';
import { communitySongToParsedChart } from './engine/communityService';
import { FnfGameLoop } from './engine/fnfGameLoop';
import {
  resolveActiveKeyCountForChart,
  resolveYourMixKeySpec,
  YOUR_MIX_5252_STR,
  YOUR_MIX_MAX_DISPLAY_KEYS,
} from './engine/inputUtils';
import { beatBattleClient } from './engine/multiplayerClient';
import type {
  MultiplayerRoom,
  PlayerCustomization,
  PublicRoomSummary,
} from './engine/multiplayerTypes';
import { generateRandomizedMashup } from './engine/randomizer';
import { downloadRecordingUrl, GameplayRecorder } from './engine/recorder';
import { recordPlayedResult } from './engine/skillProfile';
import { SONGS_CATALOG } from './engine/songsCatalog';
import type {
  CommunitySong,
  CommunityWeek,
  DifficultyId,
  EngineSettings,
  GameState,
  KeyCount,
  ParsedChart,
  PlayStats,
  SongCatalogEntry,
} from './engine/types';

const DEFAULT_SETTINGS: EngineSettings = {
  downscroll: false,
  middlescroll: false,
  ghostTapping: true,
  botplay: false,
  noteSplashes: true,
  scrollSpeedOverride: 0,
  audioOffsetMs: 0,
  keybindPreset: 'dfjk',
  keyCount: 4,
  playbackRate: 1.0,
  touchControls: 'auto',
  touchLayout: 'pads',
  judgementCounter: true,
  smoothHp: true,
  playAsOpponent: false,
  noFail: false,
  matchPlayerSkill: false,
  modchartPreset: 'none',
  volume: 0.75,
  muted: false,
};

const INITIAL_STATS: PlayStats = {
  score: 0,
  misses: 0,
  combo: 0,
  maxCombo: 0,
  health: 1.0,
  sick: 0,
  good: 0,
  bad: 0,
  shit: 0,
  accuracy: 100,
  rank: 'S+',
  victory: false,
  songTimeMs: 0,
  durationMs: 60000,
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>('title');
  const [settings, setSettings] = useState<EngineSettings>(DEFAULT_SETTINGS);
  const [selectedSong, setSelectedSong] = useState<SongCatalogEntry>(SONGS_CATALOG[2]); // Bopeebo default
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('normal');
  const [selectedVariation, setSelectedVariation] = useState<string>('default');
  const [yourMixKeys, setYourMixKeys] = useState<number | string>(YOUR_MIX_MAX_DISPLAY_KEYS);

  const [stats, setStats] = useState<PlayStats>(INITIAL_STATS);
  const [activeChart, setActiveChart] = useState<ParsedChart | null>(null);
  const [loadingSong, setLoadingSong] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showFreeplay, setShowFreeplay] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [showCommunity, setShowCommunity] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [publishCandidateChart, setPublishCandidateChart] = useState<ParsedChart | null>(null);
  const [activeCommunityWeek, setActiveCommunityWeek] = useState<{
    title: string;
    songs: CommunitySong[];
    index: number;
  } | null>(null);

  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [bbRoom, setBbRoom] = useState<MultiplayerRoom | null>(null);
  const [bbRoomsList, setBbRoomsList] = useState<PublicRoomSummary[]>([]);
  const [bbError, setBbError] = useState<string | null>(null);
  const [bbProfile, setBbProfile] = useState<PlayerCustomization>(() => loadSavedBeatBattleProfile());

  const [pendingCutscene, setPendingCutscene] = useState<{
    song: SongCatalogEntry;
    difficulty: DifficultyId;
    variation: string;
    cutsceneId: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<RhythmAudioEngine | null>(null);
  const loopRef = useRef<FnfGameLoop | null>(null);
  const recorderRef = useRef<GameplayRecorder | null>(null);
  const gameStateRef = useRef<GameState>('title');
  const loadingSongRef = useRef<boolean>(false);
  const userKeyCountRef = useRef<KeyCount>(DEFAULT_SETTINGS.keyCount);
  const yourMixKeysRef = useRef<number | string>(YOUR_MIX_MAX_DISPLAY_KEYS);
  const isBeatBattleMatchRef = useRef<boolean>(false);
  const activeBbRoomIdRef = useRef<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recElapsedMs, setRecElapsedMs] = useState(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [recordedFileName, setRecordedFileName] = useState<string>('fnf-ai-engine-gameplay.mp4');

  if (!audioRef.current) {
    audioRef.current = new RhythmAudioEngine();
  }
  if (!recorderRef.current) {
    recorderRef.current = new GameplayRecorder();
  }

  useEffect(() => {
    gameStateRef.current = gameState;
    document.body.dataset.state = gameState;
  }, [gameState]);

  const unlockAndPlayMenuMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.ensureContext();
    audio.setVolume(settings.volume, settings.muted);
    if (gameStateRef.current === 'title' && !loadingSongRef.current) {
      audio.startMenuMusic(resolveFnfUrl('preload/music/freakyMenu/freakyMenu.mp3'));
    }
  }, [settings.muted, settings.volume]);

  const updateSettings = useCallback((next: EngineSettings) => {
    userKeyCountRef.current = next.keyCount;
    setSettings(next);
    audioRef.current?.setVolume(next.volume, next.muted);
    audioRef.current?.setPlaybackRate(next.playbackRate);
    loopRef.current?.updateSettings(next);
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      if (recorderRef.current) {
        setRecElapsedMs(recorderRef.current.getElapsedMs());
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const handleToggleRecord = useCallback(async () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.isRecording()) {
      const res = await rec.stop();
      setIsRecording(false);
      setRecElapsedMs(0);
      if (res) {
        setRecordedVideoUrl(res.url);
        setRecordedFileName(res.filename);
        downloadRecordingUrl(res.url, res.filename);
      }
      return;
    }
    if (!canvasRef.current || !audioRef.current) return;
    const label = selectedSong.weekName || selectedSong.name || 'week';
    const started = rec.start(canvasRef.current, audioRef.current, label);
    if (started) {
      setRecordedVideoUrl(null);
      setRecElapsedMs(0);
      setIsRecording(true);
    } else {
      setLoadError('Screen recording is unavailable in this browser.');
    }
  }, [selectedSong.name, selectedSong.weekName]);

  const handleDownloadRecording = useCallback(() => {
    if (recordedVideoUrl) {
      downloadRecordingUrl(recordedVideoUrl, recordedFileName);
    }
  }, [recordedFileName, recordedVideoUrl]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const ensureGameLoop = useCallback(() => {
    if (loopRef.current || !canvasRef.current || !audioRef.current) return loopRef.current;
    const loop = new FnfGameLoop(
      canvasRef.current,
      audioRef.current,
      settings,
      (nextStats) => setStats(nextStats),
      (nextState, finalStats) => {
        setStats(finalStats);
        setGameState(nextState);
        if (nextState === 'paused') {
          recorderRef.current?.pause();
        } else if (nextState === 'playing') {
          recorderRef.current?.resume();
        } else if (nextState === 'gameover') {
          if (!settingsRef.current.botplay && !finalStats.beatBattleStats) {
            recordPlayedResult(finalStats);
          }
        }
      }
    );
    loopRef.current = loop;
    return loop;
  }, [settings]);

  const launchOfficialSong = useCallback(
    async (
      song: SongCatalogEntry,
      difficulty: DifficultyId,
      variation = 'default',
      customParsedChart?: ParsedChart,
      preserveCommunityWeek = false,
      beatBattleActive = false
    ) => {
      // Stop menu music and any previous song loop immediately before async asset fetch
      loopRef.current?.stop();
      if (!beatBattleActive) {
        isBeatBattleMatchRef.current = false;
        loopRef.current?.configureBeatBattle(null);
      }
      if (!preserveCommunityWeek) {
        setActiveCommunityWeek(null);
      }
      audioRef.current?.ensureContext();
      audioRef.current?.stopMenuMusic();
      loadingSongRef.current = true;
      gameStateRef.current = 'playing';

      setShowFreeplay(false);
      setShowEditor(false);
      setShowSettings(false);
      setShowCommunity(false);
      setShowMultiplayer(false);
      setLoadError(null);
      setLoadingSong(true);
      setStats({
        score: 0,
        misses: 0,
        combo: 0,
        maxCombo: 0,
        health: 1.0,
        sick: 0,
        good: 0,
        bad: 0,
        shit: 0,
        accuracy: 100,
        rank: 'S+',
        victory: false,
        songTimeMs: 0,
        durationMs: 60000,
      });

      // Immediately enter 'playing' state for instant start handshake
      setGameState('playing');
      document.body.dataset.state = 'playing';

      try {
        const chart =
          customParsedChart ||
          (await loadSongData(song.id, difficulty, variation, song, yourMixKeysRef.current));
        setActiveChart(chart);
        const kc: KeyCount = resolveActiveKeyCountForChart(chart, userKeyCountRef.current);
        setSettings((prev) => {
          const next = { ...prev, keyCount: kc };
          loopRef.current?.updateSettings(next);
          return next;
        });

        // Wait one tick if canvas just mounted
        await new Promise((r) => setTimeout(r, 0));
        const loop = ensureGameLoop();
        if (loop) {
          audioRef.current?.stopMenuMusic();
          await loop.loadAndStartSong(chart, song, beatBattleActive);
        }
      } catch (err) {
        console.error(err);
        setLoadError(err instanceof Error ? err.message : 'Failed to load song assets');
        setGameState('title');
      } finally {
        loadingSongRef.current = false;
        setLoadingSong(false);
      }
    },
    [ensureGameLoop]
  );

  const playCommunitySongEntry = useCallback(
    async (cSong: CommunitySong, preserveWeek = false) => {
      const chart = communitySongToParsedChart(cSong);
      const entry: SongCatalogEntry = {
        id: chart.songId,
        name: cSong.title,
        weekId: 'community',
        weekName: 'Community Hub',
        category: 'mod',
        bpm: cSong.bpm,
        artist: cSong.artist,
        stageId: cSong.stageId,
        opponentId: cSong.opponentId,
        opponentName: cSong.opponentId,
        opponentColor: '#a855f7',
        playerColor: '#31b0d1',
        iconId: cSong.opponentId,
        difficulties: [(cSong.difficulty as DifficultyId) || 'hard'],
        variations: ['default'],
        bundled: false,
      };
      setSelectedSong(entry);
      setSelectedDifficulty((cSong.difficulty as DifficultyId) || 'hard');
      setSelectedVariation('default');
      await launchOfficialSong(
        entry,
        (cSong.difficulty as DifficultyId) || 'hard',
        'default',
        chart,
        preserveWeek,
        false
      );
    },
    [launchOfficialSong]
  );

  const handlePlayCommunityWeek = useCallback(
    async (week: CommunityWeek, weekSongs: CommunitySong[]) => {
      if (weekSongs.length === 0) return;
      setActiveCommunityWeek({ title: week.title, songs: weekSongs, index: 0 });
      await playCommunitySongEntry(weekSongs[0], true);
    },
    [playCommunitySongEntry]
  );

  const startSongWithOptionalCutscene = useCallback(
    (song: SongCatalogEntry, difficulty: DifficultyId, variation = 'default') => {
      if (song.cutsceneId) {
        audioRef.current?.ensureContext();
        audioRef.current?.stopMenuMusic();
        setShowFreeplay(false);
        setShowEditor(false);
        setShowSettings(false);
        setPendingCutscene({
          song,
          difficulty,
          variation,
          cutsceneId: song.cutsceneId,
        });
        return;
      }
      launchOfficialSong(song, difficulty, variation);
    },
    [launchOfficialSong]
  );

  const launchCustomChart = useCallback(
    async (chart: ParsedChart, audioFiles: { inst?: File; voices?: File }) => {
      loopRef.current?.stop();
      isBeatBattleMatchRef.current = false;
      loopRef.current?.configureBeatBattle(null);
      setActiveCommunityWeek(null);
      audioRef.current?.ensureContext();
      audioRef.current?.stopMenuMusic();
      loadingSongRef.current = true;
      gameStateRef.current = 'playing';

      setShowFreeplay(false);
      setShowEditor(false);
      setLoadError(null);
      setLoadingSong(true);
      setGameState('playing');
      document.body.dataset.state = 'playing';

      if (chart.keyCount && chart.keyCount !== settings.keyCount) {
        updateSettings({ ...settings, keyCount: chart.keyCount });
      }

      try {
        setActiveChart(chart);
        await new Promise((r) => setTimeout(r, 0));
        const loop = ensureGameLoop();
        if (loop && audioRef.current) {
          audioRef.current.stopMenuMusic();
          if (audioFiles.inst) {
            const instUrl = URL.createObjectURL(audioFiles.inst);
            const voicesUrl = audioFiles.voices ? URL.createObjectURL(audioFiles.voices) : null;
            const instBuf = await audioRef.current.decodeFromUrl(instUrl);
            const bfBuf = voicesUrl ? await audioRef.current.decodeFromUrl(voicesUrl) : null;
            await loop.loadAndStartSong(chart, null, false);
            if (instBuf) {
              audioRef.current.setSongBuffers(instBuf, bfBuf, null);
              audioRef.current.playSong(0);
            }
          } else {
            await loop.loadAndStartSong(chart, selectedSong, false);
          }
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load custom chart');
        setGameState('title');
      } finally {
        loadingSongRef.current = false;
        setLoadingSong(false);
      }
    },
    [ensureGameLoop, selectedSong, settings, updateSettings]
  );

  const handleStartRandomizer = useCallback(async () => {
    loopRef.current?.stop();
    isBeatBattleMatchRef.current = false;
    loopRef.current?.configureBeatBattle(null);
    setActiveCommunityWeek(null);
    audioRef.current?.ensureContext();
    audioRef.current?.stopMenuMusic();
    loadingSongRef.current = true;
    gameStateRef.current = 'playing';

    setShowFreeplay(false);
    setShowEditor(false);
    setShowSettings(false);
    setLoadError(null);
    setLoadingSong(true);
    setGameState('playing');
    document.body.dataset.state = 'playing';

    try {
      const mashup = await generateRandomizedMashup();
      setSelectedSong(mashup.catalogEntry);
      setSelectedDifficulty(mashup.chart.difficulty as DifficultyId);
      setSelectedVariation('default');
      setActiveChart(mashup.chart);

      userKeyCountRef.current = mashup.keyCount;
      setSettings((prev) => {
        const next = {
          ...prev,
          keyCount: mashup.keyCount,
          modchartPreset: mashup.modchartPreset,
        };
        loopRef.current?.updateSettings(next);
        return next;
      });

      await new Promise((r) => setTimeout(r, 0));
      const loop = ensureGameLoop();
      if (loop) {
        audioRef.current?.stopMenuMusic();
        await loop.loadAndStartSong(mashup.chart, mashup.catalogEntry, false);
      }
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : 'Failed to build randomized song');
      setGameState('title');
    } finally {
      loadingSongRef.current = false;
      setLoadingSong(false);
    }
  }, [ensureGameLoop]);

  const handleOpenEditor = useCallback(async () => {
    try {
      const chartToEdit =
        activeChart ||
        (await loadSongData(
          selectedSong.id,
          selectedDifficulty,
          selectedVariation,
          selectedSong,
          yourMixKeysRef.current
        ));
      setActiveChart(chartToEdit);
      setShowEditor(true);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not open chart in editor');
    }
  }, [activeChart, selectedDifficulty, selectedSong, selectedVariation]);

  const handleExitToTitle = useCallback(() => {
    if (recorderRef.current?.isRecording()) {
      recorderRef.current.stop().then((res) => {
        setIsRecording(false);
        setRecElapsedMs(0);
        if (res) {
          setRecordedVideoUrl(res.url);
          setRecordedFileName(res.filename);
          downloadRecordingUrl(res.url, res.filename);
        }
      });
    }
    if (isBeatBattleMatchRef.current) {
      isBeatBattleMatchRef.current = false;
      loopRef.current?.configureBeatBattle(null);
      beatBattleClient.send({ type: 'leave_room' });
    }
    setActiveCommunityWeek(null);
    loopRef.current?.stop();
    loopRef.current?.dispose();
    loopRef.current = null;
    audioRef.current?.stopMenuMusic();
    setPendingCutscene(null);
    setGameState('title');
    document.body.dataset.state = 'title';
  }, []);

  // Connect & subscribe to Beat Battle WebSocket lifecycle when modal open or in match
  useEffect(() => {
    if (!showMultiplayer && !isBeatBattleMatchRef.current) return;
    beatBattleClient.connect();
    const u1 = beatBattleClient.onStatus(setWsStatus);
    const u2 = beatBattleClient.onRoomsList(setBbRoomsList);
    const u3 = beatBattleClient.onError((msg) => setBbError(msg));
    const u4 = beatBattleClient.onEmote(({ playerId, emoteId }) => {
      const me = beatBattleClient.getPlayerId();
      if (isBeatBattleMatchRef.current && loopRef.current && playerId !== me) {
        loopRef.current.triggerBeatBattleEmote('opponent', emoteId);
      }
    });
    const u5 = beatBattleClient.onRoomChange((room) => {
      setBbRoom(room);
      setBbError(null);
      const myId = beatBattleClient.getPlayerId();
      if (!room) {
        activeBbRoomIdRef.current = null;
        return;
      }
      const myPlayer = room.players.find((p) => p.playerId === myId);
      const opponent = room.players.find((p) => p.playerId !== myId) || null;

      if (room.status === 'playing' && !isBeatBattleMatchRef.current) {
        isBeatBattleMatchRef.current = true;
        activeBbRoomIdRef.current = room.roomId;
        const songEntry = SONGS_CATALOG.find((s) => s.id === room.songId) || SONGS_CATALOG[2];
        setSelectedSong(songEntry);
        setSelectedDifficulty(room.difficulty);
        setSelectedVariation(room.variation || 'default');
        userKeyCountRef.current = room.keyCount;
        setSettings((prev) => ({ ...prev, botplay: false, playAsOpponent: false, keyCount: room.keyCount }));

        const loop = ensureGameLoop() || loopRef.current;
        if (loop) {
          loop.configureBeatBattle({
            enabled: true,
            localProfile: myPlayer?.profile || bbProfile,
            opponentProfile: opponent?.profile || null,
            onLocalNoteJudged: (absDiffMs, rating, combo, maxCombo, health) => {
              beatBattleClient.send({
                type: 'hit_note',
                absDiffMs,
                rating,
                combo,
                maxCombo,
                health,
              });
            },
            onLocalEmote: (emoteId) => {
              beatBattleClient.send({ type: 'emote', emoteId });
            },
            onFinishMatch: (accuracy, misses) => {
              beatBattleClient.send({
                type: 'finish_song',
                finalAccuracy: accuracy,
                finalMisses: misses,
              });
            },
          });
        }
        void launchOfficialSong(
          songEntry,
          room.difficulty,
          room.variation || 'default',
          undefined,
          false,
          true
        );
      } else if (room.status === 'playing' && isBeatBattleMatchRef.current && opponent && loopRef.current) {
        loopRef.current.updateRemoteBeatBattleState({
          opponentName: opponent.profile.name,
          opponentColor: opponent.profile.nameColor,
          opponentFont: opponent.profile.nameFont,
          opponentScore: opponent.score,
          opponentAccuracy: opponent.accuracy,
          opponentMisses: opponent.misses,
          opponentAvgMs: opponent.avgMs,
          opponentHealth: opponent.health,
        });
      } else if (room.status === 'results' && isBeatBattleMatchRef.current) {
        isBeatBattleMatchRef.current = false;
        setShowMultiplayer(true);
      }
    });

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [bbProfile, ensureGameLoop, launchOfficialSong, showMultiplayer]);

  // Support ?autostart=1 to enter active gameplay directly (and localhost-only ?captureYourMix5252=1 for real-engine vault capture)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const bopeebo = SONGS_CATALOG.find((s) => s.id === 'bopeebo') || SONGS_CATALOG[0];
      launchOfficialSong(bopeebo, 'normal', 'default');
      return;
    }
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocal && params.get('captureYourMix5252') === '1') {
      yourMixKeysRef.current = YOUR_MIX_5252_STR;
      setYourMixKeys(YOUR_MIX_5252_STR);
      const soni = SONGS_CATALOG.find((s) => s.id === 'sonibuild36');
      if (soni) {
        (window as unknown as { __fnfCapture?: unknown }).__fnfCapture = {
          isReady: () => document.body.dataset.state === 'playing' && Boolean(loopRef.current && canvasRef.current),
          start: () => loopRef.current?.startDeterministicCapture() ?? null,
          step: (ms: number, dtSec: number) => loopRef.current?.stepDeterministicFrame(ms, dtSec) ?? { done: true, songTimeMs: ms },
          getCanvas: () => canvasRef.current,
        };
        void launchOfficialSong(soni, 'hard', 'your');
      }
    }
  }, [launchOfficialSong]);

  // Global Gameplay Hotkeys (Esc / P pause, M mute, R restart)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showFreeplay || showEditor || showSettings || showCommunity || showMultiplayer || pendingCutscene) {
        if (e.code === 'Escape') {
          setShowFreeplay(false);
          setShowEditor(false);
          setShowSettings(false);
          setShowCommunity(false);
          setShowMultiplayer(false);
        }
        return;
      }

      if (gameState === 'playing') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          loopRef.current?.pause();
        } else if (e.code === 'KeyM') {
          e.preventDefault();
          updateSettings({ ...settings, muted: !settings.muted });
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          loopRef.current?.restartSong();
        }
      } else if (gameState === 'paused') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          loopRef.current?.resume();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameState,
    pendingCutscene,
    settings,
    showCommunity,
    showEditor,
    showFreeplay,
    showMultiplayer,
    showSettings,
    updateSettings,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      recorderRef.current?.dispose();
      beatBattleClient.disconnect();
      loopRef.current?.dispose();
      audioRef.current?.dispose();
    };
  }, []);

  const currentIdx = SONGS_CATALOG.findIndex((s) => s.id === selectedSong.id);
  const nextSong =
    currentIdx >= 0 && currentIdx + 1 < SONGS_CATALOG.length
      ? SONGS_CATALOG[currentIdx + 1]
      : undefined;

  const activeKeyCount: KeyCount = resolveActiveKeyCountForChart(activeChart, settings.keyCount);
  const hasAnyModal =
    showFreeplay ||
    showSettings ||
    showEditor ||
    showCommunity ||
    showMultiplayer ||
    Boolean(pendingCutscene);

  return (
    <main className="w-full h-full relative overflow-hidden bg-[#0e0b16]">
      {gameState === 'title' ? (
        <TitleScreen
          selectedSong={selectedSong}
          selectedDifficulty={selectedDifficulty}
          selectedVariation={selectedVariation}
          keyCount={settings.keyCount}
          yourMixKeys={yourMixKeys}
          onStartGame={() =>
            startSongWithOptionalCutscene(selectedSong, selectedDifficulty, selectedVariation)
          }
          onStartRandomizer={handleStartRandomizer}
          onOpenFreeplay={() => setShowFreeplay(true)}
          onOpenEditor={handleOpenEditor}
          onOpenCommunity={() => setShowCommunity(true)}
          onOpenMultiplayer={() => setShowMultiplayer(true)}
          onOpenSettings={() => setShowSettings(true)}
          onUnlockAudio={unlockAndPlayMenuMusic}
          hasOpenModal={hasAnyModal}
        />
      ) : (
        <GameViewport
          canvasRef={canvasRef}
          songName={activeChart?.songName || selectedSong.name}
          difficulty={activeChart?.difficulty === 'nightmare' ? 'NIGHT' : (activeChart?.difficulty || selectedDifficulty)}
          stats={stats}
          muted={settings.muted}
          botplay={settings.botplay}
          noFail={settings.noFail}
          playbackRate={settings.playbackRate}
          keyCount={activeKeyCount}
          keybindPreset={settings.keybindPreset}
          touchControls={settings.touchControls}
          touchLayout={settings.touchLayout}
          judgementCounter={settings.judgementCounter}
          isVorexStage={activeChart?.stageId === 'vorex'}
          isRecording={isRecording}
          recElapsedMs={recElapsedMs}
          recordedVideoUrl={recordedVideoUrl}
          onToggleRecord={handleToggleRecord}
          onDownloadRecording={handleDownloadRecording}
          onSendEmote={
            stats.beatBattleStats
              ? (emoteId) => {
                  loopRef.current?.triggerBeatBattleEmote('player', emoteId);
                  beatBattleClient.send({ type: 'emote', emoteId });
                }
              : undefined
          }
          onToggleMute={() => updateSettings({ ...settings, muted: !settings.muted })}
          onPause={() => loopRef.current?.pause()}
          onRestart={() => loopRef.current?.restartSong()}
          onPressLane={(laneIdx) => loopRef.current?.pressLane(laneIdx, 'touch')}
          onReleaseLane={(laneIdx) => loopRef.current?.releaseLane(laneIdx, 'touch')}
          onTriggerDodge={() => loopRef.current?.triggerDodge()}
          onTriggerAttack={() => loopRef.current?.triggerCupAttack()}
          onVorexAction={(action, held) => loopRef.current?.triggerVorexAction(action, held)}
        />
      )}

      {loadingSong && (
        <div
          data-testid="loading-overlay"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e0b16]/85 pointer-events-none"
        >
          <div className="rounded-xl bg-[#161224] border border-white/15 px-6 py-4 text-center shadow-xl">
            <div className="font-display text-lg font-extrabold text-white">
              Loading {selectedSong.name}…
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Decoding audio tracks &amp; spritesheets
            </div>
          </div>
        </div>
      )}

      {loadError && (
        <div className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 rounded-xl bg-[#2c1221] border border-[#ff2a6d] px-4 py-3 text-xs text-white shadow-lg flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => setLoadError(null)}
            className="font-bold text-[#ff7aa3] hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {gameState === 'paused' && !hasAnyModal && (
        <PauseModal
          songName={activeChart?.songName || selectedSong.name}
          difficulty={activeChart?.difficulty || selectedDifficulty}
          yourMixDisplayKeys={
            activeChart?.yourMixMode
              ? resolveYourMixKeySpec(activeChart.displayKeysCount || yourMixKeys).compactBadgeStr
              : undefined
          }
          settings={settings}
          onUpdateSettings={updateSettings}
          onResume={() => loopRef.current?.resume()}
          onRestart={() => loopRef.current?.restartSong()}
          onOpenFreeplay={() => setShowFreeplay(true)}
          onOpenEditor={handleOpenEditor}
          onOpenSettings={() => setShowSettings(true)}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {gameState === 'gameover' && !hasAnyModal && (
        <ResultsModal
          songName={activeChart?.songName || selectedSong.name}
          difficulty={activeChart?.difficulty || selectedDifficulty}
          playerId={activeChart?.playerId || selectedVariation}
          stats={stats}
          weekProgressLabel={
            activeCommunityWeek
              ? `${activeCommunityWeek.title} (Track ${activeCommunityWeek.index + 1}/${activeCommunityWeek.songs.length})`
              : undefined
          }
          isRecording={isRecording}
          recordedVideoUrl={recordedVideoUrl}
          onStopAndSaveRecording={handleToggleRecord}
          onDownloadRecording={handleDownloadRecording}
          onRetry={() => loopRef.current?.restartSong()}
          onNextSong={
            activeCommunityWeek
              ? activeCommunityWeek.index + 1 < activeCommunityWeek.songs.length
                ? () => {
                    const nextIdx = activeCommunityWeek.index + 1;
                    setActiveCommunityWeek({ ...activeCommunityWeek, index: nextIdx });
                    void playCommunitySongEntry(activeCommunityWeek.songs[nextIdx], true);
                  }
                : undefined
              : nextSong
                ? () => {
                    const nextDiff: DifficultyId = nextSong.difficulties.includes(selectedDifficulty)
                      ? selectedDifficulty
                      : nextSong.difficulties.includes('normal')
                        ? 'normal'
                        : nextSong.difficulties[0];
                    setSelectedSong(nextSong);
                    setSelectedDifficulty(nextDiff);
                    setSelectedVariation('default');
                    startSongWithOptionalCutscene(nextSong, nextDiff, 'default');
                  }
                : undefined
          }
          onOpenFreeplay={() => setShowFreeplay(true)}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {pendingCutscene && (
        <CutsceneOverlay
          cutsceneId={pendingCutscene.cutsceneId}
          songName={pendingCutscene.song.name}
          variation={pendingCutscene.variation}
          onComplete={() => {
            const c = pendingCutscene;
            setPendingCutscene(null);
            launchOfficialSong(c.song, c.difficulty, c.variation);
          }}
        />
      )}

      {showFreeplay && (
        <FreeplayModal
          selectedSong={selectedSong}
          selectedDifficulty={selectedDifficulty}
          selectedVariation={selectedVariation}
          keyCount={settings.keyCount}
          yourMixKeys={yourMixKeys}
          onChangeKeyCount={(kc) => updateSettings({ ...settings, keyCount: kc })}
          onChangeYourMixKeys={(keys) => {
            yourMixKeysRef.current = keys;
            setYourMixKeys(keys);
          }}
          onSelectSong={(song, diff, vari) => {
            setSelectedSong(song);
            setSelectedDifficulty(diff);
            setSelectedVariation(vari);
          }}
          onPlaySong={(song, diff, vari) => {
            setSelectedSong(song);
            setSelectedDifficulty(diff);
            setSelectedVariation(vari);
            startSongWithOptionalCutscene(song, diff, vari);
          }}
          onPlayCustomChart={launchCustomChart}
          onStartRandomizer={handleStartRandomizer}
          onClose={() => setShowFreeplay(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={updateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showCommunity && (
        <CommunityModal
          activeChart={activeChart}
          publishCandidate={publishCandidateChart}
          onClearPublishCandidate={() => setPublishCandidateChart(null)}
          onPlayCommunitySong={(song) => void playCommunitySongEntry(song, false)}
          onPlayCommunityWeek={(week, songs) => void handlePlayCommunityWeek(week, songs)}
          onClose={() => setShowCommunity(false)}
        />
      )}

      {showMultiplayer && (
        <MultiplayerModal
          wsStatus={wsStatus}
          myPlayerId={beatBattleClient.getPlayerId()}
          room={bbRoom}
          roomsList={bbRoomsList}
          errorMsg={bbError}
          profile={bbProfile}
          onChangeProfile={(next) => {
            setBbProfile(next);
            saveBeatBattleProfile(next);
            if (bbRoom) {
              beatBattleClient.send({ type: 'update_profile', profile: next });
            }
          }}
          onRefreshRooms={() => beatBattleClient.send({ type: 'list_rooms' })}
          onCreateRoom={(opts) => beatBattleClient.send({ type: 'create_room', ...opts, profile: bbProfile })}
          onJoinRoom={(roomId) => beatBattleClient.send({ type: 'join_room', roomId, profile: bbProfile })}
          onLeaveRoom={() => beatBattleClient.send({ type: 'leave_room' })}
          onSetRoomSong={(songId, difficulty, variation, keyCount) =>
            beatBattleClient.send({ type: 'set_song', songId, difficulty, variation, keyCount })
          }
          onToggleReady={(ready) => beatBattleClient.send({ type: 'ready_toggle', ready })}
          onStartMatch={() => beatBattleClient.send({ type: 'start_match' })}
          onSendEmote={(emoteId) => beatBattleClient.send({ type: 'emote', emoteId })}
          onRematch={() => beatBattleClient.send({ type: 'rematch' })}
          onClose={() => setShowMultiplayer(false)}
        />
      )}

      {showEditor && activeChart && (
        <ChartEditor
          chart={activeChart}
          onPlaytest={(updatedChart, customAudio) => {
            if (updatedChart.keyCount && updatedChart.keyCount !== settings.keyCount) {
              updateSettings({ ...settings, keyCount: updatedChart.keyCount });
            }
            if (customAudio && (customAudio.inst || customAudio.voices)) {
              launchCustomChart(updatedChart, customAudio);
            } else {
              launchOfficialSong(selectedSong, selectedDifficulty, selectedVariation, updatedChart);
            }
          }}
          onPublishToCommunity={(updatedChart) => {
            setPublishCandidateChart(updatedChart);
            setShowEditor(false);
            setShowCommunity(true);
          }}
          onClose={() => setShowEditor(false)}
        />
      )}
    </main>
  );
}
