import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  computeBeatBattleMsPoints,
  createDefaultCustomization,
  type MultiplayerPlayerState,
  type MultiplayerRoom,
  type PlayerCustomization,
  type PublicRoomSummary,
  type WsClientMessage,
  type WsServerMessage,
} from './src/engine/multiplayerTypes';
import {
  findPreRecordedVaultItem,
  isOwnerVaultUser,
  PRE_RECORDED_VAULT_ITEMS,
  type PreRecordedVaultStatusItem,
} from './src/engine/ownerVaultCatalog';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/FunkinCrew/funkin.assets/main';
const LOCAL_FNF_DIR = path.join(__dirname, 'public', 'fnf');
const CACHE_FNF_DIR = path.join(__dirname, '.fnf-cache');
const PRIVATE_VAULT_DIR = path.resolve(__dirname, 'private-vault');
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let firebaseProjectId = '';
try {
  const cfgRaw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { projectId?: string };
  firebaseProjectId = typeof cfg.projectId === 'string' ? cfg.projectId.trim() : '';
} catch {
  firebaseProjectId = '';
}

let cachedCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < cachedCerts.expiresAtMs) {
    return cachedCerts.certs;
  }
  const resp = await fetch(FIREBASE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Unable to fetch Firebase signing certs (${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
  cachedCerts = { certs, expiresAtMs: now + ttlSec * 1000 };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const json = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

async function verifyOwnerFirebaseBearer(
  authHeader: string | undefined
): Promise<{ ok: true; email: string } | { ok: false; status: 401 | 403; error: string }> {
  if (!firebaseProjectId) {
    return { ok: false, status: 403, error: 'Owner vault authentication is not configured.' };
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'Malformed authentication token.' };
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);
  if (!header || !payload || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return { ok: false, status: 401, error: 'Unsupported token header.' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${firebaseProjectId}`;
  if (
    payload.aud !== firebaseProjectId ||
    payload.iss !== expectedIssuer ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    return { ok: false, status: 401, error: 'Expired or invalid token claims.' };
  }
  let certs: Record<string, string>;
  try {
    certs = await getFirebasePublicCerts();
  } catch {
    return { ok: false, status: 401, error: 'Failed to validate signing certificate.' };
  }
  const certPem = certs[header.kid];
  if (!certPem) {
    return { ok: false, status: 401, error: 'Unknown signing key.' };
  }
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(certPem, sigBuf)) {
    return { ok: false, status: 401, error: 'Invalid token signature.' };
  }
  if (!payload.email_verified || !isOwnerVaultUser(payload.email)) {
    return { ok: false, status: 403, error: 'Forbidden: private vault is restricted to the owner account.' };
  }
  return { ok: true, email: payload.email! };
}

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

function buildFnfCandidatePaths(rel: string): string[] {
  const candidates = [rel];

  // Erect week1 stage assets live in week1/images/erect/* even though stage directory is "week1" mapped to "shared"
  if (rel.startsWith('shared/images/erect/')) {
    candidates.push(`week1/images/erect/${rel.slice('shared/images/erect/'.length)}`);
  }

  // Week-specific stage assets sometimes live in shared/images/* or vice versa
  const weekImgMatch = rel.match(/^(week\d+|weekend\d+)\/images\/(.+)$/);
  if (weekImgMatch) {
    candidates.push(`shared/images/${weekImgMatch[2]}`);
  } else if (rel.startsWith('shared/images/')) {
    const rest = rel.slice('shared/images/'.length);
    if (rest.startsWith('phillyStreets/') || rest.startsWith('phillyBlazin/') || rest === 'SpraycanPile.png') {
      candidates.push(`weekend1/images/${rest}`);
    }
    if (rest.startsWith('weeb/')) {
      candidates.push(`week6/images/${rest}`);
    }
    if (rest.startsWith('limo/')) {
      candidates.push(`week4/images/${rest}`);
    }
    if (rest.startsWith('christmas/')) {
      candidates.push(`week5/images/${rest}`);
    }
  }

  // Song audio vocal stem aliasing (e.g. Voices-bf-car.mp3 -> Voices-bf.mp3, Voices-pico-playable.mp3 -> Voices-pico.mp3)
  const vocalMatch = rel.match(/^songs\/([^/]+)\/Voices-([^/.]+?)(-(?:erect|pico|bf))?\.mp3$/);
  if (vocalMatch) {
    const [, songId, charId, varSuffix = ''] = vocalMatch;
    const aliasMap: Record<string, string[]> = {
      'bf-car': ['bf'],
      'bf-christmas': ['bf'],
      'bf-pixel': ['bf-pixel', 'bf'],
      'bf-holding-gf': ['bf'],
      'mom-car': ['mom'],
      'pico-playable': ['pico'],
      'pico-pixel': ['pico-pixel', 'pico'],
      'pico-holding-nene': ['pico'],
      'pico-blazin': ['pico'],
      'darnell-blazin': ['darnell'],
      'senpai-angry': ['senpai-angry', 'senpai'],
      'monster-christmas': ['monster'],
      'tankman-bloody': ['tankman'],
      'parents-christmas': ['parents-christmas', 'mom', 'dad'],
      'sserafim-sakura': ['sserafim-sakura', 'sakura'],
      'sserafim-kazuha': ['sserafim-kazuha', 'sserafim-sakura', 'kazuha', 'sakura'],
    };
    const aliases = aliasMap[charId] || [charId.split('-')[0]];
    for (const a of aliases) {
      if (varSuffix) candidates.push(`songs/${songId}/Voices-${a}${varSuffix}.mp3`);
      candidates.push(`songs/${songId}/Voices-${a}.mp3`);
    }
    if (varSuffix) {
      candidates.push(`songs/${songId}/Voices-${charId}.mp3`);
    }
    candidates.push(`songs/${songId}/Voices.mp3`);
  }

  return Array.from(new Set(candidates));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Serve FNF assets: check local public/fnf first, then .fnf-cache, then stream+cache from FunkinCrew/funkin.assets (with zero-404 fallbacks)
  app.get('/api/fnf/*', async (req, res) => {
    try {
      const relRaw = (req.params as Record<string, string>)[0] || '';
      const rel = path.posix.normalize(relRaw).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
      if (!rel || rel.includes('..')) {
        res.status(400).json({ error: 'Invalid asset path' });
        return;
      }

      const candidates = buildFnfCandidatePaths(rel);

      for (const cand of candidates) {
        const ext = path.extname(cand).toLowerCase();
        const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';

        const localPath = path.join(LOCAL_FNF_DIR, cand);
        if (fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          fs.createReadStream(localPath).pipe(res);
          return;
        }

        const cachePath = path.join(CACHE_FNF_DIR, cand);
        if (fs.existsSync(cachePath) && fs.statSync(cachePath).isFile()) {
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          fs.createReadStream(cachePath).pipe(res);
          return;
        }
      }

      for (const cand of candidates) {
        const upstreamUrl = `${GITHUB_RAW_BASE}/${cand}`;
        const upstream = await fetch(upstreamUrl);
        if (!upstream.ok) continue;

        const ext = path.extname(cand).toLowerCase();
        const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';
        const cachePath = path.join(CACHE_FNF_DIR, cand);
        const buf = Buffer.from(await upstream.arrayBuffer());
        fs.mkdirSync(path.dirname(cachePath), { recursive: true });
        fs.writeFileSync(cachePath, buf);

        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(buf);
        return;
      }

      res.status(404).json({ error: `Asset not found: ${rel}` });
    } catch (err) {
      console.error('FNF asset proxy error:', err);
      res.status(500).json({ error: 'Failed to load asset' });
    }
  });

  // Serve classic & modern open-source FNF mod assets from allowlisted GitHub repositories
  const ALLOWED_MOD_REPOS = new Set([
    'FirePlayz132/FnfVsWhittyV2',
    'SubtleXP/FNF-VS-Shaggy',
    'FirePlayz132/FnfVsTricky',
    'Superman60201/garcello',
    'brightfyregit/Indie-Cross-Public',
    'FuseIsHere813/VsDave',
    'JordanSantiagoYT/Mods-for-JS-Engine',
    'TheZoroForce240/FNF-Extra-Keys-V2',
    'FunkinExtraKeys/FNF-PsychEngine-EK',
  ]);

  app.get('/api/gh/:owner/:repo/:branch/*', async (req, res) => {
    try {
      const { owner, repo, branch } = req.params as Record<string, string>;
      const repoKey = `${owner}/${repo}`;
      if (!ALLOWED_MOD_REPOS.has(repoKey) || !/^[a-zA-Z0-9._-]+$/.test(branch)) {
        res.status(403).json({ error: 'Repository not allowlisted' });
        return;
      }

      const relRaw = (req.params as Record<string, string>)[0] || '';
      const rel = path.posix.normalize(relRaw).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
      if (!rel || rel.includes('..')) {
        res.status(400).json({ error: 'Invalid asset path' });
        return;
      }

      const ext = path.extname(rel).toLowerCase();
      const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';
      const cachePath = path.join(CACHE_FNF_DIR, '_gh', owner, repo, branch, rel);

      if (fs.existsSync(cachePath) && fs.statSync(cachePath).isFile()) {
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        fs.createReadStream(cachePath).pipe(res);
        return;
      }

      const upstreamUrl = encodeURI(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rel}`);
      const upstream = await fetch(upstreamUrl);
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Mod asset not found: ${repoKey}/${rel}` });
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      fs.writeFileSync(cachePath, buf);

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch (err) {
      console.error('GitHub mod proxy error:', err);
      res.status(500).json({ error: 'Failed to load GitHub mod asset' });
    }
  });

  // Strictly owner-only pre-recorded MP4 vault (files stored outside public/ & dist/)
  app.get('/api/owner-vault/list', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Authorization');
    const authResult = await verifyOwnerFirebaseBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const items: PreRecordedVaultStatusItem[] = PRE_RECORDED_VAULT_ITEMS.map((item) => {
      const resolved = path.resolve(PRIVATE_VAULT_DIR, item.filename);
      let sizeBytes = 0;
      let available = false;
      if (resolved.startsWith(PRIVATE_VAULT_DIR + path.sep) && fs.existsSync(resolved)) {
        const st = fs.statSync(resolved);
        if (st.isFile() && st.size > 0) {
          sizeBytes = st.size;
          available = true;
        }
      }
      return {
        ...item,
        sizeBytes,
        durationSec: Math.max(0, Number((item.endSec - item.startSec).toFixed(2))),
        available,
      };
    });
    res.json({ items });
  });

  app.get('/api/owner-vault/download/:id', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Authorization');
    const authResult = await verifyOwnerFirebaseBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const item = findPreRecordedVaultItem(String(req.params.id || ''));
    if (!item) {
      res.status(404).json({ error: 'Recording not found.' });
      return;
    }
    const resolved = path.resolve(PRIVATE_VAULT_DIR, item.filename);
    if (!resolved.startsWith(PRIVATE_VAULT_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Pre-recorded MP4 not available.' });
      return;
    }
    const stat = fs.statSync(resolved);
    const totalSize = stat.size;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${item.filename}"`);
    }
    const range = req.headers.range;
    if (typeof range === 'string' && range.startsWith('bytes=')) {
      const [startRaw, endRaw] = range.slice('bytes='.length).split('-');
      const start = startRaw ? Number.parseInt(startRaw, 10) : 0;
      const end = endRaw ? Number.parseInt(endRaw, 10) : totalSize - 1;
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }
    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(resolved).pipe(res);
  });

  // Block any direct or Vite /@fs access to private-vault or internal cache outside authenticated API routes
  app.use((req, res, next) => {
    let decoded = req.path;
    try {
      decoded = decodeURIComponent(req.path);
    } catch {
      res.status(400).json({ error: 'Malformed path' });
      return;
    }
    const lower = decoded.replace(/\\/g, '/').toLowerCase();
    if (
      lower.startsWith('/private-vault') ||
      lower.includes('/private-vault/') ||
      lower.startsWith('/.fnf-cache') ||
      lower.includes('/.fnf-cache/')
    ) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    next();
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 5 * 1024 * 1024,
  });

  interface ClientMeta {
    playerId: string;
    roomId: string | null;
  }

  const clients = new Map<WebSocket, ClientMeta>();
  const rooms = new Map<string, MultiplayerRoom>();
  const countdownTimers = new Map<string, NodeJS.Timeout>();

  function sendJson(ws: WebSocket, payload: WsServerMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function sanitizeProfile(raw: Partial<PlayerCustomization> | undefined): PlayerCustomization {
    const def = createDefaultCustomization();
    if (!raw || typeof raw !== 'object') return def;
    const hexColor = typeof raw.nameColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.nameColor.trim())
      ? raw.nameColor.trim()
      : def.nameColor;
    const validTeams = new Set(['solo', 'alpha', 'omega']);
    const validEntrances = new Set(['drop', 'glitch', 'flame', 'spotlight', 'none']);

    const customBf =
      raw.customBf &&
      typeof raw.customBf.pngDataUrl === 'string' &&
      raw.customBf.pngDataUrl.startsWith('data:image/') &&
      raw.customBf.pngDataUrl.length <= 2_400_000 &&
      typeof raw.customBf.xmlText === 'string' &&
      raw.customBf.xmlText.length <= 450_000
        ? {
            pngDataUrl: raw.customBf.pngDataUrl,
            xmlText: raw.customBf.xmlText,
            label: String(raw.customBf.label || 'Custom BF').slice(0, 40),
          }
        : null;

    const customGf =
      raw.customGf &&
      typeof raw.customGf.pngDataUrl === 'string' &&
      raw.customGf.pngDataUrl.startsWith('data:image/') &&
      raw.customGf.pngDataUrl.length <= 2_400_000 &&
      typeof raw.customGf.xmlText === 'string' &&
      raw.customGf.xmlText.length <= 450_000
        ? {
            pngDataUrl: raw.customGf.pngDataUrl,
            xmlText: raw.customGf.xmlText,
            label: String(raw.customGf.label || 'Custom GF').slice(0, 40),
          }
        : null;

    return {
      name: String(raw.name || def.name).trim().slice(0, 28) || def.name,
      nameColor: hexColor,
      nameFont: String(raw.nameFont || def.nameFont).trim().slice(0, 64) || def.nameFont,
      groupTag: String(raw.groupTag || '').trim().slice(0, 12),
      team: validTeams.has(String(raw.team)) ? (raw.team as PlayerCustomization['team']) : 'solo',
      entrance: validEntrances.has(String(raw.entrance))
        ? (raw.entrance as PlayerCustomization['entrance'])
        : 'drop',
      bfSkinId: String(raw.bfSkinId || 'bf').trim().slice(0, 40) || 'bf',
      gfSkinId: String(raw.gfSkinId || 'gf').trim().slice(0, 40) || 'gf',
      customBf,
      customGf,
    };
  }

  function makeInitialPlayerState(
    playerId: string,
    isHost: boolean,
    profile: PlayerCustomization
  ): MultiplayerPlayerState {
    return {
      playerId,
      isHost,
      ready: isHost,
      finished: false,
      profile,
      score: 0,
      combo: 0,
      maxCombo: 0,
      misses: 0,
      sick: 0,
      good: 0,
      bad: 0,
      shit: 0,
      accuracy: 100,
      health: 1.0,
      avgMs: 0,
      lastHitMs: null,
      lastPoints: 0,
      totalHits: 0,
      totalAbsMs: 0,
    };
  }

  function resetPlayerStats(p: MultiplayerPlayerState) {
    p.finished = false;
    p.score = 0;
    p.combo = 0;
    p.maxCombo = 0;
    p.misses = 0;
    p.sick = 0;
    p.good = 0;
    p.bad = 0;
    p.shit = 0;
    p.accuracy = 100;
    p.health = 1.0;
    p.avgMs = 0;
    p.lastHitMs = null;
    p.lastPoints = 0;
    p.totalHits = 0;
    p.totalAbsMs = 0;
  }

  function buildRoomSummaries(): PublicRoomSummary[] {
    const out: PublicRoomSummary[] = [];
    for (const r of rooms.values()) {
      const host = r.players.find((p) => p.isHost) || r.players[0];
      out.push({
        roomId: r.roomId,
        roomName: r.roomName,
        roomMode: r.roomMode,
        status: r.status,
        songId: r.songId,
        difficulty: r.difficulty,
        keyCount: r.keyCount,
        playerCount: r.players.length,
        maxPlayers: r.roomMode === 'groups' ? 8 : 2,
        hostName: host?.profile.name || 'Host',
      });
    }
    return out;
  }

  function broadcastRoomsList() {
    const msg: WsServerMessage = { type: 'rooms_list', rooms: buildRoomSummaries() };
    for (const [sock] of clients) {
      sendJson(sock, msg);
    }
  }

  function broadcastRoom(room: MultiplayerRoom) {
    const msg: WsServerMessage = { type: 'room_state', room };
    for (const [sock, meta] of clients) {
      if (meta.roomId === room.roomId) {
        sendJson(sock, msg);
      }
    }
  }

  function generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      if (!rooms.has(code)) return code;
    }
    return `BB${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  function computeWinners(room: MultiplayerRoom) {
    if (room.players.length === 0) return;
    if (room.roomMode === 'groups') {
      const alphaPlayers = room.players.filter((p) => p.profile.team === 'alpha');
      const omegaPlayers = room.players.filter((p) => p.profile.team === 'omega');
      if (alphaPlayers.length > 0 && omegaPlayers.length > 0) {
        const alphaScore = alphaPlayers.reduce((sum, p) => sum + p.score, 0);
        const omegaScore = omegaPlayers.reduce((sum, p) => sum + p.score, 0);
        if (alphaScore > omegaScore) {
          room.winnerIds = alphaPlayers.map((p) => p.playerId);
          room.winReason = `Team Alpha wins (${alphaScore.toLocaleString()} vs ${omegaScore.toLocaleString()})`;
          return;
        }
        if (omegaScore > alphaScore) {
          room.winnerIds = omegaPlayers.map((p) => p.playerId);
          room.winReason = `Team Omega wins (${omegaScore.toLocaleString()} vs ${alphaScore.toLocaleString()})`;
          return;
        }
      }
    }
    const sorted = [...room.players].sort(
      (a, b) => b.score - a.score || a.avgMs - b.avgMs || b.accuracy - a.accuracy
    );
    const top = sorted[0];
    room.winnerIds = [top.playerId];
    room.winReason = `${top.profile.name} wins (${top.score.toLocaleString()} pts · ${top.avgMs}ms avg)`;
  }

  function leaveCurrentRoom(ws: WebSocket) {
    const meta = clients.get(ws);
    if (!meta || !meta.roomId) return;
    const room = rooms.get(meta.roomId);
    meta.roomId = null;
    sendJson(ws, { type: 'left_room' });
    if (!room) return;

    room.players = room.players.filter((p) => p.playerId !== meta.playerId);
    if (room.players.length === 0) {
      const timer = countdownTimers.get(room.roomId);
      if (timer) {
        clearTimeout(timer);
        countdownTimers.delete(room.roomId);
      }
      rooms.delete(room.roomId);
    } else {
      if (!room.players.some((p) => p.isHost)) {
        room.players[0].isHost = true;
        room.players[0].ready = true;
      }
      if (room.status === 'playing' && room.players.every((p) => p.finished)) {
        computeWinners(room);
        room.status = 'results';
      }
      broadcastRoom(room);
    }
    broadcastRoomsList();
  }

  wss.on('connection', (ws) => {
    const playerId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    clients.set(ws, { playerId, roomId: null });
    sendJson(ws, { type: 'welcome', playerId });
    sendJson(ws, { type: 'rooms_list', rooms: buildRoomSummaries() });

    ws.on('message', (rawBuf) => {
      const meta = clients.get(ws);
      if (!meta) return;

      let msg: WsClientMessage;
      try {
        msg = JSON.parse(rawBuf.toString()) as WsClientMessage;
      } catch {
        sendJson(ws, { type: 'error', message: 'Malformed multiplayer message.' });
        return;
      }

      switch (msg.type) {
        case 'list_rooms':
          sendJson(ws, { type: 'rooms_list', rooms: buildRoomSummaries() });
          break;

        case 'create_room': {
          leaveCurrentRoom(ws);
          const roomId = generateRoomCode();
          const profile = sanitizeProfile(msg.profile);
          const roomMode = msg.roomMode === 'groups' ? 'groups' : '1v1';
          const room: MultiplayerRoom = {
            roomId,
            roomName: String(msg.roomName || `${profile.name}'s Arena`).trim().slice(0, 40) || 'Beat Battle',
            roomMode,
            status: 'lobby',
            songId: String(msg.songId || 'bopeebo').slice(0, 64),
            difficulty: msg.difficulty || 'normal',
            variation: String(msg.variation || 'default').slice(0, 32),
            keyCount: Math.max(1, Math.min(18, Number(msg.keyCount) || 4)),
            players: [makeInitialPlayerState(meta.playerId, true, profile)],
          };
          rooms.set(roomId, room);
          meta.roomId = roomId;
          broadcastRoom(room);
          broadcastRoomsList();
          break;
        }

        case 'join_room': {
          const code = String(msg.roomId || '').trim().toUpperCase();
          const room = rooms.get(code);
          if (!room) {
            sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
            return;
          }
          const maxPlayers = room.roomMode === 'groups' ? 8 : 2;
          if (room.players.length >= maxPlayers) {
            sendJson(ws, { type: 'error', message: 'Room is full.' });
            return;
          }
          if (room.status !== 'lobby') {
            sendJson(ws, { type: 'error', message: 'Match already in progress.' });
            return;
          }
          leaveCurrentRoom(ws);
          const profile = sanitizeProfile(msg.profile);
          room.players.push(makeInitialPlayerState(meta.playerId, false, profile));
          meta.roomId = room.roomId;
          broadcastRoom(room);
          broadcastRoomsList();
          break;
        }

        case 'leave_room':
          leaveCurrentRoom(ws);
          break;

        case 'update_profile': {
          const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
          if (!room) return;
          const p = room.players.find((pl) => pl.playerId === meta.playerId);
          if (!p) return;
          p.profile = sanitizeProfile(msg.profile);
          broadcastRoom(room);
          break;
        }

        case 'set_song': {
          const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
          if (!room || room.status !== 'lobby') return;
          const me = room.players.find((pl) => pl.playerId === meta.playerId);
          if (!me?.isHost) return;
          room.songId = String(msg.songId || room.songId).slice(0, 64);
          room.difficulty = msg.difficulty || room.difficulty;
          room.variation = String(msg.variation || 'default').slice(0, 32);
          room.keyCount = Math.max(1, Math.min(18, Number(msg.keyCount) || 4));
          broadcastRoom(room);
          broadcastRoomsList();
          break;
        }

        case 'ready_toggle': {
          const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
          if (!room || room.status !== 'lobby') return;
          const me = room.players.find((pl) => pl.playerId === meta.playerId);
          if (!me) return;
          me.ready = Boolean(msg.ready);
          broadcastRoom(room);
          break;
        }

        case 'start_match': {
          const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
          if (!room || room.status !== 'lobby') return;
          const me = room.players.find((pl) => pl.playerId === meta.playerId);
          if (!me?.isHost) return;
          if (room.players.length < 2) {
            sendJson(ws, {
              type: 'error',
              message: 'Beat Battle requires at least 2 real players (0 bots!). Share your Room Code to duel.',
            });
            return;
          }
          if (!room.players.every((p) => p.ready || p.isHost)) {
            sendJson(ws, { type: 'error', message: 'Waiting for all players to Ready Up.' });
            return;
          }

          room.players.forEach(resetPlayerStats);
          room.winnerIds = undefined;
          room.winReason = undefined;
          room.status = 'countdown';
          room.countdownEndsAt = Date.now() + 3000;
          broadcastRoom(room);
          broadcastRoomsList();

          const timer = setTimeout(() => {
            countdownTimers.delete(room.roomId);
            const liveRoom = rooms.get(room.roomId);
            if (!liveRoom || liveRoom.status !== 'countdown') return;
            liveRoom.status = 'playing';
            liveRoom.countdownEndsAt = undefined;
            broadcastRoom(liveRoom);
            broadcastRoomsList();
          }, 3000);
          countdownTimers.set(room.roomId, timer);
          break;
        }

        case 'hit_note': {
          const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
          if (!room || room.status !== 'playing') return;
          const me = room.players.find((pl) => pl.playerId === meta.playerId);
          if (!me) return;

          const rating = msg.rating;
          if (rating === 'miss') {
            me.misses += 1;
            me.combo = 0;
            me.lastHitMs = null;
            me.lastPoints = 0;
          } else {
            const absMs = Math.max(0, Math.min(200, Number(msg.absDiffMs) || 0));
            const pts = computeBeatBattleMsPoints(absMs);
            me.score += pts;
            me.totalHits += 1;
            me.totalAbsMs += absMs;
            me.avgMs = Math.round(me.totalAbsMs / me.totalHits);
            me.lastHitMs = Math.round(absMs);
            me.lastPoints = pts;
            me.combo = Math.max(0, Number(msg.combo) || 0);
            me.maxCombo = Math.max(me.maxCombo, me.combo, Number(msg.maxCombo) || 0);
            if (rating === 'sick') me.sick += 1;
            else if (rating === 'good') me.good += 1;
            else if (rating === 'bad') me.bad += 1;
            else me.shit += 1;
          }

          const totalJudged = me.sick + me.good + me.bad + me.shit + me.misses;
          const weighted = me.sick + me.good * 0.75 + me.bad * 0.4 + me.shit * 0.15;
          me.accuracy = totalJudged > 0 ? Math.min(100, Math.max(0, (weighted / totalJudged) * 100)) : 100;
          me.health = Math.max(0, Math.min(2, Number(msg.health) ?? me.health));
          broadcastRoom(room);
          break;
        }

        case 'emote': {
          const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
          if (!room) return;
          const me = room.players.find((pl) => pl.playerId === meta.playerId);
          if (!me) return;
          const emoteId = Math.max(1, Math.min(6, Math.round(Number(msg.emoteId) || 1)));
          const now = Date.now();
          me.activeEmote = emoteId;
          me.emoteAt = now;
          for (const [sock, cMeta] of clients) {
            if (cMeta.roomId === room.roomId) {
              sendJson(sock, { type: 'player_emote', playerId: meta.playerId, emoteId, at: now });
            }
          }
          broadcastRoom(room);
          break;
        }

        case 'finish_song': {
          const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
          if (!room) return;
          const me = room.players.find((pl) => pl.playerId === meta.playerId);
          if (!me) return;
          me.finished = true;
          if (Number.isFinite(msg.finalAccuracy)) me.accuracy = Math.max(0, Math.min(100, msg.finalAccuracy));
          if (Number.isFinite(msg.finalMisses)) me.misses = Math.max(me.misses, Math.round(msg.finalMisses));

          if (room.players.every((p) => p.finished)) {
            computeWinners(room);
            room.status = 'results';
            broadcastRoomsList();
          }
          broadcastRoom(room);
          break;
        }

        case 'rematch': {
          const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
          if (!room) return;
          const me = room.players.find((pl) => pl.playerId === meta.playerId);
          if (!me?.isHost) return;
          room.status = 'lobby';
          room.winnerIds = undefined;
          room.winReason = undefined;
          room.players.forEach((p) => {
            resetPlayerStats(p);
            p.ready = p.isHost;
          });
          broadcastRoom(room);
          broadcastRoomsList();
          break;
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(ws);
      clients.delete(ws);
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`fnf Ai engine listening on http://localhost:${PORT}`);
  });
}

startServer();
