"""Chromium checks for the actual player actor picker source and HUD CSS."""
import argparse
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

NAMES = ['closePlayerActorPicker', 'commitPlayerActorPickerShiftSelection',
         'positionPlayerActorTiles', 'togglePlayerActorPickerSelection', 'openPlayerActorPicker',
         'closePlayerActorPickerOnOutsideClick', 'onPlayerActorPickerKeyUp']


def run(root, executable):
    main = (root / 'scripts/main.js').read_text(encoding='utf-8')
    code = "\n".join(re.search(r"^(?:async )?function " + name + r"\(.*?\n}", main, re.M | re.S)[0] for name in NAMES)
    css = (root / 'styles/hud.css').read_text(encoding='utf-8')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=executable, args=['--no-sandbox', '--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width': 1024, 'height': 768})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_content('<button id="outside">Outside</button><div id="anchor" style="position:fixed;left:100px;top:500px;width:180px;height:32px">Player</div>')
        page.add_style_tag(content=css)
        page.evaluate('''code => {
          const actors = Array.from({length:120}, (_,i)=>({id:String(i), name:'Actor '+i, img:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E'}));
          const playerActorPickerState = {userId:null,anchor:null,element:null,selectedActorIds:new Set(),shiftSelecting:false};
          const playersActorButtonsState = {geometryRaf:0};
          const game = {actors:new Map(actors.map(a=>[a.id,a]))};
          const calls = [];
          const stopPlayersActorButtonsFollow = () => {};
          const playerActorPickerCandidates = id => id==='empty'?[]:id==='large'?actors:actors.slice(0,20);
          const escapeHTML = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
          const localize = () => 'No actors available';
          const openHudForActor = a => {calls.push([a.id]);return true;};
          const activateActorPickerGroup = async ids => {calls.push(ids);return true;};
          const api = new Function('playerActorPickerState','playersActorButtonsState','game','stopPlayersActorButtonsFollow','playerActorPickerCandidates','escapeHTML','localize','openHudForActor','activateActorPickerGroup',code+';return {openPlayerActorPicker,closePlayerActorPicker,closePlayerActorPickerOnOutsideClick,onPlayerActorPickerKeyUp};')(playerActorPickerState,playersActorButtonsState,game,stopPlayersActorButtonsFollow,playerActorPickerCandidates,escapeHTML,localize,openHudForActor,activateActorPickerGroup);
          document.addEventListener('click',api.closePlayerActorPickerOnOutsideClick,true);
          document.addEventListener('keyup',api.onPlayerActorPickerKeyUp);
          window.fixture={api,calls,anchor:document.querySelector('#anchor'),refresh:()=>positionPlayerActorTilesForTest()};
          function positionPlayerActorTilesForTest() {
            const position = new Function(code+';return positionPlayerActorTiles;')();
            position(playerActorPickerState.element,playerActorPickerState.anchor);
          }
          window.openPicker=(x,y,id='player')=>{fixture.api.closePlayerActorPicker();Object.assign(fixture.anchor.style,{left:x+'px',top:y+'px'});fixture.api.openPlayerActorPicker(fixture.anchor,id);};
        }''', code)
        page.evaluate('openPicker(100,500)')
        tile = page.locator('.dio-hud-player-actor-tile')
        assert tile.count() == 20
        first = tile.first.bounding_box()
        assert abs(first['x']-292)<1 and abs(first['y']-492)<1, first
        # A later row wrapper must not steal a click through its transparent corner.
        hit = page.evaluate('''() => {const e=document.querySelector('[data-actor-id="0"]'),r=e.getBoundingClientRect();return document.elementFromPoint(r.x+24,r.y+4)?.closest('[data-actor-id]')?.dataset.actorId ?? null;}''')
        print('hex tip hit:', hit)
        assert hit == '0', hit
        page.keyboard.down('Shift')
        tile.nth(0).click()
        tile.nth(1).click()
        assert tile.nth(0).get_attribute('aria-pressed') == 'true'
        assert tile.nth(1).get_attribute('aria-pressed') == 'true'
        page.keyboard.up('Shift')
        assert page.evaluate('fixture.calls') == [['0','1']]
        assert tile.count() == 0
        assert page.locator('#anchor').get_attribute('aria-expanded') is None
        page.evaluate('openPicker(100,500)')
        tile.nth(3).click()
        assert page.evaluate('fixture.calls')[-1] == ['3']
        page.evaluate('openPicker(100,500)')
        page.locator('#outside').click()
        assert tile.count() == 0
        for x,y in [(820,500),(100,12),(820,12)]:
            page.evaluate('([x,y])=>openPicker(x,y)', [x,y])
            rects = tile.evaluate_all('(tiles)=>tiles.map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})')
            print('bounds', x,y, min(r[0] for r in rects), min(r[1] for r in rects), max(r[2] for r in rects), max(r[3] for r in rects))
            assert all(0<=l and 0<=t and r<=1024 and b<=768 for l,t,r,b in rects), rects
            tile.last.click()
            assert page.evaluate('fixture.calls')[-1] == ['19']
        page.evaluate('openPicker(820,12,"empty")')
        box = page.locator('.dio-hud-player-actor-empty').bounding_box()
        assert box['x']>=0 and box['x']+box['width']<=1024 and box['y']>=0 and box['y']+box['height']<=768, box
        # A long list uses the native scroll container, preserving all actors.
        # Test wheel scrolling, shift selection across distant rows, refresh,
        # and a viewport resize while the same picker remains open.
        page.set_viewport_size({'width': 800, 'height': 600})
        page.evaluate('openPicker(600,500,"large")')
        scroll = page.locator('.dio-hud-player-actor-scroll.is-overflow')
        assert tile.count() == 120 and scroll.count() == 1
        bounds = scroll.bounding_box()
        assert bounds['x']>=0 and bounds['y']>=0 and bounds['x']+bounds['width']<=800 and bounds['y']+bounds['height']<=600, bounds
        assert scroll.evaluate('(e)=>e.scrollTop>0 && e.scrollHeight>e.clientHeight')
        page.keyboard.down('Shift')
        tile.first.click()
        scroll.hover()
        page.mouse.wheel(0,-2000)
        page.wait_for_function('document.querySelector(".dio-hud-player-actor-scroll").scrollTop===0', timeout=3000)
        page.evaluate('fixture.refresh()')
        assert scroll.evaluate('(e)=>e.scrollTop') == 0
        tile.last.click()
        assert tile.first.get_attribute('aria-pressed') == tile.last.get_attribute('aria-pressed') == 'true'
        page.set_viewport_size({'width': 640, 'height': 480})
        page.evaluate('fixture.refresh()')
        assert scroll.bounding_box()['height'] <= 480
        page.keyboard.up('Shift')
        assert page.evaluate('fixture.calls')[-1] == ['0','119']
        assert tile.count() == 0
        page.evaluate('openPicker(400,200)')
        assert page.locator('.dio-hud-player-actor-scroll.is-overflow').count() == 0
        page.locator('#outside').click()
        assert tile.count() == 0
        assert not errors, errors
        browser.close()
    print('PASS: picker real CSS hit-testing, group/single/outside and viewport edge cases')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--browser',default=shutil.which('chromium') or shutil.which('google-chrome'))
    args=parser.parse_args()
    run(args.root.resolve(),args.browser)
