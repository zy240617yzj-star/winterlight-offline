// 只有本机相册清单写入 localStorage。各份相册都使用不同的 IndexedDB。
function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
}
function createShelf() {
  const data = document.getElementById('albumPayload');
  const hasGift = data.textContent.length > 0;
  const key = hasGift && /^[a-f0-9]{32}$/.test(data.dataset.id) ? data.dataset.id : 'base';
  const itemKey = 'winterlight-shelf-v1:' + key;
  const original = { id: key, name: hasGift ? '收到的圣诞树' : '我的相册' };
  const shelf = { original, rows: [original], active: key, memory: new Map(), saved: true };
  try {
    const meta = JSON.parse(localStorage.getItem(itemKey) || '{}');
    for (const x of meta.rows || []) {
      if (
        /^[a-f0-9]{32}$/.test(x.id) &&
        !shelf.rows.some((o) => o.id === x.id) &&
        typeof x.name === 'string'
      )
        shelf.rows.push({ id: x.id, name: x.name.slice(0, 40) });
    }
    if (shelf.rows.some((x) => x.id === meta.active)) shelf.active = meta.active;
  } catch {}
  shelf.write = () => {
    try {
      localStorage.setItem(itemKey, JSON.stringify({ active: shelf.active, rows: shelf.rows }));
      shelf.saved = true;
    } catch {
      shelf.saved = false;
    }
  };
  shelf.restore = async (lib) => {
    const id = shelf.active;
    if (shelf.memory.has(id)) return shelf.memory.get(id);
    const saved = await lib.load();
    if (hasGift && id === key) {
      const embedded = await readAlbum(await decodePayload(data.textContent));
      return embedded.concat(saved);
    }
    return saved;
  };
  return shelf;
}
async function decodePayload(base64) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw Error('文件中的相册数据不完整');
  const parts = [];
  for (let pos = 0; pos < base64.length; pos += 524288) {
    const bin = atob(base64.slice(pos, pos + 524288)),
      bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    parts.push(bytes);
  }
  return new Blob(parts);
}
function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => reject(Error('照片过大，请分批导出'));
    reader.readAsDataURL(blob);
  });
}
async function openTransfer(file, progress) {
  if ((await file.slice(0, 11).text()) === albumMagic) return readAlbum(file, progress);
  // HTML 仅当作文本读取，既不加载网页也不执行其中的任何脚本。
  const source = await file.text();
  const tag = '<script id="albumPayload" type="application/octet-stream" data-id="';
  const start = source.indexOf(tag);
  if (start < 0) throw Error('请选择由星光圣诞树导出的 .winterlight 或 HTML 文件');
  const a = source.indexOf('>', start + tag.length),
    b = source.indexOf('<', a + 1);
  if (a < 0 || b < 0) throw Error('相册文件不完整');
  if (b === a + 1) throw Error('这是一个未附照片的网页，请选择带照片的副本');
  return readAlbum(await decodePayload(source.slice(a + 1, b)), progress);
}
// 每次都用干净的程序外壳生成文件，避免复制界面、缓存、用户文件名或前一次分享的照片。
async function portablePage(items) {
  const shell = $('pageSketch').textContent;
  const page = new TextDecoder().decode(Uint8Array.from(atob(shell), (c) => c.charCodeAt(0)));
  const values = {
    CSS: $('winter-css').textContent,
    KEY: randomKey(),
    PHOTOS: items.length ? await toBase64(makeAlbum(items)) : '',
    PROGRAM: $('winter-app').textContent,
    PICTURES: $('samples').getAttribute('src'),
    SHELL: shell,
    LICENSES: $('licenses').textContent,
  };
  const parts = page.split(/@@([A-Z]+)@@/).map((part, i) => (i % 2 ? values[part] : part));
  return new Blob(parts, { type: 'text/html;charset=utf-8' });
}
function saveLocal(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.download = name;
  a.href = url;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 90000);
}
async function setupInstallation() {
  const el = $('offlineState');
  const local = location.protocol === 'file:';
  if (local || $('albumPayload').textContent) {
    el.textContent = '独立网页 · 照片只保存在本机';
    return;
  }
  if (!window.isSecureContext || !('serviceWorker' in navigator)) {
    el.textContent = '下载独立网页即可离线使用';
    return;
  }
  for (const [rel, href] of [
    ['manifest', 'manifest.webmanifest'],
    ['apple-touch-icon', 'apple-touch-icon.png'],
  ]) {
    const link = document.createElement('link');
    link.rel = rel;
    link.href = './' + href;
    document.head.appendChild(link);
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    $('installHere').hidden = false;
    $('installHere').onclick = async () => {
      try {
        await e.prompt();
        await e.userChoice;
      } finally {
        $('installHere').hidden = true;
      }
    };
  });
  el.textContent = '正在准备离线资源…';
  const timeout = setTimeout(() => (el.textContent = '暂未确认缓存，请下载独立网页备份'), 35000);
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
    const registration = await navigator.serviceWorker.ready;
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => {
      clearTimeout(timeout);
      ch.port1.close();
      el.textContent = e.data.ready ? '已可离线使用 · 照片只存本机' : '请下载独立网页以便离线使用';
    };
    registration.active.postMessage({ type: 'WINTERLIGHT_STATUS' }, [ch.port2]);
  } catch {
    clearTimeout(timeout);
    el.textContent = '未能缓存，请下载独立网页备份';
  }
}
function attachSharing() {
  const modal = $('sharing'),
    choices = $('choices'),
    status = $('exportStatus'),
    select = $('collections');
  let chosen = new Set(),
    busy = false;
  const native = typeof navigator.canShare === 'function' && typeof navigator.share === 'function';
  function refreshCount() {
    $('chosen').textContent = '已选 ' + chosen.size + ' / ' + album.length + ' 张';
    $('pickAll').textContent = chosen.size === album.length ? '取消全选' : '全选';
    $('give').disabled = $('saveAlbum').disabled = busy || !chosen.size;
    $('saveWeb').querySelector('span').textContent = chosen.size ? '下载含照片的 HTML' : '下载无个人照片的 HTML';
    $('give').hidden = !native;
    if (native) {
      try {
        const probe = new File(['a'], 'test.winterlight', { type: 'application/octet-stream' });
        $('give').hidden = !navigator.canShare({ files: [probe] });
      } catch {
        $('give').hidden = true;
      }
    }
  }
  function syncModal(message = '') {
    select.replaceChildren(
      ...shelf.rows.map((o) => new Option(o.name, o.id, false, o.id === shelf.active)),
    );
    $('pickerBox').hidden = $('saveOptions').hidden = !custom;
    $('emptyLibrary').hidden = custom;
    $('eraseLocal').hidden = shelf.active === shelf.original.id && (!custom || shelf.active !== 'base');
    $('eraseLocal').textContent = shelf.active === 'base' ? '清空本机相册' : '删除本机副本';
    status.textContent =
      message || (memoryOnly || !shelf.saved ? '浏览器未保存全部照片，关闭前请先导出。' : '');
    chosen = new Set();
    choices.replaceChildren();
    if (custom) {
      album.forEach((o, i) => {
        chosen.add(i);
        const button = document.createElement('button'),
          img = document.createElement('img');
        img.src = o.thumb;
        img.alt = '';
        img.loading = 'lazy';
        button.innerHTML = '<svg><use href="#i-check"/></svg>';
        button.prepend(img);
        button.setAttribute('aria-pressed', 'true');
        button.setAttribute('aria-label', '照片 ' + (i + 1));
        button.onclick = () => {
          if (busy) return;
          if (chosen.has(i)) chosen.delete(i);
          else chosen.add(i);
          button.setAttribute('aria-pressed', String(chosen.has(i)));
          refreshCount();
        };
        choices.append(button);
      });
    }
    refreshCount();
  }
  function locked(state) {
    busy = state;
    for (const id of [
      'saveWeb',
      'collections',
      'pickAll',
      'readCopy',
      'newCollection',
      'eraseLocal',
      'addHere',
      'dismiss',
    ])
      $(id).disabled = state;
    refreshCount();
  }
  async function loadInto(id) {
    const previous = shelf.active;
    if (memoryOnly && custom) shelf.memory.set(previous, album);
    shelf.active = id;
    let items,
      lib = createLibrary(id);
    try {
      items = await shelf.restore(lib);
    } catch (e) {
      shelf.active = previous;
      throw e;
    }
    library = lib;
    memoryOnly = shelf.memory.has(id);
    shelf.write();
    custom = items.length > 0;
    album = custom ? items : samples;
    resetModes();
    hang();
    syncModal();
  }
  async function duplicate(items) {
    if (busy) return;
    locked(true);
    try {
      const id = randomKey(),
        lib = createLibrary(id);
      const label = items.length ? '收到的相册' : '本机相册';
      let k = 1;
      while (shelf.rows.some((o) => o.name === label + ' ' + k)) k++;
      if (items.length) {
        try {
          await lib.save(items);
        } catch {
          shelf.memory.set(id, items);
        }
      }
      shelf.rows.push({ id, name: label + ' ' + k });
      await loadInto(id);
      if (items.length) {
        modal.close();
        toast(
          '已独立导入 ' +
            items.length +
            ' 张。原相册已保留。' +
            (memoryOnly || !shelf.saved ? '本次导入请另存备份。' : ''),
          4500,
        );
      } else syncModal('已新建本机相册。可从上方切换回之前的相册。');
    } catch (e) {
      status.textContent = e.message;
    } finally {
      locked(false);
    }
  }
  $('share').onclick = async () => {
    await loaded;
    if (importing) return toast('请等待照片添加完成');
    if (gestures.active || cameraState === 'starting') gestures.stop();
    syncModal();
    modal.showModal();
    modal.scrollTop = 0;
  };
  modal.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  $('dismiss').onclick = () => modal.close();
  modal.onclick = (e) => {
    if (!busy && e.target === modal) modal.close();
  };
  modal.addEventListener('close', () => {
    before = performance.now();
    choices.replaceChildren();
  });
  $('addHere').onclick = () => {
    modal.close();
    $('files').click();
  };
  $('newCollection').onclick = () => duplicate([]);
  select.onchange = async () => {
    if (busy) return;
    locked(true);
    try {
      await loadInto(select.value);
      modal.close();
      toast('已切换相册');
    } catch (e) {
      status.textContent = e.message;
      select.value = shelf.active;
    } finally {
      locked(false);
    }
  };
  $('eraseLocal').onclick = async () => {
    if (
      busy ||
      !confirm('将删除当前相册在本机保存的照片。其他相册、原图及已分享的文件都不受影响。继续吗？')
    )
      return;
    locked(true);
    try {
      const id = shelf.active;
      await library.clear();
      shelf.memory.delete(id);
      memoryOnly = false;
      if (id !== shelf.original.id) shelf.rows = shelf.rows.filter((o) => o.id !== id);
      await loadInto(shelf.original.id);
      status.textContent = '已删除本机保存的副本。';
    } catch {
      status.textContent = '浏览器未能清空该相册。';
    } finally {
      locked(false);
    }
  };
  $('pickAll').onclick = () => {
    if (busy) return;
    const active = chosen.size !== album.length;
    chosen.clear();
    Array.from(choices.children).forEach((el, i) => {
      el.setAttribute('aria-pressed', String(active));
      if (active) chosen.add(i);
    });
    refreshCount();
  };
  $('readCopy').onclick = () => $('incoming').click();
  $('incoming').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || busy) return;
    locked(true);
    status.textContent = '正在读取离线相册…';
    let items;
    try {
      items = await openTransfer(
        file,
        (i, n) => (status.textContent = '正在导入 ' + i + ' / ' + n + ' 张'),
      );
    } catch (e) {
      status.textContent = e.message || '文件读取失败，请选择有效的离线相册';
    } finally {
      locked(false);
    }
    if (items?.length) await duplicate(items);
  };
  async function give(format) {
    if (busy) return;
    const items = custom ? album.filter((o, i) => chosen.has(i)) : [];
    if (!items.length && format !== 'html') return;
    const tag = 'Winterlight-' + items.length + '-' + randomKey().slice(0, 6);
    locked(true);
    try {
      status.textContent = '正在本机生成文件…';
      if (format === 'html') {
        const blob = await portablePage(items);
        saveLocal(blob, tag + '.html');
      } else {
        const blob = makeAlbum(items),
          name = tag + '.winterlight';
        if (format === 'share' && native) {
          const f = new File([blob], name, { type: blob.type });
          if (navigator.canShare({ files: [f] })) {
            try {
              await navigator.share({ files: [f] });
              status.textContent = '分享完成。之后的改动不会同步。';
              return;
            } catch (e) {
              if (e.name === 'AbortError') {
                status.textContent = '已取消分享';
                return;
              }
            }
          }
        }
        saveLocal(blob, name);
      }
      status.textContent =
        '已请求保存' +
        (items.length ? ' ' + items.length + ' 张照片的' : '空白') +
        '副本。请在下载记录或「文件」中确认。';
    } catch (e) {
      status.textContent = e.message || '操作失败，请尝试分批保存';
    } finally {
      locked(false);
    }
  }
  $('saveAlbum').onclick = () => give('album');
  $('give').onclick = () => give('share');
  $('saveWeb').onclick = () => give('html');
  setupInstallation();
}
