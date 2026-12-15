function createLibrary(key = 'base') {
  // 自增键保留导入顺序。一次导入在同一个事务内完成，空间不足时整批回退到内存。
  function photos(mode, action) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(key === 'base' ? 'particle-christmas-photos' : 'winterlight-' + key, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('photos', { autoIncrement: true });
      open.onerror = () => reject(open.error);
      let blocked = false;
      open.onblocked = () => {
        blocked = true;
        reject(new Error('相册正在被其他窗口使用'));
      };
      open.onsuccess = () => {
        const db = open.result;
        if (blocked) return db.close();
        let tx, request;
        try {
          tx = db.transaction('photos', mode);
          tx.oncomplete = () => resolve(request?.result);
          tx.onabort = () => reject(tx.error);
          request = action(tx.objectStore('photos'));
        } catch (err) {
          tx?.abort();
          reject(err);
        } finally {
          db.close();
        }
      };
    });
  }

  // 逐张解码并重绘，保留照片方向和纵横比，去除原始元数据。
  async function prepare(file) {
    const url = URL.createObjectURL(file);
    const image = new Image();
    const canvas = document.createElement('canvas');
    try {
      image.src = url;
      await image.decode();
      const w = image.naturalWidth,
        h = image.naturalHeight;
      if (!w || !h) throw new Error('无效图片');
      function resize(limit, quality) {
        const scale = Math.min(1, limit / Math.max(w, h));
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#102033';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL('image/jpeg', quality);
        if (data === 'data:,') throw new Error('图片转换失败');
        return data;
      }
      return { src: resize(1600, 0.9), thumb: resize(192, 0.85), name: file.name };
    } finally {
      URL.revokeObjectURL(url);
      image.removeAttribute('src');
      canvas.width = canvas.height = 1;
    }
  }

  async function add(files, onProgress) {
    const batch = Array.from(files);
    const items = [];
    for (let i = 0; i < batch.length; i++) {
      try {
        items.push(await prepare(batch[i]));
      } catch {
        /* 跳过损坏或浏览器无法解码的文件。 */
      }
      onProgress?.(i + 1, batch.length);
    }
    let saved = true;
    if (items.length) {
      try {
        await photos('readwrite', (store) => {
          for (const item of items) store.add(item);
        });
      } catch {
        saved = false;
      }
    }
    return { items, skipped: batch.length - items.length, saved };
  }

  return {
    save: (items) =>
      photos('readwrite', (store) => {
        for (const item of items) store.add(item);
      }),
    load: () => photos('readonly', (store) => store.getAll()).catch(() => []),
    add,
    clear: () => photos('readwrite', (store) => store.clear()),
  };
}
