"""Cinematic hero browser checks; no external assets or services required."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root = Path(__file__).resolve().parents[1] / 'preview'
html = (root / 'index.html').read_text(encoding='utf-8')
script = (root / 'hero-cinema.js').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    for width in (320, 375, 768, 1440):
        page = browser.new_page(viewport={'width':width,'height':900}, reduced_motion='no-preference')
        errors=[]
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.set_content(html)
        page.add_script_tag(content=script)
        page.wait_for_selector('.cinema-ready')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert page.locator('h1').is_visible()
        assert page.get_by_role('link',name='Book free 30-min consultation').is_visible()
        assert page.locator('#catalog article').count()==1
        assert 'Anish Jakkula' in page.locator('#catalog').inner_text()
        assert page.locator('#food figure').count()==8
        canvas=page.locator('.cinema-canvas')
        before=canvas.evaluate('c => c.toDataURL()')
        page.locator('#rotation').fill('180')
        page.wait_for_function('(before) => document.querySelector(".cinema-canvas").toDataURL() !== before',arg=before)
        if width==1440:
            page.evaluate('window.scrollTo({top:document.querySelector(".cinema-track").offsetTop + 500, behavior:"instant"})')
            page.wait_for_function('document.querySelector(".cinema-chapter small").textContent !== "01 / 03"')
            assert page.locator('.cinema-track .hero').evaluate('e => getComputedStyle(e).position')=='sticky'
        page.get_by_role('button',name='Pause motion').click()
        assert page.locator('.cinema-track').evaluate('e => e.classList.contains("motion-off")')
        assert page.locator('.cinema-track .hero').evaluate('e => getComputedStyle(e).position')=='relative'
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_function('document.querySelector(".cinema-toggle").disabled')
        assert page.get_by_role('button',name='Enable motion').is_disabled()
        assert not errors,errors
        print(f'PASS {width}px: layout, canvas rotation, pause, reduced motion, preserved Telugu content, JS errors')
        page.close()
    # Fallback: if a canvas context is unavailable, leave original hero untouched.
    page=browser.new_page()
    page.set_content(html)
    page.evaluate('HTMLCanvasElement.prototype.getContext = () => null')
    page.add_script_tag(content=script)
    assert page.locator('.cinema-track').count()==0
    assert page.locator('#sculpture').is_visible()
    assert page.get_by_role('link',name='Book free 30-min consultation').is_visible()
    print('PASS no-canvas fallback')
    browser.close()
