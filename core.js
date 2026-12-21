
'use strict';
globalThis.KJ=(()=>{
const names={stuck:'没听懂',practice:'跟着做',key:'重点',fold:'收起／展开',play:'播放／暂停',back:'后退',ahead:'前进',prev:'上一条',next:'下一条',jump:'跳到选中',done:'标为已复盘',faster:'加快倍速',slower:'减慢倍速',sub:'字幕开关',center:'学习中心',theme:'切换主题',export:'导出备份'};
const defaults={stuck:'Q',practice:'W',key:'E'}; const oldDefaults={stuck:'Alt+Shift+1',practice:'Alt+Shift+2',key:'Alt+Shift+3',fold:'Alt+Shift+4',play:'Alt+Shift+5',prev:'Alt+Shift+ArrowUp',next:'Alt+Shift+ArrowDown'};
const tags=['stuck','practice','key'],rates=[.75,1,1.25,1.5,2],key='keji.v1',fmt='keji-backup-v1';
const text=(x,n=200)=>typeof x==='string'?x.replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,n):'';
const seconds=x=>typeof x==='number'&&Number.isFinite(x)?Math.max(0,Math.min(1e6,Math.round(x*10)/10)):0;
const date=x=>typeof x==='number'&&Number.isFinite(x)?Math.min(Math.max(0,x),Date.now()):0;
const unique=()=>crypto.randomUUID(),validId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
const time=x=>{const n=Math.floor(seconds(x));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].slice(n>=3600?0:1).map(a=>String(a).padStart(2,'0')).join(':')};
const hostMatch=(h,d)=>h===d||h.endsWith('.'+d);
function site(h){if(hostMatch(h,'bilibili.com'))return 'B 站';if(hostMatch(h,'xiaohongshu.com'))return '小红书';if(hostMatch(h,'chaoxing.com')||hostMatch(h,'xueyinonline.com'))return '学习通';if(hostMatch(h,'icourse163.org'))return '中国大学 MOOC';if(hostMatch(h,'youku.com'))return '优酷';return h;}
const params=['p','cid','videoId','vid','epid','courseId','courseid','classId','clazzid','chapterId','chapterid','lessonId','lessonid','knowledgeId','knowledgeid','unitId','sectionId','sectionid','jobId','jobid','id'];
function page(raw){
 let u;try{u=new URL(raw)}catch{return null}if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.href.length>4500)return null;
 if(/(?:^|[\/._-])(?:login|signin|passport|oauth|captcha|verify|challenge|security|sso)(?:[\/._-]|$)/i.test(u.hostname+u.pathname))return null;
 if(/%2f|%5c|%00/i.test(u.pathname)||u.pathname.length>400)return null;
 const base=u.origin+u.pathname,q=new URLSearchParams();
 for(const k of params){const v=u.searchParams.get(k);if(v&&/^[A-Za-z0-9_-]{1,48}$/.test(v))q.set(k,v);}
 if(site(u.hostname)==='B 站'&&u.pathname.startsWith('/video/')&&!q.has('p'))q.set('p','1');
 const qs=q.toString();return {url:base+(qs?'?'+qs:''),site:site(u.hostname),path:u.pathname,query:qs};
}
function identity(raw,title,index=0,inner='',manual=''){
 const a=page(raw),f=inner?page(inner):null;if(!a)return null;
 const label=text(title,140)||'网页视频',chapter=text(manual,60);
 const known=(a.site==='B 站'&&/^\/(?:video\/(?:BV|av)|bangumi\/play\/(?:ep|ss))/.test(a.path))
   ||(a.site==='小红书'&&/^\/(?:explore|discovery\/item)\/[a-f\d]{24}/i.test(a.path))||(a.site==='优酷'&&/\/v_show\/id_/.test(a.path));
 const selectors=new Set(['cid','videoId','vid','epid','chapterId','chapterid','lessonId','lessonid','knowledgeId','knowledgeid','unitId','sectionId','sectionid','jobId','jobid']);
 const scoped=[...new URLSearchParams(a.query).keys(),...new URLSearchParams(f?.query||'').keys()].some(k=>selectors.has(k));
 const uncertain=['学习通','中国大学 MOOC'].includes(a.site)&&!scoped&&!chapter;
 const part=chapter||(a.site==='B 站'&&new URLSearchParams(a.query).get('p')?'P'+new URLSearchParams(a.query).get('p'):'');
 return {id:[a.url,known?'':label,f?.url===a.url?'':f?.url||'',index,chapter].join('|').slice(0,2000),url:a.url,site:a.site,title:label,part,uncertain};
}

const colorNames={blush:'浅粉',sky:'雾蓝',oat:'暖杏',mint:'浅绿'};
const standardColors={stuck:'blush',practice:'sky',key:'oat'};
function markConfig(raw){
 const all=Array.isArray(raw)?raw:[], seen=new Set(), result=[];
 for(const c of all){
  if(!tags.includes(c?.tag)||seen.has(c.tag))continue;seen.add(c.tag);
  result.push({tag:c.tag,label:text(c.label,14)||names[c.tag],color:Object.hasOwn(colorNames,c.color)?c.color:standardColors[c.tag],visible:c.visible!==false});
 }
 for(const t of tags)if(!seen.has(t))result.push({tag:t,label:names[t],color:standardColors[t],visible:true});
 if(!result.some(c=>c.visible))result[0].visible=true;
 return result;
}
function markName(s,t){return markConfig(s?.marks).find(c=>c.tag===t)?.label||names[t]||t;}
function markColor(s,t){return markConfig(s?.marks).find(c=>c.tag===t)?.color||'oat';}
function markShown(s,t){return markConfig(s?.marks).some(c=>c.tag===t&&c.visible);}

const setting=x=>{
 const out={dark:x?.dark===true,step:[3,5,10].includes(x?.step)?x.step:5,width:Math.max(280,Math.min(480,Number(x?.width)||340)),fold:x?.fold===true,keys:{...defaults},marks:markConfig(x?.marks)};
 const used=new Set(), previous=Object.keys(oldDefaults).every(k=>x?.keys?.[k]===oldDefaults[k])&&Object.keys(x?.keys||{}).length===Object.keys(oldDefaults).length;
 for(const k of Object.keys(names)){const v=previous?undefined:x?.keys?.[k];if(typeof v==='string'&&(v===''||/^[A-Z]$/.test(v)||/^(?:(?:Ctrl|Alt|Shift|Meta)\+){1,4}(?:[A-Z0-9]|Arrow(?:Left|Right|Up|Down)|F(?:[1-9]|1[0-2]))$/.test(v)))out.keys[k]=v;
  const now=out.keys[k];if(now&&used.has(now))out.keys[k]='';else if(now)used.add(now);}
 return out;
};
function fresh(){return {v:1,settings:setting(),videos:[],notes:[],tasks:[],sets:[],drafts:[]}}
function cleanStore(x){
 const y=fresh(),records=(key,max)=>Array.isArray(x?.[key])?x[key].slice(0,max):[];
 y.settings=setting(x?.settings);const vids=new Set(),nids=new Set(),tids=new Set(),sids=new Set();
 for(const v of records('videos',1000)){const a=page(v?.url),id=text(v?.id,2000);if(!a||!id||vids.has(id))continue;vids.add(id);y.videos.push({id,url:a.url,site:a.site,title:text(v.title,140)||'网页视频',part:text(v.part,60),pos:seconds(v.pos),at:date(v.at)});}
 for(const n of records('notes',3500)){if(!validId(n?.id)||nids.has(n.id)||!vids.has(n.video)||!tags.includes(n.tag))continue;nids.add(n.id);y.notes.push({id:n.id,video:n.video,t:n.t===null?null:seconds(n.t),tag:n.tag,text:text(n.text,1000),done:n.done===true,at:date(n.at)});}
 for(const t of records('tasks',1000)){if(!validId(t?.id)||tids.has(t.id)||!text(t.text,160))continue;tids.add(t.id);y.tasks.push({id:t.id,video:vids.has(t.video)?t.video:'',text:text(t.text,160),done:t.done===true,at:date(t.at)});}
 const ok=m=>typeof m==='string'&&(m.startsWith('v:')?vids.has(m.slice(2)):m.startsWith('n:')?nids.has(m.slice(2)):m.startsWith('t:')&&tids.has(m.slice(2)));
 for(const s of records('sets',250)){if(!validId(s?.id)||sids.has(s.id)||!text(s.name,60))continue;sids.add(s.id);const members=Array.isArray(s.members)?s.members.slice(0,1000):[];y.sets.push({id:s.id,name:text(s.name,60),members:[...new Set(members.filter(ok))]});}
 for(const d of records('drafts',100)){if(nids.has(d?.note)&&typeof d?.text==='string')y.drafts.push({note:d.note,text:text(d.text,1000)});}
 return y;
}
function merge(a,b){const y={...a};for(const k of ['videos','notes','tasks','sets']){const m=new Map(a[k].map(x=>[x.id,x]));for(const x of b[k]){if(!m.has(x.id))m.set(x.id,x);else if(k==='sets')m.set(x.id,{...m.get(x.id),members:[...new Set([...m.get(x.id).members,...x.members])]});}y[k]=[...m.values()];}return cleanStore(y);}
function combo(e){
 let k=e.key;const modified=!!(e.ctrlKey||e.altKey||e.metaKey);
 if(modified&&/^Digit[0-9]$/.test(e.code||''))k=e.code.slice(-1);
 if(!modified){if(!e.shiftKey&&/^[a-z]$/i.test(k||''))return k.toUpperCase();return '';}
 if(k?.length===1)k=k.toUpperCase();
 if(!/^(?:[A-Z0-9]|Arrow(?:Left|Right|Up|Down)|F(?:[1-9]|1[0-2]))$/.test(k||''))return '';
 return [e.ctrlKey?'Ctrl':'',e.altKey?'Alt':'',e.shiftKey?'Shift':'',e.metaKey?'Meta':'',k].filter(Boolean).join('+');
}
function cue(s){
 const result=[],parse=s=>s.replace(',','.').split(':').reduce((a,b)=>a*60+Number(b),0);
 for(const b of s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split(/\n[ \t]*\n/)){const l=b.split('\n');if(/^(NOTE|STYLE|REGION)(?:\s|$)/.test(l[0]))continue;
 const i=l.findIndex(x=>x.includes('-->'));if(i<0||i>1)continue;const m=l[i].match(/^\s*((?:\d{1,3}:)?\d{2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d{1,3}:)?\d{2}:\d{2}[.,]\d{3})/);if(!m)continue;
 const a=parse(m[1]),z=parse(m[2]),t=text(l.slice(i+1).join('\n'),1800).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');if(z>a&&t)result.push([a,z,t]);if(result.length>=5000)break;
 }return result;
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=[globalThis.browser,globalThis.chrome].find(a=>a?.runtime?.sendMessage&&a?.storage?.local);
return {names,defaults,tags,markConfig,markName,markColor,markShown,rates,key,fmt,text,seconds,time,date,unique,validId,page,identity,setting,fresh,cleanStore,merge,combo,cue,esc,api};
})();
