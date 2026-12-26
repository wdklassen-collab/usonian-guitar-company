'use client';

import {useMemo,useState} from 'react';
import {dimensionEntry} from '../dimensions';
import styles from './page.module.css';

import {convertScale,fretRows,type Unit} from './measurements';

export default function FretSpacingCalculator(){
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

  const rows=useMemo(()=>fretRows(safeScale,safeFrets),[safeScale,safeFrets]);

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
    <header className={styles.header}><h1>Fret Spacing Calculator</h1><p>v1.1.0-preview · Equal-temperament fret positions for guitar, bass, ukulele, mandolin, and other fretted instruments.</p></header>
    <main id="inputs" tabIndex={-1} className={styles.main}>
      <aside className={styles.aside}>
        <div className={styles.card}>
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
          <div className={styles.buttons}><button className={styles.button} type="button" onClick={reset}>Reset</button><button className={`${styles.button} ${styles.primary}`} type="button" disabled={invalid} onClick={()=>window.print()}>Print Table</button></div>
          <div className={styles.buttons}><button className={`${styles.button} ${styles.wide}`} type="button" disabled={invalid} onClick={downloadCsv}>Download CSV</button></div>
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
      <section hidden={invalid} className={styles.workspace}>
        <div role="status" className={styles.summary}>
          <div className={styles.pill}>Scale: {safeScale.toFixed(precision)} {suffix}</div>
          <div className={styles.pill}>12th fret: {(safeScale/2).toFixed(precision)} {suffix}</div>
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
