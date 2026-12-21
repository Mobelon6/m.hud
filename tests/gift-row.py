"""Chromium check for a GM-only inspiration offer in narrow chat."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
base=Path("scripts/roll-revision")
source=(base/"candidates.js").read_text().replace("export function","function")
source+=(base/"gifts.js").read_text().split("\n",1)[1].replace("export function","function")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":300,"height":135})
    page.set_content("""<style>body{background:#121216;color:#eee}article{width:242px;background:#282831;padding:8px}header{font-weight:bold}p{text-align:center;border:1px solid #676767;margin:5px 0;padding:4px}</style>
    <article data-message-id="msg"><header>Кансвиль</header><div class="message-content"><p>1</p></div></article>""")
    page.add_style_tag(path="styles/hud.css")
    page.add_script_tag(content=source)
    page.evaluate("""()=>{
      const user={isGM:true,active:true,id:"gm"},sender={id:"player",active:true},users=new Map([[sender.id,sender]]);
      users.activeGM=user;
      const m={id:"msg",type:"check",timestamp:1,isContentVisible:true,whisper:[],rolls:[{}],speakerActor:{uuid:"Actor.a",name:"Кансвиль"}};
      const donor={name:"Токк Граазуб",uuid:"Actor.b",img:"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><rect width='100%' height='100%' fill='sienna'/></svg>",testUserPermission:()=>true};
      const host={document,ui:{notifications:{info(){}}},CONFIG:{queries:{}},game:{users,user,messages:new Map([[m.id,m]]),system:{version:"6.1.2"}},
        fromUuidSync:()=>donor,foundry:{dice:{Roll:class {async evaluate(){return {total:19}}}}}};
      const service={prepareGift:()=>({target:m.speakerActor,current:()=>true,approve:async()=>({state:"completed"})})};
      window.gifts=createGifts(host,{service,supported:()=>true,readCounter:()=>({canSpend:true,value:1}),canWriteActor:()=>true,tr:k=>k,revision:{needsDie:()=>true}});
      window.req=host.CONFIG.queries["dio-combat-hud.giftD20"]({id:m.id,donor:donor.uuid,stamp:1},{user:sender});
      window.redraw=()=>gifts.render(m,document.querySelector("article"));
    }""")
    page.evaluate("redraw()")
    row=page.locator(".dio-inspiration-offer")
    assert row.count()==1 and row.locator("strong").inner_text()=="19"
    assert row.evaluate("el=>el.scrollWidth<=el.clientWidth && el.offsetHeight<44")
    if os.getenv("PREVIEW"):page.screenshot(path=os.environ["PREVIEW"])
    row.locator("button").first.click(timeout=2000)
    assert page.evaluate("req")=="completed" and row.count()==0
    browser.close()
    print("PASS GM offer fits, survives redraw, approved and removed")
