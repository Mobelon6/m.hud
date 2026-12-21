"""Playwright interaction test with the real picker, using a local candidate stub."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
source=Path('scripts/roll-revision/runtime.js').read_text()
picker=source[source.index('export function createInspirationPicker'):].replace('export function','function',1)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
    page=browser.new_page()
    page.set_content("""
    <button id="activate">Inspiration</button>
    <article data-message-id="old"><button class="dice-roll">14</button></article>
    <article data-message-id="wrong"><button class="dice-roll">4</button></article>
    <article data-message-id="multi"><div class="midi-attack-roll"><div class="dice-total">19</div></div>
      <div class="midi-damage-roll"><div class="dice-total">6</div></div></article>""")
    page.add_style_tag(path="styles/hud.css")
    page.add_script_tag(content=picker)
    page.evaluate("""()=>{
      window.draws=[];window.defaultClicks=0;
      const actor={id:"hero"};
      window.p=createInspirationPicker(window,{pick:(a,id)=>a===actor&&id!=="wrong"?{messageId:id}:null},()=> "Выберите бросок в чате · Esc — отмена");
      activate.onclick=async e=>{const h=await p.choose(actor,e);if(h)draws.push(h.messageId)};
      document.querySelectorAll('article').forEach(el=>el.onclick=()=>defaultClicks++);
    }""")
    cursor='.dio-inspiration-cursor'
    pick='.dio-inspiration-target'
    page.click('#activate')
    assert page.is_visible(cursor)
    page.hover('[data-message-id=wrong] button')
    assert not page.query_selector(pick)
    page.click('[data-message-id=wrong] button')
    assert page.is_visible(cursor) and not page.evaluate('defaultClicks')
    page.hover('[data-message-id=old] button')
    assert page.is_visible(pick)
    page.click(pick)
    assert page.evaluate('draws')==['old'] and not page.query_selector(cursor)
    for action in ['escape','repeat','right','close']:
        page.click('#activate')
        page.hover('[data-message-id=old] button')
        if action=='escape':page.keyboard.press('Escape')
        elif action=='repeat':page.click('#activate')
        elif action=='right':page.click(pick,button='right')
        else:page.evaluate('p.cancel()')
        assert not page.query_selector(cursor) and not page.query_selector(pick)
    page.click('#activate')
    page.hover('.midi-damage-roll')
    assert not page.query_selector(pick)
    page.click('.midi-attack-roll .dice-total')
    assert page.evaluate("draws")==['old','multi'] and not page.evaluate('defaultClicks')
    page.click('[data-message-id=old] button')
    assert page.evaluate('defaultClicks')==1
    browser.close()
    print("PASS old card, actor, hover, attack only, cancellation, cleanup")
