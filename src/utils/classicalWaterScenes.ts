/**
 * Procedural Classical Oil-Painting Plate Generator (1280x720)
 * Renders rich museum-grade painterly compositions for the 5 water-foundation chapters
 * so the WebGL halftone-dot & mosaic dissolve stage looks captivating immediately,
 * while users can seamlessly drop in their own classical images or short videos.
 */

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function paintCumulusCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scaleX: number,
  scaleY: number,
  rand: () => number,
  tintTop = 'rgba(255, 251, 244, 0.72)',
  tintBase = 'rgba(130, 168, 212, 0.28)'
) {
  ctx.save();
  // Soft atmospheric cloud base haze
  const haze = ctx.createRadialGradient(cx, cy + scaleY * 0.14, scaleY * 0.1, cx, cy, scaleX * 1.05);
  haze.addColorStop(0, 'rgba(244, 248, 254, 0.42)');
  haze.addColorStop(0.55, tintBase);
  haze.addColorStop(1, 'rgba(120, 160, 210, 0)');
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.ellipse(cx, cy + scaleY * 0.08, scaleX * 1.05, scaleY * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Overlapping horizontal painterly cumulus billows (continuous bank, not separate balls)
  const billows = 28;
  for (let i = 0; i < billows; i++) {
    const t = i / (billows - 1);
    const spread = (t - 0.5) * 1.55;
    const arch = Math.cos(spread * Math.PI * 0.62);
    const px = cx + spread * scaleX + (rand() - 0.5) * scaleX * 0.16;
    const py = cy - arch * scaleY * 0.34 + (rand() - 0.5) * scaleY * 0.22;
    const rx = (0.28 + rand() * 0.26) * scaleX * (0.65 + arch * 0.45);
    const ry = (0.36 + rand() * 0.28) * scaleY * (0.65 + arch * 0.45);

    const grad = ctx.createRadialGradient(px - rx * 0.12, py - ry * 0.24, ry * 0.06, px, py, Math.max(rx, ry));
    grad.addColorStop(0, tintTop);
    grad.addColorStop(0.45, 'rgba(242, 246, 252, 0.36)');
    grad.addColorStop(1, 'rgba(155, 190, 226, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function paintCanvasPatina(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const rand = seededRandom(seed);
  ctx.save();
  // Subtle painterly impasto strokes
  for (let i = 0; i < 420; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 18 + rand() * 44;
    const angle = -0.35 + rand() * 0.7;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,250,240,0.032)' : 'rgba(16,32,72,0.035)';
    ctx.lineWidth = 1 + rand() * 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }
  // Museum vignette frame
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.24, w * 0.5, h * 0.5, w * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(0.75, 'rgba(11,22,52,0.14)');
  vig.addColorStop(1, 'rgba(8,16,40,0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function paintMountainRange(
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  amp: number,
  colorTop: string,
  colorBot: string,
  seed: number
) {
  const rand = seededRandom(seed);
  const grad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + 140);
  grad.addColorStop(0, colorTop);
  grad.addColorStop(1, colorBot);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, baseY + 260);
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w;
    const ridge =
      Math.sin(i * 0.62 + seed) * amp * 0.52 +
      Math.cos(i * 1.35 + seed * 0.3) * amp * 0.28 +
      (rand() - 0.5) * amp * 0.22;
    ctx.lineTo(x, baseY - Math.abs(ridge));
  }
  ctx.lineTo(w, baseY + 260);
  ctx.closePath();
  ctx.fill();
}

/** Scene 1: Sunlit Limestone Aqueduct & Levitating Lapis Water Sphere */
function paintSceneSource(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = seededRandom(101);
  // Classical cerulean sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, '#2B6CB8');
  sky.addColorStop(0.42, '#4F8FD6');
  sky.addColorStop(0.78, '#9CC5EC');
  sky.addColorStop(1, '#DCEAF6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sculptural clouds
  paintCumulusCloud(ctx, w * 0.16, h * 0.24, 210, 96, rand);
  paintCumulusCloud(ctx, w * 0.82, h * 0.22, 240, 105, rand);
  paintCumulusCloud(ctx, w * 0.48, h * 0.15, 190, 74, rand);
  paintCumulusCloud(ctx, w * 0.74, h * 0.44, 175, 68, rand);

  // Distant atmospheric Zagros hills
  paintMountainRange(ctx, w, h * 0.64, 115, '#6C8FB5', '#46678E', 11);
  paintMountainRange(ctx, w, h * 0.72, 85, '#597489', '#384F63', 23);

  // Valley turquoise river
  const river = ctx.createLinearGradient(0, h * 0.68, 0, h);
  river.addColorStop(0, '#4E8FB2');
  river.addColorStop(0.45, '#255F8C');
  river.addColorStop(1, '#123659');
  ctx.fillStyle = river;
  ctx.fillRect(0, h * 0.69, w, h * 0.31);

  // Shimmering sunlight reflection on river
  for (let i = 0; i < 48; i++) {
    const ry = h * 0.72 + rand() * h * 0.26;
    const rx = w * 0.25 + rand() * w * 0.5;
    const rw = 26 + rand() * 88;
    ctx.fillStyle = `rgba(225, 244, 255, ${0.14 + rand() * 0.24})`;
    ctx.fillRect(rx, ry, rw, 2 + rand() * 2);
  }

  // Classical Limestone Aqueduct spanning valley
  const aqTop = h * 0.54;
  const aqBot = h * 0.86;
  const stoneGrad = ctx.createLinearGradient(0, aqTop, 0, aqBot);
  stoneGrad.addColorStop(0, '#E3D4B8');
  stoneGrad.addColorStop(0.5, '#C5AE8A');
  stoneGrad.addColorStop(1, '#7D684E');
  ctx.fillStyle = stoneGrad;

  // Aqueduct piers & arches
  const archCount = 7;
  const span = w / archCount;
  ctx.beginPath();
  ctx.rect(0, aqTop, w, 34);
  ctx.fill();

  for (let i = 0; i < archCount; i++) {
    const x0 = i * span;
    const pierW = 36;
    ctx.fillStyle = stoneGrad;
    ctx.fillRect(x0 - pierW * 0.5, aqTop + 28, pierW, aqBot - aqTop);

    // Arch spandrel fill
    const cx = x0 + span * 0.5;
    const archR = (span - pierW) * 0.5;
    ctx.beginPath();
    ctx.moveTo(x0 + pierW * 0.5, aqTop + 28);
    ctx.lineTo(x0 + span - pierW * 0.5, aqTop + 28);
    ctx.lineTo(x0 + span - pierW * 0.5, aqTop + 28 + archR);
    ctx.arc(cx, aqTop + 28 + archR, archR, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();

    // Warm sunlit arch rim highlight
    ctx.strokeStyle = 'rgba(255, 245, 224, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, aqTop + 28 + archR, archR - 1, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  // Dark cypress silhouettes framing foreground banks
  ctx.fillStyle = '#1E3337';
  const banks = [
    [w * 0.04, h * 0.82, 22, 128],
    [w * 0.09, h * 0.85, 18, 108],
    [w * 0.91, h * 0.84, 24, 134],
    [w * 0.96, h * 0.81, 20, 120],
  ];
  for (const [bx, by, bw, bh] of banks) {
    ctx.beginPath();
    ctx.ellipse(bx, by, bw, bh, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Centerpiece: Levitating Faceted Lapis-Water Sphere (iconic symbolic object)
  const sx = w * 0.54;
  const sy = h * 0.35;
  const sr = 84;

  // Radiant golden-cerulean aura
  const halo = ctx.createRadialGradient(sx, sy, sr * 0.7, sx, sy, sr * 2.1);
  halo.addColorStop(0, 'rgba(218, 238, 255, 0.55)');
  halo.addColorStop(0.5, 'rgba(130, 190, 245, 0.18)');
  halo.addColorStop(1, 'rgba(40, 90, 170, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, sr * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Golden astrolabe meridian ring around sphere
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 198, 130, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(sx, sy, sr * 1.42, sr * 0.42, -0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Lapis & crystal water orb
  const orb = ctx.createRadialGradient(sx - sr * 0.34, sy - sr * 0.36, sr * 0.08, sx, sy, sr);
  orb.addColorStop(0, '#EBF7FF');
  orb.addColorStop(0.22, '#62B6F2');
  orb.addColorStop(0.62, '#1D4FA0');
  orb.addColorStop(0.88, '#102460');
  orb.addColorStop(1, '#2E6BC2');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.fill();

  // Internal caustic wave sheen
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.clip();
  const caustic = ctx.createLinearGradient(sx - sr, sy + sr * 0.1, sx + sr, sy + sr * 0.7);
  caustic.addColorStop(0, 'rgba(180, 235, 255, 0)');
  caustic.addColorStop(0.5, 'rgba(180, 235, 255, 0.42)');
  caustic.addColorStop(1, 'rgba(255, 245, 210, 0.25)');
  ctx.fillStyle = caustic;
  ctx.beginPath();
  ctx.ellipse(sx + 8, sy + 28, sr * 0.9, sr * 0.36, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.ellipse(sx - sr * 0.32, sy - sr * 0.35, sr * 0.2, sr * 0.11, -0.55, 0, Math.PI * 2);
  ctx.fill();

  paintCanvasPatina(ctx, w, h, 101);
}

/** Scene 2: Sunlit Infiltration Terrace & Subterranean Qanat Basin */
function paintSceneInfiltration(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = seededRandom(202);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  sky.addColorStop(0, '#2A639E');
  sky.addColorStop(0.5, '#599AC7');
  sky.addColorStop(1, '#E8DFCC');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  paintCumulusCloud(ctx, w * 0.24, h * 0.18, 220, 82, rand);
  paintCumulusCloud(ctx, w * 0.78, h * 0.2, 235, 88, rand);

  // Soft sunlit rain curtains
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 244, 255, 0.16)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 85; i++) {
    const rx = rand() * w;
    const ry = h * 0.18 + rand() * h * 0.35;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 14, ry + 78);
    ctx.stroke();
  }
  ctx.restore();

  // Classical terraced limestone amphitheater + ochre soil strata cross-section
  const layers = [
    { y: h * 0.52, c1: '#D9C5A0', c2: '#B89B6E' },
    { y: h * 0.64, c1: '#A88357', c2: '#805E3B' },
    { y: h * 0.77, c1: '#6D5239', c2: '#46362B' },
    { y: h * 0.89, c1: '#234A6E', c2: '#132D49' }, // saturated aquifer water table
  ];

  layers.forEach((layer, idx) => {
    const lg = ctx.createLinearGradient(0, layer.y, 0, h);
    lg.addColorStop(0, layer.c1);
    lg.addColorStop(1, layer.c2);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, layer.y);
    for (let x = 0; x <= w; x += 64) {
      const wave = Math.sin(x * 0.006 + idx * 1.4) * 14 + Math.cos(x * 0.015) * 6;
      ctx.lineTo(x, layer.y + wave);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  });

  // Glowing percolation veins descending into the aquifer
  for (let i = 0; i < 9; i++) {
    const vx = w * 0.16 + (i / 8) * w * 0.68;
    const vg = ctx.createLinearGradient(vx, h * 0.52, vx, h * 0.94);
    vg.addColorStop(0, 'rgba(130, 218, 240, 0.55)');
    vg.addColorStop(0.7, 'rgba(56, 189, 248, 0.38)');
    vg.addColorStop(1, 'rgba(14, 165, 233, 0.72)');
    ctx.strokeStyle = vg;
    ctx.lineWidth = 2.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(vx, h * 0.53);
    ctx.bezierCurveTo(vx - 18, h * 0.66, vx + 22, h * 0.78, vx - 6, h * 0.94);
    ctx.stroke();
  }

  // Centerpiece: Classical Persian Qanat Stone Cistern & Gilded Brass Rain-Gauge Obelisk
  const cx = w * 0.5;
  const cy = h * 0.52;
  // Reflective stone pool
  const pool = ctx.createRadialGradient(cx, cy + 8, 12, cx, cy + 8, 195);
  pool.addColorStop(0, '#7DD3FC');
  pool.addColorStop(0.5, '#1D6FA5');
  pool.addColorStop(1, '#1E3A5F');
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 12, 185, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Travertine coping rim
  ctx.strokeStyle = '#EDE0C8';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 12, 188, 36, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Brass hydraulic gauge obelisk rising from terrace
  const brass = ctx.createLinearGradient(cx - 28, cy - 170, cx + 28, cy + 10);
  brass.addColorStop(0, '#F7E2B4');
  brass.addColorStop(0.45, '#C89B4B');
  brass.addColorStop(1, '#6E4F1D');
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 175);
  ctx.lineTo(cx + 28, cy - 140);
  ctx.lineTo(cx + 22, cy + 6);
  ctx.lineTo(cx - 22, cy + 6);
  ctx.lineTo(cx - 28, cy - 140);
  ctx.closePath();
  ctx.fill();

  // Graduated measurement ticks on brass gauge
  ctx.strokeStyle = 'rgba(255, 248, 226, 0.75)';
  ctx.lineWidth = 1.6;
  for (let t = 0; t < 8; t++) {
    const ty = cy - 125 + t * 16;
    ctx.beginPath();
    ctx.moveTo(cx - 10, ty);
    ctx.lineTo(cx + 10, ty);
    ctx.stroke();
  }

  paintCanvasPatina(ctx, w, h, 202);
}

/** Scene 3: Panoramic Watershed Basin & Silver River Confluence */
function paintSceneWatershed(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = seededRandom(303);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.54);
  sky.addColorStop(0, '#23599E');
  sky.addColorStop(0.45, '#4A89CE');
  sky.addColorStop(0.82, '#A7CBEB');
  sky.addColorStop(1, '#E6EFF8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  paintCumulusCloud(ctx, w * 0.2, h * 0.18, 240, 88, rand);
  paintCumulusCloud(ctx, w * 0.62, h * 0.14, 210, 76, rand);
  paintCumulusCloud(ctx, w * 0.88, h * 0.24, 180, 72, rand);

  // Layered golden-age mountain basin
  paintMountainRange(ctx, w, h * 0.54, 145, '#8BA9C7', '#537397', 31);
  paintMountainRange(ctx, w, h * 0.62, 108, '#7A8C6E', '#4C5E49', 47);
  paintMountainRange(ctx, w, h * 0.73, 72, '#8F7B58', '#524937', 59);

  // Sweeping valley floor
  const valley = ctx.createLinearGradient(0, h * 0.58, 0, h);
  valley.addColorStop(0, '#6F805E');
  valley.addColorStop(0.5, '#596649');
  valley.addColorStop(1, '#313C2E');
  ctx.fillStyle = valley;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // Braided luminous silver-cerulean watershed tributaries converging at center
  const drawStream = (pts: [number, number][], startW: number, endW: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const frac = i / (pts.length - 1);
      ctx.strokeStyle = '#B8E0F7';
      ctx.lineWidth = startW + (endW - startW) * frac;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.strokeStyle = '#3B82B8';
      ctx.lineWidth = Math.max(2, (startW + (endW - startW) * frac) * 0.56);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  };

  drawStream(
    [
      [w * 0.16, h * 0.56],
      [w * 0.29, h * 0.63],
      [w * 0.44, h * 0.69],
      [w * 0.52, h * 0.74],
    ],
    4,
    24
  );
  drawStream(
    [
      [w * 0.82, h * 0.57],
      [w * 0.69, h * 0.64],
      [w * 0.58, h * 0.70],
      [w * 0.52, h * 0.74],
    ],
    4,
    22
  );
  drawStream(
    [
      [w * 0.52, h * 0.74],
      [w * 0.44, h * 0.82],
      [w * 0.56, h * 0.91],
      [w * 0.48, h * 1.02],
    ],
    26,
    78
  );

  // Foreground Classical Marble Observatory Balustrade framing the basin
  const balY = h * 0.88;
  const marble = ctx.createLinearGradient(0, balY, 0, h);
  marble.addColorStop(0, '#EFE6D5');
  marble.addColorStop(0.5, '#CBBBA0');
  marble.addColorStop(1, '#7D6E59');
  ctx.fillStyle = marble;
  ctx.fillRect(0, balY, w, 16);
  ctx.fillRect(0, h - 18, w, 18);

  const postCount = 16;
  for (let i = 0; i <= postCount; i++) {
    const px = (i / postCount) * w;
    ctx.fillStyle = marble;
    ctx.fillRect(px - 7, balY + 14, 14, h - balY - 30);
  }

  paintCanvasPatina(ctx, w, h, 303);
}

/** Scene 4: Grand Masonry Weir Bridge & Standing Hydraulic Jump */
function paintSceneHydraulics(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = seededRandom(404);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  sky.addColorStop(0, '#1D4E8F');
  sky.addColorStop(0.45, '#4684C9');
  sky.addColorStop(0.85, '#B2D3EE');
  sky.addColorStop(1, '#F3E5CF');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  paintCumulusCloud(ctx, w * 0.25, h * 0.2, 230, 88, rand);
  paintCumulusCloud(ctx, w * 0.77, h * 0.17, 250, 96, rand);

  // Golden sunbeams descending over masonry weir
  ctx.save();
  const beam = ctx.createLinearGradient(w * 0.5, 0, w * 0.5, h * 0.85);
  beam.addColorStop(0, 'rgba(255, 244, 214, 0.30)');
  beam.addColorStop(1, 'rgba(255, 244, 214, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(w * 0.38, 0);
  ctx.lineTo(w * 0.62, 0);
  ctx.lineTo(w * 0.84, h * 0.88);
  ctx.lineTo(w * 0.16, h * 0.88);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Grand Vaulted Persian Travertine Weir Bridge (Khaju / Band-e Kaisar homage)
  const bridgeY = h * 0.42;
  const bridgeH = h * 0.26;
  const travertine = ctx.createLinearGradient(0, bridgeY, 0, bridgeY + bridgeH);
  travertine.addColorStop(0, '#E8D6B5');
  travertine.addColorStop(0.55, '#C3A272');
  travertine.addColorStop(1, '#7A5D3B');
  ctx.fillStyle = travertine;
  ctx.fillRect(0, bridgeY, w, bridgeH);

  // Pointed Persian iwans / spillway arches
  const bays = 7;
  const bayW = w / bays;
  for (let i = 0; i < bays; i++) {
    const bx = i * bayW + bayW * 0.5;
    const archW = bayW * 0.62;
    const archTop = bridgeY + 34;
    const archBot = bridgeY + bridgeH;

    // Deep arch recess
    const recess = ctx.createLinearGradient(bx, archTop, bx, archBot);
    recess.addColorStop(0, '#2B3A54');
    recess.addColorStop(1, '#1A4B75');
    ctx.fillStyle = recess;
    ctx.beginPath();
    ctx.moveTo(bx - archW * 0.5, archBot);
    ctx.lineTo(bx - archW * 0.5, archTop + 42);
    ctx.quadraticCurveTo(bx - archW * 0.45, archTop + 8, bx, archTop);
    ctx.quadraticCurveTo(bx + archW * 0.45, archTop + 8, bx + archW * 0.5, archTop + 42);
    ctx.lineTo(bx + archW * 0.5, archBot);
    ctx.closePath();
    ctx.fill();

    // Flowing water sheet over stepped spillway
    const cascade = ctx.createLinearGradient(bx, archBot - 22, bx, h * 0.86);
    cascade.addColorStop(0, '#BAE6FD');
    cascade.addColorStop(0.4, '#38BDF8');
    cascade.addColorStop(1, '#0C4A6E');
    ctx.fillStyle = cascade;
    ctx.beginPath();
    ctx.moveTo(bx - archW * 0.42, archBot - 8);
    ctx.lineTo(bx + archW * 0.42, archBot - 8);
    ctx.lineTo(bx + archW * 0.54, h * 0.83);
    ctx.lineTo(bx - archW * 0.54, h * 0.83);
    ctx.closePath();
    ctx.fill();
  }

  // Tailwater basin & foaming hydraulic jump crest
  const tail = ctx.createLinearGradient(0, h * 0.72, 0, h);
  tail.addColorStop(0, '#1D6491');
  tail.addColorStop(0.45, '#12416A');
  tail.addColorStop(1, '#0A2240');
  ctx.fillStyle = tail;
  ctx.fillRect(0, h * 0.73, w, h * 0.27);

  // Luminous foaming standing wave crest across full spillway width
  for (let i = 0; i < 65; i++) {
    const fx = (i / 64) * w;
    const fy = h * 0.75 + Math.sin(i * 0.7) * 8 + (rand() - 0.5) * 14;
    const fr = 14 + rand() * 26;
    const foam = ctx.createRadialGradient(fx, fy, 2, fx, fy, fr);
    foam.addColorStop(0, 'rgba(244, 250, 255, 0.88)');
    foam.addColorStop(0.6, 'rgba(186, 230, 253, 0.35)');
    foam.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = foam;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }

  paintCanvasPatina(ctx, w, h, 404);
}

/** Scene 5: Deep Celestial Cerulean-Ultramarine Twilight Sky for KNTU Constellation */
function paintSceneConstellation(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = seededRandom(505);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#122966');
  sky.addColorStop(0.36, '#1E4A96');
  sky.addColorStop(0.72, '#3574BE');
  sky.addColorStop(1, '#6EA4DC');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft celestial silver-blue cloud wisps framing lower horizon only (keeps center crystal clear for constellation)
  paintCumulusCloud(
    ctx,
    w * 0.14,
    h * 0.84,
    260,
    92,
    rand,
    'rgba(220, 236, 252, 0.55)',
    'rgba(48, 92, 168, 0.35)'
  );
  paintCumulusCloud(
    ctx,
    w * 0.86,
    h * 0.82,
    275,
    98,
    rand,
    'rgba(220, 236, 252, 0.52)',
    'rgba(48, 92, 168, 0.35)'
  );
  paintCumulusCloud(
    ctx,
    w * 0.5,
    h * 0.94,
    310,
    82,
    rand,
    'rgba(232, 242, 255, 0.42)',
    'rgba(58, 108, 184, 0.3)'
  );

  // Faint classical brass astronomical astrolabe circles in sky
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 240, 255, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.48, 260, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.48, 340, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Ambient distant starfield dust
  for (let i = 0; i < 160; i++) {
    const sx = rand() * w;
    const sy = rand() * h * 0.82;
    const sr = 0.6 + rand() * 1.5;
    ctx.fillStyle = `rgba(240, 248, 255, ${0.22 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  paintCanvasPatina(ctx, w, h, 505);
}

export function generateClassicalWaterPlate(sceneIndex: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  switch (sceneIndex) {
    case 0:
      paintSceneSource(ctx, canvas.width, canvas.height);
      break;
    case 1:
      paintSceneInfiltration(ctx, canvas.width, canvas.height);
      break;
    case 2:
      paintSceneWatershed(ctx, canvas.width, canvas.height);
      break;
    case 3:
      paintSceneHydraulics(ctx, canvas.width, canvas.height);
      break;
    default:
      paintSceneConstellation(ctx, canvas.width, canvas.height);
      break;
  }
  return canvas;
}
