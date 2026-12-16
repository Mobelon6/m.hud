"""Real DOM and CSS, synthetic Actor/chat/scene. Run against an extracted module."""
import argparse
import json
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright


def run(root, browser):
    def source(name):
        return (root / 'scripts' / name).read_text(encoding='utf-8')
    main, hud, carousel = map(source, ['main.js','main-hud/index.js','combat-carousel/index.js'])
    def funcs(src, *names):
        return '\n'.join(re.search(r'^( *)' + r'(?:async )?function ' + name + r'\(.*?\n\1}',src,re.M|re.S)[0] for name in names)
    code = funcs(main,'renderImageButton','renderCustomDnd5eInspiration','useCustomDnd5eInspiration')
    code += funcs(hud,'renderResources','showControlTooltip','positionControlTooltip','controlTooltipLayer')
    code += funcs(carousel,'cardScrollTargets','scrollOnePortrait','carouselWheelDirection','onCarouselGapWheel')
    hands=hud[hud.index('<button class="dio-hud-hand dio-hud-main-hand'):hud.index('<button class="dio-hud-equipment-trigger')]
    commands=next(line for line in hud.splitlines() if 'command === "execute"' in line)
    commands+=hud[hud.index('if (command === "use-hand")'):hud.index('      } catch',hud.index('if (command === "use-hand")'))]
    commands+=hud[hud.index('if (command === "use-inspiration")'):hud.index('if (command === "adjust-inspiration")')]
    # Use the same synthetic Roll/term serializers as the service regression.
    fixture=Path(__file__).with_name('d20-revision-service.cjs').read_text(encoding='utf-8')
    dice=fixture[fixture.index('const clone='):fixture.index('class Node{')]
    message=fixture[fixture.index('const original='):fixture.index('let tail=')]
    locale=json.loads((root/'lang/ru.json').read_text(encoding='utf-8'))
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=browser,args=['--no-sandbox','--disable-dev-shm-usage'])
        page=b.new_page(viewport={'width':1366,'height':768})
        page.set_default_timeout(3500)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        def serve(route):
            path=route.request.url.split('hud.test/')[-1]
            if path.startswith('scripts/') and '..' not in path:
                route.fulfill(body=source(path[8:]),content_type='text/javascript')
            else:
                route.fulfill(body='<body style="margin:0"><canvas id="board" width="1366" height="768"></canvas></body>',content_type='text/html')
        page.route('**/*',serve)
        page.goto('https://hud.test/')
        page.add_style_tag(path=str(root/'styles/hud.css'))
        page.evaluate('''async ([code,hands,commands,dice,message,locale])=>{
          const {createConfirmation}=await import("/scripts/roll-revision/confirmation.js");
          const {createWorldRollRevision}=await import("/scripts/roll-revision/runtime.js");
          const {createTargetingSubsystem}=await import("/scripts/targeting/index.js");
          const {layoutInfoCards}=await import("/scripts/info-cards/layout.js");
          const uiState={},calls=[],actor={id:"a",uuid:"Actor.a",testUserPermission:()=>true,
            async setFlag(ns,k,v){charge=v;return this;}},user={id:"p",isGM:false,targets:new Set()};
          let charge=2,updates=0,afterUpdate=null,rollRevisionAcceptance=null,scrollLeft=0;
          locale.DND5E={Advantage:'Advantage',Disadvantage:'Disadvantage'};
          const localize=k=>k.split(".").reduce((o,k)=>o?.[k],locale)??k;
          const game=window.game={user,system:{id:"dnd5e",version:"6.0.5"},release:{generation:14},
            modules:new Map(),i18n:{localize,format:localize}};
          const ui=window.ui={controls:{control:{name:"tokens"},tool:{name:"target"}},notifications:{warn:m=>calls.push(m)}};
          const scene={id:"s",tokens:new Map()},tokens=["a","b"].map((id,i)=>({id,isVisible:true,actor,
            center:{x:120+i*90,y:255},document:{id,parent:scene},bounds:{contains:(x,y)=>Math.abs(x-120-i*90)<24&&Math.abs(y-255)<24}}));
          for(const t of tokens){t.document.object=t;scene.tokens.set(t.id,t.document);}
          window.canvas={scene,canvasCoordinatesFromClient:p=>p,tokens:{placeables:tokens,activate(){},setTargets(ids){
            user.targets=new Set(tokens.filter(t=>ids.has(t.id)));}}};
          const targeting=createTargetingSubsystem();targeting.begin({maxTargets:2});
          document.addEventListener("pointerdown",targeting.onPointerDown);
          document.addEventListener("pointerup",targeting.onPointerUp);
          const readCounter=()=>({value:charge,key:"i",property:"counters.i.value",canSpend:true,canEdit:true});
          const extra=[15,14],host={document,game,ui,console};
          const api=eval(dice+message+`
            original.terms[0].results[0].result=10;original.total=14;
            game.messages=messages;
            Roll.prototype.evaluate=async function(){const result=extra.shift();return {total:result,
              terms:[{faces:20,number:1,modifiers:[],results:[{result,active:true}]}]};};
            host.foundry={dice:{Roll,terms:{Die,NumericTerm,RollTerm,OperatorTerm}}};
            host.CONFIG={Dice:{D20Roll,D20Die}};
            const worldRollRevision=createWorldRollRevision(host,{queueActor:(_a,f)=>f(),readCounter,canWriteActor:()=>true,enabled:()=>true});
            ({worldRollRevision,message})
          `);
          const {worldRollRevision,message:card}=api;
          const selectedResource=()=>({key:"charge",name:"Канал",type:"item",itemId:"i",value:1,max:2});
          const mainItem={name:"Меч",id:"s"},offItem={name:"Щит",id:"t"},offBlocked=false;
          const useHandSlot=(a,h)=>calls.push(h),useResourceItem=(a,r)=>calls.push(r.key),executeEntry=(a,k)=>calls.push(k);
          const linkedResourceKey=()=>"",entryChargeCount=()=>0,itemKey=id=>id,chargeEditSpec=()=>true;
          const escapeHTML=String,moduleSetting=(k,v)=>v,customDnd5eInspirationCounter=readCounter,scheduleRender=()=>{},resourceActorCanWrite=()=>true;
          const CONTROL_TOOLTIP_ID="dio-combat-hud-control-tooltip",ROOT_ID="dio-combat-carousel-root",INSPIRATION_COUNTER_MAX=5;
          const root=document.createElement("div");root.id="dio-combat-hud-root";root.dataset.theme="dark";
          root.style.cssText="bottom:16px;left:16px";document.body.append(root);
          const view=eval(code+';({renderImageButton,renderResources,renderCustomDnd5eInspiration,showControlTooltip,onCarouselGapWheel,useCustomDnd5eInspiration})');
          root.innerHTML='<div class="dio-hud-layout"><section class="dio-hud-portrait-panel">'+eval("`"+hands+"`")+
            view.renderCustomDnd5eInspiration(actor)+'</section><div style="position:absolute;left:400px;bottom:40px;pointer-events:auto">'+
            view.renderResources(actor,{resources:["charge"]})+view.renderImageButton({entry:{name:"Рывок",itemId:"dash",kind:"action",img:""},type:"action",index:0})+'</div></div>';
          root.addEventListener("click",eval('(async event=>{const {useCustomDnd5eInspiration}=view;const button=event.target.closest("button"),command=button?.dataset.command;'+commands+'})'));
          const inspire=root.querySelector('[data-command="use-inspiration"]');
          inspire.onmouseenter=()=>view.showControlTooltip(root,inspire);
          const chat=document.createElement("div");chat.style.cssText="position:fixed;right:5px;top:270px;width:280px";
          chat.className="chat-message";chat.dataset.messageId=card.id;
          document.body.append(chat);
          card.isRoll=false;card.type="save";card.flavor=null;
          const compact='<section class="icon-row" style="display:flex"><i style="width:24px"></i>'+
            '<button type="button" class="dice-roll" popovertarget="info" style="flex:1;height:31px">'+
            '<span class="icons"></span><span class="result"><strong class="total">14</strong></span></button>'+
            '<div id="info" class="roll-breakdown" popover><section class="tooltip-part"><div class="dice">'+
            '<ol class="dice-rolls"><li class="roll die d20">10</li></ol></div></section><section>+4</section></div></section>';
          chat.innerHTML='<div class="message-content"></div>';
          game.messages.delete(card.id);
          worldRollRevision.renderChat(card,chat);
          game.messages.set(card.id,card);
          chat.firstChild.innerHTML=compact;
          afterUpdate=()=>worldRollRevision.renderChat(card,chat);afterUpdate();afterUpdate();
          const monk=document.createElement("div");
          monk.className="monks-tokenbar savingthrow";
          monk.innerHTML='<div class="token-roll-container"><div class="roll-controls">'+
            '<div class="dice-total" style="display:flex;width:80px;font:18px Arial"><div class="dice-result"><span>22</span></div>'+
            '<a class="result-passed gm-only">✓</a><a class="result-failed gm-only">×</a></div></div></div>';
          chat.append(monk);
          const strip=document.createElement("div");strip.id=ROOT_ID;document.body.append(strip);
          strip.innerHTML='<div class="dio-combat-carousel-panel"><div class="dio-combat-carousel-viewport"><div class="dio-combat-carousel-strip">'+
            '<div class="dio-combat-carousel-card" style="height:84px"></div>'.repeat(10)+'</div></div></div>';
          document.addEventListener("wheel",view.onCarouselGapWheel,{capture:true,passive:false});
          const entries=Array.from({length:6},(_,i)=>{
            const x=600+(i%3)*70,y=330+(i%2)*64;
            const node=document.createElement("div");node.className="dio-alt-token-card";node.innerHTML='<strong>Страж</strong><br>18 / 25';
            document.body.append(node);
            return {id:String(i),center:{x,y},tokenRect:{top:y-20,bottom:y+20,left:x-20,right:x+20},width:node.offsetWidth,height:node.offsetHeight,node};
          });
          const options={viewport:{left:12,right:1354,top:12,bottom:756},multiple:true,obstacles:entries.map(e=>({id:e.id,rect:e.tokenRect}))};
          const placed=layoutInfoCards(entries,options);
          for(const p of placed)Object.assign(p.item.node.style,{left:p.rect.left+"px",top:p.rect.top+"px"});
          const gm={id:"g",active:true,isGM:true},users=new Map([[gm.id,gm],[user.id,user]]);
          user.active=true;card.author=user;
          const gmHost={...host,CONFIG:{queries:{}},game:{...game,user:gm,users}};
          const tr=k=>localize("DIOHUD.RollRevision."+k);
          const confirm=createConfirmation({host:gmHost,enabled:()=>true,mode:()=>"automatic",tr,report:console.error});
          card.setFlag=async (ns,k,v)=>{
            card.flags={[ns]:{confirmed:{[k.split(".")[1]]:v}}};
            return card;
          };
          const start=()=>{
            window.answer=null;
            gmHost.CONFIG.queries["dio-combat-hud.confirmRoll"]({
              id:card.id,stage:"save",rows:[{name:"A",total:10,pool:{mode:"normal",selected:0,values:[10,15]}},{name:"B",total:14}]
            },{user}).then(r=>window.answer=r);
          };
          const after=policy=>{
            game.settings={get:(_ns,k)=>k==="rollAfterConfirmation"?policy:"automatic"};
            worldRollRevision.renderChat(card,chat);
          };
          window.fixture={calls,start,after,read:()=>[charge,updates,card.rolls[0].total,game.messages.size],targets:()=>[...user.targets].map(t=>t.id)};
        }''',[code,hands,commands,dice,message,locale])
        cards=page.locator('.dio-alt-token-card')
        assert cards.count()==6
        assert cards.evaluate_all('''nodes=>nodes.every(a=>nodes.every(b=>{
          const r=a.getBoundingClientRect(),s=b.getBoundingClientRect();
          return a===b||r.right<=s.left||r.left>=s.right||r.top>=s.bottom||r.bottom<=s.top}))''')
        cards.evaluate_all('nodes=>nodes.forEach(n=>n.remove())')
        page.mouse.click(120,255);page.wait_for_function('fixture.targets().length===1')
        page.mouse.click(210,255);page.wait_for_function('fixture.targets().length===2')
        assert page.evaluate('fixture.targets()')==['a','b'],errors
        page.mouse.click(120,255);page.wait_for_function('fixture.targets().length===1')
        assert page.evaluate('fixture.targets()')==['b']
        page.mouse.dblclick(370,230,button='right')
        assert page.evaluate('fixture.targets()')==[]
        point=page.locator('.dio-combat-carousel-card').first.bounding_box()
        page.mouse.move(point['x']+point['width']+3,point['y']+12);page.mouse.wheel(0,100)
        page.wait_for_function('document.querySelector(".dio-combat-carousel-viewport").scrollLeft>0')
        for selector in ['[data-hand="main"]','[data-hand="off"]','[data-command="resource-use"]','[data-command="execute"]']:
            page.locator(selector).click()
        assert page.evaluate('fixture.calls')==['main','off','charge','dash'],errors
        button=page.locator('[data-command="use-inspiration"]')
        button.hover()
        assert page.locator('#dio-combat-hud-control-tooltip').inner_text()=='Вдохновение'
        for charge in [1,0]:
            button.click()
            page.wait_for_function('n=>fixture.read()[0]===n',arg=charge)
        controls=page.locator('.dio-roll-revision-controls')
        assert controls.count()==1 and controls.locator('button').count()==2
        total=page.locator('.icon-row button.dice-roll')
        x,y=total.bounding_box(),controls.bounding_box()
        assert 0<=y['x']-x['x']<6 and 0<=y['y']-x['y']<6 and y['height']<=x['height'],(x,y)
        assert page.locator('.monks-tokenbar .dice-total').evaluate('el=>el.scrollWidth<=el.clientWidth && el.offsetHeight<28')
        total.click()
        assert page.locator('.dio-revision-die').all_inner_texts()==['10','15','14']
        for label,total in [('14',18),('Пре',19),('Пом',14),('10',14),('15',19)]:
            if label.isdigit():
                if not page.locator('#info').is_visible(): page.locator('.icon-row button.dice-roll').click()
                page.locator('#info .dio-dice-pool').get_by_text(label,exact=True).click()
            else:
                page.keyboard.press('Escape')
                controls.get_by_text(label,exact=True).click()
            assert page.evaluate('fixture.read()[2]')==total,(label,page.evaluate('[fixture.read(),fixture.calls]'),errors)
        assert page.evaluate('fixture.read()')==[0,7,19,1]
        page.keyboard.press('Escape')
        assert page.locator('.dio-roll-confirm').count()==0
        page.evaluate('fixture.start()')
        assert page.locator('.dio-roll-confirm').count()==1
        page.locator('.dio-confirm-box').get_by_text('Пре',exact=True).click()
        assert 'A · 15' in page.locator('.dio-confirm-box').inner_text()
        page.locator('.dio-roll-confirm').click()
        assert page.evaluate('answer.confirmed && answer.edits[0][0].command.mode==="advantage"')
        assert page.locator('.dio-roll-confirm').count()==0
        page.evaluate('fixture.after("onlyGM")')
        assert controls.count()==0
        page.evaluate('fixture.after("authorGM")')
        assert controls.count()==1
        assert not errors,errors
        print('PASS: Chromium resource, hands, exhausted action, tooltip, 10/15/14 on one card, carousel gap, six cards and target toggling/clear')
        b.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--browser',default=shutil.which('chromium'))
    args=parser.parse_args()
    run(args.root.resolve(),args.browser)
