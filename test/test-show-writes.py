"""Check file permissions without relying on HTTP routing or a running database."""
from pathlib import Path
import subprocess
import tempfile

code=Path(__file__).resolve().parents[1]/'code'
bootstrap="""
define('BOOTH_SHOWS_DIR',getcwd().'/shows');
require $argv[1];
showUuid('demo','01111111-1111-4111-8111-111111111111');
showUuid('other','02222222-2222-4222-8222-222222222222');
showUuid('old','03333333-3333-4333-8333-333333333333');
function denied(callable $action): void {
    try { $action(); } catch (LogicException $e) { return; }
    throw new RuntimeException('Unexpected write permission.');
}
"""
with tempfile.TemporaryDirectory() as temp:
    def php(source):
        subprocess.run(['php','-r',bootstrap+source,str(code/'show-files.php')],cwd=temp,check=True)
    root=Path(temp)/'shows'
    old=root/'show-old'
    old.mkdir(parents=True)
    (old/'app.json').write_text('{}')
    folder=root/'01111111-1111-4111-8111-111111111111'
    for area in ['content','live']:
        (folder/area).mkdir(parents=True)
    php("""
    define('BOOTH_VISITOR_API',true);
    $live=showLiveFolder('demo');
    $content=showContentFolder('demo');
    showFolder('old');
    denied(fn() => writeShowJson($live.'/status.json',[]));
    authorizeLiveWrites('demo');
    denied(fn() => authorizeLiveWrites('other'));
    denied(fn() => prepareShowMedia('demo'));
    denied(fn() => checkShowWrite(showMediaFolder(showUuid('demo')).'/'.str_repeat('a',32).'.jpg','media'));
    denied(fn() => storeShowDraft(['slug'=>'demo','version'=>1]));
    denied(fn() => publishAppSettings(['slug'=>'demo','version'=>1]));
    denied(fn() => migrateShowRoot('old'));
    denied(fn() => upgradeShowFolder(BOOTH_SHOWS_DIR.'/show-old'));
    denied(fn() => writeShowJson($content.'/app.json',[]));
    denied(fn() => writeShowJson(showFolder('demo').'/_data/live/status.json',[]));
    denied(fn() => writeShowJson($live.'/../content/app.json',[]));
    denied(fn() => writeShowJson(showLiveFolder('other').'/status.json',[]));
    denied(fn() => ensureFolder($content.'/nested'));
    denied(fn() => withFileLock($content.'/wrong.lock',LOCK_EX,fn()=>null));
    writeShowJson($live.'/status.json',['ok'=>true]);
    """)
    assert [p.name for p in old.iterdir()]==['app.json']
    assert not (root/'02222222-2222-4222-8222-222222222222').exists()
    assert not list((folder/'content').iterdir())
    php("""
    define('BOOTH_STUDIO_API',true);
    $live=showLiveFolder('demo');
    denied(fn() => writeShowJson($live.'/status.json',[]));
    denied(fn() => withFileLock($live.'/analytics.log',LOCK_EX,fn()=>null));
    storeShowDraft(['slug'=>'demo','version'=>1]);
    """)
    assert (folder/'media').is_dir()
    assert (folder/'content'/'versions'/'1'/'editor.json').is_file()
    assert (folder/'live'/'status.json').read_bytes()==b'{"ok":true}'
    assert not (folder/'live'/'analytics.log').exists()
print('PASS display scope, read-only content, backend-only migration and protected visit records')
