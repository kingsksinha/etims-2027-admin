import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export interface Design {image:string; x:number; y:number; bottom:number; color:string}
interface Details {fullName:string; institution?:string; id?:string; issuedAt?:string}

export function CustomAward({award,design,endpoint,qr,onReady}:{
  award:Details; design?:Design; endpoint?:string; qr?:string; onReady?:()=>void
}){
  const [saved,setSaved]=useState<Design>();
  const [code,setCode]=useState('');
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(design || !endpoint)return;
    const ctrl=new AbortController();
    fetch(endpoint,{signal:ctrl.signal,cache:'no-store'}).then(r=>r.json()).then(data=>{
      if(!data.template?.image)throw Error();
      setSaved(data.template);
    }).catch(()=>{if(!ctrl.signal.aborted)setError(true)});
    return ()=>ctrl.abort();
  },[design,endpoint]);
  useEffect(()=>{
    if(qr!==undefined)return;
    QRCode.toDataURL(award.id?'https://etims--2027.vercel.app/certificate?id='+encodeURIComponent(award.id):'PREVIEW ONLY',{width:320,margin:3})
      .then(setCode).catch(()=>setError(true));
  },[award.id,qr]);
  const t=design || saved;
  if(error)return <p role="alert">Certificate artwork unavailable. Please reload to retry.</p>;
  if(!t)return <p role="status">Loading certificate…</p>;
  const y=t.y*10;
  const foot=1000-t.bottom*10;
  const x=t.x*14.14;
  const issued=award.issuedAt ? 'Issued '+new Date(award.issuedAt).toLocaleDateString('en-GB',{dateStyle:'long',timeZone:'Asia/Kolkata'}) : 'Preview only';
  return <div className="award-sheet custom-certificate">
    <svg style={{display:'block',width:'100%',height:'auto'}} viewBox="0 0 1414 1000" role="img" aria-label={'Certificate for '+award.fullName}>
      <image width="1414" height="1000" href={t.image} onLoad={onReady} onError={()=>setError(true)}/>
      <g textAnchor="middle" fill={t.color} fontFamily="Georgia,serif">
        <text x="707" y={y} fontSize={Math.min(62,1650/award.fullName.length)} fontWeight="bold">{award.fullName}</text>
        <text x="707" y={y+56} fontSize={Math.min(32,1750/(award.institution?.length||1))}>{award.institution}</text>
      </g>
      <g transform={'translate('+x+' '+foot+')'}>
        <rect x="-112" y="-94" width="224" height="188" rx="6" fill="white"/>
        <image x="-70" y="-94" width="140" height="140" href={qr??code}/>
        <text textAnchor="middle" y="59" fontSize="15" fill="#3e1422">{issued}</text>
        <text textAnchor="middle" y="80" fontFamily="monospace" fontSize="9" fill="#3e1422">{award.id || 'NOT VALID'}</text>
      </g>
    </svg>
  </div>
}
