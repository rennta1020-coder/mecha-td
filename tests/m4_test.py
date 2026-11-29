# M4：ショップ・分解と強化・機体の解放と固有スキル・デバッグ画面・6段階レアリティ・古いセーブの移行
import asyncio, os
from playwright.async_api import async_playwright
URL = "http://localhost:8765/"
OUT = "tests/shots"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

# M3 時代のセーブ（unique 欄あり、通貨なし）
OLD_SAVE = """() => localStorage.setItem('mecha-td-save-v1', JSON.stringify({ version: 1,
  items: [{ id: 'start-mg', base: 'mg', rarity: 'common', ilvl: 1, affixes: {}, unique: null },
          { id: 'start-legsStd', base: 'legsStd', rarity: 'common', ilvl: 1, affixes: {}, unique: null },
          { id: 'start-genStd', base: 'genStd', rarity: 'common', ilvl: 1, affixes: {}, unique: null },
          { id: 'old1', base: 'laser', rarity: 'legendary', ilvl: 5, affixes: { damage: 0.1 }, unique: 'pierce3' }],
  equipped: { main: 'old1', sub: null, legs: 'start-legsStd', gen: 'start-genStd', mod1: null, mod2: null },
  credits: 0, stats: { runs: 3, wins: 1 } }))"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate(OLD_SAVE)
        await pg.goto(URL + "?r=1&stage=1#debug"); await pg.wait_for_timeout(400)
        g = lambda e: pg.evaluate(f"(()=>{{const g=window.__game;return {e};}})()")
        sv = lambda e: pg.evaluate(f"(()=>{{const s=JSON.parse(localStorage.getItem('mecha-td-save-v1'));return {e};}})()")

        await pg.click("#btn-garage"); await pg.wait_for_timeout(200)
        print("migrated equip:", await pg.text_content(".equip-list"))
        print("tabs:", await pg.evaluate("[...document.querySelectorAll('#garage-tabs .tab')].map(t => t.textContent).join(',')"))

        # デバッグ：ユニーク×5、全種類のユニーク、通貨
        await pg.click("#garage-tabs .tab >> text=デバッグ")
        await pg.click(".small-btn >> text=ユニーク×5"); await pg.wait_for_timeout(100)
        print("debug msg:", await pg.text_content("#debug-msg"))
        await pg.select_option(".debug-field select >> nth=0", "railgun")
        await pg.select_option(".debug-field select >> nth=1", "legendary")
        await pg.fill(".debug-field input", "20")
        await pg.click(".small-btn >> text=生成"); await pg.wait_for_timeout(100)
        for t in ["クレジット +5000", "素材 +500", "コア結晶 +5"]:
            await pg.click(f".small-btn >> text={t}")
        await pg.screenshot(path=f"{OUT}/m4_debug.png")
        print("rarities:", await sv("s.items.map(i => i.rarity).filter(r => r === 'unique' || r === 'legendary').length"),
              "railgun L20:", await sv("s.items.some(i => i.base === 'railgun' && i.rarity === 'legendary' && i.ilvl === 20)"),
              "wallet:", await sv("[s.credits, s.materials, s.cores]"))
        print("unique sample:", await pg.evaluate("""import('/src/data/parts.js').then(({ describeItem }) => {
            const s = JSON.parse(localStorage.getItem('mecha-td-save-v1')); const u = s.items.find(i => i.rarity === 'unique');
            const d = describeItem(u); return d.name + ' / ' + d.lines.join(' / '); })"""))

        # ショップで買う
        await pg.click("#garage-tabs .tab >> text=ショップ"); await pg.wait_for_timeout(100)
        before = await sv("s.items.length")
        await pg.click(".part-card .buy >> nth=0"); await pg.wait_for_timeout(100)
        print("shop bought:", await sv("s.items.length") - before, "credits", await sv("s.credits"), "shop left", await sv("s.shop.items.length"))
        await pg.screenshot(path=f"{OUT}/m4_shop.png")

        # 分解・強化
        await pg.click("#garage-tabs .tab >> text=分解・強化"); await pg.wait_for_timeout(100)
        await pg.click(".inv-list .part-card >> nth=0"); await pg.wait_for_timeout(100)
        await pg.click(".part-card.selected .small-btn >> text=強化"); await pg.wait_for_timeout(100)
        await pg.click(".part-card.selected .small-btn >> text=強化"); await pg.wait_for_timeout(100)
        print("upgraded:", await pg.text_content(".part-card.selected .part-name"), "materials", await sv("s.materials"))
        await pg.screenshot(path=f"{OUT}/m4_forge.png")
        n = await sv("s.items.length")
        await pg.click(".small-btn >> text=一括分解"); await pg.click(".small-btn >> text=もう一度押すと分解")
        print("bulk dismantled:", n - await sv("s.items.length"), "materials", await sv("s.materials"))

        # 機体：砲撃型を解放（コア4）
        await pg.click("#garage-tabs .tab >> text=機体"); await pg.wait_for_timeout(100)
        await pg.click(".frame-card:has-text('砲撃型') .small-btn")
        print("frame:", await sv("[s.frame, s.frames.join(','), s.cores]"))
        await pg.screenshot(path=f"{OUT}/m4_frames.png")
        await pg.click("#garage-tabs .tab >> text=装備")
        print("module slots:", await pg.evaluate("document.querySelectorAll('.equip-list .equip-slot').length"), "credits before sortie", await sv("s.credits"))

        # 出撃してスキル（チャージ砲）を Q で撃つ
        await pg.click("#btn-garage-sortie"); await pg.wait_for_timeout(200)
        await pg.click("#btn-skip"); await pg.wait_for_timeout(9000)
        box = await pg.locator("#screen").bounding_box()
        e = await g("(() => { const es = g.scene.enemies; if (!es.length) return [300, 190]; const t = es.reduce((a, b) => a.x < b.x ? a : b); return [t.x, t.y]; })()")
        await pg.mouse.move(box["x"] + e[0] / 480 * box["width"], box["y"] + e[1] / 270 * box["height"])
        await g("(g.scene.player.skillTimer = 0, 0)")
        kills = await g("g.scene.stats.kills")
        await pg.keyboard.press("KeyQ"); await pg.wait_for_timeout(120)
        await pg.screenshot(path=f"{OUT}/m4_beam.png")
        await pg.wait_for_timeout(300)
        print("skill:", await g("g.scene.lo.skill.name"), "cooldown now", await g("Math.round(g.scene.player.skillTimer)"), "kills", kills, "->", await g("g.scene.stats.kills"))
        for _ in range(24):
            if await g("g.scene.state") in ("won", "lost"): break
            if await g("g.scene.state") == "prep": await pg.click("#btn-skip")
            await pg.keyboard.press("KeyN"); await pg.wait_for_timeout(250)
        await pg.wait_for_timeout(2500)
        print("result:", await pg.text_content("#result-stats"))
        print("after run wallet:", await sv("[s.credits, s.cores, s.stats.wins, s.stats.bestWave]"))

        # iPhone：ガレージのタブとスキルボタン
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
        await mp.goto(URL + "?stage=1"); await mp.wait_for_timeout(300)
        await mp.tap("#btn-garage"); await mp.wait_for_timeout(100)
        for _ in range(5): await mp.tap("#garage-title")
        print("iphone debug tab after 5 taps:", await mp.locator("#garage-tabs .tab >> text=デバッグ").count())
        await mp.tap("#garage-tabs .tab >> text=デバッグ"); await mp.tap(".small-btn >> text=全種類のユニーク")
        await mp.tap("#garage-tabs .tab >> text=装備"); await mp.wait_for_timeout(100)
        await mp.screenshot(path=f"{OUT}/m4_iphone_garage.png")
        await mp.tap("#garage-tabs .tab >> text=機体"); await mp.wait_for_timeout(100)
        await mp.screenshot(path=f"{OUT}/m4_iphone_frames.png")
        await mp.tap("#btn-garage-sortie"); await mp.wait_for_timeout(300)
        await mp.tap("#btn-skip"); await mp.wait_for_timeout(500)
        await mp.evaluate("window.__game.scene.player.skillTimer = 0")
        await mp.tap("#btn-skill"); await mp.wait_for_timeout(200)
        print("iphone skill used:", await mp.evaluate("window.__game.scene.player.skillTimer > 0"))
        await mp.screenshot(path=f"{OUT}/m4_iphone_battle.png")
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
