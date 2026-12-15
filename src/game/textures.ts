import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX > 1 || repeatY > 1) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic PRNG for crisp painterly grain
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Island polygon outline in world units (x in [-115, 115], z in [-115, 115])
 * matching Slide 1 (Key-Lento-Base-LowPoly.blend) curved diagonal peninsula.
 */
export const ISLAND_POLYGON: ReadonlyArray<[number, number]> = [
  [-86, 56],
  [-92, 42],
  [-86, 26],
  [-74, 14],
  [-62, 4],
  [-56, -12],
  [-42, -26],
  [-24, -40],
  [0, -54],
  [26, -62],
  [54, -64],
  [76, -58],
  [88, -46],
  [84, -32],
  [70, -24],
  [52, -20],
  [38, -14],
  [28, -2],
  [24, 12],
  [16, 24],
  [4, 34],
  [-12, 42],
  [-26, 48],
  [-40, 56],
  [-52, 68],
  [-66, 74],
  [-80, 68],
];

export function pointInPolygon(x: number, z: number, poly: ReadonlyArray<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distanceToPolygonEdge(
  x: number,
  z: number,
  poly: ReadonlyArray<[number, number]>
): number {
  let minD2 = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j][0];
    const az = poly[j][1];
    const bx = poly[i][0];
    const bz = poly[i][1];
    const abx = bx - ax;
    const abz = bz - az;
    const len2 = abx * abx + abz * abz;
    const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (len2 || 1)));
    const px = ax + abx * t;
    const pz = az + abz * t;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

/**
 * Computes stylized painterly island ground height.
 * World terrain plane covers [-120, 120] x [-120, 120].
 */
export function sampleIslandHeight(x: number, z: number): number {
  const inside = pointInPolygon(x, z, ISLAND_POLYGON);
  const edgeDist = distanceToPolygonEdge(x, z, ISLAND_POLYGON);
  if (!inside) {
    // Shallow underwater shelf sloping down into sea
    return Math.max(-2.6, -0.35 - edgeDist * 0.14);
  }
  // Gentle plateau up to 0.55m
  const shoreRamp = Math.min(1, edgeDist / 5.5);
  return 0.08 + shoreRamp * 0.48;
}

/**
 * 1024x1024 painterly island surface texture matching Slide 2–4 grass, beaches,
 * and Gull Landing sandy yard (#DFBA72) & northern beach (#E6CB8D).
 */
export function createIslandTerrainTexture(): THREE.CanvasTexture {
  const size = 1024;
  const [canvas, ctx] = makeCanvas(size, size);
  const rand = mulberry32(4216);

  // Base sandy underwater bed
  ctx.fillStyle = '#c8aa68';
  ctx.fillRect(0, 0, size, size);

  const worldToCanvas = (wx: number, wz: number): [number, number] => [
    ((wx + 120) / 240) * size,
    ((wz + 120) / 240) * size,
  ];

  // Beach outline (outer sandy ring)
  ctx.save();
  ctx.beginPath();
  ISLAND_POLYGON.forEach(([wx, wz], idx) => {
    const [cx, cy] = worldToCanvas(wx, wz);
    if (idx === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.closePath();
  ctx.fillStyle = '#e1c17a';
  ctx.fill();
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#d3b068';
  ctx.stroke();
  ctx.restore();

  // Inner tropical grass meadow clipped slightly inside island shore
  ctx.save();
  ctx.beginPath();
  ISLAND_POLYGON.forEach(([wx, wz], idx) => {
    const [cx, cy] = worldToCanvas(wx * 0.91, wz * 0.91);
    if (idx === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.closePath();
  ctx.clip();

  const grassGrad = ctx.createLinearGradient(0, 0, size, size);
  grassGrad.addColorStop(0, '#4f963d');
  grassGrad.addColorStop(0.5, '#5da645');
  grassGrad.addColorStop(1, '#478b37');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, 0, size, size);

  // Painterly grass blotches
  for (let i = 0; i < 480; i++) {
    const bx = rand() * size;
    const by = rand() * size;
    const r = 10 + rand() * 34;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(119, 191, 78, 0.22)' : 'rgba(42, 102, 34, 0.18)';
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Northern sandy beach ("Bãi cát phía nam/bắc" from Slide 1)
  ctx.save();
  ctx.beginPath();
  const [nbx, nby] = worldToCanvas(-4, -44);
  ctx.ellipse(nbx, nby, 150, 44, -0.32, 0, Math.PI * 2);
  ctx.fillStyle = '#e6c988';
  ctx.fill();
  ctx.restore();

  // Gull Landing sandy yard (exact Slide 2 warm golden sand around workshop & ice cream van)
  ctx.save();
  const [gx, gy] = worldToCanvas(-18, 12);
  const yardGrad = ctx.createRadialGradient(gx, gy, 16, gx, gy, 108);
  yardGrad.addColorStop(0, '#dfb86f');
  yardGrad.addColorStop(0.72, '#d9b168');
  yardGrad.addColorStop(1, 'rgba(217, 177, 104, 0)');
  ctx.fillStyle = yardGrad;
  ctx.beginPath();
  ctx.ellipse(gx, gy, 112, 86, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Dirt lane connecting yard east to main road & west to creek
  ctx.strokeStyle = '#d6ae63';
  ctx.lineCap = 'round';
  ctx.lineWidth = 34;
  ctx.beginPath();
  const [lx1, ly1] = worldToCanvas(-34, 16);
  const [lx2, ly2] = worldToCanvas(-4, 10);
  const [lx3, ly3] = worldToCanvas(8, 2);
  ctx.moveTo(lx1, ly1);
  ctx.quadraticCurveTo(lx2, ly2, lx3, ly3);
  ctx.stroke();
  ctx.restore();

  // Subtle pixel-painterly texture noise across entire map
  for (let i = 0; i < 4200; i++) {
    const nx = rand() * size;
    const ny = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(nx, ny, 3, 3);
  }

  return toTexture(canvas, 1, 1);
}

export function createAsphaltTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(991);

  ctx.fillStyle = '#33363e';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle shoulder curb edges
  ctx.fillStyle = '#4c4f58';
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(244, 0, 12, 256);
  ctx.fillStyle = '#25272e';
  ctx.fillRect(12, 0, 4, 256);
  ctx.fillRect(240, 0, 4, 256);

  // Grain
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }

  // Center dashed white road stripe
  ctx.fillStyle = '#e7e8eb';
  for (let y = 12; y < 256; y += 64) {
    ctx.fillRect(124, y, 8, 34);
  }

  return toTexture(canvas, 1, 1);
}

export function createCrosswalkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#343740';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f2f3f5';
  for (let x = 10; x < 120; x += 22) {
    ctx.fillRect(x, 12, 12, 104);
  }
  return toTexture(canvas);
}

export function createWoodPlankTexture(baseHex = '#9c683d', seamHex = '#5f3b20'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(303);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,235,205,0.08)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = seamHex;
    ctx.fillRect(0, y + 30, 256, 2);
    const jointX = Math.floor(rand() * 180) + 32;
    ctx.fillRect(jointX, y, 2, 30);
  }
  return toTexture(canvas, 2, 2);
}

export function createCorrugatedRoofTexture(colorHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 5, 0, 3, 128);
  }
  return toTexture(canvas, 2, 2);
}

export function createCoastalWallTexture(
  wallHex: string,
  trimHex = '#f4f0e4',
  withDoor = true
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 256, 128);

  // Horizontal clapboard planks
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y + 14, 256, 2);
  }

  // Dark foundation shadow
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 114, 256, 14);

  // Windows
  const drawWindow = (wx: number, wy: number, ww: number, wh: number) => {
    ctx.fillStyle = trimHex;
    ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
    ctx.fillStyle = '#2c424c';
    ctx.fillRect(wx, wy, ww, wh);
    ctx.fillStyle = 'rgba(130, 224, 224, 0.35)';
    ctx.fillRect(wx + 2, wy + 2, ww * 0.4, wh - 4);
    ctx.fillStyle = trimHex;
    ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
    ctx.fillRect(wx, wy + wh / 2 - 1, ww, 2);
  };

  drawWindow(28, 34, 42, 40);
  drawWindow(186, 34, 42, 40);

  if (withDoor) {
    ctx.fillStyle = trimHex;
    ctx.fillRect(104, 42, 48, 86);
    ctx.fillStyle = '#4e3524';
    ctx.fillRect(108, 46, 40, 82);
    ctx.fillStyle = '#e7c15a';
    ctx.fillRect(138, 86, 5, 5);
  } else {
    drawWindow(107, 34, 42, 40);
  }

  return toTexture(canvas);
}

export function createStripedAwningTexture(
  stripeA = '#e86a28',
  stripeB = '#fff5e4'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  const stripes = 8;
  const w = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
    ctx.fillRect(i * w, 0, w + 1, 128);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(0, 110, 256, 18);
  return toTexture(canvas);
}

export function createIceCreamVanSideTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  // Top white half
  ctx.fillStyle = '#fcf5f8';
  ctx.fillRect(0, 0, 256, 66);
  // Bottom pastel pink half (#EB89BC)
  ctx.fillStyle = '#eb89bc';
  ctx.fillRect(0, 66, 256, 62);
  // Accent stripe
  ctx.fillStyle = '#f6bad8';
  ctx.fillRect(0, 60, 256, 8);
  // Serving window & cab window
  ctx.fillStyle = '#25323b';
  ctx.fillRect(18, 16, 68, 40);
  ctx.fillStyle = '#7bd3e4';
  ctx.fillRect(22, 20, 60, 32);

  // Serving hatch
  ctx.fillStyle = '#e2d7dc';
  ctx.fillRect(108, 16, 98, 44);
  ctx.fillStyle = '#332830';
  ctx.fillRect(114, 22, 86, 32);
  // Pink-white striped mini awning trim
  for (let x = 110; x < 204; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? '#eb5f9e' : '#ffffff';
    ctx.fillRect(x, 12, 16, 8);
  }
  return toTexture(canvas);
}

export function createIceCreamVanFrontTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#fcf5f8';
  ctx.fillRect(0, 0, 128, 66);
  ctx.fillStyle = '#eb89bc';
  ctx.fillRect(0, 66, 128, 62);
  // Windshield
  ctx.fillStyle = '#27343d';
  ctx.fillRect(14, 14, 100, 44);
  ctx.fillStyle = '#89dbe8';
  ctx.fillRect(18, 18, 92, 36);
  // Headlights + grille
  ctx.fillStyle = '#fff3b8';
  ctx.fillRect(16, 78, 22, 16);
  ctx.fillRect(90, 78, 22, 16);
  ctx.fillStyle = '#cfd4da';
  ctx.fillRect(46, 82, 36, 14);
  ctx.fillStyle = '#3c4047';
  ctx.fillRect(8, 108, 112, 14);
  return toTexture(canvas);
}

export function createBasketballBackboardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 96);
  ctx.fillStyle = '#f8f8f5';
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = '#22252a';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 90);
  ctx.strokeStyle = '#e03e2d';
  ctx.lineWidth = 5;
  ctx.strokeRect(42, 36, 44, 34);
  return toTexture(canvas);
}

/**
 * Hand-inked tropical palm frond texture (#182018 bold outline + layered greens)
 * for authentic Slide 2–4 foliage style.
 */
export function createInkPalmFrondTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.clearRect(0, 0, 256, 128);

  ctx.save();
  // Outer thick black ink silhouette
  ctx.fillStyle = '#151c16';
  ctx.beginPath();
  ctx.moveTo(8, 64);
  ctx.quadraticCurveTo(96, 10, 246, 56);
  ctx.quadraticCurveTo(136, 106, 8, 64);
  ctx.fill();

  // Jagged leaflets along top & bottom edges
  for (let i = 28; i < 230; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 62);
    ctx.lineTo(i + 12, 18 + (i > 150 ? (i - 150) * 0.25 : 0));
    ctx.lineTo(i + 20, 62);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(i, 66);
    ctx.lineTo(i + 10, 108 - (i > 150 ? (i - 150) * 0.22 : 0));
    ctx.lineTo(i + 18, 66);
    ctx.fill();
  }

  // Green inner fill
  const fillGrad = ctx.createLinearGradient(0, 20, 240, 100);
  fillGrad.addColorStop(0, '#4ea93b');
  fillGrad.addColorStop(0.6, '#7bd548');
  fillGrad.addColorStop(1, '#98ea58');
  ctx.fillStyle = fillGrad;
  for (let i = 31; i < 226; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 63);
    ctx.lineTo(i + 10, 26 + (i > 150 ? (i - 150) * 0.24 : 0));
    ctx.lineTo(i + 16, 63);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(i, 66);
    ctx.lineTo(i + 8, 100 - (i > 150 ? (i - 150) * 0.2 : 0));
    ctx.lineTo(i + 14, 66);
    ctx.fill();
  }

  // Center spine
  ctx.fillStyle = '#367c2b';
  ctx.fillRect(10, 60, 215, 7);
  ctx.restore();

  return toTexture(canvas);
}

/**
 * Hand-inked puffy rounded tree canopy texture (Slides 2–5 bold black ink border).
 */
export function createInkPuffyTreeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const puffs: Array<[number, number, number]> = [
    [128, 128, 72],
    [82, 106, 46],
    [172, 108, 46],
    [128, 74, 48],
    [76, 152, 44],
    [176, 152, 44],
    [128, 174, 46],
  ];

  // Outer black ink outline
  ctx.fillStyle = '#141b14';
  for (const [x, y, r] of puffs) {
    ctx.beginPath();
    ctx.arc(x, y, r + 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep green shadow base
  ctx.fillStyle = '#2e7128';
  for (const [x, y, r] of puffs) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mid bright leaf fill
  ctx.fillStyle = '#5bb83e';
  for (const [x, y, r] of puffs) {
    ctx.beginPath();
    ctx.arc(x - 3, y - 5, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit lime highlights
  ctx.fillStyle = '#8ee64c';
  const highlights: Array<[number, number, number]> = [
    [120, 68, 28],
    [82, 98, 24],
    [164, 100, 22],
    [126, 118, 30],
  ];
  for (const [x, y, r] of highlights) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return toTexture(canvas);
}

export function createInkGrassTuftTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  const blades: Array<[number, number, number, number]> = [
    [32, 118, 14, 46],
    [50, 118, 38, 26],
    [66, 118, 66, 20],
    [82, 118, 96, 30],
    [98, 118, 114, 52],
  ];

  ctx.lineCap = 'round';
  // Black ink border
  ctx.strokeStyle = '#161e16';
  ctx.lineWidth = 14;
  for (const [x1, y1, x2, y2] of blades) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y2 + 12, x2, y2);
    ctx.stroke();
  }

  // Bright green blades
  ctx.strokeStyle = '#6ec745';
  ctx.lineWidth = 7;
  for (const [x1, y1, x2, y2] of blades) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y2 + 12, x2, y2);
    ctx.stroke();
  }

  return toTexture(canvas);
}

/**
 * Custom animated tropical emerald-turquoise water shader matching Slides 2–4:
 * shallow glowing coastal teal (#2BBFB1) -> mid emerald (#179C90) -> deep sea (#0C6D69)
 * with subtle animated sunlit water ripples & gentle foam edge.
 */
export function createWaterShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTint: { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTint;
      varying vec2 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 p = vWorldPos;
        // Distance from island center-ish diagonal for shallow coastal glow
        float distCoast = length((p - vec2(4.0, -4.0)) * vec2(0.75, 1.05));
        float shallowMask = smoothstep(135.0, 35.0, distCoast);

        vec3 deepSea = vec3(0.045, 0.42, 0.41);
        vec3 midSea  = vec3(0.095, 0.62, 0.57);
        vec3 shallow = vec3(0.18, 0.76, 0.69);
        vec3 baseCol = mix(deepSea, midSea, smoothstep(0.0, 0.55, shallowMask));
        baseCol = mix(baseCol, shallow, smoothstep(0.45, 1.0, shallowMask));

        // Dual scrolling caustic waves
        float n1 = noise(p * 0.14 + vec2(uTime * 0.32, uTime * 0.18));
        float n2 = noise(p * 0.28 - vec2(uTime * 0.22, -uTime * 0.26));
        float wave = n1 * 0.6 + n2 * 0.4;

        float glint = smoothstep(0.70, 0.92, wave);
        vec3 col = baseCol + vec3(0.08, 0.16, 0.14) * (wave - 0.4) + vec3(0.24, 0.32, 0.30) * glint;

        gl_FragColor = vec4(col * uTint, 1.0);
      }
    `,
  });
}
