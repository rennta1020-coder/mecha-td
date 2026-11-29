# 早回しでステージ1を最後まで遊ばせ、難しさを確かめる。
#   python3 tests/balance.py [回数]
# ボットはタレットを建て（basic：対地機銃・対空砲・修理／full：対地機銃・対空砲・バリア＋強化）、危険な敵を優先して狙い、
# シールドボットにはジャンプ＋ブーストで上から撃ち下ろす。human は狙いのずれと反応の遅れあり。
import asyncio, sys
from playwright.async_api import async_playwright

SIM = r"""([mode, seed, plan]) => {
  let s = seed; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = window.__game; g.startBattle(); const sc = g.scene;
  const inp = { moveX: 0, jumpHeld: false, boostHeld: false, aim: { x: 300, y: 150 }, _j: false,
    consumeJump() { const j = this._j; this._j = false; return j; } };
  // plan: basic = 対地機銃・対空砲・修理を建てるだけ
  //       barrier = 対地機銃・バリア・修理＋余ったENで強化 / intercept = 対地機銃・対空砲・修理＋強化（対空砲の迎撃）
  const build = { basic: ['gun', 'aa', 'repair'], barrier: ['gun', 'barrier', 'repair'], intercept: ['gun', 'aa', 'repair'] }[plan];
  let bossLoss = 0, bossStartHp = null;
  const prio = (e) => ({ bomber: 0, transport: e.dropped ? 9 : 1, kamikaze: 2, fighter: 3, boss: 6, tank: 2 }[e.type] ?? 4);
  let t = 0, target = null, retarget = 0;
  const noise = mode === 'human' ? 12 : 0, react = mode === 'human' ? 0.5 : 0.1;
  while (sc.playing && t < 1500) {
    if (sc.state === 'prep') {
      build.forEach((type, i) => { if (!sc.turrets[i]) sc.build(i, type); });
      if (plan !== 'basic') for (const i of [1, 0, 2, 1, 0, 2]) sc.upgradeTurret(i);
      while (sc.baseHp <= 80 && sc.repairBase());
      if (sc.timer > 1) sc.skipPrep();
    }
    retarget -= 1 / 60;
    if (retarget <= 0) {
      retarget = react;
      const list = sc.enemies.filter((e) => e.x < 470);
      target = list.sort((a, b) => prio(a) - prio(b) || a.x - b.x)[0] ?? null;
      if (target) { inp.nx = (Math.random() - 0.5) * noise; inp.ny = (Math.random() - 0.5) * noise; }
    }
    const p = sc.player;
    inp.boostHeld = false; inp.jumpHeld = false; inp.moveX = 0;
    if (target && !target.dead) {
      const lead = target.type === 'fighter' ? target.facing * 20 : -6;
      inp.aim.x = target.x + lead + (inp.nx ?? 0); inp.aim.y = target.y + (inp.ny ?? 0);
      if (target.type === 'shieldbot' && p.alive) {
        // 上を取る：シールドボットの少し手前で跳んで撃ち下ろす
        const want = Math.max(60, target.x - 100);
        inp.moveX = Math.abs(p.x - want) > 8 ? Math.sign(want - p.x) : 0;
        if (p.onGround) inp._j = true;
        inp.jumpHeld = true; inp.boostHeld = p.y < 150 ? false : true;
      } else {
        const want = 70; inp.moveX = Math.abs(p.x - want) > 8 ? Math.sign(want - p.x) : 0;
      }
    }
    sc.update(1 / 60, inp); t += 1 / 60;
    if (sc.boss && bossStartHp === null) bossStartHp = sc.baseHp;
  }
  if (bossStartHp !== null) bossLoss = Math.round(bossStartHp - sc.baseHp);
  const r = sc.result();
  return { plan, bossWaveBaseLoss: bossLoss, state: sc.state, wave: r.wave, baseHp: Math.round(r.baseHp), deaths: r.deaths, kills: r.kills, min: +(r.time / 60).toFixed(1),
    turrets: sc.turrets.map((x) => x?.type ?? '-').join(','), energy: sc.energy };
}"""

async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page()
        for plan in ("basic", "barrier", "intercept"):
            for mode in ("human",):
                for i in range(n):
                    await pg.goto("http://localhost:8765/"); await pg.wait_for_timeout(200)
                    await pg.evaluate("localStorage.clear()")
                    await pg.goto("http://localhost:8765/"); await pg.wait_for_timeout(200)
                    print(mode, await pg.evaluate(SIM, [mode, 1234 + i * 77, plan]))
        await b.close()
asyncio.run(main())
