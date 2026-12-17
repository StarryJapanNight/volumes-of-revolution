/**
 * Lightweight self-contained WebGL 3D engine for Calculus Volumes of Revolution.
 * Features Blinn-Phong dual-sided lighting, procedural isoparametric grid lines,
 * two-pass transparency, orbit/pan/zoom camera, and 3D->2D label projection.
 */

export const Mat4 = {
  create() {
    const out = new Float32Array(16);
    out[0] = out[5] = out[10] = out[15] = 1;
    return out;
  },

  perspective(fovyRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovyRad / 2);
    const out = new Float32Array(16);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) / (near - far);
    out[11] = -1;
    out[14] = (2 * far * near) / (near - far);
    return out;
  },

  lookAt(eye, target, up) {
    let zx = eye[0] - target[0];
    let zy = eye[1] - target[1];
    let zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len;
    zy /= len;
    zz /= len;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz);
    if (len < 1e-6) {
      xx = 1;
      xy = 0;
      xz = 0;
    } else {
      xx /= len;
      xy /= len;
      xz /= len;
    }

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    const out = new Float32Array(16);
    out[0] = xx;
    out[1] = yx;
    out[2] = zx;
    out[3] = 0;
    out[4] = xy;
    out[5] = yy;
    out[6] = zy;
    out[7] = 0;
    out[8] = xz;
    out[9] = yz;
    out[10] = zz;
    out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  },

  multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }
};

export function projectPoint(worldPos, vpMatrix, width, height) {
  const x = worldPos[0];
  const y = worldPos[1];
  const z = worldPos[2];

  const cx = vpMatrix[0] * x + vpMatrix[4] * y + vpMatrix[8] * z + vpMatrix[12];
  const cy = vpMatrix[1] * x + vpMatrix[5] * y + vpMatrix[9] * z + vpMatrix[13];
  const cz = vpMatrix[2] * x + vpMatrix[6] * y + vpMatrix[10] * z + vpMatrix[14];
  const cw = vpMatrix[3] * x + vpMatrix[7] * y + vpMatrix[11] * z + vpMatrix[15];

  if (cw <= 0.001) return { visible: false, x: 0, y: 0, depth: 1 };
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  const ndcZ = cz / cw;

  const visible = ndcZ >= -1 && ndcZ <= 1 && Math.abs(ndcX) <= 1.15 && Math.abs(ndcY) <= 1.15;
  return {
    visible,
    x: (ndcX * 0.5 + 0.5) * width,
    y: (-ndcY * 0.5 + 0.5) * height,
    depth: ndcZ
  };
}

const SURFACE_VS = `
  attribute vec3 aPosition;
  attribute vec3 aNormal;
  attribute vec2 aUv;

  uniform mat4 uViewProj;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;

  void main() {
    vWorldPos = aPosition;
    vNormal = aNormal;
    vUv = aUv;
    gl_Position = uViewProj * vec4(aPosition, 1.0);
  }
`;

const SURFACE_FS = `
  precision mediump float;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;

  uniform vec3 uCameraPos;
  uniform vec4 uColor;
  uniform vec2 uGridFreq;
  uniform float uGridStrength;
  uniform float uFresnel;

  void main() {
    vec3 N = normalize(vNormal);
    if (!gl_FrontFacing) {
      N = -N;
    }

    vec3 V = normalize(uCameraPos - vWorldPos);

    // Key light (upper right front) and cool fill light (lower left back)
    vec3 L1 = normalize(vec3(0.55, 0.78, 0.65));
    vec3 L2 = normalize(vec3(-0.65, -0.35, -0.55));

    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);

    vec3 H1 = normalize(L1 + V);
    float spec = pow(max(dot(N, H1), 0.0), 36.0) * 0.35;

    float fresnelTerm = pow(1.0 - max(dot(N, V), 0.0), 2.5) * uFresnel;

    // Back-faces slightly darker/cooler to separate interior washer holes
    vec3 baseColor = gl_FrontFacing ? uColor.rgb : uColor.rgb * vec3(0.76, 0.84, 0.98);

    // Subtle procedural isoparametric grid lines
    float gridFactor = 0.0;
    if (uGridStrength > 0.001) {
      float gu = abs(fract(vUv.x * uGridFreq.x) - 0.5);
      float gv = abs(fract(vUv.y * uGridFreq.y) - 0.5);
      float lineU = 1.0 - smoothstep(0.0, 0.06, gu);
      float lineV = 1.0 - smoothstep(0.0, 0.055, gv);
      gridFactor = max(lineU, lineV) * uGridStrength;
    }

    vec3 lit = baseColor * (0.34 + 0.58 * diff1 + 0.22 * diff2) + vec3(spec) + baseColor * fresnelTerm;
    lit = mix(lit, vec3(0.95, 0.98, 1.0), gridFactor * 0.42);

    float alpha = clamp(uColor.a + fresnelTerm * 0.22 + gridFactor * 0.14, 0.0, 1.0);
    gl_FragColor = vec4(lit, alpha);
  }
`;

const LINE_VS = `
  attribute vec3 aPosition;
  attribute vec4 aColor;

  uniform mat4 uViewProj;
  varying vec4 vColor;

  void main() {
    vColor = aColor;
    gl_Position = uViewProj * vec4(aPosition, 1.0);
  }
`;

const LINE_FS = `
  precision mediump float;
  varying vec4 vColor;
  void main() {
    gl_FragColor = vColor;
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${info}`);
  }
  return shader;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    throw new Error(`Program link error: ${info}`);
  }
  return prog;
}

export class WebGLEngine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: true,
      premultipliedAlpha: false
    });
    if (!gl) {
      throw new Error('WebGL is not supported in this browser.');
    }
    this.gl = gl;

    // Support 32-bit indices if available for large high-res meshes
    this.uintExt = gl.getExtension('OES_element_index_uint');

    this.surfaceProg = createProgram(gl, SURFACE_VS, SURFACE_FS);
    this.surfaceLocs = {
      aPosition: gl.getAttribLocation(this.surfaceProg, 'aPosition'),
      aNormal: gl.getAttribLocation(this.surfaceProg, 'aNormal'),
      aUv: gl.getAttribLocation(this.surfaceProg, 'aUv'),
      uViewProj: gl.getUniformLocation(this.surfaceProg, 'uViewProj'),
      uCameraPos: gl.getUniformLocation(this.surfaceProg, 'uCameraPos'),
      uColor: gl.getUniformLocation(this.surfaceProg, 'uColor'),
      uGridFreq: gl.getUniformLocation(this.surfaceProg, 'uGridFreq'),
      uGridStrength: gl.getUniformLocation(this.surfaceProg, 'uGridStrength'),
      uFresnel: gl.getUniformLocation(this.surfaceProg, 'uFresnel')
    };

    this.lineProg = createProgram(gl, LINE_VS, LINE_FS);
    this.lineLocs = {
      aPosition: gl.getAttribLocation(this.lineProg, 'aPosition'),
      aColor: gl.getAttribLocation(this.lineProg, 'aColor'),
      uViewProj: gl.getUniformLocation(this.lineProg, 'uViewProj')
    };

    this.meshes = [];
    this.lineBatches = [];

    // Orbit camera state
    this.camera = {
      azimuth: 0.62,
      polar: 1.14,
      distance: 10.5,
      target: [1.5, 0.8, 0],
      goalAzimuth: 0.62,
      goalPolar: 1.14,
      goalDistance: 10.5,
      goalTarget: [1.5, 0.8, 0]
    };

    this.viewProj = Mat4.create();
    this.eyePos = [0, 0, 10];
    this.width = 1;
    this.height = 1;

    this._initControls();
    this.resize();
  }

  _initControls() {
    let dragging = false;
    let panMode = false;
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      panMode = e.button === 2 || e.shiftKey;
      lastX = e.clientX;
      lastY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (panMode) {
        const scale = this.camera.distance * 0.0016;
        const az = this.camera.goalAzimuth;
        const rightX = Math.cos(az);
        const rightZ = -Math.sin(az);
        this.camera.goalTarget[0] -= dx * rightX * scale;
        this.camera.goalTarget[2] -= dx * rightZ * scale;
        this.camera.goalTarget[1] += dy * scale;
      } else {
        this.camera.goalAzimuth -= dx * 0.0075;
        this.camera.goalPolar = Math.max(0.08, Math.min(Math.PI - 0.08, this.camera.goalPolar - dy * 0.0075));
      }
    });

    const endDrag = (e) => {
      if (dragging) {
        dragging = false;
        try {
          this.canvas.releasePointerCapture(e.pointerId);
        } catch (_) {}
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = Math.exp(e.deltaY * 0.0011);
        this.camera.goalDistance = Math.max(2.2, Math.min(40, this.camera.goalDistance * factor));
      },
      { passive: false }
    );
  }

  setCameraPreset({ azimuth, polar, distance, target }) {
    if (azimuth !== undefined) this.camera.goalAzimuth = azimuth;
    if (polar !== undefined) this.camera.goalPolar = polar;
    if (distance !== undefined) this.camera.goalDistance = distance;
    if (target) this.camera.goalTarget = [...target];
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.width = rect.width || 1;
    this.height = rect.height || 1;
    this.gl.viewport(0, 0, w, h);
  }

  clearGeometry() {
    const gl = this.gl;
    for (const m of this.meshes) {
      gl.deleteBuffer(m.posBuf);
      gl.deleteBuffer(m.normBuf);
      gl.deleteBuffer(m.uvBuf);
      gl.deleteBuffer(m.idxBuf);
    }
    for (const l of this.lineBatches) {
      gl.deleteBuffer(l.posBuf);
      gl.deleteBuffer(l.colBuf);
    }
    this.meshes = [];
    this.lineBatches = [];
  }

  addSurfaceMesh({
    positions,
    normals,
    uvs,
    indices,
    color = [0.22, 0.74, 0.97, 0.75],
    gridFreq = [12, 16],
    gridStrength = 0.5,
    fresnel = 0.45,
    transparent = true,
    doubleSided = true
  }) {
    const gl = this.gl;
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

    const normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);

    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);

    const useUint32 = Boolean(this.uintExt) && positions.length / 3 > 65535;
    const idxArray = useUint32 ? new Uint32Array(indices) : new Uint16Array(indices);
    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxArray, gl.STATIC_DRAW);

    this.meshes.push({
      posBuf,
      normBuf,
      uvBuf,
      idxBuf,
      count: indices.length,
      indexType: useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
      color,
      gridFreq,
      gridStrength,
      fresnel,
      transparent,
      doubleSided
    });
  }

  addLines(positions, colors, mode = 'LINES') {
    if (!positions.length) return;
    const gl = this.gl;
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

    const colBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(colors), gl.STATIC_DRAW);

    this.lineBatches.push({
      posBuf,
      colBuf,
      count: positions.length / 3,
      glMode: mode === 'LINE_STRIP' ? gl.LINE_STRIP : gl.LINES
    });
  }

  updateCamera(dt = 0.016) {
    const k = 1 - Math.exp(-12 * dt);
    this.camera.azimuth += (this.camera.goalAzimuth - this.camera.azimuth) * k;
    this.camera.polar += (this.camera.goalPolar - this.camera.polar) * k;
    this.camera.distance += (this.camera.goalDistance - this.camera.distance) * k;
    for (let i = 0; i < 3; i++) {
      this.camera.target[i] += (this.camera.goalTarget[i] - this.camera.target[i]) * k;
    }

    const r = this.camera.distance;
    const sinP = Math.sin(this.camera.polar);
    const cosP = Math.cos(this.camera.polar);
    const sinA = Math.sin(this.camera.azimuth);
    const cosA = Math.cos(this.camera.azimuth);

    this.eyePos = [
      this.camera.target[0] + r * sinP * sinA,
      this.camera.target[1] + r * cosP,
      this.camera.target[2] + r * sinP * cosA
    ];

    const aspect = this.width / this.height;
    const proj = Mat4.perspective((42 * Math.PI) / 180, aspect, 0.1, 200);
    const view = Mat4.lookAt(this.eyePos, this.camera.target, [0, 1, 0]);
    this.viewProj = Mat4.multiply(proj, view);
  }

  project(worldPos) {
    return projectPoint(worldPos, this.viewProj, this.width, this.height);
  }

  render() {
    this.resize();
    const gl = this.gl;

    gl.clearColor(0.035, 0.055, 0.105, 1.0);
    gl.clearDepth(1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    // 1. Opaque meshes
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    this._drawMeshGroup(this.meshes.filter((m) => !m.transparent));

    // 2. Lines (grid, axes, curves, radius indicators)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this._drawLines();

    // 3. Transparent meshes (two-pass back-then-front for crisp hollow washers)
    gl.depthMask(false);
    const transMeshes = this.meshes.filter((m) => m.transparent);
    for (const m of transMeshes) {
      if (m.doubleSided) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.FRONT);
        this._drawSingleSurface(m);
        gl.cullFace(gl.BACK);
        this._drawSingleSurface(m);
        gl.disable(gl.CULL_FACE);
      } else {
        gl.disable(gl.CULL_FACE);
        this._drawSingleSurface(m);
      }
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  _drawMeshGroup(list) {
    const gl = this.gl;
    for (const m of list) {
      if (m.doubleSided) {
        gl.disable(gl.CULL_FACE);
      } else {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
      }
      this._drawSingleSurface(m);
    }
    gl.disable(gl.CULL_FACE);
  }

  _drawSingleSurface(m) {
    const gl = this.gl;
    const loc = this.surfaceLocs;
    gl.useProgram(this.surfaceProg);

    gl.uniformMatrix4fv(loc.uViewProj, false, this.viewProj);
    gl.uniform3fv(loc.uCameraPos, this.eyePos);
    gl.uniform4fv(loc.uColor, m.color);
    gl.uniform2fv(loc.uGridFreq, m.gridFreq);
    gl.uniform1f(loc.uGridStrength, m.gridStrength);
    gl.uniform1f(loc.uFresnel, m.fresnel);

    gl.bindBuffer(gl.ARRAY_BUFFER, m.posBuf);
    gl.enableVertexAttribArray(loc.aPosition);
    gl.vertexAttribPointer(loc.aPosition, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, m.normBuf);
    gl.enableVertexAttribArray(loc.aNormal);
    gl.vertexAttribPointer(loc.aNormal, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, m.uvBuf);
    gl.enableVertexAttribArray(loc.aUv);
    gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idxBuf);
    gl.drawElements(gl.TRIANGLES, m.count, m.indexType, 0);
  }

  _drawLines() {
    const gl = this.gl;
    const loc = this.lineLocs;
    gl.useProgram(this.lineProg);
    gl.uniformMatrix4fv(loc.uViewProj, false, this.viewProj);

    // Need to disable aNormal / aUv if enabled
    gl.disableVertexAttribArray(this.surfaceLocs.aNormal);
    gl.disableVertexAttribArray(this.surfaceLocs.aUv);

    for (const l of this.lineBatches) {
      gl.bindBuffer(gl.ARRAY_BUFFER, l.posBuf);
      gl.enableVertexAttribArray(loc.aPosition);
      gl.vertexAttribPointer(loc.aPosition, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, l.colBuf);
      gl.enableVertexAttribArray(loc.aColor);
      gl.vertexAttribPointer(loc.aColor, 4, gl.FLOAT, false, 0, 0);

      gl.drawArrays(l.glMode, 0, l.count);
    }
  }
}
