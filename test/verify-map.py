from client import admin, api, allow_displays, uuid, URL
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import os

seed=next(s for s in admin() if s['slug']=='milan-2027')
slug='qa-'+uuid.uuid4().hex
seed.pop('survey',None)
def group(id,items,products,**extra):
    return dict(id=id,title=id,visible=True,description='',icon='',cover='',items=items,products=products,**extra)
seed.update(slug=slug,title='Map demo',version=0,home='collections',modules=dict(checkin=False,badge=False,analytics=True,basket=True),
    collections=[group('places',[],[],moduleOnly=True),group('offices',['demo-5','demo-0'],['linea'],parentId='places'),
        group('public',['demo-2'],['halo'])],attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint=''))
hide=dict(seed,modules=dict(seed['modules'],map=True),moduleContent=dict(map=dict(imageId='demo-5',pins=[dict(productId='linea',x=-1,y=40)])))
api('save',hide,admin=True,expected=400)
show=admin('save',seed)
errors=[]
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    c=b.new_context(viewport=dict(width=1366,height=860))
    assert c.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},data=(root/'test/data/runner.json').read_text()).ok
    editor=c.new_page()
    editor.on('pageerror',lambda e:errors.append(str(e)))
    editor.goto(URL+'studio.php?show='+slug+'&page=map')
    f=editor.locator('#mapForm')
    expect(f).to_be_visible(timeout=16000)
    f.locator('[name=enabled]').check(force=True)
    f.locator('[name=mapTitle]').fill('Our locations')
    f.locator('[name=picture]').select_option('demo-5',timeout=4000)
    f.locator('[name=collection]').select_option('places')
    f.locator('[name=location]').select_option('linea')
    f.locator('[name=pinLabel]').fill('Chicago')
    img=f.locator('.mapCanvas img')
    expect(img).to_be_visible()
    img.scroll_into_view_if_needed()
    box=img.bounding_box()
    for x in [.4,.7]:
        img.click(position=dict(x=box['width']*x,y=box['height']*.4))
    expect(f.locator('.locationPin')).to_have_count(1)
    if os.getenv('B2L_TEST_SHOTS'): editor.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/'map-edit.png')
    with editor.expect_response('**/api.php?op=save') as r:
        f.locator('button[type=submit]').click()
    assert r.value.ok, r.value.text()[:190]
    updated=r.value.json()
    assert updated['modules']['map']
    allow_displays(slug,2)
    print('PASS editor image, collection, place and move pin, reject invalid coordinates')
    for number,(w,h) in enumerate([(1280,720),(390,844)],1):
        c=b.new_context(has_touch=True,viewport=dict(width=w,height=h))
        p=c.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(8000)
        p.goto(URL+'app/')
        p.locator('#pairCode').fill(show['showCode'])
        p.locator('#pairGo').tap()
        expect(p.locator('#deviceNumber')).to_have_text(str(number),timeout=30000)
        p.wait_for_function('!checking && !syncing')
        assert p.evaluate('availableItems().groups.map(g=>g.id)')==['public']
        products=p.evaluate('availableItems().products.map(g=>g.id)')
        assert 'halo' in products and 'linea' not in products,products
        assert p.evaluate('availableItems().items.map(m=>m.id)')==['demo-2']
        c.set_offline(True)
        expect(p.locator('[data-act="begin:map"]').first).to_contain_text('Our locations')
        p.locator('[data-act="begin:map"]').first.tap()
        expect(p.locator('.mapChoice')).to_contain_text('Chicago')
        expect(p.locator('.locationPin')).to_be_visible()
        p.wait_for_function('document.querySelector(".mapCanvas img").naturalWidth>0')
        box=p.locator('.mapCanvas img').bounding_box()
        pin=p.locator('.locationPin').bounding_box()
        assert abs((pin['x']+pin['width']/2-box['x'])/box['width']-.7)<.01,(box,pin)
        assert abs((pin['y']+pin['height']/2-box['y'])/box['height']-.4)<.01
        if os.getenv('B2L_TEST_SHOTS'): p.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/('map-'+str(w)+'.png'))
        p.locator('.locationPin').tap()
        expect(p.locator('.productDetail')).to_be_visible()
        assert 'page=map' in p.url and 'id=linea' in p.url,p.url
        assert p.evaluate('session.productViews.at(-1).productId')=='linea'
        p.reload()
        expect(p.locator('.productDetail')).to_be_visible(timeout=12000)
        p.locator('[data-act="view:demo-0"]').first.tap()
        expect(p.locator('.viewer')).to_be_visible()
        p.locator('#modal [data-act=close]').tap()
        p.locator('.productCart').first.tap()
        p.locator('[data-act=backToMap]').tap()
        expect(p.locator('.mapCanvas')).to_be_visible()
        p.locator('.locationPin').tap()
        p.locator('[data-act="browse:products"]').tap()
        p.locator('[data-act="browse:map"]').tap()
        expect(p.locator('.mapCanvas')).to_be_visible()
        assert 'id=linea' not in p.url
        p.locator('.mapChoice').tap()
        p.locator('[data-act="browse:map"]').tap()
        expect(p.locator('.mapCanvas')).to_be_visible()
        p.locator('[data-act=basket]').tap()
        expect(p.locator('#modal')).to_contain_text('Linea')
        assert not errors,errors
        c.close()
        print('PASS offline map, private branch, product, media, analytics and basket',w,h)
    b.close()
