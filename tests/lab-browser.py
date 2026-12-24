"""Run with Vite on port 5173, Playwright for Python and Chromium."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(device_scale_factor=0.25, viewport={'width': 1150, 'height': 780})
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.goto('http://127.0.0.1:5173/')
    def click(label):
        print(label,flush=True)
        page.get_by_role('button', name=label, exact=True).click()

    def run(command):
        print(command,flush=True)
        box = page.get_by_label('Command', exact=True)
        box.fill(command)
        box.press('Enter')

    page.locator('.lc-mode-card.challenge').click()
    page.get_by_role('button', name='Start Challenge').first.click()
    click('Lab')
    click('Start capture')
    run('traceroute 10.20.1.10')
    expect(page.locator('.netlab pre').first).to_contain_text('TTL')
    run('set gateway eth0 10.10.1.1')
    page.get_by_label('Terminal device').select_option('rtr-core')
    run('link c-l2 up')
    page.get_by_label('Terminal device').select_option('pc-desk')
    run('traceroute 10.20.1.10')
    expect(page.locator('.netlab pre').first).to_contain_text('Reply', timeout=30000)
    click('Stop capture')
    page.get_by_label('Capture filter').fill('event=tx_start protocol=icmp')
    page.locator('.netlab .lab-list button').first.click()
    expect(page.locator('.netlab')).to_contain_text('B wire /')
    click('Clear')
    expect(page.locator('.netlab .lab-list button')).to_have_count(0)
    page.set_viewport_size({'width':390,'height':844})
    click('Offline file')
    page.get_by_label('Open capture').set_input_files({'name':'bad.pcap','mimeType':'application/octet-stream','buffer':b'bad'})
    expect(page.locator('.netlab')).to_contain_text('Malformed')
    assert not errors, errors
    browser.close()
    print('Lab browser smoke passed')
