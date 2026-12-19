"""Build the independent Logo Lab catalog with its shared Cluster Service."""
import hashlib
import json
import tarfile
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent
CLUSTER = 'speedcam-cluster'
NOTES = {
    'ru': 'В меню «Слот» выберите Авто, 0x105 или 0x103 отдельно от SpeedCAM. Добавлены X5 45E и MANHART. Настраивайте в P и проверьте видимость предупреждений.',
    'en': 'Choose Auto, 0x105 or 0x103 independently of SpeedCAM in «Слот». Added X5 45E and MANHART. Configure while parked in P and check that warnings remain visible.',
    'de': 'Unter «Слот» Auto, 0x105 oder 0x103 unabhängig von SpeedCAM wählen. X5 45E und MANHART hinzugefügt. Nur im Stand in P einstellen. Warnungen müssen sichtbar bleiben.'
}

def version(value):
    return tuple(map(int, value.split('.')))

def write_catalog(output, spec, base=None):
    app, ver = spec['id'], spec['version']
    if version(spec['requires'].get(CLUSTER, '0.0.0')) < (0, 1, 2):
        raise ValueError('Logo Lab requires speedcam-cluster >= 0.1.2')
    tag = app + '@' + ver
    package = output / (tag + '.tgz')
    with tarfile.open(package) as archive:
        meta = json.load(archive.extractfile('package/package.json'))
    if (meta['name'], meta['version']) != (app, ver):
        raise ValueError('Wrong Logo Lab package')
    data = package.read_bytes()
    url = 'https://github.com/skalitov-bit/logo-lab/releases/download/' + quote(tag) + '/'
    sources = 'robertnisipeanu/idrive-apps, robertnisipeanu/mgu-store'
    texts = {lang: {'description': f"Logo Lab {ver}\n{msg}\n{sources}"} for lang, msg in NOTES.items()}
    entry = dict(id=app, kind='app', title=spec['title'], author=spec['vendor'], version=ver,
                 requires=spec['requires'], optional=False, uninstallable=True, mguHmi=meta['mguHmi'],
                 icon='LogoLab.png', iconSha256=hashlib.sha256((ROOT/'app/icon.png').read_bytes()).hexdigest(),
                 texts=texts, description=texts['en']['description'],
                 artifact=dict(name=package.name, size=len(data), sha256=hashlib.sha256(data).hexdigest(),
                               url=url + quote(package.name)))
    store = output / 'store'
    store.mkdir(exist_ok=True)
    def save(name, value):
        (store/name).write_bytes((json.dumps(value, ensure_ascii=False, indent=2)+'\n').encode())
        print('Prepared', name, tag, 'requires', CLUSTER, entry['requires'][CLUSTER])
    if not base:
        base = ROOT/'cluster-catalog.json'
    if base:
        catalog = json.loads(base.read_bytes())
        rows = catalog['components']
        service, = [c for c in rows if c['id'] == CLUSTER]
        if version(service['version']) < version(entry['requires'][CLUSTER]):
            import sys
            project = ROOT.parent/'alsa-probe/bmw-speed-camera-warning'
            sys.path.insert(0,str(project/'tools'))
            from pack_voice import pack_component
            folder = project/'native'/CLUSTER
            manifest = json.loads((folder/'component.json').read_bytes())
            if manifest['id'] != CLUSTER or manifest['version'] != entry['requires'][CLUSTER]:
                raise ValueError('Unexpected shared service manifest')
            packed = pack_component(output, folder, manifest)
            service.update({k:manifest[k] for k in ('version','requires','description','mguHmi')})
            service['texts']={lang:{'description':msg} for lang,msg in {
                'ru':'Раздельный выбор слотов 0x105 и 0x103 для Logo Lab и SpeedCAM. При совпадении слота эмблема и баннер используют общий выход.',
                'en':'Logo Lab and SpeedCAM can select 0x105 or 0x103 independently. The logo and banner share one output when the slots match.',
                'de':'Logo Lab und SpeedCAM können 0x105 oder 0x103 unabhängig wählen. Bei gleichem Slot nutzen Logo und Banner einen gemeinsamen Ausgang.'
            }.items()}
            service['description']=service['texts']['en']['description']
            service['artifact']=dict(name=packed.name,size=packed.stat().st_size,
                sha256=hashlib.sha256(packed.read_bytes()).hexdigest(),url=url+quote(packed.name))
        if (service['kind'] != 'tool' or version(service['version']) < version(entry['requires'][CLUSTER])
                or 'ID7' not in service['mguHmi'] or not service['artifact'].get('url')):
            raise ValueError('Compatible SpeedCAM Cluster Service missing from base catalog')
        if any(c['id']==app and version(c['version']) > version(ver) for c in rows):
            raise ValueError('Refusing to downgrade Logo Lab')
        save('catalog.json', {'schema':2, 'components':[entry,service]})
        (store/'LogoLab.png').write_bytes((ROOT/'app/icon.png').read_bytes())
    save('component.json', entry)

def base_catalog():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', type=Path, help='Verified catalog containing the shared Cluster Service')
    return parser.parse_args().base

if __name__ == '__main__':
    spec = json.loads((ROOT/'app/app.json').read_bytes())
    output = ROOT.parents[1]/'outputs'/('LogoLab-'+spec['version'])
    write_catalog(output, spec, base_catalog())
