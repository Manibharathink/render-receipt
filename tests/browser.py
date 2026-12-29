"""Optional acceptance checks for the static tool. No real customer files."""
import json
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = sys.argv[1] if len(sys.argv) > 1 else (ROOT / 'index.html').as_uri()
with sync_playwright() as pw, TemporaryDirectory() as temp:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN') or None)
    for width in (320, 390, 768, 1024, 1440):
        page = browser.new_page(viewport={'width': width, 'height': 960})
        errors, requests = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda r: requests.append(r.url))
        page.goto(URL, wait_until='load')
        find = page.locator
        expect(find('#status')).to_have_text('2 of 3 need attention.')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.keyboard.press('Tab')
        expect(find('.skip')).to_be_focused()
        page.keyboard.press('Enter')
        expect(find('#results')).to_be_focused()
        find('#guide').click()
        expect(find('dialog')).to_be_visible()
        page.keyboard.press('Escape')
        expect(find('dialog')).not_to_be_visible()
        find('#problems').check()
        expect(find('details')).to_have_count(2)
        page.emulate_media(media='print')
        page.evaluate("window.dispatchEvent(new Event('beforeprint'))")
        expect(find('details[open]')).to_have_count(3)
        expect(find('#printspec')).to_be_visible()
        page.evaluate("window.dispatchEvent(new Event('afterprint'))")
        page.emulate_media(media='screen')
        find('#clear').click()
        expect(find('#json')).to_be_disabled()
        requests.clear()
        find('#files').set_input_files([
            {'name': 'தமிழ் <img>.json', 'mimeType': 'application/json',
             'buffer': (ROOT / 'examples/intro.json').read_bytes()},
            {'name': 'bad.json', 'mimeType': 'application/json', 'buffer': b'{'}
        ])
        expect(find('#status')).to_have_text('1 of 2 need attention.')
        expect(find('#rows img')).to_have_count(0)
        expect(find('summary').first).to_contain_text('தமிழ்')
        find('#hide').check()
        expect(find('#rows')).not_to_contain_text('தமிழ்')
        find('#preset').select_option('silent')
        expect(find('#status')).to_have_text('2 of 2 need attention.')
        find('#brief').set_input_files(ROOT/'examples/teaser.json')
        expect(find('#error')).to_contain_text('Spec unchanged')
        find('#brief').set_input_files(ROOT/'examples/reel25.json')
        expect(find('#status')).to_have_text('1 of 2 need attention.')
        with page.expect_download() as file:
            find('#json').click()
        out = Path(temp)/'download.json'
        file.value.save_as(out)
        payload = json.loads(out.read_bytes())
        assert payload['exit'] == 2 and payload['files'][0]['name'] == 'Render 01'
        assert not requests, requests
        assert not errors, errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        find('#example').click()
        expect(find('#badge')).to_have_text('Sample files')
        print('PASS', width, 'px, keyboard, preview, print, import, redaction, download, local processing')
        page.close()
    browser.close()
