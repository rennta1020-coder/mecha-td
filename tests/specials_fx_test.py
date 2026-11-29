# 特殊効果（★）：部位ごとの種類数と、新しい効果が戦闘で実際に効くこと。武器のレア度ごとの見た目
import asyncio, os
from playwright.async_api import async_playwright
URL = "http://localhost:8765/?stage=1"
OUT = "tests/shots"

CHECK = r"""async () => {
  const P = await import('/src/data/parts.js');
  const { computeLoadout } = await import('/src/game/loadout.js');
  const g = window.__game; const s = g.save; const res = {};
  const per = {};
  for (const [k, v] of Object.entries(P.SPECIALS)) for (const kind of v.kinds) per[kind] = (per[kind] ?? 0) + 1;
  res.count = `全${Object.keys(P.SPECIALS).length}種 / 主武器${per.main} 副武器${per.sub} 脚部${per.legs} ジェネ${per.gen} モジュール${per.module}`;
  // 生成：レジェンダリー以上の★は、その部位の候補からだけ選ばれる
  let bad = 0;
  for (let i = 0; i < 400; i++) { const it = P.generateItem(Math.random, { rarity: 5 }); const kind = P.BASES[it.base].kind; for (const e of it.effects) if (!P.SPECIALS[e].kinds.includes(kind)) bad++; }
  res.generate = bad ? `NG ${bad}` : 'OK';

  const withSpecial = (key) => {
    const it = P.generateItem(Math.random, { baseKey: 'modPower', rarity: 0 }); it.effects = [key];
    s.items.push(it); s.equipped.mod1 = it.id; g.startBattle(); const sc = g.scene; sc.skipPrep(); return sc;
  };
  const inp = { moveX: 0, jumpHeld: false, boostHeld: false, aim: { x: 400, y: 150 }, consumeJump: () => false, consumeSkill: () => false };
  const step = (sc, n = 1) => { for (let i = 0; i < n; i++) sc.update(1 / 60, inp); };
  const enemy = (sc, x = 200, type = 'walker') => { const e = sc.spawnEnemy(type, x); e.update = () => {}; return e; };
  const shoot = (sc, e, extra = {}) => sc.fireFriendly({ x: e.x - 6, y: e.y, vx: 400, vy: 0, damage: 10, attr: 'kinetic', life: 1, fromPlayer: true, main: true, rarity: 0, ...extra });
  const rnd = Math.random;

  let sc = withSpecial('leech'); sc.player.hp = 50; let e = enemy(sc); e.hp = 0; e.dead = true; step(sc); res.leech = `HP 50→${sc.player.hp}`;
  sc = withSpecial('frenzy'); e = enemy(sc); e.hp = 0; e.dead = true; step(sc); res.frenzy = `連射バフ ${sc.buffs.frenzy?.toFixed(1)}秒`;
  sc = withSpecial('executioner'); e = enemy(sc); e.hp = e.maxHp * 0.2; shoot(sc, e, { damage: e.maxHp * 0.08 }); step(sc, 3); res.executioner = e.dead ? 'OK（残り約12%で即撃破）' : `NG hp=${e.hp}`;
  Math.random = () => 0; sc = withSpecial('chill'); e = enemy(sc); shoot(sc, e); step(sc, 3); Math.random = rnd; res.chill = `鈍足 ${e.slowTime?.toFixed(1)}秒`;
  Math.random = () => 0; sc = withSpecial('chain'); e = enemy(sc, 200); const e2 = enemy(sc, 240); const h2 = e2.hp; shoot(sc, e); step(sc, 3); Math.random = rnd; res.chain = `隣の敵 HP ${h2}→${Math.round(e2.hp)}`;
  sc = withSpecial('critBlast'); e = enemy(sc, 200); const e3 = enemy(sc, 215); const h3 = e3.hp; shoot(sc, e, { crit: true }); step(sc, 3); res.critBlast = `近くの敵 HP ${h3}→${Math.round(e3.hp)}`;
  sc = withSpecial('secondWind'); sc.player.shield = 0; sc.player.takeDamage(999); const hp1 = sc.player.hp; sc.player.invuln = 0; sc.player.takeDamage(999); res.secondWind = `1回目→HP${hp1} 2回目→${sc.player.dead ? '撃破' : '耐えた'}`;
  sc = withSpecial('dodgeCounter'); enemy(sc, 250); sc.lo.dodge = 1; const nb = sc.bullets.length; sc.player.takeDamage(5); step(sc); res.dodgeCounter = `反撃弾 ${sc.bullets.length - nb}発`;
  sc = withSpecial('landShock'); e = enemy(sc, 0); e.x = sc.player.x + 15; const h4 = e.hp; sc.player.y = 120; sc.player.vy = 280; sc.player.onGround = false; step(sc, 30); res.landShock = `近くの敵 HP ${h4}→${Math.round(e.hp)}`;
  sc = withSpecial('energySurge'); { g.startBattle(); const s2 = g.scene; const en = s2.energy; s2.skipPrep(); step(s2); res.energySurge = `${en}→${s2.energy}`; }
  sc = withSpecial('subOnSkill'); sc.player.subTimer = 9; sc.player.skillTimer = 0; step(sc, 1); { const i2 = { ...inp, consumeSkill: () => true }; sc.update(1 / 60, i2); } res.subOnSkill = `副武器の待ち ${sc.player.subTimer.toFixed(1)}秒`;
  const dmgOf = (key, setup) => { const sc = withSpecial(key); setup?.(sc); const e = enemy(sc); const h = e.hp; shoot(sc, e); step(sc, 3); return h - e.hp; };
  const d0 = dmgOf('treasure'), dAir = dmgOf('airShot', (sc) => { sc.player.y = 100; sc.player.onGround = false; }), dOver = dmgOf('overcharge');
  res.airShot = `${d0.toFixed(1)}→${dAir.toFixed(1)}`; res.overcharge = `${d0.toFixed(1)}→${dOver.toFixed(1)}`;
  const gr = P.generateItem(rnd, { baseKey: 'grenade', rarity: 0 }); const bb = P.generateItem(rnd, { baseKey: 'modPower', rarity: 0 }); bb.effects = ['bigBlast'];
  const base = P.starterLoadout(); const it = [...base.items, gr, bb];
  const l1 = computeLoadout(it, { ...base.equipped, sub: gr.id }), l2 = computeLoadout(it, { ...base.equipped, sub: gr.id, mod1: bb.id });
  res.bigBlast = `爆発範囲 ${l1.sub.splash.toFixed(0)}→${l2.sub.splash.toFixed(0)}`;
  s.equipped.mod1 = null;
  return res;
}"""

# レア度ごとの見た目：同じ武器をコモン〜ユニークで撃たせて撮る
SHOT = r"""async ([base, sub, rarity]) => {
  const P = await import('/src/data/parts.js');
  const g = window.__game; const s = g.save;
  const m = P.generateItem(Math.random, { baseKey: base, rarity }); m.effects = []; s.items.push(m); s.equipped.main = m.id;
  if (sub) { const sb = P.generateItem(Math.random, { baseKey: sub, rarity }); sb.effects = []; s.items.push(sb); s.equipped.sub = sb.id; } else s.equipped.sub = null;
  g.startBattle(); const sc = g.scene; sc.skipPrep(); sc.spawnQueue = [];
  for (let i = 0; i < 4; i++) { const e = sc.spawnEnemy('tank', 300 + i * 40); e.hp = 1e9; e.maxHp = 1e9; e.update = () => {}; }
  sc.player.x = 150;
  if (base === 'blade') { const e = sc.spawnEnemy('walker', 168); e.hp = 1e9; e.maxHp = 1e9; e.update = () => {}; }
}"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 960, "height": 540})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.goto(URL + "&r=1"); await pg.wait_for_timeout(300)
        r = await pg.evaluate(CHECK)
        for k, v in r.items(): print(f"{k}: {v}")
        names = ["0common", "1uncommon", "2rare", "3epic", "4legendary", "5unique"]
        for base, sub in [("mg", "grenade"), ("blade", None), ("railgun", None)]:
            for rr in ([0, 2, 3, 4, 5] if base == "mg" else [4, 5]):
                await pg.evaluate(SHOT, [base, sub, rr])
                await pg.mouse.move(700, 385)
                await pg.wait_for_timeout(1300 if base != "railgun" else 900)
                await pg.screenshot(path=f"{OUT}/fx_{base}_{names[rr]}.png")
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
