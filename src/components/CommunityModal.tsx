import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  Heart,
  LogIn,
  LogOut,
  Music2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteCommunityItem,
  fetchCommunitySongById,
  fetchCommunitySongs,
  fetchCommunityWeeks,
  fetchUserLikedIds,
  incrementPlayCount,
  publishCommunitySong,
  publishCommunityWeek,
  toggleLikeCommunityItem,
} from '../engine/communityService';
import type { CommunitySong, CommunityWeek, ParsedChart } from '../engine/types';
import { signInWithGoogle, signOutUser, subscribeToAuth } from '../firebase';

interface CommunityModalProps {
  activeChart: ParsedChart | null;
  publishCandidate: ParsedChart | null;
  onClearPublishCandidate: () => void;
  onPlayCommunitySong: (song: CommunitySong) => void;
  onPlayCommunityWeek: (week: CommunityWeek, songs: CommunitySong[]) => void;
  onClose: () => void;
}

type CommunityTab = 'songs' | 'weeks' | 'publish';
type SortMode = 'newest' | 'liked' | 'played';

export function CommunityModal({
  activeChart,
  publishCandidate,
  onClearPublishCandidate,
  onPlayCommunitySong,
  onPlayCommunityWeek,
  onClose,
}: CommunityModalProps) {
  const [tab, setTab] = useState<CommunityTab>(publishCandidate ? 'publish' : 'songs');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchQuery, setSearchQuery] = useState('');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [songs, setSongs] = useState<CommunitySong[]>([]);
  const [weeks, setWeeks] = useState<CommunityWeek[]>([]);
  const [likedSet, setLikedSet] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sourceChart = publishCandidate || activeChart;
  const [songTitle, setSongTitle] = useState(sourceChart?.songName || 'My Custom Mix');
  const [songArtist, setSongArtist] = useState(sourceChart?.artist || 'Community Charter');
  const [songCharter, setSongCharter] = useState(sourceChart?.charter || 'Player');
  const [publishingSong, setPublishingSong] = useState(false);

  const [weekTitle, setWeekTitle] = useState('Custom Funkin Week');
  const [weekDesc, setWeekDesc] = useState('A curated multi-song community challenge!');
  const [weekColor, setWeekColor] = useState('#ff2a6d');
  const [selectedWeekSongIds, setSelectedWeekSongIds] = useState<string[]>([]);
  const [publishingWeek, setPublishingWeek] = useState(false);

  useEffect(() => {
    if (publishCandidate) {
      setTab('publish');
      setSongTitle(publishCandidate.songName || 'Custom Mix');
      setSongArtist(publishCandidate.artist || 'Community Artist');
      setSongCharter(publishCandidate.charter || user?.displayName || 'Creator');
    }
  }, [publishCandidate, user?.displayName]);

  useEffect(() => {
    return subscribeToAuth((st) => {
      setUser(st.user);
      setAuthReady(st.authReady);
    });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [fetchedSongs, fetchedWeeks, likes] = await Promise.all([
        fetchCommunitySongs(40),
        fetchCommunityWeeks(30),
        fetchUserLikedIds(),
      ]);
      setSongs(fetchedSongs);
      setWeeks(fetchedWeeks);
      setLikedSet(likes);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Failed to load Community Hub';
      if (raw.startsWith('{') && raw.includes('"error"')) {
        try {
          const parsed = JSON.parse(raw) as { error?: string };
          setErrorMsg(parsed.error || 'Could not load Community Hub right now.');
        } catch {
          setErrorMsg('Could not load Community Hub right now.');
        }
      } else {
        setErrorMsg(raw);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady) {
      void loadData();
    }
  }, [authReady, user?.uid, loadData]);

  const handleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? songs.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.artist.toLowerCase().includes(q) ||
            s.authorName.toLowerCase().includes(q) ||
            s.opponentId.toLowerCase().includes(q)
        )
      : [...songs];

    if (sortMode === 'liked') {
      list.sort((a, b) => b.likesCount - a.likesCount || b.createdAtMs - a.createdAtMs);
    } else if (sortMode === 'played') {
      list.sort((a, b) => b.playsCount - a.playsCount || b.createdAtMs - a.createdAtMs);
    } else {
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    return list;
  }, [songs, searchQuery, sortMode]);

  const filteredWeeks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? weeks.filter(
          (w) =>
            w.title.toLowerCase().includes(q) ||
            w.description.toLowerCase().includes(q) ||
            w.authorName.toLowerCase().includes(q)
        )
      : [...weeks];

    if (sortMode === 'liked') {
      list.sort((a, b) => b.likesCount - a.likesCount || b.createdAtMs - a.createdAtMs);
    } else if (sortMode === 'played') {
      list.sort((a, b) => b.playsCount - a.playsCount || b.createdAtMs - a.createdAtMs);
    } else {
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    return list;
  }, [weeks, searchQuery, sortMode]);

  const handleToggleLike = async (targetType: 'song' | 'week', id: string) => {
    if (!user) {
      setErrorMsg('Please sign in with Google to like community songs & weeks.');
      return;
    }
    setBusyId(`${targetType}:${id}`);
    setErrorMsg(null);
    try {
      const nowLiked = await toggleLikeCommunityItem(targetType, id);
      const key = `${targetType}:${id}`;
      setLikedSet((prev) => {
        const next = new Set(prev);
        if (nowLiked) next.add(key);
        else next.delete(key);
        return next;
      });
      const delta = nowLiked ? 1 : -1;
      if (targetType === 'song') {
        setSongs((prev) =>
          prev.map((s) => (s.id === id ? { ...s, likesCount: Math.max(0, s.likesCount + delta) } : s))
        );
      } else {
        setWeeks((prev) =>
          prev.map((w) => (w.id === id ? { ...w, likesCount: Math.max(0, w.likesCount + delta) } : w))
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to toggle like');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (targetType: 'song' | 'week', id: string) => {
    setBusyId(`del:${targetType}:${id}`);
    setErrorMsg(null);
    try {
      await deleteCommunityItem(targetType, id);
      if (targetType === 'song') {
        setSongs((prev) => prev.filter((s) => s.id !== id));
      } else {
        setWeeks((prev) => prev.filter((w) => w.id !== id));
      }
      setStatusMsg('Removed item from Community Hub.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete item');
    } finally {
      setBusyId(null);
    }
  };

  const handlePlaySong = (song: CommunitySong) => {
    void incrementPlayCount('song', song.id).catch(() => {});
    onPlayCommunitySong(song);
  };

  const handlePlayWeek = async (week: CommunityWeek) => {
    setBusyId(`week-play:${week.id}`);
    setErrorMsg(null);
    try {
      const byId = new Map(songs.map((s) => [s.id, s]));
      const resolved: CommunitySong[] = [];
      for (const sid of week.songIds) {
        const cached = byId.get(sid);
        if (cached) {
          resolved.push(cached);
        } else {
          const fetched = await fetchCommunitySongById(sid);
          if (fetched) resolved.push(fetched);
        }
      }
      if (resolved.length === 0) {
        setErrorMsg('None of the tracks in this week are available anymore.');
        return;
      }
      void incrementPlayCount('week', week.id).catch(() => {});
      onPlayCommunityWeek(week, resolved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load Community Week tracks');
    } finally {
      setBusyId(null);
    }
  };

  const handlePublishSong = async () => {
    if (!sourceChart) {
      setErrorMsg('Open a song in Song Maker or play a track first to publish it.');
      return;
    }
    setPublishingSong(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const newId = await publishCommunitySong(sourceChart, {
        title: songTitle,
        artist: songArtist,
        charter: songCharter,
      });
      onClearPublishCandidate();
      await loadData();
      setSelectedWeekSongIds((prev) => (prev.includes(newId) ? prev : [...prev, newId].slice(0, 8)));
      setStatusMsg(`🎉 Published "${songTitle}" to Community Hub!`);
      setTab('songs');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish song');
    } finally {
      setPublishingSong(false);
    }
  };

  const handlePublishWeek = async () => {
    const picked = songs.filter((s) => selectedWeekSongIds.includes(s.id)).slice(0, 8);
    if (picked.length === 0) {
      setErrorMsg('Select at least 1 community song below to include in your Week!');
      return;
    }
    setPublishingWeek(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await publishCommunityWeek({
        title: weekTitle,
        description: weekDesc,
        bannerColor: weekColor,
        songs: picked,
      });
      await loadData();
      setStatusMsg(`📅 Published Week "${weekTitle}" (${picked.length} tracks)!`);
      setSelectedWeekSongIds([]);
      setTab('weeks');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish week');
    } finally {
      setPublishingWeek(false);
    }
  };

  const toggleWeekSongPick = (songId: string) => {
    setSelectedWeekSongIds((prev) =>
      prev.includes(songId)
        ? prev.filter((id) => id !== songId)
        : prev.length >= 8
          ? prev
          : [...prev, songId]
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Community Songs and Weeks Hub"
      data-testid="community-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col rounded-2xl bg-[#161224] border border-white/15 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#120e1e]">
          <div className="flex items-center gap-2.5">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" stroke="#31b0d1" strokeWidth="2" />
              <path d="M3 12h18M12 2.5c2.8 2.6 4.2 5.8 4.2 9.5s-1.4 6.9-4.2 9.5M12 2.5c-2.8 2.6-4.2 5.8-4.2 9.5s1.4 6.9 4.2 9.5" stroke="#ff2a6d" strokeWidth="1.6" />
            </svg>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight">
                🌐 Community Hub
              </h2>
              <p className="text-[11px] text-slate-400">
                Play custom community charts, curated Weeks, or publish your own mix
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2 rounded-xl bg-[#1e1830] border border-white/10 px-3 py-1.5 text-xs">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    className="w-5 h-5 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span>🎤</span>
                )}
                <span className="font-bold text-white max-w-[120px] truncate">
                  {user.displayName || 'Creator'}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#31b0d1] px-3 py-2 text-xs font-extrabold text-[#0b0914] hover:bg-[#49c6e7] cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in with Google</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadData()}
              aria-label="Refresh Community"
              className="w-9 h-9 rounded-lg bg-[#221c36] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Community Hub"
              className="w-9 h-9 rounded-lg bg-[#221c36] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs + Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-white/10 bg-[#141022]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('songs')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'songs'
                  ? 'bg-[#ff2a6d] text-white'
                  : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>🎵 Songs ({songs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('weeks')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'weeks'
                  ? 'bg-[#31b0d1] text-[#0b0914]'
                  : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>📅 Weeks ({weeks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('publish')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'publish'
                  ? 'bg-[#f9cf51] text-[#0b0914]'
                  : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>✨ Publish Song / Week</span>
            </button>
          </div>

          {tab !== 'publish' && (
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, artist..."
                  className="rounded-lg bg-[#0e0b16] border border-white/10 pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#31b0d1]"
                />
              </div>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sort community creations"
                className="rounded-lg bg-[#0e0b16] border border-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-200 focus:outline-none"
              >
                <option value="newest">🆕 Newest</option>
                <option value="liked">❤️ Most Liked</option>
                <option value="played">🔥 Most Played</option>
              </select>
            </div>
          )}
        </div>

        {/* Alerts */}
        {(errorMsg || statusMsg) && (
          <div className="px-5 pt-3 space-y-2">
            {errorMsg && (
              <div className="rounded-xl bg-[#2c1221] border border-[#ff2a6d]/60 px-3.5 py-2 text-xs text-[#ffb3c9]">
                ⚠️ {errorMsg}
              </div>
            )}
            {statusMsg && (
              <div className="rounded-xl bg-[#0e2720] border border-[#28d07d]/60 px-3.5 py-2 text-xs text-[#a7f3d0]">
                {statusMsg}
              </div>
            )}
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'songs' && (
            <>
              {loading ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  ⏳ Loading community tracks...
                </div>
              ) : filteredSongs.length === 0 ? (
                <div className="rounded-2xl bg-[#110d1c] border border-white/10 p-8 text-center space-y-3">
                  <div className="text-3xl">🎵</div>
                  <div className="font-bold text-white">No community songs found yet</div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Build or customize a chart in Song Maker and hit Publish to share your first custom track with players worldwide!
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('publish')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#f9cf51] px-4 py-2 text-xs font-extrabold text-[#0b0914] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Publish First Track</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredSongs.map((song) => {
                    const liked = likedSet.has(`song:${song.id}`);
                    const isOwner = user?.uid === song.authorUid;
                    return (
                      <div
                        key={song.id}
                        className="rounded-xl bg-[#110d1c] border border-white/10 p-4 flex flex-col justify-between gap-3 hover:border-[#31b0d1]/40 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-display text-base font-extrabold text-white truncate">
                              {song.title}
                            </div>
                            <div className="text-xs text-slate-400 truncate mt-0.5">
                              by <span className="text-slate-200 font-semibold">{song.authorName}</span> · {song.artist}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] font-mono-num">
                              <span className="px-2 py-0.5 rounded bg-[#211b34] text-[#31b0d1] font-bold">
                                {song.keyCount}K
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#211b34] text-[#f9cf51] font-bold">
                                {Math.round(song.bpm)} BPM
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#211b34] text-slate-300 uppercase">
                                {song.difficulty}
                              </span>
                              <span className="text-slate-400">
                                {song.noteCount} notes · ▶ {song.playsCount}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handlePlaySong(song)}
                            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#ff2a6d] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#ff427e] cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Play</span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs">
                          <span className="text-[11px] text-slate-400">
                            VS <span className="text-slate-200 font-semibold">{song.opponentId}</span> · Stage {song.stageId}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === `song:${song.id}`}
                              onClick={() => void handleToggleLike('song', song.id)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition-colors cursor-pointer ${
                                liked
                                  ? 'bg-[#ff2a6d]/20 text-[#ff6b9b] border border-[#ff2a6d]/50'
                                  : 'bg-[#1d1730] text-slate-300 hover:text-white'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                              <span>{song.likesCount}</span>
                            </button>

                            {isOwner && (
                              <button
                                type="button"
                                disabled={busyId === `del:song:${song.id}`}
                                onClick={() => void handleDelete('song', song.id)}
                                className="rounded-lg bg-[#2a1420] p-1.5 text-[#ff7aa3] hover:text-white cursor-pointer"
                                title="Delete song"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'weeks' && (
            <>
              {loading ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  ⏳ Loading community weeks...
                </div>
              ) : filteredWeeks.length === 0 ? (
                <div className="rounded-2xl bg-[#110d1c] border border-white/10 p-8 text-center space-y-3">
                  <div className="text-3xl">📅</div>
                  <div className="font-bold text-white">No community weeks published yet</div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Combine 1 to 8 published community songs into a custom Week challenge with sequential Play & Recording support!
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('publish')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#31b0d1] px-4 py-2 text-xs font-extrabold text-[#0b0914] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Build a Week</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredWeeks.map((week) => {
                    const liked = likedSet.has(`week:${week.id}`);
                    const isOwner = user?.uid === week.authorUid;
                    return (
                      <div
                        key={week.id}
                        className="rounded-2xl bg-[#110d1c] border border-white/10 overflow-hidden"
                      >
                        <div
                          className="h-2 w-full"
                          style={{ backgroundColor: week.bannerColor || '#ff2a6d' }}
                        />
                        <div className="p-4 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="font-display text-lg font-extrabold text-white">
                                📅 {week.title}
                              </h3>
                              <p className="text-xs text-slate-300 mt-0.5">{week.description}</p>
                              <div className="text-[11px] text-slate-400 mt-1">
                                Curated by <span className="text-white font-semibold">{week.authorName}</span> · {week.songSummaries.length} tracks · ▶ {week.playsCount} plays
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busyId === `week:${week.id}`}
                                onClick={() => void handleToggleLike('week', week.id)}
                                className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                                  liked
                                    ? 'bg-[#ff2a6d]/20 text-[#ff6b9b] border border-[#ff2a6d]/50'
                                    : 'bg-[#1d1730] text-slate-300 hover:text-white'
                                }`}
                              >
                                <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                                <span>{week.likesCount}</span>
                              </button>

                              <button
                                type="button"
                                disabled={busyId === `week-play:${week.id}`}
                                onClick={() => void handlePlayWeek(week)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#31b0d1] px-4 py-2 text-xs font-extrabold text-[#0b0914] hover:bg-[#49c6e7] cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Play Week</span>
                              </button>

                              {isOwner && (
                                <button
                                  type="button"
                                  disabled={busyId === `del:week:${week.id}`}
                                  onClick={() => void handleDelete('week', week.id)}
                                  className="rounded-xl bg-[#2a1420] p-2 text-[#ff7aa3] hover:text-white cursor-pointer"
                                  title="Delete week"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {week.songSummaries.map((trk, idx) => (
                              <span
                                key={`${trk.id}-${idx}`}
                                className="rounded-lg bg-[#1c162d] border border-white/10 px-2.5 py-1 text-[11px] text-slate-200"
                              >
                                {idx + 1}. {trk.title} <span className="text-[#31b0d1] font-mono-num">({trk.keyCount}K · {Math.round(trk.bpm)})</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'publish' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Publish Song Card */}
              <div className="rounded-2xl bg-[#110d1c] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-extrabold text-white inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#f9cf51]" />
                    <span>🎵 Publish Song Chart</span>
                  </h3>
                  {sourceChart && (
                    <span className="text-[11px] font-mono-num text-[#31b0d1]">
                      {Math.min(4500, sourceChart.notes.length)} notes · {sourceChart.keyCount || 4}K
                    </span>
                  )}
                </div>

                {sourceChart ? (
                  <div className="space-y-2.5 text-xs">
                    <label className="block space-y-1">
                      <span className="text-slate-400 font-bold">Song Title</span>
                      <input
                        type="text"
                        maxLength={100}
                        value={songTitle}
                        onChange={(e) => setSongTitle(e.target.value)}
                        className="w-full rounded-lg bg-[#090710] border border-white/15 px-3 py-2 text-white"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-slate-400 font-bold">Artist</span>
                        <input
                          type="text"
                          maxLength={100}
                          value={songArtist}
                          onChange={(e) => setSongArtist(e.target.value)}
                          className="w-full rounded-lg bg-[#090710] border border-white/15 px-3 py-2 text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400 font-bold">Charter</span>
                        <input
                          type="text"
                          maxLength={100}
                          value={songCharter}
                          onChange={(e) => setSongCharter(e.target.value)}
                          className="w-full rounded-lg bg-[#090710] border border-white/15 px-3 py-2 text-white"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={publishingSong || !user}
                      onClick={() => void handlePublishSong()}
                      className="w-full min-h-[42px] rounded-xl bg-[#ff2a6d] py-2.5 text-xs font-extrabold text-white hover:bg-[#ff427e] disabled:opacity-50 cursor-pointer"
                    >
                      {!user
                        ? '🔒 Sign in with Google to Publish'
                        : publishingSong
                          ? '⏳ Publishing Song...'
                          : '🚀 Publish Song to Community'}
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4">
                    Load any song or open Song Maker first, then click Publish to upload your chart!
                  </p>
                )}
              </div>

              {/* Build Community Week Card */}
              <div className="rounded-2xl bg-[#110d1c] border border-white/10 p-4 space-y-3">
                <h3 className="font-display text-base font-extrabold text-white">
                  📅 Build &amp; Publish Week (1–8 Tracks)
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex gap-2">
                    <label className="flex-1 block space-y-1">
                      <span className="text-slate-400 font-bold">Week Name</span>
                      <input
                        type="text"
                        maxLength={100}
                        value={weekTitle}
                        onChange={(e) => setWeekTitle(e.target.value)}
                        className="w-full rounded-lg bg-[#090710] border border-white/15 px-3 py-2 text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-slate-400 font-bold">Color</span>
                      <input
                        type="color"
                        value={weekColor}
                        onChange={(e) => setWeekColor(e.target.value)}
                        className="w-11 h-9 rounded-lg bg-[#090710] border border-white/15 p-0.5 cursor-pointer"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Description</span>
                    <input
                      type="text"
                      maxLength={400}
                      value={weekDesc}
                      onChange={(e) => setWeekDesc(e.target.value)}
                      className="w-full rounded-lg bg-[#090710] border border-white/15 px-3 py-2 text-white"
                    />
                  </label>

                  <div className="space-y-1">
                    <span className="text-slate-400 font-bold">
                      Select Songs ({selectedWeekSongIds.length}/8 picked)
                    </span>
                    <div className="max-h-36 overflow-y-auto rounded-lg bg-[#090710] border border-white/10 p-2 space-y-1">
                      {songs.length === 0 ? (
                        <div className="text-slate-500 text-center py-3">
                          Publish a song first to include it in a Week!
                        </div>
                      ) : (
                        songs.map((s) => {
                          const checked = selectedWeekSongIds.includes(s.id);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => toggleWeekSongPick(s.id)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left cursor-pointer ${
                                checked ? 'bg-[#31b0d1]/20 text-white border border-[#31b0d1]/50' : 'text-slate-300 hover:bg-white/5'
                              }`}
                            >
                              <span className="truncate font-semibold">{s.title}</span>
                              <span className="text-[10px] font-mono-num text-[#31b0d1] shrink-0">
                                {s.keyCount}K · {Math.round(s.bpm)} BPM {checked ? '✅' : '+'}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={publishingWeek || !user || selectedWeekSongIds.length === 0}
                    onClick={() => void handlePublishWeek()}
                    className="w-full min-h-[42px] rounded-xl bg-[#31b0d1] py-2.5 text-xs font-extrabold text-[#0b0914] hover:bg-[#49c6e7] disabled:opacity-50 cursor-pointer"
                  >
                    {!user
                      ? '🔒 Sign in with Google to Publish Week'
                      : publishingWeek
                        ? '⏳ Publishing Week...'
                        : '📅 Publish Community Week'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
