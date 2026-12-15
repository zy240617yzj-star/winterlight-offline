// 树梢在局部坐标 (0,0,0)，y 向下，z 向观众。照片和粒子共用透视投影。
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b));
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
function randomSource(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function generateTree() {
  const rand = randomSource(869),
    jitter = () => rand() + rand() + rand() - 1.5;
  const needles = [],
    dust = [],
    bulbs = [];
  const put = (out, x, y, z, size, type, brightness, hue = rand()) =>
    out.push(x, y, z, size, type, rand(), brightness, hue);
  function sparkle(x, y, z, level, amount = 1) {
    const big = rand() < 0.19,
      hue = rand(),
      s = big ? 3.2 + rand() * 3.35 : 1.1 + rand() * 2.32;
    put(dust, x, y, z, s, level, amount, hue);
    if (big || rand() < 0.09) {
      put(bulbs, x, y, z, s * (3.7 + rand() * 3.8), 5, amount * (big ? 0.33 : 0.17), hue);
      if (rand() < 0.122) put(bulbs, x, y, z, 13 + rand() * 37, 6, amount * 1.2, hue);
    }
  }
  // 各层的主枝从树内斜向外伸出，分成侧枝和细小的针叶簇。
  for (let row = 0; row < 15; row++) {
    const v = (row + 1) / 15,
      n = Math.round(6 + v * 21);
    const level = 0.026 + v * 0.935,
      r0 = 0.012 + 0.395 * Math.pow(v, 1.055);
    for (let b = 0; b < n; b++) {
      const angle = TAU * (b / n + row * 0.382 + jitter() * 0.016),
        c = Math.cos(angle),
        s = Math.sin(angle);
      const length = r0 * (0.86 + rand() * 0.21);
      const drop = length * (0.32 + 0.32 * rand()) + 0.046;
      const base = level + jitter() * (0.028 + v * 0.042),
        bend = jitter() * 0.23;
      const count = 8 + Math.floor(length * 49);
      for (let j = 0; j < count; j++) {
        const f = 0.19 + 0.81 * Math.pow(rand(), 0.7),
          side = rand() < 0.5 ? 1 : -1;
        const fan = (1.13 - f) * (0.23 + 0.34 * rand()) * side;
        const rise = jitter() * 0.029;
        const branch = f + rand() * 0.2;
        for (let k = 0; k < 12; k++) {
          const l = rand(),
            u = f + l * (branch - f) * (1.18 - f);
          const offset = (fan * l + bend * u * u) * length;
          const radius = length * u;
          const sag = 1.0 - Math.pow(Math.abs(1 - u), 2.05);
          const x = c * radius - s * offset + jitter() * 0.009;
          const z = s * radius + c * offset + jitter() * 0.009;
          const y = base - drop * (1 - sag) - Math.pow(u, 5) * 0.029 + rise * l + jitter() * 0.012;
          const edge = clamp((u - 0.25) * 1.34);
          if (k % 3 === 0) put(needles, x, y, z, 10 + rand() * 16, 0, 0.48 + 0.5 * rand(), edge);
          put(dust, x, y, z, 0.75 + rand() * 2.15, 1, (0.35 + 0.65 * edge) * (0.29 + 0.7 * rand()), rand());
          if (rand() < 0.188 + 0.045 * edge) sparkle(x, y, z, 2, 0.36 + 0.6 * rand());
        }
      }
    }
  }
  // 三维螺旋灯带由独立光点组成，两束疏密、宽度和相位都稍有差异。
  for (let i = 0; i < 11200; i++) {
    const t = Math.pow(rand(), 0.73);
    const a = TAU * (t * 4.62 - 0.08),
      fat = rand() < 0.24;
    const r = 0.017 + Math.pow(t, 0.99) * 0.403 + jitter() * (fat ? 0.036 : 0.012);
    const y =
      t * 0.942 +
      0.016 +
      Math.sin(a) * (0.012 + 0.017 * t) +
      jitter() * (fat ? 0.033 : 0.008) +
      (i % 3 === 1 ? 0.012 * Math.sin(a * 1.55) : 0);
    const x = r * Math.cos(a),
      z = r * Math.sin(a);
    if (rand() < 0.086) sparkle(x, y, z, 3, 1.08);
    else put(dust, x, y, z, (fat ? 0.69 : 1.02) + rand() * 1.85, 3, (fat ? 0.51 : 0.74) + rand() * 0.35);
  }
  for (let i = 0; i < 4200; i++) {
    const t = rand(),
      r = (0.045 + 0.402 * t) * (0.45 + 0.91 * rand()),
      a = TAU * rand();
    const x = r * Math.cos(a),
      z = r * Math.sin(a);
    put(dust, x, t, z, 0.6 + rand() * 1.91, 4, 0.24 + 0.66 * rand());
    if (rand() < 0.037) sparkle(x, t, z, 2, 0.72);
  }
  // 微光落在冰面，围成几道不规则的透视圆环。
  for (let i = 0; i < 5700; i++) {
    const a = TAU * rand(),
      r = rand() < 0.5 ? 0.37 + jitter() * 0.08 : 0.13 + 0.42 * rand();
    put(
      dust,
      r * Math.cos(a),
      1.029 + jitter() * 0.011,
      r * Math.sin(a),
      0.68 + rand() * 2.4,
      7,
      0.11 + 0.64 * rand(),
    );
  }
  const all = new Float32Array(needles.length + dust.length + bulbs.length);
  all.set(needles);
  all.set(dust, needles.length);
  all.set(bulbs, needles.length + dust.length);
  return { data: all, shadows: needles.length / 8 };
}
const vertexShader = `
precision highp float;
attribute vec4 point;
attribute vec4 style;
uniform vec2 screen, center, spin;
uniform float height, clock, zoom, intro;
uniform vec3 dye;
varying vec4 tint;
varying float kind;
void main(){
  float type=style.x, seed=style.y, alpha=style.z, hue=style.w;
  float v=point.y;
  float x=point.x*spin.x-point.z*spin.y;
  float z=point.z*spin.x+point.x*spin.y;
  float flight=1.-smoothstep(0.,1.,intro+v*.43-.32*seed);
  float spinOut=20.*seed+flight*1.4;
  x=x*(1.+flight*.9)+sin(spinOut)*flight*(.25+seed*.62);
  v+=flight*(.45*cos(spinOut)+v-.42);
  z+=flight*(seed-.5)*.77;
  if(type==4.){
    v+=.017*sin(clock*.73+seed*80.);
    x+=.015*cos(clock*.9+hue*90.);
  }
  float p=1./(1.-z*.335);
  vec2 pos=vec2(x*p,.48+(v-.48)*p);
  if(type==7.) pos.y=v+z*.104;
  vec2 xy=(center+pos*height)/screen*2.-1.;
  gl_Position=vec4(xy.x,-xy.y,0.,1.);
  float z01=smoothstep(-.8,.56,z/(.05+abs(v)*.34));
  float depth=.14+.86*z01;
  float phase=seed*117.;
  float wave=.5+.5*sin(clock*(1.31+2.1*seed)+phase);
  float flicker=.45+.61*wave;
  vec3 col;
  float size=point.w;
  if(type<.5){
    col=mix(vec3(.001,.021,.052),vec3(.002,.096,.088),hue);
    alpha*=.45+.55*depth;
  }else if(type<1.5){
    col=mix(vec3(.001,.23,.086),vec3(.039,.86,.347),hue*hue*hue);
    col=mix(col,col*dye*1.5,.24);
    alpha*=depth*(.5+.32*wave);
  }else{
    vec3 ice=vec3(.72,.89,1.);
    vec3 gold=vec3(1.,.425,.045);
    col=mix(dye,vec3(1.,.98,.83),hue*hue*.94);
    if(type==2.){
      if(hue<.21) col=vec3(.12,1.,.65);
      if(hue>.84) col=vec3(1.,.28,.035);
      alpha*=depth*flicker;
    }else if(type==3.){
      col=mix(mix(dye,gold,.74),vec3(1.,.935,.68),hue*.65);
      alpha*=mix(.07,1.,smoothstep(-.7,.21,z/(.04+v*.36)))*(.68+.35*wave);
      float sweep=sin(v*61.-clock*2.5);
      size*=1.+.22*sweep;
    }else if(type==4.){
      col=mix(ice,dye,hue);
      alpha*=flicker;
    }else if(type==5.){
      col=mix(dye,gold,.74);
      alpha*=depth*flicker;
    }else if(type==6.){
      col=mix(dye,vec3(1.),.55);
      alpha*=depth*pow(wave,4.);
      size*=.68+.64*wave;
    }else{
      col=mix(ice,dye,hue);
      alpha*=flicker*(.22+.75*abs(sin(phase+clock*.41)));
    }
  }
  float px=size*zoom*p;
  gl_PointSize=max(1.,px);
  tint=vec4(col,min(1.,alpha*min(px,1.))*(1.-flight*.85));
  kind=type;
}`;
const fragmentShader = `
precision mediump float;
varying vec4 tint;
varying float kind;
void main(){
  vec2 q=abs(gl_PointCoord-.5)*2.;
  float d=dot(q,q);
  if(d>1.) discard;
  float b=1.-d;
  if(kind<.5) b=b*b;
  else if(kind==5.) b=b*b*b*b*.55+exp(-20.*d)*.45;
  else if(kind==6.) b=pow(max(0.,1.-min(q.x,q.y)*19.),3.)*b*b;
  else b=smoothstep(0.,.96,b);
  gl_FragColor=vec4(tint.rgb,tint.a*b);
}`;
const particleGeometry = generateTree();
function createTree(canvas) {
  const { data, shadows } = particleGeometry;
  let gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
  });
  const debug = gl?.getExtension('WEBGL_debug_renderer_info');
  if (
    !gl ||
    (debug &&
      /SwiftShader|llvmpipe|Software Rasterizer/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)))
  ) {
    document.body.classList.add('software');
    if (gl) {
      const target = canvas.cloneNode(false);
      canvas.replaceWith(target);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas = target;
    }
    return canvasTree(canvas, data, shadows);
  }
  let uniforms;
  function init() {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexShader],
      [gl.FRAGMENT_SHADER, fragmentShader],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    uniforms = {};
    for (const key of ['screen', 'center', 'spin', 'height', 'clock', 'dye', 'zoom', 'intro'])
      uniforms[key] = gl.getUniformLocation(program, key);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [k, offset] of [
      ['point', 0],
      ['style', 16],
    ]) {
      const a = gl.getAttribLocation(program, k);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 32, offset);
    }
    gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
  }
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', init);
  init();
  return (L, t, angle, dye, entrance) => {
    const u = uniforms;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.screen, L.w, L.h);
    gl.uniform2f(u.center, L.x, L.y);
    gl.uniform2f(u.spin, Math.cos(angle), Math.sin(angle));
    gl.uniform1f(u.height, L.size);
    gl.uniform1f(u.clock, t);
    gl.uniform1f(u.zoom, L.ratio * Math.pow(L.size / 625, 0.7));
    gl.uniform1f(u.intro, entrance);
    gl.uniform3fv(u.dye, dye);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS, 0, shadows);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS, shadows, data.length / 8 - shadows);
  };
}
// 无 WebGL 时，直接在像素缓冲区累加预乘色。松枝和柔光使用较低分辨率，细粒子单独渲染。
function canvasTree(canvas, data, shadows) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true }),
    haze = document.createElement('canvas'),
    soft = haze.getContext('2d');
  let sharp, blur, scale, previousSize, previousRatio, previousW, previousH;
  const groups = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < data.length; i += 8) {
    const k = data[i + 4];
    if (k === 0 && i % 32 !== 0) continue;
    if (k === 1 && data[i + 7] + data[i + 6] * 0.8 + data[i + 3] * 0.16 < 1.27) continue;
    groups[k].push(i);
  }
  const indices = groups.map((g) => new Int32Array(g));
  const halo = new Float32Array(256);
  for (let j = 0; j < 256; j++) halo[j] = 0.55 * (1 - j / 255) ** 4 + 0.45 * Math.exp((-20 * j) / 255);
  function render(layer, kind, ox, oy, h, zoom, cos, sin, t, dye, entry) {
    const pixels = layer.data,
      W = layer.width,
      H = layer.height;
    const dr = dye[0],
      dg = dye[1],
      db = dye[2],
      gr = 0.26 * dr + 0.74,
      gg = 0.26 * dg + 0.3145,
      gb = 0.26 * db + 0.0333;
    const ids = indices[kind];
    for (let j = 0; j < ids.length; j++) {
      const i = ids[j],
        seed = data[i + 5],
        u = data[i + 7],
        phase = seed * 117;
      let x = data[i] * cos - data[i + 2] * sin,
        v = data[i + 1],
        z = data[i] * sin + data[i + 2] * cos;
      const p = 1 / (1 - z * 0.335);
      let a = data[i + 6],
        s = data[i + 3] * zoom * p;
      if (entry < 1.4) {
        const f = 1 - smooth(entry + v * 0.43 - 0.32 * seed);
        const spinOut = 20 * seed + f * 1.4;
        x = x * (1 + f * 0.9) + Math.sin(spinOut) * f * (0.25 + seed * 0.62);
        v += f * (0.45 * Math.cos(spinOut) + v - 0.42);
        a *= 1 - f * 0.85;
      }
      const depth = 0.14 + 0.86 * smooth((z / (0.05 + Math.abs(v) * 0.34) + 0.8) / 1.36);
      const wave = 0.5 + 0.5 * Math.sin(t * (1.31 + 2.1 * seed) + phase),
        flicker = 0.45 + 0.61 * wave;
      let r, g, b;
      switch (kind) {
        case 0:
          r = 0.001 + u * 0.001;
          g = 0.021 + 0.075 * u;
          b = 0.052 + 0.036 * u;
          a *= 0.45 + 0.55 * depth;
          s *= 1.87;
          break;
        case 1: {
          const m = u * u * u;
          r = (0.001 + 0.038 * m) * (0.76 + 0.36 * dr);
          g = (0.23 + 0.63 * m) * (0.76 + 0.36 * dg);
          b = (0.086 + 0.261 * m) * (0.76 + 0.36 * db);
          a *= depth * (0.5 + 0.32 * wave) * 1.42;
          break;
        }
        case 2: {
          const m = u * u * 0.94;
          r = dr + (1 - dr) * m;
          g = dg + (0.98 - dg) * m;
          b = db + (0.83 - db) * m;
          if (u < 0.21) {
            r = 0.12;
            g = 1;
            b = 0.65;
          }
          if (u > 0.84) {
            r = 1;
            g = 0.28;
            b = 0.035;
          }
          a *= depth * flicker;
          break;
        }
        case 3:
          r = gr + (1 - gr) * u * 0.65;
          g = gg + (0.935 - gg) * u * 0.65;
          b = gb + (0.68 - gb) * u * 0.65;
          a *= (0.07 + 0.93 * smooth((z / (0.04 + v * 0.36) + 0.7) / 0.91)) * (0.68 + 0.35 * wave);
          s *= 1 + 0.22 * Math.sin(v * 61 - t * 2.5);
          break;
        case 4:
          v += 0.017 * Math.sin(t * 0.73 + seed * 80);
          x += 0.015 * Math.cos(t * 0.9 + u * 90);
          r = 0.72 + (dr - 0.72) * u;
          g = 0.89 + (dg - 0.89) * u;
          b = 1 + (db - 1) * u;
          a *= flicker;
          break;
        case 5:
          r = gr;
          g = gg;
          b = gb;
          a *= depth * flicker;
          break;
        case 6:
          r = 0.55 + 0.45 * dr;
          g = 0.55 + 0.45 * dg;
          b = 0.55 + 0.45 * db;
          a *= depth * wave * wave * wave * wave;
          s *= 0.68 + 0.64 * wave;
          break;
        default:
          r = 0.72 + (dr - 0.72) * u;
          g = 0.89 + (dg - 0.89) * u;
          b = 1 + (db - 1) * u;
          a *= flicker * (0.22 + 0.75 * Math.abs(Math.sin(phase + t * 0.41)));
          break;
      }
      a = Math.min(1, a * Math.min(1, s));
      if (a < 0.014) continue;
      const X = ox + h * x * p - 0.5,
        Y = oy + h * (kind === 7 ? v + z * 0.104 : 0.48 + (v - 0.48) * p) - 0.5;
      const radius = Math.max(0.55, s * 0.5),
        inv = 1 / radius;
      const left = Math.max(0, Math.ceil(X - radius)),
        right = Math.min(W - 1, Math.floor(X + radius));
      const top = Math.max(0, Math.ceil(Y - radius)),
        bottom = Math.min(H - 1, Math.floor(Y + radius));
      for (let y = top; y <= bottom; y++) {
        const dy = Math.abs((y - Y) * inv),
          dy2 = dy * dy;
        let q = (y * W + left) * 4;
        for (let x = left; x <= right; x++, q += 4) {
          const dx = Math.abs((x - X) * inv),
            d = dx * dx + dy2;
          if (d >= 1) continue;
          let w = 1 - d;
          if (kind === 0) {
            const opacity = w * w * a,
              keep = 1 - opacity,
              f = 255 * opacity;
            pixels[q] = pixels[q] * keep + r * f;
            pixels[q + 1] = pixels[q + 1] * keep + g * f;
            pixels[q + 2] = pixels[q + 2] * keep + b * f;
            pixels[q + 3] = pixels[q + 3] * keep + opacity * f;
            continue;
          }
          if (kind === 5) w = halo[(255 * d) | 0];
          else if (kind === 6) {
            const m = 1 - Math.min(dx, dy) * 19;
            if (m <= 0) continue;
            w *= w * m * m * m;
          } else {
            w = Math.min(1, w / 0.96);
            w = w * w * (3 - 2 * w);
          }
          const intensity = w * a * 255;
          pixels[q] += r * intensity;
          pixels[q + 1] += g * intensity;
          pixels[q + 2] += b * intensity;
          pixels[q + 3] += intensity * (1 - pixels[q + 3] / 255);
        }
      }
    }
  }
  function flatten(layer) {
    const arr = layer.data;
    for (let q = 3; q < arr.length; q += 4) {
      if (!arr[q] || arr[q] === 255) continue;
      const a = Math.max(arr[q - 3], arr[q - 2], arr[q - 1], arr[q]),
        k = 255 / a;
      arr[q - 3] *= k;
      arr[q - 2] *= k;
      arr[q - 1] *= k;
      arr[q] = a;
    }
  }
  return (L, t, angle, dye, entry) => {
    const S = L.size;
    if (previousSize !== S || previousRatio !== L.ratio || previousW !== L.w || previousH !== L.h) {
      previousW = L.w;
      previousH = L.h;
      previousSize = S;
      previousRatio = L.ratio;
      scale = Math.min(L.ratio, 720 / S);
      const W = Math.ceil((S * scale * 1.52) / 4) * 4,
        H = Math.ceil((S * scale * 1.34) / 4) * 4;
      haze.width = W / 4;
      haze.height = H / 4;
      sharp = ctx.createImageData(W, H);
      blur = soft.createImageData(W / 4, H / 4);
      canvas.width = Math.round(L.w * scale);
      canvas.height = Math.round(L.h * scale);
    }
    if (canvas.width !== Math.round(L.w * scale)) canvas.width = Math.round(L.w * scale);
    if (canvas.height !== Math.round(L.h * scale)) canvas.height = Math.round(L.h * scale);
    sharp.data.fill(0);
    blur.data.fill(0);
    const h = S * scale,
      zoom = scale * Math.pow(S / 625, 0.7),
      cos = Math.cos(angle),
      sin = Math.sin(angle);
    const x = sharp.width * 0.5,
      y = sharp.height * 0.5 - h * 0.5;
    for (const k of [0, 5]) render(blur, k, x / 4, y / 4, h / 4, zoom / 4, cos, sin, t, dye, entry);
    for (const k of [1, 2, 3, 4, 6, 7]) render(sharp, k, x, y, h, zoom, cos, sin, t, dye, entry);
    flatten(blur);
    flatten(sharp);
    const px = Math.round(L.x * scale - x),
      py = Math.round(L.y * scale - y);
    soft.putImageData(blur, 0, 0);
    ctx.putImageData(sharp, px, py);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(haze, px, py, sharp.width, sharp.height);
  };
}
