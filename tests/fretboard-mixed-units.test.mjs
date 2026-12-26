import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const html=readFileSync('public/fretboard-generator/index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function harness(overrides={}){
 const defaults={units:'mm',scale:'25.4 in',nutWidth:'1.75in',width14:'59mm',widthReference:'end',frets:20,extension:'.25in',overrun:'0mm',nutThickness:'4mm',pageOverlap:'0.25in',paperSize:'letter',exportName:''};
 const values=Object.fromEntries(Object.entries({...defaults,...overrides}).map(([k,v])=>[k,{value:v}]));
 for(const key of ['nutline','centerline','printCenterline','printFretNumbers'])values[key]={checked:true};
 for(const key of ['widthLabel','message','s12','s14','sLength','sEndWidth'])values[key]={textContent:''};
 values.preview={replaceWith(){}};
 const context=vm.createContext({document:{getElementById:id=>values[id],importNode:()=>({removeAttribute(){},setAttribute(){}})},DOMParser:class {parseFromString(){return{documentElement:{}}}}});
 vm.runInContext(script.slice(script.indexOf('const VERSION'),script.indexOf('// Interface bindings'))+';globalThis.api={normalize,parseDimension,dimension,parameters,geometry,buildFiles,switchUnits,state,apply,getFiles:()=>files};',context);
 return{...context.api,values};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('mixed inputs match physical metric board and all generator outputs',()=>{
 const a=harness(), b=harness({scale:645.16,nutWidth:44.45,width14:59,extension:6.35,overrun:0,nutThickness:4,pageOverlap:6.35});
 for(const h of [a,b]){
  const p=h.parameters(),g=h.geometry(p);
  close(p.scale,645.16);close(p.nut,44.45);close(g.endWidth,59);
  close(g.length,645.16*(1-2**(-20/12))+6.35);
  close(h.dimension('pageOverlap'),6.35);
  h.buildFiles(p);
 }
 for(const key of ['combined','slots','outline'])assert.equal(a.getFiles()[key],b.getFiles()[key]);
});
test('changing preview units preserves each entered unit and physical size',()=>{
 const h=harness({width14:'59',extension:'6.35',pageOverlap:'6.35'});
 const before=h.geometry(h.parameters());
 h.values.units.value='in';h.switchUnits();
 assert.equal(h.values.scale.value,'25.4 in');assert.equal(h.values.nutWidth.value,'1.75in');
 assert.equal(h.values.pageOverlap.value,'6.35 mm');
 close(h.geometry(h.parameters()).endWidth,before.endWidth);
 h.values.units.value='mm';h.switchUnits();
 assert.equal(h.values.width14.value,'59 mm');
 close(h.geometry(h.parameters()).length,before.length);
});
test('old saved designs retain 14th fret semantics; physical dimensions and width reference survive save/load',()=>{
 const h=harness(), saved=h.state();
 h.apply({...saved,units:'in',scale:'25.4',nutWidth:'1.75',width14:'2.125',widthReference:undefined,extension:'.25',nutThickness:'.157'});
 assert.equal(h.values.widthReference.value,'fret14');close(h.parameters().width14,53.975);
 h.apply(saved);
 assert.equal(h.values.scale.value,'25.4 in');assert.equal(h.values.widthReference.value,'end');
 close(h.geometry(h.parameters()).endWidth,59);
 h.values.units.value='in';h.switchUnits();close(h.geometry(h.parameters()).endWidth,59);
});
test('strict parsing accepts whitespace and sign but rejects incomplete and invalid input',()=>{
 const h=harness();
 for(const [v,unit,expected] of [['25.4in','mm',645.16],[' 25.4 in ','mm',645.16],['59 mm','in',59],['-.03in','mm',-.762],['.5 MM','in',.5],['59','mm',59]])close(h.parseDimension(v,unit).mm,expected);
 for(const v of ['','25.4 i','59cm','25.4in junk','1/4in','NaN','Infinity'])assert.equal(h.parseDimension(v,'mm'),null);
 h.values.scale.value='25.4 i';assert.throws(()=>h.parameters(),/valid dimension/);
});
test('route serves checkout HTML rather than fetching main',async()=>{
 const route=readFileSync('app/fretboard-generator/route.ts','utf8');
 assert.match(route,/index\.html\?raw/);
 const ctx=vm.createContext({sourceHTML:html,Response});
 vm.runInContext(route.replace(/^import .*;$/gm,'').replace('export async function GET','async function GET'),ctx);
 const result=await ctx.GET();assert.equal(result.status,200);assert.equal(await result.text(),html);
});

test('all visible dimensions normalize on commit, keeping physical size',()=>{
 const h=harness();
 for(const id of ['scale','nutWidth','width14','extension','overrun','nutThickness','pageOverlap']){
  h.values[id].value='1.75 in';
  h.normalize(id);
  assert.equal(h.values[id].value,'1.75 in');
 }
 h.values.units.value='in';h.switchUnits();
 for(const id of ['scale','nutWidth','width14','extension','overrun','nutThickness','pageOverlap']){
  assert.equal(h.values[id].value,'1.75 in');
 }
 h.values.frets.value='20.5';
 assert.throws(()=>h.parameters(),/Number of frets/);
});

test('width label follows the reference for current and legacy designs',()=>{
 const h=harness(), saved=h.state();
 h.apply(saved);
 assert.equal(h.values.widthLabel.textContent,'Width at End of Fretboard');
 h.apply({...saved,widthReference:undefined});
 assert.equal(h.values.widthLabel.textContent,'Width at 14th Fret');
});
test('new boards have zero overrun and saved inset values still load',()=>{
 assert.match(html,/<input id="overrun"[^>]*value="0"/);
 const h=harness();
 h.apply({...h.state(),overrun:'-0.5mm'});
 close(h.parameters().overrun,-0.5);
});
test('default 25.34 inch scale converts exactly and preserves a saved 25.4 inch design',()=>{
 const scale=html.match(/<input id="scale"[^>]*value="([^"]+)"/)[1];
 assert.equal(scale,'25.34');
 const h=harness({units:'in',scale});
 const initial=h.state();
 close(h.parameters().scale,643.636);
 h.values.units.value='mm';
 h.switchUnits();
 assert.equal(h.values.scale.value,'25.34 in');
 h.apply({...initial,scale:'25.4'});
 close(h.parameters().scale,645.16);
 h.apply(initial);
 assert.equal(h.values.scale.value,'25.34 in');
 close(h.parameters().scale/2,321.818);
});

test('mixed scale, nut and end units persist across preview changes and save/load',()=>{
 const h=harness({units:'in',scale:'25.34',nutWidth:'45mm',width14:'59 mm',widthReference:'end'});
 const ids=['scale','nutWidth','width14'];
 ids.forEach(h.normalize);
 const expected=['25.34 in','45 mm','59 mm'];
 for(const unit of ['mm','in','mm']){
  h.values.units.value=unit;
  h.switchUnits();
  h.apply(h.state());
  assert.deepEqual(ids.map(id=>h.values[id].value),expected);
  const p=h.parameters();
  close(p.scale,643.636);close(p.nut,45);close(h.geometry(p).endWidth,59);
 }
 h.values.nutWidth.value='46';
 h.normalize('nutWidth');
 assert.equal(h.values.nutWidth.value,'46 mm');
});

test('2D generator omits retired controls and accepts older saved settings',()=>{
 assert.doesNotMatch(html,/STL|GRBL|ncParameters|ncDepth|ncRadius|ncCutter|radiusBit|outlineBit|outlineDepth|saveNC|build\w+NC/i);
 const h=harness(),saved=h.state();
 h.apply({...saved,ncDepth:'1.8',stlSlots:false,ncRadius:'12'});
 const p=h.parameters();
 close(p.nut,44.45);
 close(h.geometry(p).endWidth,59);
 assert.equal('ncDepth' in h.state(),false);
});
