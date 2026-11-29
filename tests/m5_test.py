# M5：ラン（出撃準備→分岐マップ→各マス→強化カード→ボス→結果）、続きから、撤退、研究、名前付きパーツと機体
import asyncio, os
from playwright.async_api import async_playwright
URL = "http://localhost:8765/"
OUT = "tests/shots"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

# 戦闘マスを早送りで勝たせる
FORCE_WIN = "(() => { const sc = window.__game.scene; sc.waveIndex = sc.totalWaves - 1; sc.state = 'wave'; sc.spawnQueue = []; sc.enemies = []; })()"

async def main():
    os.makedirs(OUT, exist_ok=True)
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear()")
        await pg.goto(URL + "?r=1"); await pg.wait_for_timeout(400)
        g = lambda e: pg.evaluate(f"(()=>{{const g=window.__game;return {e};}})()")

        await pg.click("#btn-start"); await pg.wait_for_timeout(150)
        print("sortie:", await pg.text_content("#sortie .threat-value"), "| next disabled:", await pg.is_disabled("#sortie .threat-row button >> nth=1"))
        await pg.click("#sortie .primary"); await pg.wait_for_timeout(200)
        await pg.evaluate("window.__game.save.credits += 2000")
        kinds = []
        shots = set()
        for step in range(10):
            if not await pg.is_visible("#map"): break
            node = await g("(() => { const r = g.run; const av = r.pos === null ? r.map[0] : r.map.flat().find(n => n.id === r.pos).next.map(id => r.map.flat().find(n => n.id === id)); const pref = ['shop', 'event', 'repair', 'elite', 'battle', 'boss']; av.sort((a, b) => pref.indexOf(a.kind) - pref.indexOf(b.kind) + (Math.random() - 0.5) * 0.1); return av[0]; })()")
            kinds.append(node["kind"])
            if "map" not in shots:
                await pg.screenshot(path=f"{OUT}/m5_map.png"); shots.add("map")
            await pg.evaluate(f"window.__game.enterNode(window.__game.run.map.flat().find(n => n.id === {node['id']}))")
            await pg.wait_for_timeout(200)
            k = node["kind"]
            if k in ("battle", "elite", "boss"):
                await pg.click("#btn-skip"); await pg.wait_for_timeout(2500 if k == "boss" else 300)
                if k not in shots:
                    await pg.screenshot(path=f"{OUT}/m5_{k}.png"); shots.add(k)
                await pg.evaluate(FORCE_WIN); await pg.wait_for_timeout(1400)
                if await pg.is_visible("#pick"):
                    if "pick" not in shots:
                        await pg.screenshot(path=f"{OUT}/m5_pick.png"); shots.add("pick")
                    await pg.click("#pick .pick-card >> nth=0"); await pg.wait_for_timeout(150)
            else:
                if k not in shots:
                    await pg.screenshot(path=f"{OUT}/m5_{k}.png"); shots.add(k)
                if k == "shop":
                    await pg.click("#node .node-option:not([disabled]) >> nth=0"); await pg.wait_for_timeout(100)
                    await pg.click("#node .node-option >> text=先へ進む")
                else:
                    await pg.click("#node .node-option:not([disabled]) >> nth=0"); await pg.wait_for_timeout(150)
                    if await pg.is_visible("#pick"): await pg.click("#pick .pick-card >> nth=0")
                await pg.wait_for_timeout(150)
        print("path:", " → ".join(kinds))
        print("result:", await pg.text_content("#result-title"), "|", await pg.text_content("#result-stats"))
        await pg.screenshot(path=f"{OUT}/m5_result.png")
        print("save:", await g("[g.save.credits, g.save.cores, g.save.stats.threatCleared, g.save.run]"))

        # 脅威レベル2が選べる・研究・続きから・撤退
        await pg.click("#btn-retry"); await pg.wait_for_timeout(150)
        await pg.click("#sortie .threat-row button >> nth=1"); await pg.wait_for_timeout(100)
        print("threat now:", await pg.text_content("#sortie .threat-value"))
        await pg.click("#sortie .primary"); await pg.wait_for_timeout(200)
        await pg.goto(URL + "?r=2"); await pg.wait_for_timeout(300)
        print("continue visible after reload:", await pg.is_visible("#btn-continue"))
        await pg.click("#btn-continue"); await pg.wait_for_timeout(150)
        await pg.click(".map-retreat"); await pg.click(".map-retreat"); await pg.wait_for_timeout(200)
        print("retreat:", await pg.text_content("#result-title"))
        await pg.click("#btn-result-garage"); await pg.click("#garage-tabs .tab >> text=研究")
        await pg.click(".research-card .small-btn >> nth=0"); await pg.wait_for_timeout(100)
        print("research:", await g("JSON.stringify(g.save.research)"), "cores", await g("g.save.cores"))
        await pg.screenshot(path=f"{OUT}/m5_research.png")
        # 名前付きの機体とパーツ
        await pg.evaluate("window.__game.save.cores += 40; window.__game.save.stats.threatCleared = 4")
        await pg.click("#garage-tabs .tab >> text=機体"); await pg.wait_for_timeout(100)
        await pg.screenshot(path=f"{OUT}/m5_frames.png")
        await pg.click(".frame-card >> text=ラグナロク"); 
        await pg.click(".frame-card:has-text('ラグナロク') .small-btn"); await pg.wait_for_timeout(100)
        print("frame:", await g("g.save.frame"))
        for _ in range(5): await pg.click("#garage-title")
        await pg.click("#garage-tabs .tab >> text=デバッグ"); await pg.click(".small-btn >> text=全種類のユニーク")
        await pg.select_option(".debug-field select >> nth=1", "legendary"); await pg.select_option(".debug-field select >> nth=2", "10"); await pg.click(".small-btn >> text=生成")
        await pg.click("#garage-tabs .tab >> text=装備"); await pg.wait_for_timeout(100)
        await pg.screenshot(path=f"{OUT}/m5_named_parts.png")
        print("named:", await pg.evaluate("[...document.querySelectorAll('.inv-list .part-name')].slice(0, 6).map(e => e.textContent).join(' / ')"))

        # 新しい武器を順に試す（固定ステージで数秒撃つ）
        weapons = ['rifle', 'gatling', 'sniper', 'pulse', 'plasma', 'rocket', 'flamer', 'blade', 'pile']
        subs = ['micro', 'mortar', 'emp', 'drone']
        res = await pg.evaluate("""async ([weapons, subs]) => {
          const { generateItem, BASES } = await import('/src/data/parts.js');
          const g = window.__game; const out = [];
          for (let i = 0; i < weapons.length; i++) {
            const main = generateItem(Math.random, { baseKey: weapons[i], rarity: 4, ilvl: 5 });
            const sub = generateItem(Math.random, { baseKey: subs[i % subs.length], rarity: 4, ilvl: 5 });
            g.save.items.push(main, sub); g.save.equipped.main = main.id; g.save.equipped.sub = sub.id;
            g.startBattle(); const sc = g.scene; sc.skipPrep();
            const inp = { moveX: 0, jumpHeld: false, boostHeld: false, aim: { x: 300, y: 190 }, consumeJump: () => false, consumeSkill: () => false };
            let t = 0; while (t < 25) { const e = sc.enemies.reduce((a, b) => (!a || b.x < a.x ? b : a), null); if (e) { inp.aim.x = e.x; inp.aim.y = e.y; sc.player.x = Math.max(40, Math.min(e.x - 25, 200)); } sc.update(1 / 60, inp); t += 1 / 60; }
            out.push(`${BASES[weapons[i]].name}+${BASES[subs[i % subs.length]].name}: 撃破${sc.stats.kills}`);
          }
          return out.join(' / ');
        }""", [weapons, subs])
        print("weapons:", res)

        # スキルを全部試す
        sk = await pg.evaluate("""async () => {
          const { FRAMES } = await import('/src/data/frames.js');
          const g = window.__game; const out = [];
          for (const f of Object.keys(FRAMES)) {
            g.save.frame = f; g.startBattle(); const sc = g.scene; sc.skipPrep();
            const inp = { moveX: 0, jumpHeld: false, boostHeld: true, aim: { x: 380, y: 190 }, consumeJump: () => false, q: true, consumeSkill() { const v = this.q; this.q = false; return v; } };
            for (let t = 0; t < 10; t += 1 / 60) { if (t > 8 && t < 8.02) { sc.player.skillTimer = 0; inp.q = true; } sc.update(1 / 60, inp); }
            out.push(`${FRAMES[f].name}:${sc.lo.skill.name}=${sc.player.skillTimer > 0 ? 'OK' : 'NG'}`);
          }
          return out.join(' ');
        }""")
        print("skills:", sk)

        # iPhone：マップとカード
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
        await mp.goto(URL); await mp.wait_for_timeout(300)
        await mp.tap("#btn-start"); await mp.tap("#sortie .primary"); await mp.wait_for_timeout(200)
        await mp.screenshot(path=f"{OUT}/m5_iphone_map.png")
        await mp.tap(".map-node.available >> nth=0"); await mp.wait_for_timeout(200)
        await mp.tap("#btn-skip"); await mp.evaluate(FORCE_WIN); await mp.wait_for_timeout(1500)
        await mp.screenshot(path=f"{OUT}/m5_iphone_pick.png")
        await mp.tap("#pick .pick-card >> nth=1"); await mp.wait_for_timeout(200)
        print("iphone cards:", await mp.evaluate("window.__game.run.cards"))
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
