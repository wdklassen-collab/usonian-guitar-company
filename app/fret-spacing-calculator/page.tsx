'use client';

import {useEffect,useState} from 'react';
import {dimensionEntry} from '../dimensions';
import styles from './page.module.css';

import {convertScale,fretRows,type Unit} from './measurements';

type Engine = 'browser' | 'rust';
type Table = {fret12:number; rows:ReturnType<typeof fretRows>};
type Reply = {key:string; table?:Table; error?:string};

function useRustSpacing(key:string, count:number, attempt:number) {
  const [reply,setReply]=useState<Reply>();
  useEffect(()=>{
    if(!key)return;
    const controller=new AbortController();
    let active=true;
    const timer=setTimeout(async()=>{
      const timeout=setTimeout(()=>controller.abort(),10000);
      try {
        const response=await fetch('/api/v1/fret-spacing',{
          method:'POST',headers:{'Content-Type':'application/json'},body:key,signal:controller.signal
        });
        const result=await response.json();
        const data=result.data;
        if(!response.ok || !result.ok || data?.apiVersion!=='v1' || data.units!=='mm' ||
          !Number.isFinite(data.fret12) || !Array.isArray(data.rows) || data.rows.length!==count ||
          !data.rows.every((row:Table['rows'][number],i:number)=>row.fret===i+1 &&
            Number.isFinite(row.fromNut) && Number.isFinite(row.fromPrevious) &&
            row.fromNut>0 && row.fromPrevious>0))throw new Error();
        if(active)setReply({key,table:data});
      } catch {
        if(active)setReply({key,error:'Rust calculation unavailable. Retry or select Browser.'});
      } finally {clearTimeout(timeout)}
    },180);
    return ()=>{active=false;clearTimeout(timer);controller.abort()};
  },[key,count,attempt]);
  return [reply?.key===key?reply:undefined,()=>setReply(undefined)] as const;
}

export default function FretSpacingCalculator(){
  const [engine,setEngine]=useState<Engine | null>(null);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    setEngine(new URLSearchParams(window.location.search).get('engine')==='rust'?'rust':'browser');
  },[]);
  const [raw,setRaw]=useState('25.4 in');
  const [unit,setUnit]=useState<Unit>('in');
  const [frets,setFrets]=useState(24);
  const [precision,setPrecision]=useState(3);

  const entry=dimensionEntry(raw,unit);
  const scale=entry?convertScale(entry.value,entry.unit,unit):NaN;
  const invalidScale = !Number.isFinite(scale) || scale < 0.01;
  const invalidFrets = !Number.isInteger(frets) || frets < 1 || frets > 36;
  const invalid = invalidScale || invalidFrets;
  const safeScale=Number.isFinite(scale)&&scale>0?scale:(unit==='in'?25.4:645.16);
  const safeFrets=Math.min(36,Math.max(1,Math.round(Number.isFinite(frets)?frets:24)));
  const suffix=unit==='in'?'in':'mm';

  const key=engine==='rust' && !invalid ? JSON.stringify({scaleLength:entry?.mm,fretCount:frets}) : '';
  const [reply,clear]=useRustSpacing(key,frets,attempt);
  const ready=!invalid && (engine==='browser' || !!reply?.table);
  const status=invalid?'Check the measurements below.':engine==='browser'?'Calculated in this browser':
    reply?.error ?? (reply?.table?'Calculated by Rust':engine?'Calculating with Rust…':'Loading calculator…');
  const display=(mm:number)=>convertScale(mm,'mm',unit);
  const rows=engine==='browser' && !invalid ? fretRows(safeScale,safeFrets) :
    (reply?.table?.rows ?? []).map(r=>({fret:r.fret,fromNut:display(r.fromNut),fromPrevious:display(r.fromPrevious)}));
  const octave=reply?.table?display(reply.table.fret12):engine==='browser'?safeScale/2:0;

  function changeUnit(next:Unit){
    if(next===unit)return;
    if(entry)setRaw(entry.label);
    setUnit(next);
  }

  function reset(){setRaw('25.4 in');setUnit('in');setFrets(24);setPrecision(3);}
  function applyPreset(value:number,presetUnit:Unit){setRaw(value+' '+presetUnit);setUnit(presetUnit);}
  function downloadCsv(){
    let csv=`Fret,From nut (${suffix}),From previous (${suffix})\n`;
    rows.forEach(r=>{csv+=`${r.fret},${r.fromNut.toFixed(precision)},${r.fromPrevious.toFixed(precision)}\n`;});
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download=`usonian-fret-spacing-${String(safeScale).replace('.','_')}-${suffix}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  return <div className={styles.page}>
    <a className="skip" href="#inputs">Skip to calculator</a>
    <header className={styles.header}><h1>Fret Spacing Calculator</h1><p>v1.2.0-preview · Equal-temperament fret positions for guitar, bass, ukulele, mandolin, and other fretted instruments.</p></header>
    <main id="inputs" tabIndex={-1} className={styles.main}>
      <aside className={styles.aside}>
        <div className={styles.card}>
          <label className={styles.label}>Calculation engine
            <select className={styles.select} value={engine??'browser'} disabled={!engine}
              onChange={e=>{clear();setEngine(e.target.value as Engine)}}>
              <option value="browser">Browser</option><option value="rust">Rust preview</option>
            </select>
          </label>
          <p className={styles.note} role="status">{status}</p>
          {reply?.error && <button type="button" className={styles.button} onClick={()=>{clear();retry(n=>n+1)}}>Retry</button>}
          <h2>Scale</h2>
          <div className={styles.grid}>
            <label className={styles.label}>Scale length<input className={styles.input} type="text" enterKeyHint="next" aria-invalid={invalidScale} aria-describedby="errors" value={raw} onChange={e=>setRaw(e.target.value)}
             onFocus={e=>e.currentTarget.select()} onBlur={()=>{if(entry)setRaw(entry.label)}}
             onKeyDown={e=>{if(e.key==='Enter')document.getElementById('fret-count')?.focus()}}/></label>
            <label className={styles.label}>Units<select className={styles.select} value={unit} onChange={e=>changeUnit(e.target.value as Unit)}><option value="in">Inches</option><option value="mm">Millimeters</option></select></label>
            <label className={styles.label}>Number of frets<input id="fret-count" className={styles.input} type="number" min="1" max="36" step="1" aria-invalid={invalidFrets} aria-describedby="errors" value={frets} onChange={e=>setFrets(Number(e.target.value))}/></label>
            <label className={styles.label}>Decimals<select className={styles.select} value={precision} onChange={e=>setPrecision(Number(e.target.value))}><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select></label>
          </div>
          <p role="alert" id="errors">{invalidScale && "Enter a scale length of at least 0.01. "}{invalidFrets && "Enter a whole number of frets from 1 through 36."}</p>
          <div className={styles.buttons}><button className={styles.button} type="button" onClick={reset}>Reset</button><button className={`${styles.button} ${styles.primary}`} type="button" disabled={!ready} onClick={()=>window.print()}>Print Table</button></div>
          <div className={styles.buttons}><button className={`${styles.button} ${styles.wide}`} type="button" disabled={!ready} onClick={downloadCsv}>Download CSV</button></div>
          <p className={styles.note}>Use in or mm to keep the scale in a different unit from the table. Distances are measured from the nut to the fret centerline. “From previous” is the distance from the preceding fret centerline.</p>
          <div className={styles.formula}>dₙ = scale × (1 − 2<sup>−n/12</sup>)</div>
        </div>
        <div className={styles.card}>
          <h2>Common scales</h2>
          <div className={styles.buttons}>
            <button className={styles.button} type="button" onClick={()=>applyPreset(25.4,'in')}>25.4 in</button>
            <button className={styles.button} type="button" onClick={()=>applyPreset(25.5,'in')}>25.5 in</button>
            <button className={styles.button} type="button" onClick={()=>applyPreset(24.75,'in')}>24.75 in</button>
            <button className={styles.button} type="button" onClick={()=>applyPreset(25,'in')}>25.0 in</button>
            <button className={styles.button} type="button" onClick={()=>applyPreset(650,'mm')}>650 mm</button>
            <button className={styles.button} type="button" onClick={()=>applyPreset(628,'mm')}>628 mm</button>
          </div>
        </div>
      </aside>
      <section hidden={!ready} className={styles.workspace}>
        <div role="status" className={styles.summary}>
          <div className={styles.pill}>Scale: {safeScale.toFixed(precision)} {suffix}</div>
          <div className={styles.pill}>12th fret: {octave.toFixed(precision)} {suffix}</div>
          <div className={styles.pill}>{safeFrets} frets</div>
        </div>
        <div role="region" aria-label="Scrollable fret table" tabIndex={0} className={styles.tableWrap}>
          <table aria-label="Fret positions" className={styles.table}>
            <thead><tr><th>Fret</th><th>From nut ({suffix})</th><th>From previous ({suffix})</th></tr></thead>
            <tbody>{rows.map(r=><tr key={r.fret}><td>{r.fret}</td><td>{r.fromNut.toFixed(precision)}</td><td>{r.fromPrevious.toFixed(precision)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </main>
    <p className="access-links"><a href="/accessibility/">Accessibility and help</a></p>
  </div>;
}
