import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  BEAT_BATTLE_BF_SKINS,
  BEAT_BATTLE_EMOTES,
  BEAT_BATTLE_ENTRANCES,
  BEAT_BATTLE_FONTS,
  BEAT_BATTLE_GF_SKINS,
  createDefaultCustomization,
  type BeatBattleEntrance,
  type BeatBattleTeam,
  type CustomSpriteSheetData,
  type MultiplayerRoom,
  type PlayerCustomization,
  type PublicRoomSummary,
} from '../engine/multiplayerTypes';
import { SONGS_CATALOG } from '../engine/songsCatalog';
import type { DifficultyId, KeyCount } from '../engine/types';

interface MultiplayerModalProps {
  wsStatus: 'disconnected' | 'connecting' | 'connected';
  myPlayerId: string | null;
  room: MultiplayerRoom | null;
  roomsList: PublicRoomSummary[];
  errorMsg: string | null;
  profile: PlayerCustomization;
  onChangeProfile: (next: PlayerCustomization) => void;
  onRefreshRooms: () => void;
  onCreateRoom: (opts: {
    roomName: string;
    roomMode: '1v1' | 'groups';
    songId: string;
    difficulty: DifficultyId;
    variation: string;
    keyCount: KeyCount;
  }) => void;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onSetRoomSong: (
    songId: string,
    difficulty: DifficultyId,
    variation: string,
    keyCount: KeyCount
  ) => void;
  onToggleReady: (ready: boolean) => void;
  onStartMatch: () => void;
  onSendEmote: (emoteId: number) => void;
  onRematch: () => void;
  onClose: () => void;
}

const PROFILE_STORAGE_KEY = 'fnf_ai_beat_battle_profile_v1';

export function loadSavedBeatBattleProfile(): PlayerCustomization {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultCustomization();
    const parsed = JSON.parse(raw) as Partial<PlayerCustomization>;
    return { ...createDefaultCustomization(), ...parsed, customBf: null, customGf: null };
  } catch {
    return createDefaultCustomization();
  }
}

export function saveBeatBattleProfile(p: PlayerCustomization): void {
  try {
    const light: PlayerCustomization = { ...p, customBf: null, customGf: null };
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(light));
  } catch {
    // ignore quota
  }
}

async function readSpriteSheetFiles(
  pngFile: File,
  xmlFile: File,
  label: string
): Promise<CustomSpriteSheetData> {
  const pngDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read PNG'));
    reader.readAsDataURL(pngFile);
  });
  const xmlText = await xmlFile.text();
  if (!xmlText.includes('<SubTexture')) {
    throw new Error('XML does not appear to be a valid Sparrow v2 Atlas (<SubTexture>).');
  }
  return { pngDataUrl, xmlText, label };
}

export function MultiplayerModal({
  wsStatus,
  myPlayerId,
  room,
  roomsList,
  errorMsg,
  profile,
  onChangeProfile,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onSetRoomSong,
  onToggleReady,
  onStartMatch,
  onSendEmote,
  onRematch,
  onClose,
}: MultiplayerModalProps) {
  const [roomNameInput, setRoomNameInput] = useState(`${profile.name}'s Arena`);
  const [roomModeInput, setRoomModeInput] = useState<'1v1' | 'groups'>('1v1');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [pickedSongId, setPickedSongId] = useState('bopeebo');
  const [pickedDiff, setPickedDiff] = useState<DifficultyId>('normal');
  const [pickedKeys, setPickedKeys] = useState<KeyCount>(4);
  const [copiedCode, setCopiedCode] = useState(false);

  const [bfPngFile, setBfPngFile] = useState<File | null>(null);
  const [bfXmlFile, setBfXmlFile] = useState<File | null>(null);
  const [gfPngFile, setGfPngFile] = useState<File | null>(null);
  const [gfXmlFile, setGfXmlFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState(3);

  const meInRoom = room?.players.find((p) => p.playerId === myPlayerId) || null;
  const isHost = Boolean(meInRoom?.isHost);

  useEffect(() => {
    if (room?.status !== 'countdown' || !room.countdownEndsAt) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil(((room.countdownEndsAt || Date.now()) - Date.now()) / 1000));
      setCountdownSec(rem);
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [room?.countdownEndsAt, room?.status]);

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.roomId).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1500);
  };

  const applyCustomSheet = async (slot: 'bf' | 'gf') => {
    setUploadError(null);
    try {
      if (slot === 'bf') {
        if (!bfPngFile || !bfXmlFile) {
          setUploadError('Choose BOTH a BF spritesheet .png and .xml file.');
          return;
        }
        const sheet = await readSpriteSheetFiles(bfPngFile, bfXmlFile, bfPngFile.name);
        onChangeProfile({ ...profile, bfSkinId: 'custom', customBf: sheet });
      } else {
        if (!gfPngFile || !gfXmlFile) {
          setUploadError('Choose BOTH a GF spritesheet .png and .xml file.');
          return;
        }
        const sheet = await readSpriteSheetFiles(gfPngFile, gfXmlFile, gfPngFile.name);
        onChangeProfile({ ...profile, gfSkinId: 'custom', customGf: sheet });
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse custom spritesheet.');
    }
  };

  const playableCatalog = SONGS_CATALOG.filter((s) => s.id !== 'sonibuild36');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Beat Battle Real-Time Multiplayer"
      data-testid="multiplayer-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4"
    >
      <div className="w-full max-w-5xl max-h-[94vh] overflow-hidden flex flex-col rounded-2xl bg-[#161224] border border-white/15 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#120e1e]">
          <div className="flex items-center gap-3">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 19L19 5M19 5H14M19 5V10" stroke="#ff2a6d" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M19 19L5 5M5 5H10M5 5V10" stroke="#31b0d1" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight flex items-center gap-2">
                <span>⚔️ Beat Battle Multiplayer</span>
                <span className="rounded-md bg-[#ff2a6d]/20 border border-[#ff2a6d]/50 px-2 py-0.5 text-[10px] font-mono-num uppercase text-[#ff82ac]">
                  0 Bots · MS Precision Scoring
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Lower ms timing = more points! Customize fonts, colors, crews, entrances, emotes &amp; BF/GF spritesheets
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                wsStatus === 'connected'
                  ? 'bg-[#0e2720] border-[#28d07d]/50 text-[#6ee7b7]'
                  : 'bg-[#2c1a12] border-[#f9cf51]/50 text-[#fde047]'
              }`}
            >
              {wsStatus === 'connected' ? '🟢 Live Arena' : '🟡 Connecting...'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Beat Battle"
              className="w-9 h-9 rounded-lg bg-[#221c36] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {(errorMsg || uploadError) && (
          <div className="px-5 pt-3">
            <div className="rounded-xl bg-[#2c1221] border border-[#ff2a6d]/60 px-3.5 py-2 text-xs text-[#ffb3c9] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{uploadError || errorMsg}</span>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Skins, Custom Name Font/Color, Entrances */}
          <div className="lg:col-span-5 rounded-2xl bg-[#110d1c] border border-white/10 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-white inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#f9cf51]" />
                <span>🎨 Fighter Studio</span>
              </h3>
              <span
                className="px-2.5 py-1 rounded-lg bg-[#090710] border border-white/10 text-xs font-extrabold truncate max-w-[175px]"
                style={{ color: profile.nameColor, fontFamily: profile.nameFont }}
              >
                {profile.groupTag ? `[${profile.groupTag}] ` : ''}
                {profile.name}
              </span>
            </div>

            {/* Custom Name, Color & Any Font */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">Display Name</span>
                <input
                  type="text"
                  maxLength={28}
                  data-testid="bb-name-input"
                  value={profile.name}
                  onChange={(e) => onChangeProfile({ ...profile, name: e.target.value })}
                  className="w-full rounded-lg bg-[#090710] border border-white/15 px-3 py-1.5 text-white"
                />
              </label>

              <div className="flex gap-2">
                <label className="flex-1 space-y-1">
                  <span className="text-slate-400 font-bold">Crew / Group</span>
                  <input
                    type="text"
                    maxLength={12}
                    placeholder="FUNKIN"
                    value={profile.groupTag}
                    onChange={(e) => onChangeProfile({ ...profile, groupTag: e.target.value.toUpperCase() })}
                    className="w-full rounded-lg bg-[#090710] border border-white/15 px-2.5 py-1.5 text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400 font-bold">Color</span>
                  <input
                    type="color"
                    data-testid="bb-color-input"
                    value={profile.nameColor}
                    onChange={(e) => onChangeProfile({ ...profile, nameColor: e.target.value })}
                    className="w-10 h-8 rounded-lg bg-[#090710] border border-white/15 p-0.5 cursor-pointer block"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">Preset Font</span>
                <select
                  value={BEAT_BATTLE_FONTS.includes(profile.nameFont) ? profile.nameFont : 'custom'}
                  onChange={(e) => {
                    if (e.target.value !== 'custom') {
                      onChangeProfile({ ...profile, nameFont: e.target.value });
                    }
                  }}
                  className="w-full rounded-lg bg-[#090710] border border-white/15 px-2.5 py-1.5 text-white"
                >
                  {BEAT_BATTLE_FONTS.map((f) => (
                    <option key={f} value={f}>
                      {f.split(',')[0]}
                    </option>
                  ))}
                  <option value="custom">Custom CSS Font</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400 font-bold">Any Font Family</span>
                <input
                  type="text"
                  maxLength={64}
                  data-testid="bb-font-input"
                  value={profile.nameFont}
                  onChange={(e) => onChangeProfile({ ...profile, nameFont: e.target.value })}
                  placeholder="e.g. Papyrus, fantasy"
                  className="w-full rounded-lg bg-[#090710] border border-white/15 px-2.5 py-1.5 text-white"
                />
              </label>
            </div>

            {/* Entrance & Team */}
            <div className="space-y-1.5 text-xs">
              <span className="text-slate-400 font-bold block">🌠 Entrance Effect</span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {BEAT_BATTLE_ENTRANCES.map((ent) => {
                  const active = profile.entrance === ent.id;
                  return (
                    <button
                      key={ent.id}
                      type="button"
                      onClick={() => onChangeProfile({ ...profile, entrance: ent.id as BeatBattleEntrance })}
                      title={ent.desc}
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#ff2a6d]/25 border-[#ff2a6d] text-white'
                          : 'bg-[#090710] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div>{ent.emoji}</div>
                      <div className="truncate text-[10px]">{ent.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Groups Team Toggle */}
            <div className="space-y-1 text-xs">
              <span className="text-slate-400 font-bold block">👥 Team (for Groups Battles)</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['solo', 'alpha', 'omega'] as BeatBattleTeam[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChangeProfile({ ...profile, team: t })}
                    className={`rounded-lg py-1.5 text-xs font-bold capitalize border cursor-pointer ${
                      profile.team === t
                        ? t === 'alpha'
                          ? 'bg-[#31b0d1]/25 border-[#31b0d1] text-white'
                          : t === 'omega'
                            ? 'bg-[#ff2a6d]/25 border-[#ff2a6d] text-white'
                            : 'bg-[#a855f7]/25 border-[#a855f7] text-white'
                        : 'bg-[#090710] border-white/10 text-slate-400'
                    }`}
                  >
                    {t === 'alpha' ? '🔵 Alpha' : t === 'omega' ? '🔴 Omega' : '⚔️ Solo'}
                  </button>
                ))}
              </div>
            </div>

            {/* BF Skin + Custom Spritesheet */}
            <div className="rounded-xl bg-[#0b0914] border border-white/10 p-3 space-y-2 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#31b0d1]">🎤 BF Skin (Player)</span>
                <select
                  data-testid="bb-bf-skin"
                  value={profile.bfSkinId}
                  onChange={(e) => onChangeProfile({ ...profile, bfSkinId: e.target.value })}
                  className="w-full rounded-lg bg-[#161224] border border-white/15 px-2.5 py-1.5 text-white"
                >
                  {BEAT_BATTLE_BF_SKINS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                  <option value="custom">📁 Custom Uploaded Spritesheet</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="rounded-lg bg-[#161224] border border-dashed border-white/20 px-2 py-1.5 cursor-pointer text-[10px] text-slate-300 truncate">
                  PNG: {bfPngFile?.name || (profile.customBf ? 'Loaded' : 'Upload .png')}
                  <input
                    type="file"
                    accept="image/png"
                    className="hidden"
                    onChange={(e) => setBfPngFile(e.target.files?.[0] || null)}
                  />
                </label>
                <label className="rounded-lg bg-[#161224] border border-dashed border-white/20 px-2 py-1.5 cursor-pointer text-[10px] text-slate-300 truncate">
                  XML: {bfXmlFile?.name || (profile.customBf ? 'Loaded' : 'Upload .xml')}
                  <input
                    type="file"
                    accept=".xml,text/xml"
                    className="hidden"
                    onChange={(e) => setBfXmlFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => void applyCustomSheet('bf')}
                className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[#221c36] py-1.5 text-[11px] font-bold text-[#31b0d1] hover:bg-[#2c2445] cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Apply Custom BF Sheet</span>
              </button>
            </div>

            {/* GF Skin + Custom Spritesheet */}
            <div className="rounded-xl bg-[#0b0914] border border-white/10 p-3 space-y-2 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#ff2a6d]">💃 GF Skin (Speaker)</span>
                <select
                  data-testid="bb-gf-skin"
                  value={profile.gfSkinId}
                  onChange={(e) => onChangeProfile({ ...profile, gfSkinId: e.target.value })}
                  className="w-full rounded-lg bg-[#161224] border border-white/15 px-2.5 py-1.5 text-white"
                >
                  {BEAT_BATTLE_GF_SKINS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                  <option value="custom">📁 Custom Uploaded Spritesheet</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="rounded-lg bg-[#161224] border border-dashed border-white/20 px-2 py-1.5 cursor-pointer text-[10px] text-slate-300 truncate">
                  PNG: {gfPngFile?.name || (profile.customGf ? 'Loaded' : 'Upload .png')}
                  <input
                    type="file"
                    accept="image/png"
                    className="hidden"
                    onChange={(e) => setGfPngFile(e.target.files?.[0] || null)}
                  />
                </label>
                <label className="rounded-lg bg-[#161224] border border-dashed border-white/20 px-2 py-1.5 cursor-pointer text-[10px] text-slate-300 truncate">
                  XML: {gfXmlFile?.name || (profile.customGf ? 'Loaded' : 'Upload .xml')}
                  <input
                    type="file"
                    accept=".xml,text/xml"
                    className="hidden"
                    onChange={(e) => setGfXmlFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => void applyCustomSheet('gf')}
                className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[#221c36] py-1.5 text-[11px] font-bold text-[#ff7aa3] hover:bg-[#2c2445] cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Apply Custom GF Sheet</span>
              </button>
            </div>
          </div>

          {/* Right Column: Room Browser OR Active Lobby / Results */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {!room ? (
              <>
                {/* Create Room Card */}
                <div className="rounded-2xl bg-[#110d1c] border border-white/10 p-4 space-y-3">
                  <h3 className="font-display text-base font-extrabold text-white flex items-center gap-2">
                    <Swords className="w-4 h-4 text-[#ff2a6d]" />
                    <span>🏟️ Create Battle Room</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-400 font-bold">Room Name</span>
                      <input
                        type="text"
                        maxLength={40}
                        data-testid="bb-room-name-input"
                        value={roomNameInput}
                        onChange={(e) => setRoomNameInput(e.target.value)}
                        className="w-full rounded-lg bg-[#090710] border border-white/15 px-3 py-2 text-white"
                      />
                    </label>

                    <div className="space-y-1">
                      <span className="text-slate-400 font-bold block">Format</span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRoomModeInput('1v1')}
                          className={`rounded-lg py-2 font-extrabold border cursor-pointer ${
                            roomModeInput === '1v1'
                              ? 'bg-[#ff2a6d]/25 border-[#ff2a6d] text-white'
                              : 'bg-[#090710] border-white/10 text-slate-400'
                          }`}
                        >
                          ⚔️ 1v1 Duel
                        </button>
                        <button
                          type="button"
                          onClick={() => setRoomModeInput('groups')}
                          className={`rounded-lg py-2 font-extrabold border cursor-pointer ${
                            roomModeInput === 'groups'
                              ? 'bg-[#31b0d1]/25 border-[#31b0d1] text-white'
                              : 'bg-[#090710] border-white/10 text-slate-400'
                          }`}
                        >
                          👥 Groups (8P)
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1 col-span-1">
                      <span className="text-slate-400 font-bold">Song</span>
                      <select
                        value={pickedSongId}
                        onChange={(e) => setPickedSongId(e.target.value)}
                        className="w-full rounded-lg bg-[#090710] border border-white/15 px-2 py-2 text-white"
                      >
                        {playableCatalog.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400 font-bold">Difficulty</span>
                      <select
                        value={pickedDiff}
                        onChange={(e) => setPickedDiff(e.target.value as DifficultyId)}
                        className="w-full rounded-lg bg-[#090710] border border-white/15 px-2 py-2 text-white capitalize"
                      >
                        {(['easy', 'normal', 'hard', 'erect', 'nightmare'] as DifficultyId[]).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400 font-bold">Keys</span>
                      <select
                        value={pickedKeys}
                        onChange={(e) => setPickedKeys(Number(e.target.value))}
                        className="w-full rounded-lg bg-[#090710] border border-white/15 px-2 py-2 text-white"
                      >
                        {[4, 5, 6, 7, 8, 9].map((k) => (
                          <option key={k} value={k}>
                            {k}K
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <button
                    type="button"
                    data-testid="bb-create-room-btn"
                    onClick={() =>
                      onCreateRoom({
                        roomName: roomNameInput,
                        roomMode: roomModeInput,
                        songId: pickedSongId,
                        difficulty: pickedDiff,
                        variation: 'default',
                        keyCount: pickedKeys,
                      })
                    }
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff2a6d] py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_#9e0b3a] hover:bg-[#ff427e] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Beat Battle Room</span>
                  </button>
                </div>

                {/* Join Code + Open Rooms List */}
                <div className="rounded-2xl bg-[#110d1c] border border-white/10 p-4 space-y-3 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-extrabold text-white inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#31b0d1]" />
                      <span>🌐 Open Arenas ({roomsList.length})</span>
                    </h3>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={8}
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="ROOM CODE"
                        className="w-28 rounded-lg bg-[#090710] border border-white/15 px-2.5 py-1.5 text-xs font-mono-num text-white uppercase"
                      />
                      <button
                        type="button"
                        disabled={!joinCodeInput.trim()}
                        onClick={() => onJoinRoom(joinCodeInput.trim())}
                        className="rounded-lg bg-[#31b0d1] px-3 py-1.5 text-xs font-extrabold text-[#0b0914] disabled:opacity-50 cursor-pointer"
                      >
                        Join
                      </button>
                      <button
                        type="button"
                        onClick={onRefreshRooms}
                        className="rounded-lg bg-[#211b34] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                        title="Refresh rooms"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {roomsList.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400">
                      No active rooms yet. Create one above and share your 6-character code — <strong className="text-white">zero bots allowed</strong>!
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {roomsList.map((r) => (
                        <div
                          key={r.roomId}
                          className="rounded-xl bg-[#181228] border border-white/10 p-3 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="font-bold text-sm text-white">
                              {r.roomName}{' '}
                              <span className="font-mono-num text-xs text-[#f9cf51]">[{r.roomId}]</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Host: {r.hostName} · {r.songId} ({r.difficulty} · {r.keyCount}K) ·{' '}
                              {r.roomMode === 'groups' ? '👥 Groups' : '⚔️ 1v1'} ·{' '}
                              <span className="text-[#31b0d1] font-bold">
                                {r.playerCount}/{r.maxPlayers} players
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={r.status !== 'lobby' || r.playerCount >= r.maxPlayers}
                            onClick={() => onJoinRoom(r.roomId)}
                            className="rounded-lg bg-[#31b0d1] px-3.5 py-1.5 text-xs font-extrabold text-[#0b0914] disabled:opacity-40 cursor-pointer"
                          >
                            {r.status === 'lobby' ? 'Join' : r.status}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Active Room Lobby / Countdown / Results Podium */
              <div className="rounded-2xl bg-[#110d1c] border border-white/10 p-4 space-y-4 flex-1 flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-lg font-extrabold text-white">
                        {room.roomName}
                      </h3>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        data-testid="bb-room-code-badge"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#221c36] border border-[#f9cf51]/40 px-2.5 py-1 text-xs font-mono-num font-extrabold text-[#f9cf51] cursor-pointer"
                      >
                        <span>{room.roomId}</span>
                        {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {room.roomMode === 'groups' ? '👥 Group Arena' : '⚔️ 1v1 Arena'} · Zero Bots · Lower MS = Higher Points!
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2a1420] px-3 py-1.5 text-xs font-bold text-[#ff7aa3] hover:text-white cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Leave</span>
                  </button>
                </div>

                {/* Song Config Row */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-400 font-bold">Battle Track</span>
                    <select
                      disabled={!isHost || room.status !== 'lobby'}
                      value={room.songId}
                      onChange={(e) => onSetRoomSong(e.target.value, room.difficulty, room.variation, room.keyCount)}
                      className="w-full rounded-lg bg-[#090710] border border-white/15 px-2.5 py-1.5 text-white disabled:opacity-70"
                    >
                      {playableCatalog.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400 font-bold">Difficulty</span>
                    <select
                      disabled={!isHost || room.status !== 'lobby'}
                      value={room.difficulty}
                      onChange={(e) => onSetRoomSong(room.songId, e.target.value as DifficultyId, room.variation, room.keyCount)}
                      className="w-full rounded-lg bg-[#090710] border border-white/15 px-2.5 py-1.5 text-white capitalize disabled:opacity-70"
                    >
                      {(['easy', 'normal', 'hard', 'erect', 'nightmare'] as DifficultyId[]).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400 font-bold">Key Mode</span>
                    <select
                      disabled={!isHost || room.status !== 'lobby'}
                      value={room.keyCount}
                      onChange={(e) => onSetRoomSong(room.songId, room.difficulty, room.variation, Number(e.target.value))}
                      className="w-full rounded-lg bg-[#090710] border border-white/15 px-2.5 py-1.5 text-white disabled:opacity-70"
                    >
                      {[4, 5, 6, 7, 8, 9].map((k) => (
                        <option key={k} value={k}>
                          {k}K
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Countdown Banner */}
                {room.status === 'countdown' && (
                  <div className="rounded-xl bg-[#ff2a6d]/20 border-2 border-[#ff2a6d] p-4 text-center">
                    <div className="font-display text-2xl font-extrabold text-white">
                      🚀 Match Starting in {countdownSec}...
                    </div>
                  </div>
                )}

                {/* Results Winner Podium */}
                {room.status === 'results' && (
                  <div className="rounded-xl bg-gradient-to-r from-[#2e1d4a] to-[#1a2c42] border border-[#f9cf51]/50 p-4 space-y-2">
                    <div className="font-display text-lg font-extrabold text-[#f9cf51] flex items-center gap-2">
                      <Trophy className="w-5 h-5" />
                      <span>🏆 {room.winReason || 'Battle Complete!'}</span>
                    </div>
                    <div className="space-y-1.5">
                      {[...room.players]
                        .sort((a, b) => b.score - a.score || a.avgMs - b.avgMs)
                        .map((pl, idx) => (
                          <div
                            key={pl.playerId}
                            className="flex items-center justify-between rounded-lg bg-black/40 px-3 py-1.5 text-xs"
                          >
                            <span className="font-bold" style={{ color: pl.profile.nameColor, fontFamily: pl.profile.nameFont }}>
                              #{idx + 1} {pl.profile.name}
                            </span>
                            <span className="font-mono-num text-slate-200">
                              {pl.score.toLocaleString()} pts · Avg {pl.avgMs}ms · {pl.accuracy.toFixed(1)}% · Miss {pl.misses}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Connected Human Players List */}
                <div className="space-y-2 flex-1">
                  <div className="text-xs font-bold text-slate-400 flex items-center justify-between">
                    <span>👥 Fighters Connected ({room.players.length})</span>
                    {room.players.length < 2 && (
                      <span className="text-[#f9cf51]">Waiting for opponent to join with code {room.roomId}...</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {room.players.map((pl) => {
                      const activeEm =
                        pl.activeEmote && pl.emoteAt && Date.now() - pl.emoteAt < 3000
                          ? BEAT_BATTLE_EMOTES.find((em) => em.id === pl.activeEmote)
                          : null;
                      return (
                        <div
                          key={pl.playerId}
                          className={`rounded-xl bg-[#181228] border p-3 space-y-1.5 ${
                            pl.playerId === myPlayerId ? 'border-[#31b0d1]/70' : 'border-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {pl.isHost && <Crown className="w-3.5 h-3.5 text-[#f9cf51] shrink-0" />}
                              <span
                                className="font-extrabold text-sm truncate"
                                style={{ color: pl.profile.nameColor, fontFamily: pl.profile.nameFont }}
                              >
                                {pl.profile.groupTag ? `[${pl.profile.groupTag}] ` : ''}
                                {pl.profile.name}
                              </span>
                            </div>

                            {activeEm ? (
                              <span className="rounded-md bg-black/50 px-2 py-0.5 text-xs font-bold text-white">
                                {activeEm.emoji} {activeEm.label}
                              </span>
                            ) : (
                              <span
                                className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${
                                  pl.ready ? 'bg-[#0e2720] text-[#6ee7b7]' : 'bg-[#2a223b] text-slate-400'
                                }`}
                              >
                                {pl.isHost ? 'HOST' : pl.ready ? 'READY ✅' : 'WAITING'}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-300">
                            <span className="px-1.5 py-0.5 rounded bg-black/40">🎤 {pl.profile.bfSkinId}</span>
                            <span className="px-1.5 py-0.5 rounded bg-black/40">💃 {pl.profile.gfSkinId}</span>
                            <span className="px-1.5 py-0.5 rounded bg-black/40">🌠 {pl.profile.entrance}</span>
                            {room.roomMode === 'groups' && (
                              <span className="px-1.5 py-0.5 rounded bg-black/40 uppercase">Team {pl.profile.team}</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Lobby Emotes Strip */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">Emotes:</span>
                  {BEAT_BATTLE_EMOTES.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => onSendEmote(em.id)}
                      className="rounded-lg bg-[#201933] hover:bg-[#2c2345] px-2.5 py-1 text-xs font-bold text-white border border-white/10 cursor-pointer"
                    >
                      {em.emoji} {em.label}
                    </button>
                  ))}
                </div>

                {/* Match Controls */}
                <div className="flex flex-wrap gap-2.5 pt-1">
                  {room.status === 'results' && isHost ? (
                    <button
                      type="button"
                      onClick={onRematch}
                      className="flex-1 min-h-[44px] rounded-xl bg-[#31b0d1] py-2.5 text-sm font-extrabold text-[#0b0914] cursor-pointer"
                    >
                      🔄 Back to Lobby (Rematch)
                    </button>
                  ) : (
                    <>
                      {!isHost && (
                        <button
                          type="button"
                          onClick={() => onToggleReady(!meInRoom?.ready)}
                          className={`flex-1 min-h-[44px] rounded-xl py-2.5 text-sm font-extrabold cursor-pointer ${
                            meInRoom?.ready
                              ? 'bg-[#28d07d] text-[#0b0914]'
                              : 'bg-[#211b34] text-white border border-white/15'
                          }`}
                        >
                          {meInRoom?.ready ? '✅ Ready!' : 'Mark Ready'}
                        </button>
                      )}
                      {isHost && (
                        <button
                          type="button"
                          onClick={onStartMatch}
                          disabled={room.players.length < 2 || room.status !== 'lobby'}
                          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff2a6d] py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_#9e0b3a] disabled:opacity-45 cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>
                            {room.players.length < 2
                              ? 'Need 2 Real Players to Start'
                              : '⚔️ Start Beat Battle!'}
                          </span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
