// ドット絵を「文字の格子＋パレット」で定義し、キャンバス画像に変換する。
// 1文字＝1ドット。'.' は透明。

const cache = new Map();

export function makeSprite(name, rows, palette) {
  if (cache.has(name)) return cache.get(name);
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows.at(y);
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const hex = palette[ch];
      if (!hex) throw new Error(`sprite ${name}: 未定義の色 '${ch}'`);
      const i = (y * w + x) * 4;
      img.data[i] = parseInt(hex.slice(1, 3), 16);
      img.data[i + 1] = parseInt(hex.slice(3, 5), 16);
      img.data[i + 2] = parseInt(hex.slice(5, 7), 16);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cache.set(name, c);
  return c;
}

/** 大きな絵（ボスなど）を、整数座標の四角形を組み合わせて描く */
export function makeCanvasSprite(name, w, h, draw) {
  if (cache.has(name)) return cache.get(name);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  cache.set(name, c);
  return c;
}

/** 被弾時の白フラッシュ用に、同じ形を単色で塗った画像を作る */
export function makeSilhouette(name, sprite, color = '#ffffff') {
  const key = `${name}#silhouette`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = sprite.width;
  c.height = sprite.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(sprite, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  cache.set(key, c);
  return c;
}
