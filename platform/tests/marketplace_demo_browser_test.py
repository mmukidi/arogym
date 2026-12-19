"""Synthetic loopback browser journey; never run against production."""
from pathlib import Path
import os, subprocess
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[2]
def test_view(browser, width):
    env = {**os.environ, 'AROGYM_SYNTHETIC_DEMO': '1', 'AROGYM_DEMO_PERSONAS': '1', 'PORT': '0'}
    proc = subprocess.Popen(['node','platform/src/marketplace-demo-server.mjs'], cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    try:
        addr = proc.stdout.readline().strip().split(' at ')[-1]
        assert addr.startswith('http://127.0.0.1:'), addr
        page=browser.new_page(viewport={'width':width,'height':900},reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(addr + '/?dev=1')
        def click(text): page.get_by_role('button',name=text,exact=True).click()
        def heading(name): expect(page.get_by_role('heading',name=name,exact=True)).to_be_visible()
        def text(t): expect(page.get_by_text(t,exact=True).first).to_be_visible()
        def role(name,heading_name): click(name);heading(heading_name)
        def no_overflow(): assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
        heading('Your coaching, connected.');no_overflow()
        role('Trainer','Trainer workspace');page.get_by_label('Display name').fill('Demo Trainer · Kiran');click('Submit trainer application');text('submitted')
        role('Operator','Operator workspace');click('Approve sample trainer');text('approved')
        click('Activate founding rate');expect(page.locator('#status')).to_have_text('Updated successfully.')
        expect(page.get_by_role('button', name='Activate founding rate', exact=True)).to_have_count(0)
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
        page.get_by_label('Nutrition education, one item per line').fill('Synthetic food pattern')
        click('Publish nutrition plan');text('Synthetic food pattern')
        page.get_by_label('Supplement education, one item per line').fill('Synthetic supplement education')
        click('Publish supplement education plan');text('Synthetic supplement education')
        role('Customer','Customer workspace');click('Open workspace');text('Sample movement')
        page.get_by_label('Meal log').fill('Vegetable upma');click('Log meal');text('Vegetable upma')
        page.get_by_label('Workout log').fill('Completed sample movement');click('Log workout');text('Completed sample movement')
        page.get_by_label('Sample check-in').fill('Sample check-in from customer');click('Log check-in');text('Sample check-in from customer')
        role('Trainer','Trainer workspace');click('Open workspace');text('Sample check-in from customer')
        page.get_by_label('Meal feedback').fill('Sample meal note');click('Send meal feedback');text('Sample meal note')
        # A different customer has neither workspace nor billing control.
        page.get_by_text('Isolation test accounts',exact=True).click();role('Customer B','Customer workspace')
        expect(page.get_by_role('button',name='Open workspace',exact=True)).to_have_count(0)
        role('Operator','Operator workspace');click('Advance 31 test days');click('Generate renewal invoice');click('Confirm test payment')
        expect(page.get_by_text('paid',exact=True)).to_have_count(2)
        click('Record test payout');expect(page.get_by_role('button',name='Record test payout')).to_have_count(0)
        role('Customer','Customer workspace');click('Cancel subscription');expect(page.get_by_text('Subscription: cancelled',exact=False)).to_be_visible()
        click('View billing');heading('Billing details');no_overflow()
        assert not errors,errors
        print(f'PASS {width}px: role switch, profile, offers, booking, checkout, payment, workout/nutrition/supplement plans, meal and workout logs, meal feedback, isolation, renewal, payout, cancellation, no JS errors/overflow')
        page.close()
    finally:
        proc.terminate();proc.wait(timeout=10)

def test_local_identity(browser, width):
    env = {**os.environ, 'AROGYM_SYNTHETIC_DEMO': '1', 'PORT': '0'}
    proc = subprocess.Popen(['node','platform/src/marketplace-demo-server.mjs'], cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    try:
        addr = proc.stdout.readline().strip().split(' at ')[-1]
        assert addr.startswith('http://127.0.0.1:'), addr
        page=browser.new_page(viewport={'width':width,'height':900},reduced_motion='reduce')
        other=browser.new_page(viewport={'width':width,'height':900},reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        other.on('pageerror',lambda e:errors.append(str(e)))
        def token_of(target):
            import re
            return re.search(r'[a-f0-9]{48}', target.locator('#local-token').inner_text()).group(0)
        def signup(target, email, role):
            target.locator('[data-auth-tab="signup"]').click()
            form=target.locator('#form-signup')
            form.get_by_label('Sign-up email').fill(email)
            form.get_by_label('Sign-up password').fill('local-pass-1')
            form.get_by_label('Account role').select_option(role)
            form.get_by_role('button', name='Create local account', exact=True).click()
            expect(target.locator('#status')).to_have_text('Account created. Verify the local token, then log in.')
            code=token_of(target)
            verify=target.locator('#form-verify')
            verify.get_by_label('Verification token').fill(code)
            verify.get_by_role('button', name='Verify email', exact=True).click()
            expect(target.locator('#status')).to_have_text('Email verified. You can log in.')
        def login(target, email, secret='local-pass-1'):
            target.locator('[data-auth-tab="login"]').click()
            form=target.locator('#form-login')
            form.get_by_label('Login email').fill(email)
            form.get_by_label('Login password').fill(secret)
            form.get_by_role('button', name='Log in', exact=True).click()
        page.goto(addr);other.goto(addr)
        expect(page.locator('#switcher')).to_be_hidden()
        signup(page, 'coach@local.test', 'trainer')
        login(page, 'coach@local.test')
        expect(page.get_by_role('heading', name='Trainer workspace', exact=True)).to_be_visible()
        page.get_by_label('Display name').fill('Coach Kiran')
        page.get_by_label('Profile slug').fill('kiran-coach')
        page.get_by_label('Bio').fill('Synthetic local coaching profile.')
        page.get_by_label('Languages Telugu').check()
        page.get_by_label('Languages English').check()
        page.get_by_label('Goals Strength').check()
        page.get_by_label('Specialties Strength').check()
        page.get_by_label('Formats Online').check()
        page.get_by_label('Time zone').select_option('America/New_York')
        page.get_by_label('Starting monthly rate').fill('119.00')
        page.get_by_label('Credential reference').fill('issuer-reference-only')
        page.get_by_role('button', name='Submit trainer application', exact=True).click()
        expect(page.get_by_text('submitted', exact=True).first).to_be_visible()
        page.get_by_role('button', name='Log out', exact=True).click()
        login(page, 'operator@local.test', 'local-operator-pass')
        expect(page.get_by_role('heading', name='Operator workspace', exact=True)).to_be_visible()
        page.get_by_role('button', name='Decline application', exact=True).click()
        expect(page.get_by_text('declined', exact=True).first).to_be_visible()
        page.get_by_role('button', name='Log out', exact=True).click()
        login(page, 'coach@local.test')
        page.get_by_role('button', name='Submit trainer application', exact=True).click()
        page.get_by_role('button', name='Log out', exact=True).click()
        login(page, 'operator@local.test', 'local-operator-pass')
        page.get_by_role('button', name='Approve sample trainer', exact=True).click()
        page.get_by_role('button', name='Suspend trainer', exact=True).click()
        expect(page.get_by_text('suspended', exact=True).first).to_be_visible()
        page.get_by_role('button', name='Reinstate trainer', exact=True).click()
        expect(page.get_by_text('approved', exact=True).first).to_be_visible()
        page.get_by_role('button', name='Log out', exact=True).click()
        login(page, 'coach@local.test')
        page.get_by_role('button', name='Save weekly hours', exact=True).click()
        expect(page.locator('[data-dst-winter="2026-01-07T14:00:00.000Z"]')).to_be_visible()
        expect(page.locator('[data-dst-summer="2026-07-01T13:00:00.000Z"]')).to_be_visible()
        page.get_by_role('button', name='Log out', exact=True).click()
        signup(other, 'client-b@local.test', 'customer')
        login(other, 'client-b@local.test')
        signup(page, 'client@local.test', 'customer')
        login(page, 'client@local.test')
        expect(page.get_by_role('heading', name='Coach Kiran', exact=True)).to_be_visible()
        page.get_by_label('Language').select_option('Hindi')
        page.get_by_role('button', name='Apply filters', exact=True).click()
        expect(page.get_by_role('heading', name='Coach Kiran', exact=True)).to_have_count(0)
        page.get_by_label('Language').select_option('Telugu')
        page.get_by_label('Specialty').select_option('Strength')
        page.get_by_role('button', name='Apply filters', exact=True).click()
        expect(page.get_by_role('heading', name='Coach Kiran', exact=True)).to_be_visible()
        slot=page.locator('[data-start="2026-12-16T14:00:00.000Z"]')
        other_slot=other.locator('[data-start="2026-12-16T14:00:00.000Z"]')
        expect(slot).to_be_visible();expect(other_slot).to_be_visible()
        slot.click();expect(page.locator('#status')).to_have_text('Updated successfully.')
        other_slot.click();expect(other.locator('#status')).to_have_text('Slot unavailable')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert not errors, errors
        print(f'PASS {width}px: local signup, verify, operator decline/suspend/reinstate, DST slots, filters, double-book rejection')
        page.close();other.close()
    finally:
        proc.terminate();proc.wait(timeout=10)

def test_dispute_ui(browser):
    env = {**os.environ, 'AROGYM_SYNTHETIC_DEMO': '1', 'AROGYM_DEMO_PERSONAS': '1', 'PORT': '0'}
    proc = subprocess.Popen(['node','platform/src/marketplace-demo-server.mjs'], cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    try:
        addr = proc.stdout.readline().strip().split(' at ')[-1]
        page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(addr+'/?dev=1')
        def click(text): page.get_by_role('button', name=text, exact=True).click()
        click('Trainer');click('Submit trainer application')
        click('Operator');click('Approve sample trainer')
        click('Trainer');click('Publish package')
        click('Customer')
        page.get_by_label('I agree to the synthetic coaching consent.').check();click('Request coaching')
        click('Trainer');click('Accept request')
        click('Customer')
        page.get_by_label('I accept the sample monthly renewal and cancellation terms. No real charge.').check();click('Create test checkout')
        click('Operator');click('Advance 31 test days')
        click('Customer');click('Reissue expired invoice')
        click('Operator');click('Confirm test payment');click('Open test dispute')
        expect(page.get_by_role('button', name='Record test payout', exact=True)).to_have_count(0)
        click('Mark dispute won')
        expect(page.get_by_role('button', name='Record test payout', exact=True)).to_have_count(1)
        assert not errors, errors
        print('PASS 1440px: expired invoice reissue, dispute hold hides payout, won dispute restores payable')
        page.close()
    finally:
        proc.terminate();proc.wait(timeout=10)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    for width in (320,375,768,1440): test_view(browser,width)
    for width in (375,1440): test_local_identity(browser,width)
    test_dispute_ui(browser)
    browser.close()
