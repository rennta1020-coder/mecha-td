# M2：防衛準備（タレット設置・拠点修理・予告）、敵全種、ボス、自機の被弾と再出撃
import asyncio, os
from playwright.async_api import async_playwright
URL = "http://localhost:8765/"
OUT = "tests/shots"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

async def main():
    os.makedirs(OUT, exist_ok=True)
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL + "?debug=1&stage=1"); await pg.wait_for_timeout(400)
        g = lambda e: pg.evaluate(f"(()=>{{const g=window.__game;return {e};}})()")
        await pg.click("#btn-start"); await pg.wait_for_timeout(300)
        print("preview:", await pg.text_content("#prep-preview"))
        # スロット1に対地機銃を設置（UI操作）
        await pg.click("#slots button >> nth=0"); await pg.wait_for_timeout(100)
        await pg.click("#build-menu button >> text=対地機銃"); await pg.wait_for_timeout(100)
        print("turrets", await g("g.scene.turrets.map(t => t?.type ?? '-')"), "energy", await g("g.scene.energy"))
        await pg.keyboard.press("KeyM"); await pg.keyboard.press("KeyM"); await pg.wait_for_timeout(100)
        await pg.click("#slots button >> nth=1"); await pg.click("#build-menu button >> text=対空砲")
        await pg.click("#slots button >> nth=2"); await pg.click("#build-menu button >> text=修理ドローン")
        print("turrets", await g("g.scene.turrets.map(t => t?.type ?? '-')"), "energy", await g("g.scene.energy"))
        await pg.screenshot(path=f"{OUT}/m2_prep.png")
        # 各ウェーブを少し動かして撮影
        shots = {2: "m2_wave3_shieldbot", 3: "m2_wave4_fighter", 4: "m2_wave5_transport", 5: "m2_wave6_tank", 7: "m2_wave8_boss"}
        for w in range(8):
            if await g("g.scene.state") == "prep": await pg.click("#btn-skip")
            await pg.wait_for_timeout(200)
            wave = await g("g.scene.waveIndex")
            if wave in shots:
                # 照準を最も右の敵に
                box = await pg.locator("#screen").bounding_box()
                await pg.wait_for_timeout(9000 if wave != 7 else 13000)
                e = await g("(() => { const es = g.scene.enemies; if (!es.length) return [300, 120]; const t = es.reduce((a, b) => a.x < b.x ? a : b); return [t.x, t.y]; })()")
                await pg.mouse.move(box["x"] + e[0] / 480 * box["width"], box["y"] + e[1] / 270 * box["height"])
                await pg.wait_for_timeout(1500)
                print(f"wave {wave+1}: enemies", await g("[...new Set(g.scene.enemies.map(e => e.type))].join(',')"),
                      "shots", await g("g.scene.enemyShots.length"), "mechHp", await g("Math.round(g.scene.player.hp)"),
                      "boss", await g("g.scene.boss ? Math.round(g.scene.boss.hp) : '-'"))
                await pg.screenshot(path=f"{OUT}/{shots[wave]}.png")
            if w < 7:
                await pg.keyboard.press("KeyN"); await pg.wait_for_timeout(300)
        await pg.keyboard.press("KeyN"); await pg.wait_for_timeout(1500)
        print("end:", await g("g.scene.state"), await pg.text_content("#result-title"), "| deaths row:", await pg.text_content("#result-stats"))
        # 自機の撃破と再出撃
        await pg.click("#btn-retry"); await pg.wait_for_timeout(200)
        await g("(g.scene.damagePlayer(500), 0)")
        print("player dead", await g("g.scene.player.dead"))
        await pg.wait_for_timeout(8600)
        print("respawned", await g("!g.scene.player.dead"), "invuln", await g("g.scene.player.invuln > 0"))

        # iPhone（回転表示）での準備画面
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
        await mp.goto(URL + "?stage=1"); await mp.wait_for_timeout(400)
        await mp.tap("#btn-start"); await mp.wait_for_timeout(200)
        await mp.tap("#slots button >> nth=0"); await mp.wait_for_timeout(200)
        await mp.screenshot(path=f"{OUT}/m2_iphone_prep.png")
        await mp.tap("#build-menu button >> nth=0"); await mp.wait_for_timeout(200)
        print("iphone turrets", await mp.evaluate("window.__game.scene.turrets.map(t => t?.type ?? '-')"))
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
