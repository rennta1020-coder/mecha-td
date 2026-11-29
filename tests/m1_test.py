# M1：戦闘の流れ（開始→ウェーブ→勝利/敗北→再出撃）とバランスの確認
import asyncio, os
from playwright.async_api import async_playwright
URL = "http://localhost:8765/"
OUT = "tests/shots"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

# ページ内でゲームを早回しし、ボットに遊ばせる（aimBot: 最も拠点に近い敵を狙う / none: 何もしない）
SIM = """(mode) => {
  const g = window.__game; g.startBattle(); const sc = g.scene;
  const inp = { moveX: 0, jumpHeld: false, boostHeld: false, aim: { x: 300, y: 150 },
    consumeJump: () => false };
  let t = 0;
  while ((sc.state === 'prep' || sc.state === 'wave') && t < 1200) {
    if (mode === 'bot' && sc.enemies.length) {
      const e = sc.enemies.reduce((a, b) => (a.x < b.x ? a : b));
      inp.aim.x = e.x - 4; inp.aim.y = e.y - e.h / 2;   // 少し先読み
    }
    // human: 0.6秒ごとに狙いを付け直し、毎回少しずれる（人の操作に近づける）
    if (mode === 'human' && sc.enemies.length && Math.floor(t / 0.6) !== Math.floor((t - 1 / 60) / 0.6)) {
      const e = sc.enemies.reduce((a, b) => (a.x < b.x ? a : b));
      inp.aim.x = e.x - 6 + (Math.random() - 0.5) * 14; inp.aim.y = e.y - e.h / 2 + (Math.random() - 0.5) * 10;
    }
    sc.update(1 / 60, inp); t += 1 / 60;
  }
  return { state: sc.state, ...sc.result() };
}"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL + "?debug=1"); await pg.wait_for_timeout(400)
        g = lambda e: pg.evaluate(f"(()=>{{const g=window.__game;return {e};}})()")
        await pg.screenshot(path=f"{OUT}/m1_start.png")
        print("start screen visible", await pg.is_visible("#start"), "state", await g("g.scene.state"))

        # 実際の操作での流れ
        await pg.click("#btn-start"); await pg.wait_for_timeout(300)
        print("after start:", await g("g.scene.state"), "skip visible", await pg.is_visible("#btn-skip"))
        await pg.click("#btn-skip"); await pg.wait_for_timeout(300)
        print("after skip:", await g("g.scene.state"), "wave", await g("g.scene.waveIndex+1"))
        box = await pg.locator("#screen").bounding_box()
        await pg.wait_for_timeout(5000)
        ex = await g("g.scene.enemies[0] ? [g.scene.enemies[0].x, g.scene.enemies[0].y - 7] : [300,190]")
        await pg.mouse.move(box["x"] + ex[0] / 480 * box["width"], box["y"] + ex[1] / 270 * box["height"])
        await pg.wait_for_timeout(1500)
        print("wave1 kills", await g("g.scene.stats.kills"), "enemies", await g("g.scene.enemies.length"))
        await pg.screenshot(path=f"{OUT}/m1_battle.png")
        for _ in range(12):  # デバッグキー N でウェーブを進める
            st = await g("g.scene.state")
            if st in ("won", "lost"): break
            await pg.keyboard.press("KeyN"); await pg.wait_for_timeout(250)
        await pg.wait_for_timeout(1200)
        print("end state", await g("g.scene.state"), "result visible", await pg.is_visible("#result"), await pg.text_content("#result-title"))
        await pg.screenshot(path=f"{OUT}/m1_won.png")
        await pg.click("#btn-retry"); await pg.wait_for_timeout(300)
        print("retry state", await g("g.scene.state"), "baseHp", await g("g.scene.baseHp"))
        await pg.keyboard.press("KeyK"); await pg.wait_for_timeout(1800)
        print("after K:", await g("g.scene.state"), await pg.text_content("#result-title"))
        await pg.screenshot(path=f"{OUT}/m1_lost.png")

        # バランス：早回し
        for mode in ("bot", "human", "human", "none"):
            await pg.goto(URL); await pg.wait_for_timeout(300)
            r = await pg.evaluate(SIM, mode)
            print(f"SIM {mode}: {r}")

        # iPhone（縦向き＝回転表示）
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
        await mp.goto(URL); await mp.wait_for_timeout(400)
        await mp.screenshot(path=f"{OUT}/m1_iphone_start.png")
        await mp.tap("#btn-start"); await mp.wait_for_timeout(300)
        await mp.tap("#btn-skip"); await mp.wait_for_timeout(6000)
        print("iphone state", await mp.evaluate("window.__game.scene.state"), "enemies", await mp.evaluate("window.__game.scene.enemies.length"))
        await mp.screenshot(path=f"{OUT}/m1_iphone_battle.png")
        await b.close()
    print("ERRORS:", errs or "none")

asyncio.run(main())
