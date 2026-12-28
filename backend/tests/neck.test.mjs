import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initSync,generate} from '../pkg/usonian.js';
import {createApi} from '../cloudflare/api.js';
import {proxy} from '../cloudflare/proxy.js';
initSync({module:new WebAssembly.Module(await readFile(new URL('../pkg/usonian_bg.wasm',import.meta.url)))});
const api=createApi(generate);
import vm from 'node:vm';
const html=await readFile(new URL('../../neck-template/index.html',import.meta.url),'utf8');
const browser=vm.runInNewContext(`(()=>{
  ${html.slice(html.indexOf('const fretPos='),html.indexOf('function shown('))}
  ${html.slice(html.indexOf('function woodPathFor('),html.indexOf('const esc='))}
  return geometry;
})()`,{transitionEdit:null});
const base={scale:643.636,jointFret:14,frets:20,nut:6.35,overrun:6.35,board:6,
 includeBoard:true,includeNut:true,includesBoard:true,t1:21.5,t10:23.5,
 headLength:165.1,headAngle:15,headThickness:12.7,headplate:2,includeHeadplate:true,
 transition:'smooth',bodyDepth:77.343,heelFoot:25.4,heelCap:3.175,includeHeelCap:true,
 autoRadius:false,radius:31.75};
const post=p=>proxy(new Request('https://site.example/api/v1/neck',{method:'POST',
 headers:{'content-type':'application/json'},body:JSON.stringify(p)}),
 'https://api.example',(url,options)=>api(new Request(url,options)));
const near=(x,y,label)=>assert.ok(Math.abs(x-y)<1e-8,label+' '+x+' vs '+y);
test('Rust neck geometry through proxy matches the browser side profile',async()=>{
 for(const jointFret of [12,14])for(const transition of ['smooth','straight'])
 for(const autoRadius of [true,false])for(const headAngle of [0,15,30])
 for(const includesBoard of [true,false]){
  const p={...base,jointFret,transition,autoRadius,headAngle,includesBoard,
    includeHeelCap:includesBoard,includeHeadplate:!autoRadius,includeBoard:includesBoard,
    includeNut:includesBoard,frets:jointFret===12?12:36,scale:jointFret===12?609.6:643.636};
  const expected=browser(p),res=await post(p);
  assert.equal(res.status,200);
  const {data}=await res.json();
  for(const [k,v] of Object.entries(expected))if(typeof v==='number'&&(!(k in p)||k==='radius'))near(data[k],v,k);
  for(const name of ['start','control','end'])for(const axis of ['x','y'])near(data.points[name][axis],expected.points[name][axis],name);
  const veneer=expected.veneerPath.split(' ').map(Number).filter(Number.isFinite);
  data.veneer.flatMap(pt=>[pt.x,pt.y]).forEach((n,i)=>near(n,veneer[i],'veneer'));
  assert.equal(data.fretPositions.length,p.frets);
  data.fretPositions.forEach((x,i)=>near(x,p.scale*(1-2**(-(i+1)/12)),'fret'));
 }
});
test('neck preserves edited arch, agrees with fretboard and rejects impossible heels',async()=>{
 const points={start:{x:-11,y:17},control:{x:1,y:14},end:{x:19,y:15}};
 const {data}=await (await post({...base,points})).json();
 assert.deepEqual(data.points,points);
 const board=JSON.parse(generate('fretboard',JSON.stringify({scaleLength:base.scale,fretCount:20,nutWidth:45,endWidth:59,extension:6.35}))).data;
 near(data.joint,board.fret14,'joint');near(data.boardEnd,board.length,'end');
 for(const patch of [{jointFret:13},{frets:12},{radius:80},{heelFoot:360},{t1:5},{bodyDepth:19},{headAngle:31},{scale:0}]){
  assert.equal((await post({...base,...patch})).status,422);
 }
 assert.equal((await post({...base,extra:true})).status,400);
});
