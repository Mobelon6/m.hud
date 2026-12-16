"""Chromium status popover geometry using packaged markup, JS and CSS."""
import argparse
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright


def run(root, executable):
    main = (root / 'scripts/main.js').read_text(encoding='utf-8')
    names = ['statusMenuAnchorPoint', 'renderStatusControl', 'syncStatusMenuGeometry']
    code = '\n'.join(re.search(r'^function ' + name + r'\(.*?\n}', main, re.M | re.S)[0] for name in names)
    css = (root / 'styles/hud.css').read_text(encoding='utf-8')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=executable, args=['--no-sandbox', '--disable-dev-shm-usage'])
        for width, height, scale, count, anchor in [(1920,1080,1,12,[220,300]), (1024,768,1,84,[220,115]), (800,600,1.25,84,[420,115]), (640,480,.85,84,[420,18])]:
            page = browser.new_page(viewport={'width': width, 'height': height})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.set_content('<div id="dio-combat-hud-root" data-theme="dark"><div class="dio-hud-layout"><div class="dio-hud-portrait-panel"></div></div></div>')
            page.add_style_tag(content=css)
            page.evaluate(r'''([code,scale,count,anchor]) => {
              const root=document.querySelector('#dio-combat-hud-root');
              root.style.left='12px';root.style.bottom='16px';root.style.setProperty('--dio-hud-scale',scale);
              const actor={};
              const uiState={statusMenu:true,statusMenuAnchor:{x:anchor[0],y:anchor[1]},statusDurationEditor:{statusId:'s0'},statusDurationValue:'1',statusDurationUnit:'rounds'};
              const HUD_CONTROL_LAYOUT={status:{x:220,y:18}};
              const EFFECT_TIMER_UNITS={rounds:{label:'Rounds'},seconds:{label:'Seconds'}};
              const collectionContents=x=>x;
              const configuredStatusEffects=()=>Array.from({length:count},(_,i)=>({id:'s'+i,label:'Status '+i}));
              const formatSvgNumber=n=>String(n),escapeHTML=s=>String(s),localize=s=>s.split('.').at(-1);
              const renderConfiguredStatusVisual=()=>'<i>●</i>';
              const statusSelectionState=()=>({all:false,partial:false});
              const api=new Function('uiState','HUD_CONTROL_LAYOUT','EFFECT_TIMER_UNITS','collectionContents','configuredStatusEffects','formatSvgNumber','escapeHTML','localize','renderConfiguredStatusVisual','statusSelectionState',code+';return {renderStatusControl,sync:syncStatusMenuGeometry};')(uiState,HUD_CONTROL_LAYOUT,EFFECT_TIMER_UNITS,collectionContents,configuredStatusEffects,formatSvgNumber,escapeHTML,localize,renderConfiguredStatusVisual,statusSelectionState);
              const panel=root.querySelector('.dio-hud-portrait-panel');panel.innerHTML=api.renderStatusControl(actor);
              window.fixture={root,panel,api,uiState};api.sync(root);
            }''', [code,scale,count,anchor])
            menu = page.locator('.dio-hud-status-menu')
            form = page.locator('[data-status-duration-form]')
            grid = page.locator('.dio-hud-status-grid')
            bounds = menu.bounding_box(); editor = form.bounding_box()
            print('geometry',width,height,scale,count,bounds,editor,flush=True)
            assert bounds['x']>=-0.5 and bounds['y']>=-0.5 and bounds['x']+bounds['width']<=width+.5 and bounds['y']+bounds['height']<=height+.5, bounds
            assert editor['y']+editor['height']<=bounds['y']+bounds['height']+.5, (editor,bounds)
            assert grid.bounding_box()['y']+grid.bounding_box()['height']<=editor['y']+.5
            if count > 12:
                assert grid.evaluate('(e)=>e.scrollHeight>e.clientHeight')
                grid.evaluate('(e)=>e.scrollTop=e.scrollHeight')
                page.locator('[data-status-id="s'+str(count-1)+'"]').click()
            value = form.locator('[name="duration-value"]')
            value.fill('2.5'); assert value.input_value()=='2.5'
            form.locator('select').select_option('seconds')
            assert form.locator('select').input_value()=='seconds'
            assert form.locator('button[type="submit"]').evaluate('(e)=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}')
            page.evaluate('fixture.api.sync(fixture.root)')
            assert menu.bounding_box() == bounds, 'Repeated geometry must not shift the popover'
            if count == 12:
                assert abs(bounds['x']-232)<.5 and abs(bounds['y']+bounds['height']-924)<.5, 'Ordinary corner anchor must stay intact'
            assert not errors, errors
            page.close()
        browser.close()
    print('PASS: status menu geometry and controls across four viewport/scale fixtures')


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--browser',default=shutil.which('chromium') or shutil.which('google-chrome'))
    args=parser.parse_args(); run(args.root.resolve(),args.browser)
