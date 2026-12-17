/**
 * Renders a crisp 2D xy-plane diagram showing f, g, the axis of revolution,
 * shaded region, and the representative slice with R and r indicators.
 */

import { evaluateSlice, formatNum } from './math-engine.js';

export function draw2DDiagram(canvas, state) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.floor(rect.width * dpr);
  const h = Math.floor(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);

  const width = rect.width;
  const height = rect.height;
  ctx.clearRect(0, 0, width, height);

  const { orientation, fnF, fnG, a, b, axisOffset, riemannSlices, sliceIndex, showSlices } = state;

  // Gather curve points & bounds
  const N = 80;
  const pts = [];
  let minX = orientation === 'horizontal' ? Math.min(a, 0) : Math.min(axisOffset, 0);
  let maxX = orientation === 'horizontal' ? Math.max(b, 0) : Math.max(axisOffset, 0);
  let minY = orientation === 'horizontal' ? Math.min(axisOffset, 0) : Math.min(a, 0);
  let maxY = orientation === 'horizontal' ? Math.max(axisOffset, 0) : Math.max(b, 0);

  for (let i = 0; i <= N; i++) {
    const u = a + (i / N) * (b - a);
    const s = evaluateSlice(fnF, fnG, u, axisOffset);
    if (!s.valid) continue;
    pts.push({ u, ...s });
    if (orientation === 'horizontal') {
      minX = Math.min(minX, u);
      maxX = Math.max(maxX, u);
      minY = Math.min(minY, s.fVal, s.gVal);
      maxY = Math.max(maxY, s.fVal, s.gVal);
    } else {
      minY = Math.min(minY, u);
      maxY = Math.max(maxY, u);
      minX = Math.min(minX, s.fVal, s.gVal);
      maxX = Math.max(maxX, s.fVal, s.gVal);
    }
  }

  const padX = Math.max(0.5, (maxX - minX) * 0.22);
  const padY = Math.max(0.5, (maxY - minY) * 0.22);
  minX -= padX;
  maxX += padX;
  minY -= padY;
  maxY += padY;

  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);

  // Uniform-ish aspect ratio with padding
  const margin = 22;
  const plotW = width - margin * 2;
  const plotH = height - margin * 2;
  const scale = Math.min(plotW / spanX, plotH / spanY);
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;

  const toPx = (x, y) => [
    width * 0.5 + (x - midX) * scale,
    height * 0.5 - (y - midY) * scale
  ];

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let x = Math.ceil(minX); x <= Math.floor(maxX); x++) {
    const [px] = toPx(x, 0);
    ctx.beginPath();
    ctx.moveTo(px, margin * 0.5);
    ctx.lineTo(px, height - margin * 0.5);
    ctx.stroke();
  }
  for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
    const [, py] = toPx(0, y);
    ctx.beginPath();
    ctx.moveTo(margin * 0.5, py);
    ctx.lineTo(width - margin * 0.5, py);
    ctx.stroke();
  }

  // Coordinate axes (x=0, y=0)
  const [ox, oy] = toPx(0, 0);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(margin * 0.4, oy);
  ctx.lineTo(width - margin * 0.4, oy);
  ctx.moveTo(ox, margin * 0.4);
  ctx.lineTo(ox, height - margin * 0.4);
  ctx.stroke();

  // Shaded 2D Region
  if (pts.length >= 2) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const [px, py] =
        orientation === 'horizontal' ? toPx(p.u, p.fVal) : toPx(p.fVal, p.u);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      const [px, py] =
        orientation === 'horizontal' ? toPx(p.u, p.gVal) : toPx(p.gVal, p.u);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Curve F (cyan)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [px, py] =
        orientation === 'horizontal' ? toPx(p.u, p.fVal) : toPx(p.fVal, p.u);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Curve G (pink)
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [px, py] =
        orientation === 'horizontal' ? toPx(p.u, p.gVal) : toPx(p.gVal, p.u);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  // Axis of revolution (dashed amber)
  ctx.save();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  if (orientation === 'horizontal') {
    const [, ay] = toPx(0, axisOffset);
    ctx.moveTo(margin * 0.4, ay);
    ctx.lineTo(width - margin * 0.4, ay);
  } else {
    const [ax] = toPx(axisOffset, 0);
    ctx.moveTo(ax, margin * 0.4);
    ctx.lineTo(ax, height - margin * 0.4);
  }
  ctx.stroke();
  ctx.restore();

  // Active Representative Slice rectangle & R/r arrows
  if (showSlices && riemannSlices && riemannSlices.length > 0) {
    const idx = Math.max(0, Math.min(riemannSlices.length - 1, sliceIndex));
    const sl = riemannSlices[idx];
    if (sl && sl.valid) {
      let x0, y0, x1, y1;
      if (orientation === 'horizontal') {
        [x0, y0] = toPx(sl.u0, sl.outerVal);
        [x1, y1] = toPx(sl.u1, sl.innerVal);
      } else {
        [x0, y0] = toPx(sl.outerVal, sl.u0);
        [x1, y1] = toPx(sl.innerVal, sl.u1);
      }

      const rx = Math.min(x0, x1);
      const ry = Math.min(y0, y1);
      const rw = Math.max(3, Math.abs(x1 - x0));
      const rh = Math.max(3, Math.abs(y1 - y0));

      ctx.fillStyle = 'rgba(251, 191, 36, 0.38)';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);

      // Draw R and r indicator lines from axis to slice
      const [axP, ayP] =
        orientation === 'horizontal'
          ? toPx(sl.uSample, axisOffset)
          : toPx(axisOffset, sl.uSample);
      const [outP, outPy] =
        orientation === 'horizontal'
          ? toPx(sl.uSample, sl.outerVal)
          : toPx(sl.outerVal, sl.uSample);

      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(axP, ayP);
      ctx.lineTo(outP, outPy);
      ctx.stroke();

      if (sl.r > 1e-4) {
        const [inP, inPy] =
          orientation === 'horizontal'
            ? toPx(sl.uSample, sl.innerVal)
            : toPx(sl.innerVal, sl.uSample);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(axP, ayP);
        ctx.lineTo(inP, inPy);
        ctx.stroke();
      }
    }
  }

  // Axis tag
  ctx.fillStyle = '#fbbf24';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  const axisTag =
    orientation === 'horizontal' ? `axis: y = ${formatNum(axisOffset)}` : `axis: x = ${formatNum(axisOffset)}`;
  ctx.fillText(axisTag, 10, 15);

  ctx.restore();
}
