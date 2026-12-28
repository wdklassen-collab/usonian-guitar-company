import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initSync,generate} from '../pkg/usonian.js';
import {createApi} from '../cloudflare/api.js';
import {proxy} from '../cloudflare/proxy.js';
initSync({module:new WebAssembly.Module(await readFile(new URL('../pkg/usonian_bg.wasm',import.meta.url)))});
const api=createApi(generate);
const post=body=>proxy(new Request('https://site.example/api/v1/fret-spacing',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
}), 'https://api.example',(url,options)=>api(new Request(url,options)));

test('spacing matches equal temperament and the fretboard engine',async()=>{
  for(const scaleLength of [0.01,350,596.9,628.65,643.636,645.16,650,863.6,1600]){
    for(const fretCount of [1,12,20,24,36]){
      const response=await post({scaleLength,fretCount});
      assert.equal(response.status,200);
      const {data}=await response.json();
      assert.equal(data.units,'mm');
      assert.equal(data.rows.length,fretCount);
      assert.ok(Math.abs(data.fret12-scaleLength/2)<1e-9);
      const board=JSON.parse(generate('fretboard',JSON.stringify({scaleLength,fretCount,nutWidth:45,endWidth:59})));
      let previous=0;
      for(const [i,row] of data.rows.entries()){
        const x=scaleLength*(1-2**(-(i+1)/12));
        assert.equal(row.fret,i+1);
        assert.ok(Math.abs(row.fromNut-x)<1e-9);
        assert.ok(Math.abs(row.fromPrevious-(x-previous))<1e-9);
        if(board.ok)assert.equal(row.fromNut,board.data.frets[i].x);
        previous=x;
      }
    }
  }
});
test('spacing rejects invalid scales, counts and extra fields',async()=>{
  for(const bad of [{scaleLength:0},{scaleLength:-1},{fretCount:0},{fretCount:37},{fretCount:2.5},{nutWidth:44}]){
    const response=await post({scaleLength:650,fretCount:24,...bad});
    assert.ok([400,422].includes(response.status));
    assert.equal((await response.json()).ok,false);
  }
});
