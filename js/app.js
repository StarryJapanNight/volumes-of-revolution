import {
  compileExpression,
  computeExactVolume,
  computeRiemannVolume,
  formatIntegralSetup,
  formatNum,
  formatPiMultiple
} from './math-engine.js';
import { PRESETS, QUIZ_QUESTIONS } from './presets.js';
import { WebGLEngine } from './webgl-engine.js';
import { buildRevolutionScene } from './revolution-scene.js';
import { draw2DDiagram } from './diagram-2d.js';

const state = {
  presetId: PRESETS[0].id,
  orientation: PRESETS[0].orientation,
  exprF: PRESETS[0].exprF,
  exprG: PRESETS[0].exprG,
  a: PRESETS[0].a,
  b: PRESETS[0].b,
  axisOffset: PRESETS[0].axisOffset,
  fnF: null,
  fnG: null,
  sweepDeg: 285,
  playing: false,
  sweepDir: 1,
  solidOpacity: 0.65,
  showSolid: true,
  showRegion: true,
  showSlices: true,
  riemannN: 10,
  riemannMode: 'midpoint',
  sliceIndex: 4,
  exactResult: { volume: 0, isWasher: false, crossesAxis: false, valid: true },
  riemannResult: { volume: 0, slices: [] },
  anchors: null,
  framing: { target: [1.5, 0.8, 0], distance: 10 }
};

// DOM References
const el = {
  canvas: document.getElementById('gl-canvas'),
  overlay3d: document.getElementById('overlay-3d'),
  presetGrid: document.getElementById('preset-grid'),
  presetExactPill: document.getElementById('preset-exact-pill'),
  presetNote: document.getElementById('preset-note'),

  orientH: document.getElementById('orient-h'),
  orientV: document.getElementById('orient-v'),
  lblF: document.getElementById('lbl-f'),
  lblG: document.getElementById('lbl-g'),
  lblA: document.getElementById('lbl-a'),
  lblB: document.getElementById('lbl-b'),
  lblK: document.getElementById('lbl-k'),
  inputF: document.getElementById('input-f'),
  inputG: document.getElementById('input-g'),
  inputA: document.getElementById('input-a'),
  inputB: document.getElementById('input-b'),
  inputK: document.getElementById('input-k'),
  axisSlider: document.getElementById('axis-slider'),
  axisEqLive: document.getElementById('axis-eq-live'),
  btnAxisZero: document.getElementById('btn-axis-zero'),
  mathError: document.getElementById('math-error'),
  axisWarning: document.getElementById('axis-warning'),

  methodBadge: document.getElementById('method-badge'),
  integralBox: document.getElementById('integral-box'),
  valExactPi: document.getElementById('val-exact-pi'),
  valExactDec: document.getElementById('val-exact-dec'),
  valNLbl: document.getElementById('val-n-lbl'),
  valRiemann: document.getElementById('val-riemann'),
  valErr: document.getElementById('val-err'),

  nSlider: document.getElementById('n-slider'),
  nVal: document.getElementById('n-val'),
  sliceSlider: document.getElementById('slice-slider'),
  sliceNum: document.getElementById('slice-num'),
  sliceCoord: document.getElementById('slice-coord'),
  sliceR: document.getElementById('slice-R'),
  sliceRR: document.getElementById('slice-r'),
  sliceA: document.getElementById('slice-A'),
  sliceDV: document.getElementById('slice-dV'),
  diagram2d: document.getElementById('diagram-2d'),

  btnPlay: document.getElementById('btn-play'),
  playIcon: document.getElementById('play-icon'),
  sweepSlider: document.getElementById('sweep-slider'),
  sweepVal: document.getElementById('sweep-val'),
  btnCutaway: document.getElementById('btn-cutaway'),
  btnFull: document.getElementById('btn-full'),
  chkSolid: document.getElementById('chk-solid'),
  chkRegion: document.getElementById('chk-region'),
  chkSlices: document.getElementById('chk-slices'),
  opacitySlider: document.getElementById('opacity-slider'),

  cam3d: document.getElementById('cam-3d'),
  camFront: document.getElementById('cam-front'),
  camSide: document.getElementById('cam-side'),
  camReset: document.getElementById('cam-reset'),

  btnOpenQuiz: document.getElementById('btn-open-quiz'),
  quizModal: document.getElementById('quiz-modal'),
  btnCloseQuiz: document.getElementById('btn-close-quiz'),
  quizBody: document.getElementById('quiz-body'),
  quizSummary: document.getElementById('quiz-summary'),
  quizProgress: document.getElementById('quiz-progress'),
  quizQuestion: document.getElementById('quiz-question'),
  quizOptions: document.getElementById('quiz-options'),
  quizFeedback: document.getElementById('quiz-feedback'),
  quizFeedbackText: document.getElementById('quiz-feedback-text'),
  btnQuizSee3d: document.getElementById('btn-quiz-see3d'),
  btnQuizNext: document.getElementById('btn-quiz-next'),
  quizScore: document.getElementById('quiz-score'),
  quizResultTitle: document.getElementById('quiz-result-title'),
  quizResultSub: document.getElementById('quiz-result-sub'),
  btnQuizRetry: document.getElementById('btn-quiz-retry'),
  btnQuizDone: document.getElementById('btn-quiz-done')
};

let engine = null;
let sceneDirty = true;

// Create reusable 3D floating label elements
const labelPool = {};
function ensureLabel(key, cls = 'label-3d') {
  if (!labelPool[key]) {
    const div = document.createElement('div');
    div.className = cls;
    el.overlay3d.appendChild(div);
    labelPool[key] = div;
  }
  return labelPool[key];
}

function update3DLabels() {
  if (!engine || !state.anchors) return;
  const a = state.anchors;

  const place = (key, pos, text, cls) => {
    const node = ensureLabel(key, cls);
    if (!pos || !text) {
      node.style.display = 'none';
      return;
    }
    const p = engine.project(pos);
    if (!p.visible) {
      node.style.display = 'none';
      return;
    }
    node.style.display = 'block';
    node.textContent = text;
    const padX = 32;
    const padY = 20;
    const cx = Math.max(padX, Math.min(engine.width - padX, p.x));
    const cy = Math.max(padY, Math.min(engine.height - padY, p.y));
    node.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%)`;
  };

  place('x', a.xAxis, 'x', 'label-3d axis-x');
  place('y', a.yAxis, 'y', 'label-3d axis-y');
  place('z', a.zAxis, 'z', 'label-3d axis-z');
  place('rev', a.revAxis, a.revLabel, 'label-3d axis-rev');

  if (state.showSlices && a.outerR) {
    const sl = state.riemannResult.slices[state.sliceIndex];
    if (sl && sl.valid) {
      place('R', a.outerR, `R = ${sl.R.toFixed(2)}`, 'label-3d tag-R');
      place('r', sl.r > 1e-4 ? a.innerR : null, sl.r > 1e-4 ? `r = ${sl.r.toFixed(2)}` : '', 'label-3d tag-r');
    } else {
      place('R', null, '');
      place('r', null, '');
    }
  } else {
    place('R', null, '');
    place('r', null, '');
  }
}

function renderPresets() {
  el.presetGrid.innerHTML = '';
  for (const p of PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-btn${state.presetId === p.id ? ' active' : ''}`;
    btn.dataset.id = p.id;
    btn.innerHTML = `
      <span class="preset-badge">${p.badge}</span>
      <span class="preset-title">${p.title}</span>
    `;
    btn.addEventListener('click', () => loadPreset(p.id));
    el.presetGrid.appendChild(btn);
  }
}

function loadPreset(id, resetCam = true) {
  const p = PRESETS.find((item) => item.id === id);
  if (!p) return;

  state.presetId = p.id;
  state.orientation = p.orientation;
  state.exprF = p.exprF;
  state.exprG = p.exprG;
  state.a = p.a;
  state.b = p.b;
  state.axisOffset = p.axisOffset;

  el.inputF.value = p.exprF;
  el.inputG.value = p.exprG;
  el.inputA.value = String(p.a);
  el.inputB.value = String(Number(p.b.toFixed(4)));
  el.inputK.value = String(p.axisOffset);
  el.axisSlider.value = String(Math.max(-4, Math.min(6, p.axisOffset)));

  el.presetExactPill.textContent = `V = ${p.exactNote}`;
  el.presetNote.textContent = p.explanation;

  syncOrientationUI();
  renderPresets();
  recomputeMath(resetCam);
}

function syncOrientationUI() {
  const isH = state.orientation === 'horizontal';
  el.orientH.classList.toggle('active', isH);
  el.orientV.classList.toggle('active', !isH);

  el.lblF.textContent = isH ? 'Curve f(x)' : 'Curve f(y)';
  el.lblG.textContent = isH ? 'Curve g(x)' : 'Curve g(y)';
  el.lblA.textContent = isH ? 'Lower x = a' : 'Lower y = c';
  el.lblB.textContent = isH ? 'Upper x = b' : 'Upper y = d';
  el.lblK.textContent = isH ? 'Axis y = k' : 'Axis x = k';
  el.axisEqLive.textContent = isH ? `y = ${formatNum(state.axisOffset)}` : `x = ${formatNum(state.axisOffset)}`;
}

function recomputeMath(refitCamera = false) {
  const varName = state.orientation === 'horizontal' ? 'x' : 'y';
  try {
    const fnF = compileExpression(state.exprF, varName);
    const fnG = compileExpression(state.exprG, varName);
    // Test evaluation at midpoint
    const mid = (state.a + state.b) * 0.5;
    fnF(mid);
    fnG(mid);

    if (!Number.isFinite(state.a) || !Number.isFinite(state.b) || state.b <= state.a) {
      throw new Error('Upper bound must be strictly greater than lower bound.');
    }

    state.fnF = fnF;
    state.fnG = fnG;
    el.mathError.classList.add('hidden');
    el.mathError.textContent = '';
  } catch (err) {
    el.mathError.textContent = err.message;
    el.mathError.classList.remove('hidden');
    return;
  }

  state.exactResult = computeExactVolume(state.fnF, state.fnG, state.a, state.b, state.axisOffset);
  state.riemannResult = computeRiemannVolume(
    state.fnF,
    state.fnG,
    state.a,
    state.b,
    state.axisOffset,
    state.riemannN,
    state.riemannMode
  );

  // Clamp active slice index
  if (state.sliceIndex >= state.riemannN) {
    state.sliceIndex = state.riemannN - 1;
  }
  el.sliceSlider.max = String(Math.max(0, state.riemannN - 1));
  el.sliceSlider.value = String(state.sliceIndex);

  el.axisWarning.classList.toggle('hidden', !state.exactResult.crossesAxis);

  updateCalculusReadout();
  sceneDirty = true;

  if (refitCamera && engine) {
    const result = buildRevolutionScene(engine, state);
    state.anchors = result.anchors;
    state.framing = result.framing;
    sceneDirty = false;
    engine.setCameraPreset({
      azimuth: 0.62,
      polar: 1.14,
      distance: state.framing.distance,
      target: state.framing.target
    });
    updateCameraChipActive(el.cam3d);
  }
}

function updateCalculusReadout() {
  const { exactResult, riemannResult, riemannN, sliceIndex } = state;
  const setup = formatIntegralSetup({
    exprF: state.exprF,
    exprG: state.exprG,
    a: state.a,
    b: state.b,
    orientation: state.orientation,
    axisOffset: state.axisOffset,
    fnF: state.fnF,
    fnG: state.fnG
  });

  const isWasher = exactResult.isWasher;
  el.methodBadge.textContent = isWasher ? 'WASHER METHOD' : 'DISC METHOD';
  el.methodBadge.className = `method-badge ${isWasher ? 'washer' : 'disc'}`;

  const integrandHTML = isWasher
    ? `<span class="paren">(</span><span class="r-outer">[${escapeHtml(setup.rOuterText)}]²</span> &minus; <span class="r-inner">[${escapeHtml(setup.rInnerText)}]²</span><span class="paren">)</span>`
    : `<span class="r-outer">[${escapeHtml(setup.rOuterText)}]²</span>`;

  el.integralBox.innerHTML = `
    <div class="integral-eq">
      <span class="var">V</span> = π
      <span class="int-wrap">
        <span class="int-sym">∫</span>
        <span class="int-bounds">
          <span class="upper">${escapeHtml(setup.bStr)}</span>
          <span class="lower">${escapeHtml(setup.aStr)}</span>
        </span>
      </span>
      ${integrandHTML}
      <span class="diff">${setup.dv}</span>
    </div>
    <div class="radii-breakdown">
      <span class="r-outer-chip">R(${setup.v}) = ${escapeHtml(setup.rOuterText)}</span>
      ${isWasher ? `<span class="r-inner-chip">r(${setup.v}) = ${escapeHtml(setup.rInnerText)}</span>` : ''}
    </div>
  `;

  if (exactResult.valid) {
    el.valExactPi.textContent = formatPiMultiple(exactResult.volume);
    el.valExactDec.textContent = `≈ ${exactResult.volume.toFixed(4)}`;
  } else {
    el.valExactPi.textContent = 'Undefined';
    el.valExactDec.textContent = 'Check domain';
  }

  el.valNLbl.textContent = String(riemannN);
  el.nVal.textContent = String(riemannN);
  el.valRiemann.textContent = Number.isFinite(riemannResult.volume)
    ? riemannResult.volume.toFixed(4)
    : '—';

  if (exactResult.valid && exactResult.volume > 1e-8) {
    const errPct = (Math.abs(riemannResult.volume - exactResult.volume) / exactResult.volume) * 100;
    el.valErr.textContent = `Error: ${errPct.toFixed(2)}%`;
  } else {
    el.valErr.textContent = 'Error: 0.00%';
  }

  // Active representative slice stats
  const sl = riemannResult.slices[sliceIndex];
  el.sliceNum.textContent = String(sliceIndex + 1);
  if (sl && sl.valid) {
    el.sliceCoord.textContent = `${setup.v}* = ${sl.uSample.toFixed(2)}`;
    el.sliceR.textContent = sl.R.toFixed(3);
    el.sliceRR.textContent = sl.r.toFixed(3);
    el.sliceA.textContent = sl.area.toFixed(3);
    el.sliceDV.textContent = sl.dV.toFixed(3);
  }

  if (state.presetId === 'custom') {
    el.presetExactPill.textContent = exactResult.valid ? `V ≈ ${formatPiMultiple(exactResult.volume)}` : 'Custom';
  }

  draw2DDiagram(el.diagram2d, state);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function markCustom() {
  if (state.presetId !== 'custom') {
    state.presetId = 'custom';
    el.presetNote.textContent = 'Custom region & axis mode. Drag the axis slider to see Discs turn into Washers!';
    renderPresets();
  }
}

function updateCameraChipActive(activeBtn) {
  [el.cam3d, el.camFront, el.camSide].forEach((b) => b.classList.remove('active'));
  if (activeBtn) activeBtn.classList.add('active');
}

function bindEvents() {
  el.orientH.addEventListener('click', () => {
    if (state.orientation === 'horizontal') return;
    state.orientation = 'horizontal';
    state.exprF = state.exprF.replace(/\by\b/g, 'x');
    state.exprG = state.exprG.replace(/\by\b/g, 'x');
    el.inputF.value = state.exprF;
    el.inputG.value = state.exprG;
    markCustom();
    syncOrientationUI();
    recomputeMath(true);
  });

  el.orientV.addEventListener('click', () => {
    if (state.orientation === 'vertical') return;
    state.orientation = 'vertical';
    state.exprF = state.exprF.replace(/\bx\b/g, 'y');
    state.exprG = state.exprG.replace(/\bx\b/g, 'y');
    el.inputF.value = state.exprF;
    el.inputG.value = state.exprG;
    markCustom();
    syncOrientationUI();
    recomputeMath(true);
  });

  const onExprChange = () => {
    state.exprF = el.inputF.value;
    state.exprG = el.inputG.value;
    markCustom();
    recomputeMath(false);
  };
  el.inputF.addEventListener('input', onExprChange);
  el.inputG.addEventListener('input', onExprChange);

  const onBoundsChange = () => {
    state.a = parseFloat(el.inputA.value);
    state.b = parseFloat(el.inputB.value);
    markCustom();
    recomputeMath(false);
  };
  el.inputA.addEventListener('input', onBoundsChange);
  el.inputB.addEventListener('input', onBoundsChange);

  el.inputK.addEventListener('input', () => {
    const val = parseFloat(el.inputK.value);
    if (Number.isFinite(val)) {
      state.axisOffset = val;
      el.axisSlider.value = String(Math.max(-4, Math.min(6, val)));
      syncOrientationUI();
      markCustom();
      recomputeMath(false);
    }
  });

  el.axisSlider.addEventListener('input', () => {
    state.axisOffset = parseFloat(el.axisSlider.value);
    el.inputK.value = String(state.axisOffset);
    syncOrientationUI();
    markCustom();
    recomputeMath(false);
  });

  el.btnAxisZero.addEventListener('click', () => {
    state.axisOffset = 0;
    el.inputK.value = '0';
    el.axisSlider.value = '0';
    syncOrientationUI();
    markCustom();
    recomputeMath(false);
  });

  el.nSlider.addEventListener('input', () => {
    state.riemannN = parseInt(el.nSlider.value, 10);
    recomputeMath(false);
  });

  el.sliceSlider.addEventListener('input', () => {
    state.sliceIndex = parseInt(el.sliceSlider.value, 10);
    updateCalculusReadout();
    sceneDirty = true;
  });

  document.querySelectorAll('.riemann-mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.riemann-mode').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.riemannMode = btn.dataset.mode;
      recomputeMath(false);
    });
  });

  // Sweep & Display Controls
  el.btnPlay.addEventListener('click', () => {
    state.playing = !state.playing;
    el.playIcon.textContent = state.playing ? '❚❚' : '▶';
    if (state.playing && state.sweepDeg >= 360) {
      state.sweepDeg = 10;
    }
  });

  el.sweepSlider.addEventListener('input', () => {
    state.playing = false;
    el.playIcon.textContent = '▶';
    state.sweepDeg = parseInt(el.sweepSlider.value, 10);
    el.sweepVal.textContent = `${state.sweepDeg}°`;
    sceneDirty = true;
  });

  el.btnCutaway.addEventListener('click', () => {
    state.playing = false;
    el.playIcon.textContent = '▶';
    state.sweepDeg = 270;
    el.sweepSlider.value = '270';
    el.sweepVal.textContent = '270°';
    sceneDirty = true;
  });

  el.btnFull.addEventListener('click', () => {
    state.playing = false;
    el.playIcon.textContent = '▶';
    state.sweepDeg = 360;
    el.sweepSlider.value = '360';
    el.sweepVal.textContent = '360°';
    sceneDirty = true;
  });

  el.chkSolid.addEventListener('change', () => {
    state.showSolid = el.chkSolid.checked;
    sceneDirty = true;
  });
  el.chkRegion.addEventListener('change', () => {
    state.showRegion = el.chkRegion.checked;
    sceneDirty = true;
  });
  el.chkSlices.addEventListener('change', () => {
    state.showSlices = el.chkSlices.checked;
    draw2DDiagram(el.diagram2d, state);
    sceneDirty = true;
  });
  el.opacitySlider.addEventListener('input', () => {
    state.solidOpacity = parseFloat(el.opacitySlider.value);
    sceneDirty = true;
  });

  // Camera view presets
  el.cam3d.addEventListener('click', () => {
    updateCameraChipActive(el.cam3d);
    engine.setCameraPreset({
      azimuth: 0.62,
      polar: 1.14,
      distance: state.framing.distance,
      target: state.framing.target
    });
  });

  el.camFront.addEventListener('click', () => {
    updateCameraChipActive(el.camFront);
    engine.setCameraPreset({
      azimuth: 0.0,
      polar: Math.PI / 2,
      distance: state.framing.distance * 0.95,
      target: state.framing.target
    });
  });

  el.camSide.addEventListener('click', () => {
    updateCameraChipActive(el.camSide);
    engine.setCameraPreset({
      azimuth: state.orientation === 'horizontal' ? Math.PI / 2 : 0,
      polar: state.orientation === 'horizontal' ? Math.PI / 2 : 0.12,
      distance: state.framing.distance * 0.95,
      target: state.framing.target
    });
  });

  el.camReset.addEventListener('click', () => {
    updateCameraChipActive(el.cam3d);
    engine.setCameraPreset({
      azimuth: 0.62,
      polar: 1.14,
      distance: state.framing.distance,
      target: state.framing.target
    });
  });

  window.addEventListener('resize', () => {
    draw2DDiagram(el.diagram2d, state);
  });
}

// Quiz Controller
let quizIdx = 0;
let quizScore = 0;
let quizAnswered = false;

function initQuiz() {
  el.btnOpenQuiz.addEventListener('click', () => {
    quizIdx = 0;
    quizScore = 0;
    el.quizSummary.classList.add('hidden');
    el.quizBody.classList.remove('hidden');
    el.quizModal.classList.remove('hidden');
    renderQuizQuestion();
  });

  el.btnCloseQuiz.addEventListener('click', () => el.quizModal.classList.add('hidden'));
  el.btnQuizDone.addEventListener('click', () => el.quizModal.classList.add('hidden'));

  el.btnQuizRetry.addEventListener('click', () => {
    quizIdx = 0;
    quizScore = 0;
    el.quizSummary.classList.add('hidden');
    el.quizBody.classList.remove('hidden');
    renderQuizQuestion();
  });

  el.btnQuizSee3d.addEventListener('click', () => {
    const q = QUIZ_QUESTIONS[quizIdx];
    loadPreset(q.presetId, true);
    state.playing = false;
    state.sweepDeg = 270;
    el.sweepSlider.value = '270';
    el.sweepVal.textContent = '270°';
    el.playIcon.textContent = '▶';
    sceneDirty = true;
    el.quizModal.classList.add('hidden');
  });

  el.btnQuizNext.addEventListener('click', () => {
    quizIdx++;
    if (quizIdx >= QUIZ_QUESTIONS.length) {
      showQuizSummary();
    } else {
      renderQuizQuestion();
    }
  });
}

function renderQuizQuestion() {
  quizAnswered = false;
  const q = QUIZ_QUESTIONS[quizIdx];
  el.quizProgress.textContent = `Question ${quizIdx + 1} of ${QUIZ_QUESTIONS.length}`;
  el.quizQuestion.textContent = q.prompt;
  el.quizFeedback.classList.add('hidden');
  el.quizOptions.innerHTML = '';

  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiz-opt';
    btn.textContent = opt;
    btn.addEventListener('click', () => handleQuizAnswer(i, btn));
    el.quizOptions.appendChild(btn);
  });
}

function handleQuizAnswer(chosenIdx, btn) {
  if (quizAnswered) return;
  quizAnswered = true;
  const q = QUIZ_QUESTIONS[quizIdx];
  const buttons = el.quizOptions.querySelectorAll('.quiz-opt');

  buttons.forEach((b, i) => {
    b.disabled = true;
    if (i === q.correctIndex) b.classList.add('correct');
    else if (i === chosenIdx) b.classList.add('wrong');
  });

  if (chosenIdx === q.correctIndex) {
    quizScore++;
    el.quizFeedbackText.innerHTML = `<strong>Correct!</strong> ${escapeHtml(q.explanation)}`;
  } else {
    el.quizFeedbackText.innerHTML = `<strong>Not quite.</strong> ${escapeHtml(q.explanation)}`;
  }

  el.btnQuizNext.textContent = quizIdx === QUIZ_QUESTIONS.length - 1 ? 'See Results →' : 'Next →';
  el.quizFeedback.classList.remove('hidden');
}

function showQuizSummary() {
  el.quizBody.classList.add('hidden');
  el.quizSummary.classList.remove('hidden');
  el.quizScore.textContent = `${quizScore} / ${QUIZ_QUESTIONS.length}`;
  el.quizResultTitle.textContent =
    quizScore >= 4 ? 'AP Calc AB Ready!' : 'Keep Exploring in 3D!';
  el.quizResultSub.textContent =
    'Try dragging the axis of revolution slider in the lab to watch how R(x) and r(x) respond in real time.';
}

// Animation & Render Loop
let lastTime = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state.playing) {
    state.sweepDeg += dt * 78;
    if (state.sweepDeg >= 360) {
      state.sweepDeg = 360;
      state.playing = false;
      el.playIcon.textContent = '▶';
    }
    const rounded = Math.round(state.sweepDeg);
    el.sweepSlider.value = String(rounded);
    el.sweepVal.textContent = `${rounded}°`;
    sceneDirty = true;
  }

  if (sceneDirty && state.fnF && state.fnG) {
    const res = buildRevolutionScene(engine, state);
    state.anchors = res.anchors;
    state.framing = res.framing;
    sceneDirty = false;
  }

  engine.updateCamera(dt);
  engine.render();
  update3DLabels();

  requestAnimationFrame(tick);
}

function boot() {
  try {
    engine = new WebGLEngine(el.canvas);
  } catch (err) {
    el.mathError.textContent = err.message;
    el.mathError.classList.remove('hidden');
    return;
  }

  el.playIcon.textContent = state.playing ? '❚❚' : '▶';
  bindEvents();
  initQuiz();
  loadPreset(PRESETS[0].id, true);
  requestAnimationFrame(tick);
}

boot();
