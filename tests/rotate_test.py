import asyncio
from playwright.async_api import async_playwright
URL="http://localhost:8765/?debug=1"; OUT="tests/shots"
UA="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
async def main():
    import os; os.makedirs(OUT, exist_ok=True)
    errs=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        # PC: full-width move + turn around
        pg=await b.new_page(viewport={"width":1280,"height":720})
        pg.on("pageerror",lambda e:errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(400)
        g=lambda e: pg.evaluate(f"(()=>{{const g=window.__game;return {e};}})()")
        await pg.keyboard.down("KeyD"); await pg.wait_for_timeout(5500); await pg.keyboard.up("KeyD")
        print("PC far right x", round(await g("g.scene.player.x")))
        box=await pg.locator("#screen").bounding_box()
        await pg.mouse.move(box["x"]+100/480*box["width"], box["y"]+120/270*box["height"]); await pg.wait_for_timeout(300)
        print("aim behind -> facing", await g("g.scene.player.facing"), "deg", round(await g("g.scene.player.aimDeg")), "bullet vx<0", await g("g.scene.bullets.slice(-1)[0]?.vx < 0"))
        await pg.screenshot(path=f"{OUT}/pc_turn.png")
        await pg.keyboard.down("KeyA"); await pg.wait_for_timeout(5500); await pg.keyboard.up("KeyA")
        print("PC far left x", round(await g("g.scene.player.x")), "rotated", await g("g.rotated"))
        # iPhone portrait (rotation lock)
        ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=3,is_mobile=True,has_touch=True,user_agent=UA)
        mp=await ctx.new_page(); mp.on("pageerror",lambda e:errs.append(str(e)))
        await mp.goto(URL); await mp.wait_for_timeout(500)
        gm=lambda e: mp.evaluate(f"(()=>{{const g=window.__game;return {e};}})()")
        print("portrait rotated", await gm("g.rotated"), "scale", await gm("g.scale"), "paused", await gm("g.paused"))
        cdp=await ctx.new_cdp_session(mp)
        W=390
        def client(lx,ly): return (W-ly, lx)   # local -> client
        pad=await mp.evaluate("(()=>{const e=document.getElementById('pad');return [e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]})()")
        cv=await mp.evaluate("(()=>{const e=document.getElementById('screen'),s=document.getElementById('stage');const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height,e.offsetWidth,e.offsetHeight]})()")
        print("pad local", pad, "canvas client rect", [round(v) for v in cv])
        px,py=client(pad[0]+pad[2]*0.85, pad[1]+pad[3]/2)
        # canvas local rect: app size 844x390 centered
        cw,ch=cv[4],cv[5]; cl=(844-cw)/2; ct=(390-ch)/2
        ax,ay=client(cl+cw*0.6, ct+ch*0.25)
        x0=await gm("g.scene.player.x")
        await cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":px,"y":py,"id":1}]})
        await cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":px,"y":py,"id":1},{"x":ax,"y":ay,"id":2}]})
        await mp.wait_for_timeout(500)
        print("rotated pad move", round(x0),"->",round(await gm("g.scene.player.x")), "aim (expect ~288,68)", await gm("[Math.round(g.input.aim.x),Math.round(g.input.aim.y)]"))
        await mp.screenshot(path=f"{OUT}/iphone_rotated.png")
        await cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
        # back to real landscape
        await mp.set_viewport_size({"width":844,"height":390}); await mp.wait_for_timeout(400)
        print("landscape rotated", await gm("g.rotated"), "scale", await gm("g.scale"))
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
