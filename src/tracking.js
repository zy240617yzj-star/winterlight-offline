// 离线解包 MediaPipe 手部模型。所有脚本和 WebAssembly 均从本页创建的 Blob 加载。
async function openHandModel(data) {
  const urls = [];
  async function bytes(key) {
    const raw = atob(data[key]);
    const input = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) input[i] = raw.charCodeAt(i);
    const stream = new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function resource(key, type) {
    const url = URL.createObjectURL(new Blob([await bytes(key)], { type }));
    urls.push(url);
    return url;
  }
  try {
    const [vision, wasmLoaderPath, wasmBinaryPath, modelAssetBuffer] = await Promise.all([
      resource('vision', 'text/javascript'),
      resource('loader', 'text/javascript'),
      resource('wasm', 'application/wasm'),
      bytes('model'),
    ]);
    const { HandLandmarker } = await import(vision);
    return await HandLandmarker.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetBuffer, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.52,
        minHandPresenceConfidence: 0.52,
        minTrackingConfidence: 0.52,
      },
    );
  } finally {
    for (const url of urls) URL.revokeObjectURL(url);
  }
}

// 以三维指骨的弯曲程度和相对掌长判断手型，允许手掌旋转和左右手互换。
function winterHandPose(points, world) {
  const none = { kind: 'none', x: 0.5, y: 0.5 };
  if (!points || !world || points.length !== 21 || world.length !== 21) return none;
  const dist = (i, j) =>
    Math.hypot(world[i].x - world[j].x, world[i].y - world[j].y, world[i].z - world[j].z);
  const palm = dist(0, 9);
  if (palm < 0.015) return none;
  const straight = [],
    folded = [];
  for (const i of [5, 9, 13, 17]) {
    const length = dist(i, i + 1) + dist(i + 1, i + 2) + dist(i + 2, i + 3);
    const ratio = dist(i, i + 3) / length;
    const reach = (dist(0, i + 3) - dist(0, i + 1)) / palm;
    if (ratio > 0.82 && reach > 0.14) straight.push(i + 3);
    else if (ratio < 0.76 && reach < 0.075) folded.push(i + 3);
  }
  let kind = 'none';
  if (straight.length >= 3) kind = 'open';
  else if (straight.length === 1 && folded.length >= 2) kind = 'point';
  else if (!straight.length && folded.length >= 3 && (dist(0, 4) - dist(0, 3)) / palm < 0.2) kind = 'fist';
  if (kind === 'none') return none;
  const indices = kind === 'point' ? straight : [0, 5, 9, 13, 17];
  const center = (key) =>
    Math.min(1, Math.max(0, indices.reduce((n, i) => n + points[i][key], 0) / indices.length));
  return { kind, x: 1 - center('x'), y: center('y') };
}

// 只有连续稳定的手型才触发切换。转换期间冻结旧坐标，避免握拳时误划图片。
function winterPoseFilter(send) {
  let current = { kind: 'none', x: 0.5, y: 0.5 },
    candidate = '',
    since = 0,
    samples = 0,
    last = 0;
  return function update(input, time) {
    if (candidate !== input.kind || time - last > 550) {
      candidate = input.kind;
      since = time;
      samples = 0;
    }
    samples++;
    const elapsed = time - last;
    last = time;
    if (current.kind !== candidate) {
      const wait = candidate === 'fist' ? 170 : candidate === 'none' ? 145 : 105;
      if (samples < 2 || time - since < wait) return;
      current = input;
    } else {
      const amount = 1 - Math.exp(-Math.max(10, elapsed) / (candidate === 'point' ? 42 : 64));
      current = {
        kind: candidate,
        x: current.x + (input.x - current.x) * amount,
        y: current.y + (input.y - current.y) * amount,
      };
    }
    send(current);
  };
}

function winterGestureWorker() {
  let model;
  self.onmessage = async ({ data }) => {
    try {
      if (data.init) {
        model = await openHandModel(data.init);
        self.postMessage({ ready: true });
      } else {
        const result = model.detectForVideo(data.frame, data.time);
        self.postMessage({ pose: winterHandPose(result.landmarks[0], result.worldLandmarks[0]) });
      }
    } catch (error) {
      self.postMessage({ error: String(error) });
    } finally {
      data.frame?.close();
    }
  };
}

function createTracker(video, onPose, onStatus) {
  let stream = null,
    running = false,
    starting = false,
    epoch = 0,
    timer = 0,
    frame = 0;
  let worker = null,
    model = null;
  function stop(reason = '') {
    epoch++;
    if (frame) video.cancelVideoFrameCallback?.(frame);
    clearTimeout(timer);
    frame = timer = 0;
    starting = running = false;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    worker?.terminate();
    worker = null;
    try {
      model?.close();
    } catch {}
    model = null;
    onPose({ kind: 'none', x: 0.5, y: 0.5 });
    onStatus(reason ? 'error' : 'off', reason);
  }
  async function start() {
    if (starting || running) return;
    if (!window.isSecureContext) return stop('请在 HTTPS 或 localhost 下开启摄像头');
    if (!navigator.mediaDevices?.getUserMedia) return stop('当前浏览器不支持摄像头');
    if (!window.WebAssembly || !window.DecompressionStream || typeof WINTERLIGHT_HAND_DATA === 'undefined')
      return stop('手势模型不可用，请使用新版浏览器打开完整网页');
    const id = ++epoch;
    starting = true;
    onStatus('starting', '');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
        },
      });
      if (id !== epoch) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = media;
      media.getVideoTracks()[0].addEventListener(
        'ended',
        () => {
          if (epoch === id) stop('摄像头已中断，请重新开启');
        },
        { once: true },
      );
      video.muted = video.playsInline = true;
      video.srcObject = media;
      await video.play();
    } catch (error) {
      if (id === epoch)
        stop(
          {
            NotAllowedError: '请在浏览器设置中允许摄像头权限',
            NotFoundError: '未找到摄像头，请检查设备',
            NotReadableError: '摄像头被占用或无法读取',
          }[error.name] || '无法开启摄像头，请检查权限',
        );
      return;
    }
    if (id !== epoch) return;
    const update = winterPoseFilter(onPose);
    let last = -Infinity,
      busy = false;
    const complete = (pose) => {
      if (id !== epoch) return;
      busy = false;
      update(pose, performance.now());
    };
    // 每次只处理最新的一帧，推理中不积压旧画面。
    function scan() {
      if (id !== epoch || !running) return;
      if (video.requestVideoFrameCallback) frame = video.requestVideoFrameCallback(scan);
      else timer = setTimeout(scan, 45);
      const time = performance.now();
      if (busy || video.readyState < 2 || time - last < (worker ? 36 : 62)) return;
      busy = true;
      last = time;
      if (worker) {
        const target = worker;
        createImageBitmap(video)
          .then((bitmap) => {
            if (id !== epoch || worker !== target) {
              bitmap.close();
              return;
            }
            target.postMessage({ frame: bitmap, time }, [bitmap]);
          })
          .catch(() => {
            if (id === epoch && worker === target) fallback();
          });
      } else {
        try {
          const result = model.detectForVideo(video, time);
          complete(winterHandPose(result.landmarks[0], result.worldLandmarks[0]));
        } catch {
          stop('手势识别中断，请重新开启');
        }
      }
    }
    function begin() {
      if (id !== epoch) return;
      busy = false;
      starting = false;
      running = true;
      last = -Infinity;
      onStatus('active', '');
      scan();
    }
    async function fallback() {
      if (id !== epoch) return;
      running = false;
      starting = true;
      worker?.terminate();
      worker = null;
      if (frame) video.cancelVideoFrameCallback?.(frame);
      clearTimeout(timer);
      try {
        const local = await openHandModel(WINTERLIGHT_HAND_DATA);
        if (id !== epoch) {
          local.close();
          return;
        }
        model = local;
        begin();
      } catch {
        if (id === epoch) stop('模型启动失败，请使用支持 WebGL 的新版浏览器');
      }
    }
    // 优先放在 Worker 内做人手跟踪。旧版浏览器不支持离屏渲染时回退到主线程。
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) return fallback();
    const source = [
      openHandModel.toString(),
      winterHandPose.toString(),
      '(' + winterGestureWorker.toString() + ')()',
    ].join(';\n');
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    try {
      const target = (worker = new Worker(url));
      target.onerror = (e) => {
        e.preventDefault();
        if (worker === target) fallback();
      };
      target.onmessage = ({ data }) => {
        if (id !== epoch || target !== worker) return;
        if (data.error) fallback();
        else if (data.ready) begin();
        else complete(data.pose);
      };
      target.postMessage({ init: WINTERLIGHT_HAND_DATA });
    } catch {
      return fallback();
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const close = () => {
    if (starting || running) stop();
  };
  window.addEventListener('pagehide', close);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) close();
  });
  return {
    start,
    stop: () => stop(),
    get active() {
      return running;
    },
  };
}
