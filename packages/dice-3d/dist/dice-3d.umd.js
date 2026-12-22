/* Lumina Dice 3D v1.0.0 | MIT License | Zero-dependency 3D WebGL Dice Engine */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    var api = factory();
    root.LuminaDice = api;
    root.Dice3D = api.Dice3D;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // --- math.js ---
  /**
   * Minimal vector & quaternion math helpers (zero dependencies).
   */
  
  function vec3(x = 0, y = 0, z = 0) {
    return [x, y, z];
  }
  
  function add3(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }
  
  function sub3(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }
  
  function scale3(a, s) {
    return [a[0] * s, a[1] * s, a[2] * s];
  }
  
  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }
  
  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }
  
  function len3(a) {
    return Math.hypot(a[0], a[1], a[2]);
  }
  
  function norm3(a) {
    const l = len3(a);
    if (l < 1e-8) return [0, 0, 1];
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  
  function lerp3(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
  }
  
  function quatIdentity() {
    return [0, 0, 0, 1]; // x, y, z, w
  }
  
  function quatNormalize(q) {
    const l = Math.hypot(q[0], q[1], q[2], q[3]);
    if (l < 1e-8) return [0, 0, 0, 1];
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
  
  function quatMultiply(a, b) {
    const ax = a[0], ay = a[1], az = a[2], aw = a[3];
    const bx = b[0], by = b[1], bz = b[2], bw = b[3];
    return [
      aw * bx + ax * bw + ay * bz - az * by,
      aw * by - ax * bz + ay * bw + az * bx,
      aw * bz + ax * by - ay * bx + az * bw,
      aw * bw - ax * bx - ay * by - az * bz,
    ];
  }
  
  function quatFromAxisAngle(axis, angle) {
    const n = norm3(axis);
    const half = angle * 0.5;
    const s = Math.sin(half);
    return [n[0] * s, n[1] * s, n[2] * s, Math.cos(half)];
  }
  
  function quatFromMat3(m) {
    // m is column-major? Here pass rows: [r0x, r0y, r0z, r1x, r1y, r1z, r2x, r2y, r2z]
    const m00 = m[0], m01 = m[1], m02 = m[2];
    const m10 = m[3], m11 = m[4], m12 = m[5];
    const m20 = m[6], m21 = m[7], m22 = m[8];
    const trace = m00 + m11 + m22;
    let x, y, z, w;
    if (trace > 0) {
      const s = Math.sqrt(trace + 1.0) * 2;
      w = 0.25 * s;
      x = (m21 - m12) / s;
      y = (m02 - m20) / s;
      z = (m10 - m01) / s;
    } else if (m00 > m11 && m00 > m22) {
      const s = Math.sqrt(1.0 + m00 - m11 - m22) * 2;
      w = (m21 - m12) / s;
      x = 0.25 * s;
      y = (m01 + m10) / s;
      z = (m02 + m20) / s;
    } else if (m11 > m22) {
      const s = Math.sqrt(1.0 + m11 - m00 - m22) * 2;
      w = (m02 - m20) / s;
      x = (m01 + m10) / s;
      y = 0.25 * s;
      z = (m12 + m21) / s;
    } else {
      const s = Math.sqrt(1.0 + m22 - m00 - m11) * 2;
      w = (m10 - m01) / s;
      x = (m02 + m20) / s;
      y = (m12 + m21) / s;
      z = 0.25 * s;
    }
    return quatNormalize([x, y, z, w]);
  }
  
  function quatSlerp(a, b, t) {
    let ax = a[0], ay = a[1], az = a[2], aw = a[3];
    let bx = b[0], by = b[1], bz = b[2], bw = b[3];
    let cosHalf = ax * bx + ay * by + az * bz + aw * bw;
    if (cosHalf < 0) {
      bx = -bx; by = -by; bz = -bz; bw = -bw;
      cosHalf = -cosHalf;
    }
    if (cosHalf > 0.9995) {
      return quatNormalize([
        ax + (bx - ax) * t,
        ay + (by - ay) * t,
        az + (bz - az) * t,
        aw + (bw - aw) * t,
      ]);
    }
    const halfAngle = Math.acos(Math.min(1, cosHalf));
    const sinHalf = Math.sin(halfAngle);
    const ratioA = Math.sin((1 - t) * halfAngle) / sinHalf;
    const ratioB = Math.sin(t * halfAngle) / sinHalf;
    return [
      ax * ratioA + bx * ratioB,
      ay * ratioA + by * ratioB,
      az * ratioA + bz * ratioB,
      aw * ratioA + bw * ratioB,
    ];
  }
  
  function quatToMat4(q, tx = 0, ty = 0, tz = 0, s = 1) {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
  
    return new Float32Array([
      (1 - (yy + zz)) * s, (xy + wz) * s,       (xz - wy) * s,       0,
      (xy - wz) * s,       (1 - (xx + zz)) * s, (yz + wx) * s,       0,
      (xz + wy) * s,       (yz - wx) * s,       (1 - (xx + yy)) * s, 0,
      tx,                  ty,                  tz,                  1,
    ]);
  }
  
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad * 0.5);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }
  
  function mat4LookAt(eye, center, up) {
    const z = norm3(sub3(eye, center));
    const x = norm3(cross3(up, z));
    const y = cross3(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1,
    ]);
  }
  
  /**
   * Returns the quaternion that rotates local face basis (tangent -> +X, bitangent -> +Y, normal -> +Z)
   * so the face sits upright directly facing the camera.
   */
  function quatForFace(face) {
    const t = norm3(face.tangent);
    const b = norm3(face.bitangent);
    const n = norm3(face.normal);
    // Desired matrix R maps t -> (1,0,0), b -> (0,1,0), n -> (0,0,1), so rows are t, b, n.
    return quatFromMat3([
      t[0], t[1], t[2],
      b[0], b[1], b[2],
      n[0], n[1], n[2],
    ]);
  }
  
  function hexToRgb(hex, fallback = [0.75, 0.22, 0.17]) {
    if (!hex || typeof hex !== 'string') return fallback;
    let clean = hex.trim().replace(/^#/, '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
    const num = parseInt(clean, 16);
    return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
  }
  
  function secureRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
      let val;
      do {
        crypto.getRandomValues(arr);
        val = arr[0];
      } while (val >= limit);
      return val % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
  }
  
  // --- geometry.js ---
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
  
  function getAtlasGrid(count) {
    const cols = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / cols);
    return { cols, rows };
  }
  
  /**
   * Generates the complete beveled 3D mesh for any die side count (2..100).
   */
  function buildDiceGeometry(sidesRaw) {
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
  
  // --- textures.js ---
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
  
  function chooseCellSize(sides, cols, rows, renderedPx, maxTextureSize = 4096) {
    // Aim for razor-sharp 2x oversampling relative to on-screen face width
    const faceScreenFactor = sides <= 6 ? 0.82 : sides <= 12 ? 0.62 : sides <= 24 ? 0.48 : 0.34;
    const desired = Math.ceil(renderedPx * faceScreenFactor * 1.4);
    const clamped = Math.max(128, Math.min(512, desired));
    // Round up to clean power-of-2 bucket for texture stability
    const bucket = clamped <= 128 ? 128 : clamped <= 256 ? 256 : 512;
    const maxByGpu = Math.floor(maxTextureSize / Math.max(cols, rows));
    return Math.max(64, Math.min(bucket, maxByGpu));
  }
  
  function buildDiceAtlasCanvas(geometry, faceStyle, cellSize) {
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
  
  // --- shaders.js ---
  /**
   * Studio PBR-inspired GLSL shaders for luxury dice rendering:
   * - Dual-lobe clearcoat specular + analytical studio softbox reflection map
   * - Seamless 3D procedural marble veining, stone matte grain, metallic anodizing,
   *   iridescent pearl sheen, and translucent crystal depth glow
   * - Dynamic grounded contact shadow + subtle landing ripple ring
   */
  
  const DICE_VERT = `
  attribute vec3 aPosition;
  attribute vec3 aNormal;
  attribute vec2 aUv;
  attribute float aFaceFlag;
  attribute vec3 aLocalPos;
  
  uniform mat4 uModel;
  uniform mat4 uView;
  uniform mat4 uProj;
  
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vFaceFlag;
  varying vec3 vLocalPos;
  
  void main() {
    vec4 world = uModel * vec4(aPosition, 1.0);
    vWorldPos = world.xyz;
    // uModel has uniform scale, so mat3 transform preserves normal direction
    vWorldNormal = normalize(mat3(uModel) * aNormal);
    vUv = aUv;
    vFaceFlag = aFaceFlag;
    vLocalPos = aLocalPos;
    gl_Position = uProj * uView * world;
  }
  `;
  
  const DICE_FRAG = `
  precision highp float;
  
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vFaceFlag;
  varying vec3 vLocalPos;
  
  uniform sampler2D uAtlas;
  uniform vec3 uColor;
  uniform vec3 uTextColor;
  uniform vec3 uCameraPos;
  uniform int uFinish; // 0 glossy, 1 matte, 2 metallic, 3 marble, 4 pearl, 5 crystal
  uniform float uTime;
  
  // Compact 3D value noise for seamless marble & matte micro-grain
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  
  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
  
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  
    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);
    return mix(nxy0, nxy1, f.z);
  }
  
  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p *= 2.07;
      a *= 0.5;
    }
    return v;
  }
  
  // Analytical studio softbox environment reflection (infinite sharpness!)
  vec3 studioEnv(vec3 r, float roughness) {
    float up = clamp(r.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 sky = mix(vec3(0.11, 0.12, 0.15), vec3(0.60, 0.64, 0.70), pow(up, 1.1));
  
    // Main overhead warm key softbox
    vec3 box1Dir = normalize(vec3(0.45, 0.78, 0.55));
    float box1 = smoothstep(0.76 - roughness * 0.4, 0.96, dot(r, box1Dir));
  
    // Side cool strip light
    vec3 box2Dir = normalize(vec3(-0.82, 0.25, 0.50));
    float box2 = smoothstep(0.70 - roughness * 0.38, 0.94, dot(r, box2Dir));
  
    // Subtle rim horizon glow
    float rimStrip = smoothstep(0.82 - roughness * 0.3, 0.98, 1.0 - abs(r.y - 0.08));
  
    return sky + box1 * vec3(1.15, 1.09, 0.98) * (1.05 - roughness * 0.55)
               + box2 * vec3(0.55, 0.68, 0.85) * (0.95 - roughness * 0.45)
               + rimStrip * vec3(0.22, 0.23, 0.25);
  }
  
  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(uCameraPos - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);
    vec3 R = reflect(-V, N);
  
    vec4 mask = texture2D(uAtlas, vUv);
    float ink = vFaceFlag > 0.5 ? mask.r : 0.0;
    float aoCrevice = vFaceFlag > 0.5 ? mask.g : 0.0;
    float innerRim = vFaceFlag > 0.5 ? mask.b : 0.0;
  
    // Determine base body albedo & material parameters per finish
    vec3 baseColor = uColor;
    float roughness = 0.14;
    float metalness = 0.04;
    float clearcoat = 0.90;
    float rimGlow = 0.0;
    vec3 iridescent = vec3(0.0);
  
    if (uFinish == 1) {
      // Matte ceramic / velvet resin
      float grain = (noise3(vLocalPos * 26.0) - 0.5) * 0.045;
      baseColor = clamp(baseColor + grain, 0.0, 1.0);
      roughness = 0.62;
      metalness = 0.0;
      clearcoat = 0.08;
    } else if (uFinish == 2) {
      // Brushed anodized metallic
      float brush = (noise3(vec3(vLocalPos.x * 18.0, vLocalPos.y * 5.0, vLocalPos.z * 18.0)) - 0.5) * 0.05;
      baseColor = clamp(baseColor * (1.02 + brush), 0.0, 1.0);
      roughness = 0.22;
      metalness = 0.88;
      clearcoat = 0.42;
    } else if (uFinish == 3) {
      // Soft organic 3D stone marble veining
      float warp = fbm(vLocalPos * 1.9 + vec3(1.7, 3.1, 2.4));
      float cloud = fbm(vLocalPos * 2.8 - vec3(warp * 0.8));
      float veinRaw = sin(vLocalPos.x * 2.1 + vLocalPos.y * 1.5 + vLocalPos.z * 1.8 + warp * 4.4);
      float broadVein = smoothstep(0.65, 1.0, 1.0 - abs(veinRaw));
      float fineRaw = sin(vLocalPos.x * 4.6 - vLocalPos.y * 3.1 + vLocalPos.z * 3.8 + warp * 6.0);
      float fineVein = smoothstep(0.86, 1.0, 1.0 - abs(fineRaw));
      float lum = dot(baseColor, vec3(0.299, 0.587, 0.114));
      vec3 veinColor = lum > 0.45 ? baseColor * 0.56 : mix(baseColor, vec3(0.92, 0.89, 0.82), 0.38);
      vec3 accentVein = lum > 0.45 ? baseColor * 0.38 : mix(baseColor, vec3(0.96, 0.92, 0.84), 0.52);
      baseColor = mix(baseColor * (0.86 + cloud * 0.24), veinColor, broadVein * 0.58);
      baseColor = mix(baseColor, accentVein, fineVein * 0.42);
      roughness = 0.18;
      metalness = 0.02;
      clearcoat = 0.78;
    } else if (uFinish == 4) {
      // Iridescent pearl sheen shifting gracefully with view angle
      float f = pow(1.0 - NdotV, 2.2);
      float swirl = fbm(vLocalPos * 3.2);
      vec3 shift = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + f * 3.4 + swirl * 2.6);
      iridescent = mix(baseColor, shift, 0.36) * f * 0.55;
      baseColor = mix(baseColor, baseColor * 1.15 + vec3(0.06), swirl * 0.28);
      roughness = 0.17;
      metalness = 0.18;
      clearcoat = 0.92;
    } else if (uFinish == 5) {
      // Gemstone crystal with deep core, internal facet caustics, and glassy Fresnel rim
      float facetDepth = fbm(vLocalPos * 4.2 - V * 0.85);
      float caustic = pow(max(0.0, sin(vLocalPos.x * 5.0 + vLocalPos.y * 4.0 + facetDepth * 4.5)), 4.0);
      float fresnelRim = pow(1.0 - NdotV, 2.1);
      vec3 deepCore = baseColor * 0.46;
      vec3 brightEdge = mix(baseColor * 1.55, vec3(0.92, 0.96, 1.0), 0.42);
      baseColor = mix(deepCore, brightEdge, clamp(fresnelRim * 0.82 + caustic * 0.32, 0.0, 1.0));
      roughness = 0.045;
      metalness = 0.16;
      clearcoat = 1.0;
      rimGlow = pow(1.0 - NdotV, 2.6) * 0.88;
    }
  
    // Slight AO crevice darkening right around engraved numerals/pips
    float creviceDark = 1.0 - max(0.0, aoCrevice - ink) * 0.30;
    // Blend crisp ink color over body
    vec3 albedo = mix(baseColor * creviceDark, uTextColor, ink);
    // Subtle lower-right inner edge bevel highlight around numerals/pips
    albedo += innerRim * 0.07 * (1.0 - ink);
  
    // Adjust roughness slightly on painted ink so numerals look crisp and readable
    roughness = mix(roughness, 0.30, ink * 0.85);
    metalness = mix(metalness, 0.08, ink);
  
    // Three-point studio lighting
    vec3 L1 = normalize(vec3(0.55, 0.72, 0.65));   // Warm key light
    vec3 L2 = normalize(vec3(-0.78, 0.32, 0.52));  // Cool fill light
    vec3 L3 = normalize(vec3(0.10, -0.58, -0.78)); // Rim / backlight
  
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
  
    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);
    float diff3 = max(dot(N, L3), 0.0);
  
    // Wrap diffuse slightly for soft luxurious studio shading
    float wrap1 = clamp((dot(N, L1) + 0.35) / 1.35, 0.0, 1.0);
    float wrap2 = clamp((dot(N, L2) + 0.45) / 1.45, 0.0, 1.0);
  
    // Specular exponents mapped from roughness
    float specPow = exp2(10.0 * (1.0 - roughness) + 1.5);
    float spec1 = pow(max(dot(N, H1), 0.0), specPow) * (0.28 + 0.72 * (1.0 - roughness));
    float spec2 = pow(max(dot(N, H2), 0.0), specPow * 0.55) * 0.35;
  
    // Tight clearcoat highlight
    float ccSpec = pow(max(dot(N, H1), 0.0), 115.0) * clearcoat * (1.0 - ink * 0.55);
  
    // Fresnel term
    vec3 F0 = mix(vec3(0.045), albedo, metalness);
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - NdotV, 5.0);
  
    vec3 envColor = studioEnv(R, roughness);
    vec3 envReflect = envColor * F * (uFinish == 2 ? 1.05 : 0.78) * (1.0 - ink * 0.55);
  
    // Diffuse & specular lighting assembly
    vec3 diffuse = albedo * (1.0 - metalness * 0.78) * (
      vec3(0.18, 0.19, 0.22) +
      vec3(0.86, 0.83, 0.78) * wrap1 * 0.72 +
      vec3(0.42, 0.50, 0.62) * wrap2 * 0.42
    );
  
    // Keep ink very crisp & readable even when base die is glossy/metallic
    vec3 specTint = mix(vec3(1.0), albedo, metalness * 0.9);
    vec3 specular = specTint * (spec1 * vec3(1.0, 0.97, 0.92) * 0.62 + spec2 * vec3(0.75, 0.84, 1.0) * 0.45);
    specular += vec3(1.0, 0.98, 0.94) * ccSpec * 0.72;
  
    // Crisp subtle silhouette rim lighting
    float rimFactor = pow(1.0 - NdotV, 3.2) * (0.28 + 0.5 * diff3);
    vec3 rimColor = mix(vec3(0.88, 0.90, 0.96), albedo * 1.4, metalness * 0.5) * rimFactor;
  
    vec3 finalColor = diffuse + specular + envReflect + rimColor + iridescent + (albedo * rimGlow);
  
    // Subtle ACES-inspired soft highlight rolloff so bright clearcoat never clips harshly
    finalColor = finalColor / (finalColor + vec3(0.92)) * 1.88;
    finalColor = pow(max(finalColor, vec3(0.0)), vec3(0.94));
  
    float alpha = uFinish == 5 ? mix(0.88, 0.99, clamp(ink + pow(1.0 - NdotV, 1.8) * 0.45, 0.0, 1.0)) : 1.0;
    gl_FragColor = vec4(finalColor, alpha);
  }
  `;
  
  const SHADOW_VERT = `
  attribute vec2 aPos;
  uniform mat4 uView;
  uniform mat4 uProj;
  uniform vec2 uScale;
  uniform vec3 uOffset;
  
  varying vec2 vLocal;
  
  void main() {
    vLocal = aPos;
    vec3 p = vec3(aPos.x * uScale.x, aPos.y * uScale.y, 0.0) + uOffset;
    gl_Position = uProj * uView * vec4(p, 1.0);
  }
  `;
  
  const SHADOW_FRAG = `
  precision mediump float;
  varying vec2 vLocal;
  
  uniform float uOpacity;
  uniform float uRippleProgress;
  uniform vec3 uRippleColor;
  
  void main() {
    float d = length(vLocal);
    float shadow = exp(-d * d * 4.4) * uOpacity;
  
    // Soft expanding landing ripple ring
    float ring = 0.0;
    if (uRippleProgress > 0.0 && uRippleProgress < 1.0) {
      float radius = mix(0.32, 0.98, uRippleProgress);
      float width = 0.065;
      float dist = abs(d - radius);
      ring = smoothstep(width, 0.0, dist) * (1.0 - uRippleProgress) * 0.36;
    }
  
    vec3 col = mix(vec3(0.0, 0.0, 0.0), uRippleColor, clamp(ring * 2.5, 0.0, 1.0));
    float alpha = clamp(shadow + ring, 0.0, 0.72);
    gl_FragColor = vec4(col, alpha);
  }
  `;
  
  // --- audio.js ---
  /**
   * Zero-dependency Web Audio synthesizer for crisp tactile dice clack & settle sounds.
   */
  
  let sharedCtx = null;
  
  function getAudioCtx() {
    if (typeof window === 'undefined') return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!sharedCtx) {
      try {
        sharedCtx = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  }
  
  function playClack(intensity = 0.7, pitchJitter = 1.0) {
    const ctx = getAudioCtx();
    if (!ctx) return;
  
    const now = ctx.currentTime;
    const gainScale = Math.max(0.08, Math.min(1, intensity)) * 0.22;
  
    // Short crisp resonant body tap
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = (420 + Math.random() * 140) * pitchJitter;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, now + 0.045);
  
    oscGain.gain.setValueAtTime(gainScale * 0.85, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  
    // Subtle filtered noise snap for acrylic/resin tabletop texture
    const bufSize = Math.floor(ctx.sampleRate * 0.032);
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 2.5);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
  
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600 * pitchJitter, now);
    filter.Q.setValueAtTime(2.6, now);
  
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(gainScale * 1.15, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
  
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
  }
  
  function playRollSequence(durationMs = 1100) {
    // Schedule realistic diminishing tabletop bounces across the tumble
    const times = [0.02, 0.24, 0.45, 0.64, 0.80, 0.94];
    times.forEach((frac, i) => {
      const delay = Math.round(durationMs * frac);
      const intensity = i === times.length - 1 ? 0.55 : Math.max(0.18, 0.95 - i * 0.14);
      const pitch = i === times.length - 1 ? 0.82 : 0.92 + Math.random() * 0.24;
      setTimeout(() => playClack(intensity, pitch), delay);
    });
  }
  
  // --- dice3d.js ---
  const FINISH_MAP = {
    glossy: 0,
    matte: 1,
    metallic: 2,
    marble: 3,
    pearl: 4,
    crystal: 5,
  };
  
  const DEFAULT_OPTIONS = {
    sides: 6,
    color: '#b83227',
    textColor: '#f7f1e3',
    finish: 'glossy',
    faceStyle: 'auto', // 'auto' | 'pips' | 'numbers'
    sound: true,
    shadow: true,
    autoRotate: false,
    spinDuration: 1150,
    disabled: false,
    initialValue: null,
    onRollStart: null,
    onRollComplete: null,
    onChange: null,
  };
  
  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Dice3D shader error: ${msg}`);
    }
    return shader;
  }
  
  function createProgram(gl, vertSrc, fragSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const msg = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error(`Dice3D program link error: ${msg}`);
    }
    return prog;
  }
  
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }
  
  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }
  
  function notifyNative(event, payload) {
    try {
      if (typeof window !== 'undefined' && window.LuminaNativeBridge) {
        if (event === 'start' && typeof window.LuminaNativeBridge.onRollStart === 'function') {
          window.LuminaNativeBridge.onRollStart(payload.sides);
        } else if (event === 'end' && typeof window.LuminaNativeBridge.onRollComplete === 'function') {
          window.LuminaNativeBridge.onRollComplete(payload.value, payload.sides);
        }
      }
    } catch {
      // Ignore bridge errors in browser contexts
    }
  }
  
  class Dice3D {
    constructor(container, options = {}) {
      if (!container) throw new Error('Dice3D requires a container element.');
      this.container = typeof container === 'string' ? document.querySelector(container) : container;
      if (!this.container) throw new Error('Dice3D container element not found.');
  
      this.options = { ...DEFAULT_OPTIONS, ...options };
      this.options.sides = Math.max(2, Math.min(100, Math.round(Number(this.options.sides) || 6)));
  
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'dice-3d-canvas';
      this.canvas.setAttribute('role', 'button');
      this.canvas.setAttribute('tabindex', this.options.disabled ? '-1' : '0');
      this.canvas.setAttribute('aria-label', `3D ${this.options.sides}-sided die. Click or press Enter to roll.`);
      this.canvas.style.cssText =
        'display:block;width:100%;height:100%;cursor:pointer;touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent;outline:none;';
  
      this.container.appendChild(this.canvas);
  
      // State
      this.geometry = null;
      this.currentValue = this.options.initialValue != null
        ? Math.max(1, Math.min(this.options.sides, Math.round(this.options.initialValue)))
        : this.options.sides;
      this.currentQuat = quatIdentity();
      this.targetQuat = quatIdentity();
      this.isRolling = false;
      this.rollState = null;
      this.rollPromiseResolve = null;
      this.rippleProgress = 0;
      this.rippleActive = false;
      this.hoverScale = 1.0;
      this.targetHoverScale = 1.0;
      this.lastCellSize = 0;
      this.renderedPx = 220;
      this.rafId = null;
      this.destroyed = false;
      this.startTime = performance.now();
      this.lastFrameTime = this.startTime;
  
      // Pointer interaction state
      this.pointerDown = false;
      this.pointerId = null;
      this.pointerStart = { x: 0, y: 0, t: 0 };
      this.pointerLast = { x: 0, y: 0, t: 0 };
      this.pointerMoved = false;
      this.dragVelocity = { x: 0, y: 0 };
      this.freeSpinVel = null;
  
      // Initialize renderer
      this.gl = null;
      this.fallbackCtx = null;
      this.initRenderer();
      this.rebuildGeometryAndAtlas(true);
  
      // Orient die nicely showing initial face with a slight inviting 3/4 tilt
      this.setFaceInstant(this.currentValue, true);
  
      // Bind events & resize observer
      this.bindEvents();
      this.resize();
      this.startLoop();
    }
  
    initRenderer() {
      const attrs = {
        antialias: true,
        alpha: true,
        premultipliedAlpha: false,
        depth: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      };
      let gl = null;
      try {
        gl = this.canvas.getContext('webgl', attrs) || this.canvas.getContext('experimental-webgl', attrs);
      } catch {
        gl = null;
      }
  
      if (!gl) {
        this.fallbackCtx = this.canvas.getContext('2d');
        return;
      }
  
      this.gl = gl;
      this.anisoExt =
        gl.getExtension('EXT_texture_filter_anisotropic') ||
        gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
        gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
      this.maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
  
      this.diceProgram = createProgram(gl, DICE_VERT, DICE_FRAG);
      this.diceLocs = {
        aPosition: gl.getAttribLocation(this.diceProgram, 'aPosition'),
        aNormal: gl.getAttribLocation(this.diceProgram, 'aNormal'),
        aUv: gl.getAttribLocation(this.diceProgram, 'aUv'),
        aFaceFlag: gl.getAttribLocation(this.diceProgram, 'aFaceFlag'),
        aLocalPos: gl.getAttribLocation(this.diceProgram, 'aLocalPos'),
        uModel: gl.getUniformLocation(this.diceProgram, 'uModel'),
        uView: gl.getUniformLocation(this.diceProgram, 'uView'),
        uProj: gl.getUniformLocation(this.diceProgram, 'uProj'),
        uAtlas: gl.getUniformLocation(this.diceProgram, 'uAtlas'),
        uColor: gl.getUniformLocation(this.diceProgram, 'uColor'),
        uTextColor: gl.getUniformLocation(this.diceProgram, 'uTextColor'),
        uCameraPos: gl.getUniformLocation(this.diceProgram, 'uCameraPos'),
        uFinish: gl.getUniformLocation(this.diceProgram, 'uFinish'),
        uTime: gl.getUniformLocation(this.diceProgram, 'uTime'),
      };
  
      this.shadowProgram = createProgram(gl, SHADOW_VERT, SHADOW_FRAG);
      this.shadowLocs = {
        aPos: gl.getAttribLocation(this.shadowProgram, 'aPos'),
        uView: gl.getUniformLocation(this.shadowProgram, 'uView'),
        uProj: gl.getUniformLocation(this.shadowProgram, 'uProj'),
        uScale: gl.getUniformLocation(this.shadowProgram, 'uScale'),
        uOffset: gl.getUniformLocation(this.shadowProgram, 'uOffset'),
        uOpacity: gl.getUniformLocation(this.shadowProgram, 'uOpacity'),
        uRippleProgress: gl.getUniformLocation(this.shadowProgram, 'uRippleProgress'),
        uRippleColor: gl.getUniformLocation(this.shadowProgram, 'uRippleColor'),
      };
  
      // Static shadow quad buffer
      this.shadowBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  
      // Dynamic dice buffers
      this.posBuf = gl.createBuffer();
      this.normBuf = gl.createBuffer();
      this.uvBuf = gl.createBuffer();
      this.flagBuf = gl.createBuffer();
      this.localBuf = gl.createBuffer();
      this.idxBuf = gl.createBuffer();
      this.atlasTex = gl.createTexture();
  
      this.cameraPos = [0, 0, 4.15];
      this.viewMat = mat4LookAt(this.cameraPos, [0, 0, 0], [0, 1, 0]);
      this.projMat = mat4Perspective((38 * Math.PI) / 180, 1, 0.1, 30);
  
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
  
    rebuildGeometryAndAtlas(forceAtlas = false) {
      const sidesChanged = !this.geometry || this.geometry.sides !== this.options.sides;
      if (sidesChanged) {
        this.geometry = buildDiceGeometry(this.options.sides);
        if (this.gl) {
          const gl = this.gl;
          gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
          gl.bufferData(gl.ARRAY_BUFFER, this.geometry.positions, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuf);
          gl.bufferData(gl.ARRAY_BUFFER, this.geometry.normals, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
          gl.bufferData(gl.ARRAY_BUFFER, this.geometry.uvs, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.flagBuf);
          gl.bufferData(gl.ARRAY_BUFFER, this.geometry.faceFlags, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.localBuf);
          gl.bufferData(gl.ARRAY_BUFFER, this.geometry.localPos, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.geometry.indices, gl.STATIC_DRAW);
          this.indexCount = this.geometry.indices.length;
        }
        if (this.currentValue > this.options.sides) {
          this.currentValue = this.options.sides;
        }
        this.canvas.setAttribute(
          'aria-label',
          `3D ${this.options.sides}-sided die showing ${this.currentValue}. Click or press Enter to roll.`
        );
      }
  
      if (this.gl) {
        const targetCell = chooseCellSize(
          this.geometry.sides,
          this.geometry.atlasCols,
          this.geometry.atlasRows,
          this.renderedPx,
          this.maxTexSize
        );
        if (forceAtlas || sidesChanged || targetCell !== this.lastCellSize) {
          this.rebuildAtlasTexture(targetCell);
        }
      }
    }
  
    rebuildAtlasTexture(cellSize) {
      const gl = this.gl;
      if (!gl || !this.geometry) return;
      this.lastCellSize = cellSize;
      const atlasCanvas = buildDiceAtlasCanvas(this.geometry, this.options.faceStyle, cellSize);
  
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
  
      // Check power-of-two for mipmaps in WebGL1
      const isPOT = (n) => (n & (n - 1)) === 0;
      if (isPOT(atlasCanvas.width) && isPOT(atlasCanvas.height)) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  
      if (this.anisoExt) {
        const maxAniso = gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
        gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
      }
    }
  
    findFaceByValue(val) {
      const clamped = Math.max(1, Math.min(this.options.sides, Math.round(val)));
      return this.geometry.faces.find((f) => f.value === clamped) || this.geometry.faces[0];
    }
  
    setFaceInstant(value, invitingTilt = false) {
      const face = this.findFaceByValue(value);
      this.currentValue = face.value;
      let q = quatForFace(face);
      if (invitingTilt) {
        // Gentle 3/4 showcase tilt so 3D bevels and neighboring faces read immediately
        const tiltY = quatFromAxisAngle([0, 1, 0], -0.30);
        const tiltX = quatFromAxisAngle([1, 0, 0], 0.24);
        q = quatNormalize(quatMultiply(tiltX, quatMultiply(tiltY, q)));
      }
      this.currentQuat = q;
      this.targetQuat = q;
      this.rollState = null;
      this.isRolling = false;
      this.freeSpinVel = null;
      this.canvas.setAttribute(
        'aria-label',
        `3D ${this.options.sides}-sided die showing ${this.currentValue}. Click or press Enter to roll.`
      );
    }
  
    /**
     * Triggers a lively physical 3D spin landing cleanly on `targetValue` (or a secure random value).
     * Returns a Promise resolving to the rolled face number.
     */
    roll(targetValue = null, customSpinAxis = null) {
      if (this.destroyed || this.options.disabled) {
        return Promise.resolve(this.currentValue);
      }
  
      // If a roll is already active, cancel previous promise cleanly and start fresh
      if (this.rollPromiseResolve) {
        this.rollPromiseResolve(this.currentValue);
        this.rollPromiseResolve = null;
      }
  
      const rolled =
        targetValue != null
          ? Math.max(1, Math.min(this.options.sides, Math.round(targetValue)))
          : secureRandomInt(this.options.sides) + 1;
  
      const targetFace = this.findFaceByValue(rolled);
      const endQuat = quatForFace(targetFace);
      const startQuat = this.currentQuat.slice();
  
      // Pick a rich dynamic tumble axis
      let axis;
      if (customSpinAxis && Math.hypot(customSpinAxis[0], customSpinAxis[1]) > 0.05) {
        axis = norm3([customSpinAxis[0], customSpinAxis[1], (Math.random() - 0.5) * 0.65]);
      } else {
        const a = Math.random() * Math.PI * 2;
        axis = norm3([Math.cos(a) * 0.85, Math.sin(a) * 0.85, (Math.random() - 0.5) * 0.9]);
      }
  
      const duration = Math.max(450, Number(this.options.spinDuration) || 1150);
      const spins = 2.4 + Math.random() * 1.4; // Full 3D rotations
  
      this.isRolling = true;
      this.freeSpinVel = null;
      this.currentValue = rolled;
      this.targetQuat = endQuat;
      this.rippleActive = false;
      this.rippleProgress = 0;
  
      this.rollState = {
        startTime: performance.now(),
        duration,
        startQuat,
        endQuat,
        axis,
        totalSpinAngle: spins * Math.PI * 2,
        secondaryAxis: norm3([axis[1], -axis[0], 0.45]),
        secondaryAngle: (1.2 + Math.random() * 0.8) * Math.PI * 2,
      };
  
      if (this.options.sound) {
        playRollSequence(duration);
      }
      notifyNative('start', { sides: this.options.sides });
      if (typeof this.options.onRollStart === 'function') {
        this.options.onRollStart({ sides: this.options.sides });
      }
  
      return new Promise((resolve) => {
        this.rollPromiseResolve = resolve;
      });
    }
  
    setOptions(partial = {}) {
      const prevSides = this.options.sides;
      const prevStyle = this.options.faceStyle;
      const prevDisabled = this.options.disabled;
  
      Object.assign(this.options, partial);
      this.options.sides = Math.max(2, Math.min(100, Math.round(Number(this.options.sides) || 6)));
  
      if (this.options.disabled !== prevDisabled) {
        this.canvas.setAttribute('tabindex', this.options.disabled ? '-1' : '0');
        this.canvas.style.cursor = this.options.disabled ? 'default' : 'pointer';
      }
  
      const sidesChanged = this.options.sides !== prevSides;
      const styleChanged = this.options.faceStyle !== prevStyle;
  
      if (sidesChanged || styleChanged) {
        this.rebuildGeometryAndAtlas(styleChanged);
        if (sidesChanged) {
          this.setFaceInstant(this.options.sides, true);
        }
      }
  
      if (typeof this.options.onChange === 'function') {
        this.options.onChange({ ...this.options, value: this.currentValue });
      }
    }
  
    getValue() {
      return this.currentValue;
    }
  
    getOptions() {
      return { ...this.options };
    }
  
    resize() {
      if (this.destroyed) return;
      const rect = this.container.getBoundingClientRect();
      const cssW = Math.max(1, rect.width || this.container.clientWidth || 220);
      const cssH = Math.max(1, rect.height || this.container.clientHeight || 220);
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const renderScale = cssW <= 600 && cssH <= 600 ? Math.max(dpr, 2.0) : dpr;
      const pixelW = Math.max(1, Math.min(1800, Math.round(cssW * renderScale)));
      const pixelH = Math.max(1, Math.min(1800, Math.round(cssH * renderScale)));
  
      if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
        this.canvas.width = pixelW;
        this.canvas.height = pixelH;
      }
  
      const minDim = Math.min(pixelW, pixelH);
      const bucketChanged = Math.abs(minDim - this.renderedPx) > 36;
      this.renderedPx = minDim;
  
      if (this.gl) {
        this.gl.viewport(0, 0, pixelW, pixelH);
        const aspect = pixelW / pixelH;
        this.projMat = mat4Perspective((38 * Math.PI) / 180, aspect, 0.1, 30);
        // Adjust camera slightly for wide or narrow aspect ratios so the die always fills frame crisply
        const camDist = aspect < 1 ? 4.15 / Math.max(0.55, aspect) : 4.15;
        this.cameraPos = [0, 0, camDist];
        this.viewMat = mat4LookAt(this.cameraPos, [0, 0, 0], [0, 1, 0]);
        if (bucketChanged) {
          this.rebuildGeometryAndAtlas(false);
        }
      }
    }
  
    bindEvents() {
      this._onPointerDown = (e) => {
        if (this.options.disabled) return;
        this.pointerDown = true;
        this.pointerId = e.pointerId;
        this.pointerMoved = false;
        this.pointerStart = { x: e.clientX, y: e.clientY, t: performance.now() };
        this.pointerLast = { ...this.pointerStart };
        this.dragVelocity = { x: 0, y: 0 };
        this.freeSpinVel = null;
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if unavailable
        }
      };
  
      this._onPointerMove = (e) => {
        if (!this.pointerDown || e.pointerId !== this.pointerId) return;
        const dx = e.clientX - this.pointerLast.x;
        const dy = e.clientY - this.pointerLast.y;
        const totalDist = Math.hypot(e.clientX - this.pointerStart.x, e.clientY - this.pointerStart.y);
        const now = performance.now();
        const dt = Math.max(4, now - this.pointerLast.t);
  
        if (totalDist > 7) {
          this.pointerMoved = true;
          if (!this.isRolling) {
            // Orbit die smoothly under finger/cursor
            const sens = 0.011;
            const qy = quatFromAxisAngle([0, 1, 0], dx * sens);
            const qx = quatFromAxisAngle([1, 0, 0], dy * sens);
            this.currentQuat = quatNormalize(quatMultiply(qx, quatMultiply(qy, this.currentQuat)));
          }
        }
        this.dragVelocity = { x: dx / dt, y: dy / dt };
        this.pointerLast = { x: e.clientX, y: e.clientY, t: now };
      };
  
      this._onPointerUp = (e) => {
        if (!this.pointerDown || e.pointerId !== this.pointerId) return;
        this.pointerDown = false;
        try {
          this.canvas.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
        const elapsed = performance.now() - this.pointerStart.t;
        const speed = Math.hypot(this.dragVelocity.x, this.dragVelocity.y);
  
        if (!this.pointerMoved && elapsed < 450) {
          // Crisp click / tap -> roll!
          this.roll();
        } else if (speed > 0.55) {
          // Energetic flick -> roll along flick direction!
          this.roll(null, [this.dragVelocity.y, this.dragVelocity.x]);
        }
      };
  
      this._onPointerEnter = () => {
        if (!this.options.disabled) this.targetHoverScale = 1.04;
      };
      this._onPointerLeave = () => {
        this.targetHoverScale = 1.0;
      };
      this._onKeyDown = (e) => {
        if (this.options.disabled) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.roll();
        }
      };
  
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      window.addEventListener('pointermove', this._onPointerMove);
      window.addEventListener('pointerup', this._onPointerUp);
      window.addEventListener('pointercancel', this._onPointerUp);
      this.canvas.addEventListener('pointerenter', this._onPointerEnter);
      this.canvas.addEventListener('pointerleave', this._onPointerLeave);
      this.canvas.addEventListener('keydown', this._onKeyDown);
  
      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver(() => this.resize());
        this._resizeObserver.observe(this.container);
      } else {
        this._onWindowResize = () => this.resize();
        window.addEventListener('resize', this._onWindowResize);
      }
    }
  
    startLoop() {
      const tick = (now) => {
        if (this.destroyed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
        this.lastFrameTime = now;
        this.update(now, dt);
        this.render(now);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  
    update(now, dt) {
      // Smooth hover lift scaling
      this.hoverScale += (this.targetHoverScale - this.hoverScale) * Math.min(1, dt * 10);
  
      // Advance landing ripple ring
      if (this.rippleActive) {
        this.rippleProgress += dt * 1.9;
        if (this.rippleProgress >= 1.0) {
          this.rippleActive = false;
          this.rippleProgress = 0;
        }
      }
  
      if (this.isRolling && this.rollState) {
        const rs = this.rollState;
        const rawT = (now - rs.startTime) / rs.duration;
        if (rawT >= 1.0) {
          this.currentQuat = rs.endQuat.slice();
          this.isRolling = false;
          this.rollState = null;
          this.rippleActive = true;
          this.rippleProgress = 0.001;
          this.liftY = 0;
          this.bounceScale = 1.0;
  
          this.canvas.setAttribute(
            'aria-label',
            `3D ${this.options.sides}-sided die showing ${this.currentValue}. Click or press Enter to roll.`
          );
          notifyNative('end', { value: this.currentValue, sides: this.options.sides });
          if (typeof this.options.onRollComplete === 'function') {
            this.options.onRollComplete({ value: this.currentValue, sides: this.options.sides });
          }
          if (this.rollPromiseResolve) {
            const done = this.rollPromiseResolve;
            this.rollPromiseResolve = null;
            done(this.currentValue);
          }
        } else {
          // Blend energetic tumble into exact spring-damped landing orientation
          const spinT = easeOutQuart(rawT);
          const remainAngle = (1 - spinT) * rs.totalSpinAngle;
          const remainSec = (1 - easeOutCubic(rawT)) * rs.secondaryAngle;
  
          const qSpin1 = quatFromAxisAngle(rs.axis, remainAngle);
          const qSpin2 = quatFromAxisAngle(rs.secondaryAxis, remainSec);
          const tumbling = quatNormalize(quatMultiply(qSpin1, quatMultiply(qSpin2, rs.endQuat)));
  
          // Smooth handoff during final 22% so it lands crisply without snap
          const settleT = rawT < 0.7 ? 0 : Math.pow((rawT - 0.7) / 0.3, 1.5);
          this.currentQuat = quatSlerp(tumbling, rs.endQuat, settleT);
  
          // Parabolic bounce arc in vertical Y + subtle pop scale
          const arc = Math.sin(Math.min(1, rawT * 1.15) * Math.PI);
          const miniBounce = rawT > 0.76 ? Math.sin(((rawT - 0.76) / 0.24) * Math.PI) * 0.14 : 0;
          this.liftY = arc * 0.34 + miniBounce * 0.16;
          this.bounceScale = 1.0 + arc * 0.10 + miniBounce * 0.04;
        }
      } else {
        this.liftY = 0;
        this.bounceScale = 1.0;
  
        if (this.options.autoRotate && !this.pointerDown) {
          const autoQ = quatFromAxisAngle([0.2, 1, 0.08], dt * 0.55);
          this.currentQuat = quatNormalize(quatMultiply(autoQ, this.currentQuat));
        }
      }
    }
  
    render(now) {
      if (this.gl) {
        this.renderWebGL(now);
      } else if (this.fallbackCtx) {
        this.renderFallback2D();
      }
    }
  
    renderWebGL(now) {
      const gl = this.gl;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  
      const tSec = (now - this.startTime) / 1000;
      const baseRgb = hexToRgb(this.options.color);
      const textRgb = hexToRgb(this.options.textColor, [0.97, 0.95, 0.89]);
  
      // Grounded contact shadow & landing ripple ring
      if (this.options.shadow || this.rippleActive) {
        gl.useProgram(this.shadowProgram);
        gl.depthMask(false);
  
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowBuf);
        gl.enableVertexAttribArray(this.shadowLocs.aPos);
        gl.vertexAttribPointer(this.shadowLocs.aPos, 2, gl.FLOAT, false, 0, 0);
  
        gl.uniformMatrix4fv(this.shadowLocs.uView, false, this.viewMat);
        gl.uniformMatrix4fv(this.shadowLocs.uProj, false, this.projMat);
  
        const liftNorm = Math.min(1, (this.liftY || 0) / 0.45);
        const sx = 1.02 + liftNorm * 0.24;
        const sy = 0.28 + liftNorm * 0.09;
        gl.uniform2f(this.shadowLocs.uScale, sx, sy);
        gl.uniform3f(this.shadowLocs.uOffset, 0, -1.16, 0);
        gl.uniform1f(this.shadowLocs.uOpacity, this.options.shadow ? 0.44 - liftNorm * 0.16 : 0.0);
        gl.uniform1f(this.shadowLocs.uRippleProgress, this.rippleActive ? this.rippleProgress : 0.0);
        gl.uniform3f(this.shadowLocs.uRippleColor, baseRgb[0], baseRgb[1], baseRgb[2]);
  
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.depthMask(true);
      }
  
      // Subtle idle breathing float
      const idleFloatY = this.isRolling ? 0 : Math.sin(tSec * 2.1) * 0.032;
      const totalY = idleFloatY + (this.liftY || 0);
      const totalScale = 0.98 * this.hoverScale * (this.bounceScale || 1.0);
  
      const modelMat = quatToMat4(this.currentQuat, 0, totalY, 0, totalScale);
  
      gl.useProgram(this.diceProgram);
  
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
      gl.enableVertexAttribArray(this.diceLocs.aPosition);
      gl.vertexAttribPointer(this.diceLocs.aPosition, 3, gl.FLOAT, false, 0, 0);
  
      gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuf);
      gl.enableVertexAttribArray(this.diceLocs.aNormal);
      gl.vertexAttribPointer(this.diceLocs.aNormal, 3, gl.FLOAT, false, 0, 0);
  
      gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
      gl.enableVertexAttribArray(this.diceLocs.aUv);
      gl.vertexAttribPointer(this.diceLocs.aUv, 2, gl.FLOAT, false, 0, 0);
  
      gl.bindBuffer(gl.ARRAY_BUFFER, this.flagBuf);
      gl.enableVertexAttribArray(this.diceLocs.aFaceFlag);
      gl.vertexAttribPointer(this.diceLocs.aFaceFlag, 1, gl.FLOAT, false, 0, 0);
  
      gl.bindBuffer(gl.ARRAY_BUFFER, this.localBuf);
      gl.enableVertexAttribArray(this.diceLocs.aLocalPos);
      gl.vertexAttribPointer(this.diceLocs.aLocalPos, 3, gl.FLOAT, false, 0, 0);
  
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
  
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
  
      gl.uniformMatrix4fv(this.diceLocs.uModel, false, modelMat);
      gl.uniformMatrix4fv(this.diceLocs.uView, false, this.viewMat);
      gl.uniformMatrix4fv(this.diceLocs.uProj, false, this.projMat);
      gl.uniform1i(this.diceLocs.uAtlas, 0);
      gl.uniform3f(this.diceLocs.uColor, baseRgb[0], baseRgb[1], baseRgb[2]);
      gl.uniform3f(this.diceLocs.uTextColor, textRgb[0], textRgb[1], textRgb[2]);
      gl.uniform3f(this.diceLocs.uCameraPos, this.cameraPos[0], this.cameraPos[1], this.cameraPos[2]);
      gl.uniform1i(this.diceLocs.uFinish, FINISH_MAP[this.options.finish] ?? 0);
      gl.uniform1f(this.diceLocs.uTime, tSec);
  
      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
    }
  
    renderFallback2D() {
      const ctx = this.fallbackCtx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);
      const size = Math.min(w, h) * 0.68;
      const r = size * 0.2;
      const x = (w - size) / 2;
      const y = (h - size) / 2;
  
      ctx.fillStyle = this.options.color;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, size, size, r);
      else ctx.rect(x, y, size, size);
      ctx.fill();
  
      ctx.fillStyle = this.options.textColor;
      ctx.font = `700 ${Math.round(size * 0.44)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(this.currentValue), w / 2, h / 2);
    }
  
    destroy() {
      this.destroyed = true;
      if (this.rafId != null) cancelAnimationFrame(this.rafId);
  
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      window.removeEventListener('pointermove', this._onPointerMove);
      window.removeEventListener('pointerup', this._onPointerUp);
      window.removeEventListener('pointercancel', this._onPointerUp);
      this.canvas.removeEventListener('pointerenter', this._onPointerEnter);
      this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
      this.canvas.removeEventListener('keydown', this._onKeyDown);
  
      if (this._resizeObserver) this._resizeObserver.disconnect();
      if (this._onWindowResize) window.removeEventListener('resize', this._onWindowResize);
  
      if (this.gl) {
        const gl = this.gl;
        gl.deleteBuffer(this.posBuf);
        gl.deleteBuffer(this.normBuf);
        gl.deleteBuffer(this.uvBuf);
        gl.deleteBuffer(this.flagBuf);
        gl.deleteBuffer(this.localBuf);
        gl.deleteBuffer(this.idxBuf);
        gl.deleteBuffer(this.shadowBuf);
        gl.deleteTexture(this.atlasTex);
        gl.deleteProgram(this.diceProgram);
        gl.deleteProgram(this.shadowProgram);
      }
  
      if (this.canvas.parentNode) {
        this.canvas.parentNode.removeChild(this.canvas);
      }
    }
  }
  
  // --- web-component.js ---
  /**
   * Custom Element `<dice-3d>` with Shadow DOM encapsulation.
   * Example:
   *   <dice-3d sides="20" color="#b83227" text-color="#f7f1e3" finish="glossy" size="240"></dice-3d>
   */
  
  const OBSERVED_ATTRS = [
    'sides',
    'color',
    'text-color',
    'finish',
    'face-style',
    'size',
    'sound',
    'shadow',
    'auto-rotate',
    'disabled',
    'spin-duration',
  ];
  
  function parseBool(val, fallback) {
    if (val == null) return fallback;
    if (val === '' || val === 'true' || val === '1') return true;
    if (val === 'false' || val === '0') return false;
    return fallback;
  }
  
  function registerDiceElement(tagName = 'dice-3d') {
    if (typeof window === 'undefined' || typeof customElements === 'undefined') return;
    if (customElements.get(tagName)) return;
  
    class Dice3DElement extends HTMLElement {
      static get observedAttributes() {
        return OBSERVED_ATTRS;
      }
  
      constructor() {
        super();
        this._shadow = this.attachShadow({ mode: 'open' });
        this._shadow.innerHTML = `
          <style>
            :host {
              display: inline-block;
              width: var(--dice-size, 220px);
              height: var(--dice-size, 220px);
              position: relative;
              vertical-align: middle;
            }
            .dice-mount {
              width: 100%;
              height: 100%;
            }
          </style>
          <div class="dice-mount" part="stage"></div>
        `;
        this._mount = this._shadow.querySelector('.dice-mount');
        this._instance = null;
      }
  
      connectedCallback() {
        this._applySize();
        if (!this._instance) {
          this._instance = new Dice3D(this._mount, {
            ...this._readOptions(),
            initialValue: this.hasAttribute('value') ? Number(this.getAttribute('value')) : null,
            onRollStart: (detail) => {
              this.dispatchEvent(new CustomEvent('dice-roll-start', { detail, bubbles: true, composed: true }));
            },
            onRollComplete: (detail) => {
              this.setAttribute('value', String(detail.value));
              this.dispatchEvent(new CustomEvent('dice-roll-end', { detail, bubbles: true, composed: true }));
            },
          });
        } else {
          this._instance.resize();
        }
      }
  
      disconnectedCallback() {
        if (this._instance) {
          this._instance.destroy();
          this._instance = null;
        }
      }
  
      attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'size') {
          this._applySize();
          if (this._instance) this._instance.resize();
          return;
        }
        if (this._instance) {
          this._instance.setOptions(this._readOptions());
        }
      }
  
      _applySize() {
        const sz = this.getAttribute('size');
        if (sz) {
          const cssVal = /^\d+(\.\d+)?$/.test(sz.trim()) ? `${sz.trim()}px` : sz.trim();
          this.style.setProperty('--dice-size', cssVal);
          this.style.width = cssVal;
          this.style.height = cssVal;
        }
      }
  
      _readOptions() {
        return {
          sides: this.hasAttribute('sides') ? Number(this.getAttribute('sides')) : 6,
          color: this.getAttribute('color') || '#b83227',
          textColor: this.getAttribute('text-color') || '#f7f1e3',
          finish: this.getAttribute('finish') || 'glossy',
          faceStyle: this.getAttribute('face-style') || 'auto',
          sound: parseBool(this.getAttribute('sound'), true),
          shadow: parseBool(this.getAttribute('shadow'), true),
          autoRotate: parseBool(this.getAttribute('auto-rotate'), false),
          disabled: parseBool(this.getAttribute('disabled'), false),
          spinDuration: this.hasAttribute('spin-duration') ? Number(this.getAttribute('spin-duration')) : 1150,
        };
      }
  
      get value() {
        return this._instance ? this._instance.getValue() : Number(this.getAttribute('value')) || 6;
      }
  
      roll(targetValue = null) {
        return this._instance ? this._instance.roll(targetValue) : Promise.resolve(this.value);
      }
  
      setOptions(opts) {
        if (this._instance) this._instance.setOptions(opts);
      }
  
      resize() {
        if (this._instance) this._instance.resize();
      }
    }
  
    customElements.define(tagName, Dice3DElement);
  }
  
  // --- index.js ---
  // Auto-register `<dice-3d>` when loaded in a browser
  if (typeof window !== 'undefined') {
    registerDiceElement('dice-3d');
  }
  
  return { Dice3D: Dice3D, FINISH_MAP: FINISH_MAP, registerDiceElement: registerDiceElement };
}));
