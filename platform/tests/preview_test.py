"""Telugu-first preview smoke tests; asset references checked against repo separately."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
source = Path(__file__).resolve().parents[1] / 'preview' / 'index.html'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    for width in (320, 375, 768, 1440):
        page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_content(source.read_text(encoding='utf-8'))
        assert page.title().startswith('AROGYM')
        assert page.locator('h1').count() == 1
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert page.locator('meta[name=robots]').get_attribute('content') == 'noindex, nofollow'
        page.keyboard.press('Tab')
        assert page.locator(':focus').inner_text() == 'Skip to content'
        page.get_by_role('link', name='Meet Anish').click()
        assert page.url.endswith('#trainers')
        assert page.locator('#catalog article:visible').count() == 1
        assert 'Anish Jakkula' in page.locator('#catalog').inner_text()
        assert 'pending verification' in page.locator('#catalog').inner_text()
        for specialty in ('strength', 'mobility'):
            page.select_option('#specialty', specialty)
            assert page.locator('#catalog article:visible').count() == 1
        page.select_option('#specialty', 'sports')
        assert page.locator('#empty').is_visible()
        page.select_option('#specialty', 'all')
        page.select_option('#setting', 'home')
        assert page.locator('#catalog article:visible').count() == 1
        assert page.locator('#food figure').count() == 8
        assert '$79 / month' in page.locator('#program').inner_text()
        assert '$158' in page.locator('#program').inner_text()
        assert page.get_by_role('link', name='Book free 30-min consultation').get_attribute('href') == 'https://calendly.com/arogym/arogym-consultation'
        page.locator('#rotation').fill('180')
        assert page.locator('#sculpture').evaluate("e => e.style.getPropertyValue('--angle')") == '180deg'
        assert page.locator('form, input[type=password], input[type=email]').count() == 0
        assert not errors, errors
        page.close()
        print(f'PASS {width}px: Telugu content, trainer filters, program, consultation URL, food gallery, layout, keyboard, 3D rotation, privacy, no JS errors')
    browser.close()
