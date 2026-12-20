"""Run the actual pages in Chromium, serving repository assets only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import os
site=Path("site").resolve()
origin="https://arogym.pages.dev"
def local(route):
    url=urlsplit(route.request.url)
    if url.hostname!="arogym.pages.dev":
        return route.abort()
    path=(site/url.path.lstrip("/")).resolve()
    if path.is_dir(): path=path/"index.html"
    if path.is_relative_to(site) and path.is_file(): return route.fulfill(path=str(path))
    route.abort()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
    for width in (320,375,768,1440,3840):
        page=b.new_page(viewport={"width":width,"height":900}, reduced_motion="reduce")
        page.route("**/*",local)
        for path in ("/","/marketplace/"):
            page.goto(origin+path)
            pic=page.locator(".cover-photo")
            assert pic.evaluate("el=>el.complete && el.naturalWidth>0")
            if width==3840: assert '3840.webp' in pic.evaluate("el=>el.currentSrc")
            assert page.locator("h1").count()==1
            assert page.locator(".cover").evaluate("e=>getComputedStyle(e).position==='relative' && e.scrollWidth<=e.clientWidth+1"),width
            assert page.locator(".cover-links a").count()==2
            assert pic.evaluate("e=>getComputedStyle(e).animationName==='none'")
            assert page.locator('.cover-links a').evaluate_all('(as)=>as.every(a=>a.getBoundingClientRect().right<=innerWidth+1)')
            if width in (375,1440):
                page.screenshot(path=f"hero-{width}-{'home' if path=='/' else 'market'}.png")
            if path=="/":
                page.goto(origin+"/#pricing")
                assert page.locator("#pricing").is_visible()
                assert page.locator('.price-card a[href^="https://calendly.com/arogym/arogym-consultation"]').count()==2
                assert page.locator('a[href="#"]:visible').count()==0
            else:
                page.locator('.cover-links a[href="#find"]').click()
                assert page.url.endswith('#find')
                page.locator('.cover-links a[href="/become-a-trainer/"]').click()
                assert '/become-a-trainer' in page.url
                assert page.locator('h1').count()==1
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        page.close()
        print('PASS hero routes, motion preference, responsive image and actions',width)
    b.close()
