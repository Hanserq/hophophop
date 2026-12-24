"""Run with Vite on port 5173, Playwright for Python and Chromium."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(device_scale_factor=0.35, viewport={'width': 1440, 'height': 900})
    page.set_default_timeout(45000)
    expect.set_options(timeout=20000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.goto('http://127.0.0.1:5173/')
    def click(label):
        print(label,flush=True)
        page.get_by_role('button', name=label, exact=True).click()
    def snap(name):
        if os.getenv('ARQ_SHOTS'):
            page.screenshot(path=os.path.join(os.environ['ARQ_SHOTS'], name+str(page.viewport_size['width'])+'.png'), scale='css')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        box = page.locator('.sequence').bounding_box()
        pane = page.locator('.arq-track').bounding_box()
        assert abs(box['x']+box['width']/2-pane['x']-pane['width']/2)<12

    click('Start learning')
    click('Sandbox')
    click('ARQ Studio')
    slots = page.locator('.receiver-slots b')
    expect(slots).to_have_count(0)
    snap('arqHome')
    click('Step')
    expect(page.locator('[data-state="In flight"]')).to_have_count(1)
    expect(slots).to_have_count(0)
    click('Step')
    expect(slots).to_have_count(1)
    click('Back')
    expect(slots).to_have_count(0)
    click('Play' if page.get_by_role('button',name='Play',exact=True).count() else 'Resume')
    click('Pause')
    click('Reset')
    click('Show all')
    snap('arqGuide')
    for i in range(page.locator('.order-chip').count()):
        page.locator('.order-chip').filter(has_text=f'F{i}').click()
    for day in range(1,4):
        page.get_by_label('ARQ lesson',exact=True).select_option(str(day))
        if day==2:
            click('Show all')
            click('F1')
        else:
            click('Draw ACK' if day==1 else 'Draw NAK')
            click('Start at receiver')
            click('Finish at sender')
    page.get_by_label('ARQ mode',exact=True).select_option('sandbox')
    page.get_by_label('Text message').fill('Meet at Quad 7pm!')
    for protocol in ['simplest','stop-and-wait','stop-and-wait-arq','go-back-n','selective-repeat']:
        page.get_by_label('Protocol',exact=True).select_option(protocol)
        for fault in ['Drop F1','Corrupt F1','Lose ACK for F3']:
            click('Clear faults')
            if protocol=='simplest' and fault.startswith('Lose'):
                continue
            click(fault)
            expect(slots).to_have_count(0)
            if protocol=='simplest' and fault=='Drop F1':
                click('Play')
                page.locator('[data-outcome="DROP_FRAME"]').wait_for()
                click('Pause')
                expect(page.locator('[data-state="Lost"] b')).to_have_count(0)
                snap('arqLoss')
            click('Show all')
            expect(page.locator('[data-outcome="'+{'Drop':'DROP_FRAME','Corrupt':'CORRUPT_CRC','Lose':'ACK_DROP'}[fault.split()[0]]+'"]')).to_have_count(1)
            expect(slots).to_have_count(4 if fault.startswith('Lose') or protocol not in ['simplest','stop-and-wait'] else 3 if protocol=='simplest' else 1)
            if fault=='Drop F1':
                snap(protocol)
    page.set_viewport_size({'width':390,'height':844})
    page.locator('.arq-page').evaluate('e=>e.scrollTop=0')
    snap('arqHome')
    click('Go to sequence chart ↓')
    snap('arqGuide')
    page.set_viewport_size({'width':1440,'height':900})
    click('Home')
    page.locator('.challenge-entry').click()
    page.locator('article').filter(has_text='ARQ Recovery Diagnostics').get_by_text('Start Challenge').click()
    expect(page.get_by_label('Protocol',exact=True)).to_have_value('go-back-n')
    click('Show all')
    expect(page.locator('[data-outcome="DROP_FRAME"]')).to_have_count(1)
    expect(slots).to_have_count(6)
    page.get_by_label('Protocol',exact=True).select_option('selective-repeat')
    click('Show all')
    expect(page.locator('[data-outcome="BUFFER_OOO"]').first).to_be_visible()
    page.locator('.lc-quiz-opt').filter(has_text='GBN').click()
    click('Grade Solution')
    expect(page.locator('.lc-cp-grade.ok')).to_be_visible()
    snap('arqChallenge')
    assert not errors,errors
    print('ARQ passed')
    browser.close()
