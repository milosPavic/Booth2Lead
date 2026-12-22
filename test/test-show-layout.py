"""Exercise the private storage upgrade without opening a real database or show."""
import concurrent.futures
from pathlib import Path
import subprocess
import tempfile
import uuid

code = Path(__file__).resolve().parents[1]/'code'
php = """
define('BOOTH_SHOWS_DIR',$argv[1].'/shows');
require 'show-files.php';
$slug = $argv[2];
showUuid($slug,$argv[3]);
showContentFolder($slug);
showLiveFolder($slug);
"""
with tempfile.TemporaryDirectory() as temp:
    def open_show(slug):
        return subprocess.run(['php','-r',php,temp,slug,str(uuid.uuid5(uuid.NAMESPACE_DNS,slug))],cwd=code,capture_output=True)
    shows = Path(temp)/'shows'
    assert open_show('missing').returncode==0 and not shows.exists()
    assert open_show('../bad').returncode!=0 and not shows.exists()
    entries = {
        'app.json':'content/app.json', 'versions/5/editor.json':'content/versions/5/editor.json',
        'versions/5/catalog.json':'content/versions/5/catalog.json', 'rules/5.json':'content/rules/5.json',
        'surveys/forms/a.json':'content/forms/a.json', 'surveys/forms.lock':'live/forms.lock',
        'surveys/responses/ab/abc.json':'live/responses/ab/abc.json', 'status/d.json':'live/status/d.json',
        'devices/d.json':'live/devices/d.json', 'scores/s.json':'live/scores/s.json',
        'leaderboard.json':'live/leaderboard.json', 'analytics.log':'live/analytics.log',
        'analytics/aa/aaa.json':'live/analytics/aa/aaa.json', 'settings.lock':'live/settings.lock',
    }
    for slug in ['existing','interrupted']:
        folder = shows/str(uuid.uuid5(uuid.NAMESPACE_DNS,slug))/'_data'
        for old,new in entries.items():
            actual = old
            if slug=='interrupted':
                if old.startswith('versions/'): actual = new.replace('content/', '.content-pending/')
                if old=='analytics.log': actual = new
            source = folder/actual
            source.parent.mkdir(parents=True,exist_ok=True)
            source.write_bytes((old+'\n').encode())
        (folder/'unrelated.txt').write_bytes(b'preserve')
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            for result in pool.map(open_show,[slug]*4):
                assert result.returncode==0,result.stderr
        assert open_show(slug).returncode==0
        assert {p.name for p in folder.iterdir()}=={'unrelated.txt'}
        assert (folder/'unrelated.txt').read_bytes()==b'preserve'
        for old,new in entries.items():
            assert (folder.parent/new).read_bytes()==(old+'\n').encode()
    conflict = shows/str(uuid.uuid5(uuid.NAMESPACE_DNS,'conflict'))/'_data'
    (conflict/'live').mkdir(parents=True)
    (conflict/'analytics.log').write_bytes(b'original\n')
    (conflict/'live'/'analytics.log').write_bytes(b'other\n')
    assert open_show('conflict').returncode!=0
    assert (conflict/'analytics.log').read_bytes()==b'original\n'
    assert (conflict/'live'/'analytics.log').read_bytes()==b'other\n'
    assert not (conflict/'content').exists()
    # Both the original split layout and a retry after moving live preserve every byte.
    for label in ('split','partial'):
        root = shows/str(uuid.uuid5(uuid.NAMESPACE_DNS,label))
        old = root/'_data'
        for rel in ['content/app.json','content/versions/1/editor.json','live/analytics.log','live/devices/d.json','media/photo.jpg']:
            dest = (root if rel.startswith('media/') or (label=='partial' and rel.startswith('live/')) else old)/rel
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(rel.encode())
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            for result in pool.map(open_show,[label]*3):
                assert result.returncode==0,result.stderr
        assert not old.exists()
        assert {p.name for p in root.iterdir() if p.is_dir()}=={'media','content','live'}
        for file in root.rglob('*'):
            if file.is_file() and not file.name.endswith('.lock'):
                assert file.read_bytes()==file.relative_to(root).as_posix().encode()
    for name in ('content','live'):
        label='collision-'+name
        root=shows/str(uuid.uuid5(uuid.NAMESPACE_DNS,label))
        for path in [root/'_data'/'content',root/'_data'/'live',root/name]:
            path.mkdir(parents=True)
            (path/'keep').write_text(str(path))
        assert open_show(label).returncode!=0
        for path in [root/'_data'/'content',root/'_data'/'live',root/name]:
            assert (path/'keep').read_text()==str(path)
    # Rename the whole old root once, preserving private and unrecognized files.
    old=shows/'show-milan'
    (old/'_data'/'content').mkdir(parents=True)
    (old/'_data'/'content'/'app.json').write_text('{"slug":"milan"}')
    (old/'other').write_bytes(b'keep')
    new=shows/str(uuid.uuid5(uuid.NAMESPACE_DNS,'milan'))
    for _ in range(2): assert open_show('milan').returncode==0
    assert not old.exists() and (new/'other').read_bytes()==b'keep'
    assert (new/'content'/'app.json').is_file() and not (new/'_data').exists()
    old.mkdir()
    (old/'other').write_bytes(b'conflicting folder')
    check=php + "migrateShowRoot($slug);"
    assert subprocess.run(['php','-r',check,temp,'milan',new.name],cwd=code,capture_output=True).returncode!=0
    assert (old/'other').read_bytes()==b'conflicting folder' and (new/'other').read_bytes()==b'keep'
print('PASS private show layout, concurrent migration, interrupted resume, collision and unknown files')
