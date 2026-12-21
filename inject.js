
(()=>{
if(globalThis.__kejiBridge)return;
globalThis.__kejiBridge=true;
const K=globalThis.KJ,api=K.api;
const send=m=>api.runtime.sendMessage({keji:true,...m});
let enabled=false,unsafe=false, fallback=null, active=null, options=[],pick='',chapter='',manualRoute='',route='',identityKey='',boundDoc=null,nativeMode=true, loop=null;
let settings=K.setting(), known=new Set(), last=0, lastPosition=-100, lastKeys=0, halted='';
const localTracks=new WeakMap(),manualMedia=()=>K.identity(location.href,document.title,0,'',chapter);
const visible=(w,el,min=1)=>{try{const s=w.getComputedStyle(el),r=el.getBoundingClientRect();return !el.hidden&&s.display!=='none'&&s.visibility!=='hidden'&&r.width>=min&&r.height>=min;}catch{return false;}};
function restricted(){
 if(unsafe)return true;
 if(!K.page(location.href)){unsafe=true;return true;}
 for(const e of document.querySelectorAll('input[type=password],iframe[src*="captcha" i],iframe[title*="验证码"],form[action*="captcha" i]')){
   if(visible(window,e,24)){unsafe=true;return true;}
 }return false;
}
function loadVideos(){
 const arr=[];let visited=0;
 function walk(w,frame='',depth=0){
  if(depth>4||visited++>25)return;
  let d;try{if(w.location.origin!==location.origin||!K.page(w.location.href))return;d=w.document;}catch{return;}
  const videos=[...d.querySelectorAll('video')].slice(0,40);
  for(let i=0;i<videos.length;i++){const v=videos[i];if(!visible(w,v,70)||v.readyState<1||!Number.isFinite(v.duration)||v.duration<=0||v.duration>1e6)continue;
   const r=v.getBoundingClientRect(),label=K.text(v.getAttribute('aria-label')||v.getAttribute('title'),65);
   arr.push({v,w,d,key:frame+':'+i,label,labelTime:K.time(v.duration),score:r.width*r.height,slot:arr.length,inner:w===window?'':w.location.href});
  }
  const frames=[...d.querySelectorAll('iframe,frame')].slice(0,25);
  for(let i=0;i<frames.length;i++)if(visible(w,frames[i],105)&&frames[i].contentWindow)walk(frames[i].contentWindow,frame+'/'+i,depth+1);
 }walk(window);return arr;
}
function choose(){
 if(!enabled||restricted())return null;
 const next=K.page(location.href)?.url+'|'+K.text(document.title,140);
 if(route!==next){route=next;chapter='';manualRoute='';pick='';loop=null;identityKey='';}
 if(manualRoute===route)return null;
 options=loadVideos();
 const v=pick?options.find(x=>x.key===pick):options.length===1?options[0]:null;
 if(boundDoc&&boundDoc!==document&&boundDoc!==v?.d)boundDoc.defaultView?.removeEventListener('keydown',keyHandler,true);
 if(v?.d&&v.d!==document&&boundDoc!==v.d)v.d.defaultView?.addEventListener('keydown',keyHandler,true);boundDoc=v?.d||null;
 active=v||null;return active;
}
function meta(o){
 if(!o)return manualMedia();
 return K.identity(location.href,document.title,o.slot,o.inner,chapter);
}
function blocked(){return {ok:false,error:'此页可能需要登录或验证。课记已停止联动；请自行在原网页处理。',blocked:true};}
function state(){
 if(restricted())return blocked();
 const o=choose(),m=meta(o),v=o?.v;
 if(m?.id!==identityKey){loop=null;identityKey=m?.id||'';lastPosition=-100;}
 const tracks=v?[...v.textTracks].slice(0,30).map((t,i)=>({i,label:K.text(t.label||t.language,48)||'字幕 '+(i+1),on:t.mode==='showing',kind:t.kind})).filter(t=>['subtitles','captions'].includes(t.kind)):[];
 return {ok:true,media:m,chapter,manual:manualRoute===route,has:!!v&&!m?.uncertain,ambiguous:options.length>1&&!o&&manualRoute!==route,
    choices:options.slice(0,16).map((x,i)=>({id:x.key,label:x.label||'播放器 '+(i+1)+' · '+x.labelTime})),
    t:v&&m&&!m.uncertain?K.seconds(v.currentTime):null,duration:v?K.seconds(v.duration):0,paused:v?v.paused:true,rate:v?v.playbackRate:1,tracks,
    courseSafe:['学习通','中国大学 MOOC'].includes(m?.site),canSeek:!!(v?.seekable?.length&&!m?.uncertain&&!['学习通','中国大学 MOOC'].includes(m?.site)),loop,halted};
}
function reachable(v,t){for(let i=0;i<v.seekable.length;i++)if(t>=v.seekable.start(i)-.03&&t<=v.seekable.end(i)+.03)return true;return false;}
async function seek(v,time){
 const t=Math.max(0,Math.min(v.duration,K.seconds(time)));
 if(!reachable(v,t))return {ok:false,error:'原播放器不允许跳到这一段，请在网页播放器中定位。'};
 try{v.currentTime=t;}catch{return {ok:false,error:'这个播放器拒绝了跳转。'};}
 await new Promise(r=>setTimeout(r,380));
 if(!v.isConnected||!Number.isFinite(v.currentTime)||Math.abs(v.currentTime-t)>2)return {ok:false,error:'原播放器没有接受本次跳转。课记不会自动重试。'};
 return {ok:true};
}
async function act(a={}){
 const st=state();if(!st.ok)return st;
 if(a.op==='select'){if(typeof a.id==='string'&&options.some(x=>x.key===a.id)){pick=a.id;return state();}return {ok:false,error:'播放器已变化，请重新选择。'};}
 if(a.op==='manual'){manualRoute=route;loop=null;return state();}
 if(st.courseSafe&&['seek','step','rate','loop'].includes(a.op))return {ok:false,error:'在这类课程页，课记只记时间点。请用原播放器调整进度、倍速或回看。'};
 const v=active?.v;if(!st.has||!v)return {ok:false,error:'暂时没有可控制的视频。请先播放网页视频，或用手动记录。'};
 if(a.media&&a.media!==st.media?.id)return {ok:false,error:'视频或分集已切换，请重新确认。'};
 if(a.op==='seek'){loop=null;const r=await seek(v,a.t);return r.ok?state():r;}
 if(a.op==='step'){loop=null;const r=await seek(v,v.currentTime+(a.dir===-1?-settings.step:settings.step));return r.ok?state():r;}
 if(a.op==='play'){try{if(v.paused)await v.play();else v.pause();return state();}catch{return {ok:false,error:'原播放器拒绝了播放，请先在网页上点击播放。'};}}
 if(a.op==='rate'&&K.rates.includes(a.rate)){try{v.playbackRate=a.rate;await new Promise(r=>setTimeout(r,220));return Math.abs(v.playbackRate-a.rate)<.01?state():{ok:false,error:'网页没接受这个倍速，请用它自己的倍速按钮。'};}catch{return {ok:false,error:'该播放器限制了倍速。'};}}
 if(a.op==='subtitle'){const tracks=[...v.textTracks];if(!tracks.some(t=>['subtitles','captions'].includes(t.kind)))return {ok:false,error:'没有可用的浏览器字幕轨。可尝试本地 SRT / VTT，或用原播放器。'};
   for(let i=0;i<tracks.length;i++)if(['subtitles','captions'].includes(tracks[i].kind))tracks[i].mode=i===a.i?'showing':'disabled';return state();}
 if(a.op==='importCue'){
  if(typeof a.body!=='string'||a.body.length>1500000)return {ok:false,error:'请选择 1.5 MB 以内的 UTF-8 SRT / VTT。'};
  const cues=K.cue(a.body);if(!cues.length)return {ok:false,error:'没读到有效的字幕时间码。之前的字幕未更改。'};
  try{const prev=localTracks.get(v);if(prev){prev.mode='hidden';for(const c of Array.from(prev.cues||[]))prev.removeCue(c);prev.mode='disabled';}
   const next=prev||v.addTextTrack('subtitles','本地字幕','zh');localTracks.set(v,next);next.mode='hidden';const Cue=active.w.VTTCue||VTTCue;for(const c of cues)next.addCue(new Cue(...c));next.mode='showing';return state();
  }catch{return {ok:false,error:'无法显示本地字幕，请尝试原播放器支持的字幕功能。'};}
 }
 if(a.op==='loop'){halted='';if(loop?.b!=null)loop=null;else if(loop){if(v.currentTime-loop.a<1)return {ok:false,error:'终点需要晚于起点至少 1 秒。'};const b=v.currentTime,r=await seek(v,loop.a);if(!r.ok){loop=null;return r;}loop={a:loop.a,b,media:st.media.id};}else loop={a:K.seconds(v.currentTime),b:null,media:st.media.id};return state();}
 return {ok:false,error:'播放器不支持该操作。'};
}
async function statusData(){
 try{const r=await send({type:'prefs'});if(r?.ok){settings=r.settings;known=new Set(r.known);}}catch{}
}
async function directMark(tag,time=null){
 if(!K.markShown(settings,tag))return {ok:false,error:'此标记已隐藏。'};
 const st=state();if(!st.ok)return st;
 if(!st.media?.id||st.media.uncertain||st.ambiguous)return {ok:false,error:'请先确认播放器或章节，再记时间点。'};
 const t=st.has?st.t:time;
 const r=await send({type:'change',op:'mark',media:st.media,time:t,tag});if(r?.ok){known.add(st.media.id);lastPosition=t??-100;}
 return r;
}
function editable(el){return !!el?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]');}

function fullscreenRoot(o){
 if(!o?.v)return null;
 try{
  let anchor=o.v,w=o.w;
  for(let depth=0;w&&anchor&&depth<7;depth++){
   const d=w.document,fs=d.fullscreenElement||d.webkitFullscreenElement;
   if(fs&&(fs===anchor||fs.contains(anchor)))return fs;
   if(w===window)break;
   const frame=w.frameElement;if(!frame)break;
   anchor=frame;w=w.parent;
  }
 }catch{}return null;
}
function pageWide(o,e){
 try{
  if(!o?.v||window.document.fullscreenElement||o.d.fullscreenElement)return false;
  let anchor=o.v,w=o.w;
  for(let depth=0;w&&anchor&&depth<7;depth++){
   const r=anchor.getBoundingClientRect();
   if(r.width<w.innerWidth*.82||r.height<w.innerHeight*.76||r.bottom<0||r.right<0)return false;
   if(w===window){
    const target=e.target;
    return target===document||target===window||target===document.body||target===document.documentElement||target===o.d.body||target===o.d.documentElement||target===o.v||anchor===target||anchor.contains(target);
   }
   anchor=w.frameElement;w=w.parent;
  }
 }catch{}return false;
}
let fullToast=null,fullToastTimer=null;
function flashFull(root,text){
 if(!root?.isConnected||['VIDEO','IFRAME','OBJECT','EMBED'].includes(root.tagName))return;
 try{
  if(!fullToast||fullToast.host.parentNode!==root){
   fullToast?.host.remove();const host=root.ownerDocument.createElement('div'),shadow=host.attachShadow({mode:'closed'}),label=root.ownerDocument.createElement('div');
   host.style.cssText='position:fixed;inset:auto 14px 36px auto;z-index:2147483647;pointer-events:none;';
   label.style.cssText='background:#244b3deb;color:#fff;padding:7px 10px;border-radius:7px;font:13px/1.5 system-ui,sans-serif;box-shadow:0 2px 12px #0003;';
   label.setAttribute('role','status');shadow.append(label);root.append(host);fullToast={host,label};
  }
  fullToast.label.textContent=K.text(text,100);fullToast.host.hidden=false;clearTimeout(fullToastTimer);fullToastTimer=setTimeout(()=>{if(fullToast)fullToast.host.hidden=true;},1400);
 }catch{}
}

async function keyHandler(e){
 if(!enabled||e.defaultPrevented||e.isComposing||e.keyCode===229||e.altGraphKey||e.getModifierState?.('AltGraph')||fallback?.host===e.target||editable(e.composedPath?.()[0]||e.target))return;
 const o=choose(), v=o?.v;
 const fullRoot=o?fullscreenRoot(o):null;
 const onPlayer=!!v&&(e.target===v||o.d.activeElement===v||!!fullRoot||pageWide(o,e));
 const space=(e.key===' '||e.key==='Spacebar'||e.code==='Space')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey;
 if(space&&onPlayer&&!e.repeat&&!restricted()){e.preventDefault();e.stopPropagation();await act({op:'play'});return;}
 const plain=(e.key==='ArrowLeft'||e.key==='ArrowRight')&&!e.altKey&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey;
 if(plain&&onPlayer&&!restricted()){e.preventDefault();e.stopPropagation();await act({op:'step',dir:e.key==='ArrowLeft'?-1:1});return;}
 const shortcut=K.combo(e),k=shortcut&&Object.keys(settings.keys).find(a=>settings.keys[a]===shortcut);if(!k||e.repeat||(/^[A-Z]$/.test(shortcut)&&!onPlayer))return;
 const handlers={play:()=>act({op:'play'}),back:()=>act({op:'step',dir:-1}),ahead:()=>act({op:'step',dir:1}),center:()=>send({type:'center'}),theme:()=>send({type:'change',op:'settings',settings:{...settings,dark:!settings.dark}})};
 if(K.tags.includes(k)&&!K.markShown(settings,k))return;
 if(K.tags.includes(k)||handlers[k]||(k==='fold'&&fallback)){
   e.preventDefault();e.stopPropagation();
   if(K.tags.includes(k)){const markedAt=o?.v?.currentTime;const r=await directMark(k);if(fullRoot){flashFull(fullRoot,r?.ok?'已记下 '+K.time(markedAt)+' · '+K.markName(settings,k):r?.error||'未保存。');}if(fallback){fallback.notify(r?.ok?'已记下时间点。':r?.error||'未保存。');if(r?.ok&&r.id&&!fullRoot)fallback.openDraft(r.id);}}
   else if(k==='fold')fallback.fold();else await handlers[k]();
 }
}
function mount(){
 if(fallback)return;
 const host=document.createElement('div');for(const [k,v] of Object.entries({position:'fixed',right:'12px',bottom:'12px',top:'auto',display:'block',zIndex:'2147483647',maxHeight:'calc(100vh - 24px)'}))host.style[k]=v;
 const root=host.attachShadow({mode:'closed'}),sheet=new CSSStyleSheet();sheet.replaceSync(globalThis.KJ_STYLE);root.adoptedStyleSheets=[sheet];document.documentElement.append(host);
 const controller=globalThis.KJ_UI(root,{mode:'panel',floating:true,local:async(m)=>command(m)});
 fallback={host,notify:controller.notify,openDraft:controller.openDraft,fold:controller.fold,close:()=>{controller.stop();host.remove();}};
 document.addEventListener('fullscreenchange',()=>{host.hidden=!!document.fullscreenElement;});
}
async function command(m){
 if(m.cmd==='activate'){enabled=true;nativeMode=m.native===true;if(!nativeMode)mount();else if(fallback){fallback.close();fallback=null;}await statusData();return state();}
 if(!enabled)return {ok:false,error:'请先点击插件图标，启用当前视频页。'};
 if(m.cmd==='freeze'){unsafe=true;loop=null;return blocked();}
 if(m.cmd==='status'){if(Date.now()-lastKeys>3500){lastKeys=Date.now();statusData();}return state();}
 if(m.cmd==='chapter'){chapter=K.text(m.arg?.value,60);return state();}
 if(m.cmd==='act')return act(m.arg);
 if(m.cmd==='resume'){const st=state();if(!st.ok||st.media?.id!==m.arg?.id)return {ok:false,error:'课节尚未匹配。请检查分集并手动打开。'};return act({op:'seek',media:m.arg.id,t:m.arg.t});}
 return {ok:false,error:'操作不可用。'};
}
api.runtime.onMessage.addListener((m,s,reply)=>{if(s.id!==api.runtime.id||m?.kejiBridge!==true)return false;command(m).then(reply,()=>reply({ok:false,error:'播放器暂不可用。'}));return true;});
api.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[K.key]){const d=changes[K.key].newValue;settings=K.setting(d?.settings);known=new Set((d?.videos||[]).map(x=>x.id));}});
window.addEventListener('keydown',keyHandler,true);
setInterval(async()=>{
 if(!enabled||restricted())return;
 const now=Date.now(),o=choose(),m=meta(o),v=o?.v;if(now-lastKeys>7000&&document.visibilityState==='visible'){lastKeys=now;statusData();}if(!m||!v||m.uncertain)return;
 if(loop&&loop.media!==m.id)loop=null;
 if(loop?.b!=null&&!v.paused&&v.currentTime>=loop.b){
  const current=loop;loop=null;const r=await seek(v,current.a);
  if(r.ok&&m.id===meta(active)?.id)loop=current;else halted='原播放器拒绝循环，已停止。';
 }
 if(now-last>8000&&known.has(m.id)&&Math.abs(v.currentTime-lastPosition)>=3){last=now;lastPosition=v.currentTime;try{await send({type:'change',op:'position',id:m.id,time:v.currentTime});}catch{}}
},1000);
})();
