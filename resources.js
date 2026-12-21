// Single-class 2024 Player's Handbook resource tables.
// https://www.dndbeyond.com/sources/dnd/br-2024/character-classes
const resourceClasses=[['','未設定／其他職業'],['monk','武僧'],['wizard','法師'],['cleric','牧師'],['ranger','遊俠'],['assassin','刺客'],['bard','吟遊詩人']];
const initialResourceClasses={'70fd9bad-f08a-4dd0-ba83-dc03caf45169':'monk','396cbfdb-77ad-47f3-9eba-500fff7d762f':'cleric','98713f0c-f594-46dc-955f-74b275e7205f':'wizard','3cdb0a5d-db54-406e-bd2c-467d62ab85e6':'ranger','a22b76ca-59af-4da7-905f-360e55dee16e':'wizard'};
const fullCasterSlots=[[],[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]];
function resourceClass(c){return c?.resourceClass??initialResourceClasses[c?.id]??''}
function resourceLevel(c){const v=String(c?.profile?.level||'').trim();return /^(?:[1-9]|1\d|20)$/.test(v)?Number(v):0}
function baseResourcePools(c){const cls=resourceClass(c),level=resourceLevel(c);if(!level)return [];if(cls==='monk')return level<2?[]:[{key:'focus',label:'氣點',max:level}];if(!['wizard','cleric','ranger','bard'].includes(cls))return [];const slots=fullCasterSlots[cls==='ranger'?Math.ceil(level/2):level].map((max,i)=>({key:'slot'+(i+1),label:(i+1)+' 環',max}));if(cls==='bard')slots.push({key:'inspiration',label:'吟遊激勵 D'+(level>=15?12:level>=10?10:level>=5?8:6),max:Math.max(1,Math.min(20,Number(abilityModifier(c.abilities?.charisma?.score,c.abilities?.charisma?.modifierUnlocked))||0))});return slots}
function validResources(c){const r=c.resourceSpent;return validTemporaryLimits(c)&&(c.resourceClass===undefined||resourceClasses.some(([k])=>k===c.resourceClass))&&(r===undefined||r&&typeof r==='object'&&!Array.isArray(r)&&Object.entries(r).every(([k,v])=>/^(focus|inspiration|slot[1-9])$/.test(k)&&Array.isArray(v)&&v.length<=20&&new Set(v).size===v.length&&v.every(n=>Number.isInteger(n)&&n>=0&&n<20)))}
function resourceClassForm(c){return `<label>戰鬥資源職業<select name="resourceClass">${resourceClasses.map(([k,label])=>`<option value="${k}" ${resourceClass(c)===k?'selected':''}>${label}</option>`).join('')}</select><small>依 LV. 等級（1–20）自動計算；目前支援選單內的單一職業。</small></label>`}
const qiVesselCapacity=4;
function equippedQiVessel(c,s){
 const id=c?.equipment?.offhand;
 if(!id)return null;
 return s.items.find(i=>i.id===id&&i.owner===c.id&&i.qty>0&&templateKey(i)==='四象嵌晶匣')||null;
}
function qiVesselPanel(c,item){
 if(!item)return '';
 const count=item.storedQi??0;
 const lights=Array.from({length:qiVesselCapacity},(_,i)=>i<count?'◆':'◇').join(' ');
 return `<div class="resource-pool qi-vessel"><div><strong>四象嵌晶匣 · 儲氣</strong><small>${count} / ${qiVesselCapacity}</small></div><span class="qi-lights" aria-hidden="true">${lights}</span>${dm?`<div class="qi-actions"><button type="button" data-qi-action="store" data-qi-item="${esc(item.id)}" ${count===qiVesselCapacity||availableFocusIndex(c)===undefined?'disabled':''} title="消耗角色 1 點氣，存入這件副武器">存入 1 氣</button><button type="button" data-qi-action="spend" data-qi-item="${esc(item.id)}" ${count===0?'disabled':''}>使用 1 氣</button></div>`:''}</div>`;
}
function resourcePanel(c){const cls=resourceClass(c),pools=resourcePools(c),label=resourceClasses.find(([k])=>k===cls)?.[1]||'未設定',item=equippedQiVessel(c,state);if(!pools.length&&!item)return '';return `<section class="combat-resources" data-resource-owner="${esc(c.id)}"><div class="section-head"><h3>✦ 戰鬥資源</h3><span class="tag">${esc(label)}${resourceLevel(c)?' · LV.'+resourceLevel(c):''}</span></div><div class="resource-pools">${pools.map(p=>{const spent=c.resourceSpent?.[p.key]||[],remaining=p.max-spent.filter(n=>n<p.max).length;return `<div class="resource-pool"><div><strong>${p.label}</strong><small>${remaining} / ${p.max}${p.baseMax!==p.max?` · 原上限 ${p.baseMax}`:''}</small></div><div class="resource-lights">${Array.from({length:p.baseMax},(_,i)=>i>=p.max?`<span class="resource-light locked" title="暫時鎖定" aria-label="${esc(p.label)} 第 ${i+1} 格暫時鎖定">🔒</span>`:`<button class="resource-light ${spent.includes(i)?'spent':'lit'}" data-resource="${p.key}" data-pip="${i}" aria-pressed="${!spent.includes(i)}" aria-label="${esc(c.name)} ${p.label} 第 ${i+1} 格：${spent.includes(i)?'已消耗，點選恢復':'可用，點選消耗'}" ${dm?'':'disabled'}><span aria-hidden="true">${spent.includes(i)?'○':'◆'}</span></button>`).join('')}</div></div>`}).join('')}${qiVesselPanel(c,item)}</div>${pools.length?`<small>亮燈＝可用，暗燈＝已消耗。${dm?'點一下消耗，再點恢復；每次操作自動儲存。':'由 DM 操作，玩家可即時查看。'}${cls==='monk'?' 氣點可於短休或長休恢復。':''}</small>`:''}${typeof bardControls==='function'?bardControls(c):''}</section>`}
function toggleResource(next,id,key,index){const c=next.characters.find(c=>c.id===id),pool=c&&resourcePools(c).find(p=>p.key===key);if(!pool||!Number.isInteger(index)||index<0||index>=pool.max)return false;c.resourceSpent??={};const spent=c.resourceSpent[key]||[];c.resourceSpent[key]=spent.includes(index)?spent.filter(n=>n!==index):[...spent,index];return true}
function longRestSkillMax(t){if(!t||t.type==='寄宿/附身/靈魂聯繫/靈體'||!['長休','長休恢復','長休後恢復'].includes(t.recovery?.trim()))return null;const match=t.uses?.trim().match(/^(?:每日\s*)?(\d{1,6})\s*(?:次)?$/);return match?Number(match[1]):null}
function longRestPlan(s){const next=structuredClone(s),notes=[];let skills=0;for(const c of next.characters){c.tempHp=0;const hp=hpValues(c);if(/^\d{1,6}$/.test(String(hp.max)))c.profile={...c.profile,hp:String(hp.max),hpMax:String(hp.baseMax??hp.max)};else notes.push(c.name+'：未設定最大 HP，HP 保留原值');c.resourceSpent=Object.fromEntries(Object.entries(c.resourceSpent||{}).map(([key,spent])=>[key,spent.filter(n=>n>=(resourcePools(c).find(p=>p.key===key)?.max??0))]));for(const entry of c.skills||[]){const t=(next.skillLibrary||[]).find(t=>t.id===entry.skillId),max=longRestSkillMax(t);if(max!==null){entry.remaining=String(max);skills++}else if(t&&['長休','長休恢復','長休後恢復'].includes(t.recovery?.trim())&&t.type!=='寄宿/附身/靈魂聯繫/靈體')notes.push(c.name+'・'+t.name+'：使用次數不是固定數字，保留原值')}}if(typeof resetPuppetUses==='function')resetPuppetUses(next,'battle');return {next,notes,skills}}
let resourceBusy=false;
// Serialize rapid edits against the latest saved revision, coalescing taps during a write.
const battleEdits=[];
let flushingBattle=false;
function enqueueBattleEdit(change){
 return new Promise(resolve=>{
  battleEdits.push({change,resolve});
  if(!flushingBattle)flushBattleEdits();
 });
}
async function flushBattleEdits(){
 flushingBattle=true;
 while(battleEdits.length){
  while(typeof saving!=='undefined' && saving)await new Promise(r=>setTimeout(r,50));
  const batch=battleEdits.splice(0);
  let ok=false;
  try{
   if(!dm)throw Error('請重新登入');
   const next=structuredClone(state);
   for(const edit of batch)edit.change(next);
   ok=await persist(next);
  }catch(e){toast(e.message)}
  batch.forEach(edit=>edit.resolve(ok));
  if(!ok){battleEdits.splice(0).forEach(edit=>edit.resolve(false));break}
 }
 flushingBattle=false;
}
let pendingLights=0;
const lightOwners=new Set();
async function saveResourceToggle(button){
 if(!dm||resourceBusy&&!pendingLights)return;
 const id=button.closest('[data-resource-owner]').dataset.resourceOwner,key=button.dataset.resource,index=Number(button.dataset.pip);
 const pool=button.closest('.resource-pool'),lit=button.classList.contains('lit');
 button.classList.toggle('lit',!lit);
 button.classList.toggle('spent',lit);
 button.setAttribute('aria-pressed',String(!lit));
 button.setAttribute('aria-label',button.getAttribute('aria-label').split('：')[0]+'：'+(lit?'已消耗，點選恢復':'可用，點選消耗'));
 button.firstElementChild.textContent=lit?'○':'◆';
 const count=pool.querySelector('small');
 count.textContent=count.textContent.replace(/^\d+/,String(pool.querySelectorAll('.lit').length));
 resourceBusy=true;
 pendingLights++;
 lightOwners.add(id);
 await enqueueBattleEdit(next=>{
  const owner=next.characters.find(c=>c.id===id);
  if(!owner)throw Error('找不到角色');
  if(Boolean(owner.resourceSpent?.[key]?.includes(index))!==lit && !toggleResource(next,id,key,index))throw Error('資源上限已改變');
 });
 if(--pendingLights)return;
 resourceBusy=false;
 document.querySelectorAll('[data-resource-owner]').forEach(panel=>{
  const owner=state.characters.find(c=>c.id===panel.dataset.resourceOwner);
  if(owner&&lightOwners.has(owner.id))panel.outerHTML=resourcePanel(owner);
 });
 lightOwners.clear();
}
function confirmLongRest(){if(!dm||resourceBusy)return;const plan=longRestPlan(state);modal(`<h2>確認全隊長休？</h2><p>清除臨時 HP，恢復傀儡的每場一次技能，依照目前暫時限制的上限恢復 ${state.characters.length} 位角色的 HP、全部法術位與氣點，以及 ${plan.skills} 個已標示長休恢復的技能。</p><p>技能的「恢復條件」填寫「長休」、「長休恢復」或「長休後恢復」，「使用次數」填寫固定數量，例如「3 次」。其他條件與靈體狀態保持原樣。</p>${plan.notes.length?'<ul>'+plan.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>':''}<div class="actions"><button data-close>取消</button><button class="primary" id="confirmPartyRest">確認，全隊長休</button></div>`);$('#confirmPartyRest').onclick=async e=>{if(!dm||resourceBusy)return;resourceBusy=true;const b=e.currentTarget;b.disabled=true;try{if(await persist(longRestPlan(state).next)){close();render();toast('全隊長休完成，資源與 HP 已恢復')}}finally{resourceBusy=false;b.disabled=false}}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-resource],[data-long-rest]');if(!b||!dm)return;if(b.hasAttribute('data-long-rest'))confirmLongRest();else saveResourceToggle(b)});
async function useQiVessel(button){
 if(!dm||resourceBusy)return;
 const owner=button.closest('[data-resource-owner]').dataset.resourceOwner;
 const next=structuredClone(state);
 resourceBusy=true;
 try{
  changeStoredQi(next,owner,button.dataset.qiItem,button.dataset.qiAction);
  if(await persist(next)){
   const character=state.characters.find(c=>c.id===owner);
   const panel=button.closest('[data-resource-owner]');
   if(panel.isConnected)panel.outerHTML=resourcePanel(character);
   toast('儲氣已更新');
  }
 }catch(err){toast(err.message)}finally{resourceBusy=false}
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-qi-action]');
 if(button)useQiVessel(button);
});
function availableFocusIndex(c){
 const pool=resourcePools(c).find(p=>p.key==='focus');
 const spent=c.resourceSpent?.focus||[];
 return pool ? Array.from({length:pool.max},(_,i)=>i).find(i=>!spent.includes(i)) : undefined;
}
function changeStoredQi(next,owner,itemId,action){
 const c=next.characters.find(c=>c.id===owner);
 const item=equippedQiVessel(c,next);
 if(!item||item.id!==itemId)throw Error('請先將四象嵌晶匣裝備在副武器欄。');
 const count=item.storedQi??0;
 if(action==='spend'){
  if(count===0)throw Error('這件裝備沒有儲氣。');
  item.storedQi=count-1;
 }else if(action==='store'){
  if(count>=qiVesselCapacity)throw Error('儲氣已滿。');
  const focus=availableFocusIndex(c);
  if(focus===undefined)throw Error('角色沒有可存入的氣點。');
  toggleResource(next,owner,'focus',focus);
  item.storedQi=count+1;
 }else throw Error('未知的儲氣操作。');
}

function resourcePools(c) {
 return baseResourcePools(c).map(pool=>{
  const limit=c.temporaryLimits?.[pool.key];
  return {...pool,baseMax:pool.max,max:Math.max(0,pool.max-temporaryLimitReduction(limit,pool.max))};
 });
}
function validTemporaryLimits(c) {
 const limits=c.temporaryLimits;
 return limits===undefined || Boolean(limits&&typeof limits==='object'&&!Array.isArray(limits)&&Object.entries(limits).every(([key,value])=>/^(hp|focus|slot[1-9])$/.test(key)&&value&&Number.isInteger(value.reduction??value.max)&&(value.reduction??value.max)>=0&&(value.reduction??value.max)<=(key==='hp'?999999:20)&&typeof value.note==='string'&&value.note.length<=2000));
}
function limitLabel(key) {
 return key==='hp'?'最大 HP':key==='focus'?'氣點':key.replace('slot','')+' 環法術位';
}
function temporaryLimitPanel(c) {
 const entries=Object.entries(c.temporaryLimits||{});
 if(!dm&&!entries.length)return '';
 return `<section class="temporary-limits"><div class="section-head"><strong>暫時限制${entries.length?' · '+entries.length+' 項':''}</strong>${dm?`<button data-edit-limits="${esc(c.id)}">${entries.length?'修改限制':'設定限制'}</button>`:''}</div>${entries.map(([key,limit])=>`<div class="temporary-limit"><div><b>🔒 ${esc(limitLabel(key))} 扣除上限 ${temporaryLimitReduction(limit,limitBaseMax(c,key))} · 目前上限 ${Math.max(0,limitBaseMax(c,key)-temporaryLimitReduction(limit,limitBaseMax(c,key)))}</b>${limit.note?`<p>${esc(limit.note)}</p>`:''}</div>${dm?`<button data-release-limit="${esc(c.id)}" data-limit-key="${esc(key)}">解除${esc(limitLabel(key))}限制</button>`:''}</div>`).join('')}</section>`;
}
function applyTemporaryLimits(c, limits) {
 if(!validTemporaryLimits({temporaryLimits:limits}))throw Error('請填寫有效的限制上限與備註。');
 const previousHp=hpValues(c);
 // Commit the effective current HP before releasing a cap, so release never heals.
 if(/^\d{1,6}$/.test(String(previousHp.current)))c.profile={...c.profile,hp:previousHp.current,hpMax:previousHp.baseMax};
 c.temporaryLimits=limits;
 normalizeTemporaryLimits(c);
 const hp=hpValues(c);
 if(/^\d{1,6}$/.test(String(hp.current)))c.profile.hp=hp.current;
}
function editTemporaryLimits(id) {
 if(!dm)return;
 const c=state.characters.find(c=>c.id===id);if(!c)return;
 const hp=hpValues(c),pools=baseResourcePools(c).filter(p=>/^(focus|slot[1-9])$/.test(p.key));
 const fields=[{key:'hp',label:'最大 HP',max:hp.baseMax},...pools];
 for(const key of Object.keys(c.temporaryLimits||{}))if(!fields.some(p=>p.key===key))fields.push({key,label:limitLabel(key),max:20});
 const original=JSON.stringify(c.temporaryLimits||{});
 modal(`<h2>${esc(c.name)} · 暫時限制</h2><p>填寫要扣除的上限數量。例如最大 HP 100，填 12 後上限為 88。留空或按「解除」可恢復原上限。每一項都可以填寫原因。</p><form id="temporaryLimitForm">${fields.map(p=>{const limit=c.temporaryLimits?.[p.key],available=/^\d{1,6}$/.test(String(p.max));return `<fieldset class="limit-edit-row"><legend>${esc(p.label)} · 原上限 ${available?p.max:'尚未設定'}</legend><label>扣除上限<input data-limit-reduction="${p.key}" type="number" min="0" max="${p.key==='hp'?999999:20}" step="1" inputmode="numeric" value="${limit?temporaryLimitReduction(limit,p.max):''}" placeholder="留空代表無限制" ${available?'':'disabled'}><small data-limit-preview="${p.key}"></small></label><label>限制原因／備註<textarea data-limit-note="${p.key}" maxlength="2000" rows="2" placeholder="例如：詛咒、封印、維持儀式">${esc(limit?.note||'')}</textarea></label><button type="button" data-clear-limit="${p.key}">解除</button></fieldset>`}).join('')}<p class="upload-help">目前 HP 高於限制時會降至限制上限。解除 HP 限制後，請另行治療恢復 HP。法術位與氣點會鎖住超出上限的格數，保留消耗紀錄。長休依可用上限恢復，限制持續到手動解除。</p><div role="status"></div><div class="actions"><button type="button" data-close>取消</button><button class="primary">儲存限制</button></div></form>`);
 const form=document.getElementById('temporaryLimitForm');
 form.querySelectorAll('[data-clear-limit]').forEach(button=>button.onclick=()=>{const key=button.dataset.clearLimit;form.querySelector(`[data-limit-reduction="${key}"]`).value='';form.querySelector(`[data-limit-note="${key}"]`).value='';preview()});
 function preview(){for(const p of fields){const raw=form.querySelector(`[data-limit-reduction="${p.key}"]`).value;form.querySelector(`[data-limit-preview="${p.key}"]`).textContent=/^\d{1,6}$/.test(String(p.max))?`${p.max} − ${Number(raw)||0} ＝ ${Math.max(0,Number(p.max)-(Number(raw)||0))}`:'請先設定原始上限';}}
 form.oninput=preview;preview();
 form.onsubmit=async event=>{
  event.preventDefault();if(!dm||resourceBusy)return;
  const button=form.querySelector('.primary');resourceBusy=true;button.disabled=true;
  try {
   const next=structuredClone(state),target=next.characters.find(x=>x.id===id);
   if(!target||JSON.stringify(target.temporaryLimits||{})!==original)throw Error('限制已變更，請重新開啟設定。');
   const limits={};
   for(const p of fields){const input=form.querySelector(`[data-limit-reduction="${p.key}"]`),raw=input.value;if(raw==='')continue;if(!/^\d{1,6}$/.test(raw))throw Error('扣除數量請填非負整數。');if(Number(raw)===0)continue;limits[p.key]={reduction:Number(raw),note:form.querySelector(`[data-limit-note="${p.key}"]`).value.trim()};}
   applyTemporaryLimits(target,limits);
   if(await persist(next)){close();render();toast('暫時限制已儲存');}
  }catch(error){form.querySelector('[role=status]').textContent=error.message}finally{resourceBusy=false;button.disabled=false}
 };
}
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-edit-limits],[data-release-limit]');
 if(!dm||!button||resourceBusy)return;
 if(button.hasAttribute('data-edit-limits')){editTemporaryLimits(button.dataset.editLimits);return;}
 resourceBusy=true;button.disabled=true;
 try {
  const next=structuredClone(state),c=next.characters.find(x=>x.id===button.dataset.releaseLimit);
  if(!c)return;
  const limits={...c.temporaryLimits};delete limits[button.dataset.limitKey];applyTemporaryLimits(c,limits);
  if(await persist(next)){render();toast('限制已解除');}
 }catch(error){toast(error.message)}finally{resourceBusy=false;button.disabled=false}
});

function limitBaseMax(c,key) {
 return key==='hp'?Number(hpValues(c).baseMax)||0:baseResourcePools(c).find(pool=>pool.key===key)?.max||0;
}
function normalizeTemporaryLimits(c) {
 for(const [key,limit] of Object.entries(c.temporaryLimits||{})) {
  if(limit.reduction===undefined&&Number.isInteger(limit.max)) {
   limit.reduction=temporaryLimitReduction(limit,limitBaseMax(c,key));
   delete limit.max;
  }
 }
}
