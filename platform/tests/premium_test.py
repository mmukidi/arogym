"""Premium editorial design regression, with no third-party network dependency."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root = Path(__file__).resolve().parents[1] / 'preview'
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'premium-ui.css').read_text(encoding='utf-8')
js = (root / 'hero-cinema.js').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    for width in (320, 375, 768, 1440):
        page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='no-preference')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_content(html)
        page.add_style_tag(content=css)
        page.add_script_tag(content=js)
        page.wait_for_selector('.cinema-ready')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert page.locator('h1').inner_text().replace('\n',' ') == 'Stronger. Healthier. Together.'
        assert page.locator('.hero .tag').first.inner_text().lower().find('telugu families') >= 0
        assert page.locator('.hero h1 span').evaluate('e => getComputedStyle(e).color') == 'rgb(200, 250, 112)'
        assert page.locator('#experience .editorial-card').count() == 3
        for label, target in [('Explore the program', '#program'), ('Explore Telugu nutrition', '#food'), ('Preview coaching', '#coaching')]:
            assert page.get_by_role('link',name=label,exact=False).get_attribute('href') == target
            assert page.locator(target).count() == 1
        assert page.get_by_role('link',name='Book free 30-min consultation').get_attribute('href') == 'https://calendly.com/arogym/arogym-consultation'
        assert 'Anish Jakkula' in page.locator('#catalog').inner_text()
        assert page.locator('#food figure').count() == 8
        assert '$158' in page.locator('#program').inner_text()
        if width == 1440:
            page.evaluate('window.scrollTo({top:document.querySelector(".cinema-track").offsetTop + 500,behavior:"instant"})')
            page.wait_for_function('document.querySelector(".cinema-chapter small").textContent !== "01 / 03"')
            assert page.locator('.hero').evaluate('e => getComputedStyle(e).position') == 'sticky'
        before = page.locator('.cinema-canvas').evaluate('e => e.toDataURL()')
        page.locator('#rotation').fill('180')
        page.wait_for_function('(before)=>document.querySelector(".cinema-canvas").toDataURL() !== before',arg=before)
        page.get_by_role('button',name='Pause motion').click()
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_function('document.querySelector(".cinema-toggle").disabled')
        assert page.locator('.hero').evaluate('e => getComputedStyle(e).position') == 'relative'
        assert not errors, errors
        page.close()
        print(f'PASS {width}px: layout, styling, editorial navigation, Telugu content, 3D and motion controls')
    browser.close()
