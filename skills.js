const spiritType='寄宿/附身/靈魂聯繫/靈體';
const skillTypes=['攻擊技能','防禦技能','輔助技能','被動技能',spiritType];
function normalizeSkillCategories(library){
 for(const skill of library||[]){
  if(skill.type==='主動技能') skill.type='攻擊技能';
  else if(skill.type==='專屬技能') skill.type=skill.activation==='被動生效'?'被動技能':'輔助技能';
 }
}
const skillActionTypes=['不標註','動作','附贈動作','反應'];
const skillIcons=['⚔','✦','◈','🔥','❄','⚡','🛡','🌿','👁','✨','☠','💫'];
const skillTextFields={name:100,type:20,activation:20,summary:200,description:5000,conditions:500,uses:200,recovery:200,icon:20};
const skillOpenState=new Map();
const skillLevelSort=new Map();
function skillResourceType(t){return t.resourceType??(t.spellLevel!==undefined&&t.spellLevel!==''?'spell':'none')}
function skillLevelRank(t){if(t.type===spiritType)return Infinity;const type=skillResourceType(t),value=type==='ki'?t.kiCost:type==='spell'?t.spellLevel:'';return (type==='ki'?/^(0|[1-9][0-9]?)$/:/^[0-9]$/).test(String(value??''))?Number(value):Infinity}
function skillLevelBadge(t){if(t.type===spiritType)return '';const level=skillLevelRank(t);return `<span class="skill-level-tag">${!Number.isFinite(level)?'—':skillResourceType(t)==='ki'?level+' 氣':level===0?'戲法':level+' 環'}</span>`}
function levelSorted(key,type){return type!==spiritType&&skillLevelSort.get(key)!==false&&!categoryRaritySort.get(key)}
function skillLevelButton(key,type){return type===spiritType?'':`<button type="button" class="rarity-sort-button" data-skill-level-sort="${esc(key)}" aria-pressed="${levelSorted(key,type)}">${levelSorted(key,type)?'消耗 ↑':'按消耗排序'}</button>`}

let skillLibraryQuery='',skillLibraryType='全部技能',skillShowArchived=false,skillTarget='',skillLibraryScope='all';
function validSkills(s){
 if(!s)return false;
 const library=s.skillLibrary===undefined?[]:s.skillLibrary;
 if(!Array.isArray(library)||library.length>2000||new Set(library.map(t=>t?.id)).size!==library.length)return false;
 if(!library.every(t=>t&&typeof t.id==='string'&&t.id.length>0&&t.id.length<=200&&Object.entries(skillTextFields).every(([k,max])=>typeof t[k]==='string'&&t[k].length<=max)&&t.name.trim()&&(skillTypes.includes(t.type)||['主動技能','專屬技能'].includes(t.type))&&['主動施放','被動生效'].includes(t.activation)&&imageValid(t.image)&&(t.overviewImage===undefined||validSpiritOverview(t.overviewImage))&&validImageFrame(t)&&(t.spiritCategory===undefined||['','地城守護獸'].includes(t.spiritCategory))&&(t.note===undefined||typeof t.note==='string'&&t.note.length<=300)&&(t.rarity===undefined||['',...rarities].includes(t.rarity))&&(t.resourceType===undefined||['none','spell','ki'].includes(t.resourceType))&&(t.kiCost===undefined||t.kiCost===''||typeof t.kiCost==='string'&&/^(0|[1-9][0-9]?)$/.test(t.kiCost))&&(t.spellLevel===undefined||t.spellLevel===''||typeof t.spellLevel==='string'&&/^[0-9]$/.test(t.spellLevel))&&(t.actionType===undefined||['','動作','附贈動作','反應'].includes(t.actionType))&&(t.isCommon===undefined||typeof t.isCommon==='boolean')&&(t.archived===undefined||typeof t.archived==='boolean')))return false;
 return Array.isArray(s.characters)&&s.characters.every(c=>c&&(c.skills===undefined||Array.isArray(c.skills)&&new Set(c.skills.map(x=>x?.skillId)).size===c.skills.length&&c.skills.every(x=>x&&library.some(t=>t.id===x.skillId)&&(x.guardianSpent===undefined||Number.isInteger(x.guardianSpent)&&x.guardianSpent>=0&&x.guardianSpent<=3)&&typeof x.remaining==='string'&&x.remaining.length<=100)));
}
function skillActionBadge(t){return t.type!==spiritType&&t.actionType?`<span class="skill-action-tag">${esc(t.actionType)}</span>`:''}
function skillImage(t){return `<span class="skill-icon">${t.image?`<img src="${esc(t.image)}" style="${imageFrameStyle(t)}" alt="">`:esc(t.icon||'✦')}</span>`}
function skillBody(t){if(t.type===spiritType)return `${spiritOverview(t)}<div class="skill-effect">${conditionMarkup(formatDescription(t.description))||'尚未填寫描述'}</div>`;return `<div class="skill-effect">${conditionMarkup(formatDescription(t.description))||'尚未填寫效果'}</div><dl class="skill-facts">${[['施放方式',t.type==='被動技能'?'被動生效':'主動施放'],['條件／消耗',t.conditions],['使用次數',t.uses],['恢復條件',t.recovery]].filter(([,v])=>v).map(([label,v])=>`<div><dt>${label}</dt><dd>${conditionText(v)}</dd></div>`).join('')}</dl>`}
function skillOpen(key,fallback=false){return skillOpenState.has(key)?skillOpenState.get(key):fallback}
function skillCard(t,entry,characterId,index,total){if(t.type===spiritType)return spiritCard(t,entry,characterId,index,total);const key=characterId+':'+t.id;return `<details class="skill-card" data-sort-skill="${esc(t.id)}" data-sort-character="${esc(characterId)}" data-sort-type="${esc(t.type)}" data-skill-open="${esc(key)}" ${skillOpen(key)?'open':''}><summary>${skillLevelBadge(t)}<span class="skill-row-copy"><strong>${esc(t.name)}${skillActionBadge(t)}</strong><small>${conditionText(t.summary||'點選查看技能效果')}</small>${entry.remaining?`<span class="skill-remaining">${t.type===spiritType?'目前狀態':'剩餘次數'}：${esc(entry.remaining)}</span>`:''}</span>${dm&&!categoryRaritySort.get('skill:'+characterId+':'+t.type)&&!levelSorted('skill:'+characterId+':'+t.type,t.type)?`<span class="skill-sort-controls"><span class="skill-drag-handle" title="拖曳以調整同分類技能順序" aria-hidden="true">⠿</span><button type="button" data-skill-shift="-1" aria-label="上移${esc(t.name)}" ${index===0?'disabled':''}>↑</button><button type="button" data-skill-shift="1" aria-label="下移${esc(t.name)}" ${index===total-1?'disabled':''}>↓</button></span>`:''}<span class="skill-chevron" aria-hidden="true">⌄</span></summary><div class="skill-card-body">${skillBody(t)}${dm?`<div class="skill-actions"><button data-skill-edit="${esc(t.id)}">${t.type===spiritType?'編輯內容':'編輯技能'}</button><button data-skill-instance="${esc(t.id)}" data-skill-character="${esc(characterId)}">${t.type===spiritType?'狀態／移除':'次數／移除'}</button></div>`:''}</div></details>`}
function skillsPanel(){const c=state.characters.find(c=>c.id===owner);if(!c)return '';const entries=(c.skills||[]).map(e=>({entry:e,t:(state.skillLibrary||[]).find(t=>t.id===e.skillId)})).filter(x=>x.t);return `<section class="panel skills-panel"><div class="section-head"><div><div class="eyebrow">CHARACTER SKILLS</div><h2>角色技能與靈體</h2></div>${dm?`<button data-skill-library="${esc(c.id)}">＋ 技能／靈體資料庫</button>`:`<span class="tag">${entries.length} 項</span>`}</div><p class="skill-help">技能前方顯示戲法、環階或氣的格數，預設依消耗數字由小到大排列；未設定排最後。點「消耗 ↑」可切回原始順序。有底線的狀態名稱可點選查看說明。${dm?' 拖曳 ⠿ 或使用 ↑ ↓ 調整同分類順序，會自動儲存。':''}</p>${skillTypes.map((type,n)=>{const list=entries.filter(x=>x.t.type===type),sortKey='skill:'+c.id+':'+type;if(levelSorted(sortKey,type))list.sort((a,b)=>skillLevelRank(a.t)-skillLevelRank(b.t));else sortCategoryEntries(list,sortKey,x=>x.t);const key=c.id+':group:'+n;return `<details class="skill-group" data-skill-open="${esc(key)}" ${skillOpen(key,true)?'open':''}><summary><span>${['⚔','⛨','✦','◈','◇'][n]} ${type}</span><span>${list.length} 項 ${skillLevelButton(sortKey,type)} ${raritySortButton(sortKey)}<span aria-hidden="true">⌄</span></span></summary><div class="skill-grid ${type===spiritType?'spirit-grid':''}">${list.map(({entry,t},index)=>skillCard(t,entry,c.id,index,list.length)).join('')||'<p class="skill-empty">此分類尚無項目。</p>'}</div></details>`}).join('')}</section>`}
function assignSkill(next,characterId,skillId){const c=next.characters.find(c=>c.id===characterId),t=(next.skillLibrary||[]).find(t=>t.id===skillId&&!t.archived);if(!c||!t)throw Error('角色或技能已變動，請重新選擇。');c.skills??=[];if(c.skills.some(e=>e.skillId===skillId))return false;c.skills.push({skillId,remaining:''});return true}
function skillMatchesScope(t,scope,s=state){const holders=s.characters.filter(c=>(c.skills||[]).some(e=>e.skillId===t.id));return scope==='all'||scope==='common'&&(t.isCommon||holders.length>1)||scope==='unassigned'&&!holders.length||holders.some(c=>c.id===scope)}
function filteredSkillTemplates(){
 const q=skillLibraryQuery.trim().toLocaleLowerCase();
 return (state.skillLibrary||[]).filter(t=>Boolean(t.archived)===skillShowArchived&&skillMatchesScope(t,skillLibraryScope)&&(skillLibraryType==='全部技能'||t.type===skillLibraryType)&&[t.name,t.summary,t.conditions,t.description].join(' ').toLocaleLowerCase().includes(q)).sort((a,b)=>skillTypes.indexOf(a.type)-skillTypes.indexOf(b.type)||skillLevelRank(a)-skillLevelRank(b)||a.name.localeCompare(b.name,'zh-Hant'));
}
function skillLibraryResults(){const c=state.characters.find(c=>c.id===skillTarget);return filteredSkillTemplates().map(t=>{const assigned=c?.skills?.some(e=>e.skillId===t.id);return `<article class="skill-library-card"><div class="skill-library-title">${t.type===spiritType?skillImage(t):skillLevelBadge(t)}<div><h3>${esc(t.name)}${skillActionBadge(t)}</h3><small>${t.rarity?esc(t.rarity)+' · ':''}${esc(t.type)}${t.type===spiritType?'':' · '+esc(t.type==='被動技能'?'被動生效':'主動施放')}</small></div></div><p>${conditionText(t.summary||'尚無簡介')}</p><details><summary>查看完整效果</summary>${skillBody(t)}</details><div class="skill-actions">${!t.archived?`<button class="primary" data-skill-assign="${esc(t.id)}" ${assigned?'disabled':''}>${assigned?'已分配':'分配給此角色'}</button><button data-skill-edit="${esc(t.id)}">編輯</button>`:''}<button data-skill-archive="${esc(t.id)}">${t.archived?'還原':'移至封存'}</button></div></article>`}).join('')||'<p class="skill-empty">沒有符合的技能。可新增技能，或調整搜尋條件。</p>'}
function openSkillLibrary(characterId,reset=true){if(!dm)return;skillTarget=characterId;if(reset){skillLibraryQuery='';skillLibraryType='全部技能';skillShowArchived=false;skillLibraryScope=characterId}const c=state.characters.find(c=>c.id===characterId);if(!c)return;modal(`<div class="eyebrow">SKILL ARCHIVE</div><h2>技能／靈體資料庫</h2><p>分配對象：<b>${esc(c.name)}</b>。切換瀏覽範圍可從其他角色或共通技能中挑選；圖片與描述共用。</p><div class="skill-scope-controls"><label>分配給角色<select id="skillTargetSelect">${state.characters.map(x=>`<option value="${esc(x.id)}" ${x.id===skillTarget?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><label>瀏覽範圍<select id="skillScopeSelect"><option value="all" ${skillLibraryScope==='all'?'selected':''}>全部資料庫</option><option value="common" ${skillLibraryScope==='common'?'selected':''}>共通技能／靈體</option><option value="unassigned" ${skillLibraryScope==='unassigned'?'selected':''}>尚未分配</option>${state.characters.map(x=>`<option value="${esc(x.id)}" ${x.id===skillLibraryScope?'selected':''}>${esc(x.name)}的資料庫</option>`).join('')}</select></label></div><p class="upload-help">人物資料庫顯示該角色已分配的項目；共通區收錄標記為共通或已分配給多位角色的項目。新增後先保留於「尚未分配」，可再指定角色。</p><div class="actions"><button data-skill-new>＋ 新增技能／靈體</button>${!skillShowArchived?'<button id="bulkSkillClassify">批次分類</button>':''}<button id="skillArchiveToggle">${skillShowArchived?'返回使用中技能':'查看封存技能'}</button><button data-close>關閉</button></div><div class="toolbar library-toolbar"><input type="search" id="skillSearch" aria-label="搜尋技能" placeholder="搜尋技能名稱、簡介或效果…" value="${esc(skillLibraryQuery)}"><select id="skillTypeFilter" aria-label="技能分類">${options(['全部技能',...skillTypes],skillLibraryType)}</select></div><div id="skillLibraryResults" class="skill-library-grid">${skillLibraryResults()}</div>`,'grant');$('#bulkSkillClassify')?.addEventListener('click',()=>openBulkSkillCategories(characterId));$('#skillTargetSelect').onchange=e=>{skillLibraryScope=e.target.value;openSkillLibrary(e.target.value,false)};$('#skillScopeSelect').onchange=e=>{skillLibraryScope=e.target.value;$('#skillLibraryResults').innerHTML=skillLibraryResults()};$('#skillSearch').oninput=e=>{skillLibraryQuery=e.target.value;$('#skillLibraryResults').innerHTML=skillLibraryResults()};$('#skillTypeFilter').onchange=e=>{skillLibraryType=e.target.value;$('#skillLibraryResults').innerHTML=skillLibraryResults()};$('#skillArchiveToggle').onclick=()=>{skillShowArchived=!skillShowArchived;openSkillLibrary(characterId,false)}}
function editSkill(id){if(!dm)return;const old=(state.skillLibrary||[]).find(t=>t.id===id),t=old||{name:'',type:'攻擊技能',activation:'主動施放',icon:'⚔',image:'',summary:'',description:'',conditions:'',uses:'',recovery:''};let image=t.image,version=0;modal(`<div class="eyebrow">SKILL EDITOR</div><h2>${old?'編輯':'新增'}技能／靈體</h2><form id="skillForm"><div class="skill-upload" id="skillUploadArea"><div id="skillImagePreview">${skillImage(t)}</div><label class="upload-button">上傳圖片／圖示<input type="file" id="skillImage" accept="image/jpeg,image/png,image/webp"></label><button type="button" id="clearSkillImage">改用內建圖示</button></div><small id="skillImageStatus" role="status">JPG／PNG／WebP，最大 8 MB</small>${imageFrameEditor(t).replace("儲存後同步套用至同名道具、裝備欄與資料庫。之後可再次編輯調整。","儲存後同步套用至此項目的角色卡片與資料庫。之後可再次編輯調整。")}<div class="form-grid"><label class="wide">名稱<input name="name" maxlength="100" value="${esc(t.name)}" required></label><label class="wide skill-common-label"><input type="checkbox" name="isCommon" ${t.isCommon?'checked':''}>共通技能／靈體（可供多位角色使用）</label><label>稀有度<select name="rarity"><option value="">未設定</option>${options(rarities,t.rarity)}</select></label><label>分類<select name="type">${options(skillTypes,t.type)}</select></label><label id="skillResourceLabel">消耗類型<select name="resourceType">${[['none','不標註'],['spell','法術環階'],['ki','氣']].map(([v,label])=>`<option value="${v}" ${skillResourceType(t)===v?'selected':''}>${label}</option>`).join('')}</select></label><label id="skillKiLabel">氣的格數<input name="kiCost" type="number" min="0" max="99" step="1" value="${esc(t.kiCost??'')}" placeholder="例如：2"></label><label id="skillLevelLabel">法術環階<select name="spellLevel"><option value="">不適用／未設定</option>${Array.from({length:10},(_,n)=>`<option value="${n}" ${String(t.spellLevel??'')===String(n)?'selected':''}>${n===0?'戲法':n+' 環'}</option>`).join('')}</select></label><label id="skillActionLabel">動作類別<select name="actionType">${options(skillActionTypes,t.actionType||'不標註')}</select></label><label id="skillIconLabel">內建靈體圖示<select name="icon">${options(skillIcons,t.icon)}</select></label><label id="spiritCategoryLabel">寄宿分類<select name="spiritCategory"><option value="">一般寄宿</option><option value="地城守護獸" ${isDungeonGuardian(t) ? 'selected' : ''}>地城守護獸</option></select></label><label class="wide" id="spiritNoteLabel">預覽備註<input name="note" maxlength="300" value="${esc(t.note||'')}" placeholder="例如：守護靈、與宿主共生、封印中"></label><label class="wide">一句簡介<input name="summary" maxlength="200" value="${esc(t.summary)}" placeholder="例如：以烈焰擊中目標，造成火焰傷害"></label><label class="wide" id="skillConditionsLabel">使用條件／消耗<textarea name="conditions" maxlength="500" placeholder="例如：附贈動作、消耗 5 MP、需要持劍">${esc(t.conditions)}</textarea></label><label id="skillUsesLabel">使用次數<input name="uses" maxlength="200" value="${esc(t.uses)}" placeholder="例如：3 次、無限制"></label><label id="skillRecoveryLabel">恢復條件<input name="recovery" maxlength="200" value="${esc(t.recovery)}" placeholder="例如：短休、長休後恢復"><small>自動長休：填「長休恢復」，使用次數填固定數字（例如 3 次）。</small></label>${descriptionEditor(t.description).replace('道具描述／效果','技能完整效果')}</div><p class="upload-help">圖片與描述會同步至所有分配此項目的角色，角色的連結狀態各自保存。</p><div class="actions"><button type="button" data-close>取消</button><button class="primary" id="saveSkill">儲存技能</button></div></form>`);const form=$('#skillForm'),button=$('#saveSkill'),status=$('#skillImageStatus'),preview=()=>{const frame=readImageFrame(form);$('#skillImagePreview').innerHTML=skillImage({image,icon:form.elements.icon.value,...frame});$('#imageFramePreview').innerHTML=art(form.elements.icon.value,image,frame);$('#imageFrameEditor').hidden=!image||form.elements.type.value!==spiritType};bindImageFrame(form,preview);const syncType=()=>{const spirit=form.elements.type.value===spiritType;$('#spiritNoteLabel').hidden=!spirit;$('#spiritCategoryLabel').hidden=!spirit;for(const id of ['skillResourceLabel','skillActionLabel','skillConditionsLabel','skillUsesLabel','skillRecoveryLabel'])$('#'+id).hidden=spirit;$('#skillLevelLabel').hidden=spirit||form.elements.resourceType.value!=='spell';$('#skillKiLabel').hidden=spirit||form.elements.resourceType.value!=='ki';form.elements.kiCost.required=!spirit&&form.elements.resourceType.value==='ki';form.elements.kiCost.disabled=spirit||form.elements.resourceType.value!=='ki';for(const id of ['skillUploadArea','skillImageStatus','skillIconLabel'])$('#'+id).hidden=!spirit;$('#imageFrameEditor').hidden=!spirit||!image;$('#descriptionLabel').textContent=spirit?'完整描述／能力與影響':'技能完整效果'};form.elements.type.onchange=syncType;form.elements.resourceType.onchange=syncType;syncType();form.elements.icon.onchange=preview;bindDescription(form);$('#clearSkillImage').onclick=()=>{version++;image='';$('#skillImage').value='';button.disabled=false;status.textContent='使用內建圖示';preview()};$('#skillImage').onchange=async e=>{const file=e.target.files[0];if(!file)return;const request=++version;button.disabled=true;status.textContent='處理圖片中…';try{const result=await decodeItemImage(file);if(request!==version||!form.isConnected)return;image=result;preview();status.textContent='圖示已準備好，儲存後套用'}catch(err){if(request===version&&form.isConnected)status.textContent=err.message}finally{if(request===version&&form.isConnected)button.disabled=false}};form.onsubmit=async e=>{e.preventDefault();if(!dm||button.disabled)return;const data=Object.fromEntries(new FormData(form));for(const k in data)data[k]=data[k].trim();data.isCommon=form.elements.isCommon.checked;if(data.type===spiritType)data.resourceType='none';if(data.resourceType!=='spell')data.spellLevel='';if(data.resourceType!=='ki')data.kiCost='';data.description=readRichDescription(form);if(data.actionType==='不標註')data.actionType='';if(!data.name||data.description.length>5000){toast('請確認技能名稱，效果含格式最多 5000 字元。');return}data.activation=data.type==='被動技能'?'被動生效':'主動施放';const next=structuredClone(state);next.skillLibrary??=[];if(next.skillLibrary.some(x=>x.id!==id&&templateKey(x)===templateKey(data))){toast('已有同名技能，請從資料庫編輯或分配。');return}let target=id?next.skillLibrary.find(x=>x.id===id):null;if(id&&!target){toast('技能已變動，請重新開啟。');return}if(!target){target={id:uid()};next.skillLibrary.push(target)}Object.assign(target,data,{image});if(await persist(next)){close();render();toast('技能已儲存');if(!old)skillLibraryScope=data.isCommon?'common':'unassigned';if(skillTarget&&state.characters.some(c=>c.id===skillTarget))openSkillLibrary(skillTarget,false)}}}
function skillInstanceDialog(characterId,id){if(!dm)return;const c=state.characters.find(c=>c.id===characterId),entry=c?.skills?.find(e=>e.skillId===id),t=(state.skillLibrary||[]).find(t=>t.id===id);if(!entry||!t)return;modal(`<h2>${esc(c.name)} · ${esc(t.name)}</h2><form id="skillInstanceForm"><label>${t.type===spiritType?'目前連結狀態':'目前剩餘次數'}<input name="remaining" maxlength="100" value="${esc(entry.remaining)}" placeholder="${t.type===spiritType?'例如：沉睡、甦醒、附身中':'例如：2 / 3、無限制（選填）'}"></label><p class="upload-help">只調整此角色。留白則不顯示；點開閱讀不會自動扣除。</p><label class="skill-remove"><input type="checkbox" name="remove"> 從此角色移除此項目（資料庫仍保留）</label><div class="actions"><button type="button" data-close>取消</button><button class="primary">儲存角色技能</button></div></form>`);$('#skillInstanceForm').onsubmit=async e=>{e.preventDefault();if(!dm)return;const d=new FormData(e.target),next=structuredClone(state),target=next.characters.find(c=>c.id===characterId),existing=target?.skills?.find(x=>x.skillId===id);if(!existing){toast('角色技能已變動，請重新開啟。');return}if(d.has('remove'))target.skills=target.skills.filter(x=>x.skillId!==id);else existing.remaining=d.get('remaining').trim();if(await persist(next)){close();render();toast('角色技能已更新')}}}
document.addEventListener('toggle',e=>{if(e.target.matches?.('details[data-skill-open]'))skillOpenState.set(e.target.dataset.skillOpen,e.target.open)},true);
document.addEventListener('click',async e=>{const b=e.target.closest('[data-skill-library],[data-skill-new],[data-skill-edit],[data-skill-assign],[data-skill-instance],[data-skill-archive]');if(!b||!dm)return;if(b.dataset.skillLibrary)openSkillLibrary(b.dataset.skillLibrary);else if(b.hasAttribute('data-skill-new'))editSkill();else if(b.dataset.skillEdit){if(!b.closest('#skillLibraryResults'))skillTarget=owner;editSkill(b.dataset.skillEdit)}else if(b.dataset.skillInstance)skillInstanceDialog(b.dataset.skillCharacter,b.dataset.skillInstance);else if(b.dataset.skillAssign){const next=structuredClone(state);try{if(!assignSkill(next,skillTarget,b.dataset.skillAssign)){toast('此角色已學會這個技能');return}b.disabled=true;if(await persist(next)){render();openSkillLibrary(skillTarget,false);toast('技能已分配')}}catch(err){toast(err.message)}finally{b.disabled=false}}else if(b.dataset.skillArchive){const next=structuredClone(state),t=(next.skillLibrary||[]).find(t=>t.id===b.dataset.skillArchive);if(!t)return;t.archived=!t.archived;if(await persist(next)){render();openSkillLibrary(skillTarget,false);toast(t.archived?'技能已封存，角色仍保留已學會的技能':'技能已還原')}}});
// Reorder only one character's entries, leaving other categories and use counts intact.
function reorderCharacterSkill(next,characterId,fromId,toId,after=false){
 const c=next.characters.find(c=>c.id===characterId),library=next.skillLibrary||[];
 const from=library.find(t=>t.id===fromId),to=library.find(t=>t.id===toId);
 if(!c?.skills||!from||!to||from.type!==to.type||fromId===toId)return false;
 const slots=[],entries=[];c.skills.forEach((e,i)=>{if(library.find(t=>t.id===e.skillId)?.type===from.type){slots.push(i);entries.push(e)}});
 const a=entries.findIndex(e=>e.skillId===fromId);if(a<0||!entries.some(e=>e.skillId===toId))return false;
 const previous=entries.map(e=>e.skillId).join('|'),[entry]=entries.splice(a,1),b=entries.findIndex(e=>e.skillId===toId);
 entries.splice(b+(after?1:0),0,entry);if(previous===entries.map(e=>e.skillId).join('|'))return false;
 slots.forEach((slot,i)=>c.skills[slot]=entries[i]);return true;
}
let skillSortBusy=false,skillDrag=null;
async function saveSkillOrder(characterId,fromId,toId,after,focusDirection){
 if(!dm||skillSortBusy)return;const next=structuredClone(state);
 if(!reorderCharacterSkill(next,characterId,fromId,toId,after))return;
 skillSortBusy=true;document.querySelector('.skills-panel')?.setAttribute('aria-busy','true');
 try{if(await persist(next)){if(page==='party'&&owner===characterId){const panel=document.querySelector('.skills-panel');if(panel){const top=window.scrollY;panel.outerHTML=skillsPanel();window.scrollTo({top});if(focusDirection){const row=[...document.querySelectorAll('[data-sort-skill]')].find(x=>x.dataset.sortSkill===fromId);const button=row?.querySelector(`[data-skill-shift="${focusDirection}"]:not(:disabled)`);(button||row?.querySelector('summary'))?.focus({preventScroll:true})}}}toast('技能排序已儲存')}}finally{skillSortBusy=false;document.querySelector('.skills-panel')?.removeAttribute('aria-busy')}
}
document.addEventListener('click',e=>{const button=e.target.closest('[data-skill-shift],.skill-drag-handle');if(!button)return;e.preventDefault();e.stopPropagation();if(!dm||skillSortBusy||button.disabled||!button.dataset.skillShift)return;const row=button.closest('[data-sort-skill]'),c=state.characters.find(c=>c.id===row.dataset.sortCharacter);const entries=(c?.skills||[]).filter(x=>state.skillLibrary?.find(t=>t.id===x.skillId)?.type===row.dataset.sortType),index=entries.findIndex(x=>x.skillId===row.dataset.sortSkill),direction=Number(button.dataset.skillShift),target=entries[index+direction];if(target)saveSkillOrder(c.id,row.dataset.sortSkill,target.skillId,direction>0,direction)});
function clearSkillDrop(){document.querySelectorAll('.skill-drop-before,.skill-drop-after').forEach(x=>x.classList.remove('skill-drop-before','skill-drop-after'))}
document.addEventListener('pointerdown',e=>{const handle=e.target.closest('.skill-drag-handle');if(!handle||!dm||skillSortBusy||e.button!==0)return;e.preventDefault();const row=handle.closest('[data-sort-skill]');skillDrag={id:row.dataset.sortSkill,character:row.dataset.sortCharacter,type:row.dataset.sortType,pointer:e.pointerId,x:e.clientX,y:e.clientY};handle.setPointerCapture(e.pointerId)});
document.addEventListener('pointermove',e=>{const drag=skillDrag;if(!drag||e.pointerId!==drag.pointer)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6&&!drag.moved)return;e.preventDefault();drag.moved=true;clearSkillDrop();const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-sort-skill]');drag.target=null;if(!dm||!row||row.dataset.sortCharacter!==drag.character||row.dataset.sortType!==drag.type||row.dataset.sortSkill===drag.id)return;const rect=row.getBoundingClientRect();drag.target=row.dataset.sortSkill;drag.after=e.clientY>rect.top+rect.height/2;row.classList.add(drag.after?'skill-drop-after':'skill-drop-before')});
document.addEventListener('pointerup',e=>{const drag=skillDrag;if(!drag||e.pointerId!==drag.pointer)return;skillDrag=null;clearSkillDrop();if(drag.moved&&drag.target)saveSkillOrder(drag.character,drag.id,drag.target,drag.after)});
document.addEventListener('pointercancel',()=>{skillDrag=null;clearSkillDrop()});

const categoryRaritySort=new Map();
function raritySortButton(key){const direction=categoryRaritySort.get(key)||0;return `<button type="button" class="rarity-sort-button" data-rarity-sort="${esc(key)}" title="切換高至低、低至高與原始順序">稀有度${direction===1?' ↓':direction===-1?' ↑':' ↕'}</button>`}
function sortCategoryEntries(entries,key,get=x=>x){const direction=categoryRaritySort.get(key);if(!direction)return entries;const rank=x=>{const i=rarities.indexOf(rarityName(get(x).rarity));return i<0?null:i};return entries.sort((a,b)=>{const x=rank(a),y=rank(b);return x===null?(y===null?0:1):y===null?-1:direction*(y-x)})}
function spiritPreview(t){if(t.summary)return t.summary;const el=document.createElement('div');el.innerHTML=formatDescription(t.description);return el.textContent.trim()}
function isDungeonGuardian(t) {
 if (t?.type !== spiritType) return false;
 if (t.spiritCategory !== undefined) return t.spiritCategory === '地城守護獸';
 return [t.name,t.note,t.summary].some(value => value?.includes('地城守護獸'));
}
let guardianTicket=0;
function guardianPoints(t,entry) {
 if (!isDungeonGuardian(t)) return '';
 const spent = entry.guardianSpent || 0;
 const points = [1,2].map((bit,index) => {
  const used = Boolean(spent & bit);
  return `<button type="button" class="resource-light ${used?'spent':'lit'}" data-guardian-point="${bit}" aria-label="${esc(t.name)} 第 ${index+1} 點${used?'已使用':'可用'}" aria-pressed="${used}" ${dm?'':'disabled'}>${used?'○':'◆'}</button>`;
 });
 const remaining = 2 - Number(Boolean(spent & 1)) - Number(Boolean(spent & 2));
 return `<span class="skill-remaining">地城守護獸 · 剩餘 ${remaining}／2 點</span><span class="resource-lights">${points.join('')}</span>${dm?`<button type="button" data-affinity>好感度 ${esc(entry.affinity??'未設定')} ✎</button>`:`<span>好感度 ${esc(entry.affinity??'未設定')}</span>`}`;
}
document.addEventListener('click', async event => {
 const button = event.target.closest('[data-guardian-point]');
 if (!button) return;
 event.preventDefault();
 if (!dm || button.disabled) return;
 const card=button.closest('[data-sort-skill],[data-guardian-skill]');
 const sid=card.dataset.sortSkill||card.dataset.guardianSkill,cid=card.dataset.sortCharacter;
 const bit=Number(button.dataset.guardianPoint);
 if(![1,2].includes(bit))return;
 const used=button.classList.contains('lit');
 button.classList.toggle('spent',used);
 button.classList.toggle('lit',!used);
 button.textContent=used?'○':'◆';
 card.querySelector('.skill-remaining').textContent='地城守護獸 · 剩餘 '+card.querySelectorAll('[data-guardian-point].lit').length+'／2 點';
 const ticket=++guardianTicket;
 await enqueueBattleEdit(next=>{
  const entry=next.characters.find(c=>c.id===cid)?.skills?.find(e=>e.skillId===sid);
  if(!entry||!isDungeonGuardian(next.skillLibrary.find(t=>t.id===sid)))throw Error('守護獸已變更');
  entry.guardianSpent=used?(entry.guardianSpent||0)|bit:(entry.guardianSpent||0)&~bit;
 });
 if(ticket===guardianTicket)render();
});
function spiritCard(t,entry,characterId,index,total){const key=characterId+':'+t.id,sorted=categoryRaritySort.get('skill:'+characterId+':'+t.type);return `<details class="skill-card spirit-card ${rarityClass(t)}" data-sort-skill="${esc(t.id)}" data-sort-character="${esc(characterId)}" data-sort-type="${esc(t.type)}" data-skill-open="${esc(key)}" ${skillOpen(key)?'open':''}><summary><span class="slot-art">${art(t.icon,t.image,t)}${t.rarity?rarityBadge(t):''}</span><span class="spirit-copy"><strong>${esc(t.name)}</strong>${t.rarity?`<span class="spirit-rarity">${esc(t.rarity)}</span>`:''}${t.note?`<span class="spirit-note">${esc(t.note)}</span>`:''}<small>${esc(spiritPreview(t)||'點選查看完整描述')}</small>${guardianPoints(t,entry)}${entry.remaining?`<span class="skill-remaining">目前狀態：${esc(entry.remaining)}</span>`:''}</span><span class="spirit-open-hint">展開內容 ⌄</span></summary><div class="skill-card-body">${skillBody(t)}${dm?`<div class="skill-actions"><button data-skill-edit="${esc(t.id)}">編輯內容</button><button data-skill-instance="${esc(t.id)}" data-skill-character="${esc(characterId)}">狀態／移除</button></div>`:''}</div>${dm&&!sorted?`<div class="skill-sort-controls"><span class="skill-drag-handle" title="拖曳排序">⠿</span><button type="button" data-skill-shift="-1" aria-label="上移${esc(t.name)}" ${index===0?'disabled':''}>↑</button><button type="button" data-skill-shift="1" aria-label="下移${esc(t.name)}" ${index===total-1?'disabled':''}>↓</button></div>`:''}</details>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-rarity-sort]');if(!b)return;e.preventDefault();e.stopPropagation();const key=b.dataset.raritySort,current=categoryRaritySort.get(key)||0;categoryRaritySort.set(key,current===0?1:current===1?-1:0);if(key.startsWith('library:')){const results=document.querySelector('#libraryResults');if(results)results.innerHTML=libraryEntries(results.classList.contains('picker-list'))}else if(key.startsWith('skill:')){const panel=document.querySelector('.skills-panel');if(panel)panel.outerHTML=skillsPanel()}else if(page==='home')render();else filter()});

document.addEventListener('click',e=>{const b=e.target.closest('[data-skill-level-sort]');if(!b)return;e.preventDefault();e.stopPropagation();const key=b.dataset.skillLevelSort,on=skillLevelSort.get(key)!==false&&!categoryRaritySort.get(key);categoryRaritySort.delete(key);skillLevelSort.set(key,!on);const panel=document.querySelector('.skills-panel');if(panel)panel.outerHTML=skillsPanel()});

const spiritOverviewMaxBytes=8*1024*1024;
function validSpiritOverview(src){
 if(imageValid(src))return true;
 if(typeof src!=='string'||src.length>Math.ceil(spiritOverviewMaxBytes/3)*4+23||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src))return false;
 const encoded=src.slice(23);
 const bytes=encoded.length*3/4-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
 return encoded.length%4===0&&bytes<=spiritOverviewMaxBytes;
}
function spiritOverview(t){
 return `<div class="spirit-overview">${t.overviewImage?`<button class="spirit-overview-preview" data-spirit-view="${esc(t.id)}" aria-label="放大${esc(t.name)}能力一覽圖"><img src="${esc(t.overviewImage)}" alt="${esc(t.name)}能力一覽圖" loading="lazy"><span>點開放大能力一覽圖 ↗</span></button>`:''}${dm?`<button data-spirit-image-edit="${esc(t.id)}">${t.overviewImage?'更換／移除':'上傳'}能力一覽圖</button>`:''}</div>`;
}
function combatSkillsOverview(character) {
 const assigned = new Map((character.skills || []).map(entry => [entry.skillId, entry]));
 const templates = new Map((state.skillLibrary || []).map(skill => [skill.id, skill]));
 const groups = skillTypes.filter(type => type !== spiritType).map(type => {
  const skills = Array.from(assigned.keys(), id => templates.get(id)).filter(skill => skill?.type === type);
  if (!skills.length) return '';
  skills.sort((a,b) => skillLevelRank(a) - skillLevelRank(b));
  const rows = skills.map(skill => {
   const remaining = assigned.get(skill.id).remaining;
   return `<div class="combat-skill-choice"><details><summary>${skillLevelBadge(skill)} <strong>${esc(skill.name)}</strong> ${skillActionBadge(skill)}
    ${remaining ? `<small>剩餘 ${esc(remaining)}</small>` : ''}
    ${skill.summary ? `<span class="combat-skill-summary">${esc(skill.summary)}</span>` : ''}</summary>${skillBody(skill)}</details>${dm ? `<button type="button" data-use-skill="${esc(skill.id)}" data-caster="${esc(character.id)}">使用</button>` : ''}</div>`;
  });
  return `<section><h3>${esc(type)}</h3>${rows.join('')}</section>`;
 });
 return `<div class="combat-skill-overview"><div class="section-head"><h2>${esc(character.name)} · 技能概覽</h2><button type="button" data-close>關閉</button></div>
  ${groups.join('') || '<p>尚未分配技能。</p>'}</div>`;
}
document.addEventListener('click', event => {
 const button = event.target.closest('[data-combat-skills]');
 if (!button) return;
 const character = state.characters.find(c => c.id === button.dataset.combatSkills);
 if (character) modal(combatSkillsOverview(character));
});
function combatSpiritReferences(c){
 const spirits=(c.skills||[]).map(entry=>{
  const t=state.skillLibrary.find(t=>t.id===entry.skillId&&t.type===spiritType);
  return t?`<article data-guardian-skill="${esc(t.id)}" data-sort-character="${esc(c.id)}"><button data-spirit-view="${esc(t.id)}">${combatEquipmentIcon(t)} ${esc(t.name)} ↗</button>${guardianPoints(t,entry)}</article>`:'';
 }).join('');
 const souls=['soul1','soul2'].map((slot,i)=>{
  const item=state.items.find(t=>t.id===c.equipment?.[slot]&&t.owner===c.id&&t.qty>0);
  return item&&c.companionEquip?.slot!==slot?`<button data-item="${esc(item.id)}">${combatEquipmentIcon(item)} 附魂 ${i+1} · ${esc(item.name)} ↗</button>`:'';
 }).join('');
 return `<div class="battle-links"><div><button data-combat-skills="${esc(c.id)}">技能概覽</button>${souls}</div>${spirits?`<small>寄宿／附身／靈魂聯繫／靈體</small><div class="spirit-line">${spirits}</div>`:''}</div>`;
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-affinity]');
 if(!b||!dm)return;
 e.preventDefault();
 const d=b.closest('[data-sort-skill],[data-guardian-skill]').dataset;
 const entry=s=>s.characters.find(c=>c.id===d.sortCharacter)?.skills?.find(x=>x.skillId===(d.sortSkill||d.guardianSkill));
 modal(`<form id="affinityForm"><label>守護獸好感度<input type="number" name="score" min="-999999" max="999999" required value="${esc(entry(state).affinity??0)}"></label><button class="primary">儲存</button></form>`);
 $('#affinityForm').onsubmit=async event=>{
  event.preventDefault();
  const value=Number(event.target.elements.score.value);
  if(await enqueueBattleEdit(next=>entry(next).affinity=value)){close();render()}
 };
});

function viewSpiritReference(id){
 const t=(state.skillLibrary||[]).find(t=>t.id===id&&t.type===spiritType);
 if(!t)return;
 modal(`<section class="spirit-document"><header><h2>${esc(t.name)}</h2><button data-close>關閉</button></header>${t.overviewImage?`<div class="spirit-document-tools"><button id="spiritReadMode" aria-pressed="true">A4 清晰閱讀</button><button id="spiritWholePage" aria-pressed="false">整頁預覽</button><button id="spiritOriginalSize">原始大小</button><label>縮放 <input aria-label="圖片縮放" id="spiritZoom" type="range" min="100" max="800" step="25" value="100"><output id="spiritZoomValue">100%</output></label></div><div class="spirit-image-scroll spirit-document-page" tabindex="0" aria-label="能力一覽表，可捲動閱讀"><img id="spiritFullImage" src="${esc(t.overviewImage)}" alt="${esc(t.name)}能力一覽圖"></div>`:'<p>尚未上傳能力一覽圖。</p>'}${t.description?`<details class="spirit-document-description"><summary>文字說明</summary><div class="skill-effect">${conditionMarkup(formatDescription(t.description))}</div></details>`:''}${dm?`<button class="spirit-document-edit" data-spirit-image-edit="${esc(t.id)}">設定能力一覽圖</button>`:''}</section>`,'grant');
 if(!t.overviewImage)return;
 const img=$('#spiritFullImage'),viewport=img.parentElement;
 const setMode=mode=>{
  viewport.classList.toggle('whole-page',mode==='whole');
  img.style.width='';
  $('#spiritReadMode').setAttribute('aria-pressed',String(mode==='read'));
  $('#spiritWholePage').setAttribute('aria-pressed',String(mode==='whole'));
  viewport.scrollTop=viewport.scrollLeft=0;
 };
 $('#spiritReadMode').onclick=()=>{setMode('read');$('#spiritZoom').value='100';$('#spiritZoomValue').textContent='100%'};
 $('#spiritWholePage').onclick=()=>{setMode('whole');$('#spiritZoomValue').textContent='整頁'};
 $('#spiritOriginalSize').onclick=()=>{if(!img.naturalWidth)return;setMode('original');img.style.width=img.naturalWidth+'px';$('#spiritZoomValue').textContent='原始大小'};
 $('#spiritZoom').oninput=e=>{
  setMode('zoom');
  img.style.width=Math.min(900,viewport.clientWidth)*Number(e.target.value)/100+'px';
  $('#spiritZoomValue').textContent=e.target.value+'%';
 };
}
async function decodeSpiritOverview(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('請選擇 20 MB 以內的 JPG、PNG 或 WebP。');
 const bitmap=await createImageBitmap(file);
 try{
  if(bitmap.width<16||bitmap.height<16||bitmap.width*bitmap.height>40000000)throw Error('圖片需至少 16 像素，且不超過 4,000 萬像素。');
  // Preserve JPEG originals when they already fit the storage limit.
  if(file.type==='image/jpeg'&&file.size<=spiritOverviewMaxBytes)return await new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('無法讀取圖片，請重新選擇。'));reader.readAsDataURL(file);
  });
  const canvas=document.createElement('canvas');
  const safeScale=Math.min(1,16384/Math.max(bitmap.width,bitmap.height));
  for(const factor of [1,.85,.7,.5]){
   const scale=safeScale*factor;
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.94,.88,.8]){
    const result=canvas.toDataURL('image/jpeg',quality);
    if(validSpiritOverview(result))return result;
   }
  }
  throw Error('圖片轉換失敗，請改用 JPG 或 PNG 再試一次。');
 }finally{bitmap.close()}
}
function editSpiritOverview(id){
 if(!dm)return;
 const t=(state.skillLibrary||[]).find(t=>t.id===id&&t.type===spiritType);
 if(!t)return;
 let image=t.overviewImage||'',busy=false;
 modal(`<h2>${esc(t.name)} · 能力一覽圖</h2><p>獨立於卡片圖片，保留完整長寬比例。共用此靈體的角色會同步看到更新。</p><fieldset id="spiritImageEditor"><label class="upload-button">選擇能力圖片<input id="spiritOverviewFile" type="file" accept="image/jpeg,image/png,image/webp"></label><p id="spiritOverviewStatus" role="status">JPG／PNG／WebP，來源最大 20 MB、4,000 萬像素。保留完整構圖，必要時自動壓縮至 8 MB；長圖可捲動並以原始大小閱讀。</p><div id="spiritOverviewPreview"></div><div class="actions"><button id="clearSpiritOverview">移除一覽圖</button><button data-close>取消</button><button id="saveSpiritOverview" class="primary">儲存一覽圖</button></div></fieldset>`,'grant');
 const panel=$('#spiritImageEditor'),status=$('#spiritOverviewStatus'),save=$('#saveSpiritOverview');
 const preview=()=>{$('#spiritOverviewPreview').innerHTML=image?`<img class="spirit-edit-preview" src="${esc(image)}" alt="能力一覽圖預覽">`:'<p>尚無一覽圖</p>'};
 preview();
 $('#spiritOverviewFile').onchange=async e=>{
  const file=e.target.files[0];if(!file||busy)return;
  busy=true;panel.disabled=true;status.textContent='處理圖片中…';
  try{const result=await decodeSpiritOverview(file);if(!panel.isConnected)return;image=result;preview();status.textContent='預覽已更新，按儲存後同步至戰鬥頁。'}
  catch(err){status.textContent=err.message}
  finally{busy=false;panel.disabled=false}
 };
 $('#clearSpiritOverview').onclick=()=>{image='';$('#spiritOverviewFile').value='';preview();status.textContent='按儲存後移除一覽圖。'};
 save.onclick=async()=>{
  if(!dm||busy)return;
  const next=structuredClone(state),target=(next.skillLibrary||[]).find(x=>x.id===id&&x.type===spiritType);
  if(!target){toast('此靈體已變動，請重新開啟。');return}
  busy=true;panel.disabled=true;target.overviewImage=image;
  try{if(await persist(next)){render();viewSpiritReference(id);toast('能力一覽圖已儲存')}}
  finally{busy=false;panel.disabled=false}
 };
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-spirit-view],[data-spirit-image-edit]');
 if(!b)return;
 e.preventDefault();
 if(b.dataset.spiritView)viewSpiritReference(b.dataset.spiritView);
 else editSpiritOverview(b.dataset.spiritImageEdit);
});
function moveSkillCategories(next,ids,destination){
 if(!skillTypes.includes(destination)||destination===spiritType)throw Error('請選擇技能分類。');
 const targets=(next.skillLibrary||[]).filter(t=>ids.has(t.id));
 if(!targets.length||targets.length!==ids.size||targets.some(t=>t.archived||t.type===spiritType))throw Error('清單已變更，請重新選取。');
 let changed=0;
 for(const t of targets){
  if(t.type===destination)continue;
  t.type=destination;
  t.activation=destination==='被動技能'?'被動生效':'主動施放';
  changed++;
 }
 return changed;
}
function openBulkSkillCategories(characterId){
 if(!dm)return;
 const selected=new Set();
 const types=skillTypes.filter(type=>type!==spiritType);
 if(!types.includes(skillLibraryType))skillLibraryType='全部技能';
 modal(`<h2>批次分類技能</h2><p>共用技能的分類會同步到所有持有角色。</p>
 <fieldset id="bulkSkills"><div class="skill-scope-controls"><label>瀏覽範圍<select data-bulk-scope>${[['all','全部資料庫'],['common','共通技能'],['unassigned','尚未分配'],...state.characters.map(c=>[c.id,c.name])].map(([id,name])=>`<option value="${esc(id)}" ${skillLibraryScope===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label><label>目前分類<select data-bulk-source>${options(['全部技能',...types],skillLibraryType)}</select></label></div>
 <input data-bulk-query type="search" aria-label="搜尋技能" placeholder="搜尋技能名稱或效果" value="${esc(skillLibraryQuery)}">
 <div class="bulk-select-bar"><label><input type="checkbox" data-bulk-all> 全選目前結果</label><small data-bulk-count aria-live="polite"></small></div>
 <div data-bulk-list class="bulk-skill-list"></div>
 <div class="actions"><label>移到<select data-bulk-destination><option value="">請選擇分類</option>${options(types,'')}</select></label><button class="primary" data-bulk-apply>套用分類</button><button data-bulk-back>返回資料庫</button></div></fieldset>`,'grant');
 const panel=$('#bulkSkills'),get=key=>panel.querySelector(`[data-bulk-${key}]`);
 let visible=[];
 const sync=()=>{
  get('count').textContent=`已選 ${selected.size} / ${visible.length} 個技能`;
  get('all').checked=visible.length>0&&selected.size===visible.length;
  get('all').indeterminate=selected.size>0&&selected.size<visible.length;
  get('all').disabled=!visible.length;
  get('apply').disabled=!selected.size||!get('destination').value;
 };
 const refresh=()=>{
  selected.clear();
  visible=filteredSkillTemplates().filter(t=>t.type!==spiritType&&!t.archived);
  get('list').innerHTML=visible.map(t=>`<label><input type="checkbox" value="${esc(t.id)}"><strong>${esc(t.name)}</strong><small>${esc(t.type)}</small></label>`).join('')||'<p>沒有符合的技能。</p>';
  sync();
 };
 get('scope').onchange=e=>{skillLibraryScope=e.target.value;refresh()};
 get('source').onchange=e=>{skillLibraryType=e.target.value;refresh()};
 get('query').oninput=e=>{skillLibraryQuery=e.target.value;refresh()};
 get('all').onchange=e=>{for(const input of get('list').querySelectorAll('input')){input.checked=e.target.checked;if(input.checked)selected.add(input.value);else selected.delete(input.value)}sync()};
 get('list').onchange=e=>{if(e.target.checked)selected.add(e.target.value);else selected.delete(e.target.value);sync()};
 get('destination').onchange=sync;
 get('back').onclick=()=>openSkillLibrary(characterId,false);
 get('apply').onclick=async()=>{
  if(!dm||panel.disabled)return;
  const next=structuredClone(state),destination=get('destination').value;
  panel.disabled=true;
  try{
   const count=moveSkillCategories(next,selected,destination);
   if(!count){toast('選取的技能都已在此分類。');return}
   if(await persist(next)){render();if(panel.isConnected)refresh();toast(`已將 ${count} 個技能移到「${destination}」。`)}
  }catch(err){toast(err.message)}finally{panel.disabled=false}
 };
 refresh();
}
