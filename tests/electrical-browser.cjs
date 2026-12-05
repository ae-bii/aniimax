const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../web');
const types = {'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css'};
const server = http.createServer((req,res)=>{
    const pathname=new URL(req.url,'http://localhost').pathname;
    const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if (!file.startsWith(root+path.sep)||!fs.existsSync(file)) return res.writeHead(404).end();
    res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
    fs.createReadStream(file).pipe(res);
});
async function checkPlacement(browser,url,high) {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://**/*',r=>r.abort());
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.evaluate(async high=>{
        const {simpleSetup}=await import('/facility-config.js');
        const tiers=simpleSetup(22).facilities;
        if(!high) {
            for(const name of Object.keys(tiers)) tiers[name]=[{count:name==='Mine'?2:0,level:name==='Mine'?4:1}];
        }
        localStorage.setItem('aniimax-config-v1',JSON.stringify({
            facilityTiers:tiers,'mode-simple':high,'mode-advanced':!high,'home-level':'22','fill-level':'22',
            'strategy-priorities':true,'strategy-level-up':false,priorities:[{target:'coins',on:true}],
            'aniimo-custom':!high,'aniimo-best':high,'aniimo-minimum':false,
            roster:[{count:1,abilities:{Earth:4},personalities:[]},{count:1,abilities:{Lightning:3},personalities:[]}],
            'season-on':high,'season-event':'magical_wonder_night',historicalSeason:'magical_wonder_night',
            electricalSpares:[{id:'owned-gen',facility:'Crackle Generator',level:4,lightning:3,member:-2}]
        }));
    },high);
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#skip-options')?.children.length>200);
    await page.click('#optimize-btn');
    await page.waitForSelector('#layout-diagram svg',{timeout:180000});
    await page.click('#placement-panel summary');
    await page.fill('#search-seconds',high?'210':'15');
    await page.fill('#search-count',high?'3':'8');
    if(!high) {
        await page.click('#physical-editor summary');
        await page.click('#map-load');
        await page.fill('#map-x','0');await page.fill('#map-y','0');
        await page.click('#map-block');await page.click('#map-save');
        assert.match(await page.locator('#placement-status').innerText(),/positions saved/);
    }
    const before=await page.evaluate(()=>localStorage.getItem('aniimax-config-v1'));
    const started=Date.now();
    await page.click(high?'#electric-best':'#electric-improve');
    await page.waitForFunction(()=>document.querySelector('#electric-stop').hidden &&
        document.querySelector('#placement-status').textContent.length>0,null,{timeout:high?240000:90000});
    const status=await page.locator('#placement-status').innerText();
    console.log('Placement',high?'RV22 season':'two Mines',Date.now()-started,status);
    assert.match(status,/production solves/);
    assert.equal(await page.evaluate(()=>localStorage.getItem('aniimax-config-v1')),before);
    if(!high) {
        assert.match(status,/Best feasible recommendation/);
        assert(await page.locator('#placement-preview svg').count());
        const values=await page.locator('#placement-preview table').first().locator('tbody tr').first().locator('td').allTextContents();
        const baseline=Number(values[1]), proposed=Number(values[2]);
        // One Earth worker can staff one Mine. Each electric Mine earns 800 coins per 1500 seconds.
        const electric=800/1500;
        assert(Math.abs(proposed-Math.max(baseline,baseline+electric,2*electric))<0.00002);
        await page.click('#placement-dismiss');
        assert.equal(await page.evaluate(()=>localStorage.getItem('aniimax-config-v1')),before);
        await page.click('#electric-best');
        await page.waitForSelector('#placement-apply:visible');
        await page.click('#placement-apply');
        let saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('aniimax-config-v1')));
        assert.equal(saved.electricEnabled,true);
        assert.equal(saved.electricalSpares.length,0);
        assert.equal(saved.electricNodes.filter(n=>n.member===1&&n.facility==='Crackle Generator').length,1);
        assert(saved.adoptedMap.rooms.every(n=>n.id));
        await page.click('#share-config-btn');
        await page.waitForFunction(()=>document.querySelector('#share-config-link').value.includes('#config='));
        const link=await page.inputValue('#share-config-link');
        const restored=await browser.newPage();
        await restored.route('https://**/*',r=>r.abort());
        await restored.goto(link,{waitUntil:'domcontentloaded'});
        await restored.waitForFunction(()=>document.querySelector('#skip-options')?.children.length>200);
        await restored.click('#optimize-btn');
        await restored.waitForSelector('#layout-diagram svg',{timeout:60000});
        assert.match(await restored.locator('#electric-result').innerText(),/supplied/);
        assert.doesNotMatch(await restored.locator('#layout-summary').innerText(),/newly generated|incompatible/);
        await restored.close();
        await page.reload();
        await page.waitForFunction(()=>document.querySelector('#skip-options')?.children.length>200);
        await page.click('#optimize-btn');
        await page.waitForSelector('#layout-diagram svg',{timeout:60000});
        await page.click('#placement-panel summary');
        await page.click('#placement-undo');
        saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('aniimax-config-v1')));
        assert.equal(saved.electricEnabled,false);
        assert.equal(saved.electricalSpares.length,1);
        assert.equal(saved.adoptedMap.blocked.length,1);
        await page.waitForSelector('#layout-diagram svg');
        await page.evaluate(()=>{
            const key='aniimax-config-v1', saved=JSON.parse(localStorage.getItem(key));
            saved['aniimo-custom']=false;saved['aniimo-best']=true;
            localStorage.setItem(key,JSON.stringify(saved));
        });
        await page.reload();await page.waitForFunction(()=>document.querySelector('#skip-options')?.children.length>200);
        await page.click('#optimize-btn');await page.waitForSelector('#layout-diagram svg');
        await page.click('#placement-panel summary');await page.click('#electric-improve');
        await page.waitForFunction(()=>document.querySelector('#placement-status').textContent.includes('Keep the current plan.'));
        assert.equal(await page.isVisible('#placement-apply'),false);
        await page.evaluate(async()=>{
            const {insideHomeland,connected,overlaps}=await import('/electricity.js');
            const key='aniimax-config-v1', saved=JSON.parse(localStorage.getItem(key));
            const {rooms,storage,blocked}=saved.adoptedMap;
            let site;
            for(let x=0;x<80&&!site;x+=2) for(let y=0;y<60&&!site;y+=2) {
                const p={x,y,w:2,h:2,radius:5.5};
                if(insideHomeland(p,22) && !rooms.some(r=>connected(p,r)) && ![storage,...blocked].some(r=>overlaps(p,r))) site=p;
            }
            if(!site) throw Error('Expected an isolated generator site');
            saved.electricNodes=[{...saved.electricalSpares[0],x:site.x,y:site.y,mode:'electric',member:1,positionLocked:true,assignmentLocked:false}];
            saved.electricalSpares=[];saved['aniimo-custom']=true;saved['aniimo-best']=false;
            localStorage.setItem(key,JSON.stringify(saved));
        });
        await page.reload();await page.waitForFunction(()=>document.querySelector('#skip-options')?.children.length>200);
        await page.click('#optimize-btn');await page.waitForSelector('#layout-diagram svg');
        await page.click('#placement-panel summary');await page.check('#search-relocate');await page.click('#electric-improve');
        await page.waitForSelector('#placement-apply:visible');
        const movedScores=await page.locator('#placement-preview table').first().locator('tbody tr').first().locator('td').allTextContents();
        assert(Number(movedScores[2])>Number(movedScores[1]));
        assert.match(await page.locator('#placement-preview').innerText(),/→/);
        await page.click('#placement-apply');
        const moved=await page.evaluate(()=>JSON.parse(localStorage.getItem('aniimax-config-v1')));
        assert(moved.electricNodes.some(n=>n.facility==='Mine' && moved.adoptedMap.rooms.some(r=>r.id===n.id && r.x===n.x && r.y===n.y)));
        console.log('Isolated locked generator, no poles, relocation enabled:',movedScores.join(' '));
        await page.click('#placement-undo');
        await page.waitForSelector('#layout-diagram svg');
        await page.evaluate(()=>{
            const key='aniimax-config-v1',saved=JSON.parse(localStorage.getItem(key));
            saved.electricalSpares=Array.from({length:12},(_,i)=>({id:'pole-'+i,facility:'Crackle Power Pole',level:1}));
            localStorage.setItem(key,JSON.stringify(saved));
        });
        await page.reload();await page.waitForFunction(()=>document.querySelector('#skip-options')?.children.length>200);
        await page.click('#optimize-btn');await page.waitForSelector('#layout-diagram svg');
        await page.click('#placement-panel summary');await page.click('#electric-improve');
        await page.waitForSelector('#placement-apply:visible');
        await page.click('#placement-apply');
        const routed=await page.evaluate(()=>JSON.parse(localStorage.getItem('aniimax-config-v1')));
        const poles=routed.electricNodes.filter(n=>n.facility==='Crackle Power Pole');
        assert(poles.length>0 && poles.length<=12);
        assert(routed.adoptedMap.rooms.every(r=>saved.adoptedMap.rooms.some(old=>old.id===r.id && r.x===old.x && r.y===old.y)));
        console.log('Isolated locked generator, buildings preserved:',poles.length,'automatically placed poles');
    }
    assert.deepEqual(errors,[]);
    await page.close();
}
(async()=>{
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    try {
        if(process.argv.includes('--placement')||process.argv.includes('--high-placement')) {
            await checkPlacement(browser,'http://127.0.0.1:'+server.address().port,process.argv.includes('--high-placement'));
            return;
        }
        const p=await browser.newPage(), errors=[];
        p.on('pageerror',e=>errors.push(e.message));
        await p.route('https://**/*',r=>r.abort());
        await p.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'domcontentloaded'});
        await p.waitForFunction(()=>document.querySelector('#skip-options')?.children.length>200);
        console.log(await p.evaluate(()=>[location.href,innerWidth,innerHeight]));
        await p.selectOption('#home-level','18');
        await p.click('#electric-editor summary');
        assert.equal(await p.isChecked('#electric-on'),false);
        await p.check('#electric-on');
        await p.click('#electric-add');
        await p.selectOption('#electric-kind','Mine');
        await p.click('#electric-add');
        assert.match(await p.locator('#electric-preview').innerText(),/1200 W supplied.*120.0%/);
        await p.reload();
        await p.waitForFunction(()=>document.querySelector('#skip-options')?.children.length>200);
        await p.click('#electric-editor summary');
        assert.equal(await p.locator('#electric-rows .input-row').count(),2);
        await p.click('#share-config-btn');
        await p.waitForFunction(()=>document.querySelector('#share-config-link').value.includes('#config='));
        const shared=await browser.newPage();
        await shared.route('https://**/*',r=>r.abort());
        await shared.goto(await p.inputValue('#share-config-link'),{waitUntil:'domcontentloaded'});
        await shared.waitForFunction(()=>document.querySelector('#electric-on')?.checked);
        await shared.click('#electric-editor summary');
        assert.equal(await shared.locator('#electric-rows .input-row').count(),2);
        await shared.close();
        await p.click('#optimize-btn');
        await p.waitForFunction(()=>document.querySelector('#electric-result')?.textContent.includes('Grid')||document.querySelector('#error-message')?.innerText.trim(),null,{timeout:240000});
        console.log(await p.locator('#electric-result').innerText(),await p.locator('#error-message').innerText());
        assert.match(await p.locator('#electric-result').innerText(),/Mine #1: grid 1/);
        await p.waitForFunction(()=>document.querySelector('#layout-diagram svg title')?.textContent.includes('Grid') || Array.from(document.querySelectorAll('#layout-diagram title')).some(t=>t.textContent.includes('electrical coverage')),null,{timeout:120000});
        const cases=await p.evaluate(async()=>{
            const {simpleSetup}=await import('/facility-config.js');
            const {facilities,modules}=simpleSetup(22);
            const empty=Object.fromEntries(Object.keys(facilities).map(f=>[f,[{count:0,level:1}]]));
            const base={facilities:{...empty,Mine:[{count:1,level:4}]},modules,prioritize_byproducts:false,priorities:['coins'],aniimo:'best',aniimo_levels:{Earth:4},season:'harvest_moon_festival'};
            const gen={facility:'Crackle Generator',x:2,y:2,level:4,lightning:3};
            const mine={facility:'Mine',level:4,x:5,y:2,mode:'electric'};
            const worker=new Worker('/worker.js',{type:'module'});
            const solve=input=>new Promise((resolve,reject)=>{
                worker.onmessage=({data})=>{
                    if(data.type==='progress') return;
                    if(!data.ok) return reject(Error(data.error));
                    const plan=JSON.parse(data.result);
                    if(!plan.success) return reject(Error(plan.error));
                    const row=plan.coin_items.find(s=>s.status==='producing');
                    resolve({rate:plan.rate_per_second,item:row.item_name,time:row.cycle_time,lead:plan.income_streams[0]?.lead_time_seconds,facility:row.facility,proven:plan.proven_optimal});
                };
                worker.postMessage({id:1,type:'find_plan',payload:JSON.stringify(input)});
            });
            try {
                const off=await solve(base);
                const powered=mode=>solve({...base,electricity:{rv:22,nodes:[gen,{...mine,mode}]}});
                const on=await powered('electric'),auto=await powered('auto');
                const restricted={...base,aniimo:'roster',roster:{members:[{count:1,abilities:{Lightning:3},personalities:[]}],residents:[],environment:{},personalities:{}},
                    electricity:{rv:22,nodes:[{...gen,member:-2},{...mine,mode:'auto'}]}};
                const roster=await solve(restricted);
                const qualified=await solve({...base,aniimo_levels:{Earth:3}});
                const overloaded=await solve({...base,facilities:{...empty,Mine:[{count:5,level:4}]},
                    electricity:{rv:22,nodes:[{...gen,lightning:1},...[[4,6],[9,6],[14,6],[19,6],[24,6]].map(([x,y])=>({...mine,x,y})),...[6,12,18,24].map(x=>({facility:'Crackle Power Pole',x,y:3}))]}});

                const high=await solve({...simpleSetup(22),prioritize_byproducts:false,priorities:['coins'],aniimo:'best',season:'magical_wonder_night',electricity:{rv:22,nodes:[gen,{...mine,level:facilities.Mine[0].level}]}});
                return {off,on,auto,roster,qualified,overloaded,high};
            } finally {worker.terminate();}
        });
        console.log(cases);
        assert.match(cases.on.facility,/Mine \/ E1/);
        assert.equal(cases.on.time,1500);
        assert.equal(cases.on.lead,1500);
        assert(Math.abs(cases.qualified.time-cases.on.time)<1e-8);
        assert.equal(cases.overloaded.time,2700);
        assert(cases.high.rate>cases.on.rate);
        assert.equal(cases.auto.rate,Math.max(cases.off.rate,cases.on.rate));
        assert.equal(cases.auto.proven,false);
        assert.equal(cases.roster.facility,cases.on.facility);
        assert.deepEqual(errors,[]);
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());


