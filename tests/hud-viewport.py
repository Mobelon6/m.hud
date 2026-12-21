"""Optional Chromium check. Run from repository root with Playwright installed."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

source = Path('scripts/main-hud/index.js').read_text()
anchor = source[source.index('function createViewportAnchor'):source.index('// Main Combat')]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--no-sandbox'])
    for width, height, scale in [(1366,768,0.8),(1920,1080,1),(2560,1440,1.25)]:
        page = browser.new_page(viewport=dict(width=width,height=height))
        page.set_content("""<style>body{margin:0}#interface{position:fixed;inset:0}
        #hud{position:fixed;width:360px;height:180px;transform-origin:bottom left}</style>
        <div id="interface"></div><div id="hud"></div>""")
        page.add_script_tag(content=anchor)
        page.evaluate("""s=>{
          window.a=createViewportAnchor(()=>{window.moves++}); window.moves=0;
          hud.style.transform='scale('+s+')';a.update(hud,20*s,10*s)
        }""",scale)
        def check(x=0,y=0):
            page.wait_for_function("""([x,y])=>{const b=hud.getBoundingClientRect();
              return Math.abs(b.left-x)<0.1 && Math.abs(innerHeight-b.bottom-y)<0.1}""",
              arg=[x+20*scale,y+10*scale], timeout=2000)
        check()
        page.evaluate("""()=>{document.body.insertAdjacentHTML('beforeend',
          '<div id="camera-views" style="position:fixed;left:0;top:0;width:240px;height:100vh"></div>')}""")
        check(240)
        page.evaluate("document.getElementById('interface').style.left='240px'")
        page.wait_for_timeout(70)
        check(240)
        page.evaluate("""()=>{document.getElementById('camera-views').remove();
          document.getElementById('interface').style.left='15vw'}""")
        check(width*.15)
        page.set_viewport_size(dict(width=width-200,height=height))
        check((width-200)*.15)
        page.evaluate("document.getElementById('interface').style.inset='0 0 135px'")
        check(0,135)
        page.evaluate("document.getElementById('interface').style.inset='0'")
        check()
        page.evaluate("a.clear();document.getElementById('interface').style.left='100px'")
        page.wait_for_timeout(80)
        check()
        print('PASS',width,height,scale,page.evaluate('moves'))
        page.close()
    browser.close()
