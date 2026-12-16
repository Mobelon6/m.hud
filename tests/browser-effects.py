"""Chromium audit of actual Main HUD effect markup, geometry and gesture branches."""
import argparse
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright


def run(root, executable):
    main = (root / 'scripts/main.js').read_text(encoding='utf-8')
    hud = (root / 'scripts/main-hud/index.js').read_text(encoding='utf-8')
    names = ['effectGroupKey', 'effectAnchorSpec', 'effectPyramidOptions', 'effectPyramidRows',
             'effectPyramidPosition', 'effectTrackPosition', 'renderEffectVisual', 'renderEffectGroup',
             'renderEffects', 'syncEffectGeometry', 'nativeEffectDurationInfo', 'effectHasAdjustableDuration',
             'normalizedTimedEffectShiftRightClickMode', 'canHudEffectDurationChange', 'adjustEffectDuration']
    code = '\n'.join(re.search(r'^(?:async )?function ' + n + r'\(.*?\n}', main, re.M | re.S)[0] for n in names)
    start = '      const effectButton = event.target.closest?.(".dio-hud-effect-icon[data-effect-id]");'
    right = hud[hud.index(start):hud.index('      const statusOption =', hud.index(start))]
    left_start = hud.index(start, hud.index(start) + len(start))
    left = hud[left_start:hud.index('      const multiPortraitSegment =', left_start)]
    css = (root / 'styles/hud.css').read_text(encoding='utf-8')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=executable, args=['--no-sandbox', '--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width': 1024, 'height': 768})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_content('<div id="dio-combat-hud-root" data-theme="dark"></div>')
        page.add_style_tag(content=css)
        page.evaluate(r'''([code,left,right])=>{
          const root=document.querySelector('#dio-combat-hud-root');root.style.left='12px';root.style.bottom='16px';
          const actor={id:'a'},uiState={actor},calls=[],pending=[],effects=new Map(),hudEffectDurationTasks=new Map();
          let mode='decrease',allowed={duration:true,remove:true,apply:true},hold=false;
          const WORLD_LAYOUT_DEFAULTS={effectSize:18,effectGap:2},EFFECT_TIMER_UNITS={rounds:{}},TIMED_EFFECT_SHIFT_RMB_SETTING='shift';
          const TIMED_EFFECT_SHIFT_RMB_CHOICES=['none','decrease','delete'];
          const MODULE_ID='test',ui={notifications:{error:m=>calls.push(['error',m])}},localize=x=>x,escapeHTML=x=>String(x);
          const moduleSetting=()=>mode,refreshNativeEffectDuration=e=>e?.duration,normalizedEffectTimerUnit=x=>x;
          const isPersistentItemEffect=e=>e?.parent?.documentName==='Item',isItemEnchantmentEffect=()=>false;
          const effectDocumentFromActor=(a,id,uuid)=>a===actor?effects.get(uuid):null;
          const effectActor=e=>e?.actor,effectIsCurrentDocument=e=>effects.get(e?.uuid)===e;
          const canHudEffectAction=(a,e,k)=>a===actor&&effectIsCurrentDocument(e)&&allowed[k];
          const effectIsConcentrationLifecycle=e=>e?.concentration,scheduleRender=()=>{};
          const expireEffectFromHud=async e=>{calls.push(['remove',e.uuid]);effects.delete(e.uuid);return true;};
          const endConcentrationFromHud=async(a,e)=>{calls.push(['concentration',e.uuid]);return true;};
          const togglePassiveEffectFromHud=async e=>{calls.push(['passive',e.uuid]);return true;};
          const writeNativeEffectDuration=async(e,n,u,o)=>{calls.push(['duration',e.uuid,n]);if(hold)await new Promise(r=>pending.push(r));e.duration.remaining=n;return true;};
          function setup(count=5,size=18,gap=2){effects.clear();const groups={};for(const group of ['temporary','item','feature']){
            groups[group]=Array.from({length:count},(_,i)=>{const uuid=group+i, item=group==='item',e={uuid,id:'e'+i,actor,parent:{documentName:item?'Item':'Actor'},disabled:item&&i===1,concentration:group==='temporary'&&i===1,duration:group==='temporary'?{value:3,remaining:3,units:'rounds'}:null};effects.set(uuid,e);return {id:e.id,effectId:e.id,effectUuid:uuid,name:uuid,type:'effect',group,disabled:e.disabled,visual:{kind:'icon',value:'test-icon'}};});}
            root.innerHTML='<div class="dio-hud-layout"><section class="dio-hud-portrait-panel">'+api.renderEffects(groups,{effectSize:size,effectGap:gap})+'</section></div>';api.syncEffectGeometry(root);
          }
          const api=eval(code+'\n({renderEffects,syncEffectGeometry,adjustEffectDuration})');
          root.addEventListener('contextmenu',eval('(async event=>{'+right+'})'));
          root.addEventListener('click',eval('(async event=>{'+left+'})'));
          window.fixture={setup,calls,pending,effects,setMode:v=>mode=v,setAllowed:(k,v)=>allowed[k]=v,setHold:v=>hold=v};setup();
        }''', [code,left,right])
        def button(uuid):
            return page.locator(f'[data-effect-uuid="{uuid}"]')
        def gesture(uuid, mouse='right', shift=False):
            button(uuid).click(button=mouse, modifiers=['Shift'] if shift else [])
        def expect(expected):
            page.wait_for_function('n=>fixture.calls.length===n', arg=len(expected))
            assert page.evaluate('fixture.calls') == expected
            page.evaluate('fixture.calls.length=0')
        for width,height,scale in [(1024,768,1),(800,600,1.25),(640,480,.85)]:
            page.set_viewport_size({'width':width,'height':height})
            page.evaluate('(s)=>document.querySelector("#dio-combat-hud-root").style.setProperty("--dio-hud-scale",s)',str(scale))
            hits=page.locator('.dio-hud-effect-icon').evaluate_all('es=>es.every(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest(".dio-hud-effect-icon")===e;})')
            assert hits, (width,height,scale)
        gesture('temporary0','left');expect([['duration','temporary0',4]])
        gesture('temporary0',shift=True);expect([['duration','temporary0',3]])
        page.evaluate('fixture.setMode("none")');gesture('temporary0',shift=True);expect([])
        page.evaluate('fixture.setMode("delete")');gesture('temporary0');expect([['duration','temporary0',2]])
        gesture('temporary0',shift=True);expect([['remove','temporary0']])
        gesture('temporary1',shift=True);expect([['concentration','temporary1']])
        gesture('item0');expect([['passive','item0']])
        page.evaluate('fixture.setAllowed("apply",false)');gesture('item1');expect([])
        page.evaluate('fixture.setAllowed("apply",true)');gesture('item1');expect([['passive','item1']])
        page.evaluate('fixture.setAllowed("duration",false)');gesture('temporary2','left');expect([])
        page.evaluate('fixture.setAllowed("duration",true);fixture.setAllowed("remove",false)');gesture('temporary2',shift=True);expect([])
        page.evaluate('fixture.setAllowed("remove",true);fixture.setHold(true)')
        gesture('temporary2','left');gesture('temporary2','left');gesture('temporary2')
        assert page.evaluate('fixture.calls') == [['duration','temporary2',4]]
        for n in [2,3]:
            page.evaluate('fixture.pending.shift()()');page.wait_for_function('n=>fixture.calls.length===n',arg=n)
        page.evaluate('fixture.pending.shift()()');page.wait_for_function('fixture.effects.get("temporary2").duration.remaining===4')
        expect([['duration','temporary2',4],['duration','temporary2',5],['duration','temporary2',4]])
        page.evaluate('fixture.setHold(false);fixture.setup(40)')
        overflow=page.locator('.dio-hud-effect-icon').evaluate_all('es=>es.filter(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest(".dio-hud-effect-icon")!==e;}).map(e=>e.dataset.effectUuid)')
        assert not errors, errors
        print(f'PASS: ordinary effect hit-test at 3 viewport scales, native gesture branches, permissions and relative queue; overflow audit: {len(overflow)}/120 centers inaccessible')
        if overflow: print('OPEN overflow defect:', ', '.join(overflow))
        browser.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--browser',default=shutil.which('chromium') or shutil.which('google-chrome'))
    args=parser.parse_args();run(args.root.resolve(),args.browser)
