// Private cues never enter guild_state, player views or shared exports.
const dmPlans=(()=>{
 let owner='',notes=[],revision=0,loaded=false,pending=null,busy=false,filterId='';
 const monsters=()=>state.encounter?.monsters||[];
 const find=id=>monsters().find(m=>m.id===id);
 const identity=()=>dm&&account?.id||'';
 const allowed=()=>owner&&identity()===owner;
 function ready(n){
  const m=find(n.mid);
  if(n.done||(n.mid&&(!m||m.phase==='退場'))||n.kind==='stage'&&(m?.bossStage?.key===n.id||m?.playedStages?.includes(n.id)))return false;
  if(n.trigger==='round')return (state.encounter?.round||1)>=n.at;
  if(n.trigger==='damage')return m&&m.damage>=n.at;
  return n.kind!=='stage';
 }
 function updateBadges(){
  if(!allowed())return;
  const count=notes.filter(ready).length;
  document.querySelectorAll('[data-plan-count]').forEach(el=>{
   el.textContent=loaded?(count?' · '+count+' 待處理':''):pending?'…':' · 重試';
   el.classList.toggle('cue-due',Boolean(count));
  });
 }
 async function load(force=false){
  if(!allowed())return false;
  if(pending)return pending;
  if(loaded&&!force)return true;
  const who=owner;
  pending=(async()=>{
   try{
    const {data,error}=await sb.from('dm_battle_plans').select('revision,notes').eq('owner_id',who).maybeSingle();
    if(error)throw error;
    if(!allowed()||who!==owner)return false;
    notes=data?.notes||[];revision=data?.revision||0;loaded=true;
    return true;
   }catch{if(owner===who)loaded=false;return false}
  })();
  const ok=await pending;
  if(owner===who){pending=null;updateBadges()}
  return ok;
 }
 function sync(){
  if(owner!==identity()){
   if($('#modal [data-private-plans]')){close();$('#modalBody').replaceChildren()}
   owner=identity();notes=[];revision=0;loaded=false;pending=null;filterId='';
  }
  if(allowed()&&document.querySelector('[data-plan-count]')){
   if(!loaded)load();
   else updateBadges();
  }
 }
 function open(html){
  if(allowed())modal(`<section data-private-plans><div class="eyebrow">DM ONLY · 私人備戰</div>${html}</section>`);
 }
 function status(n){
  if(n.done)return '已完成';
  if(n.mid&&!find(n.mid))return '需重新指定怪物';
  if(n.kind==='stage'&&find(n.mid)?.bossStage?.key===n.id)return '目前階段';
  if(n.kind==='stage'&&find(n.mid)?.playedStages?.includes(n.id))return '已登場 · 可再次切換';
  if(n.trigger==='round')return '第 '+n.at+' 回合';
  if(n.trigger==='damage')return '累積 '+n.at+' 傷害';
  return n.kind==='stage'?'手動切換':'隨時提醒';
 }
 function card(n){
  const m=find(n.mid),stage=n.kind==='stage',active=stage&&m?.bossStage?.key===n.id;
  return `<article class="plan-card ${ready(n)?'due':''}" data-plan-id="${esc(n.id)}">
   <small>${stage?'BOSS 階段':'私人提示'} · ${esc(m?.name||n.monster||'全場')} · ${status(n)}</small>
   <h3>${esc(n.title)}</h3>
   ${n.publicText?`<p>公開效果 · ${esc(n.publicText)}</p>`:''}
   ${n.body?`<p class="private-copy">${esc(n.body)}</p>`:''}
   <div class="plan-actions">${stage?(m?`<button class="primary" data-plan="switch">${active?'重新發布':'切換階段'}</button>${active?'<button data-plan="clear">結束階段</button>':''}`:''):`<button class="primary" data-plan="done">${n.done?'恢復提醒':'完成'}</button>`}
   <button data-plan="edit">編輯</button><button data-plan="remove">刪除</button></div></article>`;
 }
 function list(){
  if(filterId&&!find(filterId))filterId='';
  const rows=notes.filter(n=>!filterId||n.mid===filterId);
  const shown=rows.filter(n=>!n.done).sort((a,b)=>Number(ready(b))-Number(ready(a)));
  const done=rows.filter(n=>n.done);
  open(`<div class="section-head"><h2>階段與提示</h2><button data-close>關閉</button></div>
   <small>只有你能查看備戰內容。切換階段時，玩家會看到階段名稱與公開效果。</small>
   <div class="plan-actions"><button class="primary" data-plan="stage">＋ BOSS 階段</button><button data-plan="note">＋ DM 提示</button><button data-plan="reload">重新讀取</button></div>
   ${filterId?`<p>${esc(find(filterId).name)} <button data-plan="all">查看全部</button></p>`:''}
   ${shown.map(card).join('')||'<p>尚無待用內容。可先準備變身、台詞或援軍登場時機。</p>'}
   ${done.length?`<details><summary>已完成（${done.length}）</summary>${done.map(card).join('')}</details>`:''}`);
 }
 function edit(kind,n={}){
  const stage=kind==='stage',mid=n.mid??filterId;
  if(stage&&!monsters().length){open('<p>請先在怪物戰況新增怪物。</p><button data-close>返回戰場</button>');return}
  open(`<h2>${stage?'BOSS 階段':'DM 專屬提示'}</h2><form id="planForm">
   <label>${stage?'指定 BOSS':'提醒對象'}<select name="mid" ${stage?'required':''}><option value="">${stage?'選擇怪物':'全場'}</option>${monsters().map(m=>`<option value="${esc(m.id)}" ${mid===m.id?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label>
   <label>${stage?'階段名稱（切換後公開）':'私人標題'}<input required name="title" maxlength="60" placeholder="${stage?'第二階段 · 狂暴':'援軍登場'}" value="${esc(n.title)}"></label>
   ${stage?`<label>公開效果（僅說明）<textarea name="publicText" maxlength="600" placeholder="雙翼展開，進入飛行狀態">${esc(n.publicText)}</textarea></label>`:''}
   <label>私人台詞／劇情與操作提示<textarea name="body" maxlength="3000" rows="4" placeholder="只有 DM 看得到">${esc(n.body)}</textarea></label>
   <label>提醒時機<select name="trigger">${[['manual',stage?'手動切換':'隨時提醒'],['round','指定回合'],['damage','累積傷害達標']].map(([k,v])=>`<option value="${k}" ${n.trigger===k?'selected':''}>${v}</option>`).join('')}</select></label>
   <label id="planThreshold">回合／傷害數字<input type="number" min="1" max="999999999" name="at" value="${esc(n.at||1)}" required></label>
   <small>達標只提醒，不會自動公開。戰鬥清空後仍保留備戰內容，可重新指定怪物。</small>
   <div class="actions"><button type="button" data-plan="back">返回</button><button class="primary">私人儲存</button></div></form>`);
  const f=$('#planForm'),fields=f.elements;
  const syncTrigger=()=>{fields.at.disabled=$('#planThreshold').hidden=fields.trigger.value==='manual';fields.mid.required=stage||fields.trigger.value==='damage'};
  fields.trigger.onchange=syncTrigger;syncTrigger();
  f.onsubmit=e=>{
   e.preventDefault();
   const d=Object.fromEntries(new FormData(f));
   if(!d.title.trim())return toast('請填寫名稱');
   if(n.mid!==d.mid&&find(n.mid)?.bossStage?.key===n.id&&n.id)return toast('請先結束原怪物的公開階段');
   const item={kind,id:n.id||uid(),title:d.title.trim(),body:d.body,publicText:d.publicText||'',mid:d.mid,monster:find(d.mid)?.name||'',trigger:d.trigger,at:Number(d.at||1),done:false};
   save(n.id?notes.map(x=>x.id===n.id?item:x):[...notes,item],f.querySelector('.primary'));
  };
 }

 async function save(next,button){
  if(!allowed()||busy||!loaded)return;
  busy=true;button.disabled=true;
  const who=owner;
  try{
   const db=sb.from('dm_battle_plans');
   const op=revision?db.update({notes:next,revision:revision+1}).eq('owner_id',who).eq('revision',revision):db.insert({owner_id:who,notes:next});
   const {data,error}=await op.select('revision').maybeSingle();
   if(!allowed()||owner!==who)return;
   if(!data||error){toast('私人儲存失敗。請保留草稿並重新讀取，確認其他裝置是否已修改。');return}
   revision=data.revision;notes=next;updateBadges();
   if(button.isConnected&&$('#modal').open){filterId='';list()}
   toast('DM 私人內容已儲存');
  }catch{toast('未能儲存，請檢查連線')}finally{busy=false;button.disabled=false}
 }
 async function launch(id){
  if(busy||!allowed())return;
  filterId=id||'';
  if(loaded)return list();
  open('<p>讀取私人內容中…</p>');
  const ok=await load();
  if(!$('#modal [data-private-plans]')||!$('#modal').open)return;
  if(ok)list();else open('<p>無法讀取私人內容。</p><button data-plan="reload">重試</button><button data-close>關閉</button>');
 }
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-plan]');
  if(!b||!allowed()||busy)return;
  const action=b.dataset.plan;
  if(action==='open')return launch(b.dataset.boss);
  if(action==='reload'){loaded=false;return launch(filterId)}
  if(!loaded)return;
  if(action==='all')filterId='';
  if(action==='back'||action==='all')return list();
  if(['note','stage'].includes(action))return edit(action);
  const n=notes.find(t=>t.id===b.closest('[data-plan-id]')?.dataset.planId);
  if(!n)return;
  if(action==='edit')return edit(n.kind,n);
  if(action==='done')return save(notes.map(x=>x===n?{...x,done:!x.done}:x),b);
  if(action==='remove'){
   if(monsters().some(m=>m.bossStage?.key===n.id))return toast('請先結束已公開的階段');
   if(confirm('確定刪除此私人內容？'))return save(notes.filter(x=>x!==n),b);
   return;
  }
  const m=find(n.mid);
  if(!m)return;
  if(['switch','clear'].includes(action)){
   const clear=action==='clear';
   open(`<article data-plan-id="${esc(n.id)}"><h2>${esc(m.name)} · ${clear?'結束階段？':'確認公開階段？'}</h2>
    ${clear?'':`<h3>${esc(n.title)}</h3><p>${esc(n.publicText)}</p>`}
    <small>私人提示不會公開，傷害、防禦和異常狀態保持原值。</small>
    <div class="actions"><button data-plan="back">返回</button><button class="primary" data-plan="${clear?'stop':'publish'}">${clear?'確認結束':'確認切換'}</button></div></article>`);
   return;
  }
  if(!['stop','publish'].includes(action))return;
  busy=true;b.disabled=true;
  try{
   const ok=await enqueueBattleEdit(next=>{
    const target=next.encounter?.monsters.find(x=>x.id===n.mid);
    if(!target||!allowed()||!notes.includes(n))throw Error('請重新確認怪物與權限');
    if(action==='stop')delete target.bossStage;
    else {
     target.bossStage={key:n.id,title:n.title,text:n.publicText};
     target.playedStages=[...new Set([...(target.playedStages||[]),n.id])];
    }
   });
   if(ok){close();render();toast(action==='stop'?'已結束階段':'已公開階段 · '+n.title)}
  }finally{busy=false;b.disabled=false}
 });
 return {sync};
})();
function planButton(){
 return dm?'<button data-plan="open">DM 提示<span data-plan-count></span></button>':'';
}
function bossBadge(m){
 return m.bossStage?`<span class="boss-badge">✦ ${esc(m.bossStage.title)}${m.bossStage.text?`<small>${esc(m.bossStage.text)}</small>`:''}</span>`:'';
}
function bossButton(m){
 return dm?`<button data-plan="open" data-boss="${esc(m.id)}">BOSS 階段</button>`:'';
}
