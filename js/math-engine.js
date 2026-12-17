/**
 * Safe mathematical expression parser, evaluator, and Calculus AB numerical engine.
 */

const CONSTANTS = {
  pi: Math.PI,
  e: Math.E
};

const FUNCTIONS = {
  sqrt: (v) => (v < 0 ? NaN : Math.sqrt(v)),
  cbrt: Math.cbrt,
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  exp: Math.exp,
  ln: (v) => (v <= 0 ? NaN : Math.log(v)),
  log: (v) => (v <= 0 ? NaN : Math.log10(v))
};

function tokenize(expr) {
  const tokens = [];
  let i = 0;
  const s = expr.trim();

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let num = '';
      let dots = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') dots++;
        num += s[i++];
      }
      if (dots > 1 || num === '.') {
        throw new Error(`Invalid number "${num}"`);
      }
      tokens.push({ type: 'num', value: parseFloat(num) });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) {
        id += s[i++];
      }
      const lower = id.toLowerCase();
      tokens.push({ type: 'id', value: lower });
      continue;
    }

    if ('+-*/^()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}"`);
  }

  // Insert implicit multiplication tokens:
  // e.g. 2x -> 2 * x, x(x+1) -> x * (x+1), (x)(x) -> (x) * (x), 2sin(x) -> 2 * sin(x)
  const out = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const cur = tokens[idx];
    if (idx > 0) {
      const prev = tokens[idx - 1];
      const prevIsValue =
        prev.type === 'num' ||
        (prev.type === 'id' && !FUNCTIONS[prev.value]) ||
        (prev.type === 'op' && prev.value === ')');
      const curStartsValue =
        cur.type === 'num' ||
        cur.type === 'id' ||
        (cur.type === 'op' && cur.value === '(');

      if (prevIsValue && curStartsValue) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(cur);
  }

  return out;
}

/**
 * Compiles an expression string into a fast evaluator function (varName -> number).
 * @param {string} expr
 * @param {'x'|'y'} varName
 * @returns {(val: number) => number}
 */
export function compileExpression(expr, varName = 'x') {
  if (!expr || !expr.trim()) {
    throw new Error('Expression cannot be empty');
  }
  const tokens = tokenize(expr);
  let pos = 0;

  function peek() {
    return tokens[pos] || null;
  }

  function consume() {
    return tokens[pos++] || null;
  }

  function parseExpression() {
    let left = parseTerm();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      const prevLeft = left;
      left = op === '+' ? (v) => prevLeft(v) + right(v) : (v) => prevLeft(v) - right(v);
    }
    return left;
  }

  function parseTerm() {
    let left = parseUnary();
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      const prevLeft = left;
      left =
        op === '*'
          ? (v) => prevLeft(v) * right(v)
          : (v) => {
              const d = right(v);
              return d === 0 ? NaN : prevLeft(v) / d;
            };
    }
    return left;
  }

  function parseUnary() {
    if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const operand = parseUnary();
      return op === '-' ? (v) => -operand(v) : operand;
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePrimary();
    if (peek() && peek().type === 'op' && peek().value === '^') {
      consume();
      // Right-associative unary on exponent, e.g., x^-2
      const exp = parseUnary();
      return (v) => Math.pow(base(v), exp(v));
    }
    return base;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) {
      throw new Error('Unexpected end of expression');
    }

    if (tok.type === 'num') {
      consume();
      const val = tok.value;
      return () => val;
    }

    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const inner = parseExpression();
      const close = consume();
      if (!close || close.type !== 'op' || close.value !== ')') {
        throw new Error('Missing closing parenthesis ")"');
      }
      return inner;
    }

    if (tok.type === 'id') {
      consume();
      const name = tok.value;

      if (FUNCTIONS[name]) {
        const next = consume();
        if (!next || next.type !== 'op' || next.value !== '(') {
          throw new Error(`Expected "(" after function "${name}"`);
        }
        const arg = parseExpression();
        const close = consume();
        if (!close || close.type !== 'op' || close.value !== ')') {
          throw new Error(`Missing ")" for function "${name}"`);
        }
        const fn = FUNCTIONS[name];
        return (v) => fn(arg(v));
      }

      if (name === varName) {
        return (v) => v;
      }

      if (name in CONSTANTS) {
        const c = CONSTANTS[name];
        return () => c;
      }

      if (name === 'x' || name === 'y') {
        throw new Error(`Use variable "${varName}" for this axis orientation`);
      }

      throw new Error(`Unknown identifier "${name}"`);
    }

    throw new Error(`Unexpected token "${tok.value}"`);
  }

  const fn = parseExpression();
  if (pos < tokens.length) {
    throw new Error(`Unexpected "${tokens[pos].value}"`);
  }
  return fn;
}

/**
 * Evaluates outer radius R(u), inner radius r(u), curve values, and axis-crossing flag.
 */
export function evaluateSlice(fnF, fnG, u, axisOffset) {
  const fVal = fnF(u);
  const gVal = fnG(u);
  if (!Number.isFinite(fVal) || !Number.isFinite(gVal)) {
    return { valid: false, fVal, gVal, R: 0, r: 0, outerVal: 0, innerVal: 0, crossesAxis: false };
  }

  const minC = Math.min(fVal, gVal);
  const maxC = Math.max(fVal, gVal);
  const crossesAxis = axisOffset > minC + 1e-6 && axisOffset < maxC - 1e-6;

  const dF = Math.abs(fVal - axisOffset);
  const dG = Math.abs(gVal - axisOffset);

  if (crossesAxis) {
    const outerIsF = dF >= dG;
    return {
      valid: true,
      fVal,
      gVal,
      R: Math.max(dF, dG),
      r: 0,
      outerVal: outerIsF ? fVal : gVal,
      innerVal: axisOffset,
      crossesAxis: true
    };
  }

  const outerIsF = dF >= dG;
  return {
    valid: true,
    fVal,
    gVal,
    R: outerIsF ? dF : dG,
    r: outerIsF ? dG : dF,
    outerVal: outerIsF ? fVal : gVal,
    innerVal: outerIsF ? gVal : fVal,
    crossesAxis: false
  };
}

/**
 * Composite Simpson's rule for Volume = pi * int_a^b (R^2 - r^2) du.
 */
export function computeExactVolume(fnF, fnG, a, b, axisOffset, steps = 240) {
  if (b <= a) return { volume: 0, isWasher: false, crossesAxis: false, valid: false };
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;

  let sum = 0;
  let maxInner = 0;
  let anyCrosses = false;
  let validPoints = 0;

  for (let i = 0; i <= n; i++) {
    const u = a + i * h;
    const s = evaluateSlice(fnF, fnG, u, axisOffset);
    if (!s.valid) continue;
    validPoints++;
    if (s.r > maxInner) maxInner = s.r;
    if (s.crossesAxis) anyCrosses = true;

    const integrand = s.R * s.R - s.r * s.r;
    const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * integrand;
  }

  if (validPoints < n * 0.5) {
    return { volume: NaN, isWasher: false, crossesAxis: anyCrosses, valid: false };
  }

  const volume = Math.PI * (h / 3) * sum;
  return {
    volume,
    isWasher: maxInner > 1e-4,
    crossesAxis: anyCrosses,
    valid: Number.isFinite(volume)
  };
}

/**
 * Computes Riemann sum approximation using N discs/washers.
 * @param {'left'|'midpoint'|'right'} sampleMode
 */
export function computeRiemannVolume(fnF, fnG, a, b, axisOffset, N, sampleMode = 'midpoint') {
  if (b <= a || N < 1) return { volume: 0, slices: [] };
  const du = (b - a) / N;
  let total = 0;
  const slices = [];

  for (let i = 0; i < N; i++) {
    const u0 = a + i * du;
    const u1 = u0 + du;
    const uSample =
      sampleMode === 'left' ? u0 : sampleMode === 'right' ? u1 : (u0 + u1) * 0.5;
    const s = evaluateSlice(fnF, fnG, uSample, axisOffset);
    const area = s.valid ? Math.PI * (s.R * s.R - s.r * s.r) : 0;
    const dV = area * du;
    total += dV;
    slices.push({
      index: i,
      u0,
      u1,
      uSample,
      du,
      ...s,
      area,
      dV
    });
  }

  return { volume: total, slices };
}

/**
 * Formats a number nicely for display (handles fractions of pi when very close).
 */
export function formatPiMultiple(vol) {
  if (!Number.isFinite(vol)) return 'Undefined';
  const ratio = vol / Math.PI;
  if (Math.abs(ratio) < 1e-9) return '0';
  // Check simple denominators 1..24
  for (let den = 1; den <= 24; den++) {
    const num = Math.round(ratio * den);
    if (Math.abs(ratio - num / den) < 1e-4) {
      if (den === 1) {
        if (num === 1) return 'π';
        if (num === -1) return '-π';
        return `${num}π`;
      }
      if (num === 1) return `π/${den}`;
      if (num === -1) return `-π/${den}`;
      return `${num}π/${den}`;
    }
  }
  return `${ratio.toFixed(3)}π`;
}

/**
 * Generates clean HTML formula strings for R(u), r(u), and the full integral setup.
 */
export function formatIntegralSetup({ exprF, exprG, a, b, orientation, axisOffset, fnF, fnG }) {
  const v = orientation === 'horizontal' ? 'x' : 'y';
  const dv = `d${v}`;
  const axisLabel = orientation === 'horizontal' ? `y = ${formatNum(axisOffset)}` : `x = ${formatNum(axisOffset)}`;

  // Sample midpoint and a couple points to determine ordering for clean symbolic display
  const samples = [0.2, 0.5, 0.8].map((t) => evaluateSlice(fnF, fnG, a + t * (b - a), axisOffset));
  const validSamples = samples.filter((s) => s.valid);

  let fAlwaysOuter = true;
  let gAlwaysOuter = true;
  let allAboveAxis = true;
  let allBelowAxis = true;

  for (const s of validSamples) {
    if (Math.abs(s.fVal - axisOffset) < Math.abs(s.gVal - axisOffset) - 1e-5) fAlwaysOuter = false;
    if (Math.abs(s.gVal - axisOffset) < Math.abs(s.fVal - axisOffset) - 1e-5) gAlwaysOuter = false;
    if (s.fVal < axisOffset - 1e-5 || s.gVal < axisOffset - 1e-5) allAboveAxis = false;
    if (s.fVal > axisOffset + 1e-5 || s.gVal > axisOffset + 1e-5) allBelowAxis = false;
  }

  const wrapExpr = (e) => {
    const trimmed = e.trim();
    return /[+\-*/]/.test(trimmed) ? `(${trimmed})` : trimmed;
  };

  const formatDist = (expr, isAbove) => {
    const trimmed = expr.trim();
    if (Math.abs(axisOffset) < 1e-9) {
      return trimmed === '0' ? '0' : trimmed;
    }
    const kStr = formatNum(axisOffset);
    if (isAbove) {
      if (trimmed === '0') return formatNum(-axisOffset);
      return axisOffset < 0 ? `${trimmed} + ${formatNum(-axisOffset)}` : `${trimmed} - ${kStr}`;
    } else {
      if (trimmed === '0') return kStr;
      return `${kStr} - ${wrapExpr(trimmed)}`;
    }
  };

  let rOuterText = `|R(${v})|`;
  let rInnerText = `|r(${v})|`;
  let isWasher = true;

  if (validSamples.length > 0 && (allAboveAxis || allBelowAxis)) {
    const outerExpr = fAlwaysOuter ? exprF : gAlwaysOuter ? exprG : null;
    const innerExpr = fAlwaysOuter ? exprG : gAlwaysOuter ? exprF : null;

    if (outerExpr !== null && innerExpr !== null) {
      rOuterText = formatDist(outerExpr, allAboveAxis);
      rInnerText = formatDist(innerExpr, allAboveAxis);
      const innerNumericZero = validSamples.every((s) => s.r < 1e-5);
      if (innerNumericZero) {
        isWasher = false;
        rInnerText = '0';
      }
    }
  }

  return {
    v,
    dv,
    axisLabel,
    aStr: formatNum(a),
    bStr: formatNum(b),
    rOuterText,
    rInnerText,
    isWasher
  };
}

export function formatNum(n) {
  if (Math.abs(n - Math.PI) < 1e-4) return 'π';
  if (Math.abs(n + Math.PI) < 1e-4) return '-π';
  if (Math.abs(n - Math.PI / 2) < 1e-4) return 'π/2';
  if (Math.abs(n - Math.round(n)) < 1e-5) return String(Math.round(n));
  return Number(n.toFixed(2)).toString();
}
