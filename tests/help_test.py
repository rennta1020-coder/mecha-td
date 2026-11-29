# 操作方法：タイトルの表、戦闘中の「?」（ゲームが止まる）、一時停止画面から、作戦マップから
import asyncio
from playwright.async_api import async_playwright
URL = "http://localhost:8765/"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720}); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL + "?stage=1&nosw"); await pg.evaluate("localStorage.clear()"); await pg.goto(URL + "?stage=1&nosw&r=1"); await pg.wait_for_timeout(300)
        print("タイトル（PC）:", await pg.evaluate("[...document.querySelectorAll('#start-hint dt')].map(e => e.textContent).join(' ')"),
              "/ 文字の大きさ", await pg.evaluate("getComputedStyle(document.querySelector('#start-hint .controls-grid')).fontSize"))
        await pg.screenshot(path="tests/shots/help_title_pc.png")
        print("タイトルで ? ボタン:", "表示" if await pg.is_visible("#btn-help") else "非表示")
        await pg.click("#btn-start"); await pg.wait_for_timeout(300)
        await pg.evaluate("window.__game.scene.skipPrep()")
        await pg.click("#btn-help"); await pg.wait_for_timeout(200)
        t0 = await pg.evaluate("window.__game.scene.t"); await pg.wait_for_timeout(500); t1 = await pg.evaluate("window.__game.scene.t")
        print("戦闘中に ? :", "パネル表示" if await pg.is_visible("#help") else "NG", "/ ゲーム", "停止" if t0 == t1 else "動いている")
        await pg.screenshot(path="tests/shots/help_battle_pc.png")
        await pg.click(".help-switch .chip-btn >> text=スマホ"); await pg.wait_for_timeout(100)
        print("スマホ表示に切替:", await pg.evaluate("[...document.querySelectorAll('#help-body kbd')].slice(0,3).map(e => e.textContent).join(' / ')"))
        await pg.click("#btn-help-close"); await pg.wait_for_timeout(300)
        t2 = await pg.evaluate("window.__game.scene.t")
        print("閉じると:", "再開" if t2 > t1 else "止まったまま", "/ パネル", "非表示" if not await pg.is_visible("#help") else "NG")
        # 一時停止画面から開いて閉じると、一時停止画面に戻る
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        await pg.click("#btn-pause-help"); await pg.wait_for_timeout(150)
        await pg.click("#btn-help-close"); await pg.wait_for_timeout(150)
        print("一時停止から開いて閉じる:", "一時停止画面に戻る" if await pg.is_visible("#overlay") and await pg.evaluate("window.__game.paused") else "NG")
        # 作戦マップから
        await pg.goto(URL + "?nosw&r=2"); await pg.wait_for_timeout(300)
        await pg.evaluate("window.__game.beginRun(1)"); await pg.wait_for_timeout(300)
        await pg.click(".map-help"); await pg.wait_for_timeout(150)
        print("作戦マップから:", "パネル表示" if await pg.is_visible("#help") else "NG")
        await pg.screenshot(path="tests/shots/help_map_pc.png")
        await pg.click("#btn-help-close")
        # iPhone（回転表示）：タイトルと戦闘中
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
        mp = await ctx.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
        await mp.goto(URL + "?stage=1&nosw"); await mp.wait_for_timeout(400)
        await mp.screenshot(path="tests/shots/help_title_iphone.png")
        print("タイトル（iPhone）:", await mp.evaluate("[...document.querySelectorAll('#start-hint kbd')].map(e => e.textContent).join(' ')"))
        await mp.tap("#btn-start"); await mp.wait_for_timeout(300); await mp.tap("#btn-help"); await mp.wait_for_timeout(200)
        await mp.screenshot(path="tests/shots/help_battle_iphone.png")
        print("iPhone 閉じるボタンが押せる:", await mp.evaluate("""(() => { const r = document.getElementById('btn-help-close').getBoundingClientRect();
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el?.id === 'btn-help-close'; })()"""))
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
