"""The scoreboard is its own full-screen page. One game needs no game picker."""
from pathlib import Path
import json, os
from playwright.sync_api import sync_playwright, expect
from client import admin, uuid, URL

seed=json.loads((Path(__file__).parents[1]/'code/devp/milan-demo.json').read_text('utf8'))
seed['modules']['checkin']=False
for game in ('puzzle','twentyOne','wheel','scratch','quiz','reaction','differences','productMatch'):
    seed['games'][game]=False
s=admin('save',dict(seed,slug='qa-'+uuid.uuid4().hex,version=0))
names=['Ryan M.', 'Taylor K.', 'Alexis', 'Morgan J.', 'Lee', 'Jamie P.', 'Christopher A.', 'Roberto']
points=[100,96,96,92,88,80,75,59]

def shot(page,name):
    if os.getenv('B2L_TEST_SHOTS'):
        page.screenshot(path=str(Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png')))

def check(page):
    expect(page.locator('.liveBoard[data-view=single]')).to_be_visible()
    expect(page.locator('.boardTabs')).to_be_empty()
    expect(page.locator('.boardSignal')).to_be_hidden()
    expect(page.locator('.boardHeading')).to_have_text('Leaderboard')
    expect(page.locator('.boardList li')).to_have_count(8)
    assert page.locator('.boardList b').all_text_contents()==['1','2','2','4','5','6','7','8']
    assert all(x not in page.locator('.liveBoard').inner_text() for x in
        [s['title'],s['company'],'Match cards','This PC','Live'])
    page.evaluate('()=>document.fonts.ready')
    assert page.evaluate("""() => {
        const pos=el=>el.getBoundingClientRect();
        const rows=[...document.querySelectorAll('.boardList li')];
        const left=pos(rows[0].querySelector('strong')).left;
        const right=pos(rows[0].querySelector('span')).right;
        const arrow=document.querySelector('[data-act=backGames]');
        const text=document.createRange();
        text.selectNodeContents(document.querySelector('.boardHeading h1'));
        const title=pos(text);
        const tools=document.querySelector('.liveBoard header');
        if(getComputedStyle(tools).backgroundColor!=='rgba(0, 0, 0, 0)') return false;
        return (!arrow || (pos(arrow).width>=44 && pos(arrow).height>=44 &&
          pos(arrow).right < title.left))
          && rows.every((row,i) => {
            const [rank,name,score]=[...row.children].map(pos);
            return name.left===left && score.right===right && name.right<score.left &&
              rank.right<name.left && rank.left>=0 && score.right<=innerWidth &&
              pos(row).top>=(i ? pos(rows[i-1]).bottom : title.bottom)-1 && pos(row).bottom<=innerHeight;
          });
    }"""), page.viewport_size

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(has_touch=True,viewport={'width':1280,'height':720})
    p=ctx.new_page()
    p.goto(URL+'app/#desktop')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').tap()
    p.locator('label:has([value=dual])').tap(timeout=35000)
    expect(p.locator('[name=boardView]')).to_have_count(0)
    ctx.set_offline(True)
    with p.expect_popup() as popup: p.locator('#openReadyShow').tap()
    b=popup.value
    expect(b.locator('.boardSignal')).to_have_text('This PC')
    for name,score in zip(names,points):
        p.evaluate("""async ([name,score])=> {
          await BoothSync.saveScore({kind:'score',slug:key,device:device.uuid,id:crypto.randomUUID(),
            game:'match',name,ts:Date.now()},score);
          dispatchEvent(new CustomEvent('local-score',{detail:'match'}));
        }""",[name,score])
    b.locator('[data-act=expandBoard]').click()
    expect(b.locator('[data-act=expandBoard]')).to_be_hidden()
    p.locator('.boardPrompt').tap()
    p.locator('[data-act="begin:games"]').tap()
    p.locator('[data-act=standings]').tap()
    expect(p.locator('.liveBoard button:visible')).to_have_count(1)
    expect(b.locator('.liveBoard button:visible')).to_have_count(0)
    assert p.evaluate("""()=>{
        const node=document.createElement('div');
        const color=key=>node.style.getPropertyValue('--'+key);
        return ['#ffffff','#111111','#777777'].every(background=>{
            paintBoard(node,{...activeBrand(),background,ink:background,accent:background});
            return contrast(color('ink'),background)>=4.5 && contrast(color('detail'),background)>=4.5;
        });
    }""")
    for w,h in [(1280,720),(720,1280),(390,844),(320,568),(844,390),(1920,1080)]:
        for page in (b,p):
            page.set_viewport_size(dict(width=w,height=h))
            check(page)
        if w in (1280,720): shot(b,'top-'+str(w))
        if w==1280: shot(p,'top-visitor')
    p.locator('[data-act=backGames]').tap()
    expect(p.locator('[data-act=standings]')).to_be_visible()
    print('PASS full list, ties, alignment, back to Games, TV and visitor at six sizes')
    browser.close()
