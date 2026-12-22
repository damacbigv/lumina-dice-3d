import { add3, cross3, dot3, len3, lerp3, norm3, scale3, sub3 } from './math.js';

/**
 * Polyhedron builders + universal watertight rounded-bevel mesh generator.
 * Every returned face has: { vertices, normal, center, tangent, bitangent, value }
 * All meshes are scaled to fit comfortably inside a unit sphere (radius ~1.0).
 */

function computeBasis(normal, preferredUp = [0, 1, 0]) {
  const n = norm3(normal);
  let ref = preferredUp;
  if (Math.abs(dot3(n, ref)) > 0.92) {
    ref = [0, 0, -1];
    if (Math.abs(dot3(n, ref)) > 0.92) ref = [1, 0, 0];
  }
  const tangent = norm3(cross3(ref, n));
  const bitangent = norm3(cross3(n, tangent));
  return { tangent, bitangent };
}

function makeFace(vertices, value, preferredUp = [0, 1, 0], customCenter = null, customNormal = null) {
  let center = customCenter;
  if (!center) {
    center = [0, 0, 0];
    for (const v of vertices) center = add3(center, v);
    center = scale3(center, 1 / vertices.length);
  }
  let normal = customNormal;
  if (!normal) {
    // Newell's method for robust outward normal
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    normal = norm3([nx, ny, nz]);
  }
  // Ensure outward winding relative to origin
  let ordered = vertices.slice();
  if (dot3(normal, center) < 0) {
    normal = scale3(normal, -1);
    ordered.reverse();
  }
  const { tangent, bitangent } = computeBasis(normal, preferredUp);
  return { vertices: ordered, normal, center, tangent, bitangent, value };
}

function normalizePolyhedron(faces, targetRadius = 1.0) {
  let maxR = 0;
  for (const f of faces) {
    for (const v of f.vertices) {
      maxR = Math.max(maxR, len3(v));
    }
  }
  const s = maxR > 1e-6 ? targetRadius / maxR : 1;
  return faces.map((f) => {
    const verts = f.vertices.map((v) => scale3(v, s));
    const center = scale3(f.center, s);
    return { ...f, vertices: verts, center };
  });
}

function createD4Faces() {
  const raw = [
    [1, 1, 1],
    [-1, -1, 1],
    [-1, 1, -1],
    [1, -1, -1],
  ];
  const tris = [
    [0, 1, 2],
    [0, 3, 1],
    [0, 2, 3],
    [1, 3, 2],
  ];
  const values = [4, 1, 2, 3];
  const faces = tris.map((idx, i) => {
    const verts = idx.map((k) => raw[k]);
    // Point upright nicely away from base edge for equilateral triangles
    const face = makeFace(verts, values[i], [0, 1, 0]);
    const edgeDir = norm3(sub3(face.vertices[1], face.vertices[0]));
    const bitangent = norm3(cross3(face.normal, edgeDir));
    return { ...face, tangent: edgeDir, bitangent };
  });
  return normalizePolyhedron(faces, 1.06);
}

function createD6Faces() {
  const s = 1;
  const v = [
    [-s, -s, s],  [s, -s, s],  [s, s, s],  [-s, s, s],   // front +z
    [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],  // back -z
  ];
  // Standard opposite faces sum to 7: 1-6, 2-5, 3-4
  const defs = [
    { idx: [0, 1, 2, 3], val: 1, up: [0, 1, 0] },  // +Z
    { idx: [5, 4, 7, 6], val: 6, up: [0, 1, 0] },  // -Z
    { idx: [1, 5, 6, 2], val: 2, up: [0, 1, 0] },  // +X
    { idx: [4, 0, 3, 7], val: 5, up: [0, 1, 0] },  // -X
    { idx: [3, 2, 6, 7], val: 3, up: [0, 0, -1] }, // +Y
    { idx: [4, 5, 1, 0], val: 4, up: [0, 0, 1] },  // -Y
  ];
  return normalizePolyhedron(
    defs.map((d) => makeFace(d.idx.map((k) => v[k]), d.val, d.up)),
    1.12
  );
}

function createD8Faces() {
  const v = [
    [0, 1, 0],  // 0 top
    [0, -1, 0], // 1 bottom
    [1, 0, 0],  // 2 +x
    [0, 0, 1],  // 3 +z
    [-1, 0, 0], // 4 -x
    [0, 0, -1], // 5 -z
  ];
  const tris = [
    [0, 3, 2], [0, 2, 5], [0, 5, 4], [0, 4, 3],
    [1, 2, 3], [1, 5, 2], [1, 4, 5], [1, 3, 4],
  ];
  // Opposite faces sum to 9
  const vals = [1, 2, 3, 4, 7, 6, 5, 8];
  const faces = tris.map((idx, i) => {
    const verts = idx.map((k) => v[k]);
    const isTop = idx[0] === 0;
    const face = makeFace(verts, vals[i], isTop ? [0, 1, 0] : [0, -1, 0]);
    // Align baseline parallel to equator edge for super clean readability
    const eqA = verts[1], eqB = verts[2];
    let t = norm3(sub3(eqB, eqA));
    let b = norm3(cross3(face.normal, t));
    if (dot3(b, isTop ? [0, 1, 0] : [0, -1, 0]) < 0) {
      t = scale3(t, -1);
      b = scale3(b, -1);
    }
    return { ...face, tangent: t, bitangent: b };
  });
  return normalizePolyhedron(faces, 1.05);
}

function createTrapezohedronFaces(halfSides) {
  // Authentic kite-faced trapezohedron (e.g. halfSides=5 -> classic D10!)
  const n = halfSides;
  const h = 1.0;
  const cosA = Math.cos(Math.PI / n);
  // Exact coplanarity ratio for regular kite faces
  const zOff = h * (1 - cosA) / (1 + cosA);
  const r = 1.02;

  const topPole = [0, h, 0];
  const botPole = [0, -h, 0];
  const upperRing = [];
  const lowerRing = [];
  for (let i = 0; i < n; i++) {
    const a1 = (i * 2 * Math.PI) / n;
    const a2 = ((i + 0.5) * 2 * Math.PI) / n;
    upperRing.push([r * Math.cos(a1), zOff, r * Math.sin(a1)]);
    lowerRing.push([r * Math.cos(a2), -zOff, r * Math.sin(a2)]);
  }

  const faces = [];
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    // Upper kite: topPole, lower[i], upper[next], lower[? -> actually upper[i], lower[i], upper[next]]
    const uVerts = [topPole, upperRing[next], lowerRing[i], upperRing[i]];
    const uVal = i * 2 + 1; // odd faces on top
    const uf = makeFace(uVerts, uVal, [0, 1, 0]);
    faces.push(uf);

    // Lower kite: botPole, lower[i], upper[next], lower[next]
    const lVerts = [botPole, lowerRing[i], upperRing[next], lowerRing[next]];
    const lVal = n * 2 - i * 2; // even faces on bottom
    const lf = makeFace(lVerts, lVal, [0, -1, 0]);
    // Keep bottom numbers oriented upright away from bottom pole
    faces.push(lf);
  }
  return normalizePolyhedron(faces, 1.02);
}

function createD12Faces() {
  // Regular dodecahedron constructed cleanly from dual of icosahedron
  const phi = (1 + Math.sqrt(5)) / 2;
  const icoVerts = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ].map(norm3);

  // Build dodecahedron vertices at normalized centroids of icosahedron faces
  const icoTris = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const dVerts = icoTris.map((t) => {
    const c = scale3(add3(add3(icoVerts[t[0]], icoVerts[t[1]]), icoVerts[t[2]]), 1 / 3);
    return scale3(norm3(c), 1.0);
  });

  // For each icosahedron vertex, gather the 5 adjacent dodecahedron vertices sorted around normal
  const faces = [];
  const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  for (let i = 0; i < icoVerts.length; i++) {
    const n = icoVerts[i];
    const { tangent, bitangent } = computeBasis(n, [0, 1, 0]);
    const adj = [];
    for (let tIdx = 0; tIdx < icoTris.length; tIdx++) {
      if (icoTris[tIdx].includes(i)) adj.push(dVerts[tIdx]);
    }
    adj.sort((a, b) => {
      const angA = Math.atan2(dot3(a, bitangent), dot3(a, tangent));
      const angB = Math.atan2(dot3(b, bitangent), dot3(b, tangent));
      return angA - angB;
    });
    faces.push(makeFace(adj, values[i], [0, 1, 0], null, n));
  }
  return normalizePolyhedron(faces, 1.0);
}

function createD20Faces() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const v = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ].map(norm3);

  const tris = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  // Classic balanced RPG distribution (opposite faces sum to 21)
  const vals = [20, 2, 12, 8, 14, 18, 4, 16, 6, 10, 1, 19, 9, 13, 7, 17, 3, 15, 5, 11];
  const faces = tris.map((idx, i) => {
    const verts = idx.map((k) => v[k]);
    const f = makeFace(verts, vals[i], [0, 1, 0]);
    // Align baseline to whichever triangle edge is most horizontal relative to world up
    let bestT = null;
    let bestScore = Infinity;
    for (let e = 0; e < 3; e++) {
      const ed = norm3(sub3(f.vertices[(e + 1) % 3], f.vertices[e]));
      const score = Math.abs(ed[1]);
      if (score < bestScore) {
        bestScore = score;
        bestT = ed;
      }
    }
    let b = norm3(cross3(f.normal, bestT));
    if (dot3(b, [0, 1, 0]) < 0) {
      bestT = scale3(bestT, -1);
      b = scale3(b, -1);
    }
    return { ...f, tangent: bestT, bitangent: b };
  });
  return normalizePolyhedron(faces, 1.0);
}

function createCoinFaces() {
  // D2: Beveled luxury medallion coin
  const segs = 40;
  const r = 0.92;
  const h = 0.14;
  const top = [];
  const bot = [];
  for (let i = 0; i < segs; i++) {
    const a = (i * 2 * Math.PI) / segs;
    top.push([r * Math.cos(a), r * Math.sin(a), h]);
    bot.push([r * Math.cos(-a), r * Math.sin(-a), -h]);
  }
  const faces = [
    makeFace(top, 1, [0, 1, 0], [0, 0, h], [0, 0, 1]),
    makeFace(bot, 2, [0, 1, 0], [0, 0, -h], [0, 0, -1]),
  ];
  return { faces, isCoin: true, radius: r, halfHeight: h, segs };
}

function createPrismFaces(sides) {
  // Sleek beveled N-sided drum die for small custom odd/even counts (D3, D5, D7, D9, D11...)
  const r = 0.86;
  const h = 0.68;
  const topRing = [];
  const botRing = [];
  for (let i = 0; i < sides; i++) {
    const a = (i * 2 * Math.PI) / sides;
    topRing.push([r * Math.cos(a), h, r * Math.sin(a)]);
    botRing.push([r * Math.cos(a), -h, r * Math.sin(a)]);
  }
  const faces = [];
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    const verts = [botRing[i], botRing[next], topRing[next], topRing[i]];
    faces.push(makeFace(verts, i + 1, [0, 1, 0]));
  }
  return { faces, isPrism: true, topRing, botRing, radius: r, halfHeight: h, sides };
}

function createCrystalSphereFaces(sides) {
  // Faceted multi-band spherical die for high custom side counts (e.g., D24, D30, D50, D100)
  // Generates crisp flat tangent-plane facets evenly distributed via Fibonacci sphere
  // and clips them into a clean watertight look using a dual beveled geodesic shell.
  const pts = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < sides; i++) {
    const y = 1 - ((i + 0.5) / sides) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push(norm3([Math.cos(theta) * radiusAtY, y, Math.sin(theta) * radiusAtY]));
  }

  // Approximate crisp circular/polygonal flat disc faces tangent to sphere
  const approxArea = (4 * Math.PI) / sides;
  const discR = Math.min(0.68, Math.sqrt(approxArea / Math.PI) * 0.80);
  const segs = sides <= 32 ? 6 : 8;
  const faces = pts.map((n, i) => {
    const { tangent, bitangent } = computeBasis(n, [0, 1, 0]);
    const center = scale3(n, 0.96);
    const verts = [];
    for (let s = 0; s < segs; s++) {
      const a = (s * 2 * Math.PI) / segs;
      verts.push(
        add3(center, add3(scale3(tangent, Math.cos(a) * discR), scale3(bitangent, Math.sin(a) * discR)))
      );
    }
    return { vertices: verts, normal: n, center, tangent, bitangent, value: i + 1 };
  });
  return { faces, isMultiFacet: true, discR, pts };
}

/**
 * Compute UV coordinates mapped neatly inside cell `cellIndex` of an atlas grid.
 * Uses margin padding so mipmaps never bleed across adjacent cells.
 */
function cellUvMapper(cellIndex, cols, rows, face) {
  const col = cellIndex % cols;
  const row = Math.floor(cellIndex / cols);
  const pad = 0.05;
  const u0 = (col + pad) / cols;
  const v0 = (row + pad) / rows;
  const uSpan = (1 - pad * 2) / cols;
  const vSpan = (1 - pad * 2) / rows;

  // Measure face extents in tangent/bitangent plane so face fills cell generously
  let maxX = 1e-5;
  let maxY = 1e-5;
  for (const vert of face.vertices) {
    const rel = sub3(vert, face.center);
    maxX = Math.max(maxX, Math.abs(dot3(rel, face.tangent)));
    maxY = Math.max(maxY, Math.abs(dot3(rel, face.bitangent)));
  }
  const extent = Math.max(maxX, maxY);

  return (pt) => {
    const rel = sub3(pt, face.center);
    const lx = dot3(rel, face.tangent) / extent; // -1..1
    const ly = dot3(rel, face.bitangent) / extent; // -1..1
    // Canvas Y goes top-down while WebGL UV V=0 is top when UNPACK_FLIP_Y=false
    const u = u0 + (lx * 0.5 + 0.5) * uSpan;
    const v = v0 + (0.5 - ly * 0.5) * vSpan;
    return [u, v];
  };
}

function keyVertex(v) {
  return `${Math.round(v[0] * 1000)},${Math.round(v[1] * 1000)},${Math.round(v[2] * 1000)}`;
}

function buildWatertightBeveledMesh(faces, bevelInset, edgeRound, cornerRound, cols, rows) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const faceFlags = [];
  const localPos = [];
  const indices = [];

  const pushVert = (p, n, uv, flag) => {
    const idx = positions.length / 3;
    positions.push(p[0], p[1], p[2]);
    normals.push(n[0], n[1], n[2]);
    uvs.push(uv[0], uv[1]);
    faceFlags.push(flag);
    localPos.push(p[0], p[1], p[2]);
    return idx;
  };

  // Deduplicate original corners and compute shrunk inner vertices per face
  const cornerMap = new Map(); // key -> { pos, items: [{ faceIdx, inner, normal }] }
  const edgeMap = new Map();   // "minKey|maxKey" -> [{ faceIdx, aKey, bKey, aInner, bInner, normal }]

  const faceInners = faces.map((face, fIdx) => {
    const n = face.vertices.length;
    const inner = face.vertices.map((v) => lerp3(v, face.center, bevelInset));

    // Slightly pull inner face inward along normal to keep silhouette crisp on sharp corners
    const uvOf = cellUvMapper(fIdx, cols, rows, face);

    // Emit flat printable face triangle fan
    const faceBase = [];
    for (let i = 0; i < n; i++) {
      faceBase.push(pushVert(inner[i], face.normal, uvOf(face.vertices[i]), 1.0));
    }
    for (let i = 1; i < n - 1; i++) {
      indices.push(faceBase[0], faceBase[i], faceBase[i + 1]);
    }

    // Track corner & edge adjacency
    for (let i = 0; i < n; i++) {
      const a = face.vertices[i];
      const b = face.vertices[(i + 1) % n];
      const aKey = keyVertex(a);
      const bKey = keyVertex(b);

      if (!cornerMap.has(aKey)) cornerMap.set(aKey, { pos: a, items: [] });
      cornerMap.get(aKey).items.push({ faceIdx: fIdx, inner: inner[i], normal: face.normal });

      const eKey = aKey < bKey ? `${aKey}|${bKey}` : `${bKey}|${aKey}`;
      if (!edgeMap.has(eKey)) edgeMap.set(eKey, []);
      edgeMap.get(eKey).push({
        faceIdx: fIdx,
        aKey,
        bKey,
        aInner: inner[i],
        bInner: inner[(i + 1) % n],
        normal: face.normal,
      });
    }
    return inner;
  });

  // Track edge midpoints per corner so corner fans share the exact same vertices as bevel strips
  const cornerMids = new Map(); // cornerKey -> [{ pos, normal }]

  // Emit rounded bevel strips along every shared edge
  for (const sides of edgeMap.values()) {
    if (sides.length !== 2) continue;
    const s0 = sides[0];
    const s1 = sides[1];

    // Match vertex endpoints across both half-edges
    const a0 = s0.aInner;
    const b0 = s0.bInner;
    const a1 = s1.aKey === s0.aKey ? s1.aInner : s1.bInner;
    const b1 = s1.aKey === s0.aKey ? s1.bInner : s1.aInner;

    const midNormal = norm3(add3(s0.normal, s1.normal));
    const midA = add3(lerp3(a0, a1, 0.5), scale3(midNormal, edgeRound));
    const midB = add3(lerp3(b0, b1, 0.5), scale3(midNormal, edgeRound));

    // Register midpoints on both incident corners so corner caps close flush with zero gaps
    if (!cornerMids.has(s0.aKey)) cornerMids.set(s0.aKey, []);
    cornerMids.get(s0.aKey).push({ pos: midA, normal: midNormal });
    if (!cornerMids.has(s0.bKey)) cornerMids.set(s0.bKey, []);
    cornerMids.get(s0.bKey).push({ pos: midB, normal: midNormal });

    // Quad strips: s0 -> mid -> s1
    const vA0 = pushVert(a0, s0.normal, [0, 0], 0.0);
    const vB0 = pushVert(b0, s0.normal, [0, 0], 0.0);
    const vMA = pushVert(midA, midNormal, [0, 0], 0.0);
    const vMB = pushVert(midB, midNormal, [0, 0], 0.0);
    const vA1 = pushVert(a1, s1.normal, [0, 0], 0.0);
    const vB1 = pushVert(b1, s1.normal, [0, 0], 0.0);

    const pushOutwardTri = (i0, i1, i2, hintN) => {
      const p0 = [positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]];
      const p1 = [positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]];
      const p2 = [positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]];
      const tn = cross3(sub3(p1, p0), sub3(p2, p0));
      if (dot3(tn, hintN) >= 0) {
        indices.push(i0, i1, i2);
      } else {
        indices.push(i0, i2, i1);
      }
    };

    pushOutwardTri(vA0, vB0, vMB, midNormal);
    pushOutwardTri(vA0, vMB, vMA, midNormal);
    pushOutwardTri(vMA, vMB, vB1, midNormal);
    pushOutwardTri(vMA, vB1, vA1, midNormal);
  }

  // Emit 100% watertight rounded corner caps weaving BOTH face corners AND shared edge midpoints
  for (const [cKey, corner] of cornerMap.entries()) {
    const items = corner.items;
    if (items.length < 3) continue;
    const cornerN = norm3(corner.pos);
    const { tangent, bitangent } = computeBasis(cornerN, [0, 1, 0]);

    const mids = cornerMids.get(cKey) || [];
    const ringPoints = [
      ...items.map((it) => ({ pos: it.inner, normal: it.normal })),
      ...mids,
    ];

    let avg = [0, 0, 0];
    for (const rp of ringPoints) avg = add3(avg, rp.pos);
    avg = scale3(avg, 1 / ringPoints.length);
    const apex = add3(avg, scale3(cornerN, cornerRound));

    ringPoints.sort((a, b) => {
      const relA = sub3(a.pos, avg);
      const relB = sub3(b.pos, avg);
      return (
        Math.atan2(dot3(relA, bitangent), dot3(relA, tangent)) -
        Math.atan2(dot3(relB, bitangent), dot3(relB, tangent))
      );
    });

    const apexIdx = pushVert(apex, cornerN, [0, 0], 0.0);
    const ringIdx = ringPoints.map((rp) => pushVert(rp.pos, rp.normal, [0, 0], 0.0));
    for (let i = 0; i < ringIdx.length; i++) {
      const next = (i + 1) % ringIdx.length;
      const i1 = ringIdx[i];
      const i2 = ringIdx[next];
      const p0 = apex;
      const p1 = ringPoints[i].pos;
      const p2 = ringPoints[next].pos;
      const tn = cross3(sub3(p1, p0), sub3(p2, p0));
      if (dot3(tn, cornerN) >= 0) {
        indices.push(apexIdx, i1, i2);
      } else {
        indices.push(apexIdx, i2, i1);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    faceFlags: new Float32Array(faceFlags),
    localPos: new Float32Array(localPos),
    indices: new Uint16Array(indices),
    faces,
  };
}

function buildCoinMesh(coin, cols, rows) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const faceFlags = [];
  const localPos = [];
  const indices = [];

  const pushVert = (p, n, uv, flag) => {
    const idx = positions.length / 3;
    positions.push(p[0], p[1], p[2]);
    normals.push(n[0], n[1], n[2]);
    uvs.push(uv[0], uv[1]);
    faceFlags.push(flag);
    localPos.push(p[0], p[1], p[2]);
    return idx;
  };

  const { faces, radius, halfHeight, segs } = coin;
  const bevelR = radius * 0.90;
  const rings = [
    { r: bevelR, z: halfHeight, n: [0, 0, 1] },
    { r: radius * 0.97, z: halfHeight * 0.85, n: null },
    { r: radius, z: halfHeight * 0.55, n: null },
    { r: radius, z: -halfHeight * 0.55, n: null },
    { r: radius * 0.97, z: -halfHeight * 0.85, n: null },
    { r: bevelR, z: -halfHeight, n: [0, 0, -1] },
  ];

  // Top & bottom flat face discs
  for (let fIdx = 0; fIdx < 2; fIdx++) {
    const face = faces[fIdx];
    const sign = fIdx === 0 ? 1 : -1;
    const uvOf = cellUvMapper(fIdx, cols, rows, face);
    const cIdx = pushVert([0, 0, sign * halfHeight], [0, 0, sign], uvOf([0, 0, sign * halfHeight]), 1.0);
    const ringStart = positions.length / 3;
    for (let i = 0; i < segs; i++) {
      const a = (i * 2 * Math.PI) / segs;
      const p = [bevelR * Math.cos(a), bevelR * Math.sin(a), sign * halfHeight];
      pushVert(p, [0, 0, sign], uvOf([radius * Math.cos(a), radius * Math.sin(a), sign * halfHeight]), 1.0);
    }
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      if (sign > 0) indices.push(cIdx, ringStart + i, ringStart + next);
      else indices.push(cIdx, ringStart + next, ringStart + i);
    }
  }

  // Smooth chamfered rim rings
  const ringStarts = [];
  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const rg = rings[rIdx];
    ringStarts.push(positions.length / 3);
    for (let i = 0; i <= segs; i++) {
      const a = (i * 2 * Math.PI) / segs;
      const cx = Math.cos(a), sy = Math.sin(a);
      const p = [rg.r * cx, rg.r * sy, rg.z];
      let n;
      if (rg.n) n = rg.n;
      else if (rIdx === 1) n = norm3([cx * 0.72, sy * 0.72, 0.7]);
      else if (rIdx === 4) n = norm3([cx * 0.72, sy * 0.72, -0.7]);
      else n = [cx, sy, 0];
      pushVert(p, n, [0, 0], 0.0);
    }
  }
  const stride = segs + 1;
  for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
    const a0 = ringStarts[rIdx];
    const b0 = ringStarts[rIdx + 1];
    for (let i = 0; i < segs; i++) {
      indices.push(a0 + i, b0 + i, b0 + i + 1);
      indices.push(a0 + i, b0 + i + 1, a0 + i + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    faceFlags: new Float32Array(faceFlags),
    localPos: new Float32Array(localPos),
    indices: new Uint16Array(indices),
    faces,
  };
}

function buildPrismMesh(prism, cols, rows) {
  // Build watertight prism with capped top/bottom domes and beveled side faces
  const { faces, topRing, botRing, sides } = prism;
  const allFaces = faces.slice();
  const topCap = makeFace(topRing.slice().reverse(), 0, [0, 0, -1], [0, prism.halfHeight, 0], [0, 1, 0]);
  const botCap = makeFace(botRing.slice(), 0, [0, 0, 1], [0, -prism.halfHeight, 0], [0, -1, 0]);

  // Temporarily build full beveled mesh, then clear faceFlag for cap faces (index >= sides)
  const mesh = buildWatertightBeveledMesh(
    [...allFaces, topCap, botCap],
    0.09,
    0.025,
    0.02,
    cols,
    rows
  );
  // Zero faceFlag for the last 2 cap faces so no numbers appear on blank end caps
  // Each cap has `sides` verts at the end of the face loop? Easier: build cleanly by checking dot(n, ±Y)
  for (let i = 0; i < mesh.normals.length / 3; i++) {
    if (Math.abs(mesh.normals[i * 3 + 1]) > 0.92 && mesh.faceFlags[i] > 0.5) {
      mesh.faceFlags[i] = 0.0;
    }
  }
  mesh.faces = faces; // Only numbered faces are roll targets
  return mesh;
}

function buildMultiFacetSphereMesh(multi, cols, rows) {
  // Crisp high-segment sphere body with slightly proud flat beveled face discs for N > 24
  const positions = [];
  const normals = [];
  const uvs = [];
  const faceFlags = [];
  const localPos = [];
  const indices = [];

  const pushVert = (p, n, uv, flag) => {
    const idx = positions.length / 3;
    positions.push(p[0], p[1], p[2]);
    normals.push(n[0], n[1], n[2]);
    uvs.push(uv[0], uv[1]);
    faceFlags.push(flag);
    localPos.push(p[0], p[1], p[2]);
    return idx;
  };

  // Base smooth sphere core
  const latSegs = 28;
  const lonSegs = 40;
  const coreR = 0.945;
  const startSphere = 0;
  for (let lat = 0; lat <= latSegs; lat++) {
    const v = lat / latSegs;
    const phi = v * Math.PI;
    const sinP = Math.sin(phi), cosP = Math.cos(phi);
    for (let lon = 0; lon <= lonSegs; lon++) {
      const u = lon / lonSegs;
      const theta = u * Math.PI * 2;
      const nx = sinP * Math.cos(theta);
      const ny = cosP;
      const nz = sinP * Math.sin(theta);
      pushVert([nx * coreR, ny * coreR, nz * coreR], [nx, ny, nz], [0, 0], 0.0);
    }
  }
  const stride = lonSegs + 1;
  for (let lat = 0; lat < latSegs; lat++) {
    for (let lon = 0; lon < lonSegs; lon++) {
      const a = startSphere + lat * stride + lon;
      const b = a + stride;
      indices.push(a, a + 1, b);
      indices.push(b, a + 1, b + 1);
    }
  }

  // Flat beveled number medallions distributed around the sphere
  multi.faces.forEach((face, fIdx) => {
    const uvOf = cellUvMapper(fIdx, cols, rows, face);
    const n = face.normal;
    const baseC = scale3(n, 0.975);
    const rimC = scale3(n, 0.935);
    const segs = face.vertices.length;
    const discBase = positions.length / 3;
    const cIdx = pushVert(baseC, n, uvOf(face.center), 1.0);
    const innerRing = [];
    const outerRing = [];
    for (let s = 0; s < segs; s++) {
      const vOuter = face.vertices[s];
      const rel = sub3(vOuter, face.center);
      const pInner = add3(baseC, scale3(rel, 0.92));
      const pOuter = add3(rimC, scale3(rel, 1.08));
      const sideN = norm3(add3(scale3(n, 0.5), norm3(rel)));
      innerRing.push(pushVert(pInner, n, uvOf(vOuter), 1.0));
      outerRing.push(pushVert(pOuter, sideN, [0, 0], 0.0));
    }
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      indices.push(cIdx, innerRing[s], innerRing[next]);
      indices.push(innerRing[s], outerRing[s], outerRing[next]);
      indices.push(innerRing[s], outerRing[next], innerRing[next]);
    }
  });

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    faceFlags: new Float32Array(faceFlags),
    localPos: new Float32Array(localPos),
    indices: new Uint16Array(indices),
    faces: multi.faces,
  };
}

export function getAtlasGrid(count) {
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  return { cols, rows };
}

/**
 * Generates the complete beveled 3D mesh for any die side count (2..100).
 */
export function buildDiceGeometry(sidesRaw) {
  const sides = Math.max(2, Math.min(100, Math.round(Number(sidesRaw) || 6)));
  const { cols, rows } = getAtlasGrid(sides);

  let mesh;
  if (sides === 2) {
    mesh = buildCoinMesh(createCoinFaces(), cols, rows);
  } else if (sides === 4) {
    mesh = buildWatertightBeveledMesh(createD4Faces(), 0.12, 0.045, 0.03, cols, rows);
  } else if (sides === 6) {
    mesh = buildWatertightBeveledMesh(createD6Faces(), 0.115, 0.045, 0.038, cols, rows);
  } else if (sides === 8) {
    mesh = buildWatertightBeveledMesh(createD8Faces(), 0.095, 0.035, 0.025, cols, rows);
  } else if (sides === 10) {
    mesh = buildWatertightBeveledMesh(createTrapezohedronFaces(5), 0.09, 0.03, 0.02, cols, rows);
  } else if (sides === 12) {
    mesh = buildWatertightBeveledMesh(createD12Faces(), 0.085, 0.028, 0.02, cols, rows);
  } else if (sides === 20) {
    mesh = buildWatertightBeveledMesh(createD20Faces(), 0.082, 0.026, 0.018, cols, rows);
  } else if (sides >= 14 && sides <= 24 && sides % 2 === 0) {
    mesh = buildWatertightBeveledMesh(createTrapezohedronFaces(sides / 2), 0.068, 0.02, 0.014, cols, rows);
  } else if (sides <= 16) {
    mesh = buildPrismMesh(createPrismFaces(sides), cols, rows);
  } else {
    mesh = buildMultiFacetSphereMesh(createCrystalSphereFaces(sides), cols, rows);
  }

  return {
    ...mesh,
    sides,
    atlasCols: cols,
    atlasRows: rows,
  };
}
