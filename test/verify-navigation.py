'''Load two test-only pages through the normal kiosk navigator in an isolated Chrome profile.'''
from playwright.sync_api import sync_playwright, expect
from client import admin, uuid, URL

seed = next(x for x in admin() if x['slug'] == 'milan-2027')
seed.pop('survey', None)

def folder(key, parent='', media=(), products=()):
    return dict(id=key, title=key.title(), parentId=parent, items=list(media), products=list(products),
                visible=True, description='', icon='', cover='')

seed['collections'] = [
    folder('furniture'), folder('seating', 'furniture'),
    folder('armchairs', 'seating', ['demo-0', 'demo-1'], ['linea']),
    folder('chairs', 'seating', ['demo-4'], ['shell']),
    folder('lighting', '', ['demo-2'], ['halo']),
    folder('spaces', '', ['demo-5', 'demo-3']),
]
s = admin('save', dict(seed, slug='pages-'+uuid.uuid4().hex, version=0,
    modules=dict(checkin=False, badge=False, basket=True, analytics=True),
    attract=dict(mode='welcome', seconds=120, mediaId='', filename='', src='', tap='welcome', hint='')))

with sync_playwright() as engine:
    browser = engine.chromium.launch(channel='chrome', headless=True)
    context = browser.new_context(has_touch=True)
    p = context.new_page()
    errors = []
    p.on('pageerror', lambda exc: errors.append(str(exc)))
    p.add_init_script('''window.addEventListener('DOMContentLoaded', () => {
      window.events = [];
      window.resets = 0;
      visitorNav.register('sample', {
        onShow({node, state, on, onClick}) {
          state.count = (state.count || 0) + 1;
          state.address = location.search;
          node.innerHTML = '<button>Sample module</button>';
          on(window, 'sample-action', () => events.push('action'));
          onClick('button', () => events.push('clicked'));
          events.push('show');
        },
        onHide({signal}) { events.push(signal.aborted ? 'hide' : 'still live'); }
      });
      visitorNav.register('second', {
        beforeShow({node}) { events.push('beforeShow:' + node.isConnected); },
        onShow({node}) { events.push('onShow:' + node.isConnected); },
        beforeHide({node}) { events.push('beforeHide:' + node.isConnected); },
        onHide({node, resetState}) {
          events.push('onHide:' + node.isConnected);
          resetState();
        },
        onReset() { resets++; }
      });
    });''')
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').click()
    expect(p.locator('#deviceNumber')).to_have_text('1', timeout=30000)
    home = p.url
    p.locator('[data-act="begin:products"]').tap()
    p.evaluate("visitorNav.navigate('sample', {email:'example@example.invalid', secret:'private'})")
    assert p.url == home+'?page=sample'
    expect(p.locator('[data-page=sample]')).to_have_text('Sample module')
    p.keyboard.press('F5')
    expect(p.locator('#notice')).to_contain_text('synced', timeout=15000)
    assert p.evaluate('events') == ['show']
    with p.expect_navigation(wait_until='load', timeout=30000):
        p.keyboard.press('Alt+F5')
    expect(p.locator('[data-page=sample]')).to_have_text('Sample module')
    assert p.url == home+'?page=sample'
    assert p.evaluate('Object.keys(visitorNav.current.params).length') == 0
    assert p.evaluate('!!idleTimer')
    assert p.evaluate("visitorNav.resolve('?page=attract')===null && visitorNav.resolve('?page=missing')===null")
    p.evaluate('''() => {
      const old = visitorNav.current.node;
      old.querySelector('button').click();
      window.dispatchEvent(new Event('sample-action'));
      visitorNav.navigate('second');
      old.innerHTML='<button>Inactive</button>';
      old.querySelector('button').click();
      window.dispatchEvent(new Event('sample-action'));
      visitorNav.navigate('products');
    }''')
    assert p.evaluate('events') == ['show','clicked','action','beforeShow:false','onShow:true','hide','beforeHide:true','onHide:false']
    assert p.url == home+'?page=products'
    assert p.evaluate("!visitorNav.states.has('second') && visitorNav.states.has('sample')")
    p.evaluate("visitorNav.openTab('sample', availableItems())")
    assert p.evaluate('visitorNav.current.state') == {'count':2, 'address':'?page=sample'}
    p.evaluate("visitorNav.openTab('products', availableItems())")
    context.set_offline(True)

    def act(action, query):
        p.locator('[data-act="'+action+'"]').first.tap()
        assert p.url == home+'?page='+query, (action,p.url,query)

    act('category:lighting', 'products&collection=lighting')
    p.locator('.productCart').first.tap()
    act('openProduct:halo', 'product&collection=lighting&id=halo')
    act('browse:gallery', 'media&collection=lighting')
    expect(p.locator('.cartButton b')).to_have_text('1')
    act('category:', 'media')
    act('category:furniture', 'media&collection=furniture')
    act('category:seating', 'media&collection=seating')
    act('category:armchairs', 'media&collection=armchairs')
    act('mediaType:image', 'media&collection=armchairs&type=image')
    act('browse:products', 'product&collection=lighting&id=halo')
    expect(p.locator('.productIntro h1')).to_have_text('Halo Pendant')
    act('browse:products', 'products&collection=lighting')
    act('browse:games', 'games')
    act('browse:gallery', 'media&collection=armchairs&type=image')
    expect(p.locator('.mediaCards .openGroup')).to_have_count(1)
    act('mediaType:all', 'media&collection=armchairs')
    act('mediaType:video', 'media&collection=armchairs&type=video')
    act('category:', 'media&type=video')
    act('mediaType:all', 'media')
    p.set_viewport_size(dict(width=390, height=600))
    scroller = p.locator('.catalogPane .scrollBox')
    top = scroller.evaluate('el => el.scrollTop = Math.min(175, el.scrollHeight - el.clientHeight)')
    assert top > 0
    act('browse:games', 'games')
    act('browse:gallery', 'media')
    assert scroller.evaluate('el => el.scrollTop') == top
    p.set_viewport_size(dict(width=1280, height=720))
    act('category:furniture', 'media&collection=furniture')
    act('category:seating', 'media&collection=seating')
    act('category:armchairs', 'media&collection=armchairs')
    act('category:seating', 'media&collection=seating')
    p.locator('.mediaCards .openGroup').first.tap()
    expect(p.locator('#modal .viewer')).to_be_visible()
    assert p.evaluate('session && basket.length===1 && visitorNav.current.params.collection && !!activeView')
    p.evaluate('''() => {
      window.beforeReset=resets;
      window.oldPage=visitorNav.current;
      show.attract.mode='video';
      show.attract.mediaId='demo-1';
      returnToIdle();
    }''')
    expect(p.locator('.loopStage')).to_be_visible()
    assert p.url == home
    assert p.evaluate('''!session && !visitorNav.states.has('gallery') && !visitorNav.tabPages.size && !basket.length && !sources.size && !statsID &&
      !visitHint && !modal.open && !surveyRun && !activeView && !idlePrompt.isConnected &&
      oldPage.signal.aborted && !oldPage.node.childNodes.length && resets===beforeReset+1''')
    p.locator('.tapVideo').tap()
    expect(p.locator('[data-act="begin:products"]')).to_be_visible()
    assert p.url == home and p.evaluate('session===null')
    act('begin:gallery', 'media')
    act('browse:products', 'products')
    assert p.evaluate('!visitorNav.states.has("sample")')
    assert not errors, errors
    browser.close()
    print('PASS automatic GET, new modules, independent tabs, 3 collection levels, refresh, listener disposal, reset to video')
