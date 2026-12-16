"""Synthetic loopback browser journey; never run against production."""
from pathlib import Path
import os, subprocess
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[2]
def test_view(browser, width):
    env = {**os.environ, 'AROGYM_SYNTHETIC_DEMO': '1', 'PORT': '0'}
    proc = subprocess.Popen(['node','platform/src/marketplace-demo-server.mjs'], cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    try:
        addr = proc.stdout.readline().strip().split(' at ')[-1]
        assert addr.startswith('http://127.0.0.1:'), addr
        page=browser.new_page(viewport={'width':width,'height':900},reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(addr)
        def click(text): page.get_by_role('button',name=text,exact=True).click()
        def heading(name): expect(page.get_by_role('heading',name=name,exact=True)).to_be_visible()
        def text(t): expect(page.get_by_text(t,exact=True).first).to_be_visible()
        def role(name,heading_name): click(name);heading(heading_name)
        def no_overflow(): assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
        heading('Your coaching, connected.');no_overflow()
        role('Trainer','Trainer workspace');click('Submit sample profile');text('submitted')
        role('Operator','Operator workspace');click('Approve sample trainer');text('approved')
        click('Activate founding rate');expect(page.locator('#status')).to_have_text('Updated successfully.')
        role('Trainer','Trainer workspace');click('Publish package');heading('Personal coaching');no_overflow()
        role('Customer','Customer workspace');heading('Demo Trainer · Kiran')
        page.get_by_label('I agree to the synthetic coaching consent.').check();click('Request coaching');heading('Coaching request')
        role('Trainer','Trainer workspace');click('Accept request');text('accepted')
        role('Customer','Customer workspace');page.get_by_label('I accept the sample monthly renewal and cancellation terms. No real charge.').check();click('Create test checkout')
        expect(page.get_by_text('Subscription: pending · $119.00/month',exact=True)).to_be_visible()
        role('Operator','Operator workspace');click('Confirm test payment');text('paid')
        role('Trainer','Trainer workspace');click('Open workspace');heading('Shared workspace · active')
        page.get_by_label('Sample workout plan, one item per line').fill('Sample movement')
        click('Publish workout plan');text('Sample movement')
        role('Customer','Customer workspace');click('Open workspace');text('Sample movement')
        page.get_by_label('Sample check-in').fill('Sample check-in from customer');click('Log check-in');text('Sample check-in from customer')
        role('Trainer','Trainer workspace');click('Open workspace');text('Sample check-in from customer')
        # A different customer has neither workspace nor billing control.
        page.get_by_text('Isolation test accounts',exact=True).click();role('Customer B','Customer workspace')
        expect(page.get_by_role('button',name='Open workspace',exact=True)).to_have_count(0)
        role('Operator','Operator workspace');click('Advance 31 test days');click('Generate renewal invoice');click('Confirm test payment')
        expect(page.get_by_text('paid',exact=True)).to_have_count(2)
        click('Record test payout');expect(page.get_by_role('button',name='Record test payout')).to_have_count(0)
        role('Customer','Customer workspace');click('Cancel subscription');expect(page.get_by_text('Subscription: cancelled',exact=False)).to_be_visible()
        click('View billing');heading('Billing details');no_overflow()
        assert not errors,errors
        print(f'PASS {width}px: role switch, profile, offers, booking, checkout, payment, shared plans/check-ins, isolation, renewal, payout, cancellation, no JS errors/overflow')
        page.close()
    finally:
        proc.terminate();proc.wait(timeout=10)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    for width in (320,375,768,1440): test_view(browser,width)
    browser.close()
