"""Real Chromium layout test of the packaged native-interface dock (synthetic Core DOM)."""
import argparse
import base64
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright

HTML = '''<style>
body { margin: 0; }
#ui-bottom { position: fixed; inset: 0; pointer-events: none; transform-origin: bottom left; }
#hotbar, #players { pointer-events: auto; position: absolute; bottom: 12px; left: 18px; }
#hotbar { display: flex; gap: 5px; }
#players { width: 180px; height: 72px; background: #222; color: white; transition: all 100ms linear; }
#players.expanded { height: 180px; }
.controls { display: flex; }
.controls button { width: 32px; height: 32px; }
.macros { width: 300px; height: 32px; }
#hud { position: fixed; bottom: 24px; left: 12px; }
.dio-hud-panel { width: 480px; height: 240px; background: #333; }
</style><div id="ui-bottom"><div id="hotbar" style="bottom: 3px; display: flex !important"><div class="controls"><button data-action="mute">M</button><button data-action="menu">G</button><button data-action="page">P</button></div><div class="macros">macros</div></div><div id="players" style="margin-left: 5px !important; transform: translateY(3px)">Players</div></div><div id="hud"><div class="dio-hud-panel"></div></div>'''


def run(root, executable):
    module_url = 'data:text/javascript;base64,' + base64.b64encode((root / 'scripts/main-hud/native-interface-dock.js').read_bytes()).decode('ascii')
    count = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=executable, args=['--no-sandbox', '--disable-dev-shm-usage'])
        for width, height, zoom, transform in [(1024, 768, .75, 1), (1920, 1080, 1.25, 1), (2560, 1440, 1, .8)]:
            page = browser.new_page(viewport={'width': width, 'height': height})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.set_content(HTML)
            page.evaluate('''async ([zoom, transform, moduleUrl]) => {
              const parent = document.querySelector('#ui-bottom');
              parent.style.zoom = zoom;
              parent.style.transform = `scale(${transform})`;
              const root = document.querySelector('#hud'), panel = root.firstElementChild;
              root.style.zoom = zoom;
              const hotbar = document.querySelector('#hotbar'), players = document.querySelector('#players');
              const mute = hotbar.querySelector('[data-action="mute"]');
              const snapshot = element => Object.fromEntries([...element.style].map(k => [k, [element.style.getPropertyValue(k), element.style.getPropertyPriority(k)]]));
              window.fixture = { root, panel, hotbar, players, mute, clicks: 0,
                original: [hotbar, players, ...hotbar.children, ...hotbar.querySelectorAll('button')].map(e => [e, snapshot(e)]), snapshot };
              hotbar.addEventListener('click', event => { if (event.target === mute) fixture.clicks++; });
              window.ui = { hotbar: { element: hotbar }, players: { element: players } };
              const { createNativeInterfaceDock } = await import(moduleUrl);
              fixture.api = createNativeInterfaceDock({ coreUIScale: () => zoom });
              fixture.update = () => fixture.api.update(root, [panel.getBoundingClientRect()]);
              fixture.update();
            }''', [zoom, transform, module_url])
            def geometry():
                result = page.evaluate('''() => {
                  const {panel,hotbar,players,mute} = fixture;
                  const h=panel.getBoundingClientRect(), b=hotbar.getBoundingClientRect(), p=players.getBoundingClientRect(), m=mute.getBoundingClientRect();
                  return { hudGap:b.left-h.right, controlsGap:p.left-b.right, hotbarBottom:b.bottom-h.bottom, playersBottom:p.bottom-h.bottom,
                    right:p.right, hit:document.elementFromPoint(m.x+m.width/2,m.y+m.height/2)===mute,
                    parent:hotbar.parentElement.id, hidden:getComputedStyle(hotbar.querySelector('.macros')).display, pageHidden:getComputedStyle(hotbar.querySelector('[data-action="page"]')).display };
                }''')
                for key, expected in [('hudGap',8*zoom),('controlsGap',6*zoom),('hotbarBottom',0),('playersBottom',0)]:
                    assert abs(result[key]-expected) < .75, (width, zoom, transform, key, result)
                assert result['right'] <= width and result['hit'], result
                assert result['parent']=='ui-bottom' and result['hidden']==result['pageHidden']=='none', result
                return 6
            count += geometry()
            page.locator('[data-action="mute"]').click()
            assert page.evaluate('fixture.clicks') == 1
            count += 1
            page.evaluate('fixture.players.classList.add("expanded")')
            page.wait_for_timeout(850)
            count += geometry()
            page.evaluate('fixture.api.clear()')
            assert page.evaluate('''() => fixture.original.every(([e, expected]) => {
              const actual = fixture.snapshot(e);
              return Object.keys(expected).length === Object.keys(actual).length && Object.keys(expected).every(k => JSON.stringify(actual[k])===JSON.stringify(expected[k]));
            })'''), page.evaluate('fixture.original.map(([e,expected]) => [e.id||e.className, expected,fixture.snapshot(e)])')
            assert not errors, errors
            count += 2
            page.close()
        browser.close()
    print(f'PASS: Chromium native dock, {count} checks across 3 viewport/scale fixtures')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--browser', default=shutil.which('chromium') or shutil.which('google-chrome'))
    args = parser.parse_args()
    run(args.root.resolve(), args.browser)
