// 取树上的真实三维光点作种子。相册展开时留住它们的速度、色彩与景深。
function createJewels(canvas) {
  const g = canvas.getContext('2d'),
    rng = randomSource(614);
  const palette = ['#ff245a', '#ffba23', '#0bf9ab', '#1ccdff', '#ff4697', '#ac72ff', '#fff4a4', '#ffeece'];
  const lamps = palette.map((color, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const p = c.getContext('2d'),
      a = p.createRadialGradient(48, 48, 0, 48, 48, 48);
    a.addColorStop(0, '#ffffff');
    a.addColorStop(0.043, '#fffdee');
    a.addColorStop(0.099, color);
    a.addColorStop(0.132, color + 'db');
    a.addColorStop(0.205, color + '75');
    a.addColorStop(0.413, color + '29');
    a.addColorStop(0.73, color + '0d');
    a.addColorStop(1, color + '00');
    p.fillStyle = a;
    p.fillRect(0, 0, 96, 96);
    return c;
  });
  function bulb(x, y, r, idx, q) {
    const d = r * 5;
    g.globalAlpha = clamp(q);
    g.drawImage(lamps[idx], x - d, y - d, d * 2, d * 2);
  }
  function glint(x, y, r, strength) {
    g.globalAlpha = clamp(strength);
    g.drawImage(lamps[7], x - r * 1.45, y - 2.2, r * 2.9, 4.4);
    g.drawImage(lamps[6], x - 1.9, y - r, 3.8, r * 2);
  }
  const glitter = [];
  const { data } = particleGeometry;
  // 第二条红宝石螺旋和第三条冰蓝细光带沿着树冠编织，在枝叶背面衰减。
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2250; i++) {
      const v = Math.pow(rng(), 0.82);
      const a = TAU * (v * 4.62 - 0.08) + [1.64, 2.4][j] + 0.19 * Math.sin(v * 34);
      const jitter = rng() + rng() - 1;
      const r = 0.019 + v * (0.408 + j * 0.007) + jitter * 0.016;
      const y =
        v * 0.944 +
        0.013 +
        Math.sin(a) * (0.012 + 0.016 * v) +
        0.007 * Math.cos(v * 73) +
        0.016 * (rng() + rng() - 1);
      glitter.push({
        x: r * Math.cos(a),
        z: r * Math.sin(a),
        y,
        phase: rng() * 31.4,
        c: j === 0 ? (rng() > 0.23 ? 0 : 4) : rng() > 0.42 ? 3 : 2,
        size: (j === 0 ? 1.6 : 1.05) + rng() ** 5 * 2.68,
        mist: i % 29 === 0,
        secondary: j === 1,
      });
    }
  for (let i = 0; i < 388; i++) {
    const v = Math.sqrt(rng()) * 0.917 + 0.061;
    const r = (0.016 + v * 0.401) * (0.75 + rng() * 0.27),
      a = TAU * rng();
    glitter.push({
      x: r * Math.cos(a),
      y: v,
      z: r * Math.sin(a),
      phase: rng() * 19,
      c: [0, 0, 1, 2, 2, 3, 4, 5, 6, 7][Math.floor(rng() * 10)],
      size: 2.55 + 4.1 * rng(),
      mist: true,
      secondary: false,
    });
  }
  const sparks = [];
  for (let i = 0; i < 6900; i++) {
    let k;
    do {
      k = Math.floor((rng() * data.length) / 8) * 8;
    } while (data[k + 4] !== 2 && data[k + 4] !== 3);
    const c = data[k + 4] === 3 ? (rng() > 0.5 ? 1 : 6) : [0, 1, 2, 2, 3, 4, 5, 7][Math.floor(rng() * 8)];
    sparks.push({
      x: data[k],
      v: data[k + 1],
      z: data[k + 2],
      c,
      f: rng(),
      a: rng() * TAU,
      d: rng(),
      s: 0.45 + rng() ** 3 * 1.7,
      phase: rng() * 11,
      j: rng(),
    });
  }
  return function (L, time, angle, spread, zoom, photos, appear) {
    const { w, h, size: S, x: cx, y: cy, ratio } = L;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    if (appear <= 0) return;
    const C = Math.cos(angle),
      A = Math.sin(angle),
      unit = Math.pow(S / 560, 0.7);
    // 彩灯使用独立的局部光晕，饱和色只落在点光源附近。
    if (spread < 0.85) {
      const lightness = (1 - smooth(spread * 1.3)) * appear;
      g.globalCompositeOperation = 'lighter';
      for (const pt of glitter) {
        let x = pt.x * C - pt.z * A,
          z = pt.z * C + pt.x * A;
        const d = smooth((z / (pt.y * 0.39 + 0.013) + 0.32) * 1.52);
        if (d < 0.005) continue;
        const p = 1 / (1 - 0.335 * z);
        const wave = 0.52 + 0.48 * Math.sin(pt.phase + time * (2.2 + pt.size * 0.16));
        const sweep = 0.5 + 0.5 * Math.sin(pt.y * 50 - time * 3.6);
        const bright = lightness * d * (0.74 + 0.26 * wave) * (pt.secondary ? 0.82 : 1);
        const radius = pt.size * p * unit * (0.83 + 0.26 * wave + 0.15 * sweep);
        const rx = cx + x * p * S * (1 + spread * 0.76),
          ry = cy + S * (0.48 + (pt.y - 0.48) * p * (1 + spread * 0.68));
        if (pt.mist) {
          bulb(rx, ry, radius, pt.c, bright);
          if (pt.size > 5.75 && wave > 0.6) glint(rx, ry, 34 * unit, bright * (wave - 0.6) * 2.25);
        } else {
          g.globalAlpha = bright;
          g.fillStyle = palette[pt.c];
          g.fillRect(rx - radius * 0.47, ry - radius * 0.47, radius * 0.94, radius * 0.94);
        }
      }
    }
    if (spread > 0.001 && photos.length) {
      g.globalCompositeOperation = 'lighter';
      const lift = Math.sin(spread * Math.PI),
        alpha = smooth(spread * 3.1);
      const coreY = cy + S * 0.51;

      bulb(cx, coreY, 0.13 * S, 6, lift ** 4);
      bulb(cx, coreY, 0.21 * S, 0, 0.42 * lift ** 3);
      // 光点的弧形轨迹由同一进度驱动。握拳时它们沿轨迹反向回到松枝。
      for (let i = 0; i < sparks.length; i++) {
        const pt = sparks[i],
          pic = photos[i % photos.length],
          f = pt.f;
        const phase = pt.phase,
          timeA = pt.a + time * (0.18 + 0.22 * pt.d) * (i % 2 ? 1 : -1);
        const wave = 0.64 + 0.36 * Math.sin(phase * 9 + time * (2.4 + f * 2.5));
        const size = pt.s * unit * (1 + 0.26 * wave);
        const p = 1 / (1 - 0.335 * (pt.z * C + pt.x * A));
        const startX = cx + (pt.x * C - pt.z * A) * p * S,
          startY = cy + S * (0.48 + (pt.v - 0.48) * p);
        const depth = 0.68 + 0.32 * Math.sin(timeA);
        let tx,
          ty,
          b = 0.54;
        if (i % 8 === 0) {
          tx = w * (0.5 + Math.cos(timeA) * (0.14 + pt.j * 0.55));
          ty = h * (0.5 + Math.sin(timeA) * (0.11 + pt.d * 0.61));
          b = 0.63;
        } else if (i % 8 === 1) {
          const r = Math.min(w, h) * (0.12 + 0.66 * f);
          tx = w * 0.5 + r * 1.55 * Math.cos(timeA);
          ty = h * 0.49 + r * Math.sin(timeA);
          b = 0.42;
        } else {
          const off = pt.j < 0.32 ? 0.28 * pt.d : 0.066 * pt.d;
          const r =
            0.65 + off + 0.068 * Math.sin(timeA * 3 + time * 0.82 + pic.noise) + 0.05 * Math.sin(phase);
          tx = pic.fx + pic.fw * r * 1.18 * Math.cos(timeA);
          ty = pic.fy + pic.fh * r * 0.986 * Math.sin(timeA);
          b = (0.48 + 0.42 * depth) * (0.97 - 0.85 * zoom * (1 - pic.weight));
        }
        const mix = smooth(clamp((spread - 0.115 * f) * 1.145));
        const thrust = lift * (0.05 + pt.j ** 1.6 * 0.45) * S;
        const midA = pt.a + lift * 1.13;
        const x = startX + (tx - startX) * mix + Math.cos(midA) * thrust;
        const y = startY + (ty - startY) * mix + Math.sin(midA) * thrust - lift * (0.18 - pt.d * 0.26) * S;
        if (x < -40 || x > w + 40 || y < -40 || y > h + 40) continue;
        const power = alpha * b * (0.57 + 0.58 * wave);
        if (i % 17 === 0) {
          bulb(x, y, size * 2.42, pt.c, power * 1.34);
          if (i % 51 === 0 && wave > 0.8) glint(x, y, 21 * unit, power);
        } else {
          g.fillStyle = palette[pt.c];
          g.globalAlpha = clamp(power);
          g.fillRect(x, y, size, size);
        }
        if (lift > 0.3 && i % 5 === 0) {
          const dx = (x - cx) * 0.019,
            dy = (y - coreY) * 0.019;
          for (let j = 1; j <= 5; j++) {
            g.globalAlpha = 0.29 * power * lift * (1 - j / 6);
            g.fillRect(x - dx * j, y - dy * j, size, size);
          }
        }
      }
      // 聚焦时，靠近镜头的一圈星尘围绕主照片旋转。
      if (zoom > 0.01) {
        for (let i = 0; i < 1280; i++) {
          const pt = sparks[i],
            a = pt.a + time * 0.22;
          const r = 1 + pt.j ** 3 * 0.32 + 0.06 * Math.sin(a * 5 + time);
          const x = w * 0.5 + Math.cos(a) * r * Math.min(0.421 * w, 0.527 * h),
            y = h * 0.472 + Math.sin(a) * r * Math.min(0.53 * w, 0.367 * h);
          g.fillStyle = palette[pt.c];
          g.globalAlpha = zoom * (0.24 + 0.68 * pt.f);
          g.fillRect(x, y, pt.s * unit, pt.s * unit);
          if (i % 24 === 0) bulb(x, y, pt.s * 2.24, pt.c, zoom * 0.93);
        }
      }
    }
    g.globalAlpha = 1;
  };
}
