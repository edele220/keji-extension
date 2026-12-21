
'use strict';
if(!globalThis.KJ&&typeof importScripts==='function')importScripts('core.js','style.js');
const K=globalThis.KJ, api=K.api||globalThis.chrome, pending=new Map();
try{api.storage.local.setAccessLevel?.({accessLevel:'TRUSTED_CONTEXTS'}).catch(()=>{});}catch{}
const error=e=>({ok:false,error:e});
async function pendingGet(id){if(!Number.isInteger(id))return null;try{if(api.storage.session){const k='return:'+id,r=await api.storage.session.get(k);return r[k]||null;}}catch{}return pending.get(id)||null;}
async function pendingPut(id,p){if(!Number.isInteger(id))return;pending.set(id,p);try{await api.storage.session?.set({['return:'+id]:p});}catch{}}
async function pendingDrop(id){pending.delete(id);try{await api.storage.session?.remove('return:'+id);}catch{}}
let queue=Promise.resolve();
async function read(){const r=await api.storage.local.get(K.key);return K.cleanStore(r[K.key]);}
function write(fn){
 const run=queue.catch(()=>{}).then(async()=>{const d=await read(),result=fn(d);if(result?.error)return error(result.error);const data=K.cleanStore(result?.next||d);await api.storage.local.set({[K.key]:data});return {ok:true,data,id:result?.id};});
 queue=run;return run.catch(()=>error('本机保存失败。请保留当前页面，复制草稿或稍后重试。'));
}
async function active(){const r=await api.tabs.query({active:true,currentWindow:true});return r[0]?.id;}
async function bridge(id,msg){if(!Number.isInteger(id))return error('无法取得当前标签页。');try{const r=await api.tabs.sendMessage(id,{kejiBridge:true,...msg},{frameId:0});return r||error('请在视频网页点击一次课记图标。');}catch{return error('请在视频网页点击一次课记图标。该网页可能不支持接入。');}}
function safeManual(raw){const p=K.page(raw?.url);return p&&typeof raw?.id==='string'?{id:K.text(raw.id,2000),url:p.url,site:p.site,title:K.text(raw.title,140),part:K.text(raw.part,60),pos:0,at:Date.now()}:null;}
function mutate(d,m){
 const key=String(m.id||''), note=d.notes.find(n=>n.id===key),task=d.tasks.find(t=>t.id===key),set=d.sets.find(s=>s.id===key);
 switch(m.op){
 case 'mark': case 'keep': {
   if(m.op==='mark'&&!K.markShown(d.settings,m.tag))return {error:'这个标记已隐藏。可到设置重新显示。'};
   const v=safeManual(m.media);if(!v||!v.id)return {error:'不能确认这节课。请重新选择视频或填写章节名。'};
   let prev=d.videos.find(x=>x.id===v.id);if(!prev){if(d.videos.length>=1000)return {error:'记录已达容量，请先备份。'};d.videos.unshift(v);prev=v;}prev.at=Date.now();if(Number.isFinite(m.time))prev.pos=K.seconds(m.time);
   if(m.op==='mark'){if(!K.tags.includes(m.tag)||d.notes.length>=3500)return {error:'标记无效或笔记已达容量。'};const id=K.unique();d.notes.unshift({id,video:v.id,t:m.time===null?null:K.seconds(m.time),tag:m.tag,text:K.text(m.text,1000),done:false,at:Date.now()});return {id};}break;
 }
 case 'position': {const v=d.videos.find(x=>x.id===key);if(v&&typeof m.time==='number'&&m.time>=0)v.pos=K.seconds(m.time);break;}
 case 'draft': if(note){d.drafts=d.drafts.filter(x=>x.note!==key);if(typeof m.text==='string'&&m.text)d.drafts.unshift({note:key,text:K.text(m.text,1000)});}break;
 case 'note': if(note){note.text=K.text(m.text,1000);d.drafts=d.drafts.filter(x=>x.note!==key);}break;
 case 'done': {const target=m.kind==='t'?task:note;if(target)target.done=!target.done;break;}
 case 'task': if(K.text(m.text,160)&&d.tasks.length<1000){const id=K.unique();d.tasks.unshift({id,text:K.text(m.text,160),video:d.videos.some(x=>x.id===m.video)?m.video:'',done:false,at:Date.now()});return {id};}return {error:'请填写练习名称，或检查本机容量。'};
 case 'set': {const name=K.text(m.name,60);if(!name)return {error:'请填写集合名称。'};if(set){set.name=name;break;}if(d.sets.length>=250)return {error:'集合已达容量。'};const id=K.unique();d.sets.unshift({id,name,members:[]});return {id};}
 case 'collect': {
  const member=typeof m.member==='string'?m.member:'';
  const type=member.slice(0,2),id=member.slice(2);
  const target=type==='n:'?d.notes.find(x=>x.id===id):type==='v:'?d.videos.find(x=>x.id===id):type==='t:'?d.tasks.find(x=>x.id===id):null;
  if(!target)return {error:'这个条目已经不在本机记录里。'};
  const name=K.text(m.name,60), desired=new Set(Array.isArray(m.setIds)?m.setIds.filter(K.validId).slice(0,250):[]);
  if([...desired].some(id=>!d.sets.some(x=>x.id===id)))return {error:'有合集已被更改，请重新打开选择窗口。'};
  if(name&&d.sets.some(x=>x.name.toLowerCase()===name.toLowerCase()))return {error:'已有同名合集，可直接勾选它。'};
  if(name&&d.sets.length>=250)return {error:'合集已达容量，不能新建。'};
  for(const x of d.sets){const had=x.members.includes(member);if(!had&&desired.has(x.id)&&x.members.length>=1000)return {error:'选中的合集已达容量。'};}
  for(const x of d.sets){if(desired.has(x.id)){if(!x.members.includes(member))x.members.push(member);}else x.members=x.members.filter(k=>k!==member);}
  if(name){const id=K.unique();d.sets.unshift({id,name,members:[member]});return {id};}
  break;
 }
 case 'member': if(set&&typeof m.member==='string'){set.members=set.members.filter(x=>x!==m.member);if(m.add)set.members.push(m.member);}break;
 case 'remove': if(m.kind==='set'){d.sets=d.sets.filter(s=>s.id!==key);}else if(m.kind==='t'){d.tasks=d.tasks.filter(t=>t.id!==key);}else if(m.kind==='n'){d.notes=d.notes.filter(n=>n.id!==key);d.drafts=d.drafts.filter(x=>x.note!==key);}break;
 case 'settings': d.settings=K.setting(m.settings);break;
 case 'import': if(m.file?.format!==K.fmt||m.file?.data?.v!==1)return {error:'不能识别这个备份。原记录未更改。'};return {next:K.merge(d,K.cleanStore(m.file.data))};
 default:return {error:'此操作不可用。'};
 }return {};
}
function request(m,s){
 if(!m||m.keji!==true||s.id!==api.runtime.id)return;
 const inline=Number.isInteger(s.tab?.id)&&!String(s.url||'').startsWith(api.runtime.getURL(''));
 if(inline&&s.frameId!==0)return Promise.resolve(error('不支持此页面框架。'));
 switch(m.type){
 case 'data':return read().then(data=>({ok:true,data}));
 case 'prefs':return read().then(d=>({ok:true,settings:d.settings,known:d.videos.map(v=>v.id)}));
 case 'change':
   if(inline&&m.op==='import')return Promise.resolve(error('请在学习中心导入备份。'));
   return write(d=>mutate(d,m));
 case 'command': return (async()=>{
   const id=inline?s.tab.id:(Number.isInteger(m.tabId)?m.tabId:await active());
   if(!['status','act','chapter','freeze','resume'].includes(m.command))return error('无效操作。');
   const r=await bridge(id,{cmd:m.command,arg:m.arg});const pend=await pendingGet(id);
   if(pend&&pend.until<Date.now())await pendingDrop(id);
   else if(r?.ok&&pend)r.pending={id:pend.id,t:pend.t};
   return r;
 })();
 case 'opened':return Promise.resolve({ok:true});
 case 'center': return api.tabs.create({url:api.runtime.getURL('view.html?center=1')}).then(()=>({ok:true}));
 case 'video':return (async()=>{
   if(inline)return error('请先打开学习中心。');
   const d=await read(),v=d.videos.find(x=>x.id===m.id),u=K.page(v?.url);
   if(!u)return error('原课地址不可用。笔记仍在学习中心。');
   const tab=await api.tabs.create({url:u.url});
   if(Number.isInteger(tab.id))await pendingPut(tab.id,{id:v.id,t:K.seconds(m.time??v.pos),until:Date.now()+300000});
   return {ok:true};
 })();
 default:return Promise.resolve(error('此操作不可用。'));
 }
}
api.runtime.onMessage.addListener((m,s,reply)=>{const r=request(m,s);if(!r)return false;Promise.resolve(r).then(reply,()=>reply(error('课记暂时不可用，请重新打开侧栏。')));return true});
api.tabs.onRemoved.addListener(id=>{pendingDrop(id);});
api.action.onClicked.addListener(tab=>{
 if(!Number.isInteger(tab.id))return;
 if(!K.page(tab.url)){api.tabs.create({url:api.runtime.getURL('view.html?center=1')}).catch(()=>{});return;}
 let open;try{
  if(api.sidePanel?.open)open=api.sidePanel.open({tabId:tab.id}).then(()=>true,()=>false);
  else if(api.sidebarAction?.open)open=api.sidebarAction.open().then(()=>true,()=>false);
 }catch{}
 let injected;
 try{injected=api.scripting.executeScript({target:{tabId:tab.id},files:['core.js','style.js','ui.js','inject.js']});}catch{}
 (async()=>{const native=await(open||false);
   try{await injected;await bridge(tab.id,{cmd:'activate',native});await api.action.setBadgeText({tabId:tab.id,text:''});}
   catch{try{await api.action.setBadgeText({tabId:tab.id,text:'!'});}catch{}if(!native)await api.tabs.create({url:api.runtime.getURL('view.html?center=1')});}
 })().catch(()=>{});
});
