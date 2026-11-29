import asyncio, sys, json
from playwright.async_api import async_playwright

URL = "http://localhost:8765/"
OUT = "tests/shots"

async def main():
    import os; os.makedirs(OUT, exist_ok=True)
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        # ---------- PC ----------
        pg = await b.new_page(viewport={"width":1280,"height":720})
        pg.on("pageerror", lambda e: errors.append(f"PC pageerror: {e}"))
        pg.on("console", lambda m: m.type=="error" and errors.append(f"PC console: {m.text}"))
        await pg.goto(URL + "?debug=1&range=1"); await pg.wait_for_timeout(500)
        g = lambda expr: pg.evaluate(f"(() => {{ const g = window.__game; return {expr}; }})()")
        print("PC scale", await g("g.scale"), "touch", await g("g.input.touchMode"))
        x0 = await g("g.scene.player.x")
        await pg.keyboard.down("KeyD"); await pg.wait_for_timeout(600); await pg.keyboard.up("KeyD")
        x1 = await g("g.scene.player.x")
        print("move right", round(x0), "->", round(x1))
        await pg.keyboard.press("Space"); await pg.wait_for_timeout(200)
        print("jump y", round(await g("g.scene.player.y")), "onGround", await g("g.scene.player.onGround"))
        await pg.wait_for_timeout(800)
        await pg.keyboard.down("ShiftLeft"); await pg.keyboard.down("KeyA"); await pg.wait_for_timeout(400)
        print("boost ground: boosting", await g("g.scene.player.boosting"), "vx", await g("g.scene.player.vx"), "energy", round(await g("g.scene.player.boostEnergy")))
        await pg.keyboard.up("KeyA"); await pg.keyboard.up("ShiftLeft")
        # air boost
        await pg.keyboard.press("Space"); await pg.wait_for_timeout(150)
        await pg.keyboard.down("ShiftLeft"); await pg.wait_for_timeout(500)
        print("air boost y", round(await g("g.scene.player.y")), "vy", round(await g("g.scene.player.vy")))
        await pg.keyboard.up("ShiftLeft")
        # aim at walker
        box = await pg.locator("#screen").bounding_box()
        wx = await g("g.scene.targets[2].x"); wy = await g("g.scene.targets[2].y")
        await pg.mouse.move(box["x"] + wx/480*box["width"], box["y"] + wy/270*box["height"])
        await pg.wait_for_timeout(1500)
        print("aim deg", round(await g("g.scene.player.aimDeg")), "hits", await g("g.scene.hits"))
        await pg.screenshot(path=f"{OUT}/pc.png")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(100)
        print("paused after Esc", await g("g.paused"))
        await pg.screenshot(path=f"{OUT}/pc_paused.png")
        await pg.click("#btn-resume"); await pg.wait_for_timeout(100)
        print("paused after resume", await g("g.paused"))

        # ---------- iPhone landscape ----------
        ctx = await b.new_context(viewport={"width":844,"height":390}, device_scale_factor=3, is_mobile=True, has_touch=True,
            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
        mp = await ctx.new_page()
        mp.on("pageerror", lambda e: errors.append(f"Mobile pageerror: {e}"))
        await mp.goto(URL + "?debug=1&range=1"); await mp.wait_for_timeout(500)
        gm = lambda expr: mp.evaluate(f"(() => {{ const g = window.__game; return {expr}; }})()")
        print("iPhone scale", await gm("g.scale"), "touch", await gm("g.input.touchMode"), "touch-ui hidden", await mp.evaluate("document.getElementById('touch-ui').hidden"))
        cdp = await ctx.new_cdp_session(mp)
        pad = await mp.locator("#pad").bounding_box()
        jump = await mp.locator("#btn-jump").bounding_box()
        scr = await mp.locator("#screen").bounding_box()
        px, py = pad["x"]+pad["width"]*0.85, pad["y"]+pad["height"]/2
        ax, ay = scr["x"]+scr["width"]*0.6, scr["y"]+scr["height"]*0.25
        x0 = await gm("g.scene.player.x")
        # finger 1 on pad (right), finger 2 aims
        await cdp.send("Input.dispatchTouchEvent", {"type":"touchStart","touchPoints":[{"x":px,"y":py,"id":1}]})
        await cdp.send("Input.dispatchTouchEvent", {"type":"touchStart","touchPoints":[{"x":px,"y":py,"id":1},{"x":ax,"y":ay,"id":2}]})
        await mp.wait_for_timeout(500)
        x1 = await gm("g.scene.player.x")
        print("pad move", round(x0), "->", round(x1), "aim", await gm("[Math.round(g.input.aim.x), Math.round(g.input.aim.y)]"))
        await mp.screenshot(path=f"{OUT}/iphone.png")
        await cdp.send("Input.dispatchTouchEvent", {"type":"touchEnd","touchPoints":[{"x":ax,"y":ay,"id":2}]})
        await cdp.send("Input.dispatchTouchEvent", {"type":"touchEnd","touchPoints":[]})
        await mp.wait_for_timeout(100)
        print("after release moveX", await gm("g.input.moveX"), "aim kept", await gm("[Math.round(g.input.aim.x), Math.round(g.input.aim.y)]"))
        jx, jy = jump["x"]+jump["width"]/2, jump["y"]+jump["height"]/2
        await cdp.send("Input.dispatchTouchEvent", {"type":"touchStart","touchPoints":[{"x":jx,"y":jy,"id":3}]})
        await mp.wait_for_timeout(150)
        print("touch jump y", round(await gm("g.scene.player.y")))
        await cdp.send("Input.dispatchTouchEvent", {"type":"touchEnd","touchPoints":[]})
        # portrait
        await mp.set_viewport_size({"width":390,"height":844}); await mp.wait_for_timeout(300)
        print("portrait rotated", await gm("g.rotated"), "paused", await gm("g.paused"))
        await mp.screenshot(path=f"{OUT}/iphone_portrait.png")
        await b.close()
    print("ERRORS:", errors if errors else "none")

asyncio.run(main())
