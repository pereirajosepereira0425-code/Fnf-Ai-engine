import type { SubTextureFrame } from './types';

export function drawSparrowFrame(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | HTMLCanvasElement,
  frame: SubTextureFrame,
  x: number,
  y: number,
  scaleX = 1,
  scaleY = 1,
  anchor: 'center' | 'bottom-center' | 'top-left' = 'top-left',
  sheetScale = 1,
  baseFrameSize?: { w: number; h: number }
): void {
  const fw = baseFrameSize ? baseFrameSize.w / sheetScale : (frame.frameWidth || frame.width);
  const fh = baseFrameSize ? baseFrameSize.h / sheetScale : (frame.frameHeight || frame.height);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX * sheetScale, scaleY * sheetScale);

  let ox = 0;
  let oy = 0;
  if (anchor === 'center') {
    ox = -fw / 2;
    oy = -fh / 2;
  } else if (anchor === 'bottom-center') {
    ox = -fw / 2;
    oy = -fh;
  }

  // SubTexture frameX/frameY are negative trim offsets in Sparrow XML
  const drawX = ox - frame.frameX;
  const drawY = oy - frame.frameY;

  if (frame.rotated) {
    ctx.save();
    ctx.translate(drawX, drawY + frame.width);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(
      image,
      frame.x,
      frame.y,
      frame.width,
      frame.height,
      0,
      0,
      frame.width,
      frame.height
    );
    ctx.restore();
  } else {
    ctx.drawImage(
      image,
      frame.x,
      frame.y,
      frame.width,
      frame.height,
      drawX,
      drawY,
      frame.width,
      frame.height
    );
  }

  ctx.restore();
}
