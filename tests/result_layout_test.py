# 結果画面：回収パーツが多くても、どの画面サイズでもボタンが画面内にあり押せること
import asyncio, os
from playwright.async_api import async_playwright
URL = "http://localhost:8765/"
OUT = "tests/shots"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

FORCE_WIN = """(n) => import('/src/data/parts.js').then(({ generateItem }) => {
  const g = window.__game; g.startBattle(); const sc = g.scene;
  for (let i = 0; i < n; i++) sc.loot.push(generateItem(Math.random, { ilvl: 8, minRarity: i % 5 }));
  sc.waveIndex = sc.totalWaves - 1; sc.state = 'wave'; sc.spawnQueue = []; sc.enemies = [];
})"""

CHECK = """() => {
  const ids = ['btn-retry', 'btn-result-garage'];
  return ids.map((id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const inside = r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
    const hit = document.elementFromPoint(cx, cy);
    return `${id}: inside=${inside} clickable=${hit && hit.closest('#' + id) !== null}`;
  }).join(' | ');
}"""

CASES = [
    ("pc", dict(viewport={"width": 1280, "height": 720})),
    ("pc_small", dict(viewport={"width": 900, "height": 420})),
    ("iphone_rotated_app", dict(viewport={"width": 390, "height": 700}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)),
    ("iphone_rotated", dict(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)),
    ("iphone_landscape_safari", dict(viewport={"width": 750, "height": 340}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)),
]

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for name, opts in CASES:
            ctx = await b.new_context(**opts)
            pg = await ctx.new_page()
            await pg.goto(URL); await pg.wait_for_timeout(300)
            await pg.evaluate(FORCE_WIN, 14)
            await pg.wait_for_timeout(1500)
            print(name, await pg.evaluate(CHECK))
            await pg.screenshot(path=f"{OUT}/result_{name}.png")
            await ctx.close()
        await b.close()
asyncio.run(main())
