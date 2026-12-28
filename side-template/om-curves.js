/* OM outline override + draggable position and mirrored width handles. */
(function(){
  function smoothstep(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
  function segment(x,x0,x1,y0,y1,shape){
    if(x1<=x0) return y1;
    let t=(x-x0)/(x1-x0); t=Math.max(0,Math.min(1,t));
    let u;
    if(shape==='neck') u=Math.sqrt(Math.max(0,1-(1-t)*(1-t)));
    else if(shape==='tail') u=1-Math.sqrt(Math.max(0,1-t*t));
    else u=smoothstep(t);
    return y0+(y1-y0)*u;
  }

  window.makeWidthFunction=function(p){
    const x0=0;
    const x1=Math.max(x0+1,Math.min(p.bodyLength-3,p.upperBoutPos));
    const x2=Math.max(x1+1,Math.min(p.bodyLength-2,p.waistPos));
    const x3=Math.max(x2+1,Math.min(p.bodyLength-1,p.lowerBoutPos));
    const x4=p.bodyLength;
    const y0=p.neckBlockWidth,y1=p.upperBoutWidth,y2=p.waistWidth,y3=p.lowerBoutWidth,y4=p.tailBlockWidth;
    return function(x){
      x=Math.max(0,Math.min(p.bodyLength,x));
      if(x<=x1) return segment(x,x0,x1,y0,y1,'neck');
      if(x<=x2) return segment(x,x1,x2,y1,y2,'upper-waist');
      if(x<=x3) return segment(x,x2,x3,y2,y3,'waist-lower');
      return segment(x,x3,x4,y3,y4,'tail');
    };
  };

  const stations=[
    {key:'upper',pos:'upperBoutPos',width:'upperBoutWidth',label:'Upper bout'},
    {key:'waist',pos:'waistPos',width:'waistWidth',label:'Waist'},
    {key:'lower',pos:'lowerBoutPos',width:'lowerBoutWidth',label:'Lower bout'}
  ];
  const svgNS='http://www.w3.org/2000/svg';
  let active=null;

  const omDefaults={
    bodyLength:485.8,
    backRadius:4572,
    neckDepth:79.3,
    tailDepth:104.5,
    neckExtension:0,
    tailExtension:0,
    neckBlockWidth:18.9987,
    tailBlockWidth:0,
    upperBoutWidth:288.7096,
    upperBoutPos:81.0238,
    waistWidth:234.3475,
    waistPos:162.0503,
    lowerBoutWidth:381.1829,
    lowerBoutPos:349.5777
  };

  function params(){return typeof readInputs==='function'?readInputs():null;}
  function posBounds(key,p){
    const gap=20;
    if(key==='upper') return [gap,Math.max(gap,p.waistPos-gap)];
    if(key==='waist') return [p.upperBoutPos+gap,Math.max(p.upperBoutPos+gap,p.lowerBoutPos-gap)];
    return [p.waistPos+gap,Math.max(p.waistPos+gap,p.bodyLength-gap)];
  }
  function applyOmDefaults(){
    // Once installed, the preset selector owns defaults. A queued startup
    // frame must not overwrite a selected preset or the user's edits.
    if(window.usonianSidePresets) return;
    Object.entries(omDefaults).forEach(([id,value])=>{
      const el=document.getElementById(id);
      if(el) el.value=String(value)+" mm";
    });
    if(typeof window.render==='function') window.render();
    decorate();
  }
  // Capture on the persistent canvas. Each render replaces the SVG itself.
  const canvas=document.getElementById('canvas');
  function start(e,svg,def,kind,sign){
    if(active||e.button!==0)return;
    const field=document.getElementById(def[kind]);
    const matrix=svg.getScreenCTM();
    if(field.disabled||!matrix)return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p=params(), inverse=matrix.inverse();
    const origin=new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse);
    const unit=field.value.trim().match(/(in|mm|ft)$/i)?.[1].toLowerCase()||document.getElementById('entryUnits').value;
    active={pointer:e.pointerId,field,unit,kind,sign,origin,inverse,initial:p[field.id],
      bounds:kind==='pos'?posBounds(def.key,p):[40,600]};
    const box=svg.viewBox.baseVal;
    window.sideDragBox=[box.x,box.y,box.width,box.height];
    field.classList.add('dragging');
    const help=document.getElementById('handleHelp');
    help.style.minHeight=help.offsetHeight+'px';
    if(matchMedia('(min-width:761px)').matches){
      const panel=field.closest('aside'),r=field.getBoundingClientRect(),a=panel.getBoundingClientRect();
      if(r.top<a.top+24||r.bottom>a.bottom-6)panel.scrollTop+=r.top-a.top-a.height/2;
    }
  }

  function decorate(){
    const svg=document.querySelector('#canvas svg[aria-label="Top view"]');
    if(!svg||document.getElementById('profileSource').value==='trace00')return;
    svg.querySelectorAll('[data-usonian-handle]').forEach(n=>n.remove());
    const p=params();
    for(const def of stations){
      const y=p[def.pos];
      for(const sign of [0,-1,1]){
        const kind=sign?'width':'pos',x=sign*p[def.width]/2;
        const group=document.createElementNS(svgNS,'g');
        group.setAttribute('data-usonian-handle',def.key+'-'+kind+(sign===-1?'-left':''));
        group.setAttribute('transform',`translate(${x} ${y})`);
        group.style.cursor=sign?'ew-resize':'ns-resize';
        group.style.touchAction='none';
        const color=sign?'#225e95':'#92502d';
        group.innerHTML=`<title>${def.label} ${sign?'width':'position'}</title>
          <circle r="15" fill="transparent"/>
          <circle r="8" fill="white" stroke="${color}" stroke-width="2"/>
          <path transform="rotate(${sign?0:90})" d="M -2 -3 L -5 0 L -2 3 M 2 -3 L 5 0 L 2 3" stroke="${color}" stroke-width="1.5" fill="none"/>`;
        group.addEventListener('pointerdown',e=>start(e,svg,def,kind,sign));
        svg.appendChild(group);
      }
    }
  }

  function move(e){
    if(!active||active.pointer!==e.pointerId)return;
    const {field,unit,kind,sign,origin,inverse,initial,bounds}=active;
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse);
    const delta=kind==='pos'?pt.y-origin.y:2*sign*(pt.x-origin.x);
    if(!delta&&!active.moved)return;
    active.moved=true;
    const mm=Math.max(bounds[0],Math.min(bounds[1],initial+delta));
    const value=(mm/({mm:1,in:25.4,ft:304.8})[unit]).toFixed(unit==='mm'?1:unit==='in'?4:5)+' '+unit;
    if(field.value===value)return;
    field.value=value;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    const help=document.getElementById('handleHelp');
    help.textContent=field.labels[0].textContent.trim()+' · '+value;
  }
  function finish(e){
    if(!active||active.pointer!==e.pointerId)return;
    if(e.type==='pointerup')move(e);
    active.field.classList.remove('dragging');
    active=null;
    window.sideDragBox=null;
    const help=document.getElementById('handleHelp');
    help.style.minHeight='';
    help.innerHTML=helpText;
    window.render();
  }
  const helpText=document.getElementById('handleHelp')?.innerHTML;
  if(canvas){
    canvas.addEventListener('pointermove',move);
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,finish);
    new MutationObserver(decorate).observe(canvas,{childList:true});
  }

  const resetBtn=document.getElementById('resetBtn');
  if(resetBtn) resetBtn.addEventListener('click',()=>requestAnimationFrame(applyOmDefaults));

  applyOmDefaults();
  requestAnimationFrame(()=>requestAnimationFrame(applyOmDefaults));
})();
