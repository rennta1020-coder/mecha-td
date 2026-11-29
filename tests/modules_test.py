# モジュール：全種類が生成でき、固有効果が性能や戦闘に実際に効くこと。ガレージの絞り込み
import asyncio, os
from playwright.async_api import async_playwright
URL = "http://localhost:8765/?stage=1"
OUT = "tests/shots"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

CHECK = r"""async () => {
  const P = await import('/src/data/parts.js');
  const { computeLoadout } = await import('/src/game/loadout.js');
  const { starterLoadout, BASES, generateItem } = P;
  const mods = Object.keys(BASES).filter((k) => BASES[k].kind === 'module');
  const base = starterLoadout();
  const lo0 = computeLoadout(base.items, base.equipped);
  const fields = {
    modPower: (lo) => lo.dmgMul, modRapid: (lo) => 1 / lo.main.interval, modCrit: (lo) => lo.crit, modCritDmg: (lo) => lo.critDamage,
    modRange: (lo) => lo.main.range, modAir: (lo) => lo.airMul, modGround: (lo) => lo.groundMul, modExecute: (lo) => lo.executeLow,
    modHunter: (lo) => lo.eliteDamage, modArmor: (lo) => lo.armor, modShield: (lo) => lo.maxShield, modRegen: (lo) => lo.regen,
    modDodge: (lo) => lo.dodge, modHp: (lo) => lo.maxHp, modThruster: (lo) => lo.boostMax, modJump: (lo) => lo.jump,
    modCooling: (lo) => -lo.skill.cooldown, modTurret: (lo) => lo.turretMods.turretDmg, modTurretRate: (lo) => lo.turretMods.turretRate,
    modTurretRange: (lo) => lo.turretMods.turretRange, modBarrier: (lo) => lo.turretMods.barrierMul, modRepair: (lo) => lo.turretMods.healMul,
    modBase: (lo) => -lo.baseDamageMul, modScavenger: (lo) => lo.dropRate, modTrader: (lo) => lo.creditGain, modEnergy: (lo) => lo.startEnergy,
    modRespawn: (lo) => lo.respawnCut,
  };
  const out = [];
  for (const k of mods) {
    if (!fields[k]) { out.push(`${BASES[k].name}:（ランダム効果のみ）`); continue; }
    const it = generateItem(Math.random, { baseKey: k, rarity: 3, ilvl: 10 });
    const items = [...base.items, it];
    const lo = computeLoadout(items, { ...base.equipped, mod1: it.id });
    const before = fields[k](lo0), after = fields[k](lo);
    out.push(`${BASES[k].name}:${after > before ? 'OK' : 'NG'}`);
  }
  // 爆発範囲・副武器・近接は、対応する武器を持たせて確認
  const g = (b) => generateItem(Math.random, { baseKey: b, rarity: 3, ilvl: 10 });
  const blast = g('modBlast'), roc = g('rocket'), gre = g('grenade'), mel = g('modMelee'), bl = g('blade');
  const a = computeLoadout([...base.items, roc, gre], { ...base.equipped, main: roc.id, sub: gre.id });
  const b = computeLoadout([...base.items, roc, gre, blast], { ...base.equipped, main: roc.id, sub: gre.id, mod1: blast.id });
  out.push(`炸薬増量キット:${b.main.splash > a.main.splash && b.sub.damage > a.sub.damage ? 'OK' : 'NG'}`);
  const c = computeLoadout([...base.items, bl], { ...base.equipped, main: bl.id });
  const d = computeLoadout([...base.items, bl, mel], { ...base.equipped, main: bl.id, mod1: mel.id });
  out.push(`白兵戦プログラム:${d.main.damage > c.main.damage ? 'OK' : 'NG'}`);
  // ユニークの名前：全種類にあり、互いにもほかの名前（レジェンダリー名・機体・スキル・パーツ名）とも被らない
  const { FRAMES, SKILLS } = await import('/src/data/frames.js');
  const uniq = Object.entries(BASES).map(([k, b]) => [k, b.uniqueName]);
  const missing = uniq.filter(([, n]) => !n).map(([k]) => k);
  const others = [
    ...Object.values(BASES).flatMap((b) => [b.name, ...(b.names ?? [])]),
    ...Object.values(P.KIND_NAMES).flatMap((x) => x.names),
    ...Object.values(FRAMES).map((f) => f.name), ...Object.values(SKILLS).map((x) => x.name),
  ];
  const names = uniq.map(([, n]) => n);
  const dup = names.filter((n, i) => names.indexOf(n) !== i || others.includes(n));
  const gen = Object.keys(BASES).map((k) => generateItem(Math.random, { baseKey: k, rarity: 5 }).codename);
  const genOk = gen.every((n, i) => n === names[i]);
  const old = P.normalizeItem({ id: 'x', base: 'legsHeavy', rarity: 'unique', codename: 'オリンポス', affixes: [], effects: [] }).codename;
  return { count: mods.length, out, uniqueCheck: `ユニーク名 ${names.length}種 未設定:${missing.join(',') || 'なし'} 重複:${dup.join(',') || 'なし'} 生成一致:${genOk} 旧セーブ→${old}` };
}"""

# 戦闘中の効き目：装甲・自己修復・回避・タレット連射・開始エネルギー
RUNTIME = r"""async () => {
  const { generateItem } = await import('/src/data/parts.js');
  const g = window.__game; const s = g.save; const res = {};
  const equip = (key) => { const it = generateItem(Math.random, { baseKey: key, rarity: 5, ilvl: 20 }); s.items.push(it); s.equipped.mod1 = it.id; };
  const fresh = () => { g.startBattle(); return g.scene; };
  s.equipped.mod1 = null; let sc = fresh(); const e0 = sc.energy; sc.player.takeDamage(500); const hp0 = sc.player.hp;
  equip('modArmor'); sc = fresh(); sc.player.shield = 0; sc.player.takeDamage(10); res.armor = `10ダメージ→${Math.round(100 - sc.player.hp)}`;
  equip('modRegen'); sc = fresh(); sc.player.hp = 50; sc.skipPrep(); const inp = { moveX: 0, jumpHeld: false, boostHeld: false, aim: { x: 300, y: 150 }, consumeJump: () => false, consumeSkill: () => false };
  for (let i = 0; i < 120; i++) sc.update(1 / 60, inp); res.regen = `2秒で HP 50→${Math.round(sc.player.hp)}`;
  equip('modDodge'); sc = fresh(); let miss = 0; for (let i = 0; i < 400; i++) { sc.player.invuln = 0; sc.player.hp = 999; if (!sc.player.takeDamage(1) && sc.player.dodged > 0) miss++; sc.player.dodged = 0; } res.dodge = `回避 ${miss}/400`;
  s.equipped.mod1 = null; sc = fresh(); sc.state = 'prep'; sc.energy = 999; sc.build(0, 'gun'); const i0 = sc.turrets[0].stats(sc.turretMods).interval;
  equip('modTurretRate'); sc = fresh(); sc.state = 'prep'; sc.energy = 999; sc.build(0, 'gun'); res.turret = `発射間隔 ${i0.toFixed(2)}→${sc.turrets[0].stats(sc.turretMods).interval.toFixed(2)}`;
  equip('modEnergy'); sc = fresh(); res.energy = `開始エネルギー ${e0}→${sc.energy}`;
  return res;
}"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.goto(URL + "&r=1"); await pg.wait_for_timeout(300)
        r = await pg.evaluate(CHECK)
        print("module types:", r["count"])
        print("loadout:", " ".join(r["out"]))
        print(r["uniqueCheck"])
        print("runtime:", await pg.evaluate(RUNTIME))
        # ガレージ：モジュールを大量に持たせて絞り込み
        await pg.evaluate("""import('/src/data/parts.js').then(({ generateItem, BASES }) => {
          const s = window.__game.save; for (const k of Object.keys(BASES).filter((k) => BASES[k].kind === 'module')) s.items.push(generateItem(Math.random, { baseKey: k, ilvl: 8, minRarity: 1 }));
          localStorage.setItem('mecha-td-save-v1', JSON.stringify(s)); })""")
        await pg.goto(URL + "&r=2"); await pg.wait_for_timeout(300)
        await pg.click("#btn-garage"); await pg.click(".equip-list .equip-slot >> text=モジュール1"); await pg.wait_for_timeout(100)
        print("filter:", await pg.evaluate("[...document.querySelectorAll('.filter-row .chip-btn')].map(b => b.textContent).join(' / ')"))
        await pg.click(".chip-btn >> text=支援"); await pg.wait_for_timeout(100)
        print("support only:", await pg.evaluate("[...document.querySelectorAll('.inv-list .part-meta')].map(e => e.textContent.split('・')[0]).join(',')"))
        await pg.screenshot(path=f"{OUT}/modules_garage.png")
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
        await mp.goto(URL); await mp.evaluate("""import('/src/data/parts.js').then(({ generateItem, BASES }) => {
          const s = window.__game.save; for (const k of Object.keys(BASES).filter((k) => BASES[k].kind === 'module')) s.items.push(generateItem(Math.random, { baseKey: k, ilvl: 8, minRarity: 2 }));
          localStorage.setItem('mecha-td-save-v1', JSON.stringify(s)); })""")
        await mp.goto(URL + "&r=3"); await mp.wait_for_timeout(300)
        await mp.tap("#btn-garage"); await mp.tap(".equip-list .equip-slot >> text=モジュール1"); await mp.tap(".chip-btn >> text=攻撃"); await mp.wait_for_timeout(150)
        await mp.screenshot(path=f"{OUT}/modules_iphone.png")
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
