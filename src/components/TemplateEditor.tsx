import { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import { CustomAward, type Design } from './CustomAward';
import type { StoredDelegate } from '../types';

async function artwork(file:File){
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>10*1024*1024)
    throw Error('Choose a PNG or JPG up to 10 MB.');
  const bitmap=await createImageBitmap(file);
  try{
    if(Math.abs(bitmap.width/bitmap.height-1.414)>0.12)
      throw Error('Choose an A4 landscape design, for example 2480 × 1754 px.');
    const canvas=document.createElement('canvas');
    canvas.width=2480;
    canvas.height=1754;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    const scale=Math.min(canvas.width/bitmap.width,canvas.height/bitmap.height);
    const w=bitmap.width*scale,h=bitmap.height*scale;
    ctx.drawImage(bitmap,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
    for(const quality of [.95,.85,.72,.58]){
      const image=canvas.toDataURL('image/jpeg',quality);
      if(image.length<=1400000)return image;
    }
    throw Error('Please use a simpler background to reduce the file size.');
  }finally{bitmap.close()}
}

export function TemplateEditor({delegate,onChange}:{delegate?:StoredDelegate;onChange:(design:Design|null)=>void}){
  const [active,setActive]=useState<Design|null>(null);
  const [draft,setDraft]=useState<Design|null>(null);
  const [busy,setBusy]=useState(true);
  const [message,setMessage]=useState('');
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    const ctrl=new AbortController();
    fetch('/api/delegates?template=active',{cache:'no-store',signal:ctrl.signal})
      .then(r=>r.json()).then(data=>{
        if(!data.success)throw Error();
        setActive(data.template||null);onChange(data.template||null);setLoaded(true);
      }).catch(()=>{if(!ctrl.signal.aborted)setMessage('Unable to load the template. Reload before editing.')})
      .finally(()=>{if(!ctrl.signal.aborted)setBusy(false)});
    return ()=>ctrl.abort();
  },[onChange]);
  async function save(template:Design|null){
    setBusy(true);
    try{
      const res=await fetch('/api/delegates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save_template',template})});
      if(!res.ok || !(await res.json()).success)throw Error();
      setActive(template);onChange(template);setDraft(null);
      setMessage(template?'Template saved for new certificates.':'Default template restored for new certificates.');
    }catch{setMessage('Save could not be confirmed. Reload to check the active template.')}
    finally{setBusy(false)}
  }
  const button='rounded-xl border border-[#dfcfbc] px-4 py-2 text-sm font-bold disabled:opacity-50';
  return <section className="rounded-2xl border border-[#e5d8c8] bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h2 className="font-heading text-xl">Certificate template</h2>
        <p className="mt-1 text-sm">{loaded && (active?'Custom design':'ETIMS default')} · Only new certificates use changes.</p>
        <p className="text-xs text-stone-600">A4 landscape · PNG or JPG up to 10 MB · Leave space for name, institution and verification details.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {active && !draft && <button disabled={busy} className={button} onClick={()=>{setDraft(active);setMessage('')}}>Edit layout</button>}
        <label className="relative flex cursor-pointer items-center gap-2 overflow-hidden rounded-xl bg-[#581227] px-4 py-3 text-sm font-bold text-white focus-within:ring-2">
          <Upload size={16}/> Upload template
          <input type="file" className="absolute inset-0 w-full cursor-pointer opacity-0" disabled={busy||!loaded} accept="image/png,image/jpeg"
            onChange={async e=>{
              const file=e.target.files?.[0];e.target.value='';
              if(!file)return;
              setBusy(true);setMessage('');
              try{setDraft({x:87,y:48,bottom:16,color:'#581227',image:await artwork(file)})}
              catch(err){setMessage(err instanceof Error && err.name==='Error'?err.message:'Could not read this image. Choose another PNG or JPG.')}
              finally{setBusy(false)}
            }}/>
        </label>
      </div>
    </div>
    {message && <p role="status" className="mt-2 text-sm font-semibold">{message}</p>}
    {draft && <div className="mt-5 grid items-center gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="border border-stone-200"><CustomAward design={draft} award={{fullName:delegate?.fullName||'Sample Delegate',institution:delegate?.institution||'NSIT Bihta'}}/></div>
      <fieldset disabled={busy} className="space-y-4 text-sm">
        <legend className="font-heading text-lg">Preview for new certificates</legend>
        {([['y','Name position',15,70],['x','QR horizontal position',10,90],['bottom','QR distance from bottom',12,85]] as const).map(([key,label,min,max])=>
          <label key={key} className="block">{label} · {draft[key]}%
            <input type="range" min={min} max={max} value={draft[key]} className="block w-full accent-[#581227]" onChange={e=>setDraft({...draft,[key]:Number(e.target.value)})}/>
          </label>)}
        <label className="flex items-center gap-3">Text colour <input type="color" value={draft.color} onChange={e=>setDraft({...draft,color:e.target.value})}/></label>
        <div className="flex flex-wrap gap-2">
          <button className={button+' bg-[#581227] text-white'} onClick={()=>save(draft)}>Save template</button>
          <button className={button} onClick={()=>{setDraft(null);setMessage('')}}>Cancel</button>
          {active && <button className={button} onClick={()=>{if(window.confirm('Use the original ETIMS design for future certificates?'))void save(null)}}>Restore default</button>}
        </div>
      </fieldset>
    </div>}
  </section>
}
