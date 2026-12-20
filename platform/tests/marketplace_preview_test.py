from pathlib import Path
from playwright.sync_api import sync_playwright
import os
html = Path(os.environ.get('AROGYM_HTML', str(Path(__file__).with_name('index.html')))).resolve()
site = html.parent.parent
real = os.environ.get('AROGYM_REQUIRE_REAL_ASSETS') == '1'
def document():
    return html.read_text().replace('<link rel="stylesheet" href="/coaching-hero.css">','<style>'+(site/'coaching-hero.css').read_text()+'</style>')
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
        page.set_content(document())
        assert page.locator('h1').count()==1
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), w
        assert page.locator('nav a').count()==5
        assert page.locator('#founding-coach').is_visible()
        assert page.locator('#founding-coach a[href="https://calendly.com/arogym/arogym-consultation"]').count()==1
        assert page.locator('a[href="/become-a-trainer/"]').count()>=2
        assert page.locator('form, input[type=password], input[type=email]').count()==0
        assert page.locator('#navlinks a[href="#pricing"]').count()==1
        assert page.locator('#group-price').inner_text()=='$79'
        assert page.locator('#personal-price').inner_text()=='$119'
        assert page.locator('#couples-offer').is_visible()
        assert not page.locator('#india-fallback').is_visible()
        assert not page.locator('#earn-fallback').is_visible()
        assert page.locator('#group-cta').get_attribute('href')=='/#pricing'
        page.locator('#price-region').select_option('INR')
        assert page.locator('#group-price').inner_text()=='₹999–₹1,499'
        assert page.locator('#personal-price').inner_text()=='₹2,999'
        assert page.locator('#premium-price').inner_text()=='₹5,999–₹9,999'
        assert 'not converted USD' in page.locator('#price-note').inner_text()
        assert not page.locator('#couples-offer').is_visible()
        assert page.locator('#group-cta').get_attribute('href')=='https://calendly.com/arogym/arogym-consultation'
        assert page.locator('#group-cta').get_attribute('target')=='_blank'
        assert 'noopener' in (page.locator('#group-cta').get_attribute('rel') or '')
        assert 'noreferrer' in (page.locator('#group-cta').get_attribute('rel') or '')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), w
        page.locator('#price-region').select_option('USD')
        assert page.locator('#group-cta').get_attribute('href')=='/#pricing'
        assert page.locator('#group-cta').get_attribute('target') is None
        assert page.locator('#couples-offer').is_visible()
        assert page.locator('#group-price').inner_text()=='$79'
        assert page.locator('#earn-gross').inner_text()=='$2,380.00'
        assert page.locator('#earn-fee').inner_text()=='$357.00'
        assert page.locator('#earn-net').inner_text()=='$2,023.00'
        page.locator('#earn-rate').select_option('10')
        assert page.locator('#earn-net').inner_text()=='$2,142.00'
        assert 'Founding offer scenario' in page.locator('#earn-status').inner_text()
        assert page.locator('#earn-rate option[value="7"]').count()==0
        assert '7%' not in page.locator('#earnings-estimate').inner_text()
        page.locator('#earn-rate').select_option('15')
        page.locator('#earn-currency').select_option('INR')
        assert page.locator('#earn-price').input_value()=='2999'
        assert page.locator('#earn-gross').inner_text()=='₹59,980.00'
        assert page.locator('#earn-fee').inner_text()=='₹8,997.00'
        assert page.locator('#earn-net').inner_text()=='₹50,983.00'
        page.locator('#earn-clients').fill('0')
        assert page.locator('#earn-net').inner_text()=='₹0.00'
        page.locator('#earn-clients').fill('1.5')
        assert page.locator('#earn-net').inner_text()=='—'
        page.locator('#earn-clients').fill('20')
        page.locator('#earn-price').fill('')
        assert page.locator('#earn-net').inner_text()=='—'
        page.locator('#earn-currency').select_option('USD')
        page.locator('#earn-price').fill('1.03')
        page.locator('#earn-clients').fill('3')
        assert page.locator('#earn-fee').inner_text()=='$0.45'
        assert page.locator('#earn-net').inner_text()=='$2.64'
        page.locator('#earn-price').fill('119')
        page.locator('#earn-clients').fill('20')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), w
        assert page.locator('#language option[value="hindi"]').count()==0
        assert page.locator('#format option[value="inperson"]').count()==0
        assert page.locator('#budget option[value="50"]').count()==0
        assert page.locator('#schedule option[value="other"]').count()==0
        assert page.locator('#format option[value="online"]').count()==1
        recovery = page.locator('#no-match').text_content()
        assert 'Reset filters' in recovery
        assert 'Book a free 30-min consult' in recovery
        assert 'Are you a Telugu coach? Apply to join' in recovery
        page.locator('#language').select_option('telugu')
        page.locator('#format').select_option('online')
        page.locator('#budget').select_option('100')
        page.locator('#schedule').select_option('india-morning')
        assert page.locator('#founding-coach').is_visible() and not page.locator('#no-match').is_visible()
        page.locator('.reset').click()
        assert page.locator('#goal').input_value()==''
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
            page.locator('#navlinks a[href="#how"]').click()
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
        print(f'PASS {w}px: layout, navigation, filters, pricing, earnings, empty state, booking, trainer enquiry, details, {"real assets" if real else "offline image fallback"}; no JS errors')
        page.close()
    page=b.new_page(viewport={'width':375,'height':900},java_script_enabled=False)
    page.route('https://arogym.pages.dev/**',lambda r:r.abort())
    page.set_content(document())
    assert page.locator('#navlinks a[href="#find"]').is_visible()
    assert page.locator('#group-price').inner_text()=='$79'
    assert page.locator('#personal-price').inner_text()=='$119'
    assert not page.locator('#price-region').is_visible()
    assert not page.locator('#earnings-estimate').is_visible()
    assert page.locator('#india-fallback').is_visible()
    assert page.locator('#earn-fallback').is_visible()

    assert page.locator('#founding-coach a[href="https://calendly.com/arogym/arogym-consultation"]').is_visible()
    page.close(); b.close()
    print('PASS no-JavaScript mobile navigation and booking fallback')
