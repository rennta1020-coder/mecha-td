# タレットの研究：種類の解放・強化上限（最大 Lv10）・新しいタレットの動き・準備時間 20 秒
import asyncio
from playwright.async_api import async_playwright
URL = "http://localhost:8765/?stage=1&nosw"

CHECK = r"""async () => {
  const { TURRET, WAVE } = await import('/src/config.js');
  const { Turret } = await import('/src/game/turrets.js');
  const g = window.__game; const s = g.save; const out = {};
  out.prep = `ウェーブ間の準備時間 ${WAVE.prep}秒`;
  const avail = () => Object.keys(TURRET.types).filter((t) => g.scene.turretUnlocked(t)).map((t) => TURRET.types[t].name).join('・');
  s.research = {}; g.startBattle(); out.r0 = `研究なし：${avail()}／上限 Lv${g.scene.turretMaxLevel}`;
  s.research = { turretTypes: 1, turretLevel: 2 }; g.startBattle(); out.r1 = `開発1・改良2：${avail()}／上限 Lv${g.scene.turretMaxLevel}`;
  s.research = { turretTypes: 3, turretLevel: 7 }; g.startBattle(); out.r3 = `開発3・改良7：${avail()}／上限 Lv${g.scene.turretMaxLevel}`;
  // 研究なしで、まだのタレットは建てられない
  s.research = {}; g.startBattle(); let sc = g.scene; sc.energy = 9999; out.locked = sc.build(0, 'laser') ? 'NG（建てられた）' : 'OK（建てられない）';
  // 上限まで強化
  s.research = { turretTypes: 3, turretLevel: 7 }; g.startBattle(); sc = g.scene; sc.energy = 99999;
  sc.build(0, 'gun'); let n = 0; while (sc.upgradeTurret(0)) n++;
  const t = sc.turrets[0];
  out.upgrade = `対地機銃を ${n} 回強化 → Lv${t.level}（使った EN ${t.spent}）`;
  const row = (type) => { const tu = new Turret(type, 0); const r = []; for (const L of [1, 3, 5, 10]) { tu.level = L; const st = tu.stats(); r.push(`Lv${L}:${type === 'repair' ? st.heal.toFixed(1) + '/秒' : type === 'emp' ? st.slow.toFixed(1) + '秒' : Math.round(st.damage / st.interval) + '/秒'}`); } return `${TURRET.types[type].name} ${r.join(' ')}`; };
  out.growth = ['gun', 'aa', 'missile', 'laser', 'repair', 'emp'].map(row).join(' ｜ ');
  // 新しいタレットの動き
  const inp = { moveX: 0, aim: { x: 300, y: 150 }, consumeJump: () => false, consumeSkill: () => false };
  const trial = (type, enemyType, n2 = 1) => {
    g.startBattle(); const b = g.scene; b.energy = 9999; b.player.x = -999; b.build(1, type); b.skipPrep(); b.spawnQueue = [];
    const es = []; for (let i = 0; i < n2; i++) { const e = b.spawnEnemy(enemyType, 200 + i * 14); e.update = () => {}; e.hp = e.maxHp = 1e6; es.push(e); }
    for (let i = 0; i < 240; i++) b.update(1 / 60, inp);
    return es;
  };
  let es = trial('missile', 'fighter'); out.missile = `ミサイル砲台→戦闘機 4秒で ${Math.round(1e6 - es[0].hp)} ダメージ`;
  es = trial('missile', 'walker'); out.missile2 = `ミサイル砲台→地上 4秒で ${Math.round(1e6 - es[0].hp)} ダメージ`;
  es = trial('laser', 'walker', 3); out.laser = `レーザー砲→3体並び 4秒で ${es.map((e) => Math.round(1e6 - e.hp)).join(' / ')}（貫通）`;
  g.startBattle(); let b = g.scene; b.energy = 9999; b.build(1, 'emp'); b.skipPrep(); b.spawnQueue = [];
  const near = b.spawnEnemy('walker', 130); near.update = () => {}; const far = b.spawnEnemy('walker', 400); far.update = () => {};
  for (let i = 0; i < 10; i++) b.update(1 / 60, inp);
  out.emp = `EMPタワー：近くの敵 鈍足 ${(near.slowTime ?? 0).toFixed(1)}秒 ／ 遠くの敵 ${(far.slowTime ?? 0).toFixed(1)}秒`;
  s.research = {};
  return out;
}"""

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720}); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.goto(URL + "&r=1"); await pg.wait_for_timeout(300)
        for k, v in (await pg.evaluate(CHECK)).items(): print(v)
        # 準備画面のメニュー（研究を全部済ませた状態）と、6種を並べた見た目
        await pg.evaluate("window.__game.save.research = { turretTypes: 3, turretLevel: 7 }")
        await pg.evaluate("window.__game.startBattle()"); await pg.wait_for_timeout(300)
        await pg.click("#slots button >> nth=0"); await pg.wait_for_timeout(150)
        print("準備メニュー:", await pg.evaluate("[...document.querySelectorAll('#build-menu button')].map(b => b.innerText.replace(/\\n/g, ' ')).join(' ｜ ')"))
        await pg.screenshot(path="tests/shots/turret_menu.png")
        await pg.evaluate("""(() => { const sc = window.__game.scene; sc.energy = 99999; sc.turrets = [null, null, null];
          sc.build(0, 'missile'); sc.build(1, 'laser'); sc.build(2, 'emp'); for (let i = 0; i < 9; i++) sc.upgradeTurret(1); for (let i = 0; i < 4; i++) sc.upgradeTurret(2); })()""")
        await pg.click("#build-menu button >> text=閉じる")
        await pg.evaluate("(() => { const sc = window.__game.scene; sc.skipPrep(); sc.spawnQueue = []; for (let i = 0; i < 3; i++) sc.spawnEnemy('walker', 230 + i * 25); sc.spawnEnemy('fighter', 300); })()")
        await pg.wait_for_timeout(1600)
        await pg.screenshot(path="tests/shots/turret_new.png")
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
