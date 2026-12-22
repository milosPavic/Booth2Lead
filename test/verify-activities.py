from client import admin, allow_displays, uuid, URL
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import json, os

seed = json.loads((Path(__file__).resolve().parents[1]/'code/devp/milan-demo.json').read_text('utf8'))
slug = 'qa-'+uuid.uuid4().hex
seed['modules']['checkin']=False
seed['attract']['mode']='welcome'
show = admin('save',dict(seed,slug=slug,version=0))
allow_displays(slug,2)
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    for number,(w,h) in enumerate([(1280,720),(390,844)],1):
        c=browser.new_context(has_touch=True,viewport=dict(width=w,height=h))
        p=c.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(9000)
        def shot(name):
            if os.getenv('B2L_TEST_SHOTS'): p.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'-'+str(w)+'.png'))
        p.goto(URL+'app/')
        p.locator('#pairCode').fill(show['showCode'])
        p.locator('#pairGo').tap()
        p.get_by_role('button',name='Next',exact=True).tap(timeout=30000)
        expect(p.locator('#deviceNumber')).to_have_text(str(number),timeout=30000)
        p.wait_for_function('!checking && !syncing')
        c.set_offline(True)
        p.locator('[data-act="begin:map"]').first.tap()
        expect(p.locator('.locationPin')).to_have_count(3)
        p.wait_for_function('document.querySelector(".mapCanvas img").naturalWidth>0')
        shot('usa')
        p.locator('[data-section=california]').tap()
        expect(p.locator('[data-map-list]')).to_contain_text('5')
        assert 'section=california' in p.url
        p.locator('.mapCluster').first.tap()
        expect(p.locator('.clusterRows')).to_contain_text('Oakland')
        shot('california')
        p.locator('.clusterRows button',has_text='Oakland').tap()
        expect(p.locator('.productIntro')).to_contain_text('Shell Chair')
        p.locator('[data-act=backToMap]').tap()
        expect(p.locator('[data-map-back]')).to_be_visible()
        p.locator('[data-map-list]').tap()
        search = p.locator('.mapSearch input')
        search.fill('silicon')
        expect(p.locator('.mapChoice:visible')).to_contain_text('San Jose')
        expect(p.locator('.mapChoice:visible mark')).to_have_text('Silicon')
        search.fill('warm orange')
        expect(p.locator('.mapChoice:visible')).to_have_count(2)
        expect(p.locator('.mapChoice:visible mark').first).to_have_text('warm orange')
        shot('location-results')
        p.locator('.mapChoice:visible').first.tap()
        p.locator('[data-act=backToMap]').tap()
        p.locator('[data-map-back]').tap()
        expect(p.locator('[data-map-list]')).to_contain_text('7')
        print('PASS California drill-down, overlap, search matches, section history',w,h)
        p.locator('.locationPin[aria-label=Chicago]').tap()
        expect(p.locator('.productIntro')).to_contain_text('Halo Pendant')
        p.locator('[data-act="browse:games"]').tap()
        expect(p.locator('.gameMenu article')).to_have_count(9)
        shot('games-menu')
        p.locator('.openBoard').tap()
        expect(p.locator('.boardTabs button')).to_have_count(9)
        shot('board9')
        p.locator('[data-act="backGames"]').tap()
        for game in ['scratch','quiz','reaction','differences','productMatch']:
            p.locator('.gameMenu [data-game='+game+']').tap()
            play=p.locator('.activityPlay')
            expect(play).to_be_visible()
            shot(game)
            if game=='scratch':
                b=play.locator('canvas').bounding_box()
                p.mouse.move(b['x']+8,b['y']+b['height']*.1)
                p.mouse.down()
                for i in range(6):
                    if not play.locator('canvas').is_visible(): break
                    p.mouse.move(b['x']+b['width']*(.98 if i%2==0 else .02),b['y']+b['height']*(.12+i*.15),steps=8)
                p.mouse.up()
            elif game=='quiz':
                for i in range(3):
                    expect(play.locator('button').first).to_be_enabled()
                    name=play.locator('img').evaluate('el=>availableItems().games.cards.find(g=>g.id==="quiz").images.find(m=>m.src===el.getAttribute("src")).title')
                    play.get_by_role('button',name=name,exact=True).tap()
            elif game=='reaction':
                for i in range(5): play.locator('.reactionTarget').tap()
            elif game=='differences':
                tiles=play.locator('.spotPhoto button')
                for i in range(9):
                    if tiles.nth(i).get_attribute('aria-label') != tiles.nth(i+9).get_attribute('aria-label'):
                        tiles.nth(i).tap()
            else:
                for tile in play.locator('button:has(img)').all():
                    name=tile.locator('img').evaluate('el=>availableItems().games.cards.find(g=>g.id==="productMatch").images.find(m=>m.src===el.getAttribute("src")).title')
                    tile.tap()
                    play.get_by_role('button',name=name,exact=True).tap()
            expect(p.locator('.resultPanel')).to_be_visible()
            log=p.evaluate('session.games.at(-1)')
            assert log['game']==game and log['complete'] and 10<=log['points']<=100,log
            if game not in ['scratch','reaction']: assert log['points']==100,log
            assert p.locator('.shareScore').evaluate('el=>getComputedStyle(el).borderTopColor')=='rgb(239, 85, 39)'
            shot('new-result')
            p.locator('.resultPanel [data-game]').tap()
            expect(play).to_be_visible()
            p.locator('.gameNav [data-back]').tap()
            expect(p.locator('.gameMenu')).to_be_visible()
            print('PASS offline',game,w,log['points'])
        assert not errors,errors
        c.close()
    browser.close()
