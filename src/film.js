'use strict';
const $ = (id) => document.getElementById(id);
const L = {};
const stage = $('stage'),
  editor = $('editor');
const drawTree = createTree($('particles')),
  drawSky = createSky($('aurora'), $('light')),
  drawWish = createWish($('wish'));
const drawIntro = createIntro($('intro')),
  drawLights = createJewels($('jewels'));
const recording = new URLSearchParams(location.search).get('movie') === '1';
if (recording) document.body.classList.add('movie');
let toastTimer;
function toast(message, duration = 3200) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => ($('toast').hidden = true), duration);
}
function label(id, s) {
  $(id).title = s;
  $(id).setAttribute('aria-label', s);
}
function resize() {
  const w = stage.clientWidth,
    h = stage.clientHeight,
    ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4800000 / (w * h)));
  const portrait = w <= h;
  const size = portrait
    ? Math.min(w * 1.084, h * 0.523)
    : Math.min(h * (h <= 520 ? 0.59 : 0.665), w * 0.482);
  const x = w * (portrait ? 0.5 : 0.521);
  const y = portrait ? h * 0.847 - size * 1.067 : h * 0.486 - size * 0.5;
  const messageWidth = portrait ? Math.min(0.462 * w, 0.254 * h) : Math.min(w * 0.258, h * 0.444);
  Object.assign(L, {
    w,
    h,
    x,
    y,
    ratio,
    size,
    portrait,
    messageWidth,
    messageX: w * (portrait ? 0.737 : 0.818),
    messageY: h * (portrait ? 0.186 : 0.39),
  });
  for (const el of [$('particles'), $('jewels'), $('intro'), $('light'), $('wish')]) {
    el.width = Math.round(w * ratio);
    el.height = Math.round(h * ratio);
  }
  $('aurora').width = Math.round(w * 0.38);
  $('aurora').height = Math.round(h * 0.35);
  lastTyped = -1;
  layout();
}
// 逐字打印，在紧凑窗口中只滚动已输入的行。
const deskCode = [
  '// A little Christmas magic',
  'const tree = new ParticleTree({',
  '  lights: 32000,',
  "  color: 'aurora',",
  '  memories: photos',
  '});',
  '',
  'tree.addSnow();',
  'tree.lightUp();',
  '',
  'tree.makeAWish();',
];
const mobileCode = [
  '// Winter magic',
  'const tree = new Pine({',
  '  lights: 32000,',
  "  color: 'gold',",
  '  memories: photos',
  '});',
  '',
  'tree.addSnow();',
  'tree.lightUp();',
  '',
  'tree.makeAWish();',
];
let lastTyped = -1;
const lineNodes = deskCode.map((_, i) => {
  const line = document.createElement('div');
  line.dataset.line = i + 1;
  $('lines').append(line);
  return line;
});
function typeCode(t) {
  const lines = L.portrait ? mobileCode : deskCode;
  let left = Math.min(Math.floor(18 + t * 18.5), lines.join('\n').length);
  if (left === lastTyped) return;
  lastTyped = left;
  let here = 0;
  const colors = {
    Pine: 'object',
    const: 'keyword',
    new: 'keyword',
    ParticleTree: 'object',
    photos: 'string',
    makeAWish: 'method',
    lightUp: 'method',
    addSnow: 'method',
  };
  lines.forEach((line, i) => {
    const bit = line.slice(0, Math.max(0, left));
    if (left >= 0) here = i;
    lineNodes[i].innerHTML = bit.replace(/\/\/.*|'[^']*'?|\d+|\w+/g, (token) => {
      const kind = token.startsWith('/')
        ? 'comment'
        : token.startsWith("'")
          ? 'string'
          : /^\d/.test(token)
            ? 'number'
            : colors[token];
      return kind ? '<span class="' + kind + '">' + token + '</span>' : token;
    });
    left -= line.length + 1;
  });
  lineNodes.forEach((el, i) => el.classList.toggle('typing', i === here));
  const box = $('lines');
  box.scrollTop = Math.max(
    0,
    lineNodes[here].offsetTop - lineNodes[0].offsetTop + lineNodes[here].offsetHeight - box.clientHeight,
  );
}
$('minimize').onclick = () => {
  editor.hidden = true;
  $('expand').hidden = false;
};
$('expand').onclick = () => {
  editor.hidden = false;
  $('expand').hidden = true;
  lastTyped = -1;
};

// 相册完全在本地工作，示例图来自内置的四行四列照片集。
const shelf = createShelf();
let library = createLibrary(shelf.active);
let samples = [],
  album = [],
  custom = false,
  ornaments = [],
  selected = -1,
  importing = false,
  memoryOnly = false;
let slowAngle = 0,
  manualAngle = 0,
  drag = null,
  inertia = 0,
  playTime = 0;
async function initPhotos() {
  const restore = recording
    ? []
    : shelf.restore(library).catch(() => {
        toast('无法读取附带相册，请从备份重新导入', 6000);
        return [];
      });
  const img = $('samples');
  try {
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 308;
    const g = c.getContext('2d');
    const side = img.naturalWidth / 4;
    samples = Array.from({ length: 16 }, (_, i) => {
      g.drawImage(
        img,
        Math.round((i % 4) * side) + 2,
        Math.round(Math.floor(i / 4) * side) + 2,
        side - 4,
        side - 4,
        0,
        0,
        308,
        308,
      );
      const src = c.toDataURL('image/jpeg', 0.94);
      return { src, thumb: src, name: '冬日记忆 ' + (i + 1) };
    });
  } catch {}
  const saved = await restore;
  custom = saved.length > 0;
  album = custom ? saved : samples;
  hang();
}
const loaded = initPhotos();
// 整个体验只有一组相框。展开、聚焦、回收共享坐标，动画中途改变手势也能平滑过渡。
const lerp = (a, b, p) => a + (b - a) * p;
const wrap = (v, period) => v - period * Math.floor(v / period + 0.5);
function track(value = 0) {
  let start = 0,
    duration = 0,
    from = value,
    to = value;
  return {
    at(t) {
      return duration ? lerp(from, to, smooth((t - start) / duration)) : to;
    },
    go(target, len, delay = 0) {
      from = this.at(playTime);
      start = playTime + delay;
      to = target;
      duration = len;
    },
  };
}
let mode = 'tree',
  aperture = track(),
  focus = track(),
  panX = 0,
  panY = 0,
  targetX = 0,
  targetY = 0,
  slide = null;
let prevPose = 'none',
  poseAnchor = null,
  swipeHistory = [],
  swipeLock = 0;
function resetModes() {
  mode = 'tree';
  aperture = track();
  focus = track();
  selected = -1;
  slide = null;
  panX = panY = targetX = targetY = 0;
  prevPose = 'none';
  poseAnchor = null;
  swipeHistory = [];
  swipeLock = 0;
  modeUI();
}
function modeUI() {
  const isTree = mode === 'tree',
    isFocus = mode === 'focus';
  $('mode').querySelector('span').textContent = isTree ? '展开相册' : isFocus ? '全部照片' : '收拢成树';
  $('mode')
    .querySelector('use')
    .setAttribute('href', isTree ? '#i-burst' : isFocus ? '#i-grid' : '#i-tree');
  $('mode').title = isTree
    ? '让圣诞树化作漫天照片'
    : isFocus
      ? '回到铺开的相册'
      : '让照片与星光重新聚成圣诞树';
  $('prev').hidden = $('next').hidden = album.length < 2;

  $('count').textContent =
    String(selected + 1).padStart(2, '0') + ' / ' + String(album.length).padStart(2, '0');
}
function openAlbum() {
  if (mode === 'spread' || !album.length) return;
  if (mode === 'tree') {
    if (aperture.at(playTime) < 0.01) panX = panY = targetX = targetY = 0;
    aperture.go(1, 1.56);
    score.cue('open');
  } else {
    focus.go(0, 0.98);
    score.cue('spread');
  }
  mode = 'spread';
  modeUI();
}
function gather() {
  if (mode === 'tree') return;
  const zoomed = focus.at(playTime);
  focus.go(0, 0.8);
  aperture.go(0, 1.34 + 0.3 * zoomed, 0.17 * zoomed);
  mode = 'tree';
  score.cue('gather');
  modeUI();
}
function openPhoto(i) {
  if (!album.length || importing) return;
  if (mode === 'focus') {
    if (i !== selected) step(i - selected);
    return;
  }
  const fromTree = mode === 'tree';
  if (fromTree) openAlbum();
  selected = (i + album.length) % album.length;
  mode = 'focus';
  slide = null;
  focus.go(1, 1.14, fromTree ? 0.74 : 0);
  score.cue('focus');
  modeUI();
}
function step(dir) {
  if (!album.length || importing) return;
  if (mode !== 'focus') {
    openPhoto(dir < 0 ? album.length - 1 : 0);
    return;
  }
  if (album.length <= 1 || focus.at(playTime) < 0.7 || (slide && playTime - slide.time < 0.76)) return;
  slide = { from: selected, dir: Math.sign(dir), time: playTime };
  selected = (selected + dir + album.length) % album.length;
  score.cue('swipe');
  modeUI();
}
function hang() {
  $('photos').replaceChildren();
  ornaments = [];
  if (!album.length) return;
  const n = Math.max(6, album.length),
    counts = [2, 3, 5, 6];
  if (n > 16) {
    const order = [3, 2, 1, 3, 2, 3, 1, 2, 0, 3, 2, 3];
    for (let i = 0; i < n - 16; i++) counts[order[i % 12]]++;
  } else for (let i = 0; i < 16 - n; i++) counts[[3, 2, 1, 0, 3, 2, 3, 2, 1, 3][i]]--;
  const rand = randomSource(872);
  counts.forEach((amount, row) => {
    for (let j = 0; j < amount; j++) {
      const index = ornaments.length,
        item = album[index % album.length];
      const theta = [0.71, 2.49, 0.51, 1.97][row] + (TAU * j) / amount;
      const u = [0.253, 0.453, 0.638, 0.832][row] + (rand() - 0.5) * 0.064;
      const angle = (amount === 1 ? Math.PI * 0.5 + (row - 0.5) * 1.2 : theta) - manualAngle - slowAngle;
      const r = 0.03 + u * 0.395;
      const el = document.createElement('button'),
        im = document.createElement('img');
      im.draggable = false;
      im.alt = '';
      im.src = item.thumb;
      el.appendChild(im);
      el.title = '查看照片 ' + ((index % album.length) + 1);
      el.setAttribute('aria-label', el.title);
      $('photos').append(el);
      const o = {
        el,
        im,
        index,
        angle,
        r,
        u,
        lean: (index % 2 ? -1 : 1) * (5 + rand() * 11),
        noise: rand() * TAU,
        jitter: rand() - 0.5,
        seed: rand(),
        weight: 0,
      };
      ornaments.push(o);
      el.onclick = () => {
        if (performance.now() - lastDrag < 230) return;
        if (mode === 'focus') {
          if (o.index === selected) openAlbum();
          return;
        }
        openPhoto(o.index % album.length);
      };
    }
  });
  layout();
  modeUI();
}
// 按视口比例排列所有照片。平移距离不限，越过边缘时会在对侧顺滑进入画面。
function layout() {
  const n = album.length,
    { w, h, portrait } = L;
  if (!n || !w) return;
  const cameraSpace = portrait && !$('camera').hidden;
  const W = w * (portrait ? 0.926 : 0.894),
    H = h * (portrait ? (cameraSpace ? 0.6 : 0.693) : 0.716);
  L.albumLine = cameraSpace ? 0.454 : 0.482;
  let rows = 1,
    score = 0;
  for (let m = 1; m <= Math.min(120, n); m++) {
    const columns = Math.ceil(n / m);
    const k = Math.min(W / columns, H / m / 1.09) * (1 - ((m * columns - n) / n) * 0.35);
    if (k > score) {
      rows = m;
      score = k;
    }
  }
  const cols = Math.ceil(n / rows);
  const cellWidth = Math.min(W / cols, (H / rows) * 1.02, w * 0.255 + 0.1 * w * (n <= 3));
  const width = cellWidth * (portrait ? 0.76 : 0.728);
  L.tileWidth = width;
  const gapX = Math.min(W / cols, cellWidth * 1.41),
    gapY = Math.min(H / rows, cellWidth * 1.3);
  const extras = n % rows;
  let id = 0;
  for (let y = 0; y < rows; y++) {
    const m = Math.floor(n / rows) + Number((y + Math.floor((rows + extras) / 2)) % rows < extras);
    for (let x = 0; x < m; x++) {
      const o = ornaments[id++];
      o.sx = (x - (m - 1) * 0.5) * gapX + o.jitter * 0.092 * gapX;
      o.sy = (y - (rows - 1) * 0.5) * gapY + (o.seed - 0.5) * 0.119 * gapY;
      o.width = width * (0.95 + 0.11 * o.seed);
    }
  }
}
function placePhotos(angle, t, spread, zoom, arrival) {
  const { w, h, size: s, portrait } = L;
  const count = album.length;
  const change = slide ? smooth((playTime - slide.time) / 0.83) : 1;
  if (change >= 1) slide = null;
  $('photos').style.setProperty('--thread', 1 - smooth(spread * 2));
  for (const o of ornaments) {
    const a = o.angle + angle;
    const d = Math.sin(a),
      z = o.r * d,
      p = 1 / (1 - z * 0.335);
    o.depth = d;
    o.tx = L.x + Math.cos(a) * o.r * p * s;
    o.ty = L.y + (0.48 + (o.u - 0.48) * p + 0.0034 * Math.sin(t * 1.4 + o.noise)) * s;
    o.tw = clamp(s * 0.082, 20, 94) * p * (0.82 + 0.24 * clamp(d * 1.5 + 0.12));
    o.visible = smooth((d + 0.24) / 0.34);
  }
  for (const o of ornaments) {
    const el = o.el,
      duplicate = o.index >= count;
    if (spread < 0.95 && o.visible > 0.001) {
      for (const other of ornaments)
        if (other.depth > o.depth) {
          o.visible *= smooth((Math.hypot(o.tx - other.tx, o.ty - other.ty) / other.tw - 0.73) * 2.53);
        }
    }
    const f = smooth(clamp((spread - 0.085 * o.seed) * 1.1));
    const lift = Math.sin(f * Math.PI);
    const primary = o.index === selected,
      old = slide && o.index === slide.from;
    const weight = (o.weight = zoom * (primary ? change : old ? 1 - change : 0));
    const width = duplicate ? o.tw : o.width;
    const sizeFactor = 1 + 0.032 * Math.sin(t * 0.74 + o.noise);
    const dx = wrap((o.sx || 0) + panX * w, w + L.tileWidth * 1.45);
    const dy = wrap((o.sy || 0) + panY * h, h + L.tileWidth * 1.65);
    const px = w * 0.5 + dx * (1 + zoom * 0.12) + Math.sin(t * 0.48 + o.noise) * 0.024 * width;
    const py = h * L.albumLine + dy * (1 + zoom * 0.15) + Math.cos(t * 0.85 + o.noise) * 0.042 * width;
    let x = lerp(o.tx, px, f) + Math.cos(o.noise + f * 2) * lift * s * 0.155;
    let y = lerp(o.ty, py, f) + Math.sin(o.noise + f * 2) * lift * s * 0.144;
    let wid = lerp(o.tw, width * sizeFactor * (1 - 0.26 * zoom), f);
    let hei = wid * 1.13;
    let turn = (o.lean + Math.sin(t * 1.6 + o.noise) * 2.42) * (1 - 0.4 * f) + lift * o.jitter * 126;
    let yaw = lift * Math.sin(o.noise) * 92 + f * ((dx / w) * -22 + Math.sin(t * 0.56 + o.noise) * 6);
    let alpha = lerp(o.visible, duplicate ? 0 : 1, smooth(f * 2.2)) * (1 - zoom * 0.8);
    if (weight > 0) {
      const im = o.im;
      if (!o.full) {
        im.src = album[o.index].src;
        o.full = true;
      }
      const aspect = im.naturalWidth / Math.max(1, im.naturalHeight) || 1;
      const pad = clamp(Math.min(w, h) * 0.017, 5, 24);
      const maxWidth = w * (portrait ? 0.818 : 0.659),
        maxHeight = h * (portrait ? 0.499 : 0.615);
      const pictureWidth = Math.min(maxWidth - 2 * pad, (maxHeight - 3 * pad) * aspect);
      const side = slide ? slide.dir * (old ? -1 : 1) : 0;
      const sail = Math.sin(Math.PI * weight);
      // 翻页时两张照片沿横弧交错，先离开原位置，再回到各自的浮动轨道。
      const intoFrame = side ? smooth(weight * 2.08) : weight;
      x = lerp(x, w * 0.5, intoFrame) + sail * side * Math.min(w * 0.239, h * 0.412);
      y = lerp(y, h * (portrait ? 0.455 : 0.468), intoFrame) - sail * h * (side ? 0.02 : 0.061);
      wid = lerp(wid, pictureWidth + pad * 2, weight + Math.abs(side) * sail * 0.162);
      hei = lerp(hei, pictureWidth / aspect + pad * 3, weight + Math.abs(side) * sail * 0.162);
      turn = lerp(turn, -1.25 + Math.sin(t * 0.81) * 0.48, weight) + side * 7 * sail;
      yaw = yaw * (1 - weight) + side * sail * 42;
      alpha = lerp(alpha, 1, smooth(weight * 2.2));
      im.style.padding =
        lerp(0.06 * wid, pad, weight) +
        'px ' +
        lerp(0.06 * wid, pad, weight) +
        'px ' +
        lerp(0.15 * wid, 2 * pad, weight) +
        'px';
      im.style.objectFit = weight > 0.98 ? 'contain' : 'cover';
    } else if (o.full) {
      o.im.src = album[o.index].thumb;
      o.full = false;
      o.im.removeAttribute('style');
    }
    o.fx = x;
    o.fy = y;
    o.fw = wid;
    o.fh = hei;
    const opacity = alpha * smooth((arrival - o.seed * 0.32) * 1.52);
    el.hidden = opacity < 0.005;
    if (el.hidden) continue;
    el.style.opacity = opacity.toFixed(3);
    el.style.zIndex = Math.round(o.depth * 92 + weight * 2000 + 110);
    const canClick = opacity > 0.5 && (mode !== 'focus' || primary);
    el.style.pointerEvents = canClick ? 'auto' : 'none';
    el.tabIndex = canClick ? 0 : -1;
    el.style.width = wid.toFixed(2) + 'px';
    el.style.height = hei.toFixed(2) + 'px';
    el.style.transform =
      'translate3d(' +
      x.toFixed(2) +
      'px,' +
      y.toFixed(2) +
      'px,0) translate(-50%,-50%) perspective(1050px) rotateY(' +
      yaw.toFixed(2) +
      'deg) rotate(' +
      turn.toFixed(2) +
      'deg)';
  }
}
async function importPhotos(files) {
  if (importing || !files.length) return;
  importing = true;
  $('import').disabled = true;
  await loaded;
  resetModes();
  try {
    const added = await library.add(files, (done, total) =>
      toast('正在添加照片  ' + done + ' / ' + total, 20000),
    );
    if (!added.items.length) {
      toast('没有可读取的照片，请选择浏览器支持的图片');
      return;
    }
    album = custom ? album.concat(added.items) : added.items;
    custom = true;
    selected = -1;
    if (!added.saved || memoryOnly) {
      memoryOnly = true;
      shelf.memory.set(shelf.active, album);
    }
    hang();
    toast(
      '已添加 ' +
        added.items.length +
        ' 张照片' +
        (added.skipped ? '，跳过 ' + added.skipped + ' 张' : '') +
        (memoryOnly ? ' · 部分照片仅本次可见' : ' · 点击照片即可放大'),
      4400,
    );
  } catch {
    toast('添加失败，请重试');
  } finally {
    importing = false;
    $('import').disabled = false;
  }
}
$('import').onclick = () => $('files').click();
$('files').onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  importPhotos(files);
};
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  if (!$('sharing').open) importPhotos([...e.dataTransfer.files]);
});
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('mode').onclick = () => (mode === 'spread' ? gather() : openAlbum());
let lastDrag = -1000;
stage.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || playTime < 4.9) return;
  drag = {
    x: e.clientX,
    y: e.clientY,
    prev: e.clientX,
    angle: manualAngle,
    px: targetX,
    py: targetY,
    at: performance.now(),
    moved: false,
  };
  inertia = 0;
});
window.addEventListener('pointermove', (e) => {
  if (!drag || !e.isPrimary) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) < 5 && !drag.moved) return;
  drag.moved = true;
  if (mode === 'tree') {
    const next = drag.angle - (dx * 5) / L.size;
    inertia = clamp((next - manualAngle) / Math.max(0.015, (performance.now() - drag.at) / 1000), -4, 4);
    manualAngle = next;
  } else if (mode === 'spread') {
    targetX = drag.px + dx / L.w;
    targetY = drag.py + dy / L.h;
  }
  drag.prev = e.clientX;
  drag.at = performance.now();
  lastDrag = drag.at;
});
window.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (drag.moved) lastDrag = performance.now();
  if (mode === 'focus') {
    if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (!drag.moved && e.target === stage) openAlbum();
  }
  drag = null;
});
for (const event of ['pointercancel', 'blur'])
  window.addEventListener(event, () => {
    drag = null;
  });
window.addEventListener('keydown', (e) => {
  if ($('sharing').open || e.altKey || e.metaKey || e.ctrlKey || e.repeat || playTime < 4.9) return;
  if (e.key === 'Escape') {
    if (mode === 'focus') openAlbum();
    else gather();
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  }
  if (e.key === '1') openPhoto(0);
  if (e.key.toLowerCase() === 'o') openAlbum();
  if (e.key.toLowerCase() === 'f') gather();
});
let cameraState = 'off';
function onPose({ kind, x, y }) {
  const now = performance.now();
  $('pose').textContent = {
    open: '张掌 · 自由移动',
    point: '单指 · 左右切换',
    fist: '握拳 · 收拢成树',
    none: '请将手放入画面',
  }[kind];
  if (playTime < 5.4 || importing) return;
  if (kind !== prevPose) {
    prevPose = kind;
    swipeHistory = [];
    if (kind === 'open') {
      openAlbum();
      poseAnchor = { x, y, left: targetX, top: targetY };
    } else if (kind === 'point') {
      if (mode !== 'focus') openPhoto(0);
      swipeLock = now + 170;
    } else if (kind === 'fist') gather();
  }
  if (kind === 'open' && poseAnchor && mode === 'spread') {
    const ax = x - poseAnchor.x,
      ay = y - poseAnchor.y;
    const deadband = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.012);
    targetX = poseAnchor.left + deadband(ax) * 1.62;
    targetY = poseAnchor.top + deadband(ay) * 1.41;
  }
  if (kind === 'point' && mode === 'focus' && now >= swipeLock) {
    while (swipeHistory.length && now - swipeHistory[0].at > 760) swipeHistory.shift();
    swipeHistory.push({ x, y, at: now });
    for (const start of swipeHistory) {
      const dx = x - start.x;
      if (Math.abs(dx) > 0.135 && Math.abs(dx) > Math.abs(y - start.y) * 1.28 && now - start.at > 78) {
        step(dx < 0 ? 1 : -1);
        swipeHistory = [];
        swipeLock = now + 700;
        break;
      }
    }
  }
}
const gestures = createTracker($('camera').querySelector('video'), onPose, (state, message) => {
  cameraState = state;
  const on = state === 'active',
    opening = state === 'starting';
  $('camera').hidden = !on;
  layout();
  $('hands').setAttribute('aria-pressed', String(on || opening));
  $('hands').querySelector('span').textContent = opening ? '取消开启' : on ? '关闭手势' : '手势互动';
  if (message) toast(message + '，也可用下方按钮和拖动操作', 5200);
  if (on) toast('张掌展开并移动 · 单指看图与翻页 · 握拳收拢', 4500);
});
$('hands').onclick = () =>
  cameraState === 'starting' || gestures.active ? gestures.stop() : gestures.start();
$('cameraOff').onclick = gestures.stop;
const score = createScore((playing) => {
  $('sound').classList.toggle('playing', playing);
  label('sound', playing ? '暂停音乐' : '播放音乐');
  $('sound').setAttribute('aria-pressed', String(playing));
});
let muted = false;
function unlock(e) {
  if (!muted && !score.playing && !$('sound').contains(e.target)) score.start();
}
for (const name of ['pointerdown', 'keydown', 'click']) document.addEventListener(name, unlock, true);
$('sound').onclick = () => {
  muted = score.playing;
  if (muted) score.stop();
  else score.start();
};
const page = document.documentElement;
function syncFull() {
  const full = !!(document.fullscreenElement || document.webkitFullscreenElement);
  $('full')
    .querySelector('use')
    .setAttribute('href', full ? '#i-exit' : '#i-full');
  label('full', full ? '退出全屏' : '全屏');
}
$('full').hidden = !(page.requestFullscreen || page.webkitRequestFullscreen);
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement)
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else await (page.requestFullscreen || page.webkitRequestFullscreen).call(page);
  } catch {
    toast('当前浏览器无法进入全屏');
  }
};
document.addEventListener('fullscreenchange', syncFull);
document.addEventListener('webkitfullscreenchange', syncFull);
$('enableSound').onclick = () => {
  muted = false;
  score.start();
};
$('replay').onclick = () => {
  playTime = 0;
  before = performance.now();
  manualAngle = slowAngle = inertia = 0;
  drag = null;
  resetModes();
  hang();
  score.restart();
  $('replay')
    .querySelector('svg')
    .animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], {
      duration: 640,
      easing: 'ease-out',
    });
};
const colors = [
  [0.75, 0.915, 1],
  [1, 0.622, 0.094],
  [1, 0.2, 0.493],
  [0.07, 1, 0.47],
];
function render(t, dt) {
  const life = Math.max(0, t - 4.15);
  const v = (life / 8.34 + 0.72) % 4,
    k = Math.floor(v);
  const dye = colors[k].map((c, i) => lerp(c, colors[(k + 1) % 4][i], smooth(v - k)));
  const spread = aperture.at(t),
    zoom = focus.at(t);
  const reveal = smooth(life / 1.21),
    birth = smooth(life / 0.65);
  if (!drag) {
    slowAngle += dt * 0.073 * (1 - spread) * birth;
    manualAngle += inertia * dt;
    inertia *= Math.exp(-dt * 4);
  }
  const angle = slowAngle + manualAngle;
  const ease = 1 - Math.exp(-dt * (drag ? 24 : 9));
  panX += ease * (targetX - panX);
  panY += ease * (targetY - panY);
  const jump = clamp((t - 1.45) / 2.7),
    dolly = 1 - smooth((t - 4.16) / 1.67);
  $('sky').style.transform = dolly
    ? 'translate3d(' + 20 * (1 - 2 * jump) * dolly + '%,0,0) scale(' + (1 + 0.46 * dolly) + ')'
    : 'none';
  $('shade').style.opacity = (spread * (0.6 + zoom * 0.39)).toFixed(3);
  const treeAlpha = birth * (1 - smooth((spread - 0.13) / 0.48));
  $('particles').style.opacity = treeAlpha;
  if (treeAlpha > 0.001) drawTree(L, life, angle, dye, 0.045 + 1.35 * reveal - 1.7 * spread);
  drawSky(L, t, dye, reveal * (1 - smooth(spread * 2.6)));
  $('photos').style.opacity = birth;
  placePhotos(angle, life, spread, zoom, clamp((life - 0.68) / 1.14));
  drawLights(L, t, angle, spread, zoom, ornaments, reveal);
  const editorial = smooth((life - 0.69) / 0.94) * (1 - smooth(3.9 * spread));
  $('wish').style.opacity = editorial;
  drawWish(L, Math.max(0, life + 1.82));
  for (const node of [editor, $('expand')]) {
    node.style.opacity = editorial;
    node.style.visibility = editorial < 0.01 ? 'hidden' : 'visible';
  }
  typeCode(Math.max(0, life - 0.71));
  if (t <= 6.05) drawIntro(L, t);
  $('intro').hidden = t > 6.01;
  const ui = smooth((life - 0.56) / 0.68);
  const footer = document.querySelector('footer');
  footer.style.opacity = ui;
  footer.style.visibility = ui < 0.01 ? 'hidden' : 'visible';
  $('enableSound').hidden = score.playing || muted || t > 4.7;
  $('browsing').hidden = zoom < 0.46;
  $('browsing').style.opacity = smooth((zoom - 0.46) * 1.92);
}
let before = null;
function tick(now) {
  requestAnimationFrame(tick);
  if (document.hidden || ($('sharing').open && playTime > 6)) {
    before = now;
    return;
  }
  const dt = before !== null ? clamp((now - before) / 1000, 0, 0.7) : 0;
  before = now;
  playTime += dt;
  render(playTime, dt);
}
window.addEventListener('resize', resize);
resize();
// 影片用与实时交互相同的动画和相册，定时触发手势动作，方便逐帧导出。
if (recording) {
  let last = 0;
  const cues = [
    [16.4, 19.3, 'hand', '张开手掌  ·  展开相册'],
    [19.4, 23.8, 'hand', '移动手掌  ·  全向平移'],
    [24, 26.9, 'point', '竖起食指  ·  第一张'],
    [27, 29.45, 'point', '向左滑动  ·  下一张'],
    [29.55, 31.9, 'point', '向左滑动  ·  下一张'],
    [32, 33.9, 'point', '向右滑动  ·  上一张'],
    [34, 36.5, 'hand', '张开手掌  ·  返回全景'],
    [36.6, 39.65, 'fist', '握紧拳头  ·  收拢成树'],
  ];
  window.movieFrame = (t) => {
    const events = [
      [16.4, openAlbum],
      [24, () => openPhoto(0)],
      [27, () => step(1)],
      [29.55, () => step(1)],
      [32, () => step(-1)],
      [34, openAlbum],
      [36.6, gather],
    ];
    for (const [when, action] of events)
      if (last < when && t >= when) {
        playTime = when;
        action();
      }
    playTime = t;
    const p = smooth((t - 19.28) / 4.44) * TAU;
    targetX = panX = Math.sin(p) * 0.205;
    targetY = panY = (1 - Math.cos(p)) * 0.044 - 0.046 * Math.sin(p);
    const cue = cues.find((c) => t >= c[0] && t < c[1]);
    $('cue').hidden = !cue;
    if (cue) {
      const [begin, end, icon, words] = cue;
      $('cue').querySelector('span').textContent = words;
      const svg = $('cue').querySelector('svg');
      svg.querySelector('use').setAttribute('href', '#i-' + icon);
      const u = clamp((t - begin) / 0.89);
      svg.style.transform =
        begin === 19.4
          ? 'translate(' + Math.sin(p) * 6 + 'px,' + Math.cos(p) * 5 + 'px)'
          : icon === 'point' && begin > 24
            ? 'translateX(' + (begin === 32 ? 1 : -1) * 9 * Math.sin(Math.PI * u) + 'px)'
            : 'scale(' + (1 + Math.sin(Math.PI * u) * 0.27) + ')';
      $('cue').style.opacity = Math.min(smooth((t - begin) / 0.32), smooth((end - t) / 0.33));
    }
    document.body.style.opacity = 1 - smooth((t - 41.1) / 0.9);
    slowAngle = Math.max(0, Math.min(t, 16.4) - 4.15) * 0.073 + Math.max(0, t - 37.35) * 0.073;
    render(t, 0);
    last = t;
  };
  Promise.all([loaded, document.fonts.ready]).then(() => {
    window.movieReady = true;
  });
} else {
  attachSharing();
  score.start();
  score.cue('intro');
  before = performance.now();
  requestAnimationFrame(tick);
}
