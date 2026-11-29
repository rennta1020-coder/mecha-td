# すべてのドット絵を4倍で並べた一覧画像を作る（見た目の確認用）
import asyncio
from playwright.async_api import async_playwright
JS = """async () => {
  const { loadSprites } = await import('/src/gfx/sprites.js');
  const s = loadSprites();
  const names = Object.keys(s).filter((k) => !k.endsWith('Flash') && k !== 'drone');
  const c = document.createElement('canvas'); c.width = 1100; c.height = 560;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#2f456b'; ctx.fillRect(0, 0, c.width, c.height);
  let x = 10, y = 10, rowH = 0;
  ctx.font = '12px monospace'; ctx.fillStyle = '#fff';
  for (const n of names) {
    const img = s[n], w = img.width * 4, h = img.height * 4;
    if (x + w > c.width - 10) { x = 10; y += rowH + 24; rowH = 0; }
    ctx.drawImage(img, x, y, w, h); ctx.fillStyle = '#fff'; ctx.fillText(n, x, y + h + 14);
    x += Math.max(w, 70) + 16; rowH = Math.max(rowH, h);
  }
  return c.toDataURL();
}"""
async def main():
    import base64
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(); await pg.goto("http://localhost:8765/"); await pg.wait_for_timeout(300)
        data = await pg.evaluate(JS)
        open("tests/shots/sprites.png", "wb").write(base64.b64decode(data.split(",")[1]))
        await b.close()
asyncio.run(main())
