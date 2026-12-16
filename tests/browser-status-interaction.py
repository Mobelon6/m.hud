"""Exercise actual status editor event handlers/markup with Chromium and synthetic native effects."""
import argparse
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright


def run(root, executable):
    main = (root / 'scripts/main.js').read_text(encoding='utf-8')
    hud = (root / 'scripts/main-hud/index.js').read_text(encoding='utf-8')
    names = ['statusMenuAnchorPoint', 'renderStatusControl', 'syncStatusMenuGeometry', 'setSelectedStatusWithDuration']
    code = '\n'.join(re.search(r'^(?:async )?function ' + name + r'\(.*?\n}', main, re.M | re.S)[0] for name in names)
    helpers = ['statusEditorMatchesContext', 'currentStatusMenuContext', 'captureStatusMenuInteraction',
               'restoreStatusMenuInteraction', 'currentStatusDurationForm', 'submitStatusDuration', 'updateStatusDurationDraft']
    code += '\n' + '\n'.join(re.search(r'^  (?:async )?function ' + name + r'\(.*?\n  }', hud, re.M | re.S)[0] for name in helpers)
    click = re.search(r'root\.addEventListener\("click", async event => \{\n      if \(!uiState.actor\) return;.*?\n      const statusOption = .*?\n      }\n  \n      const effectButton', hud, re.S)[0]
    branch = click[click.index('      const statusOption ='):click.rindex('\n      const effectButton')]
    render_guard = re.search(r'    if \(uiState.statusDurationEditor && !statusEditorMatchesContext.*?\n', hud)[0]
    css = (root / 'styles/hud.css').read_text(encoding='utf-8')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=executable, args=['--no-sandbox', '--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width': 1024, 'height': 768})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_content('<div id="dio-combat-hud-root" data-theme="dark"></div>')
        page.add_style_tag(content=css)
        page.evaluate(r'''([code,branch,guard]) => {
          const root=document.querySelector('#dio-combat-hud-root');root.style.left='12px';root.style.bottom='16px';root.style.setProperty('--dio-hud-scale',1);
          const actorA={id:'a'},actorB={id:'b'}, tokenA={id:'ta'},tokenB={id:'tb'};
          const uiState={actor:actorA,token:tokenA,multiFocusTokenId:null,statusMenu:true,statusMenuAnchor:{x:220,y:115},statusDurationEditor:null,statusDurationValue:'1',statusDurationUnit:'rounds'};
          const statusMenuContexts=new WeakMap(), HUD_CONTROL_LAYOUT={status:{x:220,y:18}}, EFFECT_TIMER_UNITS={rounds:{label:'Rounds'},seconds:{label:'Seconds'}};
          const collectionContents=x=>x,configuredStatusEffects=()=>Array.from({length:84},(_,i)=>({id:'s'+i,label:'Status '+i})),formatSvgNumber=n=>String(n),escapeHTML=s=>String(s),localize=s=>s.split('.').at(-1);
          const renderConfiguredStatusVisual=()=>'<i>●</i>', statusSelectionState=()=>({all:false,partial:false});
          const calls=[],writes=[],notices=[],effectMap=new Map();let allowed=true,queued=false;
          const MODULE_ID='test',ui={notifications:{error:message=>notices.push(message)}};
          const hudEffectPermission=()=>allowed, normalizedEffectTimerUnit=x=>x, uniqueStatusTargets=actor=>[{actor}],hudTargetCanExecute=()=>true;
          const runConfiguredStatusAction=(actor,statusId,apply,targets)=>new Promise((resolve,reject)=>{calls.push({actor,statusId,targets,resolve,reject});});
          const actorConfiguredStatusEffect=(actor,statusId)=>{const key=actor.id+statusId;if(!effectMap.has(key))effectMap.set(key,{isOwner:true,actor,statusId});return effectMap.get(key);};
          const effectIsCurrentDocument=()=>true,effectActor=e=>e.actor,setEffectTimer=async(e,amount,unit,validate)=>{if(validate())writes.push([e.actor.id,e.statusId,amount,unit]);};
          const setSelectedStatus=async()=>{};
          function scheduleRender(){if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;api.render();});}}
          const env={root,uiState,statusMenuContexts,HUD_CONTROL_LAYOUT,EFFECT_TIMER_UNITS,collectionContents,configuredStatusEffects,formatSvgNumber,escapeHTML,localize,renderConfiguredStatusVisual,statusSelectionState,MODULE_ID,ui,hudEffectPermission,normalizedEffectTimerUnit,uniqueStatusTargets,hudTargetCanExecute,runConfiguredStatusAction,actorConfiguredStatusEffect,effectIsCurrentDocument,effectActor,setEffectTimer,setSelectedStatus,scheduleRender};
          const api=new Function(...Object.keys(env),code+'\nfunction render(){'+guard+'const snapshot=captureStatusMenuInteraction(root);root.innerHTML=`<div class="dio-hud-layout"><div class="dio-hud-portrait-panel">${renderStatusControl(uiState.actor)}</div></div>`;syncStatusMenuGeometry(root);restoreStatusMenuInteraction(root,snapshot);}\nasync function click(event){const actor=uiState.actor;'+branch+'}\nreturn {render,click,submitStatusDuration,updateStatusDurationDraft};')(...Object.values(env));
          root.addEventListener('submit',api.submitStatusDuration);root.addEventListener('input',api.updateStatusDurationDraft);root.addEventListener('click',api.click);
          window.fixture={uiState,api,calls,writes,notices,actorA,actorB,tokenA,tokenB,setAllowed:v=>allowed=v};api.render();
        }''', [code,branch,render_guard])
        def open_editor(status):
            page.locator(f'[data-status-id="{status}"].dio-hud-status-option').click(modifiers=['Shift'])
            page.wait_for_function('(status)=>document.querySelector("[data-status-duration-form]")?.dataset.statusId===status', arg=status)
        def render():
            page.evaluate('fixture.api.render()')
        form = page.locator('[data-status-duration-form]')
        value = form.locator('[name="duration-value"]')
        unit = form.locator('[name="duration-unit"]')
        submit = form.locator('button[type="submit"]')
        grid = page.locator('.dio-hud-status-grid')
        grid.evaluate('(e)=>e.scrollTop=180')
        open_editor('s36')
        before = grid.evaluate('(e)=>e.scrollTop')
        assert before > 0
        value.fill('')
        render()
        assert value.input_value() == '' and value.evaluate('(e)=>e===document.activeElement')
        assert grid.evaluate('(e)=>e.scrollTop') == before
        value.fill('2.5');unit.focus();unit.select_option('seconds')
        render()
        assert value.input_value() == '2.5' and unit.input_value() == 'seconds'
        assert unit.evaluate('(e)=>e===document.activeElement')
        submit.click()
        assert page.evaluate('fixture.calls.length') == 1 and submit.is_disabled() and value.is_disabled() and unit.is_disabled()
        render()
        assert submit.is_disabled() and form.locator('[data-command="close-status-duration"]').is_enabled()
        form.evaluate('(e)=>e.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}))')
        assert page.evaluate('fixture.calls.length') == 1
        # Open another editor while the prior native write is in flight.
        open_editor('s37')
        assert submit.is_enabled()
        value.fill('7');unit.select_option('rounds')
        page.evaluate('fixture.calls[0].resolve()')
        page.wait_for_function('fixture.writes.length===1')
        page.wait_for_timeout(80)
        assert form.get_attribute('data-status-id') == 's37' and value.input_value() == '7' and unit.input_value() == 'rounds'
        assert page.evaluate('fixture.writes') == [['a','s36',2.5,'seconds']]
        # Permission revocation prevents starting another command.
        page.evaluate('fixture.setAllowed(false)')
        submit.click()
        assert page.evaluate('fixture.calls.length') == 1 and submit.is_enabled()
        page.evaluate('fixture.setAllowed(true)')
        submit.click()
        assert page.evaluate('fixture.calls.length') == 2
        # Switch to a distinct Actor while a native command is pending.
        page.evaluate('Object.assign(fixture.uiState,{actor:fixture.actorB,token:fixture.tokenB});fixture.api.render()')
        assert form.count() == 0
        open_editor('s37')
        value.fill('9');unit.select_option('seconds')
        page.evaluate('fixture.calls[1].resolve()')
        page.wait_for_function('fixture.writes.length===2')
        page.wait_for_timeout(80)
        assert value.input_value() == '9' and unit.input_value() == 'seconds' and submit.is_enabled()
        assert page.evaluate('fixture.writes[1]') == ['a','s37',7,'rounds']
        # Failure releases the editor without losing the draft.
        submit.click()
        page.evaluate('fixture.calls[2].reject(Error("synthetic veto"))')
        page.wait_for_function('fixture.notices.length===1 && !document.querySelector(".dio-hud-status-duration-apply").disabled')
        assert value.input_value() == '9' and form.count() == 1
        value.fill('0.001')
        form.evaluate('(e)=>e.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}))')
        assert page.evaluate('fixture.calls.length') == 3
        value.fill('3');submit.click()
        page.evaluate('fixture.calls[3].resolve()')
        page.wait_for_function('!document.querySelector("[data-status-duration-form]")')
        assert page.evaluate('fixture.writes[2]') == ['b','s37',3,'seconds']
        assert not errors, errors
        browser.close()
    print('PASS: real status form events, scroll/focus, duplicate submit, stale completion, permission, failure and retry')


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--browser',default=shutil.which('chromium') or shutil.which('google-chrome'))
    args=parser.parse_args();run(args.root.resolve(),args.browser)
