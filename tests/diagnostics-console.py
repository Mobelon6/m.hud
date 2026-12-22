"""Browser console forwarding, nested errors, GM Screen and mode switching."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--no-sandbox"])
    page=browser.new_page()
    logs=[]
    page.on("console",lambda msg:logs.append(msg.type))
    def route(r):
        name=r.request.url.split('/')[-1]
        if name in ['core.js','client.js']:
            return r.fulfill(path=Path('scripts/diagnostics')/name,content_type='text/javascript')
        r.fulfill(content_type='text/html',body='<body></body>')
    page.route("http://test/**",route)
    page.goto("http://test/")
    data=page.evaluate("""async()=>{
      const {installDiagnostics}=await import('/modules/dio-combat-hud/diagnostics/client.js');
      let config;
      window.game={ready:true,world:{id:"world"},user:{id:"gm",role:4},modules:new Map(),
        settings:{register:(m,k,c)=>config=c,get:()=>({mode:'selected',userIds:['gm'],consoleDetails:true})}};
      const api=installDiagnostics();
      const emit=(await import(URL.createObjectURL(new Blob([
       'export function report(id){console.warn("Missing entity",id);}' +
       '\\n//# sourceURL=http://test/modules/gm-screen/renderer.js'
      ],{type:'text/javascript'})))).report;
      for(let i=0;i<2;i++) for(const id of ['JournalEntry.one','JournalEntry.two','JournalEntry.three',
          'JournalEntry.four.JournalEntryPage.page','RollTable.five']) emit(id);
      console.warn('gm-screen | error trying to render a gridEntry',{error:new Error('no application exists to render'),
        cellId:'#gm-screen-example-cell-4',relevantUuid:'JournalEntry.one',gridEntry:document.body});
      console.info('sample');
      config.onChange({mode:'off'});
      console.info('disabled');
      const snapshot=api.snapshot();api.dispose();return snapshot;
    }""")
    assert len(data['errors'])==6, data['errors']
    assert all(r['count']==2 and r['source']=='module:gm-screen' for r in data['errors'][:5])
    assert [r['consoleText'] for r in data['events'] if 'consoleText' in r]==['sample']
    assert logs.count("warning")==11 and logs.count("info")==2,logs
    print("PASS Chromium console forwarding, five distinct UUIDs, deduplication and extended mode")
    browser.close()
