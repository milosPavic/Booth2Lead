"""Check the editor-only upload tips without uploading or saving any files."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import URL

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome',headless=True)
    p = browser.new_page(viewport=dict(width=1280,height=860))
    p.set_default_timeout(10000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    assert p.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
        data=(Path(__file__).parent/'data'/'runner.json').read_text()).ok

    def open_editor(page):
        p.goto(URL+'studio.php?show=milan-2027&page='+page)

    def check(where):
        tip = p.locator('.videoUploadTips')
        expect(tip).to_have_count(1)
        expect(tip.locator('div')).to_be_hidden()
        tip.locator('summary').click()
        expect(tip.locator('div')).to_be_visible()
        for text in ['MP4 or WebM', '100 MB', '1920 × 1080', '1080 × 1920','H.264','AAC']:
            expect(tip).to_contain_text(text)
        for width,height in [(1280,860),(390,844)]:
            p.set_viewport_size(dict(width=width,height=height))
            assert tip.evaluate('(n)=> n.scrollWidth<=n.clientWidth && n.getBoundingClientRect().right<=innerWidth+1')
            if os.getenv('B2L_TEST_SHOTS') and where=='media':
                tip.screenshot(path=str(Path(os.environ['B2L_TEST_SHOTS'])/f'video-tip-{width}.png'))
        tip.locator('summary').click()
        expect(tip.locator('div')).to_be_hidden()
        p.set_viewport_size(dict(width=1280,height=860))
        print('PASS',where)

    open_editor('library')
    p.locator('[data-act=add]').first.click()
    check('media')
    p.keyboard.press('Escape')
    open_editor('library')
    p.locator('[data-act=importCSV]').click()
    p.locator('#csvInput').set_input_files(dict(name='videos.csv',mimeType='text/csv',buffer=b'Filename,Media title\nexample.mp4,Example\n'))
    p.locator('#csvReview').click()
    check('csv')
    open_editor('attract')
    p.locator('[data-act="setIdle:video"]').click()
    p.locator('[name=mediaId]').select_option('')
    check('attract')
    p.locator('[data-act="setIdle:welcome"]').click()
    expect(p.locator('.videoUploadTips')).to_be_hidden()
    assert not errors,errors
    browser.close()
