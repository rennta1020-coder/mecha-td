// 3x5 ドットの小さな文字（英数字と一部の記号）。HUD をくっきり表示するため。
// 日本語の文章は HTML の重ね表示で出す。

const G = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111',
  4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010',
  8: '111101111101111', 9: '111101111001111',
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
  E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
  Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  '/': '001001010100100', ':': '000010000010000', '-': '000000111000000', '+': '000010111010000',
  '.': '000000000000010', '%': '101001010100101', '!': '010010010000010', ' ': '000000000000000',
};

/** 文字列の幅（ドット）。1文字 3 ドット＋間隔 1 ドット */
export function textWidth(text, size = 1) {
  return Math.max(0, text.length * 4 - 1) * size;
}

/**
 * @param align 'left' | 'center' | 'right'
 * @param shadow 影の色（null で影なし）
 */
export function drawText(ctx, text, x, y, { color = '#e8ecf5', size = 1, align = 'left', shadow = '#0b0e17' } = {}) {
  const str = String(text).toUpperCase();
  let left = Math.round(x);
  if (align === 'center') left = Math.round(x - textWidth(str, size) / 2);
  if (align === 'right') left = Math.round(x - textWidth(str, size));
  const top = Math.round(y);
  if (shadow) paint(ctx, str, left + size, top + size, shadow, size);
  paint(ctx, str, left, top, color, size);
}

function paint(ctx, str, left, top, color, size) {
  ctx.fillStyle = color;
  for (let i = 0; i < str.length; i++) {
    const g = G[str[i]] ?? G[' '];
    for (let p = 0; p < 15; p++) {
      if (g[p] !== '1') continue;
      ctx.fillRect(left + (i * 4 + (p % 3)) * size, top + Math.floor(p / 3) * size, size, size);
    }
  }
}
