"""Cold-start a real saved kiosk profile with its test server stopped. No external mail."""
from contextlib import contextmanager
from pathlib import Path
import os, socket, subprocess, tempfile, time
from playwright.sync_api import sync_playwright, expect
from client import admin, uuid, unlock, URL

root = Path(__file__).resolve().parents[1]
seed = next(s for s in admin() if s['slug'] == 'milan-2027')
slug = 'qa-' + uuid.uuid4().hex
choices = dict(requireConsent=False, offerTracking=False)
show = admin('save', dict(seed, slug=slug, version=0, title='Offline restart', home='media',
    modules=dict(checkin=True, badge=False, analytics=True, basket=True),
    checkin=dict(heading='Check in', askName=False), phoneEntry=True,
    contactForms=dict(checkin=choices, basket=dict(choices, askName=False)),
    delivery=dict(mode='staff', days=7),
    attract=dict(mode='welcome', seconds=120, mediaId='', filename='', src='', tap='welcome', hint=''),
    survey=dict(title='Feedback', enabled=True, placement='tab', questions=[
        dict(type='rating', prompt='Rate your visit', required=True, options=[])]),
    games=dict(puzzle=True, match=True, twentyOne=True, pairs=8, hands=5, items=[],
        levels=dict(twentyOne=[dict(score=60, name='Key ring')]))))

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    address = '127.0.0.1:' + str(sock.getsockname()[1])
url = 'http://' + address + '/app/'

@contextmanager
def server():
    with subprocess.Popen(['php', '-d', 'disable_functions=mail,curl_init', '-S', address,
        '-t', 'code', 'code/devp/router.php'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0),
        env=dict(os.environ, B2L_TEST='1', B2L_PUBLIC_URL='https://example.invalid')) as php:
        try:
            time.sleep(.5)
            assert php.poll() is None
            yield
        finally:
            php.terminate()

errors = []
@contextmanager
def kiosk(offline=False):
    ctx = engine.chromium.launch_persistent_context(profile, channel='chrome', headless=True,
        has_touch=True, viewport=dict(width=1280, height=800), offline=offline)
    try:
        page = ctx.pages[0]
        page.set_default_timeout(12000)
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(url)
        yield page
    finally:
        ctx.close()

def tap(page, action):
    page.locator('[data-act="'+action+'"]').first.tap()

def fill(form):
    email = form.locator('[name=email]')
    email.fill('returning@example.invalid')
    email.blur()
    form.locator('button.primary').tap()

def visit(page, guest):
    tap(page, 'begin:gallery')
    if guest:
        tap(page, 'guest')
    else:
        expect(page.locator('#check .phoneStart')).to_be_hidden()
        fill(page.locator('#check'))
    page.wait_for_function('session !== null')
    visit_id = page.evaluate('session.id')
    tap(page, 'view:demo-0')
    page.locator('#modal [data-act="pick:demo-0"]').tap()
    if page.locator('#modal[open]').count():
        page.locator('#modal [data-act=close]').tap()
    tap(page, 'basket')
    page.locator('#basketSend').tap()
    request = page.locator('#request')
    if guest:
        request.locator('.phoneStart button').tap()
        expect(page.locator('.phoneCode svg')).to_be_visible()
        page.context.set_offline(True)
        expect(page.locator('.phonePanel')).to_be_hidden()
        expect(request.locator('.phoneStart')).to_be_hidden()
        expect(request.locator('#basketCount')).to_have_text('1 item')
        fill(request)
    else:
        expect(request.locator('input')).to_have_count(0)
        request.locator('button.primary').tap()
    expect(page.locator('[data-act="begin:gallery"]')).to_be_visible()
    return visit_id

def shot(page, selector, name):
    if os.getenv('B2L_TEST_SHOTS'):
        page.locator(selector).screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

def staff(page):
    page.keyboard.press('Control+Alt+s')
    unlock(page, show)
    return page.locator('#cacheState .uploadLabel')

def counts(page):
    return page.evaluate('s => BoothSync.queue(s)', show['showId'])

def rows():
    return admin('visits&show=' + slug)

with tempfile.TemporaryDirectory() as profile, sync_playwright() as engine:
    with server():
        with kiosk() as p:
            p.locator('#pairCode').fill(show['showCode'])
            p.locator('#pairGo').tap()
            expect(p.locator('#deviceNumber')).to_have_text('1', timeout=30000)
            p.wait_for_function('!checking && !syncing && !!navigator.serviceWorker.controller')
            p.reload()
            expect(p.locator('#startShow')).to_be_enabled()
            p.locator('#updateOnStart').uncheck()
            p.wait_for_function('async () => await BoothSync.updateOnStart() === false')
            p.locator('#startShow').tap()
            expect(p.locator('#deviceNumber')).to_have_text('1')
            first = visit(p, True)
            assert counts(p)['leads'] == 1
            print('PASS lost network on the phone QR screen, saved basket using touch input')

    assert not [r for r in rows() if r['kind'] == 'contact']
    with kiosk(True) as p:
        expect(p.locator('#updateOnStart')).not_to_be_checked()
        p.locator('#startShow').tap()
        expect(p.locator('#deviceNumber')).to_have_text('1')
        assert counts(p)['leads'] == 1
        p.wait_for_function('document.querySelector("#root img")?.naturalWidth > 0')
        second = visit(p, False)
        assert first != second
        p.evaluate("""async () => {
            await queueSurvey(crypto.randomUUID(), show.survey.revision, [5]);
            await queuePrize({id:crypto.randomUUID(), visit:crypto.randomUUID(),
                game:'twentyOne', version:show.version, results:[3]});
        }""")
        pending = counts(p)
        assert pending['leads'] == 2 and pending['analytics'] >= 1
        assert pending['surveys'] == pending['prizes'] == 1
        expect(staff(p)).to_have_text(str(sum(pending.values()))+' pending')
        expect(p.locator('#cacheState')).to_contain_text('2 leads')
        shot(p, '#modal', 'data-staff-pending')
        print('PASS cold start with no server, local media, second check-in, survey and prize')

    with kiosk(True) as p:
        expect(p.locator('#startShow')).to_be_enabled()
        assert pending == counts(p)
        label = p.locator('.savedRow .uploadLabel')
        expect(label).to_have_text(str(sum(pending.values()))+' pending')
        shot(p, '.pairCard', 'data-pending')
        # A connected network with an unavailable API must not clear the outbox.
        p.context.set_offline(False)
        p.wait_for_timeout(1100)
        assert counts(p) == pending
        expect(label).to_have_text(str(sum(pending.values()))+' pending')
        assert not [r for r in rows() if r['kind'] == 'contact']
        # No second online event: the server comes back on the same Wi-Fi.
        with server():
            p.wait_for_function('async s=>Object.values(await BoothSync.queue(s)).every(n=>!n)',
                arg=show['showId'], timeout=26000)
            expect(p.locator('#startShow')).to_be_enabled()
            assert not p.locator('#updateOnStart').is_checked()
            expect(label).to_have_text('Data synced', timeout=24000)
            shot(p, '.pairCard', 'data-synced')
            current = admin('display-status&show='+slug)['devices'][0]
            assert current['drained'] == current['seen'] and current['drained']
            assert not any(current[k] for k in ('leads','analytics','prizes','surveys','data_error'))
            p.context.set_offline(True)
            expect(label).to_have_text('Offline')
            p.context.set_offline(False)
            expect(label).to_have_text('Data synced')
            p.locator('#startShow').tap()
            expect(p.locator('#deviceNumber')).to_have_text('1')
            expect(staff(p)).to_have_text('Data synced')
            expect(p.locator('#cacheState')).to_contain_text('Last server confirmation')
            shot(p, '#modal', 'data-staff-synced')
            p.context.set_offline(True)
            expect(p.locator('#cacheState .uploadLabel')).to_have_text('Offline')
            expect(p.locator('#cacheState')).to_contain_text('Last server confirmation')
            p.context.set_offline(False)
            expect(p.locator('#cacheState .uploadLabel')).to_have_text('Data synced')
            print('PASS server confirmation on chooser and staff screen, stale confirmation hidden offline')
            assert p.context.request.post(URL+'api.php?op=login', headers={'X-Studio':'1'},
                data=(root/'test/data/runner.json').read_text()).ok
            editor = p.context.new_page()
            editor.goto(URL+'studio.php?show='+slug+'&page=sync')
            badge = editor.locator('.displayTable tbody .syncBadge').first
            expect(badge).to_have_text('Data synced')
            expect(editor.locator('.displayTable')).to_contain_text('Server confirmed')
            shot(editor, '.displayTable', 'data-editor')
            editor.close()
            saved = rows()
            leads = [r for r in saved if r['kind'] == 'contact']
            assert len(leads) == 2 and {r['id'] for r in leads} == {first, second}
            assert all(r['delivery']['active'] and r['requested'][0]['id'] == 'demo-0'
                       and not r['tracking'] and not r['views'] for r in leads)
            stats = [r for r in saved if r['kind'] == 'analytics']
            assert len(stats) == 2 and all(not r['email'] and r['views'] for r in stats)
            assert len(admin('prizes&show='+slug)) == 1
            replies = admin('survey-results&show='+slug)[0]['responses']
            assert len(replies) == 1 and replies[0]['answers'] == [5]
            assert not errors, errors
            print('PASS automatic upload from startup with updates off, two visits, two requests, anonymous views, one survey and one prize')
