/* Original UI; folder metadata is account-scoped, server actions remain unchanged. */
(() => {
 'use strict';
 const user=window.PterodactylUser;if(!user)return;
 let prefs={folders:[],assignments:[],collapsed:false,columns:1},ready=false,saving=false,folder='',revision=0;
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 function notice(message){let n=document.getElementById('orbit-notice');if(!n){n=el('div','orbit-notice');n.id='orbit-notice';n.setAttribute('role','status');document.body.append(n);}n.textContent=message;n.hidden=false;clearTimeout(notice.timer);notice.timer=setTimeout(()=>n.hidden=true,6000);}
 async function save(next){
  if(saving||!ready)return false;saving=true;
  try{const r=await fetch('/orbit/preferences',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json','X-CSRF-TOKEN':document.querySelector('meta[name="csrf-token"]')?.content||''},body:JSON.stringify(next)});const data=await r.json();if(!r.ok)throw Error(data.message||'Could not save.');prefs=data;revision++;enhance();return true;}catch(e){notice(e.message);return false;}finally{saving=false;}
 }
 function modal(title,build,submit){
  const dialog=el('dialog','orbit-dialog'),form=el('form'),error=el('p','orbit-error');error.setAttribute('role','alert');form.append(el('h2','',title));const read=build(form);form.append(error);
  const actions=el('div','orbit-dialog-actions'),cancel=el('button','','Cancel'),ok=el('button','orbit-primary','Save');cancel.type='button';cancel.onclick=()=>dialog.close();ok.type='submit';actions.append(cancel,ok);form.append(actions);dialog.append(form);document.body.append(dialog);
  form.onsubmit=async e=>{e.preventDefault();ok.disabled=true;try{if(await submit(read()))dialog.close();}catch(e){error.textContent=e.message;}finally{ok.disabled=false;}};dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();form.querySelector('input,select')?.focus();
 }
 function editFolder(existing){modal(existing?'Rename folder':'Create folder',form=>{const label=el('label','','Folder name'),input=el('input');input.required=true;input.maxLength=60;input.value=existing?.name||'';label.append(input);form.append(label);return()=>input.value.trim();},name=>{if(!name)throw Error('Enter a folder name.');return save({...prefs,folders:existing?prefs.folders.map(f=>f.id===existing.id?{...f,name}:f):[...prefs.folders,{id:crypto.randomUUID(),name}]});});}
 function moveServer(id,name){modal('Move '+name,form=>{const label=el('label','','Folder'),select=el('select'),root=el('option','','No folder');root.value='';select.append(root);prefs.folders.forEach(f=>{const o=el('option','',f.name);o.value=f.id;select.append(o);});select.value=prefs.assignments.find(a=>a.server===id)?.folder||'';label.append(select);form.append(label);return()=>select.value;},target=>save({...prefs,assignments:[...prefs.assignments.filter(a=>a.server!==id),...(target?[{server:id,folder:target}]:[])]}));}
 function rowId(row){return row.getAttribute('href')?.match(/\/server\/([a-f0-9-]+)/)?.[1]||'';}
 function shell(){
  const sidebar=document.querySelector('.sidebar');if(!sidebar)return;document.body.classList.toggle('orbit-collapsed',prefs.collapsed);document.documentElement.style.setProperty('--orbit-columns',String(prefs.columns));
  if(!sidebar.querySelector('.orbit-shell-actions')){
   const actions=el('div','orbit-shell-actions'),switcher=el('button','','⇄'),collapse=el('button','','‹');switcher.type=collapse.type='button';switcher.title='Switch server';switcher.setAttribute('aria-label','Switch server');switcher.onclick=()=>{location.href='/';};collapse.title='Toggle sidebar';collapse.setAttribute('aria-label','Toggle sidebar');collapse.onclick=()=>save({...prefs,collapsed:!prefs.collapsed});actions.append(switcher,collapse);sidebar.append(actions);
   const account=el('a','orbit-profile');account.href='/account';const avatar=el('span','orbit-avatar',(user.name_first||user.username||'V').slice(0,1).toUpperCase()),details=el('span','orbit-profile-info');details.append(el('strong','',user.username||user.name_first||'Account'),el('small','',user.email||''));account.append(avatar,details);sidebar.append(account);
  }
  for(const [selector,text] of [['#sidebarMainHome .wideSidebarSpan','Servers'],['#sidebarServerTerminal .wideSidebarSpan','Dashboard']]){const e=document.querySelector(selector);if(e&&e.textContent!==text)e.textContent=text;}
 }
 function dashboard(){
  const d=document.querySelector('.vh-dashboard'),list=d?.querySelector('.vh-server-list');if(!list)return;
  if(!d.querySelector('.orbit-dashboard-tools')){
   const tools=el('div','orbit-dashboard-tools'),search=el('input','orbit-search'),view=el('select','orbit-view');search.type='search';search.placeholder='Search servers on this page…';search.setAttribute('aria-label','Search servers on this page');search.oninput=filter;view.setAttribute('aria-label','Server card layout');[[1,'List'],[2,'2 columns'],[3,'3 columns']].forEach(([n,label])=>{const o=el('option','',label);o.value=n;view.append(o);});view.value=prefs.columns;view.onchange=()=>save({...prefs,columns:Number(view.value)});tools.append(search,view);list.before(tools);
   const folders=el('div','orbit-folders'),create=el('button','orbit-create-folder','＋ Create Folder'),back=el('button','orbit-folder-back'),empty=el('p','orbit-no-results','No matching servers on this page.');create.type=back.type='button';create.onclick=()=>editFolder();back.onclick=()=>{folder='';enhance();};empty.hidden=true;list.before(folders,create,back);list.after(empty);
  }
  const folders=d.querySelector('.orbit-folders');
  if(folders.dataset.revision!==String(revision)){
   folders.replaceChildren();prefs.folders.forEach(f=>{
    const row=el('div','orbit-folder'),open=el('button','orbit-folder-open'),icon=el('span','orbit-folder-icon','▰'),text=el('span');open.type='button';text.append(el('strong','',f.name),el('small','',prefs.assignments.filter(a=>a.folder===f.id).length+' servers'));open.append(icon,text);open.onclick=()=>{folder=f.id;enhance();};
    const rename=el('button','','✎'),remove=el('button','','×');rename.type=remove.type='button';rename.setAttribute('aria-label','Rename '+f.name);rename.title='Rename folder';rename.onclick=()=>editFolder(f);remove.setAttribute('aria-label','Remove folder '+f.name);remove.title='Remove folder';remove.onclick=()=>modal('Remove folder',form=>{form.append(el('p','','Remove “'+f.name+'”? Servers remain intact and return to the main list.'));return()=>null;},async()=>{const result=await save({...prefs,folders:prefs.folders.filter(x=>x.id!==f.id),assignments:prefs.assignments.filter(a=>a.folder!==f.id)});if(result&&folder===f.id){folder='';enhance();}return result;});row.append(open,rename,remove);folders.append(row);
   });folders.dataset.revision=String(revision);
  }
  list.querySelectorAll('.vh-server-row').forEach(row=>{if(row.querySelector('.orbit-move'))return;const id=rowId(row);if(!id)return;const name=row.querySelector('p')?.textContent||'server',button=el('button','orbit-move','▰');button.type='button';button.title='Move '+name+' to folder';button.setAttribute('aria-label',button.title);button.onclick=e=>{e.preventDefault();e.stopPropagation();moveServer(id,name);};row.append(button);});filter();
 }
 function filter(){const d=document.querySelector('.vh-dashboard');if(!d)return;const q=d.querySelector('.orbit-search')?.value.toLowerCase().trim()||'';let count=0;d.querySelectorAll('.vh-server-row').forEach(row=>{const assigned=prefs.assignments.find(a=>a.server===rowId(row))?.folder||'',show=(q?true:assigned===folder)&&row.textContent.toLowerCase().includes(q);row.classList.toggle('orbit-filtered',!show);if(show)count++;});const back=d.querySelector('.orbit-folder-back');if(back){back.hidden=!folder;const text='‹ All servers / '+(prefs.folders.find(f=>f.id===folder)?.name||'');if(back.textContent!==text)back.textContent=text;}const empty=d.querySelector('.orbit-no-results');if(empty)empty.hidden=count>0;}
 function enhance(){if(!ready)return;shell();dashboard();}
 fetch('/orbit/preferences',{credentials:'same-origin',headers:{Accept:'application/json'}}).then(async r=>{if(!r.ok)throw Error('Folder settings could not be loaded. Refresh to retry.');prefs=await r.json();ready=true;enhance();}).catch(e=>notice(e.message));
 let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;enhance();});}).observe(document.body,{childList:true,subtree:true});
})();
