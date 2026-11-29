# 分解：レア度を選んだ一括分解・強化済みを残す・複数選択でまとめて分解・装備中は対象外
import asyncio
from playwright.async_api import async_playwright
URL = "http://localhost:8765/?stage=1&nosw"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
SEED = """import('/src/data/parts.js').then(({ generateItem }) => {
  const s = window.__game.save;
  for (let r = 0; r < 6; r++) for (let i = 0; i < 3; i++) { const it = generateItem(Math.random, { rarity: r, ilvl: 5 }); if (r === 0 && i === 0) it.up = 2; s.items.push(it); }
  localStorage.setItem('mecha-td-save-v1', JSON.stringify(s));
})"""
COUNT = """(() => { const s = window.__game.save; const eq = new Set(Object.values(s.equipped).filter(Boolean));
  const c = [0,0,0,0,0,0]; const R = ['common','uncommon','rare','epic','legendary','unique'];
  for (const it of s.items) if (!eq.has(it.id)) c[R.indexOf(it.rarity)]++; return { counts: c.join('/'), materials: s.materials, total: s.items.length, equipped: [...eq].every(id => s.items.some(i => i.id === id)) }; })()"""

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720}); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.goto(URL + "&r=1"); await pg.wait_for_timeout(300)
        await pg.evaluate(SEED); await pg.goto(URL + "&r=2"); await pg.wait_for_timeout(300)
        await pg.click("#btn-garage"); await pg.click(".tab >> text=分解・強化"); await pg.wait_for_timeout(150)
        print("最初（未装備：コ/ア/レ/エ/レジェ/ユ）:", await pg.evaluate(COUNT))
        # コモン・アンコモン（初期）＋レアを選んで一括分解。強化済み（+2のコモン）は残る
        await pg.click(".rarity-chip >> nth=2"); await pg.wait_for_timeout(100)
        label = await pg.text_content(".bulk-box > .small-btn"); print("ボタン:", label)
        await pg.click(".bulk-box > .small-btn"); await pg.click(".bulk-box > .small-btn"); await pg.wait_for_timeout(150)
        print("一括分解のあと:", await pg.evaluate(COUNT))
        # レジェンダリーを選ぶと警告が出る
        await pg.click(".rarity-chip >> nth=4"); await pg.wait_for_timeout(100)
        print("警告:", await pg.evaluate("document.querySelector('.bulk-warn')?.textContent ?? 'なし'"))
        await pg.click(".rarity-chip >> nth=4")
        # 複数選択：エピック2つとユニーク1つを選んで分解
        await pg.click(".multi-row .small-btn >> text=複数選択"); await pg.wait_for_timeout(100)
        ids = await pg.evaluate("""(() => { const s = window.__game.save; const eq = new Set(Object.values(s.equipped).filter(Boolean));
          return [...document.querySelectorAll('.inv-list .part-card')].map((c, i) => [i, c.querySelector('.part-meta').textContent, c.classList.contains('equipped')]); })()""")
        pick = [i for i, meta, eq in ids if not eq and "エピック" in meta][:2] + [i for i, meta, eq in ids if not eq and "ユニーク" in meta][:1]
        eqIdx = [i for i, meta, eq in ids if eq][:1]
        for i in pick + eqIdx: await pg.click(f".inv-list .part-card >> nth={i}"); await pg.wait_for_timeout(60)
        print("選択:", await pg.text_content(".multi-count"))
        await pg.screenshot(path="tests/shots/dismantle_pc.png")
        await pg.click(".multi-row .small-btn >> text=選んだパーツを分解"); await pg.click(".multi-row .small-btn >> text=もう一度押すと分解"); await pg.wait_for_timeout(150)
        print("複数選択で分解のあと:", await pg.evaluate(COUNT))
        # iPhone（回転表示）
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
        await mp.goto(URL); await mp.evaluate(SEED); await mp.goto(URL + "&r=3"); await mp.wait_for_timeout(300)
        await mp.tap("#btn-garage"); await mp.tap(".tab >> text=分解・強化"); await mp.tap(".multi-row .small-btn >> text=複数選択")
        await mp.tap(".inv-list .part-card >> nth=1"); await mp.tap(".inv-list .part-card >> nth=2"); await mp.wait_for_timeout(150)
        print("iPhone 選択:", await mp.text_content(".multi-count"))
        await mp.screenshot(path="tests/shots/dismantle_iphone.png")
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
