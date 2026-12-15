// .winterlight v1：11 字节 WINTERLIGHT + 版本字节 + 32 位照片数。
// 每张为 32 位长度、CRC32、JPEG 字节。整数均为小端，无文件名、缩略图或脚本。
const albumMagic = 'WINTERLIGHT';
const albumCRC = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let n = i;
    for (let b = 0; b < 8; b++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    table[i] = n;
  }
  return (bytes) => {
    let n = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) n = table[(n ^ bytes[i]) & 255] ^ (n >>> 8);
    return (n ^ 0xffffffff) >>> 0;
  };
})();

function albumCheck(valid) {
  if (!valid) throw new Error('相册文件无效或已损坏，请重新导出');
}

// 本页导入图片时已按正确朝向重绘为最长边 1600 像素的 JPEG。
// 解码前检查尺寸和边界，导出时移除 APP、EXIF、评论等元数据段。
function albumJPEG(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  albumCheck(bytes.length >= 32 && bytes.length <= 8 * 1024 * 1024 && view.getUint16(0) === 0xffd8);
  let pos = 2,
    dest = 2,
    sized = false,
    scan = false;
  while (pos < bytes.length) {
    const start = pos;
    albumCheck(bytes[pos++] === 255);
    while (bytes[pos] === 255) pos++;
    const tag = bytes[pos++];
    if (tag === 0xd9) {
      albumCheck(pos === bytes.length && sized && scan);
      bytes.copyWithin(dest, start, pos);
      return bytes.subarray(0, dest + pos - start);
    }
    albumCheck(pos + 2 <= bytes.length);
    const len = view.getUint16(pos);
    albumCheck(len >= 2 && pos + len <= bytes.length);
    if ((tag >= 0xe0 && tag <= 0xef) || tag === 0xfe) {
      pos += len;
      continue;
    }
    if (tag === 0xc0 || tag === 0xc1 || tag === 0xc2) {
      albumCheck(!sized && len >= 11 && bytes[pos + 2] === 8);
      const h = view.getUint16(pos + 3),
        w = view.getUint16(pos + 5);
      albumCheck(w > 0 && h > 0 && Math.max(w, h) <= 1600);
      sized = true;
    } else albumCheck([0xc4, 0xda, 0xdb, 0xdd].includes(tag));
    pos += len;
    if (tag === 0xda) {
      albumCheck(sized);
      scan = true;
      // 跳过熵编码中的转义字节和重启标记，兼容多次扫描的渐进 JPEG。
      for (;;) {
        pos = bytes.indexOf(255, pos);
        albumCheck(pos >= 0 && pos + 1 < bytes.length);
        const next = bytes[pos + 1];
        if (next !== 0 && (next < 0xd0 || next > 0xd7)) break;
        pos += 2;
      }
    }
    if (dest !== start) bytes.copyWithin(dest, start, pos);
    dest += pos - start;
  }
  albumCheck(false);
}

function makeAlbum(items) {
  if (!Array.isArray(items) || !items.length) throw new Error('请先添加照片');
  const header = new Uint8Array(16);
  header.set(new TextEncoder().encode(albumMagic));
  header[11] = 1;
  new DataView(header.buffer).setUint32(12, items.length, true);
  const parts = [header],
    prefix = 'data:image/jpeg;base64,';
  for (const item of items) {
    if (!item?.src?.startsWith(prefix)) throw new Error('相册中包含无法导出的照片');
    const data = item.src.slice(prefix.length);
    let bytes;
    if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(data);
    else {
      const raw = atob(data);
      bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    }
    const jpeg = albumJPEG(bytes);
    const info = new DataView(new ArrayBuffer(8));
    info.setUint32(0, jpeg.length, true);
    info.setUint32(4, albumCRC(jpeg), true);
    parts.push(new Blob([info, jpeg]));
  }
  return new Blob(parts, { type: 'application/octet-stream' });
}

async function readAlbum(file, onProgress) {
  albumCheck(file instanceof Blob && file.size >= 16);
  let offset = 0;
  async function read(n) {
    const start = offset;
    offset += n;
    albumCheck(offset <= file.size);
    const buffer = await file.slice(start, offset).arrayBuffer();
    albumCheck(buffer.byteLength === n);
    return new DataView(buffer);
  }
  const header = await read(16);
  albumCheck(new TextDecoder().decode(new Uint8Array(header.buffer, 0, 11)) === albumMagic);
  if (header.getUint8(11) !== 1) throw new Error('不支持此相册版本，请使用新版网页打开');
  const count = header.getUint32(12, true);
  albumCheck(count > 0 && count * 40 <= file.size - 16);
  const items = [],
    canvas = document.createElement('canvas');
  // 每次只读取并解码一张，保留 JPEG 原像素，不反复压缩整张照片。
  for (let i = 1; i <= count; i++) {
    const info = await read(8),
      len = info.getUint32(0, true);
    albumCheck(len >= 32 && len <= 8 * 1024 * 1024);
    const jpeg = new Uint8Array((await read(len)).buffer);
    albumCheck(albumCRC(jpeg) === info.getUint32(4, true) && albumJPEG(jpeg).length === len);
    const src = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('相册读取失败，请重新选择文件'));
      reader.readAsDataURL(new Blob([jpeg], { type: 'image/jpeg' }));
    });
    const image = new Image();
    try {
      image.src = src;
      await image.decode();
      const w = image.naturalWidth,
        h = image.naturalHeight;
      const scale = Math.min(1, 192 / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      items.push({ src, thumb: canvas.toDataURL('image/jpeg', 0.85), name: '照片 ' + i });
    } catch {
      throw new Error('相册中的照片无法解码，请重新导出');
    } finally {
      image.removeAttribute('src');
      canvas.width = canvas.height = 1;
    }
    onProgress?.(i, count);
  }
  albumCheck(offset === file.size);
  return items;
}
