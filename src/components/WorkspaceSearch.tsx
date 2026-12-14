import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, FileText, Search, User, X } from 'lucide-react';
import type { StoredDelegate, StoredSubmission } from '../types';
import type { DashboardView } from './DashboardLayout';

export interface RecordSearch {
  delegates: StoredDelegate[];
  submissions: StoredSubmission[];
  openRecord: (target:{type:'delegate'|'submission';id:string})=>void;
}

export default function WorkspaceSearch({sections,navigate,delegates,submissions,openRecord}:RecordSearch & {
  sections:{id:DashboardView;label:string;icon:typeof Search}[];
  navigate:(id:DashboardView)=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const field=useRef<HTMLInputElement>(null);
  const [query,setQuery]=useState('');
  const [index,setIndex]=useState(0);
  function show(){
    setQuery('');setIndex(0);
    dialog.current?.showModal();
    field.current?.focus();
  }
  useEffect(()=>{
    const shortcut=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();
        if(dialog.current?.open)dialog.current.close();
        else if(!document.querySelector('[aria-modal=true],dialog[open]'))show();
      }
    };
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[]);
  const q=query.trim().toLowerCase();
  const match=(...parts:unknown[])=>parts.join(' ').toLowerCase().includes(q);
  const items=sections.filter(s=>match(s.label,s.id)).map(s=>({
    title:s.label,detail:'Section',Icon:s.icon,go:()=>navigate(s.id)
  }));
  if(q){
    for(const d of delegates.filter(d=>match(d.fullName,d.email,d.delegateId,d.certificate?.id,d.utrNumber)).slice(0,6)){
      items.push({title:d.fullName,detail:d.delegateId,Icon:User,go:()=>openRecord({type:'delegate',id:d.delegateId})});
    }
    for(const s of submissions.filter(s=>match(s.trackingId,s.authorName,s.paperTitle)).slice(0,6)){
      items.push({title:s.paperTitle,detail:'Paper · '+s.trackingId,Icon:FileText,go:()=>openRecord({type:'submission',id:s.trackingId})});
    }
  }
  const active=Math.min(index,items.length-1);
  function choose(i:number){
    if(!items[i])return;
    dialog.current?.close();
    items[i].go();
  }
  useEffect(()=>{dialog.current?.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'})},[active,query]);
  return <>
    <button className="desk-find" title="Search workspace (Ctrl or ⌘ K)" aria-label="Search workspace" onClick={show}>
      <Search size={16}/><span>Search</span><kbd>Ctrl K</kbd>
    </button>
    <dialog className="desk-dialog" ref={dialog} aria-label="Search workspace" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <div>
        <div className="flex items-center gap-3 border-b border-stone-200 p-4">
          <Search size={19}/>
          <input ref={field} role="combobox" aria-label="Find section or record" aria-expanded="true" aria-controls="desk-options"
            aria-activedescendant={active>=0?'option-'+active:undefined}
            className="min-w-0 flex-1 outline-none" placeholder="Find a section or record" value={query}
            onChange={e=>{setQuery(e.target.value);setIndex(0)}}
            onKeyDown={e=>{
              if(e.key==='Enter'){e.preventDefault();choose(active)}
              if(items.length && ['ArrowDown','ArrowUp'].includes(e.key)){
                e.preventDefault();setIndex((active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length);
              }
            }}/>
          <button aria-label="Close search" onClick={()=>dialog.current?.close()}><X size={19}/></button>
        </div>
        <div id="desk-options" role="listbox">
          {items.map(({Icon,title,detail},i)=><button type="button" key={i} id={'option-'+i} role="option" tabIndex={-1}
            aria-selected={active===i} onClick={()=>choose(i)}>
            <Icon size={17}/><span className="min-w-0 flex-1 truncate">{title}</span><small>{detail}</small><ArrowUpRight size={14}/>
          </button>)}
          {!items.length && <p className="p-5 text-sm">No matches. Try a shorter name or ID.</p>}
        </div>
        <p className="border-t border-stone-200 px-5 py-3 text-xs text-stone-600">
          {q?'↑ ↓ to move · Enter to open · Esc to close':'Sections'+(delegates.length?' · Delegates · Certificate IDs':'')+(submissions.length?' · Manuscripts':'')}
        </p>
      </div>
    </dialog>
  </>;
}
