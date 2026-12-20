export const PARTICLE_COUNT = 1600;
const BRAND_SAMPLE_WIDTH = 320;
const BRAND_SAMPLE_HEIGHT = 96;

export type ParticleTheme = "dark" | "light";

function seededUnit(index: number, seed: number): number {
  const x = Math.sin((index + 1) * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function sampleWordmarkPoints(
  word: string,
  count: number,
  theme: ParticleTheme = "dark"
): { positions: Float32Array; colors: Float32Array } {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const isDark = theme === "dark";

  const pts: Array<[number, number]> = [];
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = BRAND_SAMPLE_WIDTH;
    canvas.height = BRAND_SAMPLE_HEIGHT;
    const ctx = canvas.getContext("2d");

    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 64px 'Bricolage Grotesque', system-ui, sans-serif";
      ctx.fillText(word, canvas.width / 2, canvas.height / 2 + 2);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let y = 0; y < canvas.height; y += 2) {
        for (let x = 0; x < canvas.width; x += 2) {
          const alpha = img[(y * canvas.width + x) * 4 + 3];
          if (alpha > 110) {
            pts.push([
              (x / canvas.width - 0.5) * 9.4,
              (0.5 - y / canvas.height) * 3.0
            ]);
          }
        }
      }
    }
  }

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const jx = seededUnit(i, 1) - 0.5;
    const jy = seededUnit(i, 2) - 0.5;
    const jz = seededUnit(i, 3) - 0.5;

    if (pts.length > 0) {
      const sample = pts[i % pts.length];
      positions[i3] = sample[0] + jx * 0.045;
      positions[i3 + 1] = sample[1] + jy * 0.045;
      positions[i3 + 2] = jz * 0.36;
    } else {
      const angle = (i / Math.max(1, count)) * Math.PI * 2;
      positions[i3] = Math.cos(angle) * 2.4;
      positions[i3 + 1] = Math.sin(angle * 2) * 0.9;
      positions[i3 + 2] = jz * 0.36;
    }

    const mix = Math.min(1, Math.max(0, (positions[i3] + 4.7) / 9.4));
    if (isDark) {
      // Luminous ember left -> glowing cyan-teal right
      colors[i3] = 0.99 * (1 - mix) + 0.12 * mix;
      colors[i3 + 1] = 0.49 * (1 - mix) + 0.86 * mix;
      colors[i3 + 2] = 0.16 * (1 - mix) + 0.77 * mix;
    } else {
      // High-contrast burnt saffron left -> deep civic teal right (crisp on light canvas)
      colors[i3] = 0.86 * (1 - mix) + 0.04 * mix;
      colors[i3 + 1] = 0.31 * (1 - mix) + 0.45 * mix;
      colors[i3 + 2] = 0.04 * (1 - mix) + 0.42 * mix;
    }
  }

  return { positions, colors };
}

export function buildCivicMorphTargets(count: number, theme: ParticleTheme = "dark") {
  const isDark = theme === "dark";

  const terrainPos = new Float32Array(count * 3);
  const terrainCol = new Float32Array(count * 3);

  const ribbonPos = new Float32Array(count * 3);
  const ribbonCol = new Float32Array(count * 3);

  const latticePos = new Float32Array(count * 3);
  const latticeCol = new Float32Array(count * 3);

  const ripplePos = new Float32Array(count * 3);
  const rippleCol = new Float32Array(count * 3);

  const wordData = sampleWordmarkPoints("SEVA", count, theme);

  const cols = 40;
  const rows = Math.max(2, Math.ceil(count / cols));

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const t = i / Math.max(1, count);
    const rx = seededUnit(i, 11) - 0.5;
    const ry = seededUnit(i, 13) - 0.5;
    const rz = seededUnit(i, 17) - 0.5;

    // State 0 (Hero): Diagonal Basalt / Tide Topographic Ridge (No Globe)
    const gx = ((i % cols) / (cols - 1) - 0.5) * 11.4;
    const gz = (Math.floor(i / cols) / Math.max(1, rows - 1) - 0.5) * 7.0;
    const ridgeDiag = gx * 0.48 - gz * 0.75;
    const crest = Math.exp(-ridgeDiag * ridgeDiag * 0.52) * 1.75;
    const contour = Math.sin(ridgeDiag * 3.4) * 0.1;
    const gy = crest + contour + Math.sin(gx * 0.9) * Math.cos(gz * 1.1) * 0.44 - 0.55;
    terrainPos[i3] = gx;
    terrainPos[i3 + 1] = gy;
    terrainPos[i3 + 2] = gz - 1.1;
    const crestHighlight = Math.min(1, Math.max(0, crest / 1.65));
    if (isDark) {
      terrainCol[i3] = 0.1 + crestHighlight * 0.89;
      terrainCol[i3 + 1] = 0.74 - crestHighlight * 0.25;
      terrainCol[i3 + 2] = 0.68 - crestHighlight * 0.52;
    } else {
      terrainCol[i3] = 0.04 + crestHighlight * 0.84;
      terrainCol[i3 + 1] = 0.45 - crestHighlight * 0.13;
      terrainCol[i3 + 2] = 0.41 - crestHighlight * 0.36;
    }

    // State 1 (Manifesto): Interlocking Double Community Helix Ribbon + Civic Bridges
    const angle = t * Math.PI * 6;
    const isBridge = i % 16 === 0;
    const strand = i % 2 === 0 ? 1 : -1;
    const radius = 1.68 + Math.sin(t * Math.PI * 3) * 0.32;
    const bridgeScale = isBridge ? seededUnit(i, 19) * 2 - 1 : strand;
    ribbonPos[i3] = (t - 0.5) * 9.8;
    ribbonPos[i3 + 1] = Math.sin(angle) * radius * 0.66 * bridgeScale;
    ribbonPos[i3 + 2] = Math.cos(angle) * radius * bridgeScale * 0.9;
    if (isDark) {
      if (strand > 0) {
        ribbonCol[i3] = 0.12;
        ribbonCol[i3 + 1] = 0.85;
        ribbonCol[i3 + 2] = 0.77;
      } else {
        ribbonCol[i3] = 0.99;
        ribbonCol[i3 + 1] = 0.5;
        ribbonCol[i3 + 2] = 0.16;
      }
    } else {
      if (strand > 0) {
        ribbonCol[i3] = 0.04;
        ribbonCol[i3 + 1] = 0.48;
        ribbonCol[i3 + 2] = 0.44;
      } else {
        ribbonCol[i3] = 0.86;
        ribbonCol[i3 + 1] = 0.31;
        ribbonCol[i3 + 2] = 0.04;
      }
    }

    // State 2 (Showcase Drives): 3D Tilted Pixel-Dissolving Frame Card
    const u = ((i % cols) / (cols - 1) - 0.5) * 7.4;
    const v = (Math.floor(i / cols) / Math.max(1, rows - 1) - 0.5) * 4.3;
    const edgeDist = Math.max(Math.abs(u / 3.7), Math.abs(v / 2.15));
    const scatter = edgeDist > 0.78 ? (edgeDist - 0.78) * 4.1 : 0;
    const theta = 0.34;
    latticePos[i3] = u * Math.cos(theta) + rx * scatter;
    latticePos[i3 + 1] = v + ry * scatter * 0.65;
    latticePos[i3 + 2] = -u * Math.sin(theta) + rz * scatter;
    const sparkMix = Math.min(1, scatter / 0.9);
    if (isDark) {
      latticeCol[i3] = 0.14 + sparkMix * 0.84;
      latticeCol[i3 + 1] = 0.8 - sparkMix * 0.3;
      latticeCol[i3 + 2] = 0.73 - sparkMix * 0.55;
    } else {
      latticeCol[i3] = 0.05 + sparkMix * 0.81;
      latticeCol[i3 + 1] = 0.46 - sparkMix * 0.15;
      latticeCol[i3 + 2] = 0.43 - sparkMix * 0.38;
    }

    // State 3 (Geofence / QR Pulse): Concentric Civic Radar Rings + Signal Pillars
    const ringIdx = i % 6;
    const ringR = 0.68 + ringIdx * 0.68;
    const ringA =
      (Math.floor(i / 6) / Math.max(1, Math.floor(count / 6))) * Math.PI * 2 +
      ringIdx * 0.35;
    const isPillar = i % 17 === 0;
    ripplePos[i3] = Math.cos(ringA) * ringR;
    ripplePos[i3 + 1] = isPillar
      ? seededUnit(i, 23) * 2.0 - 0.25
      : Math.sin(ringR * 2.2) * 0.32 - 0.52;
    ripplePos[i3 + 2] = Math.sin(ringA) * ringR;
    const evenRing = ringIdx % 2 === 0;
    if (isDark) {
      rippleCol[i3] = evenRing ? 0.12 : 0.98;
      rippleCol[i3 + 1] = evenRing ? 0.86 : 0.47;
      rippleCol[i3 + 2] = evenRing ? 0.78 : 0.18;
    } else {
      rippleCol[i3] = evenRing ? 0.04 : 0.86;
      rippleCol[i3 + 1] = evenRing ? 0.47 : 0.31;
      rippleCol[i3 + 2] = evenRing ? 0.44 : 0.04;
    }
  }

  return [
    { pos: terrainPos, col: terrainCol },
    { pos: ribbonPos, col: ribbonCol },
    { pos: latticePos, col: latticeCol },
    { pos: ripplePos, col: rippleCol },
    { pos: wordData.positions, col: wordData.colors }
  ];
}
