import type { SubTextureFrame } from './types';

function readAttr(tag: string, attr: string): string | null {
  const regex = new RegExp(`${attr}=["']([^"']*)["']`, 'i');
  const match = regex.exec(tag);
  return match ? match[1] : null;
}

export function parseSparrowXml(xmlText: string): SubTextureFrame[] {
  const frames: SubTextureFrame[] = [];
  const subTextureRegex = /<SubTexture\b([^>]*?)\/?>(?:<\/SubTexture>)?/gi;
  let match: RegExpExecArray | null;

  while ((match = subTextureRegex.exec(xmlText)) !== null) {
    const attrs = match[1];
    const name = readAttr(attrs, 'name');
    if (!name) continue;

    const x = Number(readAttr(attrs, 'x') ?? 0);
    const y = Number(readAttr(attrs, 'y') ?? 0);
    const width = Number(readAttr(attrs, 'width') ?? 0);
    const height = Number(readAttr(attrs, 'height') ?? 0);
    const frameX = Number(readAttr(attrs, 'frameX') ?? 0);
    const frameY = Number(readAttr(attrs, 'frameY') ?? 0);
    const frameWidth = Number(readAttr(attrs, 'frameWidth') ?? width);
    const frameHeight = Number(readAttr(attrs, 'frameHeight') ?? height);
    const rotated = readAttr(attrs, 'rotated') === 'true';

    frames.push({
      name,
      x,
      y,
      width,
      height,
      frameX,
      frameY,
      frameWidth,
      frameHeight,
      rotated,
    });
  }

  return frames;
}

export function parsePackerTxt(txtText: string): SubTextureFrame[] {
  const frames: SubTextureFrame[] = [];
  const lines = txtText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.includes('=')) continue;
    const eqIdx = line.indexOf('=');
    const name = line.slice(0, eqIdx).trim();
    const parts = line
      .slice(eqIdx + 1)
      .trim()
      .split(/\s+/)
      .map(Number);
    if (!name || parts.length < 4 || parts.some((n) => Number.isNaN(n))) continue;
    const [x, y, width, height] = parts;
    frames.push({
      name,
      x,
      y,
      width,
      height,
      frameX: 0,
      frameY: 0,
      frameWidth: width,
      frameHeight: height,
      rotated: false,
    });
  }
  return frames;
}

export function getFramesByPrefix(
  frames: SubTextureFrame[],
  prefix: string,
  frameIndices?: number[]
): SubTextureFrame[] {
  const matching = frames
    .filter((f) => f.name.startsWith(prefix))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (!frameIndices || frameIndices.length === 0) {
    return matching;
  }

  const indexed: SubTextureFrame[] = [];
  for (const idx of frameIndices) {
    if (matching[idx]) {
      indexed.push(matching[idx]);
    }
  }
  return indexed.length > 0 ? indexed : matching;
}
