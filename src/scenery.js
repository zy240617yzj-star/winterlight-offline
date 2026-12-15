function createSky(background, front) {
  const rand = randomSource(45);
  const flakes = Array.from({ length: 740 }, () => ({
    x: rand(),
    y: rand(),
    z: rand() ** 2,
    drift: rand(),
    phase: rand() * TAU,
    light: rand(),
  }));
  const ctx = front.getContext('2d'),
    sky = background.getContext('2d');
  const sprite = (color, soft) => {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d'),
      a = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    a.addColorStop(0, color + 'ff');
    a.addColorStop(0.14, color + (soft ? 'a0' : 'f2'));
    a.addColorStop(0.38, color + (soft ? '42' : '81'));
    a.addColorStop(0.65, color + (soft ? '10' : '1a'));
    a.addColorStop(1, color + '00');
    g.fillStyle = a;
    g.fillRect(0, 0, 96, 96);
    return c;
  };
  const snow = sprite('#e1f3ff', false),
    gold = sprite('#ffb534', true),
    flare = sprite('#fff6d2', true);
  function light(x, y, r, alpha, image = snow, ry = r) {
    ctx.globalAlpha = clamp(alpha);
    ctx.drawImage(image, x - r, y - ry, r * 2, ry * 2);
  }
  let last = -10;
  function aurora(t, hue) {
    if (t >= last && t - last < 1 / 18) return;
    last = t;
    const w = background.width,
      h = background.height;
    sky.clearRect(0, 0, w, h);
    for (let i = 0; i < w; i += 2) {
      const x = i / w;
      const f = Math.sin(8 * x + 0.7 * Math.sin(0.32 * t)) * 0.33 + Math.sin(18 * x - 0.12 * t) * 0.19;
      const y =
        (0.38 + 0.098 * Math.sin(5 * x - 0.82) + f * 0.073 + 0.019 * Math.cos(x * 16 + t * 0.26)) * h;
      const v = (0.135 + 0.05 * Math.sin(12 * x + 0.31 * t) + 0.04 * randNoise(x, t)) * h;
      sky.globalAlpha = clamp(0.5 + 0.29 * Math.cos(11 * x + 0.35 * t) + f * 0.33 + randNoise(x, t) * 0.12);
      const a = sky.createLinearGradient(0, y - v, 0, y + v * 0.25);
      a.addColorStop(0, 'rgba(50,100,243,0)');
      a.addColorStop(0.59, `rgba(${Math.round(hue[0] * 70)},125,235,.11)`);
      a.addColorStop(0.77, 'rgba(43,219,218,.22)');
      a.addColorStop(0.89, 'rgba(54,240,228,.11)');
      a.addColorStop(1, 'rgba(0,165,195,0)');
      sky.fillStyle = a;
      sky.fillRect(i, 0, 2, h);
    }
  }
  function randNoise(x, t) {
    return (
      0.56 * Math.sin(293 * x + t * 0.44) +
      0.3 * Math.cos(88 * x + t * 0.55) +
      0.14 * Math.sin(490 * x - t * 0.25)
    );
  }
  function star(x, y, r, t, opacity) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = 0.9 + 0.09 * Math.sin(2.5 * t);
    ctx.globalCompositeOperation = 'lighter';
    light(0, 0, r * 4.6, 0.48 * opacity * pulse, gold);
    light(0, 0, r * 2.05, 0.9 * opacity * pulse, gold);
    light(0, 0, r * 5, 0.6 * opacity, flare, r * 0.083);
    light(0, 0, r * 0.068, 0.75 * opacity, flare, r * 2.9);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = opacity;
    ctx.rotate(Math.sin(t * 0.88) * 0.026);
    const points = Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5 - Math.PI / 2,
        d = i % 2 ? r * 0.437 : r;
      return [d * Math.cos(a), d * Math.sin(a)];
    });
    const colors = [
      '#ffe088',
      '#ffb735',
      '#fff8c8',
      '#ec9826',
      '#ffcf56',
      '#fff6b7',
      '#ffb32a',
      '#fff1a5',
      '#fffddf',
      '#ffce5b',
    ];
    for (let i = 0; i < 10; i++) {
      const p = points[i],
        q = points[(i + 1) % 10];
      const g = ctx.createLinearGradient(0, 0, ...(i % 2 ? q : p));
      g.addColorStop(0, i % 2 ? '#fffcce' : '#fff5b7');
      g.addColorStop(0.62, colors[i]);
      g.addColorStop(1, '#fffad6');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(...p);
      ctx.lineTo(...q);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 0.52;
      ctx.strokeStyle = colors[i];
      ctx.stroke();
    }
    ctx.beginPath();
    points.forEach(([u, v]) => ctx.lineTo(u, v));
    ctx.closePath();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#fff9cc';
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    light(-0.18 * r, -0.22 * r, 0.79 * r, 0.84 * opacity * pulse, flare);
    for (let i = 0; i < 40; i++) {
      const a = i * 2.399 + t * 0.12,
        d = r * (0.69 + (i % 9) * 0.245 + 0.16 * Math.cos(i + t * 1.5));
      light(
        Math.cos(a) * d,
        Math.sin(a) * d,
        (i % 4) * 0.68 + 1,
        0.53 * opacity * (1 + Math.cos(a * 11 + t * 2)),
        flare,
      );
    }
    ctx.restore();
  }
  return (L, t, dye, appear) => {
    aurora(t, dye);
    const { x, y, size: s, w, h, ratio } = L;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const ground = y + s * 1.032;
    light(x, ground, s * 0.54, 0.28 * appear, gold, 0.076 * s);
    light(x, ground + 0.012 * s, s * 0.435, 0.31 * appear, flare, 0.014 * s);
    for (let j = 0; j < 160; j++) {
      const u = flakes[j],
        d = u.y ** 2;
      const a = (0.4 + 0.6 * Math.sin(t * 1.8 + u.phase)) * (1 - d);
      light(
        x + (u.x - 0.5) * s * (0.13 + 0.58 * (1 - d)),
        ground + (0.02 + 0.154 * d) * s,
        (0.02 + u.z * 0.075) * s,
        0.21 * appear * a,
        gold,
        u.z * 1.87 + 0.4,
      );
    }
    const scale = clamp((w * h) / 1300000, 0.28, 1.65);
    for (let i = 0; i < Math.min(740, Math.ceil(620 * scale)); i++) {
      const q = flakes[i],
        vx = 0.55 + q.z * 1.45;
      const u =
        ((q.x + t * (q.drift - 0.4) * 0.006 * vx + 1.12) % 1) * w + Math.sin(t * 0.5 + q.phase) * 12;
      const v = ((q.y + t * 0.023 * vx + 0.006 * Math.cos(q.phase + t * 0.7)) % 1) * (h + 40) - 20;
      let r = 0.77 + q.z * 3.25,
        opacity = (0.43 + 0.55 * q.light) * (0.74 + 0.26 * Math.sin(q.phase + t * 1.31));
      if (q.z > 0.938) {
        r *= 2.3 + (q.z - 0.938) * 30;
        opacity *= 0.38;
      }
      if (q.z < 0.77 && Math.abs(u - x) < (v - y) * 0.35) opacity *= 0.42;
      light(u, v, r, opacity);
      if (q.z > 0.83 && q.light < 0.19) light(u, v, r * 3, opacity * 0.36);
    }
    star(x, y - 0.018 * s, clamp(s * 0.058, 17, 56), t, smooth(appear * 1.6));
    ctx.globalAlpha = 1;
  };
}

// 字体仅在离屏画布中提供轮廓。可见画布逐点绘制有各自出发位置、速度和光强的粒子。
function createWish(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: document.body.classList.contains('software') }),
    rand = randomSource(725),
    points = [];
  let generated = false;
  function sample() {
    if (generated) return;
    generated = true;
    const mask = document.createElement('canvas');
    mask.width = 1240;
    mask.height = 490;
    const g = mask.getContext('2d', { willReadFrequently: true });
    g.font = '265px Letter, cursive';
    for (const [word, row, offset] of [
      ['Merry', 0, 0],
      ['Christmas', 1, 5],
    ]) {
      g.clearRect(0, 0, 1240, 490);
      const width = g.measureText(word).width;
      const x0 = 620 - width / 2;
      const bounds = Array.from(word, (_, i) => g.measureText(word.slice(0, i + 1)).width);
      g.fillText(word, x0, 324);
      const pixels = g.getImageData(0, 0, 1240, 490).data;
      for (let y = 10; y < 485; y += 4.5)
        for (let x = 8; x < 1230; x += 4.5) {
          const xx = Math.floor(x + rand() * 3.93),
            yy = Math.floor(y + rand() * 3.93);
          if (pixels[4 * (yy * 1240 + xx) + 3] < 74) continue;
          const index = bounds.findIndex((bound) => xx < x0 + bound);
          const letter = (index < 0 ? word.length - 1 : index) + offset;
          const d = rand() < 0.115 ? 55 : 1.35;
          points.push({
            x: (xx - 620 + (rand() - 0.5) * d) / 1130,
            y: (yy - 250 + (rand() - 0.5) * d + row * 246 - 128) / 1130,
            start: letter * 0.33 + row * 0.32 + rand() * 0.52,
            phase: rand() * TAU,
            r: rand(),
            dust: d > 3,
            glint: rand() < 0.012,
          });
        }
    }
  }
  document.fonts.load('265px Letter').then(sample, sample);
  const sprites = ['#ffdb99', '#fffbee', '#ffb544'].map((color) => {
    const s = document.createElement('canvas');
    s.width = s.height = 32;
    const c = s.getContext('2d'),
      a = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    a.addColorStop(0, color);
    a.addColorStop(0.34, color + 'f5');
    a.addColorStop(0.62, color + '5a');
    a.addColorStop(1, color + '00');
    c.fillStyle = a;
    c.fillRect(0, 0, 32, 32);
    return s;
  });
  // 已归位的光点缓存到局部画布。字缘浮尘和随机闪光仍按帧更新。
  const settled = document.createElement('canvas'),
    cache = settled.getContext('2d');
  let lastTime = -1,
    key = '';
  return (L, t) => {
    const W = L.messageWidth,
      angle = -0.098;
    const current = [L.w, L.h, L.ratio].join('/');
    if (t < lastTime || key !== current) {
      key = current;
      settled.width = Math.ceil(W * 1.16 * L.ratio);
      settled.height = Math.ceil(W * 0.8 * L.ratio);
      cache.setTransform(L.ratio, 0, 0, L.ratio, settled.width / 2, settled.height / 2);
      cache.rotate(angle);
      cache.globalCompositeOperation = 'lighter';
      for (const p of points) p.rest = false;
    }
    lastTime = t;
    ctx.setTransform(L.ratio, 0, 0, L.ratio, 0, 0);
    ctx.clearRect(0, 0, L.w, L.h);
    if (t < 6.5 || !points.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(L.messageX, L.messageY);
    ctx.rotate(angle);
    const z = clamp(W / 356, 0.48, 1.5);
    for (const p of points) {
      const f = (t - 6.5 - p.start) / 1.67;
      if (f <= 0 || p.rest) continue;
      p.rest = f >= 1 && !p.glint && !p.dust && p.phase < 5.92;
      const brush = p.rest ? cache : ctx;
      const a = (1 - clamp(f)) ** 2,
        v = p.phase + 1.75 * a,
        sparkle = Math.sin(t * 2.1 + p.phase * 8);
      const x = W * (p.x + Math.cos(v) * a * (0.41 + 0.63 * p.r)) + 0.48 * Math.sin(t * 1.72 + p.phase);
      const y = W * (p.y + Math.sin(v) * a * 0.47) + 0.41 * sparkle;
      const r = (1.02 + p.r * 0.78) * z;
      const alpha = clamp(f * 3.5) * (0.76 + 0.21 * sparkle) * (p.dust ? 0.54 : 1);
      brush.globalAlpha = alpha;
      brush.drawImage(sprites[p.r < 0.39 ? 1 : 0], x - r, y - r, 2 * r, 2 * r);
      if (p.r > 0.62) {
        brush.globalAlpha = alpha * 0.12;
        brush.drawImage(sprites[2], x - r * 4, y - r * 4, r * 8, r * 8);
      }
      if (p.glint && sparkle > 0.4) {
        brush.globalAlpha = alpha * (sparkle - 0.4) * 1.56;
        brush.drawImage(sprites[0], x - r * 8, y - r * 0.66, r * 16, 1.32 * r);
        brush.drawImage(sprites[0], x - 0.66 * r, y - 7 * r, 1.32 * r, 14 * r);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(
      settled,
      Math.round(L.messageX * L.ratio - settled.width / 2),
      Math.round(L.messageY * L.ratio - settled.height / 2),
    );
  };
}
