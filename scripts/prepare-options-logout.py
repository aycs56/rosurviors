"""Keep the options logout action on the existing save/quit lifecycle."""
from pathlib import Path

CSS = '''#opt-logout{color:#fff;background:linear-gradient(#c84a55,#ae293b 52%,#8e1e30);border-color:#781b2b;text-shadow:0 1px #661422;box-shadow:0 2px #781b2b,inset 0 1px #ffffff70;white-space:nowrap}
#opt-logout:hover:not(:disabled){border-color:#641624;filter:brightness(1.07)}
#opt-logout:active:not(:disabled){box-shadow:0 0 #781b2b,inset 0 1px #ffffff70}
#opt-logout:focus-visible{outline:3px solid #761727;outline-offset:2px}
#opt-logout:disabled{background:#e5d8dc;color:#6a454e;border-color:#b29aa2;text-shadow:none;opacity:1;filter:none}
'''


def patch_main(source):
    def replace(old, new):
        nonlocal source
        assert source.count(old) == 1, old[:100]
        source = source.replace(old, new)
    replace('As("opt-install").onclick=()=>void v4(),',
            'As("opt-install").onclick=()=>void v4(),As("opt-logout").onclick=localRequestOptionsLogout,window.addEventListener("ro-account",localSyncOptionsLogout),localSyncOptionsLogout(),')
    replace('As("opt-install").classList.toggle("hidden",!DC())}function u0()',
            'As("opt-install").classList.toggle("hidden",!DC()),localSyncOptionsLogout()}function u0()')
    replace('const u=Ht.id;ll(),os(u)},window.addEventListener("pagehide"',
            'const u=Ht.id;ll(),localReturnAfterQuit(u)},window.addEventListener("pagehide"')
    replace('ll(),i==="dev"?Tc():u==="title"?TV():os(i)', 'll(),localReturnAfterQuit(i,u==="title")')
    replace('ll(),o==="dev"?Tc():os(o)', 'll(),localReturnAfterQuit(o)')
    replace('Js=!0,ll(),os(t),Re(d("Endless Tower")',
            'Js=!0,ll();if(s&&localOptionsLogoutSession===se){void localReturnAfterQuit(t);return}localOptionsLogoutSession=null;os(t),Re(d("Endless Tower")')
    replace('f.finish(y).then(p=>', 'localTrackOptionsTowerFinish(f.finish(y)).then(p=>')
    replace('C=i&&h?`<div class="go-chips">', 'C=i&&h&&!localOptionsLogoutSession?`<div class="go-chips">')
    helper = (Path(__file__).parent / 'options-logout-client.js').read_text('utf8')
    # Q7 binds options synchronously during boot, before the first await.
    replace('$V().catch(', helper + '\n$V().catch(')
    return source


def patch_html(html):
    anchor = '<button class="ro-btn hidden" id="opt-install">Instalar</button>'
    assert html.count(anchor) == 1
    html = html.replace(anchor, anchor + '\n          <button class="ro-btn hidden" id="opt-logout">登出</button>')
    return html.replace('</head>', '<style id="local-options-logout">' + CSS + '</style></head>')
