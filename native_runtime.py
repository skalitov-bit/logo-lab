"""Specialise the hash-pinned SDK for native RHMI lists and PNG image cells only."""

def native_mgu(raw, recovery):
    s = recovery.patch_mgu(raw).decode()
    def cut(start, end, insert=''):
        nonlocal s
        if s.count(start) != 1 or s.count(end) != 1:
            raise ValueError('Review SDK boundaries: ' + start)
        a = s.index(start)
        s = s[:a] + insert + s[s.index(end, a):]
    replace = recovery.replace
    cut("/**\n * mgu.js -", "const fs = require('fs');", "// Native Logo Lab runtime built from the pinned iDrive 7 SDK.\n")
    cut("        // a popup over the screen", "        if (st && st.on) st.on('focus'")
    cut("const themes = require(", "const { HmiText }")
    cut("const { listSheet }", "const sdkLog =")
    cut("/* ---------------- settings (persisted", "/* ---------------- UI wrapper")
    cut("/* ---------------- home-screen widget", "/* ---------------- run ----------------")
    cut("    // home-screen widget: MainApp", "    await app.start();")
    cut("    const settings = new Settings(", "    const tracked =",
        "    const ctx = { app, ui, log, spec: SPEC, dataDir: DATA_DIR, signals: require('./signals') };\n")
    cut("    // a tap on the home-screen widget", "    app.on('entryPointExecute'")
    cut("    await step('settings screen'", "    if (impl && impl.start)")
    s = replace(s, 'run, log, Settings, SPEC', 'run, log, SPEC')
    s = replace(s, 'mainState && mainState.updateResources ?',
                'ui._img.MAIN_GFX && ui._img.MAIN_GFX.shown && mainState && mainState.updateResources ?')
    # No Display object, no GPU imports, no loop or input interception.
    s = '\n'.join(line for line in s.splitlines() if 'this.display' not in line)
    return s.encode()

def inline_position(build_ui):
    """Keep MAIN usable before the JS runtime has received its first focus event."""
    def build(spec, language='en'):
        xml, ui, strings, ids = build_ui(spec, language)
        main = next(s for s in spec['screens'] if s['name'] == 'MAIN')
        hidden = set(main['positionButtons'])
        components = ui['containers'][str(ids['MAIN'])]['components']
        for cid, component in components.items():
            if component['name'] not in hidden:
                continue
            tag = f'<component id="{cid}" type="button" widget="LT_Button_1Row_Laptimer">'
            if xml.count(tag) != 1:
                raise ValueError('Unexpected RHMI button format for ' + component['name'])
            xml = xml.replace(tag, tag + '\n                <property id="2" value="0"/>')
            component['properties']['Visible'] = {'value': 0, 'type': 'UInt'}
            hidden.remove(component['name'])
        if hidden:
            raise ValueError(f'Missing position buttons: {hidden}')
        return xml, ui, strings, ids
    return build

def add_catalog(spec, logos):
    groups = ['Drive','ALPINA','M Performance','BMW M','BMW X и Z','Особые серии']
    series = []
    for group, title in enumerate(groups):
        badges = [a for a in logos if a['group']==group]
        series.append(['button','GROUP_'+str(group),f"{title}  ({len(badges)})"])
        items = [['button','LOGO_'+a['id'].upper(),f"{i:02}   {a['name']}"] for i,a in enumerate(badges,1)]
        spec['screens'].append(dict(name='LOGOS_'+str(group),kind='menu',title=title,items=items))
    spec['screens'].append(dict(name='SERIES',kind='menu',title='Серия BMW',items=series))
