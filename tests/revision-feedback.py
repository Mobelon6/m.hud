"""Run from repository root with Playwright and optional CHROMIUM path."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
source=Path('scripts/roll-revision/runtime.js').read_text()
flash=source[source.index('export function createResultFlash'):source.index('export function createInspirationPicker')].replace('export function','function',1)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
    for visible in [True,True,False]:
        page=browser.new_page()
        page.on("pageerror",lambda e: print(e))
        page.set_content("""
          <article data-message-id="m"><button class="dice-roll">14</button></article>
          <aside data-message-id="m"><div class="midi-attack-roll"><div class="dice-total">14</div></div>
          <div class="midi-damage-roll"><div class="dice-total">10</div></div></aside>
          <article data-message-id="other"><button class="dice-roll">14</button></article>
          <div id="dio-combat-hud-root"><section class="dio-hud-portrait-panel">
          <div class="dio-hud-resource-bars"></div><svg class="dio-hud-corner-cones-front"></svg>
          <div class="dio-hud-stat-adjuster"></div></section></div>""")
        page.add_style_tag(path="styles/hud.css")
        page.add_script_tag(content=flash)
        page.evaluate("""visible=>{
          window.m={id:'m',rolls:[{}],isContentVisible:visible};
          window.f=createResultFlash(window);f.start(m);
          f.render(m,document.querySelector('aside'));
        }""",visible)
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
        counts="""()=>Array.from(document.querySelectorAll('button,.dice-total'),n=>n.getAnimations().length)"""
        expected=[int(visible),int(visible),0,0]
        assert page.evaluate(counts)==expected,(page.evaluate(counts),expected)
        page.evaluate("""()=>{const r=document.querySelector('article');r.innerHTML=r.innerHTML;f.render(m,r)}""")
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
        assert page.evaluate(counts)==expected,(page.evaluate(counts),expected)
        layers=page.evaluate("""()=>['resource-bars','corner-cones-front','stat-adjuster'].map(c=>
          Number(getComputedStyle(document.querySelector('.dio-hud-'+c)).zIndex))""")
        assert layers[0]<layers[1]<layers[2],layers
        page.wait_for_timeout(1000)
        page.evaluate("f.render(m,document.querySelector('article'))")
        page.wait_for_timeout(50)
        assert page.evaluate(counts)==[0]*4
        page.close()
    browser.close()
    print("PASS chat, popup, hidden, replacement, expiry, equipment layers",layers)
