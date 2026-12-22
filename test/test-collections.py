from client import admin, api, allow_displays, URL, uuid, secrets, time

def folder(key, title, parent='', media=(), products=()):
    return dict(id=key, title=title, parentId=parent, items=list(media), products=list(products),
                visible=True, description='', icon='', cover='')

slug = 'tree-' + str(uuid.uuid4())
s = next(x for x in admin() if x['slug'] == 'milan-2027')
s.update(slug=slug, title='Collection studio', version=0, firstTab='products', home='collections',
         modules=dict(checkin=False, badge=False, basket=True, analytics=True))
s.pop('survey', None)
s['collections'] = [
    folder('armchairs', 'Armchairs', 'seating', ['demo-0','demo-1'], ['linea']),
    folder('furniture', 'Furniture'),
    folder('seating', 'Seating', 'furniture'),
    folder('chairs', 'Dining chairs', 'seating', ['demo-4'], ['shell']),
    folder('lighting', 'Lighting', '', ['demo-2'], ['halo']),
    folder('spaces', 'Interiors', '', ['demo-5','demo-3']),
]
for parent in ['armchairs', 'missing', 'furniture', 'seating', None, 5]:
    bad = [dict(c) for c in s['collections']]
    bad[1]['parentId'] = parent
    api('save', dict(s, collections=bad), admin=True, expected=400)
api('save', dict(s, collections=s['collections']+[folder('extra','Extra','chairs')]), admin=True, expected=400)
s = admin('save', s)
devices = []
allow_displays(slug,2)
for n in range(2):
    d = dict(uuid=str(uuid.uuid4()), slug=slug, secret=secrets.token_hex(32))
    d['number'] = api('register', dict(uuid=d['uuid'],slug=slug,code=s['showCode']),d)['number']
    devices.append(d)
def catalog():
    a, b = [api('kiosk&show='+slug, d=d) for d in devices]
    assert a == b
    return a
assert len(catalog()['collections']) == 6
s['collections'][1]['visible'] = False
s['home'] = 'media'
s = admin('save',s)
c = catalog()
assert [g['id'] for g in c['collections']] == ['lighting','spaces']
assert [p['id'] for p in c['products']] == ['halo']
assert {m['id'] for m in c['media']} == {'demo-2','demo-3','demo-5'}
s['collections'][4]['items'].append('demo-0')
s = admin('save',s)
assert 'demo-0' in [m['id'] for m in catalog()['media']]
s['collections'][4]['items'].remove('demo-0')
s['collections'][1]['visible'] = True
s['home'] = 'collections'
s = admin('save',s)
assert len(catalog()['collections']) == 6
for d in devices:
    row = dict(kind='analytics',slug=slug,device=d['uuid'],id=str(uuid.uuid4()),ts=int(time()*1000),
               start=int(time()*1000),requested=[],views=[],tracking=True)
    assert api('visit',row,d)['ok']
assert {row['station'] for row in admin('visits&show='+slug)} == {d['number'] for d in devices}
print('PASS tree, visibility, invalid parents, two matching displays and distinct visits')
print(URL+'?show='+slug+'&page=collections&collection=seating')
