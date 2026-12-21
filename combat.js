const combatDrafts=new Map();
function temporaryLimitReduction(limit, baseMax) {
 if(Number.isInteger(limit?.reduction))return limit.reduction;
 return Number.isInteger(limit?.max)?Math.max(0,Number(baseMax)-limit.max):0;
}
function hpValues(c){
 const p=c?.profile||{},old=String(p.hp||'').trim(),pair=old.match(/^(\d{1,6})\s*[/／]\s*(\d{1,6})$/);
 const baseMax=p.hpMax??(pair?pair[2]:''),limit=c?.temporaryLimits?.hp;
 const max=limit&&/^\d{1,6}$/.test(String(baseMax))?String(Math.max(0,Number(baseMax)-temporaryLimitReduction(limit,baseMax))):baseMax;
 const current=pair?pair[1]:old;
 return {current:max!==''&&/^\d{1,6}$/.test(current)?String(Math.min(Number(current),Number(max))):current,max,baseMax};
}
function hpDisplay(c){const h=hpValues(c);return `${h.current||'—'} / ${h.max||'—'}`}
function targetDamage(raw, attack = {}) {
 const armorText = String(attack.targetArmor ?? '').trim();
 if (armorText && !/^\d{1,6}$/.test(armorText)) return {error:'目標護甲請填 0–999999 的整數。'};
 const armor = Number(armorText);
 const resisted = attack.resisted === true;
 const afterResistance = resisted ? Math.floor(raw / 2) : raw;
 const total = Math.max(0, afterResistance - armor);
 const mitigation = `原傷害 ${raw}${resisted ? ` → 抗性減半 ${afterResistance}` : ''} − 護甲 ${armor} → 實傷 ${total}`;
 return {raw, armor, resisted, afterResistance, total, mitigation};
}
function weaponWeaknessDraft(c, draft, data=state) {
 const next={...draft};
 for(const slot of ['weapon','offhand']) {
  const item=data.items.find(i=>i.id===c.equipment?.[slot] && i.owner===c.id && i.qty>0);
  const weak=Boolean(item?.element && draft.weaknesses?.includes(item.element));
  const key=JSON.stringify([item?.id||'',item?.element||'',weak]);
  const previous=draft[slot+'WeaknessKey'];
  if(previous!==key && (previous!==undefined || weak))next[slot+'Multiplier']=weak?'1.5':'1';
  next[slot+'WeaknessKey']=key;
 }
 return next;
}
function targetWeaknessFields(draft) {
 return `<fieldset class="target-weaknesses"><legend>目標弱屬</legend><div>${equipmentElements.map(([name,color,icon])=>`<label class="element-badge element-${color}"><input type="checkbox" data-target-weakness value="${esc(name)}" ${draft.weaknesses?.includes(name)?'checked':''} ${dm?'':'disabled'}>${icon} 弱${esc(name)}</label>`).join('')}</div><small>對應武器預設 1.5 倍，可在主／副武器倍率手動調整。</small></fieldset>`;
}
function targetFields(draft, weapons=false) {
 const disabled = dm ? '' : 'disabled';
 return `${targetPicker(draft,weapons)}<div class="target-defense"><label>目標護甲 <input type="number" min="0" max="999999" step="1" inputmode="numeric" placeholder="0" data-target-armor value="${esc((draft.enemyId?draft.manualArmor:draft.targetArmor) ?? '')}" ${disabled}></label><label><input type="checkbox" data-target-resistance ${draft.resisted ? 'checked' : ''} ${disabled}>目標對本次傷害有抗性</label>${weapons?targetWeaknessFields(draft):''}</div>`;
}
function readTargetFields(box) {
 return {...syncEnemy(box),targetArmor:box.querySelector('[data-target-armor]').value, resisted:box.querySelector('[data-target-resistance]').checked,weaknesses:Array.from(box.querySelectorAll('[data-target-weakness]:checked'),input=>input.value)};
}
function weaponFixedBonus(item, mode) {
 if (!item) return '0';
 const holySymbol = String(item.name || '').includes('聖徽');
 return holySymbol === (mode === 'magic') ? item.damageBonus || '0' : '0';
}
function combatCalculation(c,roll,ability,s=state,attack={}){
 const equipped=slot=>s.items.find(i=>i.id===c.equipment?.[slot]&&i.owner===c.id&&i.qty>0),weapon=equipped('weapon'),offhand=equipped('offhand'),bonus=weaponFixedBonus(weapon,attack.mode),offhandBonus=weaponFixedBonus(offhand,attack.mode),modifier=abilityModifier(c.abilities?.[ability]?.score,c.abilities?.[ability]?.modifierUnlocked),weapons={weapon,offhand};
 if(!/^[+-]?\d{1,6}$/.test(bonus))return {error:'主武器傷害加值不是有效數字，請先編輯裝備。',...weapons};
 if(!/^[+-]?\d{1,6}$/.test(offhandBonus))return {error:'副武器傷害加值不是有效數字，請先編輯裝備。',...weapons};
 const attacks={};for(const [slot,item,fixed] of [['weapon',weapon,bonus],['offhand',offhand,offhandBonus]]){const dice=item?String(attack[slot+'Roll']||'0'):'0',multiplier=item?String(attack[slot+'Multiplier']||'1'):'1';if(!/^\d{1,6}$/.test(dice)||!['1','1.2','1.3','1.5','2'].includes(multiplier))return {error:(slot==='weapon'?'主武器':'副武器')+'請填入有效骰點與倍率。',...weapons};const scaled=Math.floor(Number(dice)*Math.round(Number(multiplier)*10)/10);attacks[slot]={dice:Number(dice),multiplier:Number(multiplier),scaled,bonus:Number(fixed),total:scaled+Number(fixed)}}
 if(!abilityFields.some(([k])=>k===ability))return {error:'請選擇本角色使用的能力調整值。',...weapons,attacks};
 if(modifier==='')return {error:'此能力尚未填寫有效的能力值，請先編輯角色資料。',...weapons,attacks};
 const assassin=c.resourceClass==='assassin';
 const sneakRoll=assassin ? String(attack.sneakRoll??'') : '';
 if(sneakRoll&&!/^\d{1,6}$/.test(sneakRoll))return {error:'偷襲傷害請填 0–999999 的整數。',...weapons,attacks};
 let extraTotal=0, extraFormula='';
 for(const i of [2,3]){
  const dice=String(attack['roll'+i]??''), mult=String(attack['mult'+i]??'1');
  if(!dice)continue;
  if(!/^\d{1,6}$/.test(dice)||!['1','1.2','1.3','1.5','2'].includes(mult))return {error:'請確認技能 '+i+' 的骰點與倍率。',...weapons,attacks};
  const subtotal=Math.floor(Number(dice)*Math.round(Number(mult)*10)/10);
  extraTotal+=subtotal;
  extraFormula+=' ＋ 技能 '+i+' ('+dice+' × '+mult+' → '+subtotal+')';
 }
 if(roll===''&&(sneakRoll!==''||extraFormula))roll='0';
 if(!/^\d{1,6}$/.test(String(roll)))return {error:'請輸入玩家擲骰後的技能傷害（0–999999）。',...weapons,attacks};
 const skillMultiplier=String(attack.skillMultiplier||'1');if(!['1','1.2','1.3','1.5','2'].includes(skillMultiplier))return {error:'請選擇有效的技能倍率。',...weapons,attacks};const skillTotal=Math.floor(Number(roll)*Math.round(Number(skillMultiplier)*10)/10);
 const sneakTotal=Math.floor(Number(sneakRoll)*Math.round(Number(skillMultiplier)*10)/10);
 return {enemyId:attack.enemyId,extraTotal,extraFormula,sneakRoll,sneakTotal,skillMultiplier:Number(skillMultiplier),skillTotal,roll:Number(roll),modifier:Number(modifier),bonus:Number(bonus),offhandBonus:Number(offhandBonus),...weapons,attacks,mode:attack.mode==='magic'?'魔法':'物理',...targetDamage(skillTotal+extraTotal+sneakTotal+Number(modifier)+attacks.weapon.total+attacks.offhand.total,attack)};
}
function combatEquipmentIcon(item) {
 return `<span class="combat-equipment-icon" aria-hidden="true">${art(item.icon,item.image,item)}</span>`;
}
function combatWeaponInputs(c,draft){return '<div class="combat-weapons">'+[['weapon','主武器'],['offhand','副武器']].map(([slot,label])=>{const item=state.items.find(i=>i.id===c.equipment?.[slot]&&i.owner===c.id&&i.qty>0);return `<section class="combat-weapon-box"><h3>${label} · ${item?'<button class="combat-weapon-link" data-item="'+esc(item.id)+'" aria-label="查看'+esc(label)+'：'+esc(item.name)+'的描述與效果">'+combatEquipmentIcon(item)+esc(item.name)+' ↗</button>':'未裝備'}</h3>${dm?`<button data-equip-slot="${slot}" data-equip-owner="${esc(c.id)}">替換${label}</button>`:''}${item?'<div class="combat-weapon-meta"><span class="tag">'+esc(item.equipmentType||'未設定裝備子分類')+'</span>'+specialBadge(item)+elementBadge(item)+'</div>'+(item.subtitle?itemSubtitle(item):''):''}<div class="combat-weapon-inputs"><label>${label}骰點<input data-weapon-roll="${slot}" type="number" min="0" max="999999" step="1" inputmode="numeric" value="${esc(item?draft[slot+'Roll']??'':'')}" placeholder="未輸入以 0 計" ${dm&&item?'':'disabled'}></label><label>${label}倍率<select data-weapon-multiplier="${slot}" data-weakness-key="${esc(draft[slot+'WeaknessKey']||'')}" ${dm&&item?'':'disabled'}>${['1','1.2','1.3','1.5','2'].map(n=>'<option value="'+n+'" '+(n===(item?draft[slot+'Multiplier']||'1':'1')?'selected':'')+'>'+n+' 倍</option>').join('')}</select></label></div><small data-fixed-slot="${slot}"></small><div data-weapon-subtotal="${slot}" aria-live="polite"></div></section>`}).join('')+'</div>'}
function combatRow(c){const draft=weaponWeaknessDraft(c,combatDrafts.get(c.id)||{}),ability=draft.ability??c.combatAbility??'';return `<section class="panel combat-row" id="combatant-${esc(c.id)}" data-combat-row="${esc(c.id)}"><div class="combat-identity"><div class="combat-person">${avatar(c.id)}<div><h2>${esc(c.name)}</h2><small>${esc(c.info||'')}</small>${dm?'<button data-character="'+esc(c.id)+'">編輯角色</button>':''}</div></div><div class="combat-status-pair"><div class="combat-row-hp">${inlineHp(c)}${temporaryHpField(c)}${combatCompanionBadges(c)}</div>${combatArmor(c)}</div>${combatNote(c)}</div>${temporaryLimitPanel(c)}${battleAbilities(c)}<div class="combat-input-strip"><div class="combat-controls"><label>主要傷害調整值<select data-combat-ability ${dm?'':'disabled'}><option value="">請選擇能力</option>${abilityFields.map(([k,label])=>'<option value="'+k+'" '+(ability===k?'selected':'')+'>'+label+'（'+esc(abilityModifier(c.abilities?.[k]?.score,c.abilities?.[k]?.modifierUnlocked)||'未設定')+'）</option>').join('')}</select></label>${dm?'<button data-combat-save>儲存能力選擇</button>':''}<div data-combat-cap></div><small data-combat-status>${ability!==(c.combatAbility||'')?'尚未儲存選擇':'已保存的能力會持續套用。'}</small></div><div class="combat-damage ${c.resourceClass==='assassin'?'with-sneak':''}"><label>骰好的技能傷害<input data-combat-roll type="number" min="0" max="999999" step="1" inputmode="numeric" value="${esc(draft.roll??'')}" placeholder="輸入骰點" ${dm?'':'disabled'}></label>${c.resourceClass==='assassin'?`<label>偷襲傷害<input data-sneak-roll type="number" min="0" max="999999" step="1" inputmode="numeric" value="${esc(draft.sneakRoll??'')}" placeholder="選填" ${dm?'':'disabled'}></label>`:''}<label>技能倍率<select data-skill-multiplier ${dm?'':'disabled'}>${['1','1.2','1.3','1.5','2'].map(n=>'<option value="'+n+'" '+(n===(draft.skillMultiplier||'1')?'selected':'')+'>'+n+' 倍</option>').join('')}</select></label>${extraDiceFields(draft)}<small>${c.resourceClass==='assassin'?'技能與偷襲分別乘倍率、無條件捨去。':'只加乘技能傷害，無條件捨去。'}</small></div>${lootPanel(c)}</div>${combatSpiritReferences(c)}${battleSupplies(c)}${resourcePanel(c)}<label class="attack-mode">本次攻擊<select data-attack-mode ${dm?'':'disabled'}><option value="physical">物理攻擊</option><option value="magic" ${draft.mode==='magic'?'selected':''}>魔法攻擊</option></select></label>${combatWeaponInputs(c,draft)}<div class="hero-target">${targetFields(draft,true)}</div><div data-combat-result class="combat-summary" aria-live="polite"></div>${skillPanelControls(c,false)}${battleCharacterSummary(c)}${combatExtras(c)}${healingPanel(c)}${skillPanelControls(c,true)}</section>`}
function combatPage(){return `<div class="page-intro"><div class="eyebrow">PARTY COMBAT</div><div class="section-head"><h1>全隊戰鬥計算</h1>${dm?'<button class="primary" data-character="new">＋ 新增角色</button>':''}</div><p>${state.characters.length} 位角色 · 技能小計 ＋ 選定能力調整值 ＋ 主武器小計 ＋ 副武器小計</p><small>武器小計＝⌊武器骰點 × 倍率⌋＋固定傷害加值。每把武器各自無條件捨去；不計入強化等級、不自動扣除 HP。</small></div>${battleBoard()}${battleSummary()}<div class="combat-book"><details class="combat-bookmarks" ${matchMedia('(min-width: 900px)').matches?'open':''}><summary>角色書籤</summary>${monsterShortcut()}<div>${state.characters.map(combatBookmark).join('')}</div></details><div class="combat-roster">${state.characters.map(combatRow).join('')||'<section class="panel">尚無角色，請由 DM 新增角色。</section>'}</div></div><section class="panel party-rest"><div><h2>☾ 全隊長休</h2><p>恢復 HP、法術位、氣點與標示長休恢復的技能。</p><small>依 2024 修訂版單一職業規則；其他職業、兼職與額外來源的法術位尚未納入。</small></div>${dm?'<button class="primary" data-long-rest>全隊長休…</button>':''}</section>`}
function readCombatAttack(row){return {...Object.fromEntries(Array.from(row.querySelectorAll('[data-extra-dice]'),el=>[el.dataset.extraDice,el.value])),...readTargetFields(row.querySelector('.hero-target')),mode:row.querySelector('[data-attack-mode]').value,sneakRoll:row.querySelector('[data-sneak-roll]')?.value||'',skillMultiplier:row.querySelector('[data-skill-multiplier]').value,...Object.fromEntries(['weapon','offhand'].flatMap(slot=>[[slot+'Roll',row.querySelector('[data-weapon-roll="'+slot+'"]').value],[slot+'Multiplier',row.querySelector('[data-weapon-multiplier="'+slot+'"]').value],[slot+'WeaknessKey',row.querySelector('[data-weapon-multiplier="'+slot+'"]').dataset.weaknessKey]]))}}
function updateCombatResult(row,c){c=state.characters.find(x=>x.id===c.id)||c;const selected=row.querySelector('[data-combat-ability]').value,unlocked=c.abilities?.[selected]?.modifierUnlocked===true,cap=row.querySelector('[data-combat-cap]');cap.className=selected?(unlocked?'modifier-unlocked':'modifier-locked'):'';cap.textContent=selected?(unlocked?'已突破調整值上限':'調整值上限 +5 · 未解鎖'):'';row.querySelector('[data-combat-ability]').classList.toggle('modifier-locked',Boolean(selected)&&!unlocked);const r=combatCalculation(c,row.querySelector('[data-combat-roll]').value,row.querySelector('[data-combat-ability]').value,state,readCombatAttack(row));for(const slot of ['weapon','offhand']){const item=r[slot],mode=row.querySelector('[data-attack-mode]').value;row.querySelector('[data-fixed-slot="'+slot+'"]').textContent='此次固定加值 '+weaponFixedBonus(item,mode)+'（裝備加值 '+(item?.damageBonus||'0')+'）';const a=r.attacks?.[slot];row.querySelector('[data-weapon-subtotal="'+slot+'"]').textContent=a?a.dice+' × '+a.multiplier+' → '+a.scaled+' ＋ ('+a.bonus+') ＝ '+a.total:''}row.querySelector('[data-combat-result]').innerHTML=r.error?'<p class="combat-hint">'+esc(r.error)+'</p>':'<div class="combat-formula">技能 ('+r.roll+' × '+r.skillMultiplier+' → '+r.skillTotal+')'+r.extraFormula+(r.sneakRoll?' ＋ 偷襲 ('+r.sneakRoll+' × '+r.skillMultiplier+' → '+r.sneakTotal+')':'')+' ＋ 調整值 ('+r.modifier+') ＋ 主武器 '+r.attacks.weapon.total+' ＋ 副武器 '+r.attacks.offhand.total+'</div><div>'+esc(r.mitigation)+'</div><div class="combat-total">實際傷害 <strong>'+r.total+'</strong></div>'+(dm && !pendingSkills.has(c.id)?'<button class="primary" data-record-damage>記錄本次傷害</button>':'')}
function bindCombat(){if(page!=='combat')return;document.querySelectorAll('[data-combat-row]').forEach(row=>{const id=row.dataset.combatRow,c=state.characters.find(c=>c.id===id),roll=row.querySelector('[data-combat-roll]'),ability=row.querySelector('[data-combat-ability]'),status=row.querySelector('[data-combat-status]');const remember=()=>{if(!dm)return;combatDrafts.set(id,{roll:roll.value,ability:ability.value,...readCombatAttack(row)});updateCombatResult(row,c)};row.querySelector('[data-attack-mode]').onchange=remember;row.querySelectorAll('.hero-target input,.hero-target select').forEach(input=>input.oninput=()=>{if(input.hasAttribute('data-target-weakness')){const next=weaponWeaknessDraft(state.characters.find(x=>x.id===id)||c,readCombatAttack(row));for(const slot of ['weapon','offhand']){const select=row.querySelector('[data-weapon-multiplier="'+slot+'"]');select.value=next[slot+'Multiplier']||'1';select.dataset.weaknessKey=next[slot+'WeaknessKey'];}}remember()});roll.oninput=remember;row.querySelectorAll('[data-extra-dice]').forEach(el=>el.oninput=remember);row.querySelector('[data-sneak-roll]')?.addEventListener('input',remember);row.querySelector('[data-skill-multiplier]').onchange=remember;row.querySelectorAll('[data-weapon-roll]').forEach(input=>input.oninput=remember);row.querySelectorAll('[data-weapon-multiplier]').forEach(input=>input.onchange=remember);ability.onchange=()=>{remember();status.textContent='尚未儲存選擇'};row.querySelector('[data-combat-save]')?.addEventListener('click',async e=>{if(!dm)return;const selected=ability.value;if(!abilityFields.some(([k])=>k===selected)){toast('請先選擇能力。');return}const next=structuredClone(state),target=next.characters.find(c=>c.id===id);if(!target)return;target.combatAbility=selected;const button=e.currentTarget;button.disabled=true;try{if(await persist(next)){const draft=combatDrafts.get(id);if(draft?.ability===selected)delete draft.ability;if(row.isConnected)status.textContent=ability.value===selected?'能力選擇已儲存':'尚未儲存選擇';toast('能力選擇已儲存')}}finally{button.disabled=false}});updateCombatResult(row,c);bindHealing(row,c);bindCombatExtras(row,c)})}
function combatCompanions(c){
 const type=companionTypeFor(c);
 return (c.companions||[]).filter(p=>p.type===type&&(type==='靈寵'?p.id===c.companionEquip?.id:p.summoned));
}
function hpTarget(data, ownerId, partnerId) {
 const owner = data.characters.find(c => c.id === ownerId);
 if (!owner) throw Error('找不到此角色。');
 const partner = partnerId && combatCompanions(owner).find(p => p.id === partnerId);
 if (partnerId && !partner) throw Error('夥伴已離開戰鬥。');
 const values = partner ? {current:partner.hp, max:partner.type==='靈寵'?petMaxHp(owner):partner.maxHp} : hpValues(owner);
 if (!/^\d{1,6}$/.test(String(values.current))) throw Error('請先設定目前 HP。');
 return {owner, partner, temp:partner?0:owner.tempHp||0, name:partner?.name || owner.name, before:Number(values.current), max:values.max == null || values.max === '' ? 999999 : Number(values.max)};
}
function hpChangeResult(target, operation, amount) {
 if (!/^\d{1,6}$/.test(String(amount)) || Number(amount)<1) throw Error('請輸入大於 0 的整數。');
 if (target.partner?.type === '靈寵' && target.before === 0) throw Error('請先召喚靈寵。');
 return operation==='受傷' ? Math.max(0,target.before-Math.max(0,Number(amount)-(target.temp||0))) : Math.min(target.max,target.before+Number(amount));
}
function hpHistory() {
 const entries = state.battleDamage?.hpChanges || [];
 const last = entries.at(-1);
 return `<details><summary>HP 異動 · ${entries.length} 筆</summary><div class="battle-history">${entries.slice().reverse().map(e=>`<article><strong>${esc(e.name)} · ${esc(e.operation)} ${esc(e.amount)}</strong><small>HP ${esc(e.before)} → ${esc(e.after)}${e.tempBefore?' · 臨時 HP '+esc(e.tempBefore)+' → '+esc(e.tempAfter):''}</small></article>`).join('') || '<p>尚無 HP 異動。</p>'}</div></details>${dm && last ? `<button data-undo-hp="${esc(last.id)}">撤銷上一筆 HP 異動 · ${esc(last.name)}</button>` : ''}`;
}
function openHpChange(button) {
 const cid = button.dataset.hpChange, pid = button.dataset.partner;
 const target = hpTarget(state,cid,pid);
 modal(`<h2>${esc(target.name)} · HP 加減</h2><form id="hpChangeForm"><label>操作<select name="operation"><option>受傷</option><option>治療</option></select></label>
  <label>點數<input name="amount" type="number" min="1" max="999999" step="1" inputmode="numeric" required autofocus></label>
  <p role="status"></p><div class="actions"><button type="button" data-close>取消</button><button class="primary">確認 HP 異動</button></div></form>`);
 const form=$('#hpChangeForm'), amount=form.elements.amount, operation=form.elements.operation, submit=form.querySelector('.primary');
 function preview() {
  let message='目前 HP '+target.before;
  submit.disabled=true;
  if (amount.value) {
   try {
    const after=hpChangeResult(target,operation.value,amount.value);
    message=`HP ${target.before} → ${after}`;
    if(target.temp && operation.value==='受傷')message+=' · 臨時 HP '+target.temp+' → '+Math.max(0,target.temp-Number(amount.value));
    submit.disabled=after===target.before && !(target.temp && operation.value==='受傷');
   } catch(error) { message=error.message; }
  }
  form.querySelector('[role=status]').textContent=message;
 }
 form.oninput=preview;
 preview();
 form.onsubmit=async event=>{
  event.preventDefault();
  if (!dm || submit.disabled) return;
  submit.disabled=true;
  try {
   const next=structuredClone(state), current=hpTarget(next,cid,pid);
   if(current.temp!==target.temp || current.before!==target.before || current.max!==target.max) throw Error('HP 已更新，請重新開啟預覽。');
   const after=hpChangeResult(current,operation.value,amount.value);
   const tempAfter=operation.value==='受傷'?Math.max(0,current.temp-Number(amount.value)):current.temp;
   if(!pid)current.owner.tempHp=tempAfter;
   applyCurrentHp(next,cid,pid,String(after));
   next.battleDamage ??= {entries:[]};
   (next.battleDamage.hpChanges ??= []).push({id:uid(),cid,pid,name:current.name,operation:operation.value,amount:Number(amount.value),tempBefore:current.temp,tempAfter,before:current.before,after});
   if(await persist(next)){close();render();toast(`${current.name} HP ${current.before} → ${after}`);}
  } catch(error){toast(error.message)} finally{submit.disabled=false}
 };
}
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-hp-change],[data-undo-hp]');
 if(!button || !dm || button.disabled)return;
 try {
  if(button.hasAttribute('data-hp-change')) {openHpChange(button);return;}
  const next=structuredClone(state), list=next.battleDamage?.hpChanges, last=list?.at(-1);
  if(!last || last.id!==button.dataset.undoHp) throw Error('紀錄已更新。');
  const target=hpTarget(next,last.cid,last.pid);
  if(target.temp!==(last.tempAfter||0)||target.before!==last.after || last.before>target.max) throw Error('目前 HP 已變更，請手動校正。');
  if(target.partner?.type==='靈寵' && target.before===0) setCompanionHp(next,last.cid,last.pid,last.before,target.max,true);
  else applyCurrentHp(next,last.cid,last.pid,String(last.before));
  if(!last.pid)target.owner.tempHp=last.tempBefore||0;
  list.pop();
  button.disabled=true;
  if(await persist(next)){render();toast(`已撤銷，${last.name} HP 回到 ${last.before}`);}
 } catch(error){toast(error.message)} finally{button.disabled=false}
});
function inlineHp(c, companion, compact=false) {
 const hp = companion ? companion.hp : hpValues(c).current;
 const max = companion ? (companion.type==='靈寵' ? petMaxHp(c) : companion.maxHp) : hpValues(c).max;
 const dead = companion?.type==='靈寵' && hp===0;
 const name = companion?.name || c.name;
 const input = dm && !dead ? `<input aria-label="${esc(name)}目前 HP" data-inline-hp="${esc(c.id)}" data-partner="${esc(companion?.id || '')}" type="number" inputmode="numeric" min="0" max="${esc(max || '999999')}" value="${esc(hp ?? '')}">` : esc(hp ?? '—');
 return `<span class="battle-hp-field">HP ${input} / ${esc(max ?? '—') || '—'}</span>${!compact && dm && !dead ? `<button type="button" data-hp-change="${esc(c.id)}" data-partner="${esc(companion?.id || '')}" aria-label="${esc(name)}受傷或治療">受傷／治療</button>` : ''}${dm && dead ? `<button data-companion-hp="${esc(companion.id)}" data-companion-owner="${esc(c.id)}">召喚成功…</button>` : ''}`;
}
function combatCompanionBadges(c) {
 return combatCompanions(c).map(p=>`<div class="battle-pet-badge">${companionArt(p)}<span>${esc(p.name)} ${inlineHp(c,p)}</span></div>`).join('');
}
function applyCurrentHp(next, ownerId, partnerId, value) {
 if (!/^\d{1,6}$/.test(value)) throw Error('目前 HP 請輸入非負整數。');
 const c = next.characters.find(person=>person.id===ownerId);
 if (!c) throw Error('找不到此角色。');
 const hp = Number(value);
 if (partnerId) {
  const p=combatCompanions(c).find(p=>p.id===partnerId);
  if (!p) throw Error('夥伴狀態已變更。');
  if (p.type==='靈寵') return setCompanionHp(next,c.id,p.id,hp,petMaxHp(c));
  if (p.maxHp!=null && hp>p.maxHp) throw Error('目前 HP 不可高於最大 HP。');
  p.hp=hp;
 } else {
  const {max,baseMax}=hpValues(c);
  if (max!=='' && hp>Number(max)) throw Error('目前 HP 不可高於最大 HP。');
  c.profile={...c.profile,hp:String(hp),hpMax:baseMax};
 }
}

document.addEventListener('click',e=>{
 const button=e.target.closest('[data-jump-combat]');
 if (!button) return;
 if (!matchMedia('(min-width: 900px)').matches) button.closest('details').open=false;
 document.getElementById('combatant-'+button.dataset.jumpCombat)?.scrollIntoView({block:'start'});
});
function editCombatHp(id){
 if(!dm)return;
 const c=state.characters.find(c=>c.id===id);if(!c)return;
 const h=hpValues(c),companions=combatCompanions(c);
 const hpField=(label,name,value,options='')=>`<label>${label}<input name="${name}" type="number" min="0" max="999999" step="1" value="${/^\d{1,6}$/.test(String(value))?value:''}" ${options}></label>`;
 modal(`<h2>修改 HP · ${esc(c.name)}</h2><form id="combatHpForm"><div class="form-grid">${hpField('角色目前 HP','current',h.current,'required')}${hpField('角色原始最大 HP','max',h.baseMax,'required')}</div>${companions.map((p,n)=>`<fieldset><legend>${esc(p.name)} · ${p.type}</legend><div class="form-grid">${hpField('目前 HP','current'+n,p.hp,p.type==='靈寵'&&p.hp===0?'readonly':'required')}${hpField('最大 HP','max'+n,p.type==='靈寵'?petMaxHp(c):p.maxHp,p.type==='靈寵'?'readonly':'required')}</div>${p.type==='靈寵'?`<small>${p.hp===0?'已死亡，需成功召喚才能恢復。':'最大 HP 隨主人最大 HP 調整。'}</small>`:''}</fieldset>`).join('')}<div class="actions"><button type="button" data-close>取消</button><button class="primary">儲存 HP</button></div></form>`);
 const form=$('#combatHpForm'),fields=form.elements;
 fields.max.oninput=()=>companions.forEach((p,n)=>{if(p.type==='靈寵'){fields['max'+n].value=fields.max.value===''?'':Math.floor(Number(fields.max.value)/2)}});
 form.onsubmit=async e=>{
  e.preventDefault();if(!dm)return;
  const next=structuredClone(state),target=next.characters.find(x=>x.id===id);if(!target)return;
  const button=form.querySelector('.primary');if(button.disabled)return;button.disabled=true;
  try{
   const current=fields.current.value,max=fields.max.value;
   if(Number(current)>Number(max))throw Error('角色目前 HP 不可高於最大 HP。');
   target.profile={...target.profile,hp:current,hpMax:max};
   if(Number(current)>Number(hpValues(target).max))throw Error('目前 HP 超過暫時限制，請調低目前 HP 或先解除限制。');
   companions.forEach((p,n)=>{
    const targetPet=combatCompanions(target).find(x=>x.id===p.id);if(!targetPet)throw Error('夥伴狀態已變更，請重新開啟。');
    const maxHp=Number(fields['max'+n].value),inputHp=Number(fields['current'+n].value);
    const hp=p.type==='靈寵'&&inputHp===p.hp?Math.min(inputHp,maxHp):inputHp;
    if(hp>maxHp)throw Error(p.name+' 的目前 HP 不可高於最大 HP。');
    if(p.type==='靈寵')setCompanionHp(next,id,p.id,hp,maxHp);else Object.assign(targetPet,{hp,maxHp});
   });
   if(await persist(next)){close();render();toast('HP 已同步儲存')}
  }catch(err){toast(err.message)}finally{button.disabled=false}
 };
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-combat-hp]');if(b)editCombatHp(b.dataset.combatHp)});

function validBattle(s){const b=s.battleDamage;
 if(b?.hpChanges!==undefined && !(Array.isArray(b.hpChanges) && b.hpChanges.every(e=>e && ['id','cid','pid','name'].every(k=>typeof e[k]==='string') && ['受傷','治療'].includes(e.operation) && ['amount','before','after'].every(k=>Number.isInteger(e[k]) && e[k]>=0 && e[k]<=999999))))return false;
 if(b===undefined)return true;return b&&Array.isArray(b.entries)&&b.entries.length<=10000&&new Set(b.entries.map(e=>e?.id)).size===b.entries.length&&b.entries.every(e=>e&&typeof e.id==='string'&&typeof e.characterId==='string'&&typeof e.name==='string'&&e.name.length<=80&&Number.isSafeInteger(e.total)&&e.total>=0&&e.total<=20000000&&typeof e.formula==='string'&&e.formula.length<=1000&&typeof e.at==='string')}
function battleEntries(s=state){return s.battleDamage?.entries||[]}
function battleTotal(s=state,id){return battleEntries(s).filter(e=>!id||e.characterId===id).reduce((sum,e)=>sum+e.total,0)}
function recordBattleDamage(next,c,r,id,at){if(r.error||!Number.isSafeInteger(r.total)||r.total<0)throw Error(r.error||'傷害不可小於 0。');next.battleDamage??={entries:[]};if(next.battleDamage.entries.some(e=>e.id===id))return next;const formula=`${r.mode} · 技能 ${r.skillTotal}${r.extraFormula||""}${r.sneakRoll?` ＋ 偷襲 ${r.sneakRoll} × ${r.skillMultiplier} → ${r.sneakTotal}`:''} ＋ 調整值 ${r.modifier} ＋ 主武器 ${r.weapon?.name||'未裝備'} (${r.attacks.weapon.total}) ＋ 副武器 ${r.offhand?.name||'未裝備'} (${r.attacks.offhand.total}) · ${r.mitigation}${r.enemyId?applyEnemyHit(next,r.enemyId,r.total):''}`;next.battleDamage.entries.push({id,characterId:c.id,name:c.name,total:r.total,formula,at});if(!validBattle(next))throw Error('戰鬥紀錄已達上限，請先匯出紀錄並重置。');return next}
function battleCharacterSummary(c){const entries=battleEntries().filter(e=>e.characterId===c.id);return `<div class="battle-character"><span>本場累計傷害</span><strong>${battleTotal(state,c.id)}</strong><small>已記錄 ${entries.length} 次攻擊${entries.length?' · 上次 '+entries[entries.length-1].total+' 傷害':''}</small></div>`}
function battleSummary(){const entries=battleEntries();return `<section class="panel battle-summary"><div class="section-head"><h2>本場戰鬥紀錄</h2><strong>全隊總傷害 ${battleTotal()}</strong>${dm?'<button data-reset-battle>結束戰鬥／重置…</button>':''}</div><p>按「記錄本次傷害」才會加入累計，換武器與長休不會清空。紀錄會儲存至雲端。</p><details><summary>攻擊紀錄 · ${entries.length} 筆</summary><div class="battle-history">${entries.slice().reverse().map(e=>`<article><strong>${esc(e.name)} · ${e.total} 傷害</strong><small>${esc(e.formula)}</small><time>${esc(new Date(e.at).toLocaleString('zh-TW'))}</time></article>`).join('')||'<p>尚未記錄傷害。</p>'}</div></details>${skillActionHistory()}${hpHistory()}</section>`}
let recordingBattle=false;
document.addEventListener('click',async e=>{const b=e.target.closest('[data-record-damage],[data-reset-battle]');if(!b||!dm||recordingBattle)return;if(b.hasAttribute('data-reset-battle')){modal(`<h2>結束本場戰鬥並重置？</h2><p>怪物戰況獨立保留，可在完整戰況清空。本場 HP 異動紀錄也會清空。將清空本場 ${battleEntries().length} 筆攻擊紀錄與全隊累計 ${battleTotal()} 傷害。同時恢復傀儡的每場一次技能；每日技能、HP、裝備與法術位維持目前狀態。</p><div class="actions"><button data-close>取消</button><button class="primary" id="confirmBattleReset">確認重置</button></div>`);$('#confirmBattleReset').onclick=async()=>{if(!dm||recordingBattle)return;recordingBattle=true;const button=$('#confirmBattleReset');button.disabled=true;try{const next=structuredClone(state);next.battleDamage={entries:[]};resetPuppetUses(next,'battle');if(await persist(next)){combatDrafts.clear();pendingSkills.clear();if(typeof companionDamageDrafts!=='undefined')companionDamageDrafts.clear();close();render();toast('本場戰鬥已重置')}}finally{recordingBattle=false;button.disabled=false}};return}const row=b.closest('[data-combat-row]'),c=state.characters.find(c=>c.id===row.dataset.combatRow);if(!c)return;const r=combatCalculation(c,row.querySelector('[data-combat-roll]').value,row.querySelector('[data-combat-ability]').value,state,readCombatAttack(row));recordingBattle=true;b.disabled=true;try{const next=structuredClone(state);recordBattleDamage(next,c,r,uid(),new Date().toISOString());if(await persist(next)){const draft=combatDrafts.get(c.id)||{};combatDrafts.set(c.id,{...draft,roll:'',roll2:'',roll3:'',sneakRoll:'',weaponRoll:'',offhandRoll:''});render();toast('已記錄本次 '+r.total+' 傷害')}}catch(err){toast(err.message)}finally{recordingBattle=false;b.disabled=false}});

function battleAbilities(c){
 return '<div class="battle-stats">'+abilityFields.map(([key,name])=>{
  const a=c.abilities?.[key],mod=abilityModifier(a?.score,a?.modifierUnlocked);
  return `<span>${name} <b>${esc(a?.score||'—')}</b> <strong class="${!a?.modifierUnlocked&&mod==='+5'?'modifier-locked':''}">${mod||'—'}</strong></span>`;
 }).join('')+'</div>';
}
function extraDiceFields(draft){
 return [2,3].map(i=>`<label>技能傷害 ${i}<input type="number" data-extra-dice="roll${i}" min="0" max="999999" inputmode="numeric" placeholder="選填" value="${esc(draft['roll'+i]??'')}" ${dm?'':'disabled'}></label><label>倍率 ${i}<select data-extra-dice="mult${i}" ${dm?'':'disabled'}>${['1','1.2','1.3','1.5','2'].map(n=>`<option value="${n}" ${n===draft['mult'+i]?'selected':''}>${n} 倍</option>`).join('')}</select></label>`).join('');
}
function temporaryHpField(c){
 return `<span class="battle-hp-field temp-field">臨時 HP ${dm?`<input type="number" inputmode="numeric" min="0" max="999999" data-temp-hp="${esc(c.id)}" aria-label="${esc(c.name)}臨時 HP" value="${c.tempHp||0}">`:c.tempHp||0}</span>`;
}
function combatBookmark(c){
 return `<article><button data-jump-combat="${esc(c.id)}">${esc(c.name)} ↗</button>${inlineHp(c,null,true)}${temporaryHpField(c)}</article>`;
}
const hpSelector='[data-inline-hp],[data-temp-hp]';
document.addEventListener('focusin',e=>{if(e.target.matches(hpSelector))e.target.select()});
document.addEventListener('keydown',e=>{if(e.key==='Enter' && e.target.matches(hpSelector))e.target.blur()});
document.addEventListener('change',async e=>{
 const input=e.target;
 if(!dm||!input.matches(hpSelector))return;
 const {tempHp,inlineHp,partner}=input.dataset,value=input.value;
 const matches=[...document.querySelectorAll(hpSelector)].filter(x=>x.dataset.tempHp===tempHp&&x.dataset.inlineHp===inlineHp&&x.dataset.partner===partner);
 if(!/^\d{1,6}$/.test(value)||!input.validity.valid){input.value=input.defaultValue;toast('請輸入範圍內的非負整數');return}
 matches.forEach(x=>x.value=value);
 const ok=await enqueueBattleEdit(next=>{
  if(tempHp)next.characters.find(c=>c.id===tempHp).tempHp=Number(value);
  else applyCurrentHp(next,inlineHp,partner,value);
 });
 for(const x of matches){
  if(ok)x.defaultValue=value;
  else if(x.value===value)x.value=x.defaultValue;
 }
 if(ok&&partner)render();
});
const lootDrafts=new Map();
function lootPanel(c){
 const items=(state.gameMemos||[]).filter(m=>m.date===today()&&m.who===c.name&&m.kind==='獲得物品');
 return `<section class="loot-box"><strong>今日獲得物品</strong>${dm?`<form data-loot="${esc(c.id)}"><textarea aria-label="${esc(c.name)}獲得物品" required maxlength="1000" rows="2" placeholder="物品、數量、來源…">${esc(lootDrafts.get(c.id)||'')}</textarea><button>記入備忘錄</button></form>`:''}<div>${items.slice().reverse().map(m=>`<p>${esc(m.text)}</p>`).join('')}</div></section>`;
}
document.addEventListener('input',e=>{
 if(e.target.form?.dataset.loot)lootDrafts.set(e.target.form.dataset.loot,e.target.value);
});
document.addEventListener('submit',async e=>{
 const f=e.target,id=f.dataset.loot;
 if(!id)return;
 e.preventDefault();
 const text=f.querySelector('textarea').value.trim(),btn=f.querySelector('button');
 if(!dm||!text||btn.disabled)return;
 btn.disabled=true;
 if(await enqueueBattleEdit(next=>appendGameMemo(next,today(),'獲得物品',next.characters.find(c=>c.id===id).name,text))){
  if(lootDrafts.get(id)?.trim()===text)lootDrafts.delete(id);
  f.closest('.loot-box').outerHTML=lootPanel(state.characters.find(c=>c.id===id));
  toast('已記入遊戲備忘錄');
 }
 btn.disabled=false;
});

const recentSupplyUses=new Map();
const busySupplyOwners=new Set();
function battleSupplies(c){
 const stacks=state.items.filter(i=>i.owner===c.id&&categoryName(i.category)==='消耗品'&&i.qty>0);
 const last=dm&&recentSupplyUses.get(c.id);
 const busy=busySupplyOwners.has(c.id);
 const cards=stacks.map(i=>{
  const status=i.status&&i.status!=='可使用'?i.status:'';
  const note=[status,i.sourceLocation||i.sourceActor].filter(Boolean).join(' · ');
  return `<article><button class="supply-info" data-item="${esc(i.id)}" aria-label="查看${esc(i.name)}">${combatEquipmentIcon(i)}<span>${esc(i.name)}${note?`<small>${esc(note)}</small>`:''}</span></button><b>×${i.qty}</b>${dm?`<button data-consume-one="${esc(i.id)}" aria-label="使用一個${esc(i.name)}" ${busy||!availableQuantity(i)?'disabled':''}>使用</button>`:''}</article>`;
 }).join('');
 return `<section class="battle-supplies" data-supply-owner="${esc(c.id)}"><div class="section-head"><h3>消耗品 · ${stacks.reduce((n,i)=>n+i.qty,0)} 件</h3>${last?`<button data-undo-supply="${esc(last.memo)}" ${busy?'disabled':''}>撤銷使用 · ${esc(last.name)}</button>`:''}</div>${cards?`<div class="supply-grid">${cards}</div>`:'<small>目前沒有攜帶消耗品</small>'}</section>`;
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-consume-one],[data-undo-supply]');
 if(!button||!dm||button.disabled)return;
 const section=button.closest('[data-supply-owner]'),cid=section.dataset.supplyOwner;
 if(busySupplyOwners.has(cid))return;
 const undo=button.dataset.undoSupply,last=recentSupplyUses.get(cid);
 const id=undo?last?.id:button.dataset.consumeOne;
 const shown=state.items.find(i=>i.id===id);
 if(!shown||undo&&undo!==last?.memo)return toast('消耗品已變更，請重新確認。');
 busySupplyOwners.add(cid);
 section.querySelectorAll('[data-consume-one],[data-undo-supply]').forEach(b=>b.disabled=true);
 let receipt;
 try{
  const ok=await enqueueBattleEdit(next=>{
   const c=next.characters.find(c=>c.id===cid),item=next.items.find(i=>i.id===id);
   if(!c||!item||item.owner!==cid||categoryName(item.category)!=='消耗品'||item.name!==shown.name||item.status!==shown.status)throw Error('消耗品已變更，請重新確認。');
   if(undo){
    if(item.qty!==last.qty||item.name!==last.name||item.history.length!==last.count||item.history.at(-1)!==last.log)throw Error('背包已有異動，請到背包確認數量。');
    item.qty++;
    item.history.push(today()+' · 撤銷戰鬥消耗 1 件');
    appendGameMemo(next,today(),'事件',c.name,'撤銷使用「'+item.name+'」× 1');
   }else{
    if(availableQuantity(item,next)<1)throw Error('可用數量不足。');
    item.qty--;
    const log=today()+' · 戰鬥消耗 1 件';
    item.history.push(log);
    appendGameMemo(next,today(),'事件',c.name,'使用「'+item.name+'」× 1');
    receipt={id,name:item.name,qty:item.qty,log,count:item.history.length,memo:next.gameMemos.at(-1).id};
   }
  });
  if(ok){
   if(undo)recentSupplyUses.delete(cid);
   else recentSupplyUses.set(cid,receipt);
   toast(undo?'已歸還 '+shown.name:'已使用 '+shown.name+' × 1');
  }
 }finally{
  busySupplyOwners.delete(cid);
  const c=state.characters.find(c=>c.id===cid);
  if(c)document.querySelectorAll('[data-supply-owner]').forEach(el=>{if(el.dataset.supplyOwner===cid)el.outerHTML=battleSupplies(c)});
 }
});
