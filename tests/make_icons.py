# アプリのアイコン（PWA・ホーム画面用）を、ゲームの自機のドット絵から作る
import asyncio, base64
from playwright.async_api import async_playwright
JS = r"""async ([size, pad]) => {
  const { loadSprites } = await import('/src/gfx/sprites.js');
  const sp = loadSprites();
  const s = sp['player_std_std'];
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  // 背景：夜空の帯と地面
  const bands = ['#0e1530', '#16213f', '#1c2a4d', '#24365c', '#2f456b'];
  bands.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, (i * size) / bands.length, size, size / bands.length + 1); });
  g.fillStyle = '#2b2f3a'; g.fillRect(0, size * 0.78, size, size);
  g.fillStyle = '#5a6275'; g.fillRect(0, size * 0.78, size, Math.max(1, size / 64));
  // 自機：整数倍で大きく
  const inner = size * (1 - pad * 2);
  const k = Math.floor(inner * 0.62 / Math.max(s.width, s.height));
  const w = s.width * k, h = s.height * k;
  const cx = Math.round(size / 2 - w * 0.4);
  g.drawImage(s, Math.round(cx - w / 2), Math.round(size * 0.78 - h), w, h);
  // 腕の銃（ゲームのマシンガンと同じ配色）と銃口の光
  const top = size * 0.78 - h, gy = Math.round(top + h * 0.42), gx = cx;
  g.fillStyle = '#151a26'; g.fillRect(gx - k, gy - k, Math.round(w * 0.78) + 2 * k, k * 5);
  g.fillStyle = '#6b7487'; g.fillRect(gx, gy, Math.round(w * 0.78), k * 3);
  g.fillStyle = '#a5adbd'; g.fillRect(gx, gy, Math.round(w * 0.78), k);
  const tip = gx + Math.round(w * 0.78) + k;
  g.fillStyle = '#ffd44d'; g.fillRect(tip, gy - k, k * 3, k * 5); g.fillRect(tip + k * 3, gy + k, k * 2, k);
  g.fillStyle = '#fff4d6'; g.fillRect(tip + k, gy, k, k * 3);
  return c.toDataURL('image/png');
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(); await pg.goto("http://localhost:8765/?stage=1"); await pg.wait_for_timeout(300)
        for name, size, pad in [("icon-192", 192, 0.04), ("icon-512", 512, 0.04), ("icon-maskable-512", 512, 0.14), ("apple-touch-icon", 180, 0.04)]:
            url = await pg.evaluate(JS, [size, pad])
            open(f"icons/{name}.png", "wb").write(base64.b64decode(url.split(",")[1]))
            print(name)
        await b.close()
asyncio.run(main())
