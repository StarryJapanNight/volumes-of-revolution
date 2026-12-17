/**
 * Builds 3D WebGL meshes & line batches for Volumes of Revolution (Disc & Washer).
 */

import { evaluateSlice, formatNum } from './math-engine.js';

function pushTri(indices, a, b, c) {
  indices.push(a, b, c);
}

function pushQuad(indices, a, b, c, d) {
  indices.push(a, b, c, a, c, d);
}

/**
 * Maps (u, val, theta) into 3D world space for horizontal (y=k) or vertical (x=k) revolution.
 */
function revolvePoint(orientation, u, val, axisOffset, theta) {
  const d = val - axisOffset;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  if (orientation === 'horizontal') {
    return [u, axisOffset + d * c, d * s];
  } else {
    return [axisOffset + d * c, u, d * s];
  }
}

/**
 * Builds a swept parametric surface of revolution for val(u) over u in [a, b], theta in [0, sweepRad].
 */
function buildRevolvedWall({ orientation, samples, axisOffset, sweepRad, useOuter, thetaSegs = 56 }) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const uCount = samples.length;
  const tCount = thetaSegs + 1;

  for (let i = 0; i < uCount; i++) {
    const s = samples[i];
    const u = s.u;
    const val = useOuter ? s.outerVal : s.innerVal;
    const uFrac = i / (uCount - 1);

    // Approximate tangent along u
    const iPrev = Math.max(0, i - 1);
    const iNext = Math.min(uCount - 1, i + 1);
    const uPrev = samples[iPrev].u;
    const uNext = samples[iNext].u;
    const vPrev = useOuter ? samples[iPrev].outerVal : samples[iPrev].innerVal;
    const vNext = useOuter ? samples[iNext].outerVal : samples[iNext].innerVal;

    for (let j = 0; j < tCount; j++) {
      const tFrac = j / thetaSegs;
      const theta = tFrac * sweepRad;
      const p = revolvePoint(orientation, u, val, axisOffset, theta);
      positions.push(p[0], p[1], p[2]);
      uvs.push(uFrac, tFrac);

      // Compute normal from dP/du x dP/dtheta
      const pPrev = revolvePoint(orientation, uPrev, vPrev, axisOffset, theta);
      const pNext = revolvePoint(orientation, uNext, vNext, axisOffset, theta);
      const du = [pNext[0] - pPrev[0], pNext[1] - pPrev[1], pNext[2] - pPrev[2]];

      const eps = 0.01;
      const pT0 = revolvePoint(orientation, u, val, axisOffset, theta - eps);
      const pT1 = revolvePoint(orientation, u, val, axisOffset, theta + eps);
      const dt = [pT1[0] - pT0[0], pT1[1] - pT0[1], pT1[2] - pT0[2]];

      let nx = du[1] * dt[2] - du[2] * dt[1];
      let ny = du[2] * dt[0] - du[0] * dt[2];
      let nz = du[0] * dt[1] - du[1] * dt[0];
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-6) {
        nx /= len;
        ny /= len;
        nz /= len;
      } else {
        nx = 0;
        ny = 1;
        nz = 0;
      }
      normals.push(nx, ny, nz);
    }
  }

  for (let i = 0; i < uCount - 1; i++) {
    for (let j = 0; j < thetaSegs; j++) {
      const a = i * tCount + j;
      const b = (i + 1) * tCount + j;
      const c = (i + 1) * tCount + (j + 1);
      const d = i * tCount + (j + 1);
      pushQuad(indices, a, b, c, d);
    }
  }

  return { positions, normals, uvs, indices };
}

/**
 * Builds an annular end-cap at u = boundary sample (theta in [0, sweepRad]).
 */
function buildAnnularCap({ orientation, sample, axisOffset, sweepRad, flipNormal, thetaSegs = 56 }) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const nAxis = orientation === 'horizontal' ? (flipNormal ? [-1, 0, 0] : [1, 0, 0]) : flipNormal ? [0, -1, 0] : [0, 1, 0];

  for (let j = 0; j <= thetaSegs; j++) {
    const tFrac = j / thetaSegs;
    const theta = tFrac * sweepRad;
    const pInner = revolvePoint(orientation, sample.u, sample.innerVal, axisOffset, theta);
    const pOuter = revolvePoint(orientation, sample.u, sample.outerVal, axisOffset, theta);

    positions.push(pInner[0], pInner[1], pInner[2]);
    positions.push(pOuter[0], pOuter[1], pOuter[2]);
    normals.push(nAxis[0], nAxis[1], nAxis[2]);
    normals.push(nAxis[0], nAxis[1], nAxis[2]);
    uvs.push(0, tFrac);
    uvs.push(1, tFrac);
  }

  for (let j = 0; j < thetaSegs; j++) {
    const i0 = j * 2;
    const o0 = j * 2 + 1;
    const i1 = (j + 1) * 2;
    const o1 = (j + 1) * 2 + 1;
    if (flipNormal) {
      pushQuad(indices, i0, i1, o1, o0);
    } else {
      pushQuad(indices, i0, o0, o1, i1);
    }
  }

  return { positions, normals, uvs, indices };
}

/**
 * Builds a flat 2D generating region ribbon rotated at angle theta (for z=0 region and cutaway caps).
 */
function buildCrossSectionSlice({ orientation, samples, axisOffset, theta }) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const n = orientation === 'horizontal' ? [0, -s, c] : [-s, 0, c];

  for (let i = 0; i < samples.length; i++) {
    const smp = samples[i];
    const uFrac = i / (samples.length - 1);
    const p0 = revolvePoint(orientation, smp.u, smp.fVal, axisOffset, theta);
    const p1 = revolvePoint(orientation, smp.u, smp.gVal, axisOffset, theta);

    positions.push(p0[0], p0[1], p0[2]);
    positions.push(p1[0], p1[1], p1[2]);
    normals.push(n[0], n[1], n[2], n[0], n[1], n[2]);
    uvs.push(uFrac, 0, uFrac, 1);
  }

  for (let i = 0; i < samples.length - 1; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const cIdx = (i + 1) * 2 + 1;
    const d = (i + 1) * 2;
    pushQuad(indices, a, b, cIdx, d);
  }

  return { positions, normals, uvs, indices };
}

/**
 * Builds a discrete cylindrical disc or washer mesh for a Riemann slice [u0, u1].
 */
function buildDiscreteWasherMesh({ orientation, u0, u1, outerVal, innerVal, axisOffset, sweepRad, thetaSegs = 40 }) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const addQuadRing = (rA_u, rA_val, rB_u, rB_val, isOuterWall, isCap, capDir) => {
    const base = positions.length / 3;
    for (let j = 0; j <= thetaSegs; j++) {
      const tFrac = j / thetaSegs;
      const theta = tFrac * sweepRad;
      const pA = revolvePoint(orientation, rA_u, rA_val, axisOffset, theta);
      const pB = revolvePoint(orientation, rB_u, rB_val, axisOffset, theta);
      positions.push(pA[0], pA[1], pA[2], pB[0], pB[1], pB[2]);

      let nA, nB;
      if (isCap) {
        nA = orientation === 'horizontal' ? [capDir, 0, 0] : [0, capDir, 0];
        nB = nA;
      } else {
        const sign = isOuterWall ? 1 : -1;
        const dSign = Math.sign(rA_val - axisOffset) || 1;
        const radial = orientation === 'horizontal'
          ? [0, Math.cos(theta) * sign * dSign, Math.sin(theta) * sign * dSign]
          : [Math.cos(theta) * sign * dSign, 0, Math.sin(theta) * sign * dSign];
        nA = radial;
        nB = radial;
      }
      normals.push(nA[0], nA[1], nA[2], nB[0], nB[1], nB[2]);
      uvs.push(0, tFrac, 1, tFrac);
    }

    for (let j = 0; j < thetaSegs; j++) {
      const i0 = base + j * 2;
      const i1 = base + j * 2 + 1;
      const i2 = base + (j + 1) * 2 + 1;
      const i3 = base + (j + 1) * 2;
      pushQuad(indices, i0, i1, i2, i3);
    }
  };

  // Outer cylinder wall
  addQuadRing(u0, outerVal, u1, outerVal, true, false, 0);
  // Inner cylinder wall (if washer hole exists)
  if (Math.abs(innerVal - axisOffset) > 1e-4) {
    addQuadRing(u0, innerVal, u1, innerVal, false, false, 0);
  }
  // End caps at u0 and u1
  addQuadRing(u0, innerVal, u0, outerVal, false, true, -1);
  addQuadRing(u1, innerVal, u1, outerVal, false, true, 1);

  return { positions, normals, uvs, indices };
}

/**
 * Rebuilds the entire 3D scene in the WebGLEngine and returns 3D label anchor coordinates.
 */
export function buildRevolutionScene(engine, state) {
  engine.clearGeometry();

  const {
    orientation,
    fnF,
    fnG,
    a,
    b,
    axisOffset,
    sweepDeg,
    solidOpacity,
    showSolid,
    showSlices,
    showRegion,
    riemannN,
    riemannMode,
    sliceIndex,
    riemannResult
  } = state;
  const riemannSlices = riemannResult ? riemannResult.slices : [];

  const sweepRad = (Math.max(1, Math.min(360, sweepDeg)) * Math.PI) / 180;
  const fullCircle = sweepDeg >= 359.5;

  // Sample curves densely for smooth meshes & bounds calculation
  const uSamplesCount = 84;
  const samples = [];
  let minX = orientation === 'horizontal' ? Math.min(a, 0) : Math.min(axisOffset, 0);
  let maxX = orientation === 'horizontal' ? Math.max(b, 0) : Math.max(axisOffset, 0);
  let minY = orientation === 'horizontal' ? Math.min(axisOffset, 0) : Math.min(a, 0);
  let maxY = orientation === 'horizontal' ? Math.max(axisOffset, 0) : Math.max(b, 0);
  let maxRadius = 0.5;

  for (let i = 0; i <= uSamplesCount; i++) {
    const u = a + (i / uSamplesCount) * (b - a);
    const s = evaluateSlice(fnF, fnG, u, axisOffset);
    if (!s.valid) continue;
    samples.push({ u, ...s });
    if (s.R > maxRadius) maxRadius = s.R;

    if (orientation === 'horizontal') {
      minX = Math.min(minX, u);
      maxX = Math.max(maxX, u);
      minY = Math.min(minY, s.fVal, s.gVal, axisOffset - s.R);
      maxY = Math.max(maxY, s.fVal, s.gVal, axisOffset + s.R);
    } else {
      minY = Math.min(minY, u);
      maxY = Math.max(maxY, u);
      minX = Math.min(minX, s.fVal, s.gVal, axisOffset - s.R);
      maxX = Math.max(maxX, s.fVal, s.gVal, axisOffset + s.R);
    }
  }

  // Coordinate grid & axes bounds
  const pad = Math.max(1.0, maxRadius * 0.35);
  const gMinX = Math.floor(minX - pad);
  const gMaxX = Math.ceil(maxX + pad);
  const gMinY = Math.floor(minY - pad);
  const gMaxY = Math.ceil(maxY + pad);
  const gMaxZ = Math.ceil(maxRadius + pad);

  const linePos = [];
  const lineCol = [];
  const pushLine = (p1, p2, col) => {
    linePos.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    lineCol.push(...col, ...col);
  };

  // Subtle xy-plane grid
  const gridColor = [0.28, 0.38, 0.55, 0.16];
  for (let x = gMinX; x <= gMaxX; x++) {
    if (x === 0) continue;
    pushLine([x, gMinY, 0], [x, gMaxY, 0], gridColor);
  }
  for (let y = gMinY; y <= gMaxY; y++) {
    if (y === 0) continue;
    pushLine([gMinX, y, 0], [gMaxX, y, 0], gridColor);
  }

  // Primary X, Y, Z axes
  const xAxisCol = [0.96, 0.45, 0.55, 0.9];
  const yAxisCol = [0.35, 0.88, 0.62, 0.9];
  const zAxisCol = [0.45, 0.72, 0.98, 0.9];
  pushLine([gMinX, 0, 0], [gMaxX + 0.35, 0, 0], xAxisCol);
  pushLine([0, gMinY, 0], [0, gMaxY + 0.35, 0], yAxisCol);
  pushLine([0, 0, -gMaxZ], [0, 0, gMaxZ + 0.35], zAxisCol);

  // Small axis ticks
  const tickCol = [0.55, 0.65, 0.82, 0.45];
  for (let x = gMinX; x <= gMaxX; x++) {
    if (x !== 0) pushLine([x, -0.09, 0], [x, 0.09, 0], tickCol);
  }
  for (let y = gMinY; y <= gMaxY; y++) {
    if (y !== 0) pushLine([-0.09, y, 0], [0.09, y, 0], tickCol);
  }

  // Axis of Revolution (dashed bright amber line)
  const revCol = [0.98, 0.75, 0.22, 0.95];
  if (orientation === 'horizontal') {
    const start = gMinX - 0.3;
    const end = gMaxX + 0.45;
    for (let t = start; t < end; t += 0.32) {
      pushLine([t, axisOffset, 0], [Math.min(t + 0.2, end), axisOffset, 0], revCol);
    }
  } else {
    const start = gMinY - 0.3;
    const end = gMaxY + 0.45;
    for (let t = start; t < end; t += 0.32) {
      pushLine([axisOffset, t, 0], [axisOffset, Math.min(t + 0.2, end), 0], revCol);
    }
  }

  // 2D Generating Region curves & shaded ribbon on z = 0
  if (samples.length >= 2) {
    const curveFCol = [0.22, 0.82, 0.98, 1.0];
    const curveGCol = [0.98, 0.48, 0.66, 1.0];
    const boundCol = [0.75, 0.82, 0.95, 0.75];

    for (let i = 0; i < samples.length - 1; i++) {
      const s0 = samples[i];
      const s1 = samples[i + 1];
      const pf0 = revolvePoint(orientation, s0.u, s0.fVal, axisOffset, 0);
      const pf1 = revolvePoint(orientation, s1.u, s1.fVal, axisOffset, 0);
      pushLine(pf0, pf1, curveFCol);

      const pg0 = revolvePoint(orientation, s0.u, s0.gVal, axisOffset, 0);
      const pg1 = revolvePoint(orientation, s1.u, s1.gVal, axisOffset, 0);
      pushLine(pg0, pg1, curveGCol);
    }

    // End segments at u = a and u = b
    const sStart = samples[0];
    const sEnd = samples[samples.length - 1];
    pushLine(
      revolvePoint(orientation, sStart.u, sStart.fVal, axisOffset, 0),
      revolvePoint(orientation, sStart.u, sStart.gVal, axisOffset, 0),
      boundCol
    );
    pushLine(
      revolvePoint(orientation, sEnd.u, sEnd.fVal, axisOffset, 0),
      revolvePoint(orientation, sEnd.u, sEnd.gVal, axisOffset, 0),
      boundCol
    );

    if (showRegion) {
      const regionMesh = buildCrossSectionSlice({
        orientation,
        samples,
        axisOffset,
        theta: 0
      });
      engine.addSurfaceMesh({
        ...regionMesh,
        color: [0.35, 0.85, 0.98, 0.28],
        gridFreq: [0, 0],
        gridStrength: 0,
        fresnel: 0.15,
        transparent: true,
        doubleSided: true
      });
    }
  }

  // Swept 3D Solid of Revolution
  if (showSolid && samples.length >= 2) {
    const hasInner = samples.some((s) => s.r > 1e-4);
    const outerMesh = buildRevolvedWall({
      orientation,
      samples,
      axisOffset,
      sweepRad,
      useOuter: true
    });
    engine.addSurfaceMesh({
      ...outerMesh,
      color: [0.22, 0.74, 0.97, solidOpacity],
      gridFreq: [14, Math.max(4, Math.round(18 * (sweepDeg / 360)))],
      gridStrength: 0.45,
      fresnel: 0.5,
      transparent: solidOpacity < 0.98,
      doubleSided: true
    });

    if (hasInner) {
      const innerMesh = buildRevolvedWall({
        orientation,
        samples,
        axisOffset,
        sweepRad,
        useOuter: false
      });
      engine.addSurfaceMesh({
        ...innerMesh,
        color: [0.96, 0.42, 0.62, Math.min(0.88, solidOpacity + 0.08)],
        gridFreq: [14, Math.max(4, Math.round(18 * (sweepDeg / 360)))],
        gridStrength: 0.38,
        fresnel: 0.4,
        transparent: solidOpacity < 0.98,
        doubleSided: true
      });
    }

    // End caps at u = a and u = b
    const sStart = samples[0];
    if (sStart.R - sStart.r > 1e-3) {
      const capA = buildAnnularCap({
        orientation,
        sample: sStart,
        axisOffset,
        sweepRad,
        flipNormal: true
      });
      engine.addSurfaceMesh({
        ...capA,
        color: [0.35, 0.66, 0.96, Math.min(0.9, solidOpacity + 0.05)],
        gridFreq: [4, Math.max(4, Math.round(18 * (sweepDeg / 360)))],
        gridStrength: 0.25,
        fresnel: 0.35,
        transparent: solidOpacity < 0.98,
        doubleSided: true
      });
    }

    const sEnd = samples[samples.length - 1];
    if (sEnd.R - sEnd.r > 1e-3) {
      const capB = buildAnnularCap({
        orientation,
        sample: sEnd,
        axisOffset,
        sweepRad,
        flipNormal: false
      });
      engine.addSurfaceMesh({
        ...capB,
        color: [0.35, 0.66, 0.96, Math.min(0.9, solidOpacity + 0.05)],
        gridFreq: [4, Math.max(4, Math.round(18 * (sweepDeg / 360)))],
        gridStrength: 0.25,
        fresnel: 0.35,
        transparent: solidOpacity < 0.98,
        doubleSided: true
      });
    }

    // Cutaway rotating cross-section face at theta = sweepRad
    if (!fullCircle) {
      const sweepCap = buildCrossSectionSlice({
        orientation,
        samples,
        axisOffset,
        theta: sweepRad
      });
      engine.addSurfaceMesh({
        ...sweepCap,
        color: [0.98, 0.78, 0.28, Math.min(0.92, solidOpacity + 0.2)],
        gridFreq: [0, 0],
        gridStrength: 0,
        fresnel: 0.3,
        transparent: true,
        doubleSided: true
      });
    }
  }

  // Discrete Riemann Discs / Washers + Representative Slice
  const anchors = {
    xAxis: [gMaxX + 0.45, 0, 0],
    yAxis: [0, gMaxY + 0.45, 0],
    zAxis: [0, 0, gMaxZ + 0.45],
    revAxis:
      orientation === 'horizontal'
        ? [gMinX - 0.35, axisOffset, 0]
        : [axisOffset, gMinY - 0.35, 0],
    revLabel:
      orientation === 'horizontal'
        ? `y = ${formatNum(axisOffset)}`
        : `x = ${formatNum(axisOffset)}`,
    outerR: null,
    innerR: null,
    sliceAnchor: null
  };

  if (showSlices && riemannSlices && riemannSlices.length > 0) {
    const activeIdx = Math.max(0, Math.min(riemannSlices.length - 1, sliceIndex));

    for (let i = 0; i < riemannSlices.length; i++) {
      const sl = riemannSlices[i];
      if (!sl.valid || sl.R < 1e-4) continue;
      const isActive = i === activeIdx;

      const discMesh = buildDiscreteWasherMesh({
        orientation,
        u0: sl.u0,
        u1: sl.u1,
        outerVal: sl.outerVal,
        innerVal: sl.innerVal,
        axisOffset,
        sweepRad: fullCircle ? Math.PI * 2 : sweepRad,
        thetaSegs: isActive ? 48 : 28
      });

      engine.addSurfaceMesh({
        ...discMesh,
        color: isActive
          ? [0.98, 0.72, 0.18, 0.86]
          : showSolid
          ? [0.55, 0.68, 0.96, 0.28]
          : [0.28, 0.76, 0.96, 0.64],
        gridFreq: isActive ? [2, 12] : [1, 8],
        gridStrength: isActive ? 0.4 : 0.25,
        fresnel: isActive ? 0.6 : 0.3,
        transparent: !isActive || solidOpacity < 0.95,
        doubleSided: true
      });

      // Draw crisp radius segments R and r for the active representative slice
      if (isActive) {
        const uMid = sl.uSample;
        const pAxis = revolvePoint(orientation, uMid, axisOffset, axisOffset, 0);
        const pOuter = revolvePoint(orientation, uMid, sl.outerVal, axisOffset, 0);
        const pInner = revolvePoint(orientation, uMid, sl.innerVal, axisOffset, 0);

        // Outer radius R line (offset slightly in +z so it reads cleanly)
        const zOff = 0.04;
        pushLine(
          [pAxis[0], pAxis[1], pAxis[2] + zOff],
          [pOuter[0], pOuter[1], pOuter[2] + zOff],
          [0.2, 0.95, 1.0, 1.0]
        );

        anchors.outerR = [
          (pAxis[0] + pOuter[0]) * 0.5,
          (pAxis[1] + pOuter[1]) * 0.5,
          zOff + 0.08
        ];

        if (sl.r > 1e-4) {
          pushLine(
            [pAxis[0], pAxis[1], pAxis[2] - zOff],
            [pInner[0], pInner[1], pInner[2] - zOff],
            [1.0, 0.35, 0.62, 1.0]
          );
          anchors.innerR = [
            (pAxis[0] + pInner[0]) * 0.5,
            (pAxis[1] + pInner[1]) * 0.5,
            -zOff - 0.08
          ];
        }

        anchors.sliceAnchor = [pOuter[0], pOuter[1], pOuter[2]];
      }
    }
  }

  engine.addLines(linePos, lineCol, 'LINES');

  // Return suggested camera framing center & radius for "Reset Camera"
  const center = [
    (minX + maxX) * 0.5,
    (minY + maxY) * 0.5,
    0
  ];
  const span = Math.max(maxX - minX, maxY - minY, maxRadius * 2, 2.5);
  return {
    anchors,
    framing: {
      target: center,
      distance: Math.max(5.5, span * 2.05)
    }
  };
}
