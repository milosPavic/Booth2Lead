"""Visible Windows Extend test. Run only with two monitors and the isolated test server."""
import ctypes, json, os, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import URL, admin, uuid, unlock

root = Path(__file__).resolve().parents[1]
csc = Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
# Playwright owns the temporary profile and the first window. Use the actual
# launcher for detection, the companion command, placement and cleanup.
harness = r'''
using System;
using System.Diagnostics;
class ScreenTest {
    static void Main(string[] args) {
        var layout=DisplayLayout.Detect();
        if(layout==null) throw new Exception("Two extended displays required.");
        int id;
        var launch=Kiosk.LaunchInfo(new string[0],out id,layout);
        launch.Arguments=launch.Arguments.Replace(launch.Arguments.Split('"')[1],args[0]);
        Console.WriteLine(layout.Hint);
        using (var browser=Process.GetProcessById(int.Parse(Console.ReadLine()))) layout.Watch(browser,launch);
    }
}'''

def frame(page):
    return page.evaluate('''()=>[screenX,screenY,innerWidth,innerHeight,screen.width,screen.height,
      matchMedia('(display-mode: fullscreen)').matches]''')

def check_locations(p, board):
    for page in (p,board):
        page.wait_for_function('''()=>matchMedia('(display-mode: fullscreen)').matches &&
            innerWidth===screen.width && innerHeight===screen.height''',timeout=6500)
    p.wait_for_timeout(1600)
    a,b=frame(p),frame(board)
    print('Show', a, 'TV', b, flush=True)
    win = ctypes.windll.user32
    title = ctypes.create_unicode_buffer(192)
    win.GetWindowTextW(win.GetForegroundWindow(),title,192)
    print('Windows focus', 'Show' if title.value.startswith('Booth2Lead [') else
          'TV' if title.value.startswith('Booth2Lead TV [') else 'outside the kiosk',flush=True)
    assert a[6] and b[6] and a[:2]!=b[:2] and a[2:4]==a[4:6] and b[2:4]==b[4:6]
    return a[:2],b[:2]

def start(p, selector):
    with ctx.expect_page(timeout=12000) as child:
        p.locator(selector).click()
    board=child.value
    expect(board.locator('.boardSignal')).to_have_text('This PC',timeout=10000)
    assert not board.evaluate("Boolean(window.opener) || typeof BoothSync !== 'undefined'")
    return board

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp, sync_playwright() as engine:
    temp=Path(tmp)
    (temp/'ScreenTest.cs').write_text(harness)
    (temp/'test.txt').write_text(URL+'app/')
    exe=temp/'ScreenTest.exe'
    subprocess.run([csc,'/nologo','/main:ScreenTest','/out:'+str(exe),'/resource:'+str(temp/'test.txt')+',VisitorUrl',
                    temp/'ScreenTest.cs',root/'windows/Kiosk.cs',root/'windows/DisplayLayout.cs'],check=True)
    seed=json.loads((root/'code/devp/milan-demo.json').read_text('utf8'))
    slug='qa-'+uuid.uuid4().hex
    s=admin('save',dict(seed,slug=slug,version=0))
    errors=[]
    for run in range(2):
        profile=str(temp/'QA')
        ctx=engine.chromium.launch_persistent_context(profile,channel='chrome',headless=False,no_viewport=True,
            args=['--kiosk','--no-first-run','--disable-extensions','--disable-pinch'],
            ignore_default_args=['--disable-popup-blocking','--enable-automation'])
        monitor=subprocess.Popen([exe,profile],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        try:
            hint=monitor.stdout.readline().strip()
            assert hint.startswith(':') and hint.count(':')==2
            procs=ctx.browser.new_browser_cdp_session().send('SystemInfo.getProcessInfo')['processInfo']
            pid=next(i['id'] for i in procs if i['type']=='browser')
            monitor.stdin.write(str(pid)+'\n')
            monitor.stdin.flush()
            ctx.on('weberror',lambda e: errors.append(str(e.error)))
            p=ctx.pages[0]
            p.set_default_timeout(12000)
            if run: ctx.set_offline(True)
            p.goto(URL+'app/#desktop'+hint)
            if not run:
                p.locator('#pairCode').fill(s['showCode'])
                p.locator('#pairGo').click()
                p.locator('label:has([value=dual])').click(timeout=35000)
            a=p.locator('[name=showScreen]')
            b=p.locator('[name=tvScreen]')
            expect(a).to_be_visible()
            if run:
                p.wait_for_function('pos=>screenX===pos[0] && screenY===pos[1]',arg=right,timeout=4000)
                print('PASS offline chooser on the saved show screen')
            if not run:
                default=[a.input_value(),b.input_value()]
                assert default==hint.split(':')[-1].split(',')[:2]
                ctx.set_offline(True)
                board=start(p,'#openReadyShow')
                left,right=check_locations(p,board)
                with board.expect_event('close'):
                    p.keyboard.press('F4')
                    unlock(p,s)
                expect(a).to_be_visible()
                a.select_option(default[1])
                expect(b).to_have_value(default[0])
                if os.getenv('B2L_TEST_SHOTS'):
                    p.locator('.pairCard').screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/'screen-pair.png',scale='css')
            expect(a).to_have_value(default[1])
            expect(b).to_have_value(default[0])
            board=start(p,'#startShow')
            assert check_locations(p,board)==(right,left)
            if not run:
                p.evaluate("""async()=>{await BoothSync.saveScore({kind:'score',slug:key,device:device.uuid,
                 name:'Ada',game:'match',id:crypto.randomUUID(),ts:Date.now()}, 85);
                 dispatchEvent(new CustomEvent('local-score',{detail:'match'}))}""")
            expect(board.locator('[data-podium=match]')).to_contain_text('Ada')
            assert board.evaluate("""async()=>!navigator.onLine && navigator.serviceWorker.controller &&
              !!await caches.match(location.href)""")
            board.reload()
            expect(board.locator('[data-podium=match]')).to_contain_text('Ada')
            if run:
                board.close()
                p.wait_for_function('()=>!secondScreen.isOpen()',timeout=4500)
                p.keyboard.press('Control+Alt+s')
                unlock(p,s)
                board=start(p,'#reopenBoard')
                assert check_locations(p,board)==(right,left)
                expect(board.locator('[data-podium=match]')).to_contain_text('Ada')
                print('PASS staff reopen on remembered TV')
            assert not errors,errors
            assert admin('dashboard')[slug]['devices']==1
            print('PASS fullscreen, offline board, score, reload and single slot',run,flush=True)
        finally:
            ctx.close()
            monitor.wait(timeout=12)
    print('PASS displays reversed and remembered across offline kiosk restart')
