import { dot3, sub3 } from './math.js';

/**
 * Generates an RGBA engraved mask atlas for any die face set:
 *   R = crisp ink coverage (0 = body material, 255 = numeral/pip ink)
 *   G = engraving AO / recessed depth (darkens inside crevice)
 *   B = lower-right inner bevel catchlight
 *   A = 255
 *
 * Storing masks lets color, textColor, and material finish update at 60fps
 * purely via shader uniforms with zero texture redraws.
 */

const PIP_LAYOUTS = {
  1: [[0, 0]],
  2: [[-0.5, -0.5], [0.5, 0.5]],
  3: [[-0.52, -0.52], [0, 0], [0.52, 0.52]],
  4: [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]],
  5: [[-0.52, -0.52], [0.52, -0.52], [0, 0], [-0.52, 0.52], [0.52, 0.52]],
  6: [[-0.5, -0.54], [0.5, -0.54], [-0.5, 0], [0.5, 0], [-0.5, 0.54], [0.5, 0.54]],
};

function drawShapeOnCtx(ctx, face, value, size, faceStyle, sides, drawPass) {
  const cx = size * 0.5;
  const cy = size * 0.5;
  const usePips = sides === 6 && (faceStyle === 'pips' || faceStyle === 'auto');

  ctx.save();
  ctx.translate(cx, cy);

  if (drawPass === 'ao') {
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = Math.max(2, size * 0.045);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
  } else if (drawPass === 'rim') {
    ctx.translate(size * 0.012, size * 0.014);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
  }

  if (usePips && PIP_LAYOUTS[value]) {
    const spread = size * 0.44;
    const pipR = value === 1 ? size * 0.135 : size * 0.098;
    for (const [px, py] of PIP_LAYOUTS[value]) {
      ctx.beginPath();
      ctx.arc(px * spread, py * spread, pipR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (sides === 2) {
    // Coin medallion ring + crisp numeral
    const ringR = size * 0.37;
    if (drawPass !== 'rim') {
      ctx.lineWidth = Math.max(2, size * 0.028);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Compute safe font sizing relative to polygon shape
  const label = String(value);
  const digits = label.length;
  let fontRatio = 0.42;
  let yOffset = 0;

  if (sides === 4) {
    fontRatio = 0.33;
    yOffset = size * 0.05;
  } else if (sides === 6) {
    fontRatio = 0.50;
  } else if (sides === 8) {
    fontRatio = 0.34;
    yOffset = size * 0.03;
  } else if (sides === 10 || (sides >= 14 && sides <= 24 && sides % 2 === 0)) {
    fontRatio = digits >= 2 ? 0.28 : 0.34;
    yOffset = size * 0.02;
  } else if (sides === 12) {
    fontRatio = digits >= 2 ? 0.34 : 0.41;
  } else if (sides === 20) {
    fontRatio = digits >= 2 ? 0.27 : 0.33;
    yOffset = size * 0.04;
  } else if (sides > 24) {
    fontRatio = digits >= 3 ? 0.25 : digits === 2 ? 0.32 : 0.38;
  } else {
    fontRatio = digits >= 2 ? 0.35 : 0.42;
  }

  if (sides === 2) {
    fontRatio = 0.36;
  }

  const fontSize = Math.round(size * fontRatio);
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Inter", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Slightly nudge triangle faces downward toward wider base center
  let centerY = yOffset;
  if (face.vertices.length === 3) {
    // Check if triangle apex points up or down in tangent/bitangent space
    let minY = Infinity, maxY = -Infinity;
    for (const v of face.vertices) {
      const ly = dot3(sub3(v, face.center), face.bitangent);
      minY = Math.min(minY, ly);
      maxY = Math.max(maxY, ly);
    }
    const mid = (minY + maxY) * 0.5;
    if (Math.abs(mid) > 0.02) {
      centerY += mid > 0 ? size * 0.03 : -size * 0.03;
    }
  }

  ctx.fillText(label, 0, centerY);

  // Tabletop convention: underline 6 and 9 on polyhedra with >= 9 sides (and D6 numerals)
  const needsUnderline =
    (label === '6' || label === '9') &&
    ((sides === 6 && !usePips) || sides >= 9);

  if (needsUnderline) {
    const barW = fontSize * 0.52;
    const barH = Math.max(2, fontSize * 0.11);
    const barY = centerY + fontSize * 0.44;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(-barW / 2, barY, barW, barH, barH / 2);
    } else {
      ctx.rect(-barW / 2, barY, barW, barH);
    }
    ctx.fill();
  }

  ctx.restore();
}

export function chooseCellSize(sides, cols, rows, renderedPx, maxTextureSize = 4096) {
  // Aim for razor-sharp 2x oversampling relative to on-screen face width
  const faceScreenFactor = sides <= 6 ? 0.82 : sides <= 12 ? 0.62 : sides <= 24 ? 0.48 : 0.34;
  const desired = Math.ceil(renderedPx * faceScreenFactor * 1.4);
  const clamped = Math.max(128, Math.min(512, desired));
  // Round up to clean power-of-2 bucket for texture stability
  const bucket = clamped <= 128 ? 128 : clamped <= 256 ? 256 : 512;
  const maxByGpu = Math.floor(maxTextureSize / Math.max(cols, rows));
  return Math.max(64, Math.min(bucket, maxByGpu));
}

export function buildDiceAtlasCanvas(geometry, faceStyle, cellSize) {
  const { faces, sides, atlasCols: cols, atlasRows: rows } = geometry;
  const width = cols * cellSize;
  const height = rows * cellSize;

  const inkCanvas = document.createElement('canvas');
  inkCanvas.width = width;
  inkCanvas.height = height;
  const inkCtx = inkCanvas.getContext('2d');

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = width;
  aoCanvas.height = height;
  const aoCtx = aoCanvas.getContext('2d');

  const rimCanvas = document.createElement('canvas');
  rimCanvas.width = width;
  rimCanvas.height = height;
  const rimCtx = rimCanvas.getContext('2d');

  const drawAll = (ctx, pass) => {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < faces.length; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      ctx.save();
      ctx.translate(col * cellSize, row * cellSize);
      drawShapeOnCtx(ctx, faces[i], faces[i].value, cellSize, faceStyle, sides, pass);
      ctx.restore();
    }
  };

  drawAll(inkCtx, 'ink');
  drawAll(aoCtx, 'ao');
  drawAll(rimCtx, 'rim');

  // Compose into single RGBA atlas: R = ink, G = ao, B = rim-edge-only, A = 255
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');

  const inkData = inkCtx.getImageData(0, 0, width, height).data;
  const aoData = aoCtx.getImageData(0, 0, width, height).data;
  const rimData = rimCtx.getImageData(0, 0, width, height).data;
  const outImg = outCtx.createImageData(width, height);
  const out = outImg.data;

  for (let i = 0; i < inkData.length; i += 4) {
    const ink = inkData[i + 3];
    const ao = aoData[i + 3];
    const rimShifted = rimData[i + 3];
    // Bevel highlight sits strictly on outer lower-right edge next to ink
    const bevelEdge = rimShifted > ink ? Math.min(255, (rimShifted - ink) * 1.15) : 0;
    out[i] = ink;
    out[i + 1] = ao;
    out[i + 2] = bevelEdge;
    out[i + 3] = 255;
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}
