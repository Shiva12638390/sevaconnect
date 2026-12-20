export type HeroShapeKey = "brand" | "pin" | "volunteers" | "impact";

export interface ShapeTargetSet {
  /** Interleaved normalized coords [-0.5..0.5] relative to canvas width/height, length = count * 2 */
  coords: Float32Array;
  /** Discrete palette index: 0 = teal (#3FBFAD), 1 = orange (#F28C28), 2 = soft white (#F5F7F7) */
  colors: Uint8Array;
}

const SAMPLE_W = 520;
const SAMPLE_H = 220;

function extractCanvasPixels(
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  stride = 3
): Array<{ nx: number; ny: number; colorIdx: number }> {
  if (typeof document === "undefined") return [];
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_W;
  canvas.height = SAMPLE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];

  ctx.clearRect(0, 0, SAMPLE_W, SAMPLE_H);
  drawFn(ctx, SAMPLE_W, SAMPLE_H);
  const data = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
  const pts: Array<{ nx: number; ny: number; colorIdx: number }> = [];

  for (let y = 0; y < SAMPLE_H; y += stride) {
    for (let x = 0; x < SAMPLE_W; x += stride) {
      const idx = (y * SAMPLE_W + x) * 4;
      const a = data[idx + 3];
      if (a < 100) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      // Classify sampled stroke color cleanly into orange (1), soft white (2), or teal (0)
      let colorIdx = 0;
      if (r > 220 && g > 110 && b < 100) {
        colorIdx = 1;
      } else if (r > 225 && g > 225 && b > 225) {
        colorIdx = 2;
      }
      pts.push({
        nx: x / SAMPLE_W - 0.5,
        ny: y / SAMPLE_H - 0.5,
        colorIdx
      });
    }
  }
  return pts;
}

function deterministicFallbackPts(shape: HeroShapeKey, count: number): ShapeTargetSet {
  const coords = new Float32Array(count * 2);
  const colors = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count);
    const angle = t * Math.PI * 2;
    let nx = 0;
    let ny = 0;
    let c = i % 5 === 0 ? 1 : i % 4 === 0 ? 2 : 0;

    if (shape === "brand") {
      nx = (t - 0.5) * 0.62;
      ny = Math.sin(t * Math.PI * 8) * 0.08 - 0.14;
    } else if (shape === "pin") {
      if (i % 4 === 0) {
        // Pulsing ring around pin base
        nx = Math.cos(angle * 4) * 0.14;
        ny = 0.06 + Math.sin(angle * 4) * 0.04;
        c = 1;
      } else {
        const theta = angle;
        const r = i % 3 === 0 ? 0.04 : 0.11;
        nx = Math.cos(theta) * r;
        ny = Math.sin(theta) * r - 0.04;
      }
    } else if (shape === "volunteers") {
      const person = i % 3;
      const ox = (person - 1) * 0.12;
      const isHead = (i % 9) < 3;
      nx = ox + Math.cos(angle * 3) * (isHead ? 0.032 : 0.055);
      ny = (isHead ? -0.1 : 0.03) + Math.sin(angle * 3) * (isHead ? 0.032 : 0.075);
      c = person === 1 ? 1 : person === 0 ? 0 : 2;
    } else {
      // Helping heart curve parametric
      const s = angle;
      nx = 0.009 * 16 * Math.pow(Math.sin(s), 3);
      ny = -0.009 * (13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s));
      c = i % 2 === 0 ? 1 : 0;
    }

    coords[i * 2] = nx;
    coords[i * 2 + 1] = ny;
    colors[i] = c;
  }
  return { coords, colors };
}

function populateFromSampled(
  pts: Array<{ nx: number; ny: number; colorIdx: number }>,
  shape: HeroShapeKey,
  count: number,
  offsetX = 0,
  offsetY = 0,
  scaleX = 1,
  scaleY = 1
): ShapeTargetSet {
  if (pts.length === 0) {
    return deterministicFallbackPts(shape, count);
  }
  const coords = new Float32Array(count * 2);
  const colors = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    // Spread particles cleanly across sampled pixels + subtle ambient outer aura (8%)
    if (i % 13 === 0) {
      const phi = (i * 2.39996) % (Math.PI * 2);
      const rad = 0.24 + ((i * 7) % 100) / 420;
      coords[i * 2] = Math.cos(phi) * rad + offsetX * 0.4;
      coords[i * 2 + 1] = Math.sin(phi) * (rad * 0.72) + offsetY * 0.4;
      colors[i] = i % 26 === 0 ? 1 : 0;
    } else {
      const sample = pts[(i * 17) % pts.length];
      // Deterministic tiny jitter so stacked pixels soften evenly without shimmering
      const jx = (((i * 73) % 19) - 9) * 0.00055;
      const jy = (((i * 41) % 19) - 9) * 0.00055;
      coords[i * 2] = sample.nx * scaleX + offsetX + jx;
      coords[i * 2 + 1] = sample.ny * scaleY + offsetY + jy;
      colors[i] = sample.colorIdx;
    }
  }
  return { coords, colors };
}

/**
 * Generates target positions and brand palette indices for all 4 story formations:
 * brand ("SevaConnect"), pin (Nearby Events), volunteers (Community Group), impact (Heart & Hands).
 */
export function buildHeroShapeTargets(count: number, compactViewport = false): Record<HeroShapeKey, ShapeTargetSet> {
  // Desktop focuses geometric story shapes cleanly on right half so section copy on left never collides
  const desktopOffset = compactViewport ? 0 : 0.21;

  const brandPts = extractCanvasPixels((ctx, w, h) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 78px 'Bricolage Grotesque', system-ui, sans-serif";
    const full = "SevaConnect";
    const leftText = "Seva";
    const fullWidth = ctx.measureText(full).width;
    const leftWidth = ctx.measureText(leftText).width;
    const startX = (w - fullWidth) / 2;

    ctx.fillStyle = "#F5F7F7";
    ctx.textAlign = "left";
    ctx.fillText(leftText, startX, h / 2);

    ctx.fillStyle = "#3FBFAD";
    ctx.fillText("Connect", startX + leftWidth, h / 2);

    // Subtle orange underline spark below text mark
    ctx.fillStyle = "#F28C28";
    ctx.fillRect(startX + leftWidth, h / 2 + 44, fullWidth - leftWidth, 7);
  }, compactViewport ? 4 : 3);

  const pinPts = extractCanvasPixels((ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2 - 12;
    ctx.fillStyle = "#3FBFAD";
    ctx.beginPath();
    ctx.moveTo(cx, cy + 72);
    ctx.bezierCurveTo(cx - 56, cy + 16, cx - 54, cy - 58, cx, cy - 58);
    ctx.bezierCurveTo(cx + 54, cy - 58, cx + 56, cy + 16, cx, cy + 72);
    ctx.closePath();
    ctx.fill();

    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(cx, cy - 12, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    ctx.fillStyle = "#F28C28";
    ctx.beginPath();
    ctx.arc(cx, cy - 12, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#F5F7F7";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 78, 56, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
  }, 3);

  const volPts = extractCanvasPixels((ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const drawPerson = (x: number, y: number, rHead: number, wTorso: number, hTorso: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y - hTorso * 0.52, rHead, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x - wTorso / 2, y - hTorso * 0.22, wTorso, hTorso, 16);
      ctx.fill();
    };
    drawPerson(cx - 72, cy + 12, 19, 54, 68, "#F5F7F7");
    drawPerson(cx + 72, cy + 12, 19, 54, 68, "#3FBFAD");
    drawPerson(cx, cy - 2, 24, 68, 82, "#F28C28");
  }, 3);

  const impactPts = extractCanvasPixels((ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2 - 14;
    // Center Heart (#F28C28)
    ctx.fillStyle = "#F28C28";
    ctx.beginPath();
    ctx.moveTo(cx, cy + 28);
    ctx.bezierCurveTo(cx - 48, cy - 4, cx - 44, cy - 48, cx, cy - 24);
    ctx.bezierCurveTo(cx + 44, cy - 48, cx + 48, cy - 4, cx, cy + 28);
    ctx.closePath();
    ctx.fill();

    // Two supporting curved civic hands below in teal (#3FBFAD) & white (#F5F7F7)
    ctx.strokeStyle = "#3FBFAD";
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 78, cy + 18);
    ctx.quadraticCurveTo(cx - 38, cy + 68, cx - 4, cy + 56);
    ctx.stroke();

    ctx.strokeStyle = "#F5F7F7";
    ctx.beginPath();
    ctx.moveTo(cx + 78, cy + 18);
    ctx.quadraticCurveTo(cx + 38, cy + 68, cx + 4, cy + 56);
    ctx.stroke();
  }, 3);

  return {
    brand: populateFromSampled(brandPts, "brand", count, 0, compactViewport ? -0.2 : -0.17, compactViewport ? 0.94 : 0.86, compactViewport ? 0.34 : 0.42),
    pin: populateFromSampled(pinPts, "pin", count, desktopOffset, 0.02, 0.72, 0.65),
    volunteers: populateFromSampled(volPts, "volunteers", count, desktopOffset, 0.02, 0.74, 0.65),
    impact: populateFromSampled(impactPts, "impact", count, desktopOffset, 0.02, 0.74, 0.65)
  };
}
