# PWA：マニフェストとアイコン、サービスワーカーの登録、オフラインで起動できること
import asyncio, os, re, json
from playwright.async_api import async_playwright
URL = "http://localhost:8765/?stage=1"

def check_files():
    sw = open("sw.js").read()
    listed = set(re.findall(r"^  '([^']+)',$", sw, re.M))
    need = {os.path.relpath(os.path.join(d, f)) for d, _, fs in os.walk("src") for f in fs if f.endswith(".js")}
    need |= {"index.html", "style.css", "manifest.webmanifest"}
    missing = sorted(need - listed)
    extra = sorted(f for f in listed - {"./"} if not os.path.exists(f))
    print("sw.js の一覧：", "抜けなし" if not missing else f"抜け {missing}", "/", "余分なし" if not extra else f"存在しない {extra}")
    m = json.load(open("manifest.webmanifest"))
    print("manifest：", m["name"], m["display"], m["orientation"], [i["sizes"] for i in m["icons"]])
    for i in m["icons"]: assert os.path.exists(i["src"]), i["src"]
    return not missing and not extra

async def main():
    ok = check_files()
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 960, "height": 540})
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL)
        state = await pg.evaluate("""async () => { const r = await navigator.serviceWorker.ready; return r.active?.state; }""")
        print("サービスワーカー：", state)
        await pg.wait_for_timeout(800)  # 保存が終わるのを待つ
        await ctx.set_offline(True)
        await pg.reload(); await pg.wait_for_timeout(800)
        alive = await pg.evaluate("typeof window.__game === 'object' && !document.getElementById('start').hidden")
        print("オフラインで起動：", "OK" if alive else "NG")
        await pg.click("#btn-start"); await pg.wait_for_timeout(400)
        print("オフラインで出撃：", "OK" if await pg.evaluate("window.__game.scene.state !== 'ready'") else "NG")
        await ctx.set_offline(False)
        await b.close()
    print("ERRORS:", errs or ("none" if ok else "sw.js list"))
asyncio.run(main())
