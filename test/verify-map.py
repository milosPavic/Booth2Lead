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
    expect(f.locator('[name=pinX]')).to_be_enabled()
    f.locator('[name=pinX]').fill('70')
    f.locator('[name=pinY]').fill('40')
    for name in ('pulse','clickEffect'):
        control=f.locator('[name='+name+']')
        expect(control).not_to_be_checked()
        control.check(force=True)
    expect(f.locator('.mapCanvas')).to_have_attribute('data-pulse','true')
    def upload(body):
        f.locator('[name=pinCsv]').set_input_files(dict(name='pins.csv',mimeType='text/csv',buffer=body.encode('utf8')))
    upload('Product,Label,X,Y\nlinea,Valid,55,12\nlinea,Invalid,100.1,45')
    expect(f.locator('.mapCsvError')).to_contain_text('Row 3')
    expect(f.locator('.locationPin')).to_have_count(1)
    upload('Product,Label,X,Y\nhalo,Hidden,10,10')
    expect(f.locator('.mapCsvError')).to_contain_text('selected products')
    upload('Product;Label;X;Y\nLinea Armchair;"New York, NY";23,5%;44')
    f.locator('[data-append]').click()
    expect(f.locator('.locationPin')).to_have_count(2)
    with editor.expect_download() as data:
        f.locator('[data-export-pins]').click()
    pins=data.value.path().read_text('utf-8-sig')
    assert 'New York, NY' in pins and '23.5' in pins
    upload(pins)
    expect(f.locator('[data-append]')).to_be_disabled()
    f.locator('[data-replace]').click()
    expect(f.locator('.locationPin')).to_have_count(2)
    f.locator('[data-clear-pin="1"]').click()
    expect(f.locator('.locationPin')).to_have_count(1)
    if os.getenv('B2L_TEST_SHOTS'): editor.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/'map-edit.png')
    with editor.expect_response('**/api.php?op=save') as r:
        f.locator('button[type=submit]').click()
    assert r.value.ok, r.value.text()[:190]
    updated=r.value.json()
    assert updated['modules']['map']
    settings=updated['moduleContent']['map']
    assert settings['pulse'] and settings['clickEffect']
    assert settings['pins']==[dict(label='Chicago',productId='linea',x=70,y=40)]
    print('PASS pin CSV, row validation, append, export and replace, coordinates and effects')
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
        expect(p.locator('[data-map-list]')).to_contain_text('Locations')
        expect(p.locator('.mapChoice')).to_have_count(0)
        expect(p.locator('.mapCanvas')).to_have_attribute('data-pulse','true')
        expect(p.locator('.locationPin')).to_be_visible()
        p.wait_for_function('document.querySelector(".mapCanvas img").naturalWidth>0')
        box=p.locator('.mapCanvas img').bounding_box()
        pin=p.locator('.locationPin').bounding_box()
        assert abs((pin['x']+pin['width']/2-box['x'])/box['width']-.7)<.01,(box,pin)
        assert abs((pin['y']+pin['height']/2-box['y'])/box['height']-.4)<.01
        if os.getenv('B2L_TEST_SHOTS'): p.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/('map-'+str(w)+'.png'))
        p.locator('button[data-zoom=in]').tap()
        assert abs(p.locator('.mapCanvas img').bounding_box()['width']/box['width']-2)<.01
        p.locator('button[data-zoom=fit]').tap()
        p.evaluate("window.hitCount=0; document.addEventListener('animationstart',e=>{if(e.animationName==='mapHit')window.hitCount++})")
        p.locator('.locationPin').tap()
        expect(p.locator('.productDetail')).to_be_visible()
        expect(p.locator('.productDetail .related')).to_have_text('Related content')
        assert p.evaluate('hitCount')==1
        assert 'page=map' in p.url and 'id=linea' in p.url,p.url
        assert p.evaluate('session.productViews.at(-1).productId')=='linea'
        p.reload()
        expect(p.locator('.productDetail')).to_be_visible(timeout=12000)
        p.locator('[data-act="view:demo-0"]').first.tap()
        expect(p.locator('.viewer')).to_be_visible()
        p.locator('#modal [data-act=close]').tap()
        p.locator('.productCart').first.tap()
        back = p.locator('[data-act=backToMap]')
        expect(back).to_have_accessible_name('Back')
        expect(back).to_have_text('Back')
        back.tap()
        expect(p.locator('.mapCanvas')).to_be_visible()
        p.locator('.locationPin').tap()
        p.locator('[data-act="browse:products"]').tap()
        p.locator('[data-act="browse:map"]').tap()
        expect(p.locator('.mapCanvas')).to_be_visible()
        assert 'id=linea' not in p.url
        p.locator('[data-map-list]').tap()
        expect(p.locator('.mapChoice')).to_contain_text('Chicago')
        p.locator('.mapSearch input').fill('wrong')
        expect(p.locator('.mapSearch [role=status]')).to_be_visible()
        p.locator('.mapSearch input').fill('linea')
        if os.getenv('B2L_TEST_SHOTS'): p.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/('map-filter-'+str(w)+'.png'))
        p.locator('.mapChoice').tap()
        expect(p.locator('.productDetail')).to_be_visible()
        p.locator('[data-act="browse:map"]').tap()
        expect(p.locator('.mapCanvas')).to_be_visible()
        p.locator('[data-act=basket]').tap()
        expect(p.locator('#modal')).to_contain_text('Linea')
        assert not errors,errors
        c.close()
        print('PASS offline map, private branch, product, media, analytics and basket',w,h)
    # Empty product fields leave no headers, placeholders or reserved image column.
    assert editor.evaluate("""() => {
        const product = {id:'sample', title:'Location', items:[], subtitle:' ', description:' ', specs:'  ', cover:''};
        const detail = document.createElement('div');
        detail.innerHTML = productPage(show,{products:[product],items:[]},{name:'product',params:{id:product.id}});
        return detail.querySelector('.productIntro h1').textContent==='Location'
          && !detail.querySelector('.thumb,h2,h3,p,ul,.related,.mediaCards');
    }""")
    print('PASS product fields, images and related content render only when present')
    # In the editor, group the current pins via a collection and add a third level.
    editor.goto(URL+'studio.php?show='+slug+'&page=map')
    for title in ('Illinois','Chicago area'):
        f.locator('[data-section-new]').click()
        form=editor.locator('#newSectionForm')
        form.locator('[name=sectionTitle]').fill(title)
        form.locator('[name=group]').select_option('offices')
        expect(form.locator('[name=transfer]')).to_be_checked()
        form.locator('button:not([type=button])').click()
        expect(f.locator('[name=mapTitle]')).to_have_value(title)
        expect(f.locator('.locationPin')).to_have_count(1)
    expect(f.locator('[data-section-new]')).to_have_count(0)
    f.locator('[data-select-pin="0"]').first.click()
    f.locator('[name=pinTags]').fill('Midwest, showroom')
    f.locator('[data-section-back]').click()
    f.locator('[data-section-back]').click()
    f.locator('[data-move-section]').click()
    img.click(position=dict(x=60,y=60))
    with editor.expect_response('**/api.php?op=save') as saved:
        f.locator('button[type=submit]').click()
    assert saved.value.ok,saved.value.text()[:150]
    nested=saved.value.json()
    region=nested['moduleContent']['map']['sections'][0]
    local=region['sections'][0]
    assert region['x']!=70 and region['pins']==[] and local['pins'][0]['tags']=='Midwest, showroom'
    assert region['collectionId']==local['collectionId']=='offices'
    for invalid in [dict(local,id=region['id']),dict(local,sections=[dict(local,id="too-deep")])]:
        bad=dict(nested['moduleContent']['map'],sections=[dict(region,sections=[invalid])])
        api('save',dict(nested,moduleContent=dict(map=bad)),admin=True,expected=400)
    editor.goto(URL+'studio.php?show='+slug+'&page=settings')
    editor.locator('#settings [data-act^="duplicate:"]').click()
    editor.locator('#showForm [name=title]').fill('New location event')
    with editor.expect_response('**/api.php?op=clone') as cloned:
        editor.locator('#showForm button:not([type=button])').click()
    assert cloned.value.ok,cloned.value.text()[:170]
    clone=cloned.value.json()
    assert clone['version']==1 and clone['moduleContent']==nested['moduleContent']
    expect(editor.locator('#settings [data-show-code]')).to_have_text(clone['showCode'])
    c=b.new_context(has_touch=True,viewport=dict(width=960,height=620))
    p=c.new_page()
    p.set_default_timeout(10000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(clone['showCode'])
    p.locator('#pairGo').tap()
    expect(p.locator('#deviceNumber')).to_have_text('1',timeout=30000)
    p.wait_for_function('!checking && !syncing')
    c.set_offline(True)
    p.locator('[data-act="begin:map"]').first.tap()
    for branch in [region,local]:
        p.locator('[data-section="'+branch['id']+'"]').tap()
        expect(p.locator('.mapCanvas')).to_have_attribute('data-zoom','8')
        assert 'section='+branch['id'] in p.url
    p.locator('.locationPin').tap()
    expect(p.locator('.productIntro')).to_contain_text('Linea Armchair')
    p.locator('[data-act=backToMap]').tap()
    p.locator('[data-map-back]').tap()
    assert 'section='+region['id'] in p.url
    p.locator('[data-act="browse:map"]').tap()
    expect(p.locator('[data-map-back]')).to_have_count(0)
    assert 'section=' not in p.url
    print('PASS section editor, nested collection, depth and ID limits, settings clone, offline zoom and reset')
    # The point limit must not expand the page or create hundreds of tab buttons.
    dense = dict(seed, slug='qa-'+uuid.uuid4().hex, version=0, modules=dict(seed['modules'],map=True))
    grid='Product,Label,X,Y\n'+''.join(f'linea,Pin {i+1},{i%25*4+2},{i//25*10+5}\n' for i in range(250))
    convert='csv=>mapCsvPins(csv,[{id:"linea",title:"Linea Armchair"}])'
    points=editor.evaluate(convert,grid)
    assert len(points)==250
    dense['moduleContent']=dict(map=dict(imageId='demo-5',pins=points,pulse=True,clickEffect=True))
    api('save',dict(dense,moduleContent=dict(map=dict(dense['moduleContent']['map'],pulse='true'))),admin=True,expected=400)
    crowded=admin('save',dense)
    c=b.new_context(has_touch=True,viewport=dict(width=390,height=844),reduced_motion='reduce')
    p=c.new_page()
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(crowded['showCode'])
    p.locator('#pairGo').tap()
    # Without a leaderboard the only role opens immediately.
    expect(p.locator('#deviceNumber')).to_have_text('1',timeout=30000)
    p.wait_for_function('!checking && !syncing')
    c.set_offline(True)
    p.locator('[data-act="begin:map"]').first.tap()
    expect(p.locator('.mapCluster').first).to_be_visible()
    assert 0 < p.locator('.locationPin').count() < 250
    assert p.locator('.locationPin').evaluate_all("nodes=>nodes.reduce((n,b)=>n+(b.matches('.mapCluster')?Number(b.innerText):1),0)")==250
    p.locator('.mapCluster').first.tap()
    expect(p.locator('.mapPopover')).to_be_visible()
    p.locator('[data-enlarge]').tap()
    expect(p.locator('.mapCanvas')).to_have_attribute('data-zoom','2')
    expect(p.locator('[data-map-list]')).to_contain_text('250')
    assert not p.locator('.mapCanvas').evaluate('e=>e.getAnimations({subtree:true}).some(a=>a.animationName==="mapPulse")')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.locator('[data-map-list]').tap()
    expect(p.locator('.mapChoice')).to_have_count(250)
    p.locator('.mapSearch input').fill('Pin 250')
    expect(p.locator('.mapChoice:visible')).to_have_count(1)
    p.locator('.mapChoice:visible').tap()
    expect(p.locator('.productIntro')).to_contain_text('Linea Armchair')
    assert not errors,errors
    print('PASS 250 CSV pins, offline phone search, reduced motion and strict effect flags')
    b.close()
