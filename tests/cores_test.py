# コア結晶の入手先：エリートが落とす（確率）・回収で増える・イベント・作戦成功
import asyncio
from playwright.async_api import async_playwright
URL = "http://localhost:8765/?stage=1&nosw"

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 960, "height": 540}); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.goto(URL + "&r=1"); await pg.wait_for_timeout(300)
        r = await pg.evaluate("""async () => {
          const { DROP } = await import('/src/config.js');
          const g = window.__game; g.startBattle(); const sc = g.scene; sc.skipPrep(); sc.spawnQueue = [];
          // エリートを100体倒して、コア結晶の落ちる数を数える
          let drops = 0;
          for (let i = 0; i < 100; i++) { const e = sc.spawnEnemy('walker', 300, undefined, 1, true); e.hp = 0; e.dead = true; const n = sc.pickups.filter(p => p.core).length; sc.update(1/60, { moveX: 0, aim: { x: 300, y: 150 }, consumeJump: () => false, consumeSkill: () => false }); drops += sc.pickups.filter(p => p.core).length - n; }
          // 普通の敵は落とさない
          let normal = 0;
          for (let i = 0; i < 100; i++) { const e = sc.spawnEnemy('walker', 300); e.hp = 0; e.dead = true; const n = sc.pickups.filter(p => p.core).length; sc.update(1/60, { moveX: 0, aim: { x: 300, y: 150 }, consumeJump: () => false, consumeSkill: () => false }); normal += Math.max(0, sc.pickups.filter(p => p.core).length - n); }
          const before = sc.cores;
          for (let i = 0; i < 150; i++) sc.update(1/60, { moveX: 0, aim: { x: 300, y: 150 }, consumeJump: () => false, consumeSkill: () => false });
          return { rate: DROP.eliteCore, eliteDrops: drops, normalDrops: normal, collected: sc.cores - before, toasts: document.querySelectorAll('#toast .t').length };
        }""")
        print(f"エリート100体 → コア結晶 {r['eliteDrops']}個（確率 {r['rate']}）／回収して増えた数 {r['collected']}／通知 {r['toasts']}件")
        await pg.screenshot(path="tests/shots/core_drop.png")
        ev = await pg.evaluate("""async () => {
          const { EVENTS } = await import('/src/data/events.js');
          return EVENTS.filter(e => e.choices.some(c => c.effect.cores)).map(e => e.title + '（' + e.choices.find(c => c.effect.cores).desc + '）');
        }""")
        print("コア結晶が手に入るイベント：", " / ".join(ev))
        # ガレージの「機体」「研究」画面に入手方法が出ていること（PC・iPhone）
        await pg.goto(URL + "&r=2"); await pg.wait_for_timeout(300); await pg.click("#btn-garage")
        for tab in ["機体", "研究"]:
            await pg.click(f".tab >> text={tab}"); await pg.wait_for_timeout(150)
            t = await pg.evaluate("document.querySelector('.core-guide')?.innerText ?? ''")
            print(f"{tab}画面：", t.replace(chr(10), ' / ') or "NG（表示なし）")
        await pg.screenshot(path="tests/shots/core_guide_pc.png")
        UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); await mp.goto(URL); await mp.wait_for_timeout(300)
        await mp.tap("#btn-garage"); await mp.tap(".tab >> text=機体"); await mp.wait_for_timeout(200)
        await mp.screenshot(path="tests/shots/core_guide_iphone.png")
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
