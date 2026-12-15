// 金星由正反二十个三角切面上的光点构成。全部轨迹由绝对时间决定，回放与录制保持一致。
function createIntro(canvas) {
  const g = canvas.getContext('2d');
  const rand = randomSource(314159),
    jitter = () => rand() + rand() + rand() - 1.5;
  const sin = Math.sin,
    cos = Math.cos;
  const start = 1.45,
    step = 0.9,
    impact = start + step * 3;
  const colors = ['#ff9c28', '#ffcd4a', '#ffe791', '#fffbea', '#fffaff', '#ffc0a6', '#bdeaff', '#fe9fca'];
  const color = (q) =>
    q < 0.22
      ? 0
      : q < 0.44
        ? 1
        : q < 0.66
          ? 2
          : q < 0.8
            ? 3
            : q < 0.86
              ? 4
              : q < 0.95
                ? 5
                : q < 0.98
                  ? 6
                  : 7;
  const glow = colors.map((rgb) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d'),
      grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    [
      [0, 'ff'],
      [0.065, 'd8'],
      [0.18, '8c'],
      [0.39, '3d'],
      [0.7, '0d'],
      [1, '00'],
    ].forEach(([p, v]) => grad.addColorStop(p, rgb + v));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return c;
  });
  function orb(x, y, r, a, k, ry = r) {
    if (a < 0.006 || r <= 0 || ry <= 0) return;
    g.globalAlpha = Math.min(a, 1);
    g.drawImage(glow[k], x - r, y - ry, r * 2, ry * 2);
  }
  function glint(x, y, r, a, k) {
    orb(x, y, r, a * 0.49, k);
    orb(x, y, r * 0.31, a, 3);
    orb(x, y, r * 1.32, a, 3, r * 0.055);
    orb(x, y, r * 0.054, a, 3, r * 0.94);
  }
  let pen = -1;
  function dot(x, y, k, size, a) {
    if (a <= 0.02) return;
    if (k !== pen) {
      pen = k;
      g.fillStyle = colors[k];
    }
    g.globalAlpha = Math.min(a, 1);
    g.fillRect(x - size * 0.5, y - size * 0.5, size, size);
  }
  const tips = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10 - 0.25) * TAU,
      d = i & 1 ? 0.444 : 1;
    return [d * cos(a), d * sin(a)];
  });
  const faces = [],
    stars = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < 10; i++) {
      const a = tips[i],
        b = tips[(i + 1) % 10],
        e = 0.435 * side;
      const nx = e * (b[1] - a[1]),
        ny = e * (a[0] - b[0]),
        nz = a[0] * b[1] - a[1] * b[0];
      const mag = Math.hypot(nx, ny, nz);
      const face = { nx: (side * nx) / mag, ny: (side * ny) / mag, nz: (side * nz) / mag, light: 0 };
      faces.push(face);
      for (let j = 0; j < (side > 0 ? 1370 : 233); j++) {
        const edge = j < 205,
          ridge = j >= 205 && j < 354;
        const t = edge ? 1 : ridge ? rand() : Math.sqrt(rand()),
          v = ridge ? 0 : rand();
        const spread = (edge || ridge ? 0.009 : 0.003) + (rand() < 0.055 ? 0.078 : 0);
        const x = t * (a[0] + (b[0] - a[0]) * v) + spread * jitter();
        const y = t * (a[1] + (b[1] - a[1]) * v) + spread * jitter();
        const z = (1 - t) * e + jitter() * spread;
        const accent = rand(),
          size = rand() ** 3;
        const phase = TAU * rand(),
          dist = rand() ** 0.67;
        const theta = TAU * rand();
        const dir = Math.atan2(y, x) + jitter() * 0.52;
        const speed = (1.45 + rand() ** 1.8 * 7.1) * (0.55 + 0.63 * t);
        stars.push({
          x,
          y,
          z,
          face,
          edge,
          ridge,
          back: side < 0,
          k: color(accent),
          size: 0.65 + size * (edge ? 1.94 : 1.62),
          phase,
          glint: rand() < (edge ? 0.007 : 0.0012),
          bright: rand() < 0.031,
          theta,
          dist,
          delay: rand() * 0.42 + t * 0.075,
          speed: rand() * 4 + 2,
          vx: cos(dir) * speed,
          vy: sin(dir) * speed,
          life: 0.47 + rand() * 1.25,
        });
      }
    }
  }
  stars.sort((a, b) => (a.back ? 6 : a.k) - (b.back ? 6 : b.k));
  const dust = Array.from({ length: 2550 }, () => ({
    seed: rand(),
    u: rand(),
    phase: rand() * TAU,
    v: jitter(),
    v2: jitter(),
    k: color(rand()),
    size: rand() ** 4,
  }));
  const jets = Array.from({ length: 132 }, (_, j) => {
    const a = TAU * (j / 132 + rand() * 0.025);
    const speed = 2.16 + rand() ** 1.5 * 5.71;
    return {
      dx: cos(a) * speed,
      dy: sin(a) * speed,
      size: rand(),
      k: color(rand()),
      life: 0.54 + 0.75 * rand(),
      seed: rand(),
    };
  });

  // 在世界坐标中每次起落都向右前进一个固定步长，相机以稍有延迟的速度跟随。
  function leap(t) {
    const p = clamp((t - start) / step, 0, 3);
    const f = p - Math.floor(p),
      lift = 4 * f * (1 - f);
    return { p, f, lift, arc: lift * (p >= 2 ? 1.2 : 1) };
  }
  function paint(L, time) {
    const { w, h, ratio } = L;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    if (time >= 5.95 || time < 0) return;
    g.globalCompositeOperation = 'lighter';
    pen = -1;
    const t = Math.min(impact, time),
      b = Math.max(0, time - impact),
      hop = leap(t);
    const R = Math.min(0.195 * h, 0.294 * w),
      unit = clamp((R / 160) ** 0.72, 0.58, 1.76);
    const landing = 0.78 * h - 0.81 * R,
      height = landing - 0.427 * h;
    const ref = landing + 0.81 * R,
      travel = Math.min(0.55 * h, 0.61 * w);
    const cx =
      w * 0.5 +
      Math.min(0.025 * w, 0.039 * h) * (sin(hop.p * TAU - 0.65) + 0.605) * smooth((t - start) / 0.16);
    const cy = landing - (1 - smooth((t - 0.85) / 0.6)) * (landing - 0.463 * h) - height * hop.arc;
    const fade = 1 - smooth(b / 0.37),
      assembled = smooth((t - 0.1) / 0.86);
    const pressure = Math.exp(-hop.f * 23) * smooth((t - start + 0.13) / 0.1);
    const sy = 1 - 0.088 * pressure + 0.028 * hop.lift;
    const sx = 1 + 0.054 * pressure;
    // 冰面上有金色反光，跳得越高，反射越散。
    const distance = clamp((landing - cy) / height);
    const shine = (0.9 - 0.64 * distance) * fade * assembled;
    orb(cx, ref, R * (1.65 + 0.9 * distance), shine * 0.63, 0, R * 0.145);
    orb(cx, ref, R * 0.98, shine * 0.63, 2, R * 0.029);
    for (let i = 0; i < 119; i++) {
      const d = dust[i],
        a = shine * (1 - d.u) * (0.42 + 0.41 * sin(d.phase + time * 4));
      orb(
        cx + d.v * R * (0.67 - 0.47 * d.u),
        ref + R * (0.708 * d.u * d.u + 0.01 * d.v2),
        R * (0.035 + d.size * 0.084),
        a,
        d.k,
        unit * (0.62 + d.seed * 1.88),
      );
    }
    // 离开星体的光点保留各自的发射时刻，沿抛物线拖出尾迹。
    if (t > start && b < 0.75) {
      for (let i = 0; i < dust.length; i++) {
        const d = dust[i],
          age = d.u * 0.79 + b;
        if (time - age < start) continue;
        const prev = leap(time - age),
          f = age / 0.82;
        const x = cx - (hop.p - prev.p) * travel - R * (0.16 + d.seed * 0.31) + R * d.v * (0.11 + 0.32 * f);
        const y =
          landing -
          prev.arc * height +
          R * (0.08 + 0.57 * f * f + 0.16 * d.v2 * (1 + f) + 0.12 * sin(d.phase + age * 12));
        const a = (1 - smooth(f)) * (0.36 + 0.82 * d.seed);
        dot(x, y, d.k, unit * (0.77 + d.size * 2.45), a);
        if (d.size > 0.9) orb(x, y, R * (0.04 + 0.07 * d.seed), a * 0.68, 0);
      }
    }
    // 每次触地，冰面激起一圈金色涟漪与向上飞溅的星屑。
    for (let i = 0; i <= 3; i++) {
      const age = time - (start + i * step);
      if (age < 0 || age > 1) continue;
      const tx = cx - (hop.p - i) * travel,
        energy = 1 - smooth(age / 0.86);
      const rad = R * (0.23 + 1.8 * (1 - Math.exp(-4.8 * age)));
      orb(tx, ref, R * 1.28, energy * 0.8, 0, R * 0.167);
      orb(tx, ref, R * 2.45, energy, 3, R * 0.029);
      for (let j = 0; j < 529; j++) {
        const d = dust[j],
          k = d.k;
        const radius = rad * (1 + d.v * 0.039);
        let x = tx + cos(d.phase) * radius,
          y = ref + sin(d.phase) * radius * 0.1;
        if (j < 310) {
          x = tx + R * (d.v * age * 4 + d.v2 * 0.37);
          y = ref - R * (age * (d.u * 3.8 + 0.6) - age * age * 6.4) + R * 0.032 * d.v2;
          if (y > ref + R * 0.044) continue;
        }
        const a = energy * (0.3 + 0.65 * d.seed);
        dot(x, y, k, unit * (0.82 + 2.72 * d.size), a);
        if (d.size > 0.78) orb(x, y, 11 * unit, a * 0.43, k);
      }
    }
    const pivot = 0.34 * sin(t * 2.61 - 1.67) + 0.22 * sin(hop.p * TAU + 0.48);
    const pitch = 0.16 * cos(t * 2.42) + 0.084 * sin(hop.p * TAU);
    const roll = 0.078 * sin(t * 3.2) + 0.155 * sin(hop.p * TAU - 0.85) * smooth((t - start) / 0.23);
    const ca = cos(pivot),
      sa = sin(pivot),
      cb = cos(pitch),
      sb = sin(pitch),
      cr = cos(roll),
      sr = sin(roll);
    for (const face of faces) {
      const a = face.nx * ca + face.nz * sa,
        d = face.nz * ca - face.nx * sa;
      const e = face.ny * cb - d * sb,
        z = face.ny * sb + d * cb;
      const diffuse = clamp(-0.51 * a - 0.55 * e + 0.63 * z);
      face.light = (0.21 + 0.84 * Math.pow(diffuse, 1.4)) * clamp(0.26 + z * 1.23, 0.14, 1);
    }
    // 汇入中心的粒子沿五条涡线飞行，外圈分散，内圈逐步被引入星体。
    if (t < 1.35) {
      for (let j = 0; j < 1760; j++) {
        const d = dust[j],
          age = clamp(t * 0.95 - d.u * 0.44 + 0.29),
          radius = (1 - age) ** 1.52 * (2.82 + 1.1 * d.seed);
        const a = ((j % 5) * TAU) / 5 + 3.72 * age + d.v * (0.077 + 0.25 * radius * 0.3);
        const x = cx + R * (cos(a) * radius + d.v2 * 0.079);
        const y = cy + R * (0.7 * sin(a) * radius + d.v * 0.176);
        const lum = (0.28 + 0.6 * d.seed) * smooth((1 - age) * 2.25) * smooth((t + 0.15) * 3);
        dot(x, y, d.k, unit * (0.91 + d.size * 2.8), lum);
        if (d.size > 0.86) orb(x, y, unit * 14, lum * 0.49, d.k);
      }
    }
    const pulse = assembled * (0.88 + 0.11 * sin(t * 7) + 0.37 * pressure) * fade;
    orb(cx, cy, R * 2.24, pulse * 0.37, 0);
    orb(cx, cy, R * 1.08, pulse * 0.25, 1);
    orb(cx, cy, R * 2.45, pulse * 0.48, 0, R * 0.023);
    for (let i = 0; i < stars.length; i++) {
      const p = stars[i];
      if (b >= p.life) continue;
      const x = p.x * ca + p.z * sa,
        z = p.z * ca - p.x * sa;
      const y = p.y * cb - z * sb,
        depth = z * cb + p.y * sb,
        persp = 1 / (1 - depth * 0.224);
      let u = (x * cr - y * sr) * sx * persp,
        v = (y * cr + x * sr) * sy * persp;
      const wave = 0.5 + 0.5 * sin(time * p.speed + p.phase * 13);
      const remaining = 1 - smooth((t - p.delay) / 0.894);
      if (remaining > 0.0001) {
        const a = p.theta + remaining * 3.2;
        const r = remaining * (0.71 + 4.46 * p.dist);
        u += r * cos(a);
        v += r * sin(a) * 0.81;
      }
      if (b > 0) {
        const out = 1 - Math.exp(-b * 3.34);
        u += p.vx * out;
        v += p.vy * out + 2.28 * b * b;
      }
      const px = cx + R * u,
        py = cy + R * v;
      if (px < -12 || px > w + 12 || py < -12 || py > h + 12) continue;
      const importance = p.edge ? 1 : p.ridge ? 0.64 : p.face.light;
      const brightness = (p.back ? 0.28 : 1) * (0.15 + 0.9 * importance) * (0.39 + 0.61 * wave);
      const loose = 0.26 + 0.53 * p.dist;
      const life = 1 - smooth(b / p.life);
      const a =
        ((brightness * (1 - remaining) + loose * remaining) * (0.72 + 0.28 * assembled) +
          0.38 * smooth(b * 10)) *
        life;
      const scale = p.size * unit * persp * (1 + remaining * 0.27);
      const k = p.back ? 6 : p.k;
      dot(px, py, k, scale, a);
      if (p.bright) orb(px, py, scale * 7.3, a * 0.58, k);
      if (p.glint) glint(px, py, unit * (10 + wave * 22), life * wave ** 3 * (p.back ? 0.34 : 1), k);
    }
    glint(cx + R * sa * 0.435, cy - R * sb * 0.4, R * 0.88, pulse * 0.82, 0);
    if (b > 0) {
      const power = Math.exp(-b * 4.33),
        pop = (1 - Math.exp(-b * 54)) * power;
      const shock = R * (0.18 + 5.25 * (1 - Math.exp(-b * 3.22)));
      // 高速星屑沿各自射线发散，每束由独立光点组成。
      for (let j = 0; j < jets.length; j++) {
        const a = jets[j],
          life = 1 - smooth(b / a.life);
        if (life < 0.02) continue;
        const front = 1 - Math.exp(-b * 3.4);
        for (let k = 0; k < 26; k++) {
          const d = dust[(j * 26 + k) % dust.length],
            s = 1 - k / 26;
          const q = front * (0.45 + 0.55 * s);
          const x = cx + R * (a.dx * q + d.v * 0.13 * (1 - s));
          const y = cy + R * (a.dy * q + d.v2 * 0.13 * (1 - s) + 1.72 * b * b);
          const alpha = s * life * (0.53 + 0.4 * a.seed);
          dot(x, y, a.k, (1 + d.size * 2.5) * unit, alpha);
          if (!k) orb(x, y, R * (0.071 + 0.067 * a.size), alpha, a.k);
        }
      }
      for (let j = 0; j < 860; j++) {
        const d = dust[j],
          s = shock * (1 + d.v * 0.031);
        dot(cx + s * cos(d.phase), cy + s * 0.83 * sin(d.phase), d.k, (1 + d.size * 2) * unit, power);
      }
      orb(cx, cy, R * 6.2, pop * 1.26, 0);
      orb(cx, cy, R * 3.3, pop * 1.76, 2);
      orb(cx, cy, R * 1.41, pop * 3.32, 4);
      orb(cx, cy, w * 0.87, pop * 2.12, 3, R * 0.13);
      orb(cx, cy, w * 0.92, pop * 1.28, 4, R * 0.024);
      orb(cx, cy, R * 0.084, pop * 1.78, 2, R * 3.15);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
  return paint;
}
