// Keep past totals independent of the current roster, gear, and monster names.
let reportSelection='', reportMonster='', autoReport='';
function battleReport(s){
 const b=s.battleDamage||{}, actors=new Map(), enemies=new Map();
 function actor(id,name,npc=false){
  if(!actors.has(id))actors.set(id,{id,name,npc,damage:0,healing:0});
  return actors.get(id);
 }
 for(const c of s.characters)actor(c.id,c.name);
 for(const m of s.encounter?.monsters||[])enemies.set(m.id,{id:m.id,name:m.name,damage:m.damage});
 for(const e of b.entries||[]){
  const a=actor(e.characterId,e.name,e.npc);
  a.damage+=e.total;
  if(e.enemyId){
   if(!enemies.has(e.enemyId))enemies.set(e.enemyId,{id:e.enemyId,name:e.enemyName||'已移除怪物',damage:0,removed:true});
   const m=enemies.get(e.enemyId);
   if(m.removed)m.damage+=e.total;
   a.hits??=[];
   let hit=a.hits.find(x=>x.id===e.enemyId);
   if(!hit){hit={id:e.enemyId,total:0};a.hits.push(hit)}
   hit.total+=e.total;
  }
 }
 for(const e of b.heals||[])actor(e.characterId,e.name,e.npc).healing+=e.total;
 for(const e of b.hpChanges||[])if(e.operation==='治療'&&e.healerId)actor(e.healerId,e.healerName,e.npc).healing+=Math.max(0,e.after-e.before);
 return {actors:[...actors.values()],enemies:[...enemies.values()]};
}
function logHeal(s,c,total,npc=false){
 if(!Number.isSafeInteger(total)||total<0)throw Error('請輸入有效的治療量');
 if(!total)return;
 s.battleDamage??={entries:[]};
 (s.battleDamage.heals??=[]).push({characterId:c.id,name:c.name,total,npc,at:new Date().toISOString()});
}
function reportLabel(r){return r.title+' · '+new Date(r.at).toLocaleString('zh-TW')}
function reportPanel(){
 if(autoReport&&autoReport===reportSelection&&(battleEntries().length||state.battleDamage?.heals?.length||state.battleDamage?.hpChanges?.length||state.encounter?.monsters.some(m=>m.damage))){
  autoReport=reportSelection=reportMonster='';
 }
 const past=state.battleReports||[],saved=past.find(x=>x.id===reportSelection);
 const r=saved||battleReport(state),enemy=r.enemies.find(m=>m.id===reportMonster);
 const rows=r.actors.map(a=>({...a,damage:enemy?a.hits?.find(x=>x.id===enemy.id)?.total||0:a.damage}));
 function chart(key,title){
  const sum=rows.reduce((n,a)=>n+a[key],0),max=Math.max(1,...rows.map(a=>a[key]));
  return `<section class="bars ${key}"><h3>${title}<strong>${sum.toLocaleString()}</strong></h3>${[...rows].sort((a,b)=>b[key]-a[key]).map(a=>`<div class="score-line"><span>${esc(a.name)}${a.npc?' · NPC':''}</span><div aria-hidden="true"><i style="width:${100*a[key]/max}%"></i></div><b>${a[key].toLocaleString()}</b></div>`).join('')}</section>`;
 }
 return `<section class="panel report-panel">
 <div class="section-head"><h2>戰鬥統計</h2>${dm&&!saved?'<button data-add-npc>＋ NPC 紀錄</button><button data-reset-battle>結束戰鬥</button>':''}</div>
 <div class="report-filters"><label>戰鬥場次<select data-report-select><option value="">進行中</option>${past.map(p=>`<option value="${esc(p.id)}" ${p===saved?'selected':''}>${esc(reportLabel(p))}</option>`).join('')}</select></label>
 <label>傷害對象<select data-report-enemy><option value="">全部目標</option>${r.enemies.map(m=>`<option value="${esc(m.id)}" ${enemy===m?'selected':''}>${esc(m.name)} · 累積 ${m.damage}</option>`).join('')}</select></label></div>
 <div class="report-charts">${chart('damage',enemy?'對 '+esc(enemy.name)+' 的傷害':'總傷害')}${chart('healing','全場治療量')}</div>
 <small>夥伴傷害計入主人。未指定來源的怪物傷害僅計入怪物累積。切換目標只篩選傷害。</small></section>`;
}
document.addEventListener('change',e=>{
 const el=e.target;
 if(!el.matches('[data-report-select],[data-report-enemy]'))return;
 if(el.hasAttribute('data-report-select')){reportSelection=el.value;reportMonster=''}
 else reportMonster=el.value;
 el.closest('.report-panel').outerHTML=reportPanel();
});
function archiveBattle(s,title,id,at){
 const report=battleReport(s);
 (s.battleReports??=[]).unshift({...report,title,id,at});
 s.battleDamage={entries:[]};
 for(const m of s.encounter?.monsters||[]){m.damage=0;delete m.last;delete m.lastHitId}
}
function finishBattle(){
 const stats=battleReport(state);
 const sum=k=>stats.actors.reduce((n,a)=>n+a[k],0);
 const defaultName='戰鬥 '+((state.battleReports?.length||0)+1);
 modal(`<form id="finishBattle"><h2>結束戰鬥並保存統計？</h2>
 <label>場次名稱<input name="title" maxlength="80" value="${defaultName}"></label>
 <p>傷害 ${sum('damage')} · 治療 ${sum('healing')}</p>
 <p>保存統計後，清空本場紀錄與怪物累積傷害。HP、臨時 HP、已消耗資源及技能次數都不恢復。怪物、狀態與回合保留。</p>
 <div class="actions"><button type="button" data-close>取消</button><button class="primary">保存並結束戰鬥</button></div></form>`);
 $('#finishBattle').onsubmit=async e=>{
  e.preventDefault();
  if(!dm||recordingBattle)return;
  const form=e.target,title=form.elements.title.value.trim()||defaultName;
  const id=uid(),button=form.querySelector('.primary');
  recordingBattle=button.disabled=true;
  try{
   if(await enqueueBattleEdit(s=>archiveBattle(s,title,id,new Date().toISOString()))){
    combatDrafts.clear();pendingSkills.clear();companionDamageDrafts.clear();healingDrafts.clear();monsterDrafts.clear();
    autoReport=reportSelection=id;reportMonster='';
    close();render();toast('已保存「'+title+'」，可至怪物追蹤查看');
   }
  }finally{recordingBattle=button.disabled=false}
 };
}
function currentNpcs(){
 return battleReport(state).actors.filter(a=>a.npc);
}
function healerOptions(){
 return [...state.characters,...currentNpcs()].map(a=>`<option value="${esc(a.id)}">${esc(a.name)}${a.npc?' · NPC':''}</option>`).join('');
}
function npcEntry(){
 const monsters=(state.encounter?.monsters||[]).filter(m=>m.phase!=='退場');
 modal(`<form id="npcEntry"><h2>NPC 戰鬥紀錄</h2>
 <label>NPC 名稱<input name="actor" maxlength="60" list="npcNames" required placeholder="輸入或選擇本場 NPC" autofocus></label>
 <datalist id="npcNames">${currentNpcs().map(a=>`<option value="${esc(a.name)}"></option>`).join('')}</datalist>
 <label>攻擊目標<select name="enemy"><option value="">不指定</option>${monsters.map(m=>`<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select></label>
 <label>實際傷害（已扣防）<input type="number" min="0" max="20000000" name="damage" placeholder="0"></label>
 <label>實際治療量<input type="number" min="0" max="20000000" name="healing" placeholder="0"></label>
 <small>同名 NPC 在本場合併統計。只登記已結算數字，不會修改角色 HP。</small>
 <div class="actions"><button type="button" data-close>取消</button><button class="primary">登記</button></div></form>`);
 $('#npcEntry').onsubmit=async e=>{
  e.preventDefault();
  const f=e.target,d=Object.fromEntries(new FormData(f)),name=d.actor.trim(),damage=Number(d.damage),heal=Number(d.healing),btn=f.querySelector('.primary');
  if(!dm||btn.disabled)return;
  if(!name||!(damage||heal))return toast('請填寫 NPC 名稱與傷害或治療量');
  btn.disabled=true;
  const ok=await enqueueBattleEdit(next=>{
   const c={id:'npc:'+name.normalize('NFKC').toLowerCase(),name};
   next.battleDamage??={entries:[]};
   if(damage){
    const enemy=next.encounter?.monsters.find(m=>m.id===d.enemy);
    const formula='NPC · 已結算傷害'+applyEnemyHit(next,d.enemy,damage);
    next.battleDamage.entries.push({id:uid(),characterId:c.id,name,npc:true,total:damage,enemyId:d.enemy,enemyName:enemy?.name,formula,at:new Date().toISOString()});
   }
   logHeal(next,c,heal,true);
  });
  btn.disabled=false;
  if(ok){reportSelection=reportMonster='';close();render();toast(name+' 已登記')}
 };
}
document.addEventListener('click',e=>{
 if(!dm)return;
 if(e.target.closest('[data-add-npc]'))npcEntry();
 if(e.target.closest('[data-reset-battle]')&&!recordingBattle)finishBattle();
});

document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-log-heal]');
 if(!dm||!btn)return;
 const row=btn.closest('[data-combat-row]'),id=row.dataset.combatRow;
 if(pendingSkills.has(id))return;
 const c=state.characters.find(x=>x.id===id),panel=row.querySelector('.healing-panel');
 const value=key=>panel.querySelector('[data-healing-'+key+']').value;
 const r=healingCalculation(c,value('roll'),value('item'),value('bonus'),state,readHealingEffects(panel));
 if(r.error)return toast(r.error);
 modal(`<form id="logHeal"><h2>${esc(c.name)} · 登記治療</h2><p>計算結果 ${r.total}${r.self?' · 自身回復 '+r.self:''}</p>
 <label>實際治療量（含自身回復，扣除溢補）<input type="number" name="total" value="${r.total+r.self}" min="1" max="${r.total+r.self}" required></label>
 <small>只加入統計，不會調整 HP 或消耗資源。已透過技能確認或指定治療者的補血不必重複登記。</small>
 <div class="actions"><button type="button" data-close>取消</button><button class="primary">登記</button></div></form>`);
 $('#logHeal').onsubmit=async event=>{
  event.preventDefault();
  const f=event.target,save=f.querySelector('.primary'),total=Number(f.elements.total.value);
  if(save.disabled||!dm)return;
  save.disabled=true;
  if(await enqueueBattleEdit(next=>logHeal(next,c,total))){
   healingDrafts.set(id,{...healingDrafts.get(id),roll:''});
   close();render();toast('已登記治療 '+total);
  }
  save.disabled=false;
 };
});
function validReports(s){
 const num=x=>Number.isSafeInteger(x)&&x>=0;
 const named=x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&num(x.damage);
 const heals=s.battleDamage?.heals;
 return (heals===undefined||Array.isArray(heals)&&heals.every(h=>h&&typeof h.characterId==='string'&&typeof h.name==='string'&&num(h.total)))&&
 (s.battleReports===undefined||Array.isArray(s.battleReports)&&s.battleReports.every(r=>r&&typeof r.id==='string'&&typeof r.title==='string'&&typeof r.at==='string'&&Array.isArray(r.enemies)&&r.enemies.every(named)&&Array.isArray(r.actors)&&r.actors.every(a=>named(a)&&num(a.healing)&&(a.hits===undefined||Array.isArray(a.hits)&&a.hits.every(h=>h&&typeof h.id==='string'&&num(h.total))))));
}
