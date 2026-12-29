"""Run against local game files in headless Chromium. No site deployment needed."""
import shutil
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    chrome = shutil.which("google-chrome") or shutil.which("chromium")
    browser = playwright.chromium.launch(
        executable_path=chrome, args=["--enable-unsafe-swiftshader"],
    )
    page = browser.new_page(viewport={"width": 960, "height": 600}, has_touch=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)
    page.goto(Path("index.html").resolve().as_uri())
    page.locator("#start").tap()
    page.locator("#pauseBtn").tap()
    expect(page.locator("#paused")).to_be_visible()
    page.locator("#resume").tap()
    expect(page.locator("#dialog")).to_be_hidden()
    if errors:
        raise RuntimeError(errors)
    browser.close()
