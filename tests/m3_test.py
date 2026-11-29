# M3：ガレージ（装備の付け替え・重量）、ドロップと回収、セーブ、タレット強化とバリア
import asyncio, os
from playwright.async_api import async_playwright
URL = "http://localhost:8765/"
OUT = "tests/shots"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

# テスト用：いろいろなパーツを持たせたセーブデータを作る
SEED_SAVE = """() => {
  return import('/src/data/parts.js').then(({ generateItem, starterLoadout }) => {
    let s = 42; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const { items, equipped } = starterLoadout();
    for (const base of ['laser', 'shotgun', 'railgun', 'missile', 'grenade', 'legsLight', 'legsHeavy', 'genCap', 'genShield', 'module', 'module'])
      items.push(generateItem(rng, { baseKey: base, ilvl: 4, minRarity: 1 + Math.floor(rng() * 4) }));
    localStorage.setItem('mecha-td-save-v1', JSON.stringify({ version: 1, items, equipped, credits: 0, stats: { runs: 0, wins: 0 } }));
    return items.length;
  });
}"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)
        print("seeded items", await pg.evaluate(SEED_SAVE))
        await pg.goto(URL + "?debug=1&stage=1"); await pg.wait_for_timeout(400)
        g = lambda e: pg.evaluate(f"(()=>{{const g=window.__game;return {e};}})()")

        # ガレージ：主武器をレールガン、副武器をミサイル、脚を重量脚に
        await pg.click("#btn-garage"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f"{OUT}/m3_garage.png")
        await pg.click(".inv-list .part-card >> text=レールガン"); await pg.wait_for_timeout(100)
        await pg.click(".equip-list button >> nth=1"); await pg.click(".inv-list .part-card >> text=追尾ミサイル")
        await pg.click(".equip-list button >> nth=2"); await pg.click(".inv-list .part-card >> text=重量脚")
        await pg.click(".equip-list button >> nth=4"); await pg.click(".inv-list .part-card >> nth=0")
        print("summary:", (await pg.text_content(".summary")))
        await pg.screenshot(path=f"{OUT}/m3_garage_equipped.png")
        saved = await pg.evaluate("JSON.parse(localStorage.getItem('mecha-td-save-v1')).equipped")
        print("saved equipped:", saved)

        # 再読み込みしても装備が残っているか
        await pg.goto(URL + "?debug=1&stage=1"); await pg.wait_for_timeout(300)
        await pg.click("#btn-garage"); await pg.wait_for_timeout(100)
        print("after reload slot names:", await pg.evaluate("[...document.querySelectorAll('.equip-list b')].map(b => b.textContent).join(' / ')"))
        await pg.click("#btn-garage-sortie"); await pg.wait_for_timeout(200)
        print("loadout main", await g("g.scene.lo.main.look"), "sub", await g("g.scene.lo.sub?.look"), "legs", await g("g.scene.lo.look.legs"), "hp", await g("Math.round(g.scene.lo.maxHp)"))

        # タレット：設置 → 強化 → バリア
        for _ in range(3): await pg.keyboard.press("KeyM")
        await pg.click("#slots button >> nth=0"); await pg.click("#build-menu button >> text=対空砲")
        await pg.click("#slots button >> nth=0"); await pg.click("#build-menu button >> text=強化 Lv2")
        await pg.click("#slots button >> nth=1"); await pg.click("#build-menu button >> text=バリア発生器")
        await pg.click("#slots button >> nth=2"); await pg.wait_for_timeout(100)
        print("barrier offered twice?", await pg.locator("#build-menu button >> text=バリア発生器").count())
        await pg.click("#build-menu button >> text=対地機銃")
        print("turrets", await g("g.scene.turrets.map(t => t ? t.type + t.level : '-')"), "energy", await g("g.scene.energy"))
        await pg.screenshot(path=f"{OUT}/m3_prep_upgrade.png")

        # ボス戦まで進めて、バリアと装備の見た目を撮る
        for w in range(7):
            if await g("g.scene.state") == "prep": await pg.click("#btn-skip")
            await pg.wait_for_timeout(150)
            await pg.keyboard.press("KeyN"); await pg.wait_for_timeout(150)
        if await g("g.scene.state") == "prep": await pg.click("#btn-skip")
        box = await pg.locator("#screen").bounding_box()
        await pg.wait_for_timeout(14000)
        e = await g("g.scene.boss ? [g.scene.boss.x - 30, g.scene.boss.y] : [300, 180]")
        await pg.mouse.move(box["x"] + e[0] / 480 * box["width"], box["y"] + e[1] / 270 * box["height"])
        await pg.wait_for_timeout(2500)
        print("boss hp", await g("g.scene.boss ? Math.round(g.scene.boss.hp) : '-'"), "barrier", await g("g.scene.barrier && Math.round(g.scene.barrier.hp)"), "base", await g("Math.round(g.scene.baseHp)"))
        await pg.screenshot(path=f"{OUT}/m3_boss_barrier.png")
        # ボスを倒してドロップ → 回収 → 結果
        await g("(g.scene.boss.hp = 1, g.scene.boss.hit(999), 0)")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/m3_drop.png")
        await pg.keyboard.press("KeyN"); await pg.wait_for_timeout(3500)
        print("result:", await pg.text_content("#result-title"), "| loot:", await pg.text_content("#result-loot"))
        await pg.screenshot(path=f"{OUT}/m3_result.png")
        print("items after:", await pg.evaluate("JSON.parse(localStorage.getItem('mecha-td-save-v1')).items.length"))

        # iPhone（回転表示）でガレージ
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
        await mp.goto(URL); await mp.evaluate(SEED_SAVE); await mp.goto(URL + "?stage=1"); await mp.wait_for_timeout(300)
        await mp.tap("#btn-garage"); await mp.wait_for_timeout(200)
        await mp.tap(".equip-list button >> nth=0"); await mp.wait_for_timeout(100)
        await mp.screenshot(path=f"{OUT}/m3_iphone_garage.png")
        await mp.tap(".inv-list .part-card >> text=ショットガン"); await mp.wait_for_timeout(100)
        print("iphone equipped main:", await mp.evaluate("document.querySelector('.equip-list b').textContent"))
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
