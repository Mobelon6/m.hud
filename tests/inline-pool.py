"""Chromium check for compact D&D5e chat and popover dice."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':320,'height':170})
    page.set_content("""<style>
      body{background:#18191e;color:#eee}article{position:relative;width:250px;margin:12px}
      button.dice-roll{width:100%;height:30px;background:#282932;border:1px solid #676767;
      border-radius:4px;position:relative;color:white}
      strong{font: bold 15px sans-serif;border:1px solid #888;padding:2px}
      .d20die{position:absolute;right:5px}
      .roll-breakdown{margin-top:5px;background:#303038;padding:5px}
    </style>
    <article><button class="dice-roll"><strong>10</strong><span class="d20die">4</span></button>
    <div class="roll-breakdown"><ol class="dice-rolls"><li>4</li></ol></div></article>""")
    page.add_style_tag(path="styles/hud.css")
    page.add_script_tag(content=Path('scripts/roll-revision/card.js').read_text().replace('export function','function'))
    page.evaluate("""()=>{
      window.draw=(values,selected)=>{
        window.clearPool?.();
        const n=document.createElement('div');n.className='dio-roll-revision-controls';
        n.innerHTML='<button>ПРЕ</button><button>ПОМ</button>';
        const row=mountControls(document.querySelector('article'),n,'attack');
        const cleanup=mountPool(row.details,n,{values,selected},(text,cmd,pressed)=>{
          const b=document.createElement('button');b.textContent=text;
          b.setAttribute('aria-pressed',String(pressed));
          b.onclick=()=>draw(values,cmd.index);return b;
        },x=>x,document,row.compact);
        window.clearPool=()=>{cleanup();row.remove()};
      };draw([14,4],1);
    }""")
    strip='.dio-inline-pool'
    assert page.locator(strip+' button').all_text_contents()==['14','4']
    assert not page.is_visible('.d20die')
    def check(i):
        assert page.locator('[aria-pressed=true]').all_text_contents()==[str(i)]*2
        rect=page.locator(strip).bounding_box()
        total=page.locator('strong').bounding_box()
        assert total['x']+total['width']<rect['x'] and rect['x']+rect['width']<=270,rect
        assert abs(rect['y']+rect['height']/2-27)<2,rect
    check(4)
    if os.getenv('PREVIEW'):page.screenshot(path=os.environ['PREVIEW'])
    page.locator(strip+' button').first.click(timeout=2000)
    check(14)
    page.locator('.roll-breakdown button').last.click(timeout=2000)
    check(4)
    page.evaluate("draw([1,4,7,9,10,12,14,16,19,20],9)")
    page.wait_for_function("document.querySelector('.dio-inline-pool').scrollLeft>0",timeout=2000)
    check(20)
    page.evaluate("clearPool()")
    assert page.is_visible('.d20die') and not page.locator(strip).count()
    browser.close()
    print('PASS compact and expanded dice, order, selection, bounds, overflow and cleanup')
