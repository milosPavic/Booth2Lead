"""Test game-only uploads through the editor, preview and two offline kiosks."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect
from client import admin, allow_displays, uuid, URL

root = Path(__file__).resolve().parents[1]
seed = next(s for s in admin() if s['slug']=='milan-2027')
seed.pop('survey',None)
slug = 'qa-'+uuid.uuid4().hex
show = admin('save',dict(seed,slug=slug,title='Photo pairs',version=0,home='media',
    games=dict(enabled=True,items=[],match=True,puzzle=True,twentyOne=True,pairs=12),
    modules=dict(checkin=False,badge=False,basket=True,analytics=False),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
allow_displays(slug,2)
errors = []

def shot(page, name, target):
    if os.getenv('B2L_TEST_SHOTS'):
        page.locator(target).screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

def act(page,action):
    page.locator('[data-act="'+action+'"]').first.click()

def save(page,control):
    with page.expect_response('**/api.php?op=save') as response:
        control.click()
    assert response.value.ok, response.value.status
    page.wait_for_function('v=>show.version===v',arg=response.value.json()['version'])

def match(page):
    act(page,'begin:games')
    page.evaluate('() => {shuffle = a => a.slice()}')
    page.locator('[data-game=match]').click()
    expect(page.locator('.match button')).to_have_count(24)
    page.evaluate("""() => {
      const cards = document.querySelectorAll('.match button');
      for (let i = 0; i < 11; i++) { cards[i].click(); cards[i+12].click(); }
      cards[11].click();
    }""")
    page.wait_for_function("""() => [...document.querySelectorAll('.pairPhoto img')].every(i=>i.naturalWidth>0)""")
    expect(page.locator('.pairPhoto')).to_have_count(23)
    expect(page.locator('.pairSymbol')).to_have_count(0)
    for i,n in enumerate([8,8,7]):
        expect(page.locator('.pairPhoto[data-look-id="'+str(i)+'"]')).to_have_count(n)

    split = page.locator('.pairPhoto[data-look-id="2"]')
    assert split.evaluate_all("""cards => cards.every(card => {
        const [full, mono] = card.querySelectorAll('img');
        const style = getComputedStyle(mono);
        return full.currentSrc === mono.currentSrc && getComputedStyle(full).filter === 'none'
            && style.filter.includes('grayscale(1)') && style.clipPath === 'polygon(0px 0px, 100% 0px, 0px 100%)'
            && full.offsetWidth === mono.offsetWidth && full.offsetHeight === mono.offsetHeight;
    })""")

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome',headless=True)
    ctx = browser.new_context(viewport=dict(width=1420,height=945))
    assert ctx.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
        data=(root/'test/data/runner.json').read_text()).ok
    editor = ctx.new_page()
    editor.set_default_timeout(8000)
    editor.on('pageerror',lambda e:errors.append(str(e)))
    editor.goto(URL+'studio.php?show='+slug+'&page=library')
    act(editor,'edit:demo-2')
    editor.locator('[name=imageUsage]').select_option('games')
    save(editor,editor.locator('#mediaForm button.primary'))
    expect(editor.locator('#tiles .hiddenflag').filter(has_text='Games only')).to_have_count(1)
    act(editor,'edit:demo-4')
    editor.locator('[name=imageUsage]').select_option('hidden')
    save(editor,editor.locator('#mediaForm button.primary'))
    editor.goto(URL+'studio.php?show='+slug+'&page=games')
    section = editor.locator('[data-setting=match]')
    section.locator('[name=matchMode]').select_option('choose')
    section.locator('.gameFiles').set_input_files([root/'code/assets'/name for name in ['1.jpg','7.jpg','16.jpg','18.jpg']])
    expect(section.locator('[data-thumb]')).to_have_count(4)
    expect(section.locator('.gameNote')).to_contain_text('8 photo variants')
    section.locator('.addPhotos').click()
    expect(editor.locator('.gameAssets input[value=demo-2]')).to_have_count(1)
    expect(editor.locator('.gameAssets input[value=demo-4]')).to_have_count(0)
    act(editor,'close')
    shot(editor,'game-photo-settings','[data-setting=match]')
    act(editor,'preview')
    match(editor)
    editor.locator('[data-back]').click()
    act(editor,'exitpreview')
    expect(section.locator('[data-thumb]')).to_have_count(4)
    save(editor,editor.locator('#gamesForm .foot button.primary'))
    saved = next(s for s in admin() if s['slug']==slug)
    chosen = saved['games']['sources']['match']['items']
    assert len(chosen)==4 and all(m['gamesOnly'] and not m['visible'] for m in saved['media'] if m['id'] in chosen)
    print('PASS game-only and hidden visibility, four uploads, three looks per photo and draft preview')
    for number in (1,2):
        viewport = dict(width=1366,height=768) if number==1 else dict(width=390,height=844)
        kiosk = browser.new_context(has_touch=True,viewport=viewport)
        p = kiosk.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(8500)
        p.goto(URL+'app/')
        p.locator('#pairCode').fill(show['showCode'])
        p.locator('#pairGo').tap()
        expect(p.locator('#deviceNumber')).to_have_text(str(number),timeout=30000)
        assert p.evaluate('show.gameImages.map(m=>m.id)')==chosen
        assert p.evaluate("show.gameImages.every(m=>m.src.includes('b2lShow=') && show.cachedFiles.includes(m.src))")
        forbidden = chosen + ['demo-2','demo-4']
        assert p.evaluate("""ids=>[...show.media, ...availableItems().games.cards.filter(c=>c.id!=='match').flatMap(c=>c.images)]
           .every(m=>!ids.includes(m.id)) && [...show.collections,...show.products].every(g=>!g.items.some(id=>ids.includes(id)))""",forbidden)
        kiosk.set_offline(True)
        p.reload()
        p.locator('#startShow').tap()
        match(p)
        shot(p,'match-photo-looks' if number==1 else 'match-photo-portrait','.board.match')
        p.locator('.match button').last.tap()
        expect(p.locator('.gameResult strong')).to_have_text('100 pts')
        expect(p.locator('#roundStats')).to_have_text('12 moves · 100 pts')
        expect(p.locator('.resultPrize')).to_have_count(0)
        shot(p,'match-finish-classic' if number==1 else 'match-finish-portrait','.gameResult')
        kiosk.close()
    assert not errors,errors
    browser.close()
    print('PASS two identical saved shows, private game pool, gallery and product isolation, offline restart, 24 cards and a full score')
