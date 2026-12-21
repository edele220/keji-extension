
'use strict';
globalThis.KJ_UI=(root,opt={})=>{
const K=globalThis.KJ, api=K.api, h=K.esc, E=()=>new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric'}), panel=opt.mode!=='center';
const frame=document.createElement('div');frame.className='kj '+(panel?'panel':'center')+(opt.floating?' float':'');root.append(frame);
const display=document.createElement('div'), modal=document.createElement('dialog');
modal.className='modal';modal.setAttribute('aria-labelledby','keji-dialog-title');frame.append(display,modal);
let db=K.fresh(),st={},view=panel?'current':'overview', search='',videoSearch='',filter='pending',sel=null,edit=null,draft='',manualTime='',stateKey='',ownedTab=null,frozen=false,currentSet=null,assign=null,form='',capture='',lastTouch=0,down=0,busy=false,loadBusy=false,stopped=false,loadingData=true,debounce=null, exporting=0,exportBusy=false, progress=null,taskStatus='',msg='',modalAction=null,modalTrigger=null,modalRestore=true, renderTimer=null;
const call=async (m)=>{try{return await api.runtime.sendMessage({keji:true,...m})||{ok:false,error:'课记暂时没有响应。'};}catch{return {ok:false,error:'扩展已重载，请关闭并重新打开课记。'};}};
const Q=s=>display.querySelector(s);
const say=s=>{msg=s;const el=Q('#note-status');if(el)el.textContent=msg;};
function issue(title,s,button='',fn=null){modalTrigger=root.activeElement||document.activeElement;modalRestore=true;modalAction=fn;
 modal.innerHTML='<h2 id="keji-dialog-title">'+h(title)+'</h2><p>'+h(s)+'</p><div class="row"><button data-a="close" type="button">关闭</button>'+(button?'<button data-a="issue" type="button" class="primary">'+h(button)+'</button>':'')+'</div>';
 if(!modal.open)modal.showModal();modal.querySelector('[data-a=close]').focus();
}
modal.addEventListener('close',()=>{if(modalRestore&&modalTrigger?.isConnected)modalTrigger.focus();});
function maybe(){if(stopped)return;if(isEditing()){refreshPlay();return;}clearTimeout(renderTimer);renderTimer=setTimeout(render,40);}
function isEditing(){const el=root.activeElement||document.activeElement;return !!(el&&display.contains(el)&&el.matches('input,textarea,select'));}
function apply(d){if(!d)return;db=K.cleanStore(d);loadingData=false;maybe();}
const saved=(m)=>call({type:'change',...m});
async function change(m,quiet=false){const r=await saved(m);if(r.ok){apply(r.data);return r;}if(!quiet)issue('这次没有保存成功',r.error+'\n原资料没有被清空。');return r;}
async function load(){const r=await call({type:'data'});if(r.ok)apply(r.data);else say(r.error);}
function browserChange(x,a){if(a==='local'&&x[K.key])apply(x[K.key].newValue);}
api.storage.onChanged.addListener(browserChange);
async function bridge(cmd,arg){
 if(opt.local)return opt.local({cmd,arg});
 return call({type:'command',tabId:ownedTab,command:cmd,arg});
}
async function fetchState(force=false){
 if(!panel||stopped||loadBusy)return;
 loadBusy=true;
 try{
  if(!opt.local){const tabs=await api.tabs.query({active:true,currentWindow:true});const cur=tabs[0]?.id;if(cur!==ownedTab){flush();ownedTab=cur;frozen=false;manualTime='';stateKey='';}}
  if(frozen)return;
  const r=await bridge('status');const k=r?.ok?JSON.stringify([r.media?.id,r.has,r.ambiguous,r.choices,r.tracks?.map(x=>x.label),r.pending?.id]):String(r?.error);
  if(r?.blocked){frozen=true;st=r;issue('课记已暂停联动',r.error+'\n已保存的笔记不会被删除。');maybe();return;}
  if(k!==stateKey){if(st.media?.id&&r.media?.id!==st.media.id){flush();manualTime='';}stateKey=k;st=r;maybe();}
  else{st=r;refreshPlay();}
  if(force)maybe();
 }catch{say('未能读取当前播放器。');}finally{loadBusy=false;}
}
function fmtShortcut(id){return db.settings.keys[id]?h(db.settings.keys[id].replaceAll('+',' ')):'未绑定';}
function b(a,label,cls='',extra=''){return '<button type="button" data-a="'+h(a)+'" class="'+h(cls)+'" '+extra+'>'+h(label)+'</button>';}
function refreshPlay(){
 if(!panel)return;const r=Q('#seek'),t=Q('#time'),p=Q('[data-a=play]'),rate=Q('#rate'),sub=Q('#sub');
 if(r&&!down&&r!==root.activeElement&&r!==document.activeElement){r.max=st.duration||1;r.value=st.t??0;r.setAttribute('aria-valuetext',K.time(st.t)+' / '+K.time(st.duration));}
 if(r)r.style.setProperty('--keji-seek',(100*Number(r.value)/Math.max(1,Number(r.max)))+'%');
 if(t&&!down)t.textContent=K.time(st.t)+' / '+K.time(st.duration);
 if(p)p.textContent=st.paused?'播放':'暂停';if(rate&&rate!==document.activeElement&&rate!==root.activeElement)rate.value=String(st.rate);if(sub&&sub!==document.activeElement&&sub!==root.activeElement){const on=st.tracks?.find(x=>x.on);sub.value=on?String(on.i):'-1';}
 const l=Q('[data-a=loop]');if(l){l.innerHTML='<span aria-hidden="true">↻</span> '+(st.loop?.b!=null?'停止 A–B':st.loop?'设定终点 B':'循环片段');l.setAttribute('aria-pressed',String(!!st.loop));}const rLoop=Q('#loopRange');if(rLoop){rLoop.hidden=!st.loop;rLoop.textContent=st.loop?(st.loop.b==null?'A '+K.time(st.loop.a)+' · 等待 B':K.time(st.loop.a)+' – '+K.time(st.loop.b)):'';}
}
function noteKey(n){return 'n:'+n.id}
const course=id=>db.videos.find(x=>x.id===id);
function pool(){return [...db.videos.map(v=>({key:'v:'+v.id,type:'v',title:v.title,v,t:v.pos})),...db.notes.map(n=>({key:noteKey(n),type:'n',title:n.text||K.markName(db.settings,n.tag),v:course(n.video),t:n.t,n})),...db.tasks.map(n=>({key:'t:'+n.id,type:'t',title:n.text,v:course(n.video),t:null,n}))];}
function matches(r,q){return !q||[r.title,r.v?.title,r.v?.site,r.v?.part,r.n?.tag?K.markName(db.settings,r.n.tag)+' '+K.names[r.n.tag]:''].filter(Boolean).join(' ').toLowerCase().includes(q);}
function centreItems(){const p=pool(), tag=panel?'all':tagFilter;if(tag==='key')return p.filter(x=>x.type==='n'&&x.n.tag==='key');return p.filter(x=>x.type!=='v'&&(tag==='all'||(tag==='task'?x.type==='t':x.n.tag===tag))&&((filter==='done')?x.n.done:!x.n.done&&x.n.tag!=='key'));}
function assignments(key){
 if(assign!==key)return '';
 return '<div class="card">'+(db.sets.length?db.sets.map(s=>'<label class="row"><input type="checkbox" data-setid="'+h(s.id)+'" data-member="'+h(key)+'" '+(s.members.includes(key)?'checked':'')+'>'+h(s.name)+'</label>').join(''):'<p class="quiet">在「我的集合」创建一个集合。</p>')+b('closeAssign','完成')+'</div>';
}
function row(r,layout='center'){
 const n=r.n, key=r.key, more=layout==='center';
 const selc=sel===key?' is-selected':'';
 return '<article class="note'+selc+'" data-row="'+h(key)+'"><div class="row">'+(r.t===null?'':b('goto',K.time(r.t),'time','data-key="'+h(key)+'"'))+
 (r.type==='n'?'<span class="tag '+h(n.tag)+' '+markClass(n.tag)+'">'+h(K.markName(db.settings,n.tag))+'</span>':r.type==='t'?'<span class="tag">练习</span>':'')+
 (r.type!=='v'&&n.tag!=='key'?b('done',n.done?'撤销完成':'已复盘','fine','data-key="'+h(key)+'"'):'')+'</div>'+
 (r.type==='v'?'<div class="row spread"><strong>'+h(r.title)+'</strong>'+b('goto','继续 '+K.time(r.t),'primary','data-key="'+h(key)+'"')+'</div>':'<p>'+h(r.title)+'</p>')+
 '<p class="quiet">'+h(r.v?[r.v.site,r.v.part,r.type==='v'?'':r.v.title].filter(Boolean).join(' · '):'独立练习')+'</p>'+
 '<div class="row">'+(r.type==='n'?b('edit','编辑','fine','data-key="'+h(key)+'"'):'')+(more?b('assign','加入集合','fine','data-key="'+h(key)+'"'):'')+
 (r.type!=='v'?b('remove','删除','fine','data-key="'+h(key)+'"'):'')+'</div>'+assignments(key)+'</article>';
}
function editBox(){
 if(!edit)return '';
 const n=db.notes.find(x=>x.id===edit);
 return '<div class="card draft"><div class="row"><b>补写笔记</b><span class="quiet">'+(n?.t==null?'无时间点':h(K.time(n.t)))+'</span></div><textarea id="draft" aria-label="补写笔记" maxlength="1000" placeholder="我卡在哪里？">'+h(draft)+'</textarea><div class="row spread"><span class="quiet">Enter 保存 · Esc 不保存本次修改</span>'+b('save','保存','primary')+'</div></div>';
}
function notesFor(){return pool().filter(r=>r.type==='n'&&r.n.video===st.media?.id&&matches(r,videoSearch.toLowerCase()));}
const statusHtml=()=>'<p id="note-status" class="status" role="status">'+h(msg)+'</p><div id="xport" aria-live="polite" '+(progress?'':'hidden')+'>'+progressHtml()+'</div>';
function prefs(){
 return markSettings()+'<div class="section"><h2>外观与播放</h2><div class="row">'+b('theme',db.settings.dark?'切到日间':'切到夜间')+'<label>左右键步长 <select id="step">'+[3,5,10].map(n=>'<option value="'+n+'" '+(n===db.settings.step?'selected':'')+'>'+n+' 秒</option>').join('')+'</select></label></div>'+
 '<label>网页侧栏宽度 <input type="range" id="width" min="280" max="480" value="'+db.settings.width+'"></label><p class="quiet">浏览器原生侧栏用自己的拖拽边界。网页版可以收起或调宽。</p></div>'+
 '<div class="section"><h2>快捷键</h2><p class="quiet">播放器聚焦或支持的全屏场景：空格播放／暂停，Q／W／E 标记。</p><div class="keys">'+Object.keys(K.names).map(k=>'<span>'+h(markTitle(k))+'</span>'+b('capture',capture===k?'请按组合…':fmtShortcut(k),'fine','data-key="'+h(k)+'"')).join('')+'</div>'+b('resetKeys','恢复默认')+'</div>';
}

const tracksIcons={book:'<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M9 4v16m3-10h4m-4 4h3"/>',gear:'<path d="M7 3v3m0 4v11M17 3v11m0 4v3M4 8h6m4 8h6"/>',search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="M15 15l4 4"/>',more:'<path d="M4 12h1m6 0h1m6 0h1"/>',dash:'<path d="M4 5h7v7H4zm9 0h7v7h-7zm-9 9h7v5H4zm9 0h7v5h-7z"/>',folder:'<path d="M3 8a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'};
const ico=(k)=>'<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(tracksIcons[k]||'')+'</svg>';
const iconBtn=(a,k,title,attr='')=>'<button type="button" class="icon-btn" data-a="'+a+'" aria-label="'+h(title)+'" title="'+h(title)+'" '+attr+'>'+ico(k)+'</button>';
const brand=extra=>'<div class="brand-id"><span class="brandlogo">'+ico('book')+'</span><h1>课记</h1>'+extra+'</div>';
let toolsOpen=false, noteTools='', showSearch=false, colKey=null, tabHero=true, tagFilter='all';

const markTitle=k=>K.tags.includes(k)?K.markName(db.settings,k):K.names[k];
const markClass=k=>'m-color-'+K.markColor(db.settings,k);
const markColors={blush:'浅粉',sky:'雾蓝',oat:'暖杏',mint:'浅绿'};
async function saveMarks(m){
 const r=await change({op:'settings',settings:{...db.settings,marks:m}});
 if(r.ok){db=r.data;render();say('标记设置已保存。');}return r;
}
function markSettings(){
 const m=K.markConfig(db.settings.marks);
 return '<div class="section mark-config"><div class="row spread"><h2>标记按钮</h2>'+b('resetMarks','恢复默认','quiet-btn')+'</div>'+m.map((a,i)=>{
  const tag=h(a.tag),name=h(K.names[a.tag]);
  return '<div class="mark-config-row"><span class="tag '+markClass(a.tag)+'">'+name+'</span>'+
   '<label class="mark-name">显示名称<input class="m-input" data-mark-tag="'+tag+'" data-mark-field="label" maxlength="14" value="'+h(a.label)+'" aria-label="'+name+'的显示名称"></label>'+
   '<label>颜色<select data-mark-tag="'+tag+'" data-mark-field="color" aria-label="'+name+'的颜色">'+Object.entries(markColors).map(([k,n])=>'<option value="'+k+'" '+(a.color===k?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
   '<label class="m-visible"><input type="checkbox" data-mark-tag="'+tag+'" data-mark-field="visible" '+(a.visible?'checked':'')+'>显示</label>'+
   '<div class="row sort">'+b('markUp','↑','quiet-btn','data-key="'+tag+'" aria-label="上移'+name+'" '+(i===0?'disabled':''))+b('markDown','↓','quiet-btn','data-key="'+tag+'" aria-label="下移'+name+'" '+(i===m.length-1?'disabled':''))+'</div></div>';
 }).join('')+'<p class="quiet">隐藏后不会触发该标记的快捷键，旧笔记仍可查。</p></div>';
}
function reviewControls(){
 const allTags=[['all','全部'],...K.markConfig(db.settings.marks).map(x=>[x.tag,x.label]),['task','练习']];
 return '<div class="row spread c-filter"><div class="row">'+(tagFilter==='key'?'<strong>重点笔记</strong>':b('filter','未完成','quiet-btn','data-key="pending" aria-pressed="'+(filter==='pending')+'"')+b('filter','已完成','quiet-btn','data-key="done" aria-pressed="'+(filter==='done')+'"'))+'</div>'+
 b('newTask','＋ 新练习','quiet-btn')+'</div><div class="tag-filters row" aria-label="按标记筛选">'+allTags.map(([k,n])=>b('tagFilter',n,'quiet-btn','data-key="'+k+'" aria-pressed="'+(tagFilter===k)+'"')).join('')+'</div>';
}

function sideRow(r){
 const n=r.n, k=h(r.key), kind=K.markName(db.settings,n.tag), panelTime=r.t===null?'<span class="quiet">未记时间</span>':b('goto',K.time(r.t),'time','data-key="'+k+'"');
 return '<article class="note-row" data-row="'+k+'">'+panelTime+'<div><span class="tag '+h(n.tag)+'">'+h(kind)+'</span><p>'+h(r.title)+'</p></div>'+
 iconBtn('noteMenu','more','笔记操作','data-key="'+k+'" aria-expanded="'+(noteTools===r.key)+'"')+
 (noteTools===r.key?'<div class="row n-options">'+b('edit','编辑','quiet-btn','data-key="'+k+'"')+b('assign','加入合集','soft-primary','data-key="'+k+'"')+b('done',n.done?'撤销完成':'完成','quiet-btn','data-key="'+k+'"')+b('remove','删除','quiet-btn','data-key="'+k+'"')+'</div>':'')+'</article>';
}
function cRow(r){
 const k=h(r.key), type=r.type, n=r.n, badge=type==='n'?'<span class="tag '+h(n.tag)+' '+markClass(n.tag)+'">'+h(K.markName(db.settings,n.tag))+'</span>':type==='t'?'<span class="tag">练习</span>':'';
 return '<article class="c-entry" data-row="'+k+'"><div>'+
 '<div class="row">'+(type!=='v'&&r.t!==null?b('goto',K.time(r.t),'time','data-key="'+k+'"'):'')+badge+'</div>'+
 '<h3>'+h(r.title)+'</h3><p class="quiet">'+h(r.v?[r.v.site,r.v.part,type==='v'?'':r.v.title].filter(Boolean).join(' · '):'独立练习')+'</p></div>'+
 '<div class="actrow">'+(type==='v'?b('goto','继续 '+K.time(r.t),'soft-primary','data-key="'+k+'"'):'')+
 b('assign','＋ 加入合集','soft-primary','data-key="'+k+'"')+
 (type!=='v'&&n.tag!=='key'?b('done',n.done?'撤销':'□ 完成','quiet-btn','data-key="'+k+'"'):'')+
 (type!=='v'?iconBtn('noteMenu','more','条目操作','data-key="'+k+'" aria-expanded="'+(noteTools===r.key)+'"'):'')+
 (noteTools===r.key?'<div class="row">'+(type==='n'?b('edit','编辑','quiet-btn','data-key="'+k+'"'):'')+b('remove','删除','quiet-btn','data-key="'+k+'"')+'</div>':'')+'</div></article>';
}
function colTitle(key){return pool().find(x=>x.key===key);}
function openCollection(ref){
 if(!ref)return;colKey=ref.key;modalTrigger=[...display.querySelectorAll('[data-a=assign]')].find(e=>e.dataset.key===colKey)||(root.activeElement||document.activeElement);modalRestore=true;modalAction=null;
 const opts=db.sets.length?'<div class="opts">'+db.sets.map(s=>'<label><input name="targetSet" type="checkbox" value="'+h(s.id)+'" '+(s.members.includes(colKey)?'checked':'')+'>'+h(s.name)+'</label>').join('')+'</div>':'<p>还没有合集。输入名字，就能把当前条目一起放进去。</p>';
 modal.innerHTML='<form id="collect-form"><div class="row spread"><h2 id="keji-dialog-title">加入合集</h2>'+b('close','关闭','quiet-btn')+'</div><div class="context">'+h(ref.title)+'</div>'+opts+
 '<label class="form-field">合集名称'+(db.sets.length?'（如需新建）':'')+'<input id="collect-name" name="newName" maxlength="60" placeholder="例：Excel 数据汇报" '+(!db.sets.length?'required':'')+'></label>'+
 '<div id="collect-status" class="live" role="status"></div><div class="row buttons">'+b('close','取消','quiet-btn')+'<button type="submit" class="primary" id="collect-submit">'+(db.sets.length?'保存加入位置':'创建并加入')+'</button></div></form>';
 modal.showModal();const focus=!db.sets.length?modal.querySelector('#collect-name'):modal.querySelector('input[name=targetSet]');focus?.focus();
}
modal.addEventListener('input',e=>{if(e.target.id==='collect-name'){const b=modal.querySelector('#collect-submit');if(b)b.textContent=e.target.value.trim()?'创建并加入':db.sets.length?'保存加入位置':'创建并加入';}});
modal.addEventListener('submit',async e=>{
 if(e.target.id!=='collect-form')return;e.preventDefault();const form=e.target, button=form.querySelector('#collect-submit'), status=form.querySelector('#collect-status'),key=colKey;
 if(button.disabled||!key)return;const name=form.querySelector('#collect-name').value.trim(), ids=[...form.querySelectorAll('input[name=targetSet]:checked')].map(x=>x.value);
 if(!db.sets.length&&!name){status.textContent='请填写合集名称。';return;}
 button.disabled=true;try{const r=await saved({op:'collect',member:key,setIds:ids,name});if(!r.ok){status.textContent=r.error;return;}
  modalRestore=false;modal.close();db=r.data;render();
  [...display.querySelectorAll('[data-a=assign]')].find(x=>x.dataset.key===key)?.focus();
  say(name?'已加入「'+name+'」。':'已更新合集。');
 }finally{button.disabled=false;}
});
function panelHtml(){
 if(db.settings.fold&&opt.floating)return '<div class="row">'+b('fold','展开课记','soft-primary')+b('center','学习中心')+'</div>'+statusHtml();
 const ready=st.ok&&st.media&&!frozen, playable=ready&&st.has;
 const head='<div class="p-head"><div class="row spread brand">'+brand('')+'<div class="row">'+iconBtn('settings','gear','设置')+(opt.floating?b('fold','收起','quiet-btn'):'')+'</div></div><div class="p-tabs" role="tablist">'+['current','pending'].map(k=>b('view',k==='current'?'当前视频':'待复盘','','data-view="'+k+'" role="tab" aria-selected="'+(view===k)+'"')).join('')+'</div></div>';
 let body='';
 if(view==='settings')body=prefs();
 else if(view==='pending')body='<div class="notebox">'+(centreItems().slice(0,90).map(cRow).join('')||'<p class="quiet">还没有待复盘的记录。</p>')+'</div>'+editBox();
 else{
  body='<div class="p-context">'+(st.media?.site?'<span>'+h(st.media.site)+'</span>':'')+h(st.media?.part||'')+'</div><h2 class="p-title">'+h(st.media?.title||'当前视频')+'</h2>';
  if(!st.ok)body+='<p class="quiet">'+h(st.error||'在视频网页点击课记图标后开始。')+'</p>';
  if(frozen)body+='<div class="card">'+b('reconnect','我已在原网页处理，重新检测')+'</div>';
  else if(st.ambiguous)body+='<label>请选择当前播放器 <select id="selectPlayer"><option value="">选择播放器</option>'+st.choices.map(x=>'<option value="'+h(x.id)+'">'+h(x.label)+'</option>').join('')+'</select></label>';
  if(ready&&st.media.uncertain)body+='<div class="card"><label>确认章节，避免串集 <input id="chapter" maxlength="60" placeholder="例：第 3 章 / 第 2 节"></label> '+b('chapter','确认章节')+'</div>';
  if(st.pending&&st.media?.id===st.pending.id&&playable&&st.canSeek)body+='<div class="card">'+b('resumeTarget','跳到保存位置 '+K.time(st.pending.t),'soft-primary')+'</div>';
  else if(st.pending)body+='<p class="quiet">'+(st.courseSafe?'请用课程原播放器定位到 '+K.time(st.pending.t)+'。':'请先确认原课分集。')+'</p>';
  if(playable){
   body+='<section class="playercard" id="playerFocus" tabindex="0" aria-label="播放控制，空格播放或暂停"><div class="row"><h3>播放控制</h3></div>'+
    '<div class="bar" tabindex="0" id="seekbar" aria-label="进度条，左右键跳转，空格播放或暂停"><input id="seek" type="range" min="0" max="'+(st.duration||1)+'" value="'+(st.t??0)+'" step="0.1" aria-label="视频进度" '+(st.canSeek?'':'disabled')+'><output id="time">'+K.time(st.t)+' / '+K.time(st.duration)+'</output></div>'+
    '<div class="playerrow">'+b('back','−'+db.settings.step+' 秒','quiet-btn',st.canSeek?'':'disabled')+b('play',st.paused?'播放':'暂停','primary','title="空格：播放／暂停"')+b('ahead','+'+db.settings.step+' 秒','quiet-btn',st.canSeek?'':'disabled')+
    '<span class="spacer"></span><select aria-label="倍速" id="rate" '+(st.courseSafe?'disabled':'')+'>'+K.rates.map(n=>'<option '+(n===st.rate?'selected':'')+' value="'+n+'">'+n+'×</option>').join('')+'</select>'+
    '<select aria-label="字幕" id="sub"><option value="-1">关闭字幕</option>'+st.tracks.map(t=>'<option value="'+t.i+'" '+(t.on?'selected':'')+'>'+h(t.label)+'</option>').join('')+'</select></div>'+
    '<div class="row p-tools loop-row"><button type="button" class="loop-button" data-a="loop" aria-pressed="'+Boolean(st.loop)+'" '+(st.canSeek?'':'disabled')+'><span aria-hidden="true">↻</span> '+(st.loop?.b!=null?'停止 A–B':st.loop?'设定终点 B':'循环片段')+'</button><span id="loopRange" class="loop-badge" '+(st.loop?'':'hidden')+'></span>'+b('cue','导入字幕','subtitle-import')+'<input type="file" hidden id="cuefile" accept=".srt,.vtt"></div></section>';
  }else if(ready&&!st.media.uncertain)body+='<div class="card"><p class="quiet">可手动记下网页播放器显示的时间。</p><label>时间 <input id="manual" value="'+h(manualTime)+'" placeholder="12:43，可空" maxlength="15"></label></div>';
  const enabled=ready&&!st.media?.uncertain&&!st.ambiguous, n=notesFor();
  body+='<div class="row spread s-title"><b>快速标记</b></div><div class="marks">'+K.markConfig(db.settings.marks).filter(m=>m.visible).map(m=>'<button type="button" data-a="'+m.tag+'" class="'+markClass(m.tag)+'" '+(enabled?'':'disabled')+'><span>'+h(m.label)+'</span><kbd>'+fmtShortcut(m.tag)+'</kbd></button>').join('')+'</div>'+editBox()+
   '<section class="notebox"><div class="row spread s-title"><b>这节课的笔记'+(n.length?' · '+n.length:'')+'</b>'+iconBtn('noteSearch','search','搜笔记')+'</div>'+
   (showSearch?'<input id="vsearch" type="search" aria-label="搜笔记" value="'+h(videoSearch)+'" placeholder="搜笔记">':'')+
   '<div id="note-list" class="list">'+(n.length?n.map(sideRow).join(''):'<div class="n-empty"><span class="brandlogo">'+ico('book')+'</span><strong>还没记下第一条</strong><p class="quiet">想回看的地方，点一下上面的标记。</p></div>')+'</div></section>';
 }
 return '<div class="panel-shell">'+head+'<div class="p-body">'+body+statusHtml()+'</div><div class="p-foot">'+
 (toolsOpen?'<div class="menu" aria-label="工具">'+b('md','导出 Markdown','quiet-btn')+b('export','备份 JSON','quiet-btn')+'</div>':'')+
 '<div class="row spread"><button class="quiet-btn foot-link" type="button" data-a="center">'+ico('dash')+'学习中心 ↗</button>'+iconBtn('toolsMenu','more','更多工具','aria-expanded="'+toolsOpen+'"')+'</div></div></div>';
}
function centerHtml(){
 const t=search.trim().toLowerCase(), p=pool(), set=db.sets.find(s=>s.id===currentSet), recent=p.filter(x=>x.type==='v').sort((a,b)=>b.v.at-a.v.at),latest=recent[0];
 const renderRows=arr=>arr.length?arr.slice(0,500).map(cRow).join(''):'<p class="quiet n-empty">这里还没有符合条件的记录。</p>';
 const setRows=arr=>arr.map(s=>'<div class="row spread collection-entry"><strong>'+h(s.name)+'</strong><div class="row"><span class="quiet">'+s.members.length+' 项</span>'+b('setOpen','打开 →','quiet-btn','data-key="'+h(s.id)+'"')+'</div></div>').join('');
 let x='',f='';
 if(t){x='<h3>搜索结果</h3>'+renderRows(p.filter(r=>matches(r,t)))+setRows(db.sets.filter(s=>s.name.toLowerCase().includes(t)));}
 else if(view==='recent')x=renderRows(recent);
 else if(view==='sets')x=set?'<div class="row c-filter">'+b('allSets','← 返回合集','quiet-btn')+b('rename','重命名','quiet-btn')+b('deleteSet','删除合集','quiet-btn')+'</div><h3>'+h(set.name)+'</h3>'+renderRows(set.members.map(key=>p.find(r=>r.key===key)).filter(Boolean)):'<div class="row spread c-filter"><b>我的合集</b>'+b('newSet','＋ 新建合集','soft-primary')+'</div>'+(setRows(db.sets)||'<p class="quiet n-empty">还没有合集。也可以从任一条记录当场新建。</p>');
 else if(view==='settings')x='<div class="settings-page">'+prefs()+'<div class="section"><h2>本机数据</h2><div class="row">'+b('export','导出备份','soft-primary')+b('import','导入备份')+'<input id="backupfile" type="file" accept=".json" hidden></div></div></div>';
 else x=reviewControls()+renderRows(centreItems());
 if(form){const task=form==='task';f='<form id="form" class="card"><label>'+(task?'练习名称':'合集名称')+' <input id="name" required maxlength="'+(task?160:60)+'" value="'+h(form==='rename'?set?.name:'')+'"></label>'+
  (task?' <label>关联课节 <select id="taskVideo"><option value="">不关联</option>'+db.videos.map(v=>'<option value="'+h(v.id)+'">'+h(v.title+' '+v.part)+'</option>').join('')+'</select></label>':'')+
  ' <button type="submit" class="primary">保存</button> '+b('cancelForm','取消','quiet-btn')+'</form>';}
 const nav='<div class="c-tabs" role="tablist">'+Object.entries({overview:'待复盘',sets:'合集',recent:'全部记录'}).map(([k,v])=>b('view',v,'','data-view="'+k+'" role="tab" aria-selected="'+(view===k)+'"')).join('')+'</div>';
 const resume=latest?'<div class="c-resume"><div><span class="quiet">接着看 · 上次看到 '+K.time(latest.t)+'</span><h3>'+h(latest.title)+'</h3><p class="v-meta">'+h([latest.v.site,latest.v.part].filter(Boolean).join(' · '))+'</p></div>'+b('goto','继续学习 →','soft-primary','data-key="'+h(latest.key)+'"')+'</div>':'<div class="c-resume"><p class="quiet">还没有学习记录。在视频侧栏记一个卡点，或者点「保留此课」。</p></div>';
 return '<div class="cv"><div class="center-top">'+brand('<small>／ 学习中心</small>')+'<div class="row"><input id="search" type="search" maxlength="120" aria-label="全局搜索" placeholder="搜课程、笔记、合集" value="'+h(search)+'">'+iconBtn('settings','gear','设置')+'</div></div>'+
   '<div class="c-intro"><h2>'+(view==='settings'?'设置':'学习中心')+'</h2></div>'+
   (view==='settings'||t?'':resume)+nav+'<div id="center-content">'+f+x+editBox()+'</div>'+statusHtml()+'</div>';
}

function render(){
 if(stopped)return;if(modal.open){refreshPlay();return;}
 const prevScroll=Q('.p-body')?.scrollTop||0;
 if(!opt.floating)document.documentElement.dataset.kejiTone=db.settings.dark?'dark':'light';
 const el=root.activeElement||document.activeElement,id=el?.id,pos=el?.selectionStart,end=el?.selectionEnd;
 frame.classList.toggle('dark',db.settings.dark);frame.classList.toggle('fold',panel&&opt.floating&&db.settings.fold);
 if(opt.floating){root.host.style.width=(db.settings.fold?154:db.settings.width)+'px';root.host.style.maxWidth='calc(100vw - 24px)';}
 display.innerHTML=(opt.floating?b('size','↔','grip','aria-label="侧栏宽度，左右键调整"'):'')+(panel?panelHtml():centerHtml());
 if(Q('.p-body'))Q('.p-body').scrollTop=prevScroll;
 if(['search','vsearch','draft','name','manual'].includes(id)){const newEl=Q('#'+id);if(newEl){newEl.focus();if(pos!==null&&pos!==undefined)try{newEl.setSelectionRange(pos,end)}catch{}}}
 refreshPlay();
}
function begin(id){
 const n=db.notes.find(n=>n.id===id);if(!n)return;
 if(edit&&edit!==id)flush();edit=id;draft=db.drafts.find(x=>x.note===id)?.text??n.text;render();Q('#draft')?.focus();
}
function flush(){
 if(!edit)return;clearTimeout(debounce);const id=edit,s=draft;
 saved({op:'draft',id,text:s}).then(r=>{if(!r.ok)say('草稿还在此页，未能写入本机。');});
}
async function finish(save){
 if(!edit)return;clearTimeout(debounce);
 const id=edit;const r=await saved({op:save?'note':'draft',id,text:save?draft:''});
 if(!r.ok){issue('这条补写未保存',r.error+'\n请复制草稿后再离开。','回到草稿',()=>Q('#draft')?.focus());return;}
 edit=null;draft='';db=r.data;render();Q(panel?'#seekbar':'#search')?.focus();
}
async function applyAct(op,arg={}){
 if(busy)return;busy=true;
 try{const r=await bridge('act',{op,media:st.media?.id,...arg});if(!r.ok){if(r.blocked){frozen=true;st=r;issue('课记已暂停联动',r.error);}else{say(r.error);if(op==='importCue')issue('字幕没有导入',r.error,'重新选择',()=>Q('#cuefile')?.click());}return r;}st=r;maybe();return r;}
 finally{busy=false;}
}
function parseManual(s){
 const t=s.trim();if(!t)return null;if(!/^(?:\d{1,3}:)?[0-5]?\d:[0-5]\d$/.test(t))return NaN;
 return t.split(':').reduce((a,b)=>a*60+Number(b),0);
}
async function mark(tag){
 const r=await bridge('status');if(!r.ok){say(r.error);return;}
 if(!r.media?.id||r.media.uncertain||r.ambiguous){say('请先选择播放器或明确章节。');return;}
 const t=r.has?r.t:parseManual(manualTime);if(Number.isNaN(t)){say('请填写 MM:SS，或留空仅记文字。');return;}
 if(edit)flush();
 const savedR=await change({op:'mark',tag,media:r.media,time:t});
 if(savedR.ok){st=r;view='current';db=savedR.data;begin(savedR.id);say('时间点已记下。可随时补写。');}
}
function progressHtml(){
 if(!progress)return '';return '<div class="card"><div class="row spread"><strong>'+h(progress.stage)+'</strong>'+(exportBusy?b('cancelExport','取消','fine'):'')+'</div>'+
 (progress.level!==null?'<progress max="6" '+(progress.level===undefined?'':'value="'+progress.level+'"')+' aria-label="备份准备进度"></progress>':'')+
 '<p class="quiet">'+h(progress.text)+'</p></div>';
}
function upd(p){progress=p;const n=Q('#xport');if(n){n.hidden=false;n.innerHTML=progressHtml();}}
const yieldPaint=()=>new Promise(r=>setTimeout(r,65));
async function download(kind){
 if(exportBusy)return;
 const job=++exporting;exportBusy=true;
 upd({stage:'准备本机数据',text:'你可以在文件交给浏览器之前取消。'});
 try{
  let output,file;await yieldPaint();if(job!==exporting)return;
  if(kind==='md'){
    const rows=panel?notesFor():pool().filter(x=>x.type==='n');
    const md=x=>String(x??'').replace(/[\r\n]+/g,' ').replace(/[\\&<>"'*\u0060_\[\]#~|!]/g,c=>'\\'+c);
    output='# 课记笔记\n\n'+rows.map(r=>'- '+(r.t===null?'':K.time(r.t)+' ')+'【'+K.markName(db.settings,r.n.tag)+'】'+md(r.title)+'（'+md(r.v?.title)+'）').join('\n');file='课记-笔记.md';
  }else{
    const snapshot=db, body={v:1};let n=0;
    for(const k of ['videos','notes','tasks','sets','settings','drafts']){if(job!==exporting)return;body[k]=JSON.parse(JSON.stringify(snapshot[k]));upd({stage:'生成文件 · '+(++n)+' / 6 组资料',level:n,text:'显示的是本机备份准备进度。'});await yieldPaint();}
    output=JSON.stringify({format:K.fmt,data:body},null,2);file='课记-备份.json';
  }
  if(job!==exporting)return;
  const blob=new Blob([output],{type:kind==='md'?'text/markdown;charset=utf-8':'application/json'}), url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download=file;frame.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  exportBusy=false;upd({stage:'已发起浏览器下载',level:null,text:'请在浏览器下载列表确认保存结果。原笔记没改变。'});
 }catch{exportBusy=false;upd({stage:'没能生成文件',level:null,text:'请重试。'});issue('文件未导出','没有确认浏览器成功保存。原笔记仍在。','重试',()=>download(kind));}
 finally{if(job===exporting)exportBusy=false;}
}
async function goto(r){
 if(!r?.v){say('这条练习不关联视频。');return;}
 if(panel&&st.media?.id===r.v.id&&r.t!==null&&st.has){await applyAct('seek',{t:r.t});return;}
 if(panel){const ok=await call({type:'video',id:r.v.id,time:r.t??r.v.pos});say(ok.ok?'已打开原课。请在新标签页点击课记，再确认回看位置。':ok.error);return;}
 const ok=await call({type:'video',id:r.v.id,time:r.t??r.v.pos});say(ok.ok?'已打开原课。请在新标签页点击课记，再确认回看位置。':ok.error);
}
async function act(a,el){
 const k=el?.dataset.key||sel,r=k?pool().find(x=>x.key===k):null, v=el?.dataset.view;
 if(K.tags.includes(a)){if(!K.markShown(db.settings,a))return;return mark(a);}
 if(a==='tagFilter'){tagFilter=k;render();const next=display.querySelector('[data-a=tagFilter][data-key="'+CSS.escape(k)+'"]');next?.focus();return;}
 if(a==='markUp'||a==='markDown'){const m=K.markConfig(db.settings.marks),i=m.findIndex(x=>x.tag===k),next=i+(a==='markUp'?-1:1);if(i>=0&&next>=0&&next<m.length){[m[i],m[next]]=[m[next],m[i]];await saveMarks(m);}return;}
 if(a==='resetMarks'){await saveMarks(K.markConfig());return;}
 if(a==='theme'||a==='fold'){const field=a==='theme'?'dark':'fold';await change({op:'settings',settings:{...db.settings,[field]:!db.settings[field]}});return;}
 if(a==='view'||a==='settings'){view=a==='settings'?(view==='settings'?(panel?'current':'overview'):'settings'):v;search='';form='';capture='';assign=null;currentSet=null;msg='';if(!exportBusy)progress=null;render();return;}
 if(a==='center'){await call({type:'center'});return;}
 if(a==='chapter'){const x=Q('#chapter')?.value||'';if(!x.trim()){say('请填章节名称。');return;}const z=await bridge('chapter',{value:x});st=z;render();return;}
 if(a==='reconnect'){frozen=false;const z=await bridge('status');if(z.blocked){frozen=true;say('此标签页已经停止联动。请刷新已处理的网页，再点击课记。');}else{st=z;render();}return;}
 if(a==='play'||a==='loop'){const z=await applyAct(a);if(a==='loop'&&z?.ok)say(z.loop?.b!=null?'循环已开启。':z.loop?'已记起点 A，移动到终点后再点一次。':'循环已关闭。');return z;}
 if(a==='back'||a==='ahead'){if(st.courseSafe){say('请用课程原播放器定位，课记只记录时间。');return;}}if(a==='back'||a==='ahead')return applyAct('step',{dir:a==='back'?-1:1});
 if(a==='resumeTarget'){const x=await bridge('resume',{id:st.pending?.id,t:st.pending?.t});say(x.ok?'已定位。可按播放继续。':x.error);return;}
 if(a==='faster'||a==='slower'){const idx=K.rates.indexOf(st.rate);return applyAct('rate',{rate:K.rates[Math.max(0,Math.min(K.rates.length-1,idx+(a==='faster'?1:-1)))]});}
 if(a==='sub')return applyAct('subtitle',{i:st.tracks?.some(t=>t.on)?-1:(st.tracks?.[0]?.i??-1)});
 if(a==='cue'){Q('#cuefile')?.click();return;}
 if(a==='keep'){if(st.media&&!st.media.uncertain)await change({op:'keep',media:st.media,time:st.t});return;}
 if(a==='prev'||a==='next'){const arr=(panel&&view==='current'?notesFor():centreItems());if(!arr.length)return;const i=arr.findIndex(x=>x.key===sel);sel=arr[i<0?0:(i+(a==='prev'?-1:1)+arr.length)%arr.length].key;render();Q('[data-row="'+CSS.escape(sel)+'"] button')?.focus();return;}
 if(a==='goto'||a==='jump'){if(r){sel=r.key;return goto(r);}return;}
 if(a==='edit'){if(r?.type==='n')begin(r.n.id);return;}
 if(a==='save')return finish(true);
 if(a==='done'&&r?.n){await change({op:'done',kind:r.type,id:r.n.id});return;}
 if(a==='remove'&&r?.n){issue('删除该条记录？','删除后也会从各集合移除。','删除',async()=>{if(edit===r.n.id){edit=null;draft='';}await change({op:'remove',kind:r.type,id:r.n.id});});return;}
 if(a==='newSet'||a==='rename'||a==='newTask'){form=a==='newTask'?'task':a==='rename'?'rename':'set';if(a==='newSet'){view='sets';currentSet=null;}render();Q('#name')?.focus();return;}
 if(a==='cancelForm'){form='';render();return;}
 if(a==='setOpen'||a==='allSets'){currentSet=a==='allSets'?null:k;search='';view='sets';form='';render();return;}
 if(a==='deleteSet'){const id=currentSet;issue('删除集合？','原笔记、练习和视频不会被删除。','删除集合',async()=>{await change({op:'remove',kind:'set',id});currentSet=null;render();});return;}
 if(a==='assign'){openCollection(r);return;}if(a==='noteMenu'){noteTools=noteTools===k?'':k;render();return;}if(a==='toolsMenu'){toolsOpen=!toolsOpen;render();return;}if(a==='noteSearch'){showSearch=!showSearch;if(!showSearch)videoSearch='';render();if(showSearch)Q('#vsearch')?.focus();return;}
 if(a==='filter'){filter=k;render();return;}
 if(a==='capture'){capture=k;render();Q('[data-a=capture][data-key="'+CSS.escape(k)+'"]')?.focus();return;}
 if(a==='resetKeys'){await change({op:'settings',settings:{...db.settings,keys:K.defaults}});return;}
 if(a==='md'||a==='export')return download(a);
 if(a==='cancelExport'){exporting++;exportBusy=false;upd({stage:'已取消导出',level:null,text:'没有发起下载；原笔记未改变。'});return;}
 if(a==='import'){Q('#backupfile')?.click();return;}
}
display.addEventListener('click',e=>{const el=e.target.closest('button[data-a]');if(el)Promise.resolve(act(el.dataset.a,el)).catch(()=>say('操作未完成。'));});
modal.addEventListener('click',e=>{const a=e.target.closest('button')?.dataset.a;if(a==='close')modal.close();if(a==='issue'){modalRestore=false;modal.close();const fn=modalAction;modalAction=null;Promise.resolve(fn?.()).catch(()=>say('操作未完成。'));}});
display.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229||modal.open)return;
 const id=e.target.id;if(e.target.dataset.markField==='label'&&e.key==='Enter'){e.preventDefault();e.target.blur();return;}
 if(capture){e.preventDefault();if(e.key==='Escape'){capture='';render();return;}if(e.key===' '||e.key==='Spacebar'||e.code==='Space'){issue('快捷键冲突','空格已经用于播放器的播放／暂停，请选另一个键。');return;}const c=e.key==='Backspace'?'':K.combo(e);if(e.key!=='Backspace'&&!c){say('可用单字母，或带 Ctrl、Alt、Meta 的组合键。');return;}
 const k=capture,conflict=c&&Object.entries(db.settings.keys).find(([i,v])=>i!==k&&v===c);if(conflict){issue('快捷键冲突',c+' 已用于「'+markTitle(conflict[0])+'」。原设置没变。');return;}capture='';change({op:'settings',settings:{...db.settings,keys:{...db.settings.keys,[k]:c}}});return;}
 if(id==='draft'){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();finish(true);}else if(e.key==='Escape'){e.preventDefault();finish(false);}return;}
 if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.repeat&&(e.key===' '||e.key==='Spacebar'||e.code==='Space')&&(id==='seek'||id==='seekbar'||id==='playerFocus')){e.preventDefault();e.stopPropagation();applyAct('play');return;}
 if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&(id==='seek'||id==='seekbar'||e.target.dataset.a==='size')){
  e.preventDefault();if(e.target.dataset.a==='size'){change({op:'settings',settings:{...db.settings,width:db.settings.width+(e.key==='ArrowLeft'?10:-10)}});}
  else applyAct('step',{dir:e.key==='ArrowLeft'?-1:1});return;
 }
 if(e.target.matches('input,textarea,select,[contenteditable]')||e.repeat)return;
 const q=K.combo(e),k=q&&Object.keys(db.settings.keys).find(a=>db.settings.keys[a]===q);if(/^[A-Z]$/.test(q)&&(!panel||view==='settings'))return;if(k){e.preventDefault();e.stopPropagation();act(k).catch(()=>{});}
});
display.addEventListener('pointerdown',e=>{
 const z=e.target.closest('[data-a=size]');
 if(z&&opt.floating){z.setPointerCapture(e.pointerId);const x=e.clientX,start=db.settings.width;
  z.onpointermove=m=>{root.host.style.width=Math.min(480,Math.max(280,start+x-m.clientX))+'px';};
  z.onpointerup=m=>{z.onpointermove=null;change({op:'settings',settings:{...db.settings,width:start+x-m.clientX}});};
 }else if(e.target.id==='seek'){down=1;const clear=()=>{down=0;};root.host?.ownerDocument?.defaultView?.addEventListener('pointerup',clear,{once:true});document.defaultView?.addEventListener('pointerup',clear,{once:true});}
});
display.addEventListener('input',e=>{
 const id=e.target.id,x=e.target.value;
 if(id==='draft'){draft=x;clearTimeout(debounce);debounce=setTimeout(flush,420);}
 if(id==='search'){search=x;render();}
 if(id==='vsearch'){videoSearch=x;const a=Q('#note-list');if(a)a.innerHTML=notesFor().map(sideRow).join('')||'<p class="quiet n-empty">没有匹配的笔记。</p>';}
 if(id==='manual')manualTime=x;
 if(id==='seek'){e.target.style.setProperty('--keji-seek',(100*Number(e.target.value)/Math.max(1,Number(e.target.max)))+'%');const t=Q('#time');if(t)t.textContent=K.time(Number(x))+' / '+K.time(st.duration);}
});
display.addEventListener('change',async e=>{
 const id=e.target.id,x=e.target.value;
 if(e.target.dataset.markTag){const mods=K.markConfig(db.settings.marks),m=mods.find(v=>v.tag===e.target.dataset.markTag),field=e.target.dataset.markField;if(!m)return;
  if(field==='label')m.label=K.text(x,14)||K.names[m.tag];else if(field==='color')m.color=x;else if(field==='visible'){m.visible=e.target.checked;if(!mods.some(n=>n.visible)){e.target.checked=true;say('至少保留一个标记按钮。');return;}}else return;
  await saveMarks(mods);return;}
 if(id==='seek'){down=0;await applyAct('seek',{t:Number(x)});}
 if(id==='rate')await applyAct('rate',{rate:Number(x)});
 if(id==='sub')await applyAct('subtitle',{i:Number(x)});
 if(id==='selectPlayer'&&x)await applyAct('select',{id:x});
 if(id==='step')await change({op:'settings',settings:{...db.settings,step:Number(x)}});
 if(id==='width')await change({op:'settings',settings:{...db.settings,width:Number(x)}});
 if(e.target.dataset.setid)await change({op:'member',id:e.target.dataset.setid,member:e.target.dataset.member,add:e.target.checked});
 if(id==='cuefile'||id==='backupfile'){
   const f=e.target.files[0];e.target.value='';if(!f)return;
   try{
    if(id==='cuefile'){if(f.size>1500000){issue('字幕文件太大','请选择 1.5 MB 内的字幕。');return;}await applyAct('importCue',{body:await f.text()});}
    else{
     if(f.size>7000000)throw Error();const x=JSON.parse(await f.text());if(x?.format!==K.fmt||x.data?.v!==1)throw Error();const d=K.cleanStore(x.data);
     issue('合并这个备份？','找到 '+d.notes.length+' 条笔记、'+d.videos.length+' 个视频和 '+d.sets.length+' 个集合。已存在的笔记不会被覆盖。','合并',()=>change({op:'import',file:x}));
    }
   }catch{issue('文件未导入','文件无法读取或格式不正确。原记录未更改。');}
 }
});
display.addEventListener('submit',async e=>{if(e.target.id!=='form')return;e.preventDefault();const t=Q('#name')?.value.trim();if(!t)return;const r=await change(form==='task'?{op:'task',text:t,video:Q('#taskVideo')?.value}:{op:'set',id:form==='rename'?currentSet:'',name:t});if(r.ok){form='';render();}});
const timer=panel?setInterval(fetchState,1100):null;
if(panel)fetchState(true);load();render();
return {notify:say,openDraft:async id=>{await load();begin(id);},fold:()=>act('fold'),stop(){flush();stopped=true;clearInterval(timer);clearTimeout(debounce);clearTimeout(renderTimer);api.storage.onChanged.removeListener(browserChange);frame.remove();}};
};
