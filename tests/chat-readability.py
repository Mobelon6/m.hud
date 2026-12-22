"""Simulate D&D and core headers in both Foundry themes."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--no-sandbox"])
    page=browser.new_page()
    page.set_content("""<style>.theme-light{background:#eee}.theme-dark{background:#161720}
    .message-sender .title{color:#777;text-shadow:1px 2px 3px red}</style>
    <article class="chat-message"><header class="message-header">
    <span class="message-sender" style="background:#bab877"><span class="name-stacked">
    <span class="title">Кансвиль</span></span></span>
    <span class="message-sender" style="background:#373546">Токк</span>
    <span class="message-sender" style="background:rgba(127,127,127,0.2)">Mix</span>
    <span class="message-sender">Plain</span><time>12:01</time></header></article>""")
    page.add_style_tag(path="styles/hud.css")
    for f in ["scripts/chat-contrast.js","scripts/main-hud/change-labels.js"]:
        page.add_script_tag(content=Path(f).read_text().replace("export ",""))
    page.evaluate("window.Hooks={on:(k,f)=>Hooks[k]=f};installChatContrast()")
    for theme in ["theme-light","theme-dark"]:
        page.evaluate("t=>document.body.className=t",theme)
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        assert page.locator("[data-dio-sender-ink]").evaluate_all("(a)=>a.map(n=>getComputedStyle(n).color)")==[
            "rgb(0, 0, 0)","rgb(255, 255, 255)","rgb(0, 0, 0)" if theme=="theme-light" else "rgb(255, 255, 255)"]
        assert page.locator(".title").evaluate("n=>getComputedStyle(n).textShadow")=="none"
        assert not page.locator("time[data-dio-sender-ink]").count()
    assert page.evaluate("""async()=>{
      const changes=[{key:'system.attributes.ac.bonus',value:1},{key:'custom.<key>',value:0}];
      const effect={system:{changes},async getSheetChangeContext(c){
        if(c===changes[0])return {name:'Бонус КБ',value:1};
        throw Error('unsupported')
      }};
      return changeSummary(effect,c=>c??[],s=>s.replaceAll('<','&lt;').replaceAll('>','&gt;'))
    }""")=="Бонус КБ: 1<br>custom.&lt;key&gt;: 0"
    browser.close()
    print("PASS theme change, stacked and plain headers, opacity, localized effect and isolated fallback")
