{
'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='utakiri-v2',OLD='utawaku-playlist-v1',LENKEY='utakiri-len';
const PALETTE=['#FF4D8D','#7C5CE0','#22A6F2','#1FB57A','#F2A516','#FF6B4A','#4C6FFF','#D946EF','#14B8A6','#E11D48'];
const uid=()=>Math.random().toString(36).slice(2,10);

// ================= データ =================
let db={songs:[],singers:{},streams:{},st:{shuffle:false,repeat:'all',filter:'all',sort:'new',wake:false,view:'songs',theme:'light',oshi:'#FF4D8D',singerTint:true}};
function load(){
  try{
    const d=JSON.parse(localStorage.getItem(KEY)||'null');
    if(d){db={...db,...d,st:{...db.st,...(d.st||{})}};return}
    const o=JSON.parse(localStorage.getItem(OLD)||'null');
    if(o&&o.songs){const now=Date.now();db.songs=o.songs.map((s,i)=>({id:s.id||uid(),vid:s.vid,title:s.title,artist:'',singer:s.singer||'',start:s.start,end:s.end,fav:false,plays:0,addedAt:now-(o.songs.length-i)*1000}))}
  }catch(e){}
}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}};
load();
function singerColor(name){
  if(!name)return '#ADB5BD';
  if(!db.singers[name]){let h=0;for(const c of name)h=(h*31+c.codePointAt(0))>>>0;db.singers[name]={color:PALETTE[h%PALETTE.length]};save()}
  return db.singers[name].color;
}

// ================= 変換 =================
const z2h=s=>String(s||'').replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/[：]/g,':');
function parseTime(s){
  s=z2h(s).trim();if(!s)return NaN;
  const hms=s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s?)?$/i);
  if(/[hms]/i.test(s)&&hms)return (+hms[1]||0)*3600+(+hms[2]||0)*60+(+hms[3]||0);
  if(!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(s))return NaN;
  return s.split(':').reduce((a,p)=>a*60+parseFloat(p),0);
}
function fmt(t){t=Math.max(0,Math.round(t||0));const h=Math.floor(t/3600),m=Math.floor(t%3600/60),x=String(t%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`}
function parseUrl(u){
  u=String(u||'').trim();
  if(/^[\w-]{11}$/.test(u))return u;
  let url;try{url=new URL(u)}catch(e){return null}
  const h=url.hostname.replace(/^(www|m|music)\./,'');let v=null;
  if(h==='youtu.be')v=url.pathname.slice(1,12);
  else if(h==='youtube.com'||h==='youtube-nocookie.com'){v=url.searchParams.get('v');const m=url.pathname.match(/^\/(?:live|shorts|embed|v)\/([\w-]{11})/);if(m)v=m[1]}
  return v&&/^[\w-]{11}$/.test(v)?v:null;
}
const thumb=v=>`https://i.ytimg.com/vi/${encodeURIComponent(v)}/mqdefault.jpg`;
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s\-_~〜・･.,、。!！?？'"“”‘’`()（）\[\]【】「」『』]/g,'');

// ================= セトリ解析 =================
const TS=/(?:(\d{1,2}):)?(\d{1,2}):(\d{2})/g;
const SKIP=/^(op|ed|mc|オープニング|エンディング|雑談|トーク|フリートーク|休憩|告知|お知らせ|乾杯|待機|開始|始まり|はじまり|配信開始|終了|おわり|終わり|締め|〆|感想|スパチャ|スーパーチャット|メンバー|挨拶|あいさつ|自己紹介|宣伝|準備|機材|opening|ending|talk|intro|outro|start|end)(\b|$|[\s:：!！)）】\]、。・])/i;
function parseSetlist(text){
  const rows=[];
  for(const raw of String(text||'').split(/\r?\n/)){
    const line=z2h(raw);
    const ts=[...line.matchAll(TS)];if(!ts.length)continue;
    const sec=m=>(+(m[1]||0))*3600+(+m[2])*60+(+m[3]);
    const start=sec(ts[0]);let end=NaN;
    if(ts[1]){const mid=line.slice(ts[0].index+ts[0][0].length,ts[1].index);if(/^\s*[-~〜～–—]\s*$/.test(mid))end=sec(ts[1])}
    let t=line.replace(TS,' ').replace(/[\[【(（]\s*[-~〜～–—]?\s*[\]】)）]/g,' ')
      .replace(/^\s*(?:\d{1,2}[.)．、]|[①-⑳]|#\d+)\s*/,'')
      .replace(/^[\s\-~〜～–—・:|｜>＞▶►♪♬]+/,'').replace(/[\s\-~〜～–—|｜]+$/,'').trim();
    let title=t,artist='';
    const m=t.match(/^(.+?)\s*(?:\/|／|\s[-–—]\s|\s[｜|]\s)\s*(.+)$/);if(m){title=m[1].trim();artist=m[2].trim()}
    title=title.replace(/^[「『]|[」』]$/g,'');
    rows.push({start,end,title,artist,skip:!title||SKIP.test(title)});
  }
  rows.sort((a,b)=>a.start-b.start);
  rows.forEach((r,i)=>{const nx=rows.slice(i+1).find(x=>x.start>r.start);r.next=nx?nx.start:NaN;
    if(!isNaN(r.end)&&r.end>r.start)r.how='given';else{r.end=r.next;r.how=isNaN(r.next)?'guess':'next'}});
  return rows;
}

// 原曲の長さ（iTunes Search API）
let lenCache={};try{lenCache=JSON.parse(localStorage.getItem(LENKEY)||'{}')}catch(e){}
async function lookupLen(title,artist){
  const k=norm(title)+'|'+norm(artist);if(k in lenCache)return lenCache[k];
  const term=encodeURIComponent(`${title} ${artist||''}`.trim());
  let r=await fetch(`https://itunes.apple.com/search?term=${term}&country=JP&entity=song&limit=10`);
  if(r.status===403||r.status===429){await new Promise(f=>setTimeout(f,15000));r=await fetch(`https://itunes.apple.com/search?term=${term}&country=JP&entity=song&limit=10`)}
  if(!r.ok)throw new Error('itunes');
  const j=await r.json(),nt=norm(title),na=norm(artist);
  const ok=j.results.filter(x=>x.trackTimeMillis);
  const best=ok.find(x=>norm(x.trackName)===nt&&(!na||norm(x.artistName).includes(na)||na.includes(norm(x.artistName))))
    ||ok.find(x=>norm(x.trackName)===nt)||ok.find(x=>{const n=norm(x.trackName);return nt.length>1&&(n.startsWith(nt)||nt.startsWith(n))});
  const v=best?{sec:Math.round(best.trackTimeMillis/1000),artist:best.artistName}:null;
  lenCache[k]=v;try{localStorage.setItem(LENKEY,JSON.stringify(lenCache))}catch(e){}
  return v;
}

// ================= 表示：曲 =================
let q='';
function visible(){
  const f=db.st.filter,n=norm(q);
  let list=db.songs.filter(s=>f==='all'||(f==='fav'&&s.fav)||(f.startsWith('s:')&&s.singer===f.slice(2)));
  if(n)list=list.filter(s=>norm(s.title+s.artist+s.singer).includes(n));
  const by={new:(a,b)=>b.addedAt-a.addedAt,old:(a,b)=>a.addedAt-b.addedAt,title:(a,b)=>a.title.localeCompare(b.title,'ja'),
    singer:(a,b)=>(a.singer||'').localeCompare(b.singer||'','ja')||a.start-b.start,plays:(a,b)=>(b.plays||0)-(a.plays||0)}[db.st.sort]||(()=>0);
  return list.slice().sort(by);
}
const singers=()=>[...new Set(db.songs.map(s=>s.singer).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'));
function renderChips(){
  const f=db.st.filter,ss=singers();
  if(f.startsWith('s:')&&!ss.includes(f.slice(2)))db.st.filter='all';
  const nf=db.songs.filter(s=>s.fav).length;
  $('#chips').innerHTML=`<button class="chip${db.st.filter==='all'?' on':''}" data-f="all">すべて</button>`+
    `<button class="chip${db.st.filter==='fav'?' on':''}" data-f="fav"><svg><use href="#i-heart"/></svg>お気に入り${nf?` ${nf}`:''}</button>`+
    ss.map(s=>`<button class="chip${db.st.filter==='s:'+s?' on':''}" data-f="s:${esc(s)}" style="--c:${esc(singerColor(s))}"><i></i>${esc(s)}</button>`).join('');
  $('#singerList').innerHTML=ss.map(s=>`<option value="${esc(s)}">`).join('');
}
function songRow(s){
  return `<li class="song${s.id===curId?' cur':''}" data-id="${esc(s.id)}" style="--c:${esc(singerColor(s.singer))}">
    <div class="th" style="background-image:url('${thumb(s.vid)}')"></div>
    <div><div class="sm1">${esc(s.title)}</div><div class="sm2"><span class="len">${fmt(s.end-s.start)}</span><b>${esc(s.singer||'歌い手未設定')}</b>${s.artist?` ・ ${esc(s.artist)}`:''}</div></div>
    <div class="sops">
      <button class="ib fav${s.fav?' on':''}" data-a="fav" aria-label="お気に入り"><svg><use href="#i-heart${s.fav?'':'-o'}"/></svg></button>
      <button class="ib" data-a="menu" aria-label="その他の操作"><svg><use href="#i-more"/></svg></button></div></li>`;
}
function renderSongs(){
  renderChips();
  const v=visible();
  $('#sort').value=db.st.sort;
  $('#lmeta').textContent=v.length?`${v.length}曲 ・ ${fmt(v.reduce((a,s)=>a+s.end-s.start,0))}`:'';
  $('#bPlayAllShuf').disabled=$('#bPlayAll').disabled=!v.length;
  $('#songs').innerHTML=v.length?v.map(songRow).join(''):
    db.songs.length?`<div class="empty">条件に合う曲がありません。</div>`:
    `<div class="empty">まだ曲がありません。<br>歌枠のURLとセトリを貼るだけで、歌ってる部分だけがまとめて入ります。<br><button class="cta" data-go="add"><svg><use href="#i-plus"/></svg>セトリを追加</button></div>`;
}

// ================= 表示：歌い手 =================
function renderSingers(){
  const ss=singers();
  $('#sgrid').innerHTML=ss.length?ss.map(s=>{const c=singerColor(s),n=db.songs.filter(x=>x.singer===s).length;
    return `<div class="sc" style="--c:${esc(c)}" data-s="${esc(s)}">
      <label class="av" aria-label="${esc(s)}の推しカラーを変える">${esc([...s][0]||'?')}<input type="color" value="${esc(c)}" data-color="${esc(s)}"></label>
      <div class="nm" data-a="open">${esc(s)}</div><div class="ct">${n}曲</div>
      <div class="row"><button class="cta" data-a="shuf"><svg><use href="#i-shuf"/></svg>シャッフル</button></div></div>`}).join('')
    :`<div class="empty">まだ歌い手がいません。セトリを追加すると、ここに並びます。</div>`;
}

// ================= 画面切り替え =================
function go(view){
  db.st.view=view;save();
  $$('.view').forEach(el=>el.hidden=el.id!=='v-'+view);
  $$('[data-view]').forEach(b=>b.classList.toggle('on',b.dataset.view===view));
  if(view==='songs')renderSongs();
  if(view==='singers')renderSingers();
  if(view==='more'){$('#mWake').checked=!!db.st.wake;$('#mTheme').value=db.st.theme;$('#mOshi').value=db.st.oshi;$('#mTint').checked=db.st.singerTint}
  window.scrollTo({top:0});
}
$$('[data-view]').forEach(b=>b.onclick=()=>go(b.dataset.view));
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)go(g.dataset.go)});

// ================= テーマ =================
function applyTheme(){
  document.documentElement.dataset.theme=db.st.theme||'light';
  document.documentElement.style.setProperty('--oshi',db.st.oshi||'#FF4D8D');
  const dark=db.st.theme==='dark'||(db.st.theme==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').content=dark?'#100E16':'#F8F9FA';
  tint();
}
function tint(){
  const s=db.songs.find(x=>x.id===curId);
  const c=db.st.singerTint&&s&&s.singer?singerColor(s.singer):(db.st.oshi||'#FF4D8D');
  document.documentElement.style.setProperty('--acc',c);
}

// ================= YouTube プレイヤー =================
let player=null,ready=false,pending=null,mode='list',playing=false;
let order=[],pos=-1,curId=null,advancing=false,dragging=false,preview=null;
// プレイヤーの出来事（本体と小窓の両方のプレイヤーから呼ばれる）
function onState(e,from){
  if(from!==player)return; // いま使っていない方のプレイヤーは無視
  const S=YT.PlayerState;
  if(e.data===S.PLAYING){playing=true;if(!pipWin)$('#ph').hidden=true;if(/自動再生/.test($('#pmsg').textContent))pmsg('');wake()}
  else if(e.data===S.PAUSED){playing=false;wake()}
  else if(e.data===S.ENDED){playing=false;if(mode==='list')songEnded();wake()}
  renderPlay();
}
function onErr(e,from){
  if(from!==player)return;
  const why={2:'URLが正しくないようです',5:'この動画は再生できません',100:'動画が見つかりません（削除・非公開・メン限の可能性）',101:'配信者が埋め込み再生を許可していません',150:'配信者が埋め込み再生を許可していません',153:'プレイヤーの設定エラーです'}[e.data]||'再生エラー';
  const skip=mode==='list'&&order.length>1;
  pmsg(why+(skip?'。3秒後に次の曲へ進みます':''));
  if(skip)setTimeout(()=>next(true),3000);
}
let mainPlayer=null;
window.onYouTubeIframeAPIReady=()=>{
  const p=new YT.Player('player',{width:'100%',height:'100%',playerVars:{playsinline:1,rel:0,modestbranding:1},
    events:{onReady:()=>{ready=true;if(pending){const f=pending;pending=null;f()}},
      onStateChange:e=>onState(e,p),onError:e=>onErr(e,p)}});
  player=mainPlayer=p;
};
const withPlayer=f=>{showDock();if(ready)f();else pending=f};
function showDock(){$('#app').classList.add('has-media')}
(()=>{const t=document.createElement('script');t.src='https://www.youtube.com/iframe_api';t.onerror=()=>pmsg('YouTubeに接続できません。ネット接続を確認してください');document.head.appendChild(t)})();

function pmsg(t){const el=$('#pmsg');el.textContent=t;clearTimeout(pmsg.t);if(t)pmsg.t=setTimeout(()=>el.textContent='',6000)}
function shuffleArr(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
let ctx=[];
function startList(ids,{shuffle=db.st.shuffle,first=null}={}){
  if(!ids.length)return;
  db.st.shuffle=shuffle;save();ctx=ids.slice();
  order=shuffle?shuffleArr(ids.filter(x=>x!==first)):ids.slice();
  if(shuffle&&first)order.unshift(first);
  playId(first||order[0]);
}
function playId(id){
  const s=db.songs.find(x=>x.id===id);if(!s)return;
  mode='list';preview=null;curId=id;pos=order.indexOf(id);
  if(pos<0){order.splice(pos+1,0,id);pos=order.indexOf(id)}
  advancing=false;lastLoad=Date.now();s.plays=(s.plays||0)+1;save();
  withPlayer(()=>{lastLoad=Date.now();player.loadVideoById({videoId:s.vid,startSeconds:s.start,endSeconds:s.end});
    setTimeout(()=>{if(curId===id&&!playing)pmsg('▶ を押すと再生が始まります（ブラウザが自動再生を止めました）')},3500)});
  renderNow();tint();markCur();
}
let lastLoad=0;
function markCur(){$$('.song').forEach(li=>li.classList.toggle('cur',li.dataset.id===curId))}
function songEnded(){
  // 曲を切り替えた直後に届く「前の動画の終了」は無視する
  if(advancing||Date.now()-lastLoad<2000)return;
  const s=db.songs.find(x=>x.id===curId);
  if(s&&ready&&player.getVideoData?.().video_id!==s.vid)return;
  advancing=true;
  if(db.st.repeat==='one'){playId(curId);return}
  next(true);
}
function next(auto){
  if(!order.length)return;
  if(pos+1>=order.length){
    if(auto&&db.st.repeat==='off'){playing=false;advancing=false;try{player.pauseVideo()}catch(e){}pmsg('最後の曲まで再生しました');renderPlay();return}
    if(db.st.shuffle){const last=curId;order=shuffleArr(order.slice());if(order.length>1&&order[0]===last)order.push(order.shift())}
    pos=-1;
  }
  playId(order[pos+1]);
}
function prev(){
  if(!order.length)return;
  const s=db.songs.find(x=>x.id===curId);
  if(ready&&s&&mode==='list'&&player.getCurrentTime()-s.start>3){player.seekTo(s.start,true);return}
  playId(order[(pos-1+order.length)%order.length]);
}
function playPreview(vid,start,end,label){
  mode='preview';preview={vid,start,end,label};curId=null;markCur();tint();
  withPlayer(()=>player.loadVideoById({videoId:vid,startSeconds:start,...(end>start?{endSeconds:end}:{})}));
  $('#nowT').textContent=label||'試聴中';$('#nowA').textContent=end>start?`${fmt(start)}〜${fmt(end)} を試聴中`:'時間を探しています';
  $('#bFav').disabled=true;
  if(matchMedia('(max-width:959px)').matches)window.scrollTo({top:0,behavior:'smooth'});
}

// 表示
function renderNow(){
  const s=db.songs.find(x=>x.id===curId);
  $('#nowT').textContent=s?s.title:'まだ再生していません';
  $('#nowA').textContent=s?[s.singer||'歌い手未設定',s.artist].filter(Boolean).join(' ・ '):'曲を選ぶとここに表示されます';
  $('#bFav').disabled=!s;
  $('#bFav').classList.toggle('on',!!s?.fav);
  $('#bFav').innerHTML=`<svg><use href="#i-heart${s?.fav?'':'-o'}"/></svg>`;
  $('#ytLink').href=s?`https://www.youtube.com/watch?v=${encodeURIComponent(s.vid)}&t=${Math.floor(s.start)}s`:'https://www.youtube.com/';
  const nx=order.length>1?db.songs.find(x=>x.id===order[(pos+1)%order.length]):null;
  $('#upNext').textContent=nx?`次の曲：${nx.title}`:'次の曲：—';
  if(s&&'mediaSession' in navigator){try{navigator.mediaSession.metadata=new MediaMetadata({title:s.title,artist:s.singer||'',artwork:[{src:thumb(s.vid),sizes:'320x180',type:'image/jpeg'}]})}catch(e){}}
  renderPlay();
}
function renderPlay(){
  $('#bPlay').innerHTML=`<svg><use href="#i-${playing?'pause':'play'}"/></svg>`;
  $('#bPlay').setAttribute('aria-label',playing?'一時停止':'再生');
  $('#bShuf').classList.toggle('on',db.st.shuffle);$('#bShuf').setAttribute('aria-pressed',db.st.shuffle);
  const r=db.st.repeat;$('#bRep').classList.toggle('on',r!=='off');$('#bRep').classList.toggle('one',r==='one');
  $('#bRep').setAttribute('aria-label',{all:'リピート：全曲',one:'リピート：1曲',off:'リピート：なし'}[r]);
}
setInterval(()=>{
  if(!ready||!player||!player.getCurrentTime)return;
  let t=0;try{t=player.getCurrentTime()||0;lastPos={t,vid:player.getVideoData?.().video_id}}catch(e){return}
  let a,b;
  if(mode==='preview'&&preview){a=preview.start;b=preview.end>preview.start?preview.end:(player.getDuration()||a+1)}
  else{const s=db.songs.find(x=>x.id===curId);if(!s)return;a=s.start;b=s.end;
    if(playing&&t>=s.end-0.25)songEnded()}
  const len=Math.max(1,b-a),p=Math.min(len,Math.max(0,t-a));
  if(!dragging){const sk=$('#seek');sk.max=Math.round(len);sk.value=Math.round(p);sk.style.setProperty('--p',(p/len*100)+'%')}
  $('#tmA').textContent=fmt(p);$('#tmR').textContent='−'+fmt(len-p);
},250);

// 操作
$('#bPlay').onclick=()=>{
  if(mode==='list'&&curId){withPlayer(()=>playing?player.pauseVideo():player.playVideo());return}
  if(mode==='preview'&&ready){playing?player.pauseVideo():player.playVideo();return}
  const v=visible().map(s=>s.id);if(v.length)startList(v);else pmsg('まず曲を追加してください');
};
$('#bNext').onclick=()=>next(false);
$('#bPrev').onclick=prev;
$('#bShuf').onclick=()=>{
  db.st.shuffle=!db.st.shuffle;save();
  if(order.length){const rest=(ctx.length?ctx:order).filter(x=>x!==curId);order=db.st.shuffle?shuffleArr(rest):rest.slice();if(curId){order.unshift(curId)}pos=curId?0:-1;if(!db.st.shuffle&&curId){order=(ctx.length?ctx:order).slice();pos=order.indexOf(curId)}}
  renderPlay();renderNow();toast(db.st.shuffle?'シャッフル：オン':'シャッフル：オフ');
};
$('#bRep').onclick=()=>{db.st.repeat={all:'one',one:'off',off:'all'}[db.st.repeat];save();renderPlay();toast({all:'全曲リピート',one:'1曲リピート',off:'リピートなし'}[db.st.repeat])};
$('#bFav').onclick=()=>{const s=db.songs.find(x=>x.id===curId);if(s){s.fav=!s.fav;save();renderNow();if(db.st.view==='songs')renderSongs()}};
const seek=$('#seek');
seek.addEventListener('input',()=>{dragging=true;seek.style.setProperty('--p',(seek.value/seek.max*100)+'%')});
seek.addEventListener('change',()=>{dragging=false;if(!ready)return;const a=mode==='preview'&&preview?preview.start:(db.songs.find(x=>x.id===curId)||{}).start;if(a!=null)player.seekTo(a+ +seek.value,true)});
if('mediaSession' in navigator){try{navigator.mediaSession.setActionHandler('nexttrack',()=>next(false));navigator.mediaSession.setActionHandler('previoustrack',prev)}catch(e){}}

// ================= 小窓プレイヤー（PC：Document Picture-in-Picture） =================
// 小窓の中に pip.html を開き、そこで新しいプレイヤーを作って続きから再生する。
// 曲送りなどの仕組みはこの画面のものを使い、操作先のプレイヤー（player）だけを切り替える。
let pipWin=null,pipPlayer=null,lastPos={t:0,vid:null},pipFrom=null;
const canPip='documentPictureInPicture' in window;
function curEnd(){
  const s=db.songs.find(x=>x.id===curId);
  if(mode==='list'&&s)return s.end;
  if(preview&&preview.end>preview.start)return preview.end;
}
function moveTo(p,{t,vid},play){
  if(!vid)return;
  const end=curEnd();lastLoad=Date.now();
  const o={videoId:vid,startSeconds:t,...(end>t?{endSeconds:end}:{})};
  play?p.loadVideoById(o):p.cueVideoById(o);
}
const pipHost={
  ready(p){pipPlayer=p;const from=pipFrom;pipFrom=null;player=p;if(from)moveTo(p,from,from.play)},
  state(e,p){onState(e,p)},error(e,p){onErr(e,p)},
  toggle(){$('#bPlay').click()},next(){next(false)},prev(){prev()},
  info(){return{title:$('#nowT').textContent,sub:$('#nowA').textContent,playing,acc:getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()}}
};
async function openPip(){
  if(!canPip)return;
  if(pipWin){pipWin.focus?.();return}
  const from={...lastPos,play:playing};
  let w;try{w=await documentPictureInPicture.requestWindow({width:440,height:330})}catch(e){toast('小窓を開けませんでした');return}
  pipWin=w;pipFrom=from;w.host=pipHost;
  w.document.title='うたきり';
  w.document.body.style.cssText='margin:0;background:#100E16;overflow:hidden';
  const f=w.document.createElement('iframe');f.src=new URL('pip.html',location.href).href;f.allow='autoplay; encrypted-media';
  f.style.cssText='border:0;width:100vw;height:100vh;display:block';w.document.body.append(f);
  try{mainPlayer.pauseVideo()}catch(e){}
  $('#ph').innerHTML='<b>小窓で再生中</b><span>小窓を閉じると、ここで続きから再生します</span><button class="cta" id="pipBack" type="button">ここに戻す</button>';
  $('#ph').hidden=false;$('#pipBack').onclick=()=>w.close();
  w.addEventListener('pagehide',closePip,{once:true});
}
function closePip(){
  const from={...lastPos},was=playing;
  pipWin=null;pipPlayer=null;pipFrom=null;player=mainPlayer;
  $('#ph').innerHTML='<b>歌枠の歌だけ、流しっぱなしに。</b><span>曲を選ぶか「セトリを追加」から始めましょう</span>';
  $('#ph').hidden=!!from.vid;
  if(from.vid)moveTo(mainPlayer,from,was);
}
if(canPip)$('#bPip').hidden=false;
$('#bPip').onclick=openPip;

// 画面を消さない（Wake Lock）
let lock=null;
async function wake(){
  try{
    if(db.st.wake&&playing&&!lock&&'wakeLock' in navigator&&document.visibilityState==='visible'){lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>lock=null)}
    else if((!db.st.wake||!playing)&&lock){await lock.release();lock=null}
  }catch(e){}
}
document.addEventListener('visibilitychange',wake);

// ================= 曲一覧の操作 =================
$('#q').addEventListener('input',e=>{q=e.target.value;renderSongs()});
$('#sort').onchange=e=>{db.st.sort=e.target.value;save();renderSongs()};
$('#chips').onclick=e=>{const c=e.target.closest('[data-f]');if(!c)return;db.st.filter=c.dataset.f;save();renderSongs()};
$('#bPlayAllShuf').onclick=()=>{const v=visible().map(s=>s.id);startList(v,{shuffle:true,first:v[Math.floor(Math.random()*v.length)]})};
$('#bPlayAll').onclick=()=>startList(visible().map(s=>s.id),{shuffle:false});
$('#songs').onclick=e=>{
  const li=e.target.closest('.song');if(!li)return;
  const id=li.dataset.id,a=e.target.closest('[data-a]')?.dataset.a,s=db.songs.find(x=>x.id===id);if(!s)return;
  if(a==='fav'){s.fav=!s.fav;save();renderSongs();if(id===curId)renderNow();return}
  if(a==='menu'){openMenu(e.target.closest('[data-a]'),s);return}
  startList(visible().map(x=>x.id),{first:id});
};

// その他メニュー（スマホは下から出るシート）
function openMenu(btn,s){
  const m=$('#menu');
  m.innerHTML=`<div class="mh">${esc(s.title)}</div>
    <button data-m="next">次に再生</button><button data-m="edit">編集（開始・終了の調整）</button>
    <button data-m="singer">この歌い手の曲だけ表示</button><button data-m="yt">元配信をYouTubeで開く</button>
    <button data-m="del" class="danger">削除</button>`;
  m.hidden=false;
  if(matchMedia('(max-width:959px)').matches){m.classList.add('sheet');m.style.left=m.style.top=''}
  else{m.classList.remove('sheet');const r=btn.getBoundingClientRect();m.style.left=Math.max(8,Math.min(innerWidth-m.offsetWidth-8,r.right-m.offsetWidth))+'px';m.style.top=Math.min(innerHeight-m.offsetHeight-8,r.bottom+4)+'px'}
  $('#scrim').hidden=false;
  m.onclick=e=>{const k=e.target.closest('[data-m]')?.dataset.m;if(!k)return;closeMenu();
    if(k==='next'){if(!order.length){startList([s.id]);return}const i=order.indexOf(s.id);if(i>=0&&i!==pos){order.splice(i,1);if(i<pos)pos--}if(s.id!==curId)order.splice(pos+1,0,s.id);renderNow();toast(`「${s.title}」を次に再生します`)}
    if(k==='edit')openEdit(s);
    if(k==='singer'&&s.singer){db.st.filter='s:'+s.singer;save();renderSongs()}
    if(k==='yt')window.open(`https://www.youtube.com/watch?v=${encodeURIComponent(s.vid)}&t=${Math.floor(s.start)}s`,'_blank','noopener');
    if(k==='del')removeSong(s);
  };
}
function closeMenu(){$('#menu').hidden=true;$('#scrim').hidden=true}
$('#scrim').onclick=closeMenu;
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
function removeSong(s){
  const i=db.songs.indexOf(s);db.songs.splice(i,1);order=order.filter(x=>x!==s.id);if(curId===s.id)curId=null;save();renderSongs();
  toast(`「${s.title}」を削除しました`,()=>{db.songs.splice(i,0,s);save();renderSongs()});
}

// 編集ダイアログ
let editing=null;
function openEdit(s){
  editing=s;$('#dTitle').value=s.title;$('#dArtist').value=s.artist||'';$('#dSinger').value=s.singer||'';
  $('#dStart').value=fmt(s.start);$('#dEnd').value=fmt(s.end);$('#dlg').showModal();
}
$('#dlg').addEventListener('click',e=>{
  const d=e.target.closest('[data-d]')?.dataset.d;if(!d||!editing)return;
  const st=parseTime($('#dStart').value),en=parseTime($('#dEnd').value);
  if(d==='ps')playPreview(editing.vid,st,en,$('#dTitle').value);
  else if(d==='pe')playPreview(editing.vid,Math.max(st,en-12),en,$('#dTitle').value+'（終わり際）');
  else if(!isNaN(en))$('#dEnd').value=fmt(Math.max(st+1,en+ +d));
});
$('#dlg').addEventListener('close',()=>{
  const s=editing,v=$('#dlg').returnValue;editing=null;if(!s)return;
  if(v==='del'){removeSong(s);return}
  if(v!=='save')return;
  const st=parseTime($('#dStart').value),en=parseTime($('#dEnd').value);
  if(isNaN(st)||isNaN(en)||en<=st){toast('開始・終了の時間を確認してください');return}
  Object.assign(s,{title:$('#dTitle').value.trim()||s.title,artist:$('#dArtist').value.trim(),singer:$('#dSinger').value.trim(),start:st,end:en});
  save();renderSongs();if(s.id===curId)renderNow();toast('保存しました');
});

// ================= 歌い手の操作 =================
$('#sgrid').addEventListener('input',e=>{const n=e.target.dataset.color;if(!n)return;db.singers[n]={color:e.target.value};save();e.target.closest('.sc').style.setProperty('--c',e.target.value);tint()});
$('#sgrid').addEventListener('change',()=>renderSingers());
$('#sgrid').onclick=e=>{
  const c=e.target.closest('.sc');if(!c||e.target.closest('label'))return;const s=c.dataset.s,a=e.target.closest('[data-a]')?.dataset.a;
  if(a==='shuf'){const ids=db.songs.filter(x=>x.singer===s).map(x=>x.id);startList(ids,{shuffle:true,first:ids[Math.floor(Math.random()*ids.length)]});return}
  db.st.filter='s:'+s;go('songs');
};

// ================= セトリを追加 =================
let draft=[],aVid=null;
async function loadStream(){
  const v=parseUrl($('#aUrl').value);if(!v){toast('YouTubeのURLが読み取れません');return null}
  aVid=v;const box=$('#aStream');box.hidden=false;
  box.innerHTML=`<img src="${thumb(v)}" alt=""><div><b>配信の情報を読み込み中…</b></div>`;
  if(ready)player.cueVideoById(v);else withPlayer(()=>player.cueVideoById(v));
  showDock();$('#ph').hidden=true;preview={vid:v,start:0,end:0};mode='preview';curId=null;
  try{
    const r=await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v='+v)}`);
    if(!r.ok)throw 0;const j=await r.json();
    db.streams[v]={title:String(j.title||''),channel:String(j.author_name||'')};save();
    box.innerHTML=`<img src="${thumb(v)}" alt=""><div><b>${esc(j.title)}</b><span>${esc(j.author_name)}</span></div>`;
    if(!$('#aSinger').value)$('#aSinger').value=String(j.author_name||'');
  }catch(e){box.innerHTML=`<img src="${thumb(v)}" alt=""><div><b>配信の情報を取れませんでした</b><span>歌い手名は手で入れてください（メン限・非公開の可能性）</span></div>`}
  return v;
}
$('#aLoad').onclick=loadStream;
$('#aUrl').addEventListener('change',()=>{if(parseUrl($('#aUrl').value)!==aVid)loadStream()});
const HOW={given:'指定どおり',len:'原曲の長さで調整',next:'次の曲の頭まで（トーク込みかも）',guess:'要確認',seek:'調べています…'};
function renderDrafts(){
  $('#drafts').innerHTML=draft.map((r,i)=>`<div class="dr${r.skip?' off':''}" data-i="${i}">
    <input type="checkbox" ${r.skip?'':'checked'} aria-label="登録する">
    <div><input class="dt" value="${esc(r.title)}" aria-label="曲名" placeholder="曲名">
      <input class="da" value="${esc(r.artist)}" aria-label="原曲アーティスト" placeholder="原曲アーティスト（任意）">
      <div class="drt"><input class="ts" value="${fmt(r.start)}" aria-label="開始" inputmode="numeric">〜<input class="te" value="${isNaN(r.end)?'':fmt(r.end)}" aria-label="終了" inputmode="numeric" placeholder="終了">
        ${r.skip?`<span class="badge">トーク等（区切りに使用）</span>`:`<span class="badge ${r.how}">${HOW[r.how]}</span>`}</div>
      ${r.skip?'':`<div class="nud"><button class="chipb" data-a="ps">▶ 頭から</button><button class="chipb" data-a="pe">▶ 終わり際</button>
        <button class="chipb" data-n="-5">−5秒</button><button class="chipb" data-n="-1">−1</button><button class="chipb" data-n="1">+1</button><button class="chipb" data-n="5">+5秒</button>
        <button class="chipb" data-a="now">今の位置を終わりに</button></div>`}
    </div></div>`).join('');
  const n=draft.filter(r=>!r.skip).length;
  $('#aCommit').textContent=`${n}曲を登録する`;$('#aCommit').disabled=!n;
}
$('#aParse').onclick=async()=>{
  const rows=parseSetlist($('#aText').value);
  if(!rows.length){$('#aInfo').textContent='タイムスタンプ（例 3:12）が見つかりませんでした';return}
  if(!aVid&&!(await loadStream())){$('#aInfo').textContent='先に歌枠のURLを入れてください';return}
  draft=rows;$('#aStep3').hidden=false;
  const songs=draft.filter(r=>!r.skip);
  $('#aInfo').textContent=`${songs.length}曲を見つけました（${draft.length-songs.length}行はトーク等として除外）`;
  renderDrafts();$('#aStep3').scrollIntoView({behavior:'smooth',block:'start'});
  estimate();
};
let estToken=0;
async function estimate(){
  const tok=++estToken,targets=draft.filter(r=>!r.skip&&r.how!=='given');
  let done=0;
  for(const r of targets){
    if(tok!==estToken)return;
    const prevHow=r.how;r.how='seek';renderDrafts();
    try{
      const info=await lookupLen(r.title,r.artist);
      if(tok!==estToken)return;
      if(info){
        if(!r.artist)r.artist=info.artist;
        const e=r.start+info.sec+2;
        if(!isNaN(r.next)&&e>=r.next){r.end=r.next;r.how='next'}else{r.end=e;r.how='len'}
      }else r.how=prevHow;
    }catch(e){r.how=prevHow}
    if(isNaN(r.end)){r.end=r.start+270;r.how='guess'}
    done++;$('#aInfo').textContent=`原曲の長さを調べています ${done}/${targets.length}`;
    renderDrafts();await new Promise(f=>setTimeout(f,350));
  }
  if(tok===estToken&&targets.length)$('#aInfo').textContent='終わりの位置を決めました。気になる曲だけ確認してください';
}
$('#drafts').addEventListener('input',e=>{
  const el=e.target,i=+el.closest('.dr')?.dataset.i,r=draft[i];if(!r)return;
  if(el.classList.contains('dt'))r.title=el.value;
  if(el.classList.contains('da'))r.artist=el.value;
  if(el.classList.contains('ts')){const t=parseTime(el.value);if(!isNaN(t))r.start=t}
  if(el.classList.contains('te')){const t=parseTime(el.value);if(!isNaN(t)){r.end=t;r.how='given'}}
  if(el.type==='checkbox'){r.skip=!el.checked;renderDrafts()}
});
$('#drafts').addEventListener('click',e=>{
  const b=e.target.closest('[data-a],[data-n]');if(!b)return;const r=draft[+b.closest('.dr').dataset.i];if(!r)return;
  const a=b.dataset.a;
  if(a==='ps')playPreview(aVid,r.start,r.end,r.title);
  else if(a==='pe')playPreview(aVid,Math.max(r.start,r.end-12),r.end,r.title+'（終わり際）');
  else if(a==='now'){if(!ready||player.getVideoData?.().video_id!==aVid){toast('先に「▶ 頭から」で再生してください');return}r.end=Math.round(player.getCurrentTime());r.how='given';renderDrafts()}
  else if(b.dataset.n){r.end=Math.max(r.start+1,(isNaN(r.end)?r.start:r.end)+ +b.dataset.n);r.how='given';renderDrafts()}
});
$('#aCommit').onclick=()=>{
  if(!aVid)return;
  const singer=$('#aSinger').value.trim(),now=Date.now();let n=0,dup=0;
  draft.forEach((r,i)=>{
    if(r.skip||!r.title.trim()||isNaN(r.end)||r.end<=r.start)return;
    if(db.songs.some(s=>s.vid===aVid&&Math.abs(s.start-r.start)<3)){dup++;return}
    db.songs.push({id:uid(),vid:aVid,title:r.title.trim(),artist:r.artist.trim(),singer,start:r.start,end:r.end,fav:false,plays:0,addedAt:now+i});n++;
  });
  if(singer)singerColor(singer);if(n)showDock();
  save();estToken++;
  toast(`${n}曲を登録しました${dup?`（${dup}曲は登録済みのため省略）`:''}`);
  resetAdd();db.st.filter=singer?'s:'+singer:'all';db.st.sort='new';go('songs');
};
function resetAdd(){draft=[];aVid=null;estToken++;$('#aUrl').value='';$('#aText').value='';$('#aSinger').value='';$('#aInfo').textContent='';$('#aStream').hidden=true;$('#aStep3').hidden=true}
$('#aReset').onclick=resetAdd;

// ================= 共有・設定 =================
const pack=l=>l.map(s=>[s.vid,s.start,s.end,s.title,s.singer||'',s.artist||'']);
const unpack=a=>(Array.isArray(a)?a:[]).filter(r=>Array.isArray(r)&&/^[\w-]{11}$/.test(r[0])&&+r[2]>+r[1])
  .map((r,i)=>({id:uid(),vid:r[0],start:+r[1],end:+r[2],title:String(r[3]||'無題').slice(0,200),singer:String(r[4]||'').slice(0,100),artist:String(r[5]||'').slice(0,100),fav:false,plays:0,addedAt:Date.now()+i}));
const b64e=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const b64d=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)));
async function copy(t,ok){try{await navigator.clipboard.writeText(t);toast(ok)}catch(e){$('#mIO').value=t;toast('下の欄からコピーしてください')}}
const shareUrl=l=>location.href.split('#')[0]+'#p'+b64e(JSON.stringify(pack(l)));
$('#mShareAll').onclick=()=>db.songs.length?copy(shareUrl(db.songs),`${db.songs.length}曲のリンクをコピーしました`):toast('共有する曲がありません');
$('#mShareView').onclick=()=>{const v=visible();v.length?copy(shareUrl(v),`${v.length}曲のリンクをコピーしました`):toast('共有する曲がありません')};
$('#mExport').onclick=()=>{$('#mIO').value=JSON.stringify(pack(db.songs));toast(`${db.songs.length}曲を書き出しました`)};
$('#mImport').onclick=()=>{let a=[];try{a=unpack(JSON.parse($('#mIO').value))}catch(e){}a.length?(merge(a),toast(`${a.length}曲を読み込みました`)):toast('読み込める曲が見つかりません')};
$('#mClear').onclick=e=>{const b=e.currentTarget;if(b.dataset.arm){const old=db.songs;db.songs=[];curId=null;order=[];save();toast('全曲削除しました',()=>{db.songs=old;save()});delete b.dataset.arm;b.textContent='全曲削除'}
  else{b.dataset.arm=1;b.textContent='もう一度押すと削除';setTimeout(()=>{delete b.dataset.arm;b.textContent='全曲削除'},4000)}};
$('#mWake').onchange=e=>{db.st.wake=e.target.checked;save();wake();if(e.target.checked&&!('wakeLock' in navigator))toast('このブラウザは対応していません')};
$('#mTheme').onchange=e=>{db.st.theme=e.target.value;save();applyTheme()};
$('#mOshi').addEventListener('input',e=>{db.st.oshi=e.target.value;save();applyTheme()});
$('#mTint').onchange=e=>{db.st.singerTint=e.target.checked;save();tint()};
function merge(list){const seen=new Set(db.songs.map(s=>s.vid+'@'+Math.round(s.start)));for(const s of list)if(!seen.has(s.vid+'@'+Math.round(s.start)))db.songs.push(s);save();renderSongs()}

// 共有リンクから開いた
if(location.hash.startsWith('#p')){
  let inc=[];try{inc=unpack(JSON.parse(b64d(location.hash.slice(2))))}catch(e){}
  history.replaceState(null,'',location.pathname+location.search);
  if(inc.length){merge(inc);setTimeout(()=>toast(`共有された${inc.length}曲を読み込みました`),300)}
}

// トースト
function toast(t,undo){
  const el=$('#toast');$('#toastT').textContent=t;const b=$('#toastB');b.hidden=!undo;
  b.onclick=()=>{undo();el.classList.remove('show')};
  el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),undo?6000:2800);
}

// オフライン表示とService Worker
const net=()=>{$('#offBadge').hidden=navigator.onLine};addEventListener('online',net);addEventListener('offline',net);net();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});

if(db.songs.length)showDock();
applyTheme();renderPlay();go(db.st.view==='add'?'songs':db.st.view||'songs');
}
