'''Touch reach on the showcase entrance and identical tab title placement.'''
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, uuid, URL

seed=next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
seed['collections'][0]['products']=[seed['products'][0]['id']]
s=admin('save',dict(seed,slug='showcase-'+uuid.uuid4().hex,version=0,
    modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    branding=dict(background='#fbfaf8',ink='#191b20',button=seed['accent'],logo='',layout='showcase',
        headingFont='inter',subtitleFont='inter',bodyFont='inter',customFonts=[]),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))

def shot(name):
    if os.getenv('B2L_TEST_SHOTS'):
        p.wait_for_timeout(180)
        p.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(has_touch=True,viewport=dict(width=1366,height=768))
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda error: errors.append(str(error)))
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').tap()
    expect(p.locator('.showTile')).to_have_count(3,timeout=30000)
    p.evaluate('document.fonts.ready')
    sizes=[(3840,2160),(2560,1440),(1920,1080),(1366,768),(1280,720),(1024,768),
           (1080,1920),(768,1024),(390,844),(320,620),(720,360),(640,360)]
    for w,h in sizes:
        p.set_viewport_size(dict(width=w,height=h))
        boxes=p.locator('.showTile').evaluate_all('''tiles=>tiles.map(tile=>{
            const b=tile.getBoundingClientRect(),label=tile.querySelector('.tileCaption');
            const c=label.getBoundingClientRect();
            return [b.x,b.y,b.width,b.height,c.y+c.height/2,getComputedStyle(label).fontSize];
        })''')
        if w in (2560,1366,1080): shot('showcase-'+str(w))
        assert all(0<=x and 0<=y and x+bw<=w+1 and y+bh<=h+1 for x,y,bw,bh,*_ in boxes),(w,h,boxes)
        assert len({(round(b[2]), round(b[3]), b[5]) for b in boxes})==1,(w,h,boxes)
        if w>h:
            assert len({b[4] for b in boxes})==1 and boxes[0][4]<=h*.77,(w,h,boxes)
        else:
            assert len({b[0] for b in boxes})==1 and boxes[-1][4]<=h*.77,(w,h,boxes)
    p.set_viewport_size(dict(width=1366,height=768))
    p.locator('[data-act="begin:products"] img').tap()
    for w,h in sizes:
        p.set_viewport_size(dict(width=w,height=h))
        metrics=[]
        resets=[]
        cards=[]
        for tab,title in [('products','Products'),('gallery','Media'),('games','Games')]:
            p.locator('[data-act="browse:'+tab+'"]').tap()
            heading=p.locator('.catalogBar > h1')
            expect(heading).to_have_text(title)
            if tab!='games':
                resets.extend(p.locator('.catalogFilter').evaluate_all('''buttons=>buttons.filter(b=>b.textContent==='ALL').map(b=>{
                    const s=getComputedStyle(b);
                    return [b.offsetWidth,b.offsetHeight,s.font,s.letterSpacing,s.borderRadius,s.backgroundColor,s.color];
                })'''))
            if w==1366: shot('section-'+tab)
            m=heading.evaluate('''heading=>{
                const range=document.createRange();
                range.selectNodeContents(heading);
                const {x,y,height}=range.getBoundingClientRect();
                const style=getComputedStyle(heading);
                return [x,y,height,style.fontFamily,style.fontWeight,style.fontSize];
            }''')
            metrics.append(m)
            cards.append(p.locator('.kiosk').evaluate('''kiosk=>{
                kiosk.querySelectorAll('button, article').forEach(el=>el.style.transition='none');
                const initial=kiosk.dataset.look;
                const all={};
                for(const look of ['studio','showcase','gallery','spotlight']){
                    kiosk.dataset.look=look;
                    const card=kiosk.querySelector('.catalogCard'),box=card.getBoundingClientRect();
                    const title=card.querySelector('.groupName'),style=getComputedStyle(title);
                    const r=title.getBoundingClientRect();
                    all[look]=[box.width,r.x-box.x,r.y-box.y,style.fontFamily,style.fontWeight,style.fontSize,style.lineHeight,style.letterSpacing];
                }
                kiosk.dataset.look=initial;
                return all;
            }'''))
            p.wait_for_function("()=>!document.querySelector('.visitorTabs button:active')")
            tabs=p.locator('.visitorTabs button').evaluate_all('''buttons=>buttons.map(b=>{
                const r=b.getBoundingClientRect();
                return [r.x,r.y,r.width,r.height,b.clientWidth,b.scrollWidth]})''')
            assert all(0<=x and x+bw<=w+1 and scroll<=cw+1 and abs(bw-tabs[0][2])<1 and bh==tabs[0][3]
                       for x,y,bw,bh,cw,scroll in tabs),(w,h,tabs)
            if len(metrics)==1: positions=tabs
            assert positions==tabs,(w,h,positions,tabs)
            assert heading.evaluate('e=>e.clientWidth>=e.scrollWidth && e.clientHeight>0'),(w,h,tab,m)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,h,tab)
        assert metrics[0]==metrics[1]==metrics[2],(w,h,metrics)
        assert len(resets)==3 and resets[0]==resets[1]==resets[2],(w,h,resets)
        for look in cards[0]:
            assert cards[0][look]==cards[1][look]==cards[2][look],(w,h,look,[card[look] for card in cards])
    assert not errors,errors
    browser.close()
    print('PASS showcase, tabs, section titles and card titles across four themes at',len(sizes),'sizes')
