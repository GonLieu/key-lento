import { ISLAND_POLYGON } from './textures';
import { MAIN_ROAD_LOOP, TOWN_BRANCH_ROAD, WORLD_POIS } from './world';
import { GameState } from './types';

function drawPolyline(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<{ x: number; z: number }>,
  toCanvas: (wx: number, wz: number) => [number, number],
  closed: boolean
): void {
  ctx.beginPath();
  pts.forEach((p, idx) => {
    const [cx, cy] = toCanvas(p.x, p.z);
    if (idx === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  if (closed) ctx.closePath();
  ctx.stroke();
}

/**
 * Renders the bottom-left GTA-style dark minimap (#14141B) with #3D3B47 roads,
 * glowing magenta GPS route (#F54BA0), white POI dots, and player chevron.
 */
export function renderMinimap(canvas: HTMLCanvasElement, state: GameState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const px = state.player.x;
  const pz = state.player.z;
  const scale = 2.05; // pixels per world unit

  const toCanvas = (wx: number, wz: number): [number, number] => [
    w * 0.5 + (wx - px) * scale,
    h * 0.5 + (wz - pz) * scale,
  ];

  // Background (#14141B)
  ctx.fillStyle = '#14141b';
  ctx.fillRect(0, 0, w, h);

  // Subtle island landmass fill (#1c1d26)
  ctx.save();
  ctx.beginPath();
  ISLAND_POLYGON.forEach(([ix, iz], idx) => {
    const [cx, cy] = toCanvas(ix, iz);
    if (idx === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.closePath();
  ctx.fillStyle = '#20212b';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.stroke();
  ctx.restore();

  // Roads (#3D3B47)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#3d3b47';
  ctx.lineWidth = 11;
  drawPolyline(ctx, MAIN_ROAD_LOOP, toCanvas, true);
  ctx.lineWidth = 9;
  drawPolyline(ctx, TOWN_BRANCH_ROAD, toCanvas, false);
  ctx.restore();

  // Glowing Magenta GPS Route Line (#F54BA0) to active waypoint
  const targetPoi = WORLD_POIS.find((p) => p.id === state.selectedGpsPoiId) ?? WORLD_POIS[2];
  if (targetPoi) {
    const [sx, sy] = toCanvas(px, pz);
    const [tx, ty] = toCanvas(targetPoi.x, targetPoi.z);
    // Subtle elbow midpoint along road direction
    const midWx = (px + targetPoi.x) * 0.5 + 3;
    const midWz = (pz + targetPoi.z) * 0.5 - 3;
    const [mx, my] = toCanvas(midWx, midWz);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#f54ba0';
    ctx.shadowBlur = 9;
    ctx.strokeStyle = '#f54ba0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, tx, ty);
    ctx.stroke();
    ctx.restore();
  }

  // POI white dots
  for (const poi of WORLD_POIS) {
    const [dx, dy] = toCanvas(poi.x, poi.z);
    if (dx < -10 || dx > w + 10 || dy < -10 || dy > h + 10) continue;
    const isTarget = poi.id === state.selectedGpsPoiId;
    ctx.beginPath();
    ctx.arc(dx, dy, isTarget ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = isTarget ? '#f54ba0' : '#ffffff';
    ctx.fill();
    if (isTarget) {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }

  // Player white-ring chevron in center
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20, 20, 27, 0.9)';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.rotate(-state.player.rotY + Math.PI);
  ctx.beginPath();
  ctx.moveTo(0, -4.5);
  ctx.lineTo(3.8, 3.8);
  ctx.lineTo(0, 1.8);
  ctx.lineTo(-3.8, 3.8);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // "N" indicator badge at bottom-left of minimap (Slide 2 exact position)
  ctx.save();
  ctx.beginPath();
  ctx.arc(14, h - 14, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.fillStyle = '#d9dde6';
  ctx.font = '700 9px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 14, h - 13.5);
  ctx.restore();
}

/**
 * Full-screen Island Map Modal styled directly like Slide 1's Blender top-down map
 * (#2f454c dark sea, #9e9b87 sandy island peninsula, #3c3d42 road loops).
 */
export function renderFullMap(canvas: HTMLCanvasElement, state: GameState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const toCanvas = (wx: number, wz: number): [number, number] => [
    ((wx + 108) / 216) * w,
    ((wz + 82) / 170) * h,
  ];

  // Dark teal-slate Blender viewport sea (#2f454c)
  ctx.fillStyle = '#2b4148';
  ctx.fillRect(0, 0, w, h);

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Island peninsula silhouette (#9e9b87)
  ctx.save();
  ctx.beginPath();
  ISLAND_POLYGON.forEach(([ix, iz], idx) => {
    const [cx, cy] = toCanvas(ix, iz);
    if (idx === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.closePath();
  ctx.fillStyle = '#9e9b87';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#c5be9f';
  ctx.stroke();
  ctx.restore();

  // Road spine (#3c3d42)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#3c3d42';
  ctx.lineWidth = 9;
  drawPolyline(ctx, MAIN_ROAD_LOOP, toCanvas, true);
  ctx.lineWidth = 7;
  drawPolyline(ctx, TOWN_BRANCH_ROAD, toCanvas, false);
  ctx.restore();

  // GPS route line
  const targetPoi = WORLD_POIS.find((p) => p.id === state.selectedGpsPoiId);
  if (targetPoi) {
    const [px, py] = toCanvas(state.player.x, state.player.z);
    const [tx, ty] = toCanvas(targetPoi.x, targetPoi.z);
    ctx.save();
    ctx.strokeStyle = '#f54ba0';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.restore();
  }

  // POIs with clean non-overlapping label offsets
  const labelOffsets: Record<string, [number, number]> = {
    workshop: [-18, -12],
    hoop: [-26, 15],
    mobile_shop: [6, -12],
    bait_shop: [-24, 15],
    pier: [20, 12],
    boathouse: [24, -10],
    marina_pier: [12, -12],
    speedboat_dock: [14, 16],
  };

  for (const poi of WORLD_POIS) {
    const [dx, dy] = toCanvas(poi.x, poi.z);
    const active = poi.id === state.selectedGpsPoiId;
    ctx.beginPath();
    ctx.arc(dx, dy, active ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = active ? '#f54ba0' : '#f2c94c';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#14141b';
    ctx.stroke();

    const [ox, oy] = labelOffsets[poi.id] ?? [0, -10];
    ctx.font = '600 10.5px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20, 20, 27, 0.8)';
    ctx.fillText(poi.name, dx + ox + 1, dy + oy + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(poi.name, dx + ox, dy + oy);
  }

  // Player dot
  const [plx, ply] = toCanvas(state.player.x, state.player.z);
  ctx.beginPath();
  ctx.arc(plx, ply, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#1ca8be';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}
