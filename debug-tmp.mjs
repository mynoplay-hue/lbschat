import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const file = process.argv[2];
const dom = new JSDOM(`<!doctype html><html><body><canvas id="game"></canvas><div id="gameRoot"></div></body></html>`,
  { url: 'https://littlebigsnake.com/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
const logs = [];
w.console = { log:(...a)=>logs.push('LOG '+a.join(' ')), info:(...a)=>logs.push('INFO '+a.join(' ')),
  warn:(...a)=>logs.push('WARN '+a.join(' ')), error:(...a)=>logs.push('ERR '+a.join(' ')), debug:()=>{} };
w.fetch = () => Promise.resolve({ ok:false, json:()=>Promise.resolve(null) });
const ref = () => new Proxy(function(){}, { get(_t,p){ if(p==='then'||p==='catch') return undefined; if(p==='key') return 'k';
  if(p==='push') return ()=>({key:'k1',set:()=>Promise.resolve()}); if(p==='on'||p==='off'||p==='remove') return ()=>{};
  if(p==='once') return ()=>Promise.resolve({val:()=>null,forEach(){}}); if(p==='toString') return ()=>'[ref]'; return ()=>ref(); } });
w.APP = { onClientReady(){} };
w.DEFAULT_SCALE = 600;
w.UnityBridge = { unityInstance: { Module: { HEAPU8:new Uint8Array(0), HEAP8:new Int8Array(0) } } };
w.firebase = { apps: [], initializeApp:()=>({name:'x',options:{projectId:'lbs-24b81'}}),
  database: Object.assign(()=>({ref:()=>ref(),goOffline(){}}),{ServerValue:{TIMESTAMP:1}}) };
try { w.eval(readFileSync(file,'utf8')); } catch(e) { logs.push('THROWN '+e); }
setTimeout(() => {
  console.log(logs.slice(0, 40).join('\n'));
  console.log('--- body:', w.document.body.innerHTML.slice(0, 300));
  console.log('--- readyState:', w.document.readyState);
  dom.window.close();
}, 700);
