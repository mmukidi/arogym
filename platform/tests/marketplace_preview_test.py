from pathlib import Path
from playwright.sync_api import sync_playwright
import os
html = Path(os.environ.get('AROGYM_HTML', str(Path(__file__).with_name('index.html')))).resolve()
site = html.parent.parent
real = os.environ.get('AROGYM_REQUIRE_REAL_ASSETS') == '1'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    for w in (320, 375, 768, 1440):
        page = b.new_page(viewport={'width':w,'height':900},reduced_motion='reduce')
        errors=[]; missing=[]; seen=set()
        page.on('pageerror', lambda e: errors.append(str(e)))
        def route(r):
            path=r.request.url.removeprefix('https://arogym.pages.dev/')
            if path.startswith(('img/','images/food/')) and real:
                f=site/path
                if f.is_file():
                    seen.add(path);r.fulfill(path=str(f),content_type='image/webp');return
                missing.append(path)
            r.abort()
        page.route('https://arogym.pages.dev/**', route)
        page.set_content(html.read_text())
        assert page.locator('h1').count()==1
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), w
        assert page.locator('nav a').count()==5
        assert page.locator('#founding-coach').is_visible()
        assert page.locator('#founding-coach a[href="https://calendly.com/arogym/arogym-consultation"]').count()==1
        assert page.locator('a[href="mailto:arogym.us@gmail.com?subject=AROGYM%20trainer%20interest"]').count()==1
        assert page.locator('form, input[type=password], input[type=email]').count()==0
        page.locator('#language').select_option('hindi')
        assert page.locator('#no-match').is_visible() and not page.locator('#founding-coach').is_visible()
        page.locator('.reset').click()
        assert page.locator('#founding-coach').is_visible()
        page.locator('#budget').select_option('50')
        assert page.locator('#no-match').is_visible()
        page.locator('#budget').select_option('100')
        assert page.locator('#founding-coach').is_visible()
        page.locator('#format').select_option('inperson')
        assert page.locator('#no-match').is_visible()
        page.locator('.reset').click()
        page.locator('#schedule').select_option('other')
        assert page.locator('#no-match').is_visible()
        page.locator('#schedule').select_option('india-morning')
        assert page.locator('#founding-coach').is_visible()
        page.locator('.reset').click()
        page.locator('[data-goal=mobility]').click()
        assert page.locator('#goal').input_value()=='mobility'
        page.locator('.coach-detail summary').click()
        assert page.locator('.coach-detail').get_attribute('open') is not None
        if w<=680:
            page.locator('.menu').click()
            assert page.locator('#navlinks').is_visible()
            page.keyboard.press('Escape')
            assert not page.locator('#navlinks').is_visible()
            page.locator('.menu').click()
            page.locator('#navlinks a[href="#trainers"]').click()
            assert not page.locator('#navlinks').is_visible()
        page.locator('img').evaluate_all('(els)=>els.forEach(e=>e.loading="eager")')
        if real:
            page.wait_for_function('Array.from(document.images).every(e=>e.complete && e.naturalWidth>0 && !e.hidden)')
            assert len(seen)==6,seen
        else:
            page.wait_for_function('Array.from(document.images).every(e=>e.complete && e.hidden)')
        assert not errors,errors
        assert not missing,missing
        if w in (375,1440):
            page.evaluate('window.scrollTo(0,0)');page.screenshot(path=str(html.with_name(f'preview-{w}.png')),full_page=True)
        print(f'PASS {w}px: layout, navigation, filters, empty state, booking, trainer enquiry, details, {"real assets" if real else "offline image fallback"}; no JS errors')
        page.close()
    page=b.new_page(viewport={'width':375,'height':900},java_script_enabled=False)
    page.route('https://arogym.pages.dev/**',lambda r:r.abort())
    page.set_content(html.read_text())
    assert page.locator('#navlinks a[href="#find"]').is_visible()
    assert page.locator('#founding-coach a[href="https://calendly.com/arogym/arogym-consultation"]').is_visible()
    page.close(); b.close()
    print('PASS no-JavaScript mobile navigation and booking fallback')
