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
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
