# ラン全体を早回しで遊ばせて、脅威レベルごとの難しさを確かめる。
#   python3 tests/balance_run.py [回数] [脅威レベル...]
# ボット：戦闘マス優先で進み、修理工場では修理、カードは先頭、タレットは対地機銃・対空砲・修理＋余りで強化。
# 狙いのずれ・反応の遅れあり（人の操作に近づける）。初期装備のまま。
import asyncio, sys
from playwright.async_api import async_playwright

PLAY_NODE = r"""async ([seed]) => {
  let s = seed; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = window.__game; const sc = g.scene;
  const inp = { moveX: 0, jumpHeld: false, boostHeld: false, aim: { x: 300, y: 150 }, _j: false,
    consumeJump() { const j = this._j; this._j = false; return j; }, consumeSkill() { return false; } };
  const plan = ['gun', 'aa', 'repair'];
  const prio = (e) => ({ bomber: 0, transport: e.dropped ? 9 : 1, kamikaze: 2, fighter: 3, boss: 6, tank: 2 }[e.type] ?? 4);
  let t = 0, target = null, re = 0;
  while (sc.playing && t < 900) {
    if (sc.state === 'prep') {
      plan.forEach((type, i) => { if (!sc.turrets[i]) sc.build(i, type); });
      for (const i of [1, 0, 2, 1, 0, 2]) if (sc.energy > 150) sc.upgradeTurret(i);
      while (sc.baseHp <= sc.baseMaxHp - 25 && sc.repairBase());
      if (sc.timer > 1) sc.skipPrep();
    }
    re -= 1 / 60;
    if (re <= 0) {
      re = 0.5;
      target = sc.enemies.filter((e) => e.x < 470).sort((a, b) => prio(a) - prio(b) || a.x - b.x)[0] ?? null;
      inp.nx = (Math.random() - 0.5) * 12; inp.ny = (Math.random() - 0.5) * 12;
    }
    const p = sc.player;
    inp.boostHeld = false; inp.jumpHeld = false; inp.moveX = 0;
    if (target && !target.dead) {
      inp.aim.x = target.x - 6 + inp.nx; inp.aim.y = target.y + inp.ny;
      if (target.type === 'shieldbot' && p.alive) {
        const want = Math.max(60, target.x - 100);
        inp.moveX = Math.abs(p.x - want) > 8 ? Math.sign(want - p.x) : 0;
        if (p.onGround) inp._j = true;
        inp.jumpHeld = true; inp.boostHeld = p.y >= 150;
      } else {
        inp.moveX = Math.abs(p.x - 70) > 8 ? Math.sign(70 - p.x) : 0;
      }
    }
    sc.update(1 / 60, inp); t += 1 / 60;
  }
  return { state: sc.state, t };
}"""

async def run_once(pg, threat, seed):
    await pg.goto("http://localhost:8765/?x=" + str(seed)); await pg.wait_for_timeout(200)
    await pg.evaluate("localStorage.clear()")
    await pg.goto("http://localhost:8765/?y=" + str(seed)); await pg.wait_for_timeout(200)
    await pg.evaluate(f"window.__game.beginRun({threat})")
    log = []
    for step in range(12):
        run = await pg.evaluate("window.__game.run")
        if not run: break
        nodes = await pg.evaluate("""(() => { const r = window.__game.run; const all = r.map.flat();
            return (r.pos === null ? r.map[0] : all.find(n => n.id === r.pos).next.map(id => all.find(n => n.id === id))); })()""")
        pref = ['battle', 'elite', 'boss', 'repair', 'event', 'shop']
        if run["baseHp"] < run["baseMaxHp"] * 0.6: pref = ['repair', 'battle', 'event', 'shop', 'elite', 'boss']
        node = sorted(nodes, key=lambda n: pref.index(n["kind"]))[0]
        await pg.evaluate(f"window.__game.enterNode(window.__game.run.map.flat().find(n => n.id === {node['id']}))")
        await pg.wait_for_timeout(50)
        k = node["kind"]
        if k in ("battle", "elite", "boss"):
            r = await pg.evaluate(PLAY_NODE, [seed * 31 + step])
            await pg.wait_for_timeout(1600)
            hp = await pg.evaluate("window.__game.run ? Math.round(window.__game.run.baseHp) : 0")
            log.append(f"{k}:{hp}")
            if await pg.is_visible("#pick"): await pg.click("#pick .pick-card >> nth=0")
        else:
            await pg.click("#node .node-option:not([disabled]) >> nth=0")
            await pg.wait_for_timeout(100)
            if await pg.is_visible("#node"): await pg.click("#node .node-option >> text=先へ進む")
            if await pg.is_visible("#pick"): await pg.click("#pick .pick-card >> nth=0")
            log.append(k)
        await pg.wait_for_timeout(50)
    title = await pg.text_content("#result-title")
    stats = await pg.text_content("#result-stats")
    return title, " → ".join(log), stats

async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 2
    threats = [int(x) for x in sys.argv[2:]] or [1, 3]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page()
        for th in threats:
            for i in range(n):
                title, path, stats = await run_once(pg, th, 100 + i * 7 + th)
                print(f"threat {th}: {title} | {path}")
                print("   ", stats)
        await b.close()
asyncio.run(main())
