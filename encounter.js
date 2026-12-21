// One shared encounter. Expiry uses the first round in which the effect is inactive.
function validEncounter(s){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 if(!Array.isArray(s.characters)||!s.characters.every(c=>c&&(c.tempHp===undefined||nat(c.tempHp)&&c.tempHp<=999999)))return false;
 const e=s.encounter;
 if(e===undefined)return true;
 return e&&nat(e.round)&&e.round>=1&&Array.isArray(e.monsters)&&e.monsters.every(m=>m&&typeof m.id==='string'&&typeof m.name==='string'&&[m.hp,m.def,m.magic,m.damage].every(nat)&&m.hp>0&&Array.isArray(m.effects)&&m.effects.every(x=>x&&typeof x.name==='string'&&typeof x.id==='string'&&[x.start,x.end,x.def,x.magic].every(nat)&&x.end>x.start));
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
 const a=monsterArmor(m,round),hp=Math.max(0,m.hp-m.damage),draft=monsterDrafts.get(m.id);
 return `<article class="panel monster-card" data-mid="${esc(m.id)}">
 <div class="section-head"><h2>${esc(m.name)}</h2>${dm?'<div><button data-enc="edit">編輯</button> <button data-enc="remove">移除</button></div>':''}</div>
 <strong>${hp?'HP':'倒下'} ${hp} / ${m.hp}</strong> · 累積傷害 <b>${m.damage}</b>
 <progress max="${m.hp}" value="${hp}"></progress>
 <p>物防 ${a.def} ${a.def!==m.def?'（原 '+m.def+'）':''}　魔防 ${a.magic} ${a.magic!==m.magic?'（原 '+m.magic+'）':''}</p>
 ${a.active.map(x=>`<span class="tag">${esc(x.name)} · ${x.end-round} 回合</span>`).join('')}
 ${dm?`<form data-hit><label>傷害<input type="number" name="amount" required min="0" max="99999999" inputmode="numeric" value="${esc(draft?.amount||'')}"></label><label>計算方式<select name="mode">${[['net','已扣防'],['def','扣物防'],['magic','扣魔防']].map(([k,v])=>`<option value="${k}" ${draft?.mode===k?'selected':''}>${v}</option>`).join('')}</select></label><button class="primary">登記</button></form>
 <button data-enc="status">＋ 狀態</button> ${Number.isSafeInteger(m.last)?`<button data-enc="undo">撤銷上次 ${m.last} 傷害</button>`:''}`:''}</article>`;
}
function monsterPage(){
 const enc=state.encounter||{round:1,monsters:[]};
 return `<div class="page-intro"><div class="eyebrow">ENCOUNTER</div><div class="section-head"><h1>怪物追蹤</h1>${dm?'<div><button data-enc="reset">清空本場</button> <button class="primary" data-enc="add">＋ 新增怪物</button></div>':''}</div>
 <p>共 ${enc.monsters.length} 隻 · 累積傷害 ${enc.monsters.reduce((n,m)=>n+m.damage,0)}　<button data-page="combat">返回戰鬥計算</button></p></div>
 ${roundTable(enc)}<div class="monster-grid">${enc.monsters.map(m=>monsterCard(m,enc.round)).join('')||'<p>新增怪物後，即可逐隻記錄傷害與狀態。</p>'}</div>`;
}
function encounterForm(mode,m){
 const status=mode==='status';
 const field=(label,key,value,min=0,max=999999)=>`<label>${label}<input type="number" inputmode="numeric" name="${key}" required min="${min}" max="${max}" value="${value}"></label>`;
 modal(`<h2>${status?'新增狀態 · '+esc(m.name):m?'編輯怪物':'新增怪物'}</h2>
 <form id="encounterForm"><label>${status?'狀態':'怪物'}名稱<input name="title" required maxlength="80" value="${status?'':esc(m?.name||'')}" ${status?'list="effectNames"':''}></label>
 <datalist id="effectNames"><option>灼傷</option><option>凍傷</option><option>中毒</option><option>破甲</option></datalist>
 ${status?field('持續回合','duration',3,1,999)+field('降低物防','def',0)+field('降低魔防','magic',0):
 field('最大 HP','hp',m?.hp??'',1)+field('物理防禦','def',m?.def??0)+field('魔法防禦','magic',m?.magic??0)+(m?'':field('數量','qty',1,1,100))}
 <div class="actions"><button type="button" data-close>取消</button><button class="primary">儲存</button></div></form>`);
 $('#encounterForm').onsubmit=async event=>{
  event.preventDefault();
  const form=event.target,d=Object.fromEntries(new FormData(form)),name=d.title.trim();
  if(!name)return toast('請輸入名稱');
  const fields={name,def:Number(d.def),magic:Number(d.magic)};
  await changeEncounter(form.querySelector('.primary'),m?.id,(enc,target)=>{
   if(status)target.effects.push({...fields,id:uid(),start:enc.round,end:enc.round+Number(d.duration)});
   else if(target)Object.assign(target,fields,{hp:Number(d.hp)});
   else for(let i=1;i<=Number(d.qty);i++)enc.monsters.push({...fields,id:uid(),name:d.qty>1?name+' #'+i:name,hp:Number(d.hp),damage:0,effects:[]});
  },true);
 };
}
async function changeEncounter(btn,id,mutate,dialog=false){
 if(!dm||btn.disabled)return;
 btn.disabled=true;
 const ok=await enqueueBattleEdit(next=>{
  const enc=next.encounter??={round:1,monsters:[]};
  const target=enc.monsters.find(m=>m.id===id);
  if(id&&!target)throw Error('怪物已移除');
  mutate(enc,target);
 });
 btn.disabled=false;
 if(ok){if(dialog)close();render()}
 return ok;
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-enc]');
 if(!b||!dm)return;
 const action=b.dataset.enc,id=b.closest('[data-mid]')?.dataset.mid,m=state.encounter?.monsters.find(x=>x.id===id);
 if(['status','add','edit'].includes(action))return encounterForm(action,m);
 if(['reset','remove'].includes(action)&&!confirm(m?'移除 '+m.name+' 與其所有紀錄？':'清空全部怪物與狀態並回到第 1 回合？'))return;
 changeEncounter(b,id,(enc,target)=>{
  if(action==='next')enc.round++;
  if(action==='prev')enc.round=Math.max(1,enc.round-1);
  if(action==='reset'){enc.round=1;enc.monsters=[];monsterDrafts.clear()}
  if(action==='remove')enc.monsters=enc.monsters.filter(x=>x.id!==id);
  if(action==='end')target.effects=target.effects.filter(x=>x.id!==b.dataset.fx);
  if(action==='undo'&&Number.isSafeInteger(target.last)){target.damage=Math.max(0,target.damage-target.last);delete target.last}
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
 const ok=await changeEncounter(f.querySelector('button'),id,(enc,m)=>{
  dealt=hitMonster(m,enc.round,Number(d.amount),d.mode);
  monsterDrafts.set(id,{mode:d.mode});
 });
 if(ok)toast('已登記 '+dealt+' 傷害');
});

function monsterShortcut(){
 const enc=state.encounter;
 const due=enc?.monsters.flatMap(m=>m.effects.filter(x=>x.end===enc.round+1&&x.start<=enc.round).map(x=>m.name+' · '+x.name))||[];
 return `<button class="round-link" data-page="monsters">怪物追蹤${enc?.monsters.length?' · 第 '+enc.round+' 回合':''} ↗${due.length?'<br>最後一回合<br>'+due.map(esc).join('<br>'):''}</button>`;
}
