/**
 * Loads the custom obstacle photo, removes any baked-in light gray/white checkerboard
 * transparency grid using a border-seeded BFS flood-fill (so interior whites like
 * logos remain untouched), crops tightly to the visible subject while preserving
 * exact natural proportions, and builds a fast alpha mask for pixel-accurate collision.
 */

export interface ProcessedObstacleSprite {
  canvas: HTMLCanvasElement;
  shadowCanvas: HTMLCanvasElement | null;
  rimCanvas: HTMLCanvasElement | null;
  width: number;
  height: number;
  aspect: number; // width / height
  maskW: number;
  maskH: number;
  mask: Uint8Array; // 1 = solid obstacle pixel, 0 = transparent air
}

function isCheckerboardPixel(r: number, g: number, b: number, a: number): boolean {
  if (a < 25) return true;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;
  // Light neutral gray or white checkerboard squares (never matches warm skin, blue jeans, or dark hoodie)
  return chroma <= 20 && minC >= 142;
}

export function loadProcessedObstacleSprite(
  src: string
): Promise<ProcessedObstacleSprite | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        if (!natW || !natH) {
          resolve(null);
          return;
        }

        // Downscale to crisp working resolution for fast flood-fill and smooth canvas rendering
        const maxWorkH = 540;
        const scale = natH > maxWorkH ? maxWorkH / natH : 1;
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));

        const work = document.createElement('canvas');
        work.width = w;
        work.height = h;
        const wCtx = work.getContext('2d', { willReadFrequently: true });
        if (!wCtx) {
          resolve(null);
          return;
        }
        wCtx.drawImage(img, 0, 0, w, h);

        const imgData = wCtx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Detect if the outer corners already have real alpha transparency or a baked checkerboard
        const cornerIndices = [
          0,
          (w - 1) * 4,
          (h - 1) * w * 4,
          ((h - 1) * w + (w - 1)) * 4,
        ];
        const hasBakedCheckerboard = cornerIndices.some((idx) => {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          return a >= 200 && isCheckerboardPixel(r, g, b, a);
        });

        if (hasBakedCheckerboard) {
          const total = w * h;
          const visited = new Uint8Array(total);
          const queue = new Int32Array(total);
          let head = 0;
          let tail = 0;

          const tryEnqueue = (px: number, py: number) => {
            if (px < 0 || py < 0 || px >= w || py >= h) return;
            const pos = py * w + px;
            if (visited[pos]) return;
            const i4 = pos * 4;
            if (isCheckerboardPixel(data[i4], data[i4 + 1], data[i4 + 2], data[i4 + 3])) {
              visited[pos] = 1;
              queue[tail++] = pos;
            }
          };

          // Seed BFS along all 4 outer edges so enclosed interior whites (e.g. hoodie text) stay intact
          for (let x = 0; x < w; x++) {
            tryEnqueue(x, 0);
            tryEnqueue(x, h - 1);
          }
          for (let y = 1; y < h - 1; y++) {
            tryEnqueue(0, y);
            tryEnqueue(w - 1, y);
          }

          while (head < tail) {
            const pos = queue[head++];
            data[pos * 4 + 3] = 0; // Make background transparent
            const px = pos % w;
            const py = (pos - px) / w;
            tryEnqueue(px - 1, py);
            tryEnqueue(px + 1, py);
            tryEnqueue(px, py - 1);
            tryEnqueue(px, py + 1);
          }

          // Soft 1px fringe cleanup on neutral semi-bright pixels directly touching removed background
          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const pos = y * w + x;
              if (visited[pos]) continue;
              const touchesBg =
                visited[pos - 1] ||
                visited[pos + 1] ||
                visited[pos - w] ||
                visited[pos + w];
              if (!touchesBg) continue;
              const i4 = pos * 4;
              const r = data[i4];
              const g = data[i4 + 1];
              const b = data[i4 + 2];
              const chroma = Math.max(r, g, b) - Math.min(r, g, b);
              const lum = (r + g + b) / 3;
              if (chroma <= 24 && lum >= 115) {
                data[i4 + 3] = lum >= 145 ? 0 : Math.round((145 - lum) * 6);
              }
            }
          }

          wCtx.putImageData(imgData, 0, 0);
        }

        // Find tight bounding box around non-transparent pixels
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 35) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (maxX <= minX || maxY <= minY) {
          minX = 0;
          minY = 0;
          maxX = w - 1;
          maxY = h - 1;
        }

        const cropW = maxX - minX + 1;
        const cropH = maxY - minY + 1;

        const out = document.createElement('canvas');
        out.width = cropW;
        out.height = cropH;
        const oCtx = out.getContext('2d');
        if (!oCtx) {
          resolve(null);
          return;
        }
        oCtx.drawImage(work, minX, minY, cropW, cropH, 0, 0, cropW, cropH);

        // Build compact binary alpha mask (e.g., max 64px wide) for ultra-fast, accurate collision
        const maskW = 64;
        const maskH = Math.max(16, Math.round((cropH / cropW) * maskW));
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = maskW;
        maskCanvas.height = maskH;
        const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
        const mask = new Uint8Array(maskW * maskH);
        if (mCtx) {
          mCtx.drawImage(out, 0, 0, maskW, maskH);
          const mData = mCtx.getImageData(0, 0, maskW, maskH).data;
          for (let i = 0; i < maskW * maskH; i++) {
            mask[i] = mData[i * 4 + 3] > 95 ? 1 : 0;
          }
        } else {
          mask.fill(1);
        }

        // Pre-bake a dark translucent silhouette shadow once (much faster than per-frame shadowBlur on mobile!)
        let shadowCanvas: HTMLCanvasElement | null = null;
        try {
          const sCanvas = document.createElement('canvas');
          sCanvas.width = cropW;
          sCanvas.height = cropH;
          const sCtx = sCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(out, 0, 0);
            sCtx.globalCompositeOperation = 'source-in';
            sCtx.fillStyle = 'rgba(8, 15, 28, 0.34)';
            sCtx.fillRect(0, 0, cropW, cropH);
            shadowCanvas = sCanvas;
          }
        } catch {
          shadowCanvas = null;
        }

        // Pre-bake a bright translucent silhouette for zero-cost HDR rim lighting
        let rimCanvas: HTMLCanvasElement | null = null;
        try {
          const rCanvas = document.createElement('canvas');
          rCanvas.width = cropW;
          rCanvas.height = cropH;
          const rCtx = rCanvas.getContext('2d');
          if (rCtx) {
            rCtx.drawImage(out, 0, 0);
            rCtx.globalCompositeOperation = 'source-in';
            rCtx.fillStyle = 'rgba(255, 240, 210, 0.42)';
            rCtx.fillRect(0, 0, cropW, cropH);
            rimCanvas = rCanvas;
          }
        } catch {
          rimCanvas = null;
        }

        resolve({
          canvas: out,
          shadowCanvas,
          rimCanvas,
          width: cropW,
          height: cropH,
          aspect: cropW / cropH,
          maskW,
          maskH,
          mask,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Pixel-accurate circle vs cutout sprite collision check (supports 0° and 180° rotation).
 * Falls back cleanly to AABB collision if sprite mask isn't loaded yet.
 */
export function checkCircleObstacleSprite(
  cx: number,
  cy: number,
  cr: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  rotated180: boolean,
  sprite: ProcessedObstacleSprite | null
): boolean {
  if (rw <= 0 || rh <= 0) return false;

  // Fast broad-phase circle vs AABB check
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  if (dx * dx + dy * dy >= cr * cr) return false;

  if (!sprite) return true;

  // Narrow-phase check against the sprite's alpha mask
  const minMx = Math.max(0, Math.floor(((cx - cr - rx) / rw) * sprite.maskW));
  const maxMx = Math.min(sprite.maskW - 1, Math.floor(((cx + cr - rx) / rw) * sprite.maskW));
  const minMy = Math.max(0, Math.floor(((cy - cr - ry) / rh) * sprite.maskH));
  const maxMy = Math.min(sprite.maskH - 1, Math.floor(((cy + cr - ry) / rh) * sprite.maskH));

  const crSq = cr * cr;
  const { maskW, maskH, mask } = sprite;

  for (let my = minMy; my <= maxMy; my++) {
    const worldY = ry + ((my + 0.5) / maskH) * rh;
    const ddy = worldY - cy;
    const ddySq = ddy * ddy;
    const sampleY = rotated180 ? maskH - 1 - my : my;
    const rowOff = sampleY * maskW;

    for (let mx = minMx; mx <= maxMx; mx++) {
      const sampleX = rotated180 ? maskW - 1 - mx : mx;
      if (mask[rowOff + sampleX] === 0) continue;

      const worldX = rx + ((mx + 0.5) / maskW) * rw;
      const ddx = worldX - cx;
      if (ddx * ddx + ddySq < crSq) {
        return true;
      }
    }
  }

  return false;
}
