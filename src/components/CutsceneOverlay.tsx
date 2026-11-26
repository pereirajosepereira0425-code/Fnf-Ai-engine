import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  loadImage,
  loadJson,
  loadSparrowAtlas,
  resolveFnfUrl,
  type SparrowAtlasAsset,
} from '../engine/assetLoader';
import { getFramesByPrefix } from '../engine/sparrowParser';
import { drawSparrowFrame } from '../engine/sparrowRenderer';
import { FastForward, MessageSquare, Sparkles } from 'lucide-react';

interface OfficialDialogueLine {
  speaker: string;
  speakerAnimation?: string;
  box: string;
  boxAnimation?: string;
  text: string[];
  speed?: number;
}

interface OfficialConversationJson {
  music?: { asset?: string; looped?: boolean };
  dialogue: OfficialDialogueLine[];
}

interface OfficialBoxJson {
  assetPath: string;
  scale?: number;
  offsets?: [number, number];
  text?: {
    color?: string;
    shadowColor?: string;
  };
  animations?: Array<{ name: string; prefix: string; frameRate?: number; looped?: boolean; frameIndices?: number[] }>;
}

interface OfficialSpeakerJson {
  name?: string;
  assetPath: string;
  flipX?: boolean;
  scale?: number;
  offsets?: [number, number];
  animations?: Array<{ name: string; prefix: string; frameRate?: number; looped?: boolean; offsets?: [number, number] }>;
}

interface CutsceneSlide {
  speaker: string;
  speakerColor: string;
  text: string;
  backdropClass: string;
  backdropImg?: string;
  leftAtlas?: string;
  rightAtlas?: string;
  activeSide?: 'left' | 'right' | 'center';
  effect?: 'none' | 'transform' | 'demon-flash' | 'gunshot' | 'spraycan';
  badge?: string;
}

interface CutsceneOverlayProps {
  cutsceneId: string;
  songName: string;
  variation: string;
  onComplete: () => void;
}

const OFFICIAL_W6_DIALOGUES: Record<string, OfficialConversationJson> = {
  senpai: {
    music: { asset: 'Lunchbox', looped: true },
    dialogue: [
      { speaker: 'senpai', speakerAnimation: 'talkEnter', box: 'roses', boxAnimation: 'enter', text: ['Ah, a new fair maiden has come in search of true love!'] },
      { speaker: 'senpai', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['A serenade between gentlemen shall decide where her beautiful heart shall reside.'] },
      { speaker: 'bf-pixel', speakerAnimation: 'talkEnter', box: 'roses', boxAnimation: 'speaking', text: ['Beep bo bop'] },
    ],
  },
  'senpai-pico': {
    music: { asset: 'Lunchbox', looped: true },
    dialogue: [
      { speaker: 'senpai', speakerAnimation: 'talkEnter', box: 'roses', boxAnimation: 'enter', text: ['Ah, another lovely fair maiden has graced m-'] },
      { speaker: 'senpai-bwuh', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['wait'] },
      { speaker: 'senpai-bwuh', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['Ew.'] },
      { speaker: 'senpai-bwuh', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['Who are you two?'] },
      { speaker: 'nene-pixel', speakerAnimation: 'talkEnter', box: 'roses', boxAnimation: 'speaking', text: ["I'm Nene."] },
      { speaker: 'nene-pixel', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ["He's Pico."] },
      { speaker: 'pico-pixel', speakerAnimation: 'talkEnter', box: 'roses', boxAnimation: 'speaking', text: ['Hey.'] },
      { speaker: 'senpai', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['My my, such odd clothing...', ' How queer...'] },
      { speaker: 'nene-pixel', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ["Look who's talking."] },
      { speaker: 'senpai', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['And bringing a gun to school?', ' How uncouth!'] },
      { speaker: 'senpai', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ["You've scared away all the lovely roses who enjoy my performances so..."] },
      { speaker: 'senpai', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ["Even if it IS fake, you know that's at least 3 days suspension!"] },
      { speaker: 'nene-pixel', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ["No that's real it-"] },
      { speaker: 'senpai', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ["I'll enjoy informing the principal, right after I teach you what's stronger than bad manners..."] },
      { speaker: 'senpai', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['The beauty of SONG!'] },
      { speaker: 'nene-pixel-peeved', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['...'] },
      { speaker: 'pico-pixel-peeved', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'speaking', text: ['...'] },
    ],
  },
  roses: {
    music: { asset: '', looped: false },
    dialogue: [
      { speaker: 'senpai-angry', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'idle', text: ['Not bad for an ugly worm.'] },
      { speaker: 'senpai-angry', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'idle', text: ["But this time I'll rip your nuts off right after your girlfriend finishes gargling mine."] },
      { speaker: 'bf-pixel', speakerAnimation: 'talkEnter', box: 'roses', boxAnimation: 'idle', text: ['Bop beep be be skdoo bep'] },
    ],
  },
  'roses-pico': {
    music: { asset: '', looped: false },
    dialogue: [
      { speaker: 'senpai-angry', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'idle', text: ["You disgusting orange boy and your awful way of 'singing'."] },
      { speaker: 'senpai-angry', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'idle', text: ["You'll ruin the neighborhood acting like that."] },
      { speaker: 'senpai-angry', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'idle', text: ["Keep at it and I'll knock your teeth out right after I knock your ugly girlfriend up."] },
      { speaker: 'pico-pixel', speakerAnimation: 'talkEnter', box: 'roses', boxAnimation: 'idle', text: ["She's not my girlfriend, do whatever you want with her."] },
      { speaker: 'senpai-angry', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'idle', text: ["I'll enjoy watching you both cry like dogs once I tell the authorities you brought a fake gun to school!"] },
      { speaker: 'nene-pixel', speakerAnimation: 'talkEnter', box: 'roses', boxAnimation: 'idle', text: ["Let's kill this guy."] },
      { speaker: 'pico-pixel', speakerAnimation: 'talk', box: 'roses', boxAnimation: 'idle', text: ['Deal.'] },
    ],
  },
  thorns: {
    music: { asset: 'LunchboxScary', looped: true },
    dialogue: [
      { speaker: 'spirit', speakerAnimation: 'talk', box: 'thorns', boxAnimation: 'enter', text: ['Direct contact with real humans, after being trapped in here for so long...', ' and HER of all people.'], speed: 1.0 },
      { speaker: 'spirit', speakerAnimation: 'talk', box: 'thorns', boxAnimation: 'idle', text: ["I'll make her father pay for what he's done to me and all the others..."] },
      { speaker: 'spirit', speakerAnimation: 'talk', box: 'thorns', boxAnimation: 'idle', text: ["I'll beat you and make you take my place."] },
      { speaker: 'spirit', speakerAnimation: 'talk', box: 'thorns', boxAnimation: 'idle', text: ["You don't mind your bodies being borrowed right?", " It's only fair..."] },
    ],
  },
};

const DEFAULT_W6_SPEAKER_ASSETS: Record<string, OfficialSpeakerJson> = {
  senpai: { name: 'Senpai', assetPath: 'weeb/portrait-senpai' },
  'senpai-angry': { name: 'Senpai', assetPath: 'weeb/portrait-senpai-angry' },
  'senpai-bwuh': { name: 'Senpai', assetPath: 'weeb/portrait-senpai-bwuh' },
  'bf-pixel': { name: 'Boyfriend', assetPath: 'weeb/portrait-boyfriend' },
  'pico-pixel': { name: 'Pico', assetPath: 'weeb/portrait-pico' },
  'pico-pixel-peeved': { name: 'Pico', assetPath: 'weeb/portrait-pico-peeved' },
  'nene-pixel': { name: 'Nene', assetPath: 'weeb/portrait-nene' },
  'nene-pixel-peeved': { name: 'Nene', assetPath: 'weeb/portrait-nene-peeved' },
  spirit: { name: 'Spirit', assetPath: 'weeb/spiritFaceForward' },
};

function Week6DialogueCanvas({
  cutsceneId,
  line,
  lineIndex,
  revealedChars,
}: {
  cutsceneId: string;
  line: OfficialDialogueLine;
  lineIndex: number;
  revealedChars: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const assetsRef = useRef<{
    bgImg: HTMLImageElement | null;
    handImg: HTMLImageElement | null;
    boxes: Map<string, { config: OfficialBoxJson; atlas: SparrowAtlasAsset | null }>;
    speakers: Map<string, { config: OfficialSpeakerJson; atlas: SparrowAtlasAsset | null }>;
  }>({
    bgImg: null,
    handImg: null,
    boxes: new Map(),
    speakers: new Map(),
  });
  const lineStartRef = useRef<number>(performance.now());

  useEffect(() => {
    lineStartRef.current = performance.now();
  }, [lineIndex]);

  useEffect(() => {
    let alive = true;
    const loadAll = async () => {
      const [bg, hand] = await Promise.all([
        loadImage('week6/images/weeb/weebSchool.png'),
        loadImage('week6/images/weeb/pixelUI/hand_textbox.png'),
      ]);
      if (!alive) return;
      assetsRef.current.bgImg = bg;
      assetsRef.current.handImg = hand;

      const boxId = line.box || (cutsceneId === 'thorns' ? 'thorns' : 'roses');
      if (!assetsRef.current.boxes.has(boxId)) {
        const boxCfg = (await loadJson<OfficialBoxJson>(`preload/data/dialogue/boxes/${boxId}.json`)) || {
          assetPath: cutsceneId === 'thorns' ? 'weeb/pixelUI/dialogueBox-evilNew' : 'weeb/pixelUI/dialogueBox-new',
          scale: 5.4,
        };
        const atlas = await loadSparrowAtlas(`week6/images/${boxCfg.assetPath}`);
        if (alive) assetsRef.current.boxes.set(boxId, { config: boxCfg, atlas });
      }

      const spId = line.speaker;
      if (spId && !assetsRef.current.speakers.has(spId)) {
        const spCfg =
          (await loadJson<OfficialSpeakerJson>(`preload/data/dialogue/speakers/${spId}.json`)) ||
          DEFAULT_W6_SPEAKER_ASSETS[spId] ||
          DEFAULT_W6_SPEAKER_ASSETS.senpai;
        const atlas = await loadSparrowAtlas(`week6/images/${spCfg.assetPath}`);
        if (alive) assetsRef.current.speakers.set(spId, { config: spCfg, atlas });
      }
    };
    loadAll();
    return () => {
      alive = false;
    };
  }, [cutsceneId, line.box, line.speaker]);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = 1280;
      const H = 720;
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;

      // Backdrop: Week 6 Hating Simulator school or Spirit Crimson Void
      if (cutsceneId === 'thorns') {
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#4f0722');
        grad.addColorStop(1, '#120209');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
      } else {
        if (assetsRef.current.bgImg) {
          ctx.drawImage(assetsRef.current.bgImg, 0, 0, W, H);
        }
        ctx.fillStyle = cutsceneId === 'roses' ? 'rgba(179, 130, 152, 0.52)' : 'rgba(179, 223, 216, 0.65)';
        ctx.fillRect(0, 0, W, H);
      }

      const elapsed = performance.now() - lineStartRef.current;
      const boxId = line.box || (cutsceneId === 'thorns' ? 'thorns' : 'roses');
      const boxEntry = assetsRef.current.boxes.get(boxId);
      const spEntry = assetsRef.current.speakers.get(line.speaker);

      // Draw speaker portrait using official Sparrow atlas & Hating Simulator side alignment
      if (spEntry?.atlas && spEntry.atlas.frames.length > 0) {
        const isPlayerSide =
          line.speaker.startsWith('bf') ||
          line.speaker.startsWith('pico') ||
          line.speaker.startsWith('nene');
        const animName = line.speakerAnimation || 'talk';
        const animDef =
          spEntry.config.animations?.find((a) => a.name === animName) ||
          spEntry.config.animations?.[0];
        const prefix = animDef?.prefix || 'portraitTalk0';
        let frames = getFramesByPrefix(spEntry.atlas.frames, prefix);
        if (frames.length === 0) frames = spEntry.atlas.frames;
        const fps = animDef?.frameRate || 12;
        const rawIdx = Math.floor((elapsed / 1000) * fps);
        const fIdx = Math.min(frames.length - 1, rawIdx);
        const f = frames[fIdx];
        const sc = spEntry.config.scale ?? 5.4;
        const anchorX = isPlayerSide ? 980 : 285;
        const anchorY = 472;
        drawSparrowFrame(ctx, spEntry.atlas.image, f, anchorX, anchorY, sc, sc, 'bottom-center', spEntry.atlas.sheetScale);
      }

      // Draw official Week 6 pixel dialogue box (`dialogueBox-new` / `dialogueBox-evilNew`)
      if (boxEntry?.atlas && boxEntry.atlas.frames.length > 0) {
        const desiredAnim = line.boxAnimation || 'idle';
        const animDef =
          boxEntry.config.animations?.find((a) => a.name === desiredAnim) ||
          boxEntry.config.animations?.find((a) => a.name === 'idle') ||
          boxEntry.config.animations?.[0];
        const prefix = animDef?.prefix || '';
        let frames = prefix ? getFramesByPrefix(boxEntry.atlas.frames, prefix) : [];
        if (frames.length === 0) {
          frames = getFramesByPrefix(boxEntry.atlas.frames, cutsceneId === 'thorns' ? 'Spirit Textbox0' : 'Text Box wait to click0');
        }
        if (frames.length === 0) frames = boxEntry.atlas.frames;
        const fps = animDef?.frameRate || 18;
        const rawIdx = Math.floor((elapsed / 1000) * fps);
        const fIdx = animDef?.looped ? rawIdx % frames.length : Math.min(frames.length - 1, rawIdx);
        const f = frames[fIdx];
        const sc = 4.6;
        drawSparrowFrame(ctx, boxEntry.atlas.image, f, W * 0.5, 422, sc, sc, 'center', boxEntry.atlas.sheetScale);
      }

      // Draw official dialogue text inside the pixel box
      const fullText = line.text.join('');
      const shownText = fullText.slice(0, revealedChars);
      const isThorns = cutsceneId === 'thorns';
      const mainColor = isThorns ? '#FFFFFF' : '#3F2021';
      const shadowColor = isThorns ? 'rgba(0,0,0,0.65)' : '#D89494';

      ctx.save();
      ctx.font = 'bold 31px "Courier New", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const textLeft = 236;
      const textTop = 486;
      const maxWidth = 820;
      const words = shownText.split(' ');
      const lines: string[] = [];
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && cur) {
          lines.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);

      lines.slice(0, 4).forEach((ln, idx) => {
        const ly = textTop + idx * 40;
        ctx.fillStyle = shadowColor;
        ctx.fillText(ln, textLeft + 3, ly + 3);
        ctx.fillStyle = mainColor;
        ctx.fillText(ln, textLeft, ly);
      });
      ctx.restore();

      // Bouncing official `hand_textbox.png` pointer only if box atlas wasn't loaded (dialogueBox-new already includes its own hand!)
      if (!boxEntry?.atlas && assetsRef.current.handImg && revealedChars >= fullText.length) {
        const bounce = Math.sin(performance.now() * 0.008) * 4;
        const hi = assetsRef.current.handImg;
        ctx.drawImage(hi, 1020, 622 + bounce, hi.width * 4, hi.height * 4);
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [cutsceneId, line, revealedChars]);

  return (
    <canvas
      ref={canvasRef}
      width={1280}
      height={720}
      data-testid="week6-cutscene-canvas"
      className="w-full h-full object-contain block"
    />
  );
}

function buildGenericSlides(cutsceneId: string, songName: string, variation: string): CutsceneSlide[] {
  const playerName = variation === 'pico' ? 'Pico' : 'Boyfriend';
  const playerColor = variation === 'pico' ? '#b7d855' : '#31b0d1';

  const map: Record<string, CutsceneSlide[]> = {
    ugh: [
      {
        speaker: 'Captain Tankman',
        speakerColor: '#e2e8f0',
        text: "Well, well, well! What do we got here? We should just kill you, but what the hell — it's been a boring day.",
        backdropClass: 'from-[#f97316]/35 via-[#3f2c20] to-[#130d0b]',
        backdropImg: '/api/fnf/week7/images/tankSky.png',
        activeSide: 'left',
        badge: '🪖 WEEK 7 · WARZONE',
      },
      {
        speaker: playerName,
        speakerColor: playerColor,
        text: variation === 'pico' ? 'Cocked and ready, helmet head.' : 'Beep!',
        backdropClass: 'from-[#f97316]/35 via-[#3f2c20] to-[#130d0b]',
        backdropImg: '/api/fnf/week7/images/tankSky.png',
        activeSide: 'right',
      },
    ],
    guns: [
      {
        speaker: 'Captain Tankman',
        speakerColor: '#e2e8f0',
        text: "Ugh! Pretty tight bars for a little runt. Alright, let's crank the heat up!",
        backdropClass: 'from-[#ea580c]/35 via-[#3f2318] to-[#120b09]',
        backdropImg: '/api/fnf/week7/images/tankSky.png',
        activeSide: 'left',
        badge: '🔫 WEEK 7 · GUNS',
      },
    ],
    stress: [
      {
        speaker: 'Girlfriend (Demon Flash!)',
        speakerColor: '#ff2a6d',
        text: "Hold on— Girlfriend's eyes flare crimson with demon power while Boyfriend catches her in his arms!",
        backdropClass: 'from-[#dc2626]/50 via-[#3b1018] to-[#10060a]',
        backdropImg: '/api/fnf/week7/images/tankSky.png',
        activeSide: 'center',
        effect: 'demon-flash',
        badge: '😈 GF DEMON FLASH + BF HOLDING GF',
      },
      {
        speaker: 'Pico Arrives!',
        speakerColor: '#b7d855',
        text: 'BANG! BANG! Pico leaps onto the speakers and blasts the advancing Tankmen before GF can unleash!',
        backdropClass: 'from-[#b7d855]/30 via-[#2a2c16] to-[#11120a]',
        backdropImg: '/api/fnf/week7/images/tankSky.png',
        activeSide: 'center',
        effect: 'gunshot',
        badge: '🎯 PICO ON SPEAKERS!',
      },
      {
        speaker: 'Captain Tankman',
        speakerColor: '#f8fafc',
        text: "Whoa— check out who showed up! Alright you little bastards, let's see you survive THIS!",
        backdropClass: 'from-[#f97316]/40 via-[#382315] to-[#110a08]',
        backdropImg: '/api/fnf/week7/images/tankSky.png',
        activeSide: 'left',
      },
    ],
    darnell: [
      {
        speaker: 'Darnell',
        speakerColor: '#a78bfa',
        text: 'Well well, look who finally crept out of the woodwork. Long time no see, Pico.',
        backdropClass: 'from-[#6366f1]/30 via-[#1f1938] to-[#0b0914]',
        backdropImg: '/api/fnf/weekend1/images/phillyStreets/phillySkyline.png',
        activeSide: 'left',
        badge: '🔥 WEEKEND 1 · PHILLY STREETS',
      },
      {
        speaker: 'Pico',
        speakerColor: '#b7d855',
        text: "Let's settle this on the mic before things get messy.",
        backdropClass: 'from-[#6366f1]/30 via-[#1f1938] to-[#0b0914]',
        backdropImg: '/api/fnf/weekend1/images/phillyStreets/phillySkyline.png',
        activeSide: 'right',
      },
    ],
    '2hot': [
      {
        speaker: 'Darnell',
        speakerColor: '#a78bfa',
        text: 'Hah! Better keep your trigger finger sharp — watch those flying spray cans!',
        backdropClass: 'from-[#f97316]/35 via-[#2c1938] to-[#0c0814]',
        backdropImg: '/api/fnf/weekend1/images/phillyStreets/phillySkyline.png',
        activeSide: 'center',
        effect: 'spraycan',
        badge: '🧯 MECHANIC · SHOOT FLYING SPRAY CANS',
      },
    ],
  };

  return (
    map[cutsceneId] || [
      {
        speaker: songName,
        speakerColor: '#31b0d1',
        text: 'Get ready to funk!',
        backdropClass: 'from-[#31b0d1]/20 via-[#1a132c] to-[#0e0b16]',
        activeSide: 'center',
      },
    ]
  );
}

export function CutsceneOverlay({
  cutsceneId,
  songName,
  variation,
  onComplete,
}: CutsceneOverlayProps) {
  const isWeek6 = cutsceneId === 'senpai' || cutsceneId === 'roses' || cutsceneId === 'thorns';
  const convId =
    isWeek6 && variation === 'pico' && OFFICIAL_W6_DIALOGUES[`${cutsceneId}-pico`]
      ? `${cutsceneId}-pico`
      : cutsceneId;

  const [w6Lines, setW6Lines] = useState<OfficialDialogueLine[]>(
    () => OFFICIAL_W6_DIALOGUES[convId]?.dialogue || OFFICIAL_W6_DIALOGUES.senpai.dialogue
  );
  const [idx, setIdx] = useState(0);
  const [revealedChars, setRevealedChars] = useState(0);

  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const pixelSfxRef = useRef<HTMLAudioElement | null>(null);

  const stopAllAudio = useCallback(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
      musicAudioRef.current.src = '';
      musicAudioRef.current = null;
    }
    if (pixelSfxRef.current) {
      pixelSfxRef.current.pause();
      pixelSfxRef.current = null;
    }
  }, []);

  const handleFinish = useCallback(() => {
    stopAllAudio();
    onComplete();
  }, [onComplete, stopAllAudio]);

  // Fetch official FunkinCrew Week 6 conversation JSON + play authentic Lunchbox / LunchboxScary + SFX
  useEffect(() => {
    if (!isWeek6) return;
    let alive = true;

    loadJson<OfficialConversationJson>(`preload/data/dialogue/conversations/${convId}.json`).then((conv) => {
      if (!alive || !conv?.dialogue?.length) return;
      setW6Lines(conv.dialogue);

      const musicAsset = conv.music?.asset;
      if (musicAsset) {
        const audio = new Audio(resolveFnfUrl(`week6/music/${musicAsset}.ogg`));
        audio.loop = conv.music?.looped !== false;
        audio.volume = 0.55;
        audio.play().catch(() => {});
        musicAudioRef.current = audio;
      }
    });

    if (cutsceneId === 'thorns') {
      const dies = new Audio(resolveFnfUrl('week6/sounds/Senpai_Dies.ogg'));
      dies.volume = 0.65;
      dies.play().catch(() => {});
    }

    return () => {
      alive = false;
      stopAllAudio();
    };
  }, [convId, cutsceneId, isWeek6, stopAllAudio]);

  // Typewriter reveal for official Week 6 dialogue lines
  const currentW6Line = w6Lines[Math.min(idx, w6Lines.length - 1)];
  const currentFullText = useMemo(
    () => (currentW6Line ? currentW6Line.text.join('') : ''),
    [currentW6Line]
  );

  useEffect(() => {
    if (!isWeek6) return;
    setRevealedChars(0);
    const total = currentFullText.length;
    if (total === 0) return;

    const timer = window.setInterval(() => {
      setRevealedChars((prev) => {
        if (prev >= total) {
          window.clearInterval(timer);
          return prev;
        }
        if (prev % 2 === 0) {
          const tick = new Audio(resolveFnfUrl('week6/sounds/pixelText.ogg'));
          tick.volume = 0.28;
          tick.play().catch(() => {});
        }
        return prev + 1;
      });
    }, 34);
    return () => window.clearInterval(timer);
  }, [currentFullText, idx, isWeek6]);

  const genericSlides = useMemo(
    () => buildGenericSlides(cutsceneId, songName, variation),
    [cutsceneId, songName, variation]
  );
  const totalSlides = isWeek6 ? w6Lines.length : genericSlides.length;

  const advance = useCallback(() => {
    if (isWeek6 && revealedChars < currentFullText.length) {
      setRevealedChars(currentFullText.length);
      return;
    }
    if (isWeek6) {
      const click = new Audio(resolveFnfUrl('week6/sounds/textboxClick.ogg'));
      click.volume = 0.55;
      click.play().catch(() => {});
    }
    if (idx + 1 >= totalSlides) {
      handleFinish();
    } else {
      setIdx((v) => v + 1);
    }
  }, [currentFullText.length, handleFinish, idx, isWeek6, revealedChars, totalSlides]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        advance();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        handleFinish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, handleFinish]);

  if (isWeek6 && currentW6Line) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${songName} Official Cutscene`}
        onClick={advance}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0c0714] select-none cursor-pointer overflow-hidden"
      >
        <div className="relative w-full h-full flex items-center justify-center">
          <Week6DialogueCanvas
            cutsceneId={cutsceneId}
            line={currentW6Line}
            lineIndex={idx}
            revealedChars={revealedChars}
          />
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleFinish();
          }}
          className="fixed top-4 right-4 z-50 min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#161224]/90 border border-white/25 px-4 py-2 text-xs font-extrabold text-white hover:bg-[#ff2a6d] transition-colors cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>Skip Cutscene</span>
        </button>

        <div className="fixed bottom-3 right-4 z-50 rounded-md bg-black/65 px-2.5 py-1 text-[11px] font-mono-num text-slate-200 pointer-events-none">
          {idx + 1} / {totalSlides} · Enter / Click
        </div>
      </div>
    );
  }

  const current = genericSlides[Math.min(idx, genericSlides.length - 1)];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${songName} Cutscene`}
      onClick={advance}
      className={`fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-b ${current.backdropClass} p-4 sm:p-8 select-none cursor-pointer overflow-hidden`}
    >
      {current.backdropImg && (
        <img
          src={current.backdropImg}
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
          style={{ imageRendering: 'pixelated' }}
        />
      )}

      {current.effect === 'transform' && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,42,109,0.55),transparent_65%)]" />
      )}
      {current.effect === 'demon-flash' && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,0,50,0.45),transparent_60%)]" />
      )}
      {current.effect === 'gunshot' && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_60%_40%,rgba(250,204,21,0.35),transparent_55%)]" />
      )}

      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 rounded-lg bg-[#0e0b16]/85 border border-white/15 px-3 py-1.5 text-xs font-bold text-white">
          <Sparkles className="w-3.5 h-3.5 text-[#f9cf51]" />
          <span>{current.badge || `🎬 ${songName} Cutscene`}</span>
          {variation !== 'default' && (
            <span className="text-[#b7d855] uppercase">· {variation}</span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleFinish();
          }}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#161224]/90 border border-white/20 px-4 py-2 text-xs font-extrabold text-white hover:bg-[#ff2a6d] transition-colors cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>Skip Cutscene</span>
        </button>
      </div>

      <div className="relative z-10 flex-1 flex items-end justify-center max-w-4xl w-full mx-auto px-2 pb-4 gap-4">
        {current.effect === 'demon-flash' && (
          <div className="rounded-2xl border-2 border-[#ff2a6d] bg-[#21070d]/85 px-6 py-4 shadow-[0_0_35px_rgba(255,42,109,0.55)]">
            <div className="text-4xl mb-1 text-center">😈💙</div>
            <div className="font-display text-lg font-extrabold text-[#ff7aa3]">
              BF HOLDING GF · DEMON EYES FLASH
            </div>
          </div>
        )}
        {current.effect === 'gunshot' && (
          <div className="rounded-2xl border-2 border-[#b7d855] bg-[#18210b]/85 px-6 py-4 shadow-[0_0_35px_rgba(183,216,85,0.45)]">
            <div className="text-4xl mb-1 text-center">🔫🎯💥</div>
            <div className="font-display text-lg font-extrabold text-[#d9f99d]">
              PICO SNIPES THE TANKMEN!
            </div>
          </div>
        )}
        {current.effect === 'spraycan' && (
          <div className="rounded-2xl border-2 border-[#f9cf51] bg-[#261a0c]/85 px-6 py-4 shadow-[0_0_35px_rgba(249,207,81,0.45)]">
            <div className="text-4xl mb-1 text-center">🧯🔥🔫</div>
            <div className="font-display text-lg font-extrabold text-[#fde047]">
              HIT SPRAYCAN NOTES TO BLAST THEM!
            </div>
          </div>
        )}
      </div>

      <div className="relative z-10 w-full max-w-4xl mx-auto rounded-2xl bg-[#120d1d]/95 border-2 border-white/25 p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4" style={{ color: current.speakerColor }} />
            <span
              className="font-display text-sm sm:text-base font-extrabold"
              style={{ color: current.speakerColor }}
            >
              {current.speaker}
            </span>
          </div>
          <span className="text-[11px] font-mono-num text-slate-400">
            {idx + 1} / {totalSlides}
          </span>
        </div>

        <p className="text-base sm:text-xl font-semibold text-white leading-relaxed">
          {current.text}
        </p>

        <div className="mt-3 text-right text-xs font-bold text-[#31b0d1]">
          {idx + 1 < totalSlides
            ? 'Click or Press Enter to Continue ▶'
            : 'Click or Press Enter to Start Song! 🎤'}
        </div>
      </div>
    </div>
  );
}
