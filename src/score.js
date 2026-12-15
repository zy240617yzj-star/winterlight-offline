// 《平安夜》主题和四小节间奏。所有乐器和混响均在浏览器内合成。
function createScore(onChange = () => {}, offline = null) {
  // 每小节含低音、和弦、旋律。下方节奏表以八分音符为单位。
  const C = [48, 55, 60, 64],
    F = [48, 53, 57, 60],
    G = [47, 53, 55, 62];
  const A = [48, 52, 57, 60],
    D = [48, 53, 57, 62];
  const theme = [67, 69, 67, 64],
    reply = [69, 69, 72, 71, 69];
  const bars = [
    [36, C, theme],
    [40, C, theme],
    [31, G, [74, 74, 71]],
    [36, C, [72, 72, 67]],
    [41, F, reply],
    [40, C, theme],
    [41, F, reply],
    [36, C, theme],
    [31, G, [74, 74, 77, 74, 71]],
    [33, A, [72, 76]],
    [43, C, [72, 67, 64, 67, 65, 62]],
    [36, C, [60]],
    [33, A, [64, 67, 72]],
    [41, F, [72, 69, 65]],
    [38, D, [65, 69, 72, 74]],
    [31, G, [71, 67]],
  ];
  const times = [[], [0], [0, 3], [0, 2, 3], [0, 1.5, 2, 3], [0, 2, 3, 4.5, 5], [0, 1.5, 2, 3, 4.5, 5]];
  let ctx = offline,
    mix,
    volume,
    felt,
    bell,
    strings,
    breeze;
  let introOrigin = null,
    panDirection = 1;
  const effects = new Set();
  let seed = 34876;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  let wanted = false,
    live = false,
    timer,
    suspension,
    next = 0,
    index = 0;
  const hz = (n) => 440 * 2 ** ((n + 1 - 69) / 12); // 降 D 大调

  // 叠加不同衰减速度的泛音和轻微失谐的复弦，只需生成两个可变调的音样。
  function sample(note, partials) {
    const rate = 24000,
      buffer = ctx.createBuffer(1, rate * 7, rate);
    const data = buffer.getChannelData(0);
    for (const [ratio, level, decay] of partials) {
      const angle = (2 * Math.PI * hz(note) * ratio) / rate;
      const fall = Math.exp(-1 / (decay * rate));
      const a = 2 * fall * Math.cos(angle),
        b = fall * fall;
      let x = 0,
        y = level * Math.sin(angle);
      for (let i = 1; i < data.length; ++i) {
        data[i] += y;
        const z = y * a - x * b;
        x = y;
        y = z;
      }
    }
    for (let i = 0; i < 2400; ++i) data[data.length - 1 - i] *= i / 2400;
    return { buffer, note };
  }

  function setup() {
    mix = ctx.createGain();
    volume = ctx.createGain();
    volume.gain.value = 0;
    mix.connect(volume);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -7;
    limiter.knee.value = 7;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.25;
    volume.connect(limiter).connect(ctx.destination);
    breeze = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const air = breeze.getChannelData(0);
    for (let k = 0; k < air.length; k++) air[k] = random() * 2 - 1;

    // 双声道扩散尾音，保留琴槌起音的清晰度。
    const rate = ctx.sampleRate,
      impulse = ctx.createBuffer(2, Math.floor(rate * 3.6), rate);
    for (let c = 0; c < 2; c++) {
      const line = impulse.getChannelData(c);
      for (let i = Math.floor(rate * 0.022); i < line.length; i++) {
        const t = i / rate;
        line[i] = (random() * 2 - 1) * Math.exp(-1.9 * t) * Math.min(1, 23 * t);
      }
    }
    const room = ctx.createConvolver(),
      shade = ctx.createBiquadFilter();
    room.buffer = impulse;
    shade.frequency.value = 3700;
    mix.connect(room).connect(shade).connect(volume);
    felt = sample(67, [
      [1, 0.77, 1.35],
      [0.998, 0.26, 0.92],
      [2.001, 0.35, 0.76],
      [2.004, 0.08, 0.4],
      [3.003, 0.16, 0.44],
      [4.007, 0.1, 0.3],
      [5.015, 0.07, 0.19],
      [6.02, 0.04, 0.14],
      [8.04, 0.025, 0.06],
    ]);
    bell = sample(84, [
      [1, 0.79, 1.18],
      [0.997, 0.23, 0.95],
      [2.78, 0.15, 0.35],
      [5.41, 0.044, 0.19],
      [8.87, 0.011, 0.085],
    ]);
    strings = ctx.createPeriodicWave(
      new Float32Array(8),
      new Float32Array([0, 1, 0.24, 0.11, 0.06, 0.03, 0.017, 0.01]),
    );
  }

  function voice(source, at, pan, level, rise, held, tail) {
    const node = ctx.createGain(),
      env = node.gain;
    env.setValueAtTime(0, at);
    env.linearRampToValueAtTime(level, at + rise);
    env.setTargetAtTime(0, at + held, tail / 5);
    env.setValueAtTime(0, at + held + tail);
    source.connect(node);
    if (ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      node.connect(stereo).connect(mix);
    } else node.connect(mix);
    source.start(at);
    source.stop(at + held + tail + 0.01);
  }

  function key(sound, pitch, at, level, length, pan) {
    const source = ctx.createBufferSource();
    source.buffer = sound.buffer;
    source.playbackRate.value = hz(pitch) / hz(sound.note);
    voice(source, at, pan, level, sound === bell ? 0.003 : 0.008, length, 1.6);
  }

  function playBar(number, at) {
    const i = number % bars.length,
      reprise = number >= bars.length;
    const [bass, chord, tune] = bars[i],
      beats = times[tune.length];
    const step = (i === 10 ? 0.57 : i === 11 ? 0.6 : 0.505) * (reprise ? 0.96 : 1);
    const duration = step * 6;
    key(felt, bass, at, 0.085, duration * 0.8, -0.16);
    const arp = reprise ? [0, 1, 3, 2, 1] : [0, 2, 1, 2, 3];
    arp.forEach((degree, j) => {
      if (!reprise && j === 4 && i % 2 === 0) return;
      const harmony = i === 10 && j >= 2 ? G : chord;
      const pitch = harmony[degree];
      key(
        felt,
        pitch,
        at + (j + 1) * step + 0.015,
        j === 2 ? 0.05 : 0.033,
        step * 2.2,
        -0.32 + degree * 0.2,
      );
    });
    tune.forEach((n, j) => {
      const time = at + beats[j] * step,
        span = ((beats[j + 1] ?? 6) - beats[j]) * step;
      const accent = span < 0.4 ? 0.57 : beats[j] % 3 === 0 ? 1 : 0.82;
      key(felt, n, time, (reprise ? 0.11 : 0.077) * accent, span, -0.08);
      key(bell, n + 12, time + 0.013, (reprise ? 0.028 : 0.059) * accent, span + 0.43, 0.17);
    });
    // 弦乐缓慢起伏，左右两组略有音差。
    chord.slice(0, 3).forEach((n, j) => {
      for (const side of [-1, 1]) {
        const osc = ctx.createOscillator();
        osc.setPeriodicWave(strings);
        osc.frequency.value = hz(n);
        osc.detune.value = side * (3 + j * 0.85);
        voice(osc, at, side * 0.56, reprise ? 0.015 : 0.009, 1.2, duration * 0.79, 2);
      }
    });
    if (reprise && i % 2 === 1) {
      [2, 3, 1].forEach((k, j) => key(bell, chord[k] + 24, at + step * (4 + j * 0.6), 0.021, 1.2, -0.49));
    }
    return duration;
  }

  // 独立的效果总线便于在动画重播或静音时取消已排程的音效，音乐节拍不受影响。
  function cancelFX() {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const bus of effects) {
      bus.gain.setTargetAtTime(0, now, 0.012);
      for (const src of bus.sources) {
        try {
          src.stop(now + 0.09);
        } catch {}
      }
    }
    effects.clear();
  }
  function effect(name, at) {
    const group = ctx.createGain();
    group.sources = new Set();
    group.connect(mix);
    effects.add(group);
    const now = ctx.currentTime;

    // at 可早于音频解锁时刻。逐个跳过错过的起音，保留后续节拍。
    function sound(delay, pan, level, rise, tail, build) {
      const time = at + delay;
      if (time < now - 0.025) return;
      const begin = Math.max(now, time);
      const [source, output = source] = build(begin);
      const gain = ctx.createGain(),
        env = gain.gain;
      const end = begin + rise + tail;
      env.setValueAtTime(0, begin);
      env.linearRampToValueAtTime(level, begin + rise);
      env.exponentialRampToValueAtTime(0.00001, end);
      env.linearRampToValueAtTime(0, end + 0.005);
      output.connect(gain);
      if (ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner();
        if (Array.isArray(pan)) {
          panner.pan.setValueAtTime(pan[0], begin);
          panner.pan.linearRampToValueAtTime(pan[1], begin + rise + tail * 0.32);
        } else panner.pan.value = pan;
        gain.connect(panner).connect(group);
      } else gain.connect(group);
      group.sources.add(source);
      source.onended = () => {
        group.sources.delete(source);
        if (!group.sources.size) {
          effects.delete(group);
          group.disconnect();
        }
      };
      source.start(begin);
      source.stop(end + 0.01);
    }
    function crystal(d, n, g, pan = 0, len = 2.4) {
      sound(d, pan, g, 0.004, len, (time) => {
        const tone = ctx.createBufferSource();
        tone.buffer = bell.buffer;
        tone.playbackRate.setValueAtTime(hz(n) / hz(bell.note), time);
        return [tone];
      });
    }
    function bend(d, lo, hi, level, rise, tail, glide, pan = 0) {
      sound(d, pan, level, rise, tail, (time) => {
        const osc = ctx.createOscillator();
        osc.frequency.setValueAtTime(lo, time);
        osc.frequency.exponentialRampToValueAtTime(hi, time + glide);
        return [osc];
      });
    }
    function air(d, f0, f1, level, rise, tail, pan = 0) {
      sound(d, pan, level, rise, tail, (time) => {
        const src = ctx.createBufferSource(),
          filter = ctx.createBiquadFilter();
        src.buffer = breeze;
        filter.type = 'bandpass';
        filter.Q.value = 0.75;
        filter.frequency.setValueAtTime(f0, time);
        filter.frequency.exponentialRampToValueAtTime(f1, time + rise + tail * 0.25);
        src.connect(filter);
        return [src, filter];
      });
    }
    function sparkles(start, span, notes, strength) {
      notes.forEach((n, i) => {
        const k = i / Math.max(1, notes.length - 1);
        crystal(start + k * span, n, strength * (1 - k * 0.65), 0.78 * Math.cos(i * 2.14), 2.3);
      });
    }
    function bloom(t, strength) {
      // 主冲击、两层低频延伸、宽频闪光和点状尾音。
      bend(t, 202, 69.3, 0.24 * strength, 0.013, 1.94, 0.13);
      bend(t + 0.015, 105, 34.65, 0.22 * strength, 0.038, 2.46, 0.32);
      bend(t, 424, 138.6, 0.086 * strength, 0.013, 1.7, 0.21);
      air(t, 3300, 440, 0.34 * strength, 0.015, 1.34, [-0.2, 0.75]);
      air(t + 0.02, 1100, 180, 0.39 * strength, 0.064, 2.35, [0.3, -0.69]);
      air(t + 0.12, 7000, 3000, 0.066 * strength, 0.27, 1.84, [-0.53, 0.68]);
      [60, 67, 72, 76, 79, 84].forEach((n, i) => {
        crystal(t + 0.017 * i, n, 0.098 * strength * (1 - i * 0.09), (i % 2 ? 1 : -1) * i * 0.13, 3.68);
      });
      sparkles(t + 0.09, 0.84, [91, 96, 88, 103, 96, 93, 100, 91, 96, 88, 103, 100, 93], 0.047 * strength);
      sparkles(t + 0.5, 1.55, [100, 91, 84, 96, 88, 93, 79, 88], 0.028 * strength);
    }
    if (name === 'intro') {
      // 星尘先向画面中心汇聚，三跳依次升高，第三次落地从低音向上绽开。
      air(0, 360, 3400, 0.074, 1.03, 0.91, [-0.75, 0.55]);
      bend(0.09, 69.3, 138.6, 0.056, 0.78, 1.81, 1.03);
      sparkles(0.055, 0.98, [72, 79, 84, 88, 91, 93, 96, 100, 103], 0.052);
      crystal(1.05, 84, 0.089, 0.14, 2.3);
      [72, 76, 79].forEach((n, i) => {
        const d = 1.45 + i * 0.9,
          fq = hz(n);
        if (i) {
          bend(d, 238, 92, 0.15, 0.014, 0.91, 0.136);
          crystal(d, 79 + i * 5, 0.046, 0.11);
          air(d, 1800, 340, 0.15, 0.009, 0.64);
        }
        bend(d + 0.005, fq * 0.44, fq, 0.104, 0.065, 0.83, 0.151, [-0.14, 0.32]);
        bend(d + 0.037, fq * 0.8, fq * 2, 0.042, 0.097, 0.79, 0.2, [-0.05, 0.42]);
        air(d, 670, 4670, 0.093, 0.18, 0.85, [-0.56, 0.63]);
        crystal(d + 0.105, n + 12, 0.122, 0.24, 2.33);
        crystal(d + 0.177, n + 19, 0.048, 0.55);
        crystal(d + 0.253, n + 24, 0.028, 0.63);
        air(d + 0.47, 2300, 340, 0.097, 0.37, 0.33, [0.72, -0.12]);
      });
      bend(3.51, 69.3, 277.2, 0.075, 0.535, 0.32, 0.59);
      air(3.44, 240, 6400, 0.138, 0.643, 0.29, [-0.75, 0.75]);
      bloom(4.15, 1);
    } else if (name === 'open') {
      air(0, 420, 4300, 0.099, 0.127, 0.46, [-0.6, 0.54]);
      bloom(0.112, 0.65);
    } else if (name === 'focus') {
      air(0, 440, 2980, 0.084, 0.24, 0.54, [-0.57, 0.52]);
      sparkles(0.034, 0.34, [72, 79, 84, 91], 0.087);
    } else if (name === 'swipe') {
      panDirection *= -1;
      air(0, 820, 4200, 0.094, 0.128, 0.55, [-0.56 * panDirection, 0.65 * panDirection]);
      crystal(0.087, panDirection === 1 ? 84 : 79, 0.054, 0.45 * panDirection, 1.55);
      crystal(0.158, panDirection === 1 ? 91 : 88, 0.036, 0.69 * panDirection, 1.18);
    } else if (name === 'spread') {
      air(0, 2480, 450, 0.131, 0.116, 0.87, [0.23, -0.62]);
      sparkles(0.001, 0.402, [88, 84, 79, 76, 72], 0.063);
    } else if (name === 'gather') {
      air(0, 250, 4670, 0.096, 0.9, 0.56, [-0.74, 0.56]);
      bend(0.04, 69.3, 277.2, 0.072, 0.81, 0.43, 0.86);
      sparkles(0.085, 0.78, [72, 76, 79, 84, 88, 91, 96], 0.071);
      [60, 67, 72, 84].forEach((n, i) => crystal(0.929 + 0.024 * i, n, 0.085, (i - 1.5) * 0.26, 3.1));
      bend(0.929, 183, 69.3, 0.128, 0.027, 1.49, 0.17);
    }
    if (!group.sources.size) {
      effects.delete(group);
      group.disconnect();
    }
  }
  function playPending() {
    if (!live || introOrigin === null) return;
    const elapsed = (performance.now() - introOrigin) / 1000;
    introOrigin = null;
    if (elapsed < 6.5) effect('intro', ctx.currentTime - elapsed);
  }
  function cue(name) {
    if (name === 'intro') {
      cancelFX();
      introOrigin = performance.now();
      playPending();
    } else if (live) effect(name, ctx.currentTime + 0.006);
  }
  function restart() {
    if (wanted) cue('intro');
  }

  // 离线导出和实时播放共用同一套乐器、音效和节拍。
  if (offline) {
    setup();
    return {
      render(duration, events = []) {
        volume.gain.setTargetAtTime(1, 0, 0.045);
        volume.gain.setValueAtTime(1, Math.max(0.1, duration - 1.55));
        volume.gain.linearRampToValueAtTime(0, duration);
        let at = 0.035;
        for (let bar = 0; at < duration; ++bar) at += playBar(bar % (2 * bars.length), at);
        effect('intro', 0);
        for (const [t, name] of events) effect(name, t);
        return ctx.startRendering();
      },
    };
  }
  // 提前排好下一小节，画面帧率波动时仍使用音频时钟保持节拍。
  function schedule() {
    const now = ctx.currentTime;
    if (next < now) next = now + 0.035;
    while (next < now + 1.4) {
      next += playBar(index, next);
      index = (index + 1) % (2 * bars.length);
    }
  }
  function update() {
    const active = wanted && ctx?.state === 'running';
    if (live === active) return;
    live = active;
    clearInterval(timer);
    volume.gain.setTargetAtTime(active ? 1 : 0, ctx.currentTime, active ? 0.045 : 0.07);
    if (active) {
      schedule();
      playPending();
      timer = setInterval(schedule, 220);
    }
    onChange(live);
  }
  function start() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    wanted = true;
    clearTimeout(suspension);
    try {
      if (!ctx || ctx.state === 'closed') {
        ctx = new Audio();
        next = 0;
        setup();
        ctx.onstatechange = update;
      }
      // 有的浏览器会在首次用户操作之前一直挂起 resume()。
      if (ctx.state !== 'running')
        ctx
          .resume()
          .then(update)
          .catch(() => {});
      update();
    } catch {
      onChange(false);
    }
  }
  function stop() {
    wanted = false;
    cancelFX();
    introOrigin = null;
    if (!ctx) return;
    update();
    clearTimeout(suspension);
    suspension = setTimeout(() => {
      if (!wanted && ctx.state === 'running') ctx.suspend().catch(() => {});
    }, 470);
  }
  return {
    start,
    stop,
    cue,
    restart,
    get playing() {
      return live;
    },
  };
}
