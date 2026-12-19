"""Production-route browser smoke test; uses fixtures for binary assets locally."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64, os
root = Path(__file__).resolve().parents[2] / 'site'
origin = 'https://arogym-release.test'
require_real = os.environ.get('AROGYM_REQUIRE_REAL_ASSETS') == '1'
fixture = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==')
assets = {'/img/brand-hero.webp','/img/wfh-posture.webp','/img/food-home.webp','/img/sports-recovery.webp','/img/trainer.webp','/images/food/pesarattu.webp','/images/food/pappu-rice.webp','/images/food/ragi-mudde.webp','/images/food/chicken-curry.webp','/images/food/paneer-tikka.webp','/images/food/idli-sambar.webp','/images/food/vegetable-upma.webp','/images/food/hyderabadi-biryani.webp'}
fonts = {'/fonts/manrope-latin.woff2','/fonts/clash-display-600.woff2'}
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    for width in (320,375,768,1440):
        page = browser.new_page(viewport={'width':width,'height':900})
        unexpected=[]; errors=[]; seen=set()
        def route(r):
            path=r.request.url.removeprefix(origin)
            seen.add(path)
            if path in ('/experience/','/experience/premium-ui.css','/experience/hero-cinema.js','/experience/hero-story.js'):
                file=root / path.lstrip('/')
                if file.is_dir(): file=file/'index.html'
                r.fulfill(path=str(file))
            elif path in assets:
                file=root/path.lstrip('/')
                if file.is_file(): r.fulfill(path=str(file),content_type='image/webp')
                elif require_real: unexpected.append('Missing asset: '+path); r.abort()
                else: r.fulfill(body=fixture,content_type='image/png')
            elif path in fonts:
                file=root/path.lstrip('/')
                if file.is_file(): r.fulfill(path=str(file),content_type='font/woff2')
                elif require_real: unexpected.append('Missing font: '+path); r.abort()
                else: r.abort()
            else:
                unexpected.append(r.request.url); r.abort()
        page.route('**/*',route)
        page.on('pageerror',lambda e: errors.append(str(e)))
        html=(root/'experience/index.html').read_text()
        page.set_content(html.replace('<head>', '<head><base href="'+origin+'/experience/">'))
        page.wait_for_selector('.cinema-ready')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
        assert page.get_by_role('link',name='Book free 30-min consultation').get_attribute('href')=='https://calendly.com/arogym/arogym-consultation'
        assert page.locator('#catalog article').count()==1 and 'Anish Jakkula' in page.locator('#catalog').inner_text()
        assert page.locator('#food figure').count()==8
        assert '$158' in page.locator('#program').inner_text()
        assert page.locator('meta[name=robots]').get_attribute('content')=='noindex, nofollow'
        assert page.locator('form, input[type=password], input[type=email]').count()==0
        if width==1440:
            page.evaluate('window.scrollTo({top:document.querySelector(".cinema-track").offsetTop+400,behavior:"instant"})')
            page.wait_for_function('document.querySelector(".story-nav button:nth-child(2)").getAttribute("aria-pressed")==="true" || document.querySelector(".story-nav button:nth-child(3)").getAttribute("aria-pressed")==="true"')
        page.get_by_role('button',name='Pause motion').click()
        for name,selector in [('Nourish','.story-food'),('Connect','.story-connect')]:
            page.get_by_role('button',name=name,exact=True).click()
            assert page.locator(selector).is_visible(),name
            assert page.get_by_role('button',name=name,exact=True).get_attribute('aria-pressed')=='true'
        page.get_by_role('button',name='Train',exact=True).click()
        assert not page.locator('.story-food').is_visible() and not page.locator('.story-connect').is_visible()
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_function('document.querySelector(".cinema-toggle").disabled')
        page.get_by_role('button',name='Nourish',exact=True).click()
        assert page.locator('.story-food').is_visible()
        assert page.locator('.story-food .meal').first.evaluate('e=>getComputedStyle(e).animationName')=='none'
        if require_real:
            page.locator('img').evaluate_all('(els)=>els.forEach(e=>e.loading="eager")')
            page.wait_for_function('Array.from(document.images).every(e=>e.complete && e.naturalWidth>0)')
            page.evaluate('document.fonts.ready')
            assert page.evaluate('document.fonts.check("600 20px Clash") && document.fonts.check("400 20px Manrope")')
            assert assets|fonts <= seen,(assets|fonts)-seen
        assert not errors,errors
        assert not unexpected,unexpected
        paths=page.locator('img[src],link[rel=stylesheet],script[src]').evaluate_all('(els)=>els.map(e=>new URL(e.src||e.href).pathname)')
        assert set(paths) <= assets|{'/experience/hero-cinema.js','/experience/hero-story.js','/experience/premium-ui.css'},paths
        page.close();print(f'PASS {width}px: production path, story chapters, scroll, motion, content, asset URLs, no JS errors')
    browser.close()
