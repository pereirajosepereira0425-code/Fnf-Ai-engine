import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolveFnfUrl } from '../engine/assetLoader';
import { serializeToVSliceChart } from '../engine/chartParser';
import { expandNotesToKeyCount, getKeyLaneSpecs } from '../engine/inputUtils';
import type {
  ChartEvent,
  ChartNote,
  KeyCount,
  NoteDirection,
  NoteKind,
  ParsedChart,
} from '../engine/types';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Download,
  FlipHorizontal,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
  UploadCloud,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  X,
  Zap,
} from 'lucide-react';

interface ChartEditorProps {
  chart: ParsedChart;
  onPlaytest: (
    updatedChart: ParsedChart,
    customAudio?: { inst?: File; voices?: File }
  ) => void;
  onPublishToCommunity?: (updatedChart: ParsedChart) => void;
  onClose: () => void;
}

type QuantDiv = 4 | 8 | 16 | 32 | 48;

const QUANT_COLORS: Record<number, string> = {
  0: '#ff2a6d', // 1/4 beat (Red)
  1: '#31b0d1', // 1/8 beat (Blue)
  2: '#f9cf51', // 1/16 beat (Yellow)
  3: '#c24b99', // 1/32+ (Purple/Pink)
};

const NOTE_KIND_OPTIONS: Array<{ id: NoteKind; label: string; color: string; symbol: string }> = [
  { id: 'normal', label: 'Normal', color: '#31b0d1', symbol: '●' },
  { id: 'hurt', label: 'Mine', color: '#ff2a6d', symbol: '⚠' },
  { id: 'Warp Note', label: 'Warp', color: '#a855f7', symbol: '🌀' },
  { id: 'heal', label: 'Heal', color: '#28d07d', symbol: '♥' },
  { id: 'hey', label: 'Hey!', color: '#f9cf51', symbol: '★' },
  { id: 'gf', label: 'GF', color: '#c24b99', symbol: '♪' },
  { id: 'alt', label: 'Alt', color: '#34d399', symbol: '🎶' },
  { id: 'ink', label: 'Ink', color: '#94a3b8', symbol: '🖋' },
  { id: 'orange_bone', label: 'OrgBone', color: '#fb923c', symbol: '🦴' },
  { id: 'blue_bone', label: 'BluBone', color: '#38bdf8', symbol: '💎' },
  { id: 'parry', label: 'Parry', color: '#f472b6', symbol: '🛡' },
  { id: 'dodge', label: 'Dodge', color: '#facc15', symbol: '⚡' },
  { id: 'spraycan', label: 'Spray', color: '#fb7185', symbol: '🧯' },
  { id: 'weekend-1-lightcan', label: 'LightCan', color: '#fde047', symbol: '💡' },
  { id: 'weekend-1-kickcan', label: 'KickCan', color: '#fb923c', symbol: '🥫' },
  { id: 'weekend-1-cockgun', label: 'CockGun', color: '#94a3b8', symbol: '🔫' },
  { id: 'weekend-1-firegun', label: 'FireGun', color: '#f97316', symbol: '💥' },
  { id: 'fight', label: 'Fight', color: '#ef4444', symbol: '🥊' },
  { id: 'Tiara', label: 'Tiara', color: '#f472b6', symbol: '👑' },
  { id: 'Blank1', label: 'Blank1', color: '#e2e8f0', symbol: '⬜' },
  { id: 'Blank2', label: 'Blank2', color: '#cbd5e1', symbol: '▫️' },
  { id: 'tiaraMine', label: 'T-Mine', color: '#be123c', symbol: '💢' },
  { id: 'spoonMine', label: 'S-Mine', color: '#9f1239', symbol: '🥄' },
];

const EVENT_PRESETS: Array<{ label: string; e: string; v: unknown }> = [
  { label: 'Cam → BF', e: 'FocusCamera', v: 0 },
  { label: 'Cam → Opp', e: 'FocusCamera', v: 1 },
  { label: 'Cam → GF', e: 'FocusCamera', v: 2 },
  { label: 'Zoom 1.15x', e: 'ZoomCamera', v: { zoom: 1.15, duration: 4, mode: 'stage' } },
  { label: 'Zoom 0.75x', e: 'ZoomCamera', v: { zoom: 0.75, duration: 4, mode: 'stage' } },
  { label: 'Cam Bump', e: 'AddCameraZoom', v: { cam: 0.05, hud: 0.06 } },
  { label: 'Shake', e: 'ScreenShake', v: 0.4 },
  { label: 'BF Speed 2.8x', e: 'ScrollSpeed', v: { scroll: 2.8, absolute: true, duration: 2, strumline: 'player' } },
  { label: 'Opp Speed 1.4x', e: 'ScrollSpeed', v: { scroll: 1.4, absolute: true, duration: 2, strumline: 'opponent' } },
  { label: 'Both Speed 3.4x', e: 'ScrollSpeed', v: { scroll: 3.4, absolute: true, duration: 4, strumline: 'both' } },
  { label: 'Broken Notes On', e: 'Broken Flying Notes', v: { value1: 'true' } },
  { label: 'Broken Notes Off', e: 'Broken Flying Notes', v: { value1: 'false' } },
  { label: 'Toggle Health Bar', e: 'HealthBarInvisible', v: {} },
  { label: 'Red Flash', e: 'extra-events-cameraFlashEvent', v: { color: 10, duration: 4, applyToHud: true } },
  { label: 'Jumpscare!', e: 'Jumpscare', v: {} },
  { label: 'Stage → Glitchill', e: 'ChangeStage', v: { stageid: 'glitchill' } },
  { label: 'Stage → Vorex', e: 'ChangeStage', v: { stageid: 'vorex' } },
  { label: '🦘 Flare (Jump)', e: 'Flare attack', v: { value1: 'jump' } },
  { label: '🧎 Flare (Duck)', e: 'Flare attack', v: { value1: 'duck' } },
  { label: '🦘 Vor Hand (Jump)', e: 'Vor attack', v: { value1: 'jump' } },
  { label: '🧎 Vor Hand (Duck)', e: 'Vor attack', v: { value1: 'duck' } },
  { label: '🌌 QTE Hold Space', e: 'Spacebar Event', v: { value1: 'Hold' } },
  { label: '💥 QTE Mash Space', e: 'Spacebar Event', v: { value1: 'Mash', value2: '128' } },
  { label: '⏹️ QTE End', e: 'Spacebar Event', v: { value1: '' } },
  { label: '🌀 Vorex Phase 2', e: 'Vorex Stage Change', v: { value1: '1' } },
  { label: '🪨 Vorex Break', e: 'Vorex Stage Change', v: { value1: '2' } },
  { label: '🌠 Vorex Phase 3', e: 'Vorex Stage Change', v: { value1: '3' } },
  { label: 'Moro Shake', e: 'Moro Screen Shake', v: { value1: '0.02' } },
  { label: '🦴 Sans Dodge', e: 'TriggerRandomDodge', v: { kind: 'orange' } },
  { label: '☕ Cup Shot', e: 'TriggerRandomCupShot', v: { type: 'hadoken' } },
  { label: '⚡ Lightning', e: 'PlayAnimation', v: { target: 'stage', anim: 'lightning' } },
  { label: '🧯 Spraycan', e: 'PlayAnimation', v: { target: 'bf', anim: 'cock' } },
  { label: 'Mod: Wave', e: 'SetModchart', v: 'wave' },
  { label: 'Mod: Bounce', e: 'SetModchart', v: 'bounce' },
  { label: 'Mod: Drunk', e: 'SetModchart', v: 'drunk' },
  { label: 'Mod: Clear', e: 'SetModchart', v: 'none' },
  { label: 'Hey Anim', e: 'PlayAnimation', v: { target: 'bf', anim: 'hey' } },
];

function getQuantTier(rowIdx: number, quant: QuantDiv): number {
  const rowsPerBeat = quant / 4;
  if (rowsPerBeat <= 1) return 0;
  if (rowIdx % rowsPerBeat === 0) return 0;
  if (rowsPerBeat % 2 === 0 && rowIdx % (rowsPerBeat / 2) === 0) return 1;
  if (rowsPerBeat % 4 === 0 && rowIdx % (rowsPerBeat / 4) === 0) return 2;
  return 3;
}

export function ChartEditor({ chart, onPlaytest, onPublishToCommunity, onClose }: ChartEditorProps) {
  const [editorTab, setEditorTab] = useState<'grid' | 'stage' | 'events'>('grid');
  const [stageId, setStageId] = useState<string>(chart.stageId || 'mainStage');
  const [playerId, setPlayerId] = useState<string>(chart.playerId || 'bf');
  const [opponentId, setOpponentId] = useState<string>(chart.opponentId || 'dad');
  const [girlfriendId, setGirlfriendId] = useState<string>(chart.girlfriendId || 'gf');
  const [charterName, setCharterName] = useState<string>(chart.charter || 'Funkin Forge');
  const [artistName, setArtistName] = useState<string>(chart.artist || 'Custom');
  const [songName, setSongName] = useState<string>(chart.songName);
  const [keyCount, setKeyCount] = useState<KeyCount>(chart.keyCount || 4);
  const [notes, setNotes] = useState<ChartNote[]>(() =>
    expandNotesToKeyCount(chart.notes, chart.keyCount || 4)
  );
  const [events, setEvents] = useState<ChartEvent[]>(() => [...chart.events]);
  const [bpm, setBpm] = useState<number>(chart.bpm);
  const [scrollSpeed, setScrollSpeed] = useState<number>(chart.scrollSpeed);
  const [sectionIdx, setSectionIdx] = useState<number>(0);
  const [quant, setQuant] = useState<QuantDiv>(16);
  const [sustainSteps, setSustainSteps] = useState<number>(0);
  const [selectedNoteKind, setSelectedNoteKind] = useState<NoteKind>('normal');
  const [showQuantColors, setShowQuantColors] = useState<boolean>(true);
  const [hitsounds, setHitsounds] = useState<boolean>(true);
  const [previewSpeed, setPreviewSpeed] = useState<number>(1.0);
  const [clipboardNotes, setClipboardNotes] = useState<Array<Omit<ChartNote, 'id'> & { relMs: number }>>([]);
  const [selectedEventStep, setSelectedEventStep] = useState<number | null>(null);
  const [evBuilderType, setEvBuilderType] = useState<string>('ScrollSpeed');
  const [evStrumTarget, setEvStrumTarget] = useState<'player' | 'opponent' | 'both'>('player');
  const [evScrollVal, setEvScrollVal] = useState<string>('2.8');
  const [evScrollDur, setEvScrollDur] = useState<string>('4');
  const [evV1, setEvV1] = useState<string>('jump');
  const [evV2, setEvV2] = useState<string>('1');

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<Array<{ notes: ChartNote[]; events: ChartEvent[] }>>([]);
  const [redoStack, setRedoStack] = useState<Array<{ notes: ChartNote[]; events: ChartEvent[] }>>([]);

  // Audio Waveform + Section Preview State
  const [customInstFile, setCustomInstFile] = useState<File | null>(null);
  const [customVoicesFile, setCustomVoicesFile] = useState<File | null>(null);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [isPlayingPreview, setIsPlayingPreview] = useState<boolean>(false);
  const [previewProgress, setPreviewProgress] = useState<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const instBufRef = useRef<AudioBuffer | null>(null);
  const voicesBufRef = useRef<AudioBuffer | null>(null);
  const previewSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const previewRafRef = useRef<number | null>(null);
  const playedNoteIdsRef = useRef<Set<string>>(new Set());

  const beatMs = (60 / Math.max(40, bpm)) * 1000;
  const sectionMs = beatMs * 4;
  const rowsInSection = quant; // quant=16 -> 16 rows per 4-beat bar, quant=32 -> 32 rows, etc.
  const rowMs = sectionMs / rowsInSection;
  const step16Ms = sectionMs / 16;
  const sectionStartMs = sectionIdx * sectionMs;
  const maxSection = Math.max(16, Math.ceil(chart.durationMs / sectionMs));

  const laneSpecs = useMemo(() => getKeyLaneSpecs(keyCount, 'dfjk'), [keyCount]);
  const totalLanes = keyCount * 2;

  const pushHistory = useCallback(
    (nextNotes: ChartNote[], nextEvents: ChartEvent[]) => {
      setUndoStack((prev) => [...prev.slice(-29), { notes, events }]);
      setRedoStack([]);
      setNotes(nextNotes);
      setEvents(nextEvents);
    },
    [events, notes]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, { notes, events }]);
    setNotes(prev.notes);
    setEvents(prev.events);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, { notes, events }]);
    setNotes(next.notes);
    setEvents(next.events);
  };

  const handleKeyCountChange = (nextCount: KeyCount) => {
    if (nextCount === keyCount) return;
    const remapped = expandNotesToKeyCount(notes, nextCount);
    pushHistory(remapped, events);
    setKeyCount(nextCount);
  };

  // Load song audio buffers for Waveform + Section Playback
  useEffect(() => {
    let cancelled = false;
    async function loadPreviewAudio() {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;

        if (customInstFile) {
          const arr = await customInstFile.arrayBuffer();
          instBufRef.current = await ctx.decodeAudioData(arr);
        } else if (!instBufRef.current) {
          const suffix =
            chart.instVariation !== undefined
              ? chart.instVariation
                ? `-${chart.instVariation}`
                : ''
              : chart.variation && chart.variation !== 'default'
                ? `-${chart.variation}`
                : '';
          const url = chart.instUrl || resolveFnfUrl(`songs/${chart.songId}/Inst${suffix}.mp3`);
          const res = await fetch(url);
          if (res.ok) {
            const arr = await res.arrayBuffer();
            instBufRef.current = await ctx.decodeAudioData(arr);
          }
        }

        if (customVoicesFile) {
          const arr = await customVoicesFile.arrayBuffer();
          voicesBufRef.current = await ctx.decodeAudioData(arr);
        } else if (!voicesBufRef.current) {
          const suffix =
            chart.instVariation !== undefined
              ? chart.instVariation
                ? `-${chart.instVariation}`
                : ''
              : chart.variation && chart.variation !== 'default'
                ? `-${chart.variation}`
                : '';
          const url =
            chart.playerVocalsUrl ||
            resolveFnfUrl(`songs/${chart.songId}/Voices-${chart.playerVocalsId}${suffix}.mp3`);
          const res = await fetch(url);
          if (res.ok) {
            const arr = await res.arrayBuffer();
            voicesBufRef.current = await ctx.decodeAudioData(arr);
          }
        }

        if (cancelled) return;
        // Recompute waveform peaks for current section
        const buf = voicesBufRef.current || instBufRef.current;
        if (buf) {
          const ch = buf.getChannelData(0);
          const sampleStart = Math.max(0, Math.floor((sectionStartMs / 1000) * buf.sampleRate));
          const sampleEnd = Math.min(
            ch.length,
            Math.floor(((sectionStartMs + sectionMs) / 1000) * buf.sampleRate)
          );
          const buckets = 64;
          const span = Math.max(1, sampleEnd - sampleStart);
          const step = Math.max(1, Math.floor(span / buckets));
          const peaks: number[] = [];
          for (let b = 0; b < buckets; b++) {
            const s0 = sampleStart + b * step;
            let maxAmp = 0;
            for (let k = 0; k < step && s0 + k < sampleEnd; k += Math.max(1, Math.floor(step / 12))) {
              const v = Math.abs(ch[s0 + k]);
              if (v > maxAmp) maxAmp = v;
            }
            peaks.push(Math.min(1, maxAmp * 1.4));
          }
          setWaveformPeaks(peaks);
        }
      } catch {
        // Ignore audio decode error in preview
      }
    }
    loadPreviewAudio();
    return () => {
      cancelled = true;
    };
  }, [
    chart.playerVocalsId,
    chart.songId,
    chart.variation,
    customInstFile,
    customVoicesFile,
    sectionMs,
    sectionStartMs,
  ]);

  const stopPreview = useCallback(() => {
    for (const s of previewSourcesRef.current) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // ignore
      }
    }
    previewSourcesRef.current = [];
    if (previewRafRef.current !== null) {
      cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = null;
    }
    setIsPlayingPreview(false);
    setPreviewProgress(0);
  }, []);

  useEffect(() => () => stopPreview(), [stopPreview]);

  const playHitsound = useCallback((isPlayer: boolean) => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isPlayer ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isPlayer ? 880 : 520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.045);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.055);
    } catch {
      // ignore
    }
  }, []);

  const toggleSectionPreview = () => {
    if (isPlayingPreview) {
      stopPreview();
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current && AudioCtx) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    stopPreview();
    playedNoteIdsRef.current.clear();

    const startOffsetSec = sectionStartMs / 1000;
    const durSec = sectionMs / 1000 / previewSpeed;

    for (const buf of [instBufRef.current, voicesBufRef.current]) {
      if (buf && startOffsetSec < buf.duration) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = previewSpeed;
        src.connect(ctx.destination);
        src.start(0, startOffsetSec, (sectionMs / 1000) + 0.05);
        previewSourcesRef.current.push(src);
      }
    }

    setIsPlayingPreview(true);
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsedSec = (now - t0) / 1000;
      const prog = Math.min(1, elapsedSec / durSec);
      setPreviewProgress(prog);

      const curMs = sectionStartMs + prog * sectionMs;
      if (hitsounds) {
        for (const n of notes) {
          if (
            n.timeMs >= sectionStartMs &&
            n.timeMs <= curMs &&
            !playedNoteIdsRef.current.has(n.id)
          ) {
            playedNoteIdsRef.current.add(n.id);
            playHitsound(n.isPlayer);
          }
        }
      }

      if (prog < 1) {
        previewRafRef.current = requestAnimationFrame(tick);
      } else {
        stopPreview();
      }
    };
    previewRafRef.current = requestAnimationFrame(tick);
  };

  const sectionNotes = useMemo(() => {
    const end = sectionStartMs + sectionMs;
    return notes.filter((n) => n.timeMs >= sectionStartMs - 10 && n.timeMs < end - 10);
  }, [notes, sectionStartMs, sectionMs]);

  const sectionEvents = useMemo(() => {
    const end = sectionStartMs + sectionMs;
    return events.filter((ev) => ev.t >= sectionStartMs - 10 && ev.t < end - 10);
  }, [events, sectionStartMs, sectionMs]);

  const findNoteAt = (rowIdx: number, visualLane: number) => {
    // Visual lanes 0..(keyCount-1) = Opponent (chart lane keyCount..2*keyCount-1)
    // Visual lanes keyCount..(2*keyCount-1) = Player (chart lane 0..keyCount-1)
    const chartLane = visualLane < keyCount ? visualLane + keyCount : visualLane - keyCount;
    const targetMs = sectionStartMs + rowIdx * rowMs;
    return notes.find(
      (n) => n.lane === chartLane && Math.abs(n.timeMs - targetMs) < rowMs * 0.45
    );
  };

  const toggleGridCell = (rowIdx: number, visualLane: number) => {
    const chartLane = visualLane < keyCount ? visualLane + keyCount : visualLane - keyCount;
    const targetMs = Math.round(sectionStartMs + rowIdx * rowMs);
    const existing = findNoteAt(rowIdx, visualLane);

    if (existing) {
      pushHistory(
        notes.filter((n) => n.id !== existing.id),
        events
      );
    } else {
      const localLane = chartLane < keyCount ? chartLane : chartLane - keyCount;
      const dir = (laneSpecs[localLane]?.direction ?? (localLane % 4)) as NoteDirection;
      const newNote: ChartNote = {
        id: `ed-${targetMs}-${chartLane}-${Math.random().toString(36).slice(2, 6)}`,
        timeMs: targetMs,
        lane: chartLane,
        direction: dir,
        isPlayer: chartLane < keyCount,
        sustainLengthMs: sustainSteps > 0 ? Math.round(sustainSteps * step16Ms) : 0,
        kind: selectedNoteKind === 'normal' ? undefined : selectedNoteKind,
        hit: false,
        missed: false,
        sustainProgressMs: 0,
        holding: false,
        sustainCompleted: false,
      };
      if (hitsounds) playHitsound(newNote.isPlayer);
      pushHistory(
        [...notes, newNote].sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane),
        events
      );
    }
  };

  // Pro Section Power Tools (Psych / Forever / Denpa / Leather)
  const handleCopySection = () => {
    setClipboardNotes(
      sectionNotes.map((n) => ({
        ...n,
        relMs: n.timeMs - sectionStartMs,
      }))
    );
  };

  const handlePasteSection = () => {
    if (clipboardNotes.length === 0) return;
    const pasted: ChartNote[] = clipboardNotes.map((c, idx) => ({
      id: `paste-${sectionIdx}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      timeMs: Math.round(sectionStartMs + c.relMs),
      lane: c.lane,
      direction: c.direction,
      isPlayer: c.isPlayer,
      sustainLengthMs: c.sustainLengthMs,
      kind: c.kind,
      hit: false,
      missed: false,
      sustainProgressMs: 0,
      holding: false,
      sustainCompleted: false,
    }));
    pushHistory(
      [...notes, ...pasted].sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane),
      events
    );
  };

  const handleSwapSides = () => {
    const updated = notes.map((n) => {
      if (n.timeMs < sectionStartMs - 10 || n.timeMs >= sectionStartMs + sectionMs - 10) {
        return n;
      }
      const nextIsPlayer = !n.isPlayer;
      const localLane = n.isPlayer ? n.lane : n.lane - keyCount;
      return {
        ...n,
        isPlayer: nextIsPlayer,
        lane: nextIsPlayer ? localLane : localLane + keyCount,
      };
    });
    pushHistory(updated, events);
  };

  const handleMirrorHorizontal = () => {
    const updated = notes.map((n) => {
      if (n.timeMs < sectionStartMs - 10 || n.timeMs >= sectionStartMs + sectionMs - 10) {
        return n;
      }
      const localLane = n.isPlayer ? n.lane : n.lane - keyCount;
      const mirroredLocal = keyCount - 1 - localLane;
      return {
        ...n,
        lane: n.isPlayer ? mirroredLocal : mirroredLocal + keyCount,
        direction: laneSpecs[mirroredLocal]?.direction ?? n.direction,
      };
    });
    pushHistory(updated, events);
  };

  const handleDuetMirror = () => {
    const clones: ChartNote[] = [];
    for (const n of sectionNotes) {
      const nextIsPlayer = !n.isPlayer;
      const localLane = n.isPlayer ? n.lane : n.lane - keyCount;
      const oppLane = nextIsPlayer ? localLane : localLane + keyCount;
      const exists = sectionNotes.some(
        (other) => other.lane === oppLane && Math.abs(other.timeMs - n.timeMs) < 12
      );
      if (!exists) {
        clones.push({
          ...n,
          id: `duet-${n.timeMs}-${oppLane}-${Math.random().toString(36).slice(2, 6)}`,
          isPlayer: nextIsPlayer,
          lane: oppLane,
        });
      }
    }
    if (clones.length > 0) {
      pushHistory(
        [...notes, ...clones].sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane),
        events
      );
    }
  };

  const handleGeneratePattern = (pattern: 'stair' | 'jack' | 'trill' | 'chord' | 'mines') => {
    const generated: ChartNote[] = [];
    const totalSteps = Math.min(16, rowsInSection);
    for (let i = 0; i < totalSteps; i += pattern === 'chord' ? 4 : pattern === 'mines' ? 4 : 1) {
      const targetMs = Math.round(sectionStartMs + i * rowMs);
      const makeNote = (localLane: number, kind?: NoteKind): ChartNote => {
        const dir = laneSpecs[localLane]?.direction ?? ((localLane % 4) as NoteDirection);
        return {
          id: `pat-${pattern}-${targetMs}-${localLane}-${Math.random().toString(36).slice(2, 5)}`,
          timeMs: targetMs,
          lane: localLane,
          direction: dir,
          isPlayer: true,
          sustainLengthMs: 0,
          kind: kind && kind !== 'normal' ? kind : undefined,
          hit: false,
          missed: false,
          sustainProgressMs: 0,
          holding: false,
          sustainCompleted: false,
        };
      };

      if (pattern === 'stair') {
        if (i % 2 === 0) generated.push(makeNote((i / 2) % keyCount));
      } else if (pattern === 'jack') {
        if (i % 2 === 0) generated.push(makeNote(keyCount - 1));
      } else if (pattern === 'trill') {
        generated.push(makeNote(i % 2 === 0 ? 0 : Math.min(keyCount - 1, 3)));
      } else if (pattern === 'chord') {
        generated.push(makeNote(0));
        generated.push(makeNote(keyCount - 1));
        if (keyCount >= 6) generated.push(makeNote(Math.floor(keyCount / 2)));
      } else if (pattern === 'mines') {
        generated.push(makeNote((i + 1) % keyCount, 'hurt'));
      }
    }
    pushHistory(
      [...notes, ...generated].sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane),
      events
    );
  };

  const handleAddEventAtRow = (rowIdx: number, preset: { e: string; v: unknown }) => {
    const t = Math.round(sectionStartMs + rowIdx * rowMs);
    const nextEvents = [...events, { t, e: preset.e, v: preset.v }].sort((a, b) => a.t - b.t);
    pushHistory(notes, nextEvents);
    setSelectedEventStep(null);
  };

  const handleRemoveEvent = (evToRemove: ChartEvent) => {
    const nextEvents = events.filter((ev) => ev !== evToRemove);
    pushHistory(notes, nextEvents);
  };

  const handleCreateBlankSong = () => {
    pushHistory([], [{ t: 0, e: 'FocusCamera', v: 0 }]);
    setSongName('Custom Song');
    setSectionIdx(0);
  };

  const buildUpdatedChart = (): ParsedChart => {
    const maxNoteEnd = notes.reduce((acc, n) => Math.max(acc, n.timeMs + n.sustainLengthMs), 0);
    return {
      ...chart,
      songName: songName.trim() || chart.songName,
      artist: artistName.trim() || chart.artist,
      charter: charterName.trim() || chart.charter,
      stageId,
      playerId,
      opponentId,
      girlfriendId,
      bpm,
      scrollSpeed,
      keyCount,
      durationMs: Math.max(chart.durationMs || 60000, maxNoteEnd + 3000),
      timeChanges: [{ t: 0, b: 0, bpm, bt: [4, 4, 4, 4] }],
      notes,
      events,
    };
  };

  const handleDownloadJson = () => {
    const updated = buildUpdatedChart();
    const { chart: vsliceChart } = serializeToVSliceChart(updated);
    const blob = new Blob([JSON.stringify(vsliceChart, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${updated.songId}-${keyCount}k-${updated.difficulty}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FNF Song Maker & Chart Editor"
      className="fixed inset-0 z-50 flex flex-col bg-[#0f0b1a] text-white"
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 md:px-6 md:py-3 bg-[#171226] border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="Song Title"
                value={songName}
                onChange={(e) => setSongName(e.target.value)}
                className="font-display text-base md:text-lg font-extrabold text-white bg-transparent border-b border-white/15 focus:border-[#ff2a6d] outline-none max-w-[180px] md:max-w-xs truncate"
              />
              <span className="px-2 py-0.5 rounded bg-[#2a2042] text-[11px] font-mono-num font-bold text-[#f9cf51]">
                {keyCount}K
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              🎵 {notes.length} notes · ⚡ {events.length} events · Sec {sectionIdx + 1}/{maxSection}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Lunar Magic Layer Tabs */}
          <div className="flex items-center gap-1 rounded-lg bg-[#110d1b] p-1 border border-white/10">
            {(
              [
                ['grid', '🎹 Notes'],
                ['stage', '🎭 Stage & Cast'],
                ['events', '⚡ Events & JSON'],
              ] as Array<['grid' | 'stage' | 'events', string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setEditorTab(id)}
                className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                  editorTab === id
                    ? 'bg-[#31b0d1] text-[#0b0914]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-[#231c38] px-2.5 text-xs font-bold text-white disabled:opacity-35 hover:bg-[#30274c] cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-[#231c38] px-2.5 text-xs font-bold text-white disabled:opacity-35 hover:bg-[#30274c] cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleSectionPreview}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              isPlayingPreview
                ? 'bg-[#f9cf51] text-[#0b0914]'
                : 'bg-[#231c38] text-white hover:bg-[#30274c]'
            }`}
          >
            {isPlayingPreview ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlayingPreview ? 'Stop' : 'Preview'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#231c38] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#30274c] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#31b0d1]" />
            <span className="hidden sm:inline">Export V-Slice</span>
          </button>

          {onPublishToCommunity && (
            <button
              type="button"
              data-testid="editor-publish-btn"
              onClick={() => {
                stopPreview();
                onPublishToCommunity(buildUpdatedChart());
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#7c3aed] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#8b5cf6] transition-colors cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Publish</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              stopPreview();
              onPlaytest(
                buildUpdatedChart(),
                customInstFile || customVoicesFile
                  ? { inst: customInstFile || undefined, voices: customVoicesFile || undefined }
                  : undefined
              );
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#ff2a6d] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#ff427e] transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Playtest</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopPreview();
              onClose();
            }}
            aria-label="Close Chart Editor"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg p-2 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Pro Parameters & Key-Count / Quant / Note-Type Bar */}
      <div className="flex flex-wrap items-center gap-2.5 px-3 py-2 md:px-6 bg-[#130f20] border-b border-white/10 text-xs">
        {/* Leather Multi-Key Switcher (1K - 20K) */}
        <div className="flex items-center gap-1 bg-[#1b162d] p-1 rounded-lg">
          {([4, 6, 7, 9, 12, 16, 20] as KeyCount[]).map((kc) => (
            <button
              key={kc}
              type="button"
              onClick={() => handleKeyCountChange(kc)}
              className={`px-2 py-1 rounded font-mono-num font-bold cursor-pointer ${
                keyCount === kc ? 'bg-[#ff2a6d] text-white' : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              {kc}K
            </button>
          ))}
          <input
            type="number"
            min={1}
            max={20}
            aria-label="Custom Key Count"
            value={keyCount}
            onChange={(e) => {
              const v = Math.max(1, Math.min(20, Math.round(Number(e.target.value) || 4)));
              handleKeyCountChange(v);
            }}
            className="w-11 ml-0.5 rounded bg-[#0e0b16] border border-white/15 px-1 py-0.5 font-mono-num text-center text-white"
          />
        </div>

        {/* Denpa / Moon4K Quantization Snap */}
        <div className="flex items-center gap-1 bg-[#1b162d] p-1 rounded-lg">
          <span className="text-[11px] text-slate-400 px-1">Snap</span>
          {([4, 8, 16, 32, 48] as QuantDiv[]).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setQuant(q)}
              className={`px-2 py-1 rounded font-mono-num font-bold cursor-pointer ${
                quant === q ? 'bg-[#31b0d1] text-[#0b0914]' : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              1/{q}
            </button>
          ))}
        </div>

        {/* Note Type Brush */}
        <div className="flex flex-wrap items-center gap-1 bg-[#1b162d] p-1 rounded-lg">
          {NOTE_KIND_OPTIONS.map((nk) => (
            <button
              key={nk.id}
              type="button"
              onClick={() => setSelectedNoteKind(nk.id)}
              className={`px-2 py-1 rounded font-bold cursor-pointer border text-[11px] ${
                selectedNoteKind === nk.id
                  ? 'border-white text-white'
                  : 'border-transparent text-slate-300 hover:bg-white/5'
              }`}
              style={selectedNoteKind === nk.id ? { backgroundColor: `${nk.color}33` } : undefined}
            >
              {nk.symbol} {nk.label}
            </button>
          ))}
        </div>

        {/* Numeric Controls */}
        <label className="flex items-center gap-1 text-slate-300">
          <span>BPM</span>
          <input
            type="number"
            min={40}
            max={999}
            value={bpm}
            onChange={(e) => setBpm(Math.max(40, Number(e.target.value) || 120))}
            className="w-14 rounded bg-[#0e0b16] border border-white/15 px-1.5 py-1 font-mono-num text-white"
          />
        </label>

        <label className="flex items-center gap-1 text-slate-300">
          <span>Spd</span>
          <input
            type="number"
            min={0.5}
            max={5}
            step={0.1}
            value={scrollSpeed}
            onChange={(e) => setScrollSpeed(Math.max(0.5, Number(e.target.value) || 1.6))}
            className="w-14 rounded bg-[#0e0b16] border border-white/15 px-1.5 py-1 font-mono-num text-white"
          />
        </label>

        <label className="flex items-center gap-1 text-slate-300">
          <span>Hold</span>
          <input
            type="number"
            min={0}
            max={32}
            value={sustainSteps}
            onChange={(e) => setSustainSteps(Math.max(0, Number(e.target.value) || 0))}
            className="w-12 rounded bg-[#0e0b16] border border-white/15 px-1.5 py-1 font-mono-num text-white"
          />
        </label>

        <label className="flex items-center gap-1 text-slate-300">
          <span>Rate</span>
          <select
            value={previewSpeed}
            onChange={(e) => setPreviewSpeed(Number(e.target.value))}
            className="rounded bg-[#0e0b16] border border-white/15 px-1.5 py-1 font-mono-num text-white"
          >
            <option value={0.5}>0.5x</option>
            <option value={0.75}>0.75x</option>
            <option value={1}>1.0x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
          </select>
        </label>

        <button
          type="button"
          onClick={() => setHitsounds((v) => !v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
            hitsounds ? 'bg-[#28d07d]/20 text-[#28d07d]' : 'bg-[#1b162d] text-slate-400'
          }`}
        >
          {hitsounds ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span>Hitsound</span>
        </button>

        <button
          type="button"
          onClick={() => setShowQuantColors((v) => !v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
            showQuantColors ? 'bg-[#f9cf51]/20 text-[#f9cf51]' : 'bg-[#1b162d] text-slate-400'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Quant</span>
        </button>
      </div>

      {/* Section Navigation & Power Tools Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 md:px-6 bg-[#110d1b] border-b border-white/10 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSectionIdx((s) => Math.max(0, s - 1))}
            disabled={sectionIdx === 0}
            className="min-h-[34px] inline-flex items-center gap-1 rounded-md bg-[#1f1833] px-2.5 py-1 font-semibold disabled:opacity-40 hover:bg-[#2b2245] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>
          <span className="font-mono-num px-2 text-slate-200">
            Sec {sectionIdx + 1} · {(sectionStartMs / 1000).toFixed(2)}s
          </span>
          <button
            type="button"
            onClick={() => setSectionIdx((s) => Math.min(maxSection - 1, s + 1))}
            className="min-h-[34px] inline-flex items-center gap-1 rounded-md bg-[#1f1833] px-2.5 py-1 font-semibold hover:bg-[#2b2245] cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Power Tools */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopySection}
            className="inline-flex items-center gap-1 rounded-md bg-[#1f1833] px-2.5 py-1.5 font-semibold hover:bg-[#2b2245] cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5 text-[#31b0d1]" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={handlePasteSection}
            disabled={clipboardNotes.length === 0}
            className="inline-flex items-center gap-1 rounded-md bg-[#1f1833] px-2.5 py-1.5 font-semibold disabled:opacity-35 hover:bg-[#2b2245] cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-[#28d07d]" />
            <span>Paste</span>
          </button>
          <button
            type="button"
            onClick={handleSwapSides}
            className="inline-flex items-center gap-1 rounded-md bg-[#1f1833] px-2.5 py-1.5 font-semibold hover:bg-[#2b2245] cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#f9cf51]" />
            <span>Swap Sides</span>
          </button>
          <button
            type="button"
            onClick={handleMirrorHorizontal}
            className="inline-flex items-center gap-1 rounded-md bg-[#1f1833] px-2.5 py-1.5 font-semibold hover:bg-[#2b2245] cursor-pointer"
          >
            <FlipHorizontal className="w-3.5 h-3.5 text-[#c24b99]" />
            <span>Mirror</span>
          </button>
          <button
            type="button"
            onClick={handleDuetMirror}
            className="inline-flex items-center gap-1 rounded-md bg-[#1f1833] px-2.5 py-1.5 font-semibold hover:bg-[#2b2245] cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#31b0d1]" />
            <span>Duet</span>
          </button>
          <button
            type="button"
            onClick={() => handleGeneratePattern('stair')}
            className="inline-flex items-center gap-1 rounded-md bg-[#2a1f45] px-2.5 py-1.5 font-semibold text-[#f9cf51] hover:bg-[#38295c] cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>{keyCount}K Stair</span>
          </button>
          <button
            type="button"
            onClick={() => handleGeneratePattern('trill')}
            className="inline-flex items-center gap-1 rounded-md bg-[#2a1f45] px-2 py-1.5 font-semibold text-[#31b0d1] hover:bg-[#38295c] cursor-pointer"
          >
            <span>Trill</span>
          </button>
          <button
            type="button"
            onClick={() => handleGeneratePattern('chord')}
            className="inline-flex items-center gap-1 rounded-md bg-[#2a1f45] px-2 py-1.5 font-semibold text-[#28d07d] hover:bg-[#38295c] cursor-pointer"
          >
            <span>Chords</span>
          </button>
          <button
            type="button"
            onClick={() => handleGeneratePattern('mines')}
            className="inline-flex items-center gap-1 rounded-md bg-[#2a1728] px-2 py-1.5 font-semibold text-[#ff5c8a] hover:bg-[#3a1f36] cursor-pointer"
          >
            <span>+Mines</span>
          </button>
          <button
            type="button"
            onClick={() =>
              pushHistory(
                notes.filter(
                  (n) => n.timeMs < sectionStartMs - 10 || n.timeMs >= sectionStartMs + sectionMs - 10
                ),
                events
              )
            }
            className="inline-flex items-center gap-1 rounded-md bg-[#2a1728] px-2.5 py-1.5 font-semibold text-[#ff6b98] hover:bg-[#3a1f36] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear ({sectionNotes.length})</span>
          </button>
          <button
            type="button"
            onClick={handleCreateBlankSong}
            className="inline-flex items-center gap-1 rounded-md bg-[#1b2236] px-2.5 py-1.5 font-semibold text-[#7dd3fc] hover:bg-[#232d48] cursor-pointer"
          >
            <Music className="w-3.5 h-3.5" />
            <span>New Blank</span>
          </button>
        </div>
      </div>

      {/* Song Maker Audio Upload Bar */}
      <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 md:px-6 bg-[#0d0917] border-b border-white/10 text-[11px] text-slate-300">
        <span className="font-bold text-slate-400">🎵 Song Maker Audio:</span>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <span className="text-[#31b0d1] font-semibold">Inst:</span>
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              instBufRef.current = null;
              setCustomInstFile(e.target.files?.[0] || null);
            }}
            className="max-w-[160px] text-[11px] text-slate-300"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <span className="text-[#ff2a6d] font-semibold">Voices:</span>
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              voicesBufRef.current = null;
              setCustomVoicesFile(e.target.files?.[0] || null);
            }}
            className="max-w-[160px] text-[11px] text-slate-300"
          />
        </label>
        {sectionEvents.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 ml-auto">
            {sectionEvents.map((ev, i) => (
              <button
                key={`${ev.t}-${i}`}
                type="button"
                onClick={() => handleRemoveEvent(ev)}
                title="Click to delete event"
                className="inline-flex items-center gap-1 rounded bg-[#2d1e42] px-2 py-0.5 text-[10px] font-bold text-[#f9cf51] hover:bg-[#ff2a6d] hover:text-white cursor-pointer"
              >
                <Zap className="w-3 h-3" />
                <span>{ev.e}</span>
                <span>×</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content Area by Lunar-Magic Layer Tab */}
      {editorTab === 'stage' ? (
        <div className="flex-1 overflow-y-auto p-4 md:p-8 flex justify-center">
          <div className="w-full max-w-3xl space-y-6">
            <div className="rounded-2xl bg-[#161224] border border-white/10 p-5 space-y-4">
              <h3 className="font-display text-lg font-extrabold text-white">
                🎭 Stage, Cast & Song Metadata Inspector
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <label className="space-y-1.5 block">
                  <span className="text-slate-400 font-semibold">Stage World</span>
                  <select
                    value={stageId}
                    onChange={(e) => setStageId(e.target.value)}
                    className="w-full rounded-lg bg-[#0e0b16] border border-white/15 px-3 py-2.5 text-white font-semibold"
                  >
                    <option value="mainStage">Week 1 — Main Stage</option>
                    <option value="mainStageErect">Week 1 ERECT — Main Stage</option>
                    <option value="spookyMansion">Week 2 — Spooky Mansion (Lightning)</option>
                    <option value="spookyMansionErect">Week 2 NIGHT — Dark Spooky Mansion</option>
                    <option value="phillyTrain">Week 3 — Philly Train</option>
                    <option value="phillyTrainErect">Week 3 ERECT — Philly Train</option>
                    <option value="limoRide">Week 4 — Sunset Limo</option>
                    <option value="limoRideErect">Week 4 ERECT — Sunset Limo</option>
                    <option value="mallXmas">Week 5 — Christmas Mall</option>
                    <option value="mallXmasErect">Week 5 ERECT — Christmas Mall</option>
                    <option value="mallEvil">Week 5 — Evil Mall</option>
                    <option value="school">Week 6 — Pixel School</option>
                    <option value="schoolErect">Week 6 ERECT — Pixel School</option>
                    <option value="schoolEvil">Week 6 — Evil School</option>
                    <option value="tankmanBattlefield">Week 7 — Tankman Battlefield</option>
                    <option value="phillyStreets">Weekend 1 — Philly Streets</option>
                    <option value="phillyStreetsErect">Weekend 1 ERECT — Philly Streets</option>
                    <option value="darnellErect">Weekend 1 — Darnell Erect</option>
                    <option value="phillyBlazin">Weekend 1 — Philly Blazin (Fight)</option>
                    <option value="sserafim">Collab — LE SSERAFIM Stage</option>
                    <option value="vorex">Cruel Whispers — Astral Rift (Oblivion)</option>
                    <option value="fakehill">Carlos Sonic.exe — Fake Hill</option>
                    <option value="glitchill">Carlos Sonic.exe — Glitched Hill</option>
                    <option value="whittyAlley">Mod — Whitty Alley</option>
                    <option value="whittyAlleyBallistic">Mod — Ballistic Alley</option>
                    <option value="shaggySky">Mod — Shaggy Sky</option>
                    <option value="cupField">Indie Cross — Inkwell Isle</option>
                    <option value="devilHall">Indie Cross — Nightmare Cuphead Arena</option>
                    <option value="sansHall">Indie Cross — Judgement Hall</option>
                    <option value="bendyFactory">Indie Cross — Joey Drew Studios</option>
                    <option value="bendyChase">Indie Cross — Nightmare Run Chase</option>
                    <option value="daveHouse">Dave &amp; Bambi — Dave Backyard</option>
                    <option value="bambiFarm">Dave &amp; Bambi — Cornfield</option>
                    <option value="dave3d">Dave &amp; Bambi — 3D Chaos Void</option>
                    <option value="babsBackyard">Mod — Babs Backyard</option>
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-slate-400 font-semibold">Player Character (Right Slot)</span>
                  <select
                    value={playerId}
                    onChange={(e) => setPlayerId(e.target.value)}
                    className="w-full rounded-lg bg-[#0e0b16] border border-white/15 px-3 py-2.5 text-white font-semibold"
                  >
                    <option value="bf">Boyfriend (bf)</option>
                    <option value="bf-dark">Boyfriend Erect (bf-dark)</option>
                    <option value="bf-oblivion">BF Oblivion (bf-oblivion)</option>
                    <option value="bf-vorex2">BF Oblivion P2 (bf-vorex2)</option>
                    <option value="bf-vorex3">BF Freefall (bf-vorex3)</option>
                    <option value="bf-vorex4">BF Scream (bf-vorex4)</option>
                    <option value="bf-chase">BF Chase (bf-chase)</option>
                    <option value="bf-car">Boyfriend Car (bf-car)</option>
                    <option value="bf-christmas">Boyfriend Xmas (bf-christmas)</option>
                    <option value="bf-pixel">Boyfriend Pixel (bf-pixel)</option>
                    <option value="bf-holding-gf">BF Holding GF (bf-holding-gf)</option>
                    <option value="pico-playable">Pico Playable (pico-playable)</option>
                    <option value="pico-dark">Pico Erect (pico-dark)</option>
                    <option value="pico-pixel">Pico Pixel (pico-pixel)</option>
                    <option value="pico-holding-nene">Pico Holding Nene (pico-holding-nene)</option>
                    <option value="pico-blazin">Pico Fight (pico-blazin)</option>
                    <option value="bloom">Apple Bloom (bloom)</option>
                    <option value="sserafim-sakura">Sakura (sserafim-sakura)</option>
                    <option value="sserafim-kazuha">Kazuha (sserafim-kazuha)</option>
                    <option value="dad">Daddy Dearest (dad)</option>
                    <option value="spooky">Skid &amp; Pump (spooky)</option>
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-slate-400 font-semibold">Opponent Character (Left Slot)</span>
                  <select
                    value={opponentId}
                    onChange={(e) => setOpponentId(e.target.value)}
                    className="w-full rounded-lg bg-[#0e0b16] border border-white/15 px-3 py-2.5 text-white font-semibold"
                  >
                    <option value="dad">Daddy Dearest (dad)</option>
                    <option value="spooky">Skid &amp; Pump (spooky)</option>
                    <option value="monster">Lemon Demon (monster)</option>
                    <option value="monster-christmas">Monster Xmas (monster-christmas)</option>
                    <option value="pico">Pico (pico)</option>
                    <option value="mom-car">Mommy Mearest (mom-car)</option>
                    <option value="parents-christmas">Parents Xmas (parents-christmas)</option>
                    <option value="senpai">Senpai (senpai)</option>
                    <option value="senpai-angry">Senpai Angry (senpai-angry)</option>
                    <option value="spirit">Spirit (spirit)</option>
                    <option value="tankman">Tankman (tankman)</option>
                    <option value="darnell">Darnell (darnell)</option>
                    <option value="darnell-blazin">Darnell Fight (darnell-blazin)</option>
                    <option value="sserafim-kazuha">Kazuha (sserafim-kazuha)</option>
                    <option value="sserafim-sakura">Sakura (sserafim-sakura)</option>
                    <option value="vorex">Vorex P1/P3 (vorex)</option>
                    <option value="vorex2">Vorex P2 Rift (vorex2)</option>
                    <option value="sonic-exe">Carlos Sonic.exe (sonic-exe)</option>
                    <option value="javier">Javier (javier)</option>
                    <option value="javier_quieto">Javier Quieto (javier_quieto)</option>
                    <option value="yourmix-opp">Your Mix Entity (yourmix-opp)</option>
                    <option value="whitty">Whitty (whitty)</option>
                    <option value="whittyCrazy">Whitty Ballistic (whittyCrazy)</option>
                    <option value="shaggy">Shaggy (shaggy)</option>
                    <option value="sshaggy">Super Shaggy (sshaggy)</option>
                    <option value="wbshaggy">Ultra Instinct Shaggy (wbshaggy)</option>
                    <option value="pshaggy">God Shaggy (pshaggy)</option>
                    <option value="tricky">Tricky (tricky)</option>
                    <option value="garcello">Garcello (garcello)</option>
                    <option value="garghost">Garcello Ghost (garghost)</option>
                    <option value="cuphead">Cuphead (cuphead)</option>
                    <option value="cuphead-pissed">Cuphead Furious (cuphead-pissed)</option>
                    <option value="nm-cuphead">Nightmare Cuphead (nm-cuphead)</option>
                    <option value="sans">Sans (sans)</option>
                    <option value="sans-phase3">Sans Phase 3 (sans-phase3)</option>
                    <option value="sansNightmare">Nightmare Sans (sansNightmare)</option>
                    <option value="bendy">Bendy (bendy)</option>
                    <option value="bendy-run">Bendy Chase (bendy-run)</option>
                    <option value="bambi">Bambi (bambi)</option>
                    <option value="bambi-unfair">Expunged (bambi-unfair)</option>
                    <option value="dave-3d">3D Dave (dave-3d)</option>
                    <option value="babs">Babs Seed (babs)</option>
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-slate-400 font-semibold">Center Speaker (GF)</span>
                  <select
                    value={girlfriendId}
                    onChange={(e) => setGirlfriendId(e.target.value)}
                    className="w-full rounded-lg bg-[#0e0b16] border border-white/15 px-3 py-2.5 text-white font-semibold"
                  >
                    <option value="gf">Girlfriend (gf)</option>
                    <option value="gf-dark">GF Erect (gf-dark)</option>
                    <option value="gf-car">GF Car (gf-car)</option>
                    <option value="gf-christmas">GF Xmas (gf-christmas)</option>
                    <option value="gf-pixel">GF Pixel (gf-pixel)</option>
                    <option value="gf-tankmen">GF Tankmen (gf-tankmen)</option>
                    <option value="gf-whitty">GF Whitty (gf-whitty)</option>
                    <option value="gfjav">GF Javier (gfjav)</option>
                    <option value="pico-speaker">Pico Speaker (pico-speaker)</option>
                    <option value="nene">Nene + A-Bot (nene)</option>
                    <option value="nene-dark">Nene Erect (nene-dark)</option>
                    <option value="sserafim-gf">Chaewon Speaker (sserafim-gf)</option>
                    <option value="scootaloo">Scootaloo (scootaloo)</option>
                    <option value="none">None</option>
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-slate-400 font-semibold">Composer / Artist</span>
                  <input
                    type="text"
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    className="w-full rounded-lg bg-[#0e0b16] border border-white/15 px-3 py-2 text-white"
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-slate-400 font-semibold">Charter Name</span>
                  <input
                    type="text"
                    value={charterName}
                    onChange={(e) => setCharterName(e.target.value)}
                    className="w-full rounded-lg bg-[#0e0b16] border border-white/15 px-3 py-2 text-white"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      ) : editorTab === 'events' ? (
        <div className="flex-1 overflow-y-auto p-4 md:p-8 flex justify-center">
          <div className="w-full max-w-3xl space-y-4">
            {/* Custom Mechanic & Per-Side ScrollSpeed Event Builder */}
            <div className="rounded-2xl bg-[#161224] border border-white/10 p-5 space-y-3">
              <h3 className="font-display text-base font-extrabold text-white">
                🎛️ Custom Mechanic &amp; Per-Side Speed Builder (Sec {sectionIdx + 1})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                <select
                  aria-label="Event Type"
                  value={evBuilderType}
                  onChange={(e) => setEvBuilderType(e.target.value)}
                  className="rounded-lg bg-[#0e0b16] border border-white/15 px-2.5 py-2 text-white font-semibold"
                >
                  <option value="ScrollSpeed">ScrollSpeed (Player vs Opp)</option>
                  <option value="Flare attack">Oblivion — Flare Attack</option>
                  <option value="Vor attack">Oblivion — Vor Hand Attack</option>
                  <option value="Spacebar Event">Oblivion — Spacebar QTE</option>
                  <option value="Vorex Stage Change">Oblivion — Stage Phase</option>
                  <option value="Moro Screen Shake">Oblivion — Moro Shake</option>
                  <option value="Bop Speed">Bop Speed</option>
                  <option value="Broken Flying Notes">SoniBuild36 — Broken Notes</option>
                  <option value="Set GF Speed">Set GF Speed</option>
                  <option value="Set Icon Speed">Set Icon Speed</option>
                  <option value="HealthBarInvisible">Toggle HealthBarVisible</option>
                  <option value="Jumpscare">SoniBuild36 — Jumpscare</option>
                  <option value="ChangeStage">ChangeStage</option>
                  <option value="CharacterChange+">CharacterChange+</option>
                  <option value="TriggerRandomDodge">Sans / Cup Dodge</option>
                  <option value="TriggerRandomCupShot">Cuphead Shot</option>
                  <option value="Play Animation">Play Animation</option>
                </select>

                {evBuilderType === 'ScrollSpeed' ? (
                  <>
                    <select
                      aria-label="Target Strumline"
                      value={evStrumTarget}
                      onChange={(e) => setEvStrumTarget(e.target.value as 'player' | 'opponent' | 'both')}
                      className="rounded-lg bg-[#0e0b16] border border-white/15 px-2.5 py-2 text-white font-semibold"
                    >
                      <option value="player">Player (BF) Only</option>
                      <option value="opponent">Opponent Only</option>
                      <option value="both">Both Strumlines</option>
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      min="0.2"
                      max="20"
                      aria-label="Target Scroll Speed"
                      value={evScrollVal}
                      onChange={(e) => setEvScrollVal(e.target.value)}
                      placeholder="Speed (e.g. 3.2)"
                      className="rounded-lg bg-[#0e0b16] border border-white/15 px-2.5 py-2 text-white font-mono-num"
                    />
                    <input
                      type="number"
                      min="0"
                      max="64"
                      aria-label="Tween Steps"
                      value={evScrollDur}
                      onChange={(e) => setEvScrollDur(e.target.value)}
                      placeholder="Duration steps"
                      className="rounded-lg bg-[#0e0b16] border border-white/15 px-2.5 py-2 text-white font-mono-num"
                    />
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      aria-label="Event Value 1"
                      value={evV1}
                      onChange={(e) => setEvV1(e.target.value)}
                      placeholder="Value 1 (jump / duck / Hold / glitchill...)"
                      className="sm:col-span-2 rounded-lg bg-[#0e0b16] border border-white/15 px-2.5 py-2 text-white font-mono-num"
                    />
                    <input
                      type="text"
                      aria-label="Event Value 2"
                      value={evV2}
                      onChange={(e) => setEvV2(e.target.value)}
                      placeholder="Value 2 (optional)"
                      className="rounded-lg bg-[#0e0b16] border border-white/15 px-2.5 py-2 text-white font-mono-num"
                    />
                  </>
                )}
              </div>

              <button
                type="button"
                data-testid="editor-add-custom-event-btn"
                onClick={() => {
                  let v: unknown = { value1: evV1, value2: evV2 };
                  if (evBuilderType === 'ScrollSpeed') {
                    v = {
                      scroll: Math.max(0.2, Math.min(20, Number(evScrollVal) || 2)),
                      absolute: true,
                      duration: Math.max(0, Number(evScrollDur) || 0),
                      strumline: evStrumTarget,
                    };
                  } else if (evBuilderType === 'ChangeStage') {
                    v = { stageid: evV1.trim() || 'glitchill' };
                  } else if (evBuilderType === 'CharacterChange+') {
                    v = { character: evV2.trim() || 'dad', newchar: evV1.trim() || 'vorex2' };
                  } else if (evBuilderType === 'TriggerRandomDodge') {
                    v = { kind: evV1.trim() || 'orange' };
                  } else if (evBuilderType === 'TriggerRandomCupShot') {
                    v = { type: evV1.trim() || 'hadoken' };
                  } else if (evBuilderType === 'HealthBarInvisible' || evBuilderType === 'Jumpscare') {
                    v = {};
                  }
                  handleAddEventAtRow(0, { e: evBuilderType, v });
                }}
                className="rounded-lg bg-[#31b0d1] px-4 py-2 text-xs font-extrabold text-[#0b0914] hover:brightness-110 cursor-pointer"
              >
                + Insert Custom Event at Sec {sectionIdx + 1}
              </button>
            </div>

            <div className="rounded-2xl bg-[#161224] border border-white/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-extrabold text-white">
                  ⚡ Modchart &amp; Camera Events Timeline ({events.length})
                </h3>
                <button
                  type="button"
                  onClick={() => handleAddEventAtRow(0, EVENT_PRESETS[3])}
                  className="rounded-lg bg-[#ff2a6d] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  + Add Zoom at Sec {sectionIdx + 1}
                </button>
              </div>
              <div className="space-y-2 max-h-[45vh] overflow-y-auto">
                {events.map((ev, i) => (
                  <div
                    key={`${ev.t}-${i}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#110d1c] border border-white/10 px-4 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num font-bold text-[#31b0d1] shrink-0">
                        {(ev.t / 1000).toFixed(2)}s
                      </span>
                      <span className="font-bold text-[#f9cf51] shrink-0">{ev.e}</span>
                      <span className="font-mono-num text-slate-300 truncate">
                        {JSON.stringify(ev.v)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveEvent(ev)}
                      className="rounded px-2 py-1 text-[#ff5c8a] hover:bg-white/10 font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
      <div className="flex-1 overflow-y-auto overflow-x-auto p-3 md:p-5 flex justify-center">
        <div
          className="relative w-full"
          style={{ minWidth: keyCount >= 7 ? 760 : 520, maxWidth: keyCount >= 7 ? 1080 : 880 }}
        >
          {/* Headers */}
          <div
            className="grid gap-1 mb-1.5 text-center text-[11px] font-bold"
            style={{
              gridTemplateColumns: `64px 52px repeat(${totalLanes}, minmax(26px, 1fr)) 54px`,
            }}
          >
            <div className="text-slate-400">Wave</div>
            <div className="text-slate-400">Step</div>
            <div className="text-[#af66ce]" style={{ gridColumn: `span ${keyCount}` }}>
              Opponent ({keyCount}K)
            </div>
            <div className="text-[#31b0d1]" style={{ gridColumn: `span ${keyCount}` }}>
              Player BF ({keyCount}K)
            </div>
            <div className="text-[#f9cf51]">Ev</div>
          </div>

          <div
            className="grid gap-1 mb-1 text-center text-[11px] font-mono-num text-slate-400"
            style={{
              gridTemplateColumns: `64px 52px repeat(${totalLanes}, minmax(26px, 1fr)) 54px`,
            }}
          >
            <div />
            <div />
            {[...laneSpecs, ...laneSpecs].map((spec, idx) => (
              <div key={idx} style={{ color: spec.color }}>
                {spec.label}
              </div>
            ))}
            <div>⚡</div>
          </div>

          {/* Live Section Playhead Line */}
          {isPlayingPreview && (
            <div
              className="pointer-events-none absolute left-0 right-0 z-20 h-0.5 bg-[#f9cf51] shadow-[0_0_8px_#f9cf51]"
              style={{ top: `${44 + previewProgress * rowsInSection * 38}px` }}
            />
          )}

          {/* Grid Rows */}
          <div className="space-y-1">
            {Array.from({ length: rowsInSection }, (_, rowIdx) => {
              const quantTier = getQuantTier(rowIdx, quant);
              const isBeat = quantTier === 0;
              const quantColor = QUANT_COLORS[quantTier] || '#64748b';
              const rowMsStart = sectionStartMs + rowIdx * rowMs;
              const rowEvents = sectionEvents.filter(
                (ev) => Math.abs(ev.t - rowMsStart) < rowMs * 0.45
              );

              // Pick waveform amplitude bucket for this row
              const peakIdx = Math.min(
                waveformPeaks.length - 1,
                Math.floor((rowIdx / rowsInSection) * waveformPeaks.length)
              );
              const peakAmp = waveformPeaks[peakIdx] ?? 0;

              return (
                <div
                  key={rowIdx}
                  className={`grid gap-1 items-center ${isBeat ? 'pt-0.5 border-t border-white/15' : ''}`}
                  style={{
                    gridTemplateColumns: `64px 52px repeat(${totalLanes}, minmax(26px, 1fr)) 54px`,
                  }}
                >
                  {/* Waveform Bar */}
                  <div className="h-8 rounded bg-[#141022] flex items-center justify-end px-1 overflow-hidden">
                    <div
                      className="h-2.5 rounded-full bg-gradient-to-l from-[#31b0d1] to-[#ff2a6d]"
                      style={{ width: `${Math.max(4, Math.round(peakAmp * 100))}%` }}
                    />
                  </div>

                  {/* Step Number + Quant Dot */}
                  <div className="flex items-center justify-end gap-1 pr-1.5 font-mono-num text-[11px] text-slate-400">
                    {showQuantColors && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: quantColor }}
                      />
                    )}
                    <span>{sectionIdx * rowsInSection + rowIdx}</span>
                  </div>

                  {/* Note Lanes */}
                  {Array.from({ length: totalLanes }, (_, visualLane) => {
                    const note = findNoteAt(rowIdx, visualLane);
                    const spec = laneSpecs[visualLane % keyCount];
                    const baseColor = spec?.color || '#31b0d1';
                    const kindMeta = note?.kind
                      ? NOTE_KIND_OPTIONS.find((k) => k.id === note.kind)
                      : undefined;
                    const cellColor = kindMeta && note?.kind !== 'normal' ? kindMeta.color : baseColor;

                    return (
                      <button
                        key={visualLane}
                        type="button"
                        onClick={() => toggleGridCell(rowIdx, visualLane)}
                        aria-label={`Row ${rowIdx} Lane ${visualLane}`}
                        className="h-8 rounded border transition-colors flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: note
                            ? cellColor
                            : isBeat
                              ? '#1d1730'
                              : '#141022',
                          borderColor: note
                            ? '#ffffff'
                            : showQuantColors && quantTier <= 1
                              ? `${quantColor}35`
                              : 'rgba(255,255,255,0.08)',
                        }}
                      >
                        {note ? (
                          <span className="text-[10px] font-extrabold text-[#0b0914] leading-none">
                            {kindMeta && note.kind && note.kind !== 'normal'
                              ? kindMeta.symbol
                              : note.sustainLengthMs > 0
                                ? `${Math.round(note.sustainLengthMs)}`
                                : '●'}
                          </span>
                        ) : (
                          <Plus className="w-3 h-3 text-white/10" />
                        )}
                      </button>
                    );
                  })}

                  {/* Event Cell */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedEventStep((cur) => (cur === rowIdx ? null : rowIdx))
                      }
                      aria-label={`Event at row ${rowIdx}`}
                      className={`w-full h-8 rounded border flex items-center justify-center text-[10px] font-bold cursor-pointer ${
                        rowEvents.length > 0
                          ? 'bg-[#f9cf51]/25 border-[#f9cf51] text-[#f9cf51]'
                          : 'bg-[#141022] border-white/10 text-slate-500 hover:text-white'
                      }`}
                    >
                      {rowEvents.length > 0 ? `⚡${rowEvents.length}` : '+'}
                    </button>

                    {selectedEventStep === rowIdx && (
                      <div className="absolute right-0 top-9 z-30 w-52 max-h-64 overflow-y-auto rounded-xl bg-[#1b152d] border border-white/20 p-1.5 shadow-2xl space-y-1">
                        {EVENT_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => handleAddEventAtRow(rowIdx, preset)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white hover:bg-[#ff2a6d] cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
