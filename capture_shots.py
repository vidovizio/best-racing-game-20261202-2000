import os
import asyncio
from playwright.async_api import async_playwright

async def capture_shot(name, out_path):
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1280, 'height': 720})
        await page.goto(f'http://localhost:8080/game/index.html?shot={name}', wait_until='networkidle')
        await page.wait_for_function("document.body.dataset.shotDone === 'true'", timeout=30000)
        await page.wait_for_timeout(500)
        canvas = page.locator('#game')
        await canvas.screenshot(path=out_path, type='jpeg', quality=88)
        await browser.close()
        print(f"Captured {name} -> {out_path}")

async def main():
    shots = [
        ('start', '/home/ubuntu/makefun-best-racing-game-20261202-2000/screenshots/1-start.jpg'),
        ('play', '/home/ubuntu/makefun-best-racing-game-20261202-2000/screenshots/2-play.jpg'),
        ('finish', '/home/ubuntu/makefun-best-racing-game-20261202-2000/screenshots/3-finish.jpg'),
        ('result', '/home/ubuntu/makefun-best-racing-game-20261202-2000/screenshots/4-result.jpg'),
    ]

    for name, path in shots:
        await capture_shot(name, path)
        size = os.path.getsize(path)
        print(f"  Size: {size} bytes ({size/1024:.1f} KiB)")

asyncio.run(main())
