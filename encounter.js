// One shared encounter. Expiry uses the first round in which the effect is inactive.
function validEncounter(s){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 if(!Array.isArray(s.characters)||!s.characters.every(c=>c&&(c.tempHp===undefined||nat(c.tempHp)&&c.tempHp<=999999)))return false;
 const e=s.encounter;
 if(e===undefined)return true;
 return e&&nat(e.round)&&e.round>=1&&Array.isArray(e.monsters)&&e.monsters.every(m=>m&&typeof m.id==='string'&&typeof m.name==='string'&&[m.def,m.magic,m.damage].every(nat)&&(m.phase===undefined||battlePhases.includes(m.phase))&&Array.isArray(m.effects)&&m.effects.every(x=>x&&typeof x.name==='string'&&typeof x.id==='string'&&[x.start,x.end,x.def,x.magic].every(nat)&&x.end>x.start));
}
function monsterArmor(m,round){
 const active=m.effects.filter(x=>x.start<=round&&round<x.end);
 const defense=k=>Math.max(0,m[k]-active.reduce((n,x)=>n+x[k],0));
 return {active,def:defense('def'),magic:defense('magic')};
}
function hitMonster(m,round,amount,mode){
 const armor=monsterArmor(m,round);
 const dealt=Math.max(0,amount-(['magic','def'].includes(mode)?armor[mode]:0));
 m.damage+=dealt;
 m.last=dealt;
 return dealt;
}
function roundTable(enc){
 const rows=enc.monsters.flatMap(m=>m.effects.map(x=>({m,x,left:x.end-enc.round}))).filter(r=>r.left>=0&&r.x.start<=enc.round).sort((a,b)=>a.left-b.left);
 return `<section class="panel round-board"><div class="section-head"><h2>第 ${enc.round} 回合</h2>${dm?`<div><button data-enc="prev" ${enc.round<=1?'disabled':''}>上一回合</button> <button class="primary" data-enc="next">下一回合 →</button></div>`:''}</div>
 <small>施加當回合算第 1 回合。減防自動套用，灼傷、中毒等傷害請手動登記。</small>
 ${rows.length?`<table><thead><tr><th>怪物</th><th>狀態與減防</th><th>剩餘回合</th><th>到期</th>${dm?'<th></th>':''}</tr></thead><tbody>${rows.map(({m,x,left})=>`<tr class="${left<=1?'expires':''}"><td>${esc(m.name)}</td><td>${esc(x.name)} ${x.def?'物防 −'+x.def:''} ${x.magic?'魔防 −'+x.magic:''}</td><td>${left===0?'已結束':left===1?'最後 1 回合':left}</td><td>第 ${x.end} 回合</td>${dm?`<td><button data-enc="end" data-mid="${esc(m.id)}" data-fx="${esc(x.id)}">移除</button></td>`:''}</tr>`).join('')}</tbody></table>`:'<p>尚無生效中的狀態</p>'}</section>`;
}
const monsterDrafts=new Map();
function monsterCard(m,round){
 const a=monsterArmor(m,round),draft=monsterDrafts.get(m.id);
 return `<article class="panel monster-card" data-mid="${esc(m.id)}">
 <div class="section-head"><h2>${esc(m.name)}</h2>${dm?'<div><button data-enc="edit">編輯</button> <button data-enc="remove">移除</button></div>':''}</div>
 ${bossBadge(m)}<div class="monster-phase">${phaseField(m)} <strong>累積傷害 ${m.damage}</strong></div>
 <p>物防 ${a.def} ${a.def!==m.def?'（原 '+m.def+'）':''}　魔防 ${a.magic} ${a.magic!==m.magic?'（原 '+m.magic+'）':''}</p>
 ${a.active.map(x=>`<span class="tag">${esc(x.name)} · ${x.end-round} 回合</span>`).join('')}
 ${dm?`<form data-hit><label class="strike-owner">傷害來源<select name="actor"><option value="">不指定</option>${healerOptions()}</select></label><label>傷害<input type="number" name="amount" required min="0" max="99999999" inputmode="numeric" value="${esc(draft?.amount||'')}"></label><label>計算方式<select name="mode">${[['net','已扣防'],['def','扣物防'],['magic','扣魔防']].map(([k,v])=>`<option value="${k}" ${draft?.mode===k?'selected':''}>${v}</option>`).join('')}</select></label><button class="primary">登記</button></form>
 ${bossButton(m)} <button data-enc="status">＋ 狀態</button> ${Number.isSafeInteger(m.last)?`<button data-enc="undo">撤銷手動登記  ${m.last} 傷害</button>`:''}`:''}</article>`;
}
function monsterPage(embedded=false){
 const enc=state.encounter||{round:1,monsters:[]};
 return `<div class="page-intro"><div class="eyebrow">ENCOUNTER</div><div class="section-head"><h1>怪物戰況</h1>${dm?'<div><button data-enc="reset">清除怪物</button> <button class="primary" data-enc="add">＋ 新增怪物</button></div>':''}</div>
 <p>共 ${enc.monsters.length} 隻 · 累積傷害 ${enc.monsters.reduce((n,m)=>n+m.damage,0)}　${embedded?'<button data-close>關閉戰況</button>':'<button data-page="combat">返回戰鬥計算</button>'}</p></div>
 ${reportPanel()}${roundTable(enc)}<div class="monster-grid">${enc.monsters.map(m=>monsterCard(m,enc.round)).join('')||'<p>新增怪物後，即可逐隻記錄傷害與狀態。</p>'}</div>`;
}
function encounterForm(mode,m){
 const status=mode==='status',back=Boolean($('#modal .encounter-popup'));
 const field=(label,key,value,min=0,max=999999)=>`<label>${label}<input type="number" inputmode="numeric" name="${key}" required min="${min}" max="${max}" value="${value}"></label>`;
 modal(`<h2>${status?'新增狀態 · '+esc(m.name):m?'編輯怪物':'新增怪物'}</h2>
 <form id="encounterForm"><label>${status?'狀態':'怪物'}名稱<input name="title" required maxlength="80" value="${status?'':esc(m?.name||'')}" ${status?'list="effectNames"':''}></label>
 <datalist id="effectNames"><option>灼傷</option><option>凍傷</option><option>中毒</option><option>破甲</option></datalist>
 ${status?field('持續回合','duration',3,1,999)+field('降低物防','def',0)+field('降低魔防','magic',0):
 field('物理防禦','def',m?.def??0)+field('魔法防禦','magic',m?.magic??0)+(m?'':field('數量','qty',1,1,100))}
 <div class="actions"><button type="button" data-close>取消</button><button class="primary">儲存</button></div></form>`);
 $('#encounterForm').onsubmit=async event=>{
  event.preventDefault();
  const form=event.target,d=Object.fromEntries(new FormData(form)),name=d.title.trim();
  if(!name)return toast('請輸入名稱');
  const fields={name,def:Number(d.def),magic:Number(d.magic)};
  await changeEncounter(form.querySelector('.primary'),m?.id,(enc,target)=>{
   if(status)target.effects.push({...fields,id:uid(),start:enc.round,end:enc.round+Number(d.duration)});
   else if(target)Object.assign(target,fields);
   else for(let i=1;i<=Number(d.qty);i++)enc.monsters.push({...fields,id:uid(),name:d.qty>1?name+' #'+i:name,damage:0,effects:[]});
  },true,back);
 };
}
async function changeEncounter(btn,id,mutate,dialog=false,back=Boolean(btn.closest(".encounter-popup"))){
 if(!dm||btn.disabled)return;
 btn.disabled=true;
 const ok=await enqueueBattleEdit(next=>{
  const enc=next.encounter??={round:1,monsters:[]};
  const target=enc.monsters.find(m=>m.id===id);
  if(id&&!target)throw Error('怪物已移除');
  mutate(enc,target,next);
 });
 btn.disabled=false;
 if(ok){
  const reopen=back&&$('#modal').open;
  const top=$('#modal').scrollTop;
  if(dialog&&!reopen)close();
  render();
  if(reopen){openBattleBoard();if(!dialog)$('#modal').scrollTop=top}
 }
 return ok;
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-enc]');
 if(!b||!dm)return;
 const action=b.dataset.enc,id=b.closest('[data-mid]')?.dataset.mid,m=state.encounter?.monsters.find(x=>x.id===id);
 if(['status','add','edit'].includes(action))return encounterForm(action,m);
 if(['reset','remove'].includes(action)&&!confirm(m?'移除 '+m.name+' 與其所有紀錄？':'清除怪物與狀態並回到第 1 回合？玩家與 NPC 統計將保留。'))return;
 changeEncounter(b,id,(enc,target,next)=>{
  if(action==='next')enc.round++;
  if(action==='prev')enc.round=Math.max(1,enc.round-1);
  if(action==='reset'){enc.round=1;enc.monsters=[];monsterDrafts.clear()}
  if(action==='remove')enc.monsters=enc.monsters.filter(x=>x.id!==id);
  if(action==='end')target.effects=target.effects.filter(x=>x.id!==b.dataset.fx);
  if(action==='undo'&&Number.isSafeInteger(target.last)){
   if(target.lastHitId&&next.battleDamage)next.battleDamage.entries=next.battleDamage.entries.filter(e=>e.id!==target.lastHitId);
   delete target.lastHitId;target.damage=Math.max(0,target.damage-target.last);delete target.last}
 });
});
document.addEventListener('input',e=>{
 const f=e.target.closest('[data-hit]');
 if(f)monsterDrafts.set(f.closest('[data-mid]').dataset.mid,Object.fromEntries(new FormData(f)));
});
document.addEventListener('submit',async e=>{
 const f=e.target.closest('[data-hit]');
 if(!f||!dm)return;
 e.preventDefault();
 const id=f.closest('[data-mid]').dataset.mid,d=Object.fromEntries(new FormData(f));
 let dealt;
 const ok=await changeEncounter(f.querySelector('button'),id,(enc,m,next)=>{
  dealt=hitMonster(m,enc.round,Number(d.amount),d.mode);
  delete m.lastHitId;
  const a=[...next.characters,...currentNpcs()].find(x=>x.id===d.actor);
  if(a){
   next.battleDamage??={entries:[]};
   m.lastHitId=uid();
   next.battleDamage.entries.push({id:m.lastHitId,characterId:a.id,name:a.name,npc:a.npc,enemyId:m.id,enemyName:m.name,total:dealt,formula:'手動登記 → '+m.name,at:new Date().toISOString()});
  }
  monsterDrafts.set(id,{mode:d.mode});
 });
 if(ok)toast('已登記 '+dealt+' 傷害');
});

const battlePhases=['穩定','負傷','重傷','瀕死','退場'];
function phaseField(m){
 const phase=m.phase||battlePhases[0];
 return dm?`<select data-phase="${esc(m.id)}" aria-label="${esc(m.name)}戰況">${battlePhases.map(x=>`<option ${x===phase?'selected':''}>${x}</option>`).join('')}</select>`:esc(phase);
}
function monsterEffects(m,round){
 const a=monsterArmor(m,round);
 return `${bossBadge(m)}<span>物防 ${a.def} · 魔防 ${a.magic}</span> ${a.active.map(x=>`<span class="effect-chip ${x.end-round===1?'ending':''}">${esc(x.name)} · ${x.end-round===1?'最後 1':x.end-round} 回合</span>`).join(' ')}`;
}
function battleBoard(){
 const {monsters,round}=state.encounter||{monsters:[],round:1};
 return `<section class="panel field-board">
 <div class="section-head"><h2>怪物戰況 · 第 ${round} 回合</h2><div>${dm?' <button data-enc="add">＋ 怪物</button> ':''}<button data-battle-board>完整戰況</button> ${planButton()} ${dm&&monsters.length?'<button class="primary" data-enc="next">下一回合 →</button>':''}</div></div>
 ${monsters.map(m=>`<article data-mid="${esc(m.id)}" class="${m.phase==='退場'?'retired':''}"><div><strong>${esc(m.name)}</strong> · 累積傷害 <b>${m.damage}</b></div>${phaseField(m)}<div>${monsterEffects(m,round)}</div>${dm?`<div class="field-commands">${bossButton(m)}<button data-enc="status">＋ 狀態</button></div>`:''}</article>`).join('')||'<small>新增怪物後，在攻擊面板選擇目標即可累積傷害。戰況由 DM 判定。</small>'}
 ${monsters.flatMap(m=>m.effects.filter(x=>x.end===round).map(x=>`<small>${esc(m.name)} · ${esc(x.name)} 已結束　</small>`)).join('')}
 </section>`;
}
function monsterShortcut(){
 const enc=state.encounter;
 const due=enc?.monsters.filter(m=>m.phase!=='退場').flatMap(m=>m.effects.filter(x=>x.end===enc.round+1&&x.start<=enc.round).map(x=>m.name+' · '+x.name))||[];
 return `${dm?'<button data-add-npc>＋ NPC 紀錄</button>':''}${planButton()}<button class="round-link"  data-battle-board>怪物戰況${enc?.monsters.length?' · 第 '+enc.round+' 回合':''} ↗${due.length?'<br>最後一回合<br>'+due.map(esc).join('<br>'):''}</button>`;
}
function openBattleBoard(){
 modal(`<div class="encounter-popup">${monsterPage(true)}</div>`,'grant');
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-battle-board]'))openBattleBoard();
});
document.addEventListener('change',async e=>{
 const el=e.target.closest('[data-phase]');
 if(!dm||!el)return;
 const phase=el.value;
 const ok=await changeEncounter(el,el.dataset.phase,(_,m)=>m.phase=phase);
 if(!ok)el.value=state.encounter.monsters.find(m=>m.id===el.dataset.phase)?.phase||battlePhases[0];
});
function targetPicker(draft,hero){
 const list=state.encounter?.monsters.filter(m=>m.phase!=='退場')||[];
 if(!dm||!list.length)return '';
 return `<div class="enemy-target">
 <label>攻擊目標<select data-enemy><option value="">不指定 · 手動護甲</option>${list.map(m=>`<option value="${esc(m.id)}" ${draft.enemyId===m.id?'selected':''}>${esc(m.name)} · ${m.phase||'穩定'}</option>`).join('')}</select></label>
 ${hero?'':`<select data-pet-mode aria-label="夥伴攻擊類型"><option value="physical">物理攻擊</option><option value="magic" ${draft.petMode==='magic'?'selected':''}>魔法攻擊</option></select>`}
 <button data-battle-board>怪物戰況</button><div data-enemy-status></div></div>`;
}
function syncEnemy(box){
 const picker=box.querySelector('[data-enemy]');
 if(!picker)return {};
 const row=box.closest('[data-combat-row]'),pet=box.querySelector('[data-pet-mode]');
 const choice=pendingSkills.get(row.dataset.combatRow)?.choice;
 const friendly=!pet&&choice?.effect==='受傷'&&choice.target;
 picker.disabled=Boolean(friendly);
 const m=!friendly&&state.encounter?.monsters.find(m=>m.id===picker.value&&m.phase!=='退場');
 const armor=box.querySelector('[data-target-armor]'),info=box.querySelector('[data-enemy-status]');
 const mode=pet?.value||row.querySelector('[data-attack-mode]').value;
 if(m){
  const round=state.encounter.round;
  if(!armor.readOnly)armor.dataset.manual=armor.value;
  armor.readOnly=true;
  armor.value=monsterArmor(m,round)[mode==='magic'?'magic':'def'];
  info.innerHTML=`<b>累積 ${m.damage}</b> · ${monsterEffects(m,round)}`;
 }else{
  if(armor.readOnly)armor.value=armor.dataset.manual||'';
  armor.readOnly=false;
  info.textContent=friendly?'本次技能指定隊友，不計入怪物傷害。':'';
 }
 return {enemyId:m?.id||'',manualArmor:armor.dataset.manual,petMode:pet?.value};
}
function applyEnemyHit(data,id,total){
 if(!id)return '';
 const m=data.encounter?.monsters.find(x=>x.id===id&&x.phase!=='退場');
 if(!m)throw Error('目標已離場，請重新選擇。');
 // total has already passed through resistance and armor in targetDamage.
 m.damage+=total;
 return ' → '+m.name;
}
