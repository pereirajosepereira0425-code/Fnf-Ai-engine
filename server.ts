import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/FunkinCrew/funkin.assets/main';
const LOCAL_FNF_DIR = path.join(__dirname, 'public', 'fnf');
const CACHE_FNF_DIR = path.join(__dirname, '.fnf-cache');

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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`fnf Ai engine listening on http://localhost:${PORT}`);
  });
}

startServer();
