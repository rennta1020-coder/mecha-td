# 音の準備：iPhone で許される操作（指を離す・押し終える）で動き出すこと、止まっても次の操作で戻ること、失敗してもゲームが止まらないこと
import asyncio
from playwright.async_api import async_playwright
URL = "http://localhost:8765/?stage=1&nosw#debug"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
ST = "import('/src/audio/sound.js').then(m => m.sound.status)"

async def main():
    errs = []
    async with async_playwright() as p:
        # 音の自動再生を禁止した状態（スマホと同じく、操作がないと鳴らせない）で確かめる
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--autoplay-policy=user-gesture-required"])
        ctx = await b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)
        print("起動直後:", await pg.evaluate(ST))
        # 指を置いただけ（pointerdown）では準備しない
        await pg.evaluate("document.getElementById('screen').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))")
        print("指を置いただけ:", await pg.evaluate(ST))
        await pg.tap("#btn-start"); await pg.wait_for_timeout(400)
        print("出撃ボタンをタップ:", await pg.evaluate(ST))
        # 自分で止めた（iPhone の「中断」と同じく再生していない状態）→ 次のタップで戻る
        await pg.evaluate("import('/src/audio/sound.js').then(m => m.sound.ctx.suspend())"); await pg.wait_for_timeout(200)
        print("止まった状態:", await pg.evaluate(ST))
        await pg.tap("#screen"); await pg.wait_for_timeout(300)
        print("画面をタップ:", await pg.evaluate(ST))
        # アプリが隠れた→戻った：音量だけ0にして、仕組みは止めない
        await pg.evaluate("import('/src/audio/sound.js').then(m => m.sound.suspend(true))")
        hid = await pg.evaluate("import('/src/audio/sound.js').then(m => [m.sound.ctx.state, m.sound.master.gain.value])")
        await pg.evaluate("import('/src/audio/sound.js').then(m => m.sound.suspend(false))"); await pg.wait_for_timeout(100)
        back = await pg.evaluate("import('/src/audio/sound.js').then(m => [m.sound.ctx.state, m.sound.master.gain.value])")
        print("隠れたとき:", hid, "／ 戻ったとき:", back)
        print("デバッグ表示:", (await pg.evaluate("document.getElementById('debug').textContent")).split("\n")[1] if await pg.evaluate("document.getElementById('debug').textContent.includes('音:')") else "NG")
        await pg.screenshot(path="tests/shots/audio_debug.png")
        # 準備が失敗する端末でも、ゲームは止まらず、次の操作でやり直す
        p2 = await ctx.new_page(); p2.on("pageerror", lambda e: errs.append(str(e)))
        await p2.add_init_script("window.__failAudio = 2; const Real = window.AudioContext; window.AudioContext = function () { if (window.__failAudio-- > 0) throw new Error('テスト用の失敗'); return new Real(); };")
        await p2.goto(URL); await p2.wait_for_timeout(300)
        await p2.tap("#btn-start"); await p2.wait_for_timeout(300)
        print("失敗する端末で出撃:", await p2.evaluate(ST), "／ 戦闘", "進行中" if await p2.evaluate("window.__game.scene.state !== 'ready'") else "NG")
        await p2.tap("#screen"); await p2.wait_for_timeout(300)
        print("もう一度タップ（3回目の準備で成功）:", await p2.evaluate(ST))
        await b.close()
    print("ERRORS:", errs or "none")
asyncio.run(main())
