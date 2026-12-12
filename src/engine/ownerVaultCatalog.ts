export const OWNER_VAULT_EMAIL = 'pereirajosepereira0425@gmail.com';

export function isOwnerVaultUser(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_VAULT_EMAIL;
}

export type VaultAspectFormat = 'youtube' | 'tiktok';
export type VaultClipPresetId = 'drop' | 'jumpscare' | 'full';

export interface PreRecordedVaultItem {
  id: string;
  filename: string;
  format: VaultAspectFormat;
  clipId: VaultClipPresetId;
  clipLabel: string;
  qualityLabel: string;
  badge: string;
  width: number;
  height: number;
  fps: number;
  startSec: number;
  endSec: number;
  crf: number;
  description: string;
}

export interface PreRecordedVaultStatusItem extends PreRecordedVaultItem {
  sizeBytes: number;
  durationSec: number;
  available: boolean;
}

/**
 * Strict static allowlist of pre-recorded Botplay vs SoniBuild36 Your Mix (5,252-Digit Keys) MP4 files.
 * Actual MP4 binaries live in `/private-vault/` (outside `public/` and `dist/`) and are streamed
 * exclusively after server-side Firebase ID token verification for OWNER_VAULT_EMAIL.
 */
export const PRE_RECORDED_VAULT_ITEMS: ReadonlyArray<PreRecordedVaultItem> = [
  // YouTube / Landscape (16:9)
  {
    id: 'yt-drop-4k120',
    filename: 'yourmix-5252d-yt-drop-4k-120fps.mp4',
    format: 'youtube',
    clipId: 'drop',
    clipLabel: '🔥 Drop (8s)',
    qualityLabel: '4K · 120fps',
    badge: '4K ULTRA',
    width: 3840,
    height: 2160,
    fps: 120,
    startSec: 8,
    endSec: 16,
    crf: 23,
    description: '0:08 → 0:16 · 3840×2160 @ 120 FPS · True 120fps H.264 + 256k AAC',
  },
  {
    id: 'yt-drop-4k60',
    filename: 'yourmix-5252d-yt-drop-4k-60fps.mp4',
    format: 'youtube',
    clipId: 'drop',
    clipLabel: '🔥 Drop (15s)',
    qualityLabel: '4K · 60fps',
    badge: '4K UHD',
    width: 3840,
    height: 2160,
    fps: 60,
    startSec: 8,
    endSec: 23,
    crf: 22,
    description: '0:08 → 0:23 · 3840×2160 @ 60 FPS · YouTube 4K60 H.264 + 256k AAC',
  },
  {
    id: 'yt-drop-1440p60',
    filename: 'yourmix-5252d-yt-drop-1440p-60fps.mp4',
    format: 'youtube',
    clipId: 'drop',
    clipLabel: '🔥 Drop (20s)',
    qualityLabel: '1440p · 60fps',
    badge: '2K QHD',
    width: 2560,
    height: 1440,
    fps: 60,
    startSec: 8,
    endSec: 28,
    crf: 21,
    description: '0:08 → 0:28 · 2560×1440 @ 60 FPS · Crisp 2K H.264 + 256k AAC',
  },
  {
    id: 'yt-drop-1080p240',
    filename: 'yourmix-5252d-yt-drop-1080p-240fps.mp4',
    format: 'youtube',
    clipId: 'drop',
    clipLabel: '🔥 Drop (10s)',
    qualityLabel: '1080p · 240fps',
    badge: '240 FPS',
    width: 1920,
    height: 1080,
    fps: 240,
    startSec: 8,
    endSec: 18,
    crf: 22,
    description: '0:08 → 0:18 · 1920×1080 @ 240 FPS · True 240fps H.264 + 256k AAC',
  },
  {
    id: 'yt-drop-1080p120',
    filename: 'yourmix-5252d-yt-drop-1080p-120fps.mp4',
    format: 'youtube',
    clipId: 'drop',
    clipLabel: '🔥 Drop (20s)',
    qualityLabel: '1080p · 120fps',
    badge: '120 FPS',
    width: 1920,
    height: 1080,
    fps: 120,
    startSec: 8,
    endSec: 28,
    crf: 21,
    description: '0:08 → 0:28 · 1920×1080 @ 120 FPS · Silky 2× slow-mo ready H.264',
  },
  {
    id: 'yt-drop-1080p60',
    filename: 'yourmix-5252d-yt-drop-1080p-60fps.mp4',
    format: 'youtube',
    clipId: 'drop',
    clipLabel: '🔥 Drop (30s)',
    qualityLabel: '1080p · 60fps',
    badge: 'HD 60',
    width: 1920,
    height: 1080,
    fps: 60,
    startSec: 8,
    endSec: 38,
    crf: 20,
    description: '0:08 → 0:38 · 1920×1080 @ 60 FPS · Ready for instant YouTube upload',
  },
  {
    id: 'yt-jumpscare-1080p60',
    filename: 'yourmix-5252d-yt-jumpscare-1080p-60fps.mp4',
    format: 'youtube',
    clipId: 'jumpscare',
    clipLabel: '👁️ Jumpscare (20s)',
    qualityLabel: '1080p · 60fps',
    badge: 'EYE RIG',
    width: 1920,
    height: 1080,
    fps: 60,
    startSec: 58,
    endSec: 78,
    crf: 20,
    description: '0:58 → 1:18 · Features 50 FPS Eye Jumpscare + screamer SFX at 1:06.45',
  },

  // TikTok / YouTube Shorts (9:16 Vertical)
  {
    id: 'tt-drop-1080p120',
    filename: 'yourmix-5252d-tt-drop-1080p-120fps.mp4',
    format: 'tiktok',
    clipId: 'drop',
    clipLabel: '🔥 Drop (15s)',
    qualityLabel: '1080×1920 · 120fps',
    badge: '120 FPS',
    width: 1080,
    height: 1920,
    fps: 120,
    startSec: 8,
    endSec: 23,
    crf: 22,
    description: '0:08 → 0:23 · Vertical 9:16 @ 120 FPS · Ultra-smooth edit master',
  },
  {
    id: 'tt-drop-1080p60',
    filename: 'yourmix-5252d-tt-drop-1080p-60fps.mp4',
    format: 'tiktok',
    clipId: 'drop',
    clipLabel: '🔥 Drop (30s)',
    qualityLabel: '1080×1920 · 60fps',
    badge: 'TIKTOK',
    width: 1080,
    height: 1920,
    fps: 60,
    startSec: 8,
    endSec: 38,
    crf: 21,
    description: '0:08 → 0:38 · Vertical 9:16 @ 60 FPS · Ready for TikTok / Shorts / Reels',
  },
  {
    id: 'tt-jumpscare-1080p60',
    filename: 'yourmix-5252d-tt-jumpscare-1080p-60fps.mp4',
    format: 'tiktok',
    clipId: 'jumpscare',
    clipLabel: '👁️ Jumpscare (20s)',
    qualityLabel: '1080×1920 · 60fps',
    badge: 'EYE RIG',
    width: 1080,
    height: 1920,
    fps: 60,
    startSec: 58,
    endSec: 78,
    crf: 21,
    description: '0:58 → 1:18 · Vertical 9:16 featuring 50 FPS Eye Jumpscare + SFX',
  },
];

export function findPreRecordedVaultItem(id: string): PreRecordedVaultItem | undefined {
  return PRE_RECORDED_VAULT_ITEMS.find((item) => item.id === id);
}

export function formatFileSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2)} MB`;
}
