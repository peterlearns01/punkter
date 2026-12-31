import {getAll,getOne,put,remove,getMeta,setMeta,uid} from "./db.js";
import {Calculator} from "./calculator.js";
import {formatNumber,gradeForPercent,normalizeGradeTable,WHOLE_GRADES,TENDENCY_GRADES,percentFor} from "./grading.js";
import {renderResultTable,csvForList,rowMetrics} from "./table.js";
import {reconcilePointsByTaskId,removedScoredValues,studentNavigationAction} from "./list-data.js";
import {downloadBlob,exportBackup,importBackup,createBackup,listBackups,renameBackup,deleteBackup,restoreBackup,chooseBackupFile,registerBackupPassword,assertBackupPassword} from "./backup.js";

const $=s=>document.querySelector(s);
const calc=new Calculator();
let lists=[],grades=[],rosters=[],activeList=null,toastTimer,selectedEntryId=null;
let calculatorValuesAreNew=false;
let pendingTransferPoints=null;
const modal=$("#modal"),modalTitle=$("#modal-title"),modalBody=$("#modal-body"),modalActions=$("#modal-actions");
const THEME_KEY="punkter-theme";
function applyTheme(dark){
  document.documentElement.dataset.theme=dark?"dark":"light";
  const toggle=$("#dark-mode-toggle");
  if(toggle)toggle.checked=!!dark;
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content=dark?"#151b21":"#e8eaed";
}
applyTheme(localStorage.getItem(THEME_KEY)==="dark");

const escapeHTML=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2400);}
function showModal(title,body,actions=[]){
  modalTitle.textContent=title;modalBody.innerHTML=body;modalActions.innerHTML="";
  actions.forEach(a=>{const b=document.createElement("button");b.className=a.danger?"danger-button":a.primary?"primary-button":"secondary-button";b.textContent=a.label;b.addEventListener("click",a.onClick);modalActions.append(b);});
  modal.showModal();
}
function closeModal(){modal.close();}
function showModalError(message){let el=modalBody.querySelector(".modal-error");if(!el){el=document.createElement("p");el.className="modal-error";el.setAttribute("role","alert");modalBody.prepend(el);}el.textContent=message;}
$("#modal-close").addEventListener("click",closeModal);
modal.addEventListener("click",e=>{if(e.target===modal)closeModal();});
function setView(name){
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===`view-${name}`));
  $(".brand-header").classList.toggle("hidden",name==="calculator");
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
  if(name==="table")renderTable();
  if(name==="lists")renderLists();
}
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
const themeToggle=$("#dark-mode-toggle");
if(themeToggle)themeToggle.addEventListener("change",()=>{localStorage.setItem(THEME_KEY,themeToggle.checked?"dark":"light");applyTheme(themeToggle.checked);});

function getGradeTable(list=activeList){return list?.gradeTableId?grades.find(g=>g.id===list.gradeTableId)||null:null;}
function listMaxima(list){return [...list.tasks,...list.extras].map(t=>t.max);}
function regularMax(list){return list.tasks.reduce((s,t)=>s+Number(t.max||0),0);}
function persistList(){
  if(!activeList)return Promise.resolve();
  activeList.updatedAt=new Date().toISOString();
  const idx=lists.findIndex(l=>l.id===activeList.id);
  if(idx>=0)lists[idx]=activeList;
  return put("lists",activeList);
}
async function refreshData(){
  [lists,grades,rosters]=await Promise.all([getAll("lists"),getAll("grades"),getAll("rosters")]);
  const activeId=await getMeta("activeListId");
  activeList=lists.find(l=>l.id===activeId)||null;
  if(activeList){
    activeList.active=true;await put("lists",activeList);
    if(activeList.rosterId&&activeList.entries.length){
      selectedEntryId=activeList.entries[0].id;loadEntryIntoCalculator(activeList.entries[0]);
    }
  }
  updateAll();
}
function updateAll(){updateHeader();updateDisplay();renderTable();renderLists();refreshBackupUI?.();}
function updateHeader(){
  $("#table-settings-button").classList.toggle("hidden",!activeList);
}
function currentValueList(){
  if(!activeList)return null;
  return calc.getValues().map((v,i)=>({value:v,index:i,max:listMaxima(activeList)[i],extra:i>=activeList.tasks.length}));
}
function updateDisplay(){
  const studentSelector=$("#student-selector");
  const rosterMode=!!activeList?.rosterId;
  const selectedEntry=activeList?.entries?.find(e=>e.id===selectedEntryId)||null;
  studentSelector.classList.toggle("hidden",!rosterMode||!activeList?.entries?.length);
  $("#student-name").textContent=selectedEntry?.name||"";
  const selectedIndex=activeList?.entries?.findIndex(e=>e.id===selectedEntryId)??-1;
  $("#student-prev").disabled=selectedIndex<=0;
  const nextButton=$("#student-next");
  const atEnd=selectedIndex>=0&&selectedIndex===activeList.entries.length-1;
  nextButton.disabled=selectedIndex<0;
  nextButton.textContent=atEnd?"＋":"▶";
  nextButton.setAttribute("aria-label",atEnd?"Namen hinzufügen":"Nächster Schüler");
  nextButton.title=atEnd?"Namen zur aktiven Namensliste hinzufügen":"Nächster Schüler";
  const expr=$("#expression");expr.innerHTML="";
  const tokens=calc.getExpressionTokens(),pure=calc.isPureAddition();
  tokens.forEach(token=>{
    if(token.type==="op"){
      const span=document.createElement("span");span.className="operator-token";span.textContent=token.value==="*"?"×":token.value==="/"?"÷":token.value==="-"?"−":token.value;expr.append(span);
    }else{
      const wrap=document.createElement("span");wrap.className="operand";wrap.title="Antippen, um diesen Summanden zu ändern";
      const value=document.createElement("span");value.className="operand-value";
      const extra=!!activeList&&token.index>=activeList.tasks.length&&token.index<activeList.tasks.length+activeList.extras.length;
      const max=activeList?listMaxima(activeList)[token.index]:null;
      const over=activeList&&Number.isFinite(max)&&(token.value>max||token.value<0);
      if(over)value.classList.add("over");else if(extra)value.classList.add("extra");
      if(calc.selectedIndex===token.index)value.classList.add("selected-value");
      value.textContent=token.display!==null&&token.display!==undefined?token.display.replace(".",","):formatNumber(token.value);
      if(pure){const n=document.createElement("span");n.className="operand-index";n.textContent=String(token.index+1);wrap.append(n);}
      wrap.append(value);wrap.addEventListener("click",()=>{calc.selectOperand(token.index);updateDisplay();});expr.append(wrap);
    }
  });
  const result=calc.result;
  $("#display-main").textContent=Number.isFinite(result)?formatNumber(result):"Fehler";
  const gradeTable=getGradeTable();
  if(activeList){
    const blankRosterEntry=!!activeList.rosterId&&selectedEntry&&!entryHasPoints(selectedEntry)&&calc.getValues().length===0;
    const pct=blankRosterEntry?null:percentFor(result,regularMax(activeList));
    $("#display-percent").textContent=pct===null?"":`${formatNumber(pct)} %`;
    const grade=gradeTable&&pct!==null?(gradeForPercent(pct,gradeTable)||""):"";
    $("#display-grade").textContent=grade;
    $("#display-grade").className="display-grade"+(grade?` grade-badge grade-band-${Math.min(6,Math.max(1,Number(String(grade).match(/[1-6]/)?.[0]||6)))}`:"");
    $("#display-meta").textContent=`${formatNumber(regularMax(activeList))} reguläre Maximalpunkte${activeList.extras.length?` · ${activeList.extras.length} Zusatzaufgabe(n)`:""}`;
  }else{$("#display-percent").textContent="";$("#display-grade").textContent="";$("#display-grade").className="display-grade";$("#display-meta").textContent="";}
  const transfer=$("#transfer-button");
  transfer.classList.toggle("hidden",!activeList);
  const equals=$("#calculator-grid [data-key=\"equals\"]");
  equals.classList.toggle("hidden",!!activeList);
  transfer.disabled=!calc.canTransfer(activeList);
  transfer.title=!activeList?"Zuerst eine Korrekturliste öffnen":transfer.disabled?"Erforderliche Anzahl an Summanden eingeben":"Ergebnis in die Tabelle übernehmen";
  $("#calculator-hint").textContent=activeList
    ?(calc.operators.some(op=>op!=="+")?"Für die Übernahme müssen die Aufgaben addiert werden.":activeList.extras.length?`Übernahme: genau ${activeList.tasks.length} oder ${activeList.tasks.length+activeList.extras.length} Summanden.`:`Übernahme: genau ${activeList.tasks.length} Summanden.`)
    :"Mit Tastatur oder Tasten eingeben. C löscht die Rechnung.";
}
function handleCalcKey(key){
  if(key==="clear"){calc.clear();calculatorValuesAreNew=false;pendingTransferPoints=null;}
  else if(key==="backspace"){calc.backspace();calculatorValuesAreNew=calc.getValues().length>0;pendingTransferPoints=null;}
  else if(key==="equals")calc.equals();
  else if(key==="transfer"){transferResult();return;}
  else if(["+","-","*","/"].includes(key)){calc.chooseOperator(key);calculatorValuesAreNew=true;}
  else if(key==="."){calc.inputDecimal();calculatorValuesAreNew=true;}
  else if(key==="half"){calc.inputDecimal();calc.inputDigit("5");calculatorValuesAreNew=true;}
  else if(/^\d$/.test(key)){calc.inputDigit(key);calculatorValuesAreNew=true;}
  updateDisplay();
}
$("#calculator-grid").addEventListener("click",e=>{const b=e.target.closest("button[data-key]");if(b)handleCalcKey(b.dataset.key);});
document.addEventListener("keydown",e=>{
  if(modal.open)return;
  if(["INPUT","TEXTAREA","SELECT"].includes(document.activeElement?.tagName))return;
  if(/^\d$/.test(e.key)){e.preventDefault();handleCalcKey(e.key);}
  else if(e.key==="."||e.key===","){e.preventDefault();handleCalcKey(".");}
  else if(["+","-","*","/"].includes(e.key)){e.preventDefault();handleCalcKey(e.key);}
  else if(e.key==="Enter"||e.key==="="){e.preventDefault();handleCalcKey("equals");}
  else if(e.key==="Backspace"){e.preventDefault();handleCalcKey("backspace");}
  else if(e.key==="Escape"||e.key==="Delete"){e.preventDefault();handleCalcKey("clear");}
});
async function transferResult(){
  if(!activeList||!calc.canTransfer(activeList))return;
  const vals=calc.getValues(),totalTasks=activeList.tasks.length+activeList.extras.length;
  const points=Array.from({length:totalTasks},(_,i)=>Number(vals[i]??0));
  if(activeList.rosterId){
    const row=activeList.entries.find(e=>e.id===selectedEntryId);
    if(!row){toast("Bitte zuerst einen Schüler auswählen.");return;}
    row.points=points;row.scoredAt=new Date().toISOString();
    await persistList();calculatorValuesAreNew=false;pendingTransferPoints=null;
    const index=activeList.entries.findIndex(e=>e.id===row.id);
    const next=activeList.entries[index+1];
    if(next){selectedEntryId=next.id;loadEntryIntoCalculator(next);}
    else{calc.clear();calculatorValuesAreNew=false;}
    updateAll();toast("Punkte für "+row.name+" übernommen.");
  }else{
    activeList.entries.push({id:uid(),name:"",points,createdAt:new Date().toISOString()});
    await persistList();calc.markTransferred();updateAll();toast("Punkte in die Tabelle übernommen.");
  }
  setView("calculator");
}
function entryHasPoints(entry){return !!entry&&(entry.points||[]).some(v=>v!==null&&v!==undefined&&v!=="");}
function loadEntryIntoCalculator(entry){
  calc.clear();calculatorValuesAreNew=false;pendingTransferPoints=null;
  if(!entryHasPoints(entry))return;
  const count=activeList.tasks.length+activeList.extras.length;
  const points=Array.from({length:count},(_,i)=>Number(entry.points?.[i]??0));
  calc.values=points.slice(0,-1);
  calc.operators=Array.from({length:Math.max(0,points.length-1)},()=>"+");
  calc.current=String(points.at(-1)??0);calc.hasInput=points.length>0;
  calc.finished=false;calc.justTransferred=false;
}
async function navigateStudent(direction){
  if(!activeList?.rosterId||!activeList.entries.length)return;
  const currentIndex=activeList.entries.findIndex(e=>e.id===selectedEntryId);
  const targetIndex=currentIndex+direction;
  if(direction>0&&currentIndex===activeList.entries.length-1){openAddRosterName();return;}
  if(targetIndex<0||targetIndex>=activeList.entries.length)return;
  const target=activeList.entries[targetIndex];
  const navigationAction=studentNavigationAction({targetHasPoints:entryHasPoints(target),hasFreshInput:calculatorValuesAreNew,canTransfer:calc.canTransfer(activeList)});
  if(navigationAction==="load"){
    selectedEntryId=target.id;
    loadEntryIntoCalculator(target);
  }else if(navigationAction==="carry"){
    // Eine frische Eingabe darf über beliebig viele aufeinanderfolgende leere
    // Schüler weitergetragen werden. Erst das Laden gespeicherter Punkte beendet sie.
    if(calculatorValuesAreNew && calc.canTransfer(activeList)){
      const count=activeList.tasks.length+activeList.extras.length;
      const points=Array.from({length:count},(_,i)=>Number(calc.getValues()[i]??0));
      pendingTransferPoints=points;
      target.points=[...points];
      target.scoredAt=new Date().toISOString();
      await persistList();
      selectedEntryId=target.id;
      // Rechnerinhalt und Übertragungsstatus absichtlich erhalten.
    }else{
      selectedEntryId=target.id;
      calc.clear();calculatorValuesAreNew=false;pendingTransferPoints=null;
    }
  }
  updateAll();
}
$("#student-prev").addEventListener("click",()=>navigateStudent(-1));
$("#student-next").addEventListener("click",()=>navigateStudent(1));

function renderTable(){
  const hasList=!!activeList;
  $("#table-empty").classList.toggle("hidden",hasList);
  $("#table-content").classList.toggle("hidden",!hasList);
  if(!hasList){$("#table-title").textContent="Keine aktive Liste";$("#table-subtitle").textContent="Erstelle oder öffne eine Korrekturliste.";return;}
  $("#table-title").textContent=activeList.name;
  $("#table-subtitle").textContent=`${activeList.tasks.length} reguläre Aufgaben · ${activeList.extras.length} Zusatzaufgaben`;
  $("#table-count").textContent=`${activeList.entries.length} Einträge`;
  $("#add-table-name-button").classList.toggle("hidden",!activeList.rosterId);
  $("#add-table-name-button").onclick=()=>{if(activeList.rosterId)openAddRosterName();};
  renderResultTable($("#result-table-wrap"),activeList,getGradeTable(),async(id,patch)=>{
    const row=activeList.entries.find(x=>x.id===id);if(!row)return;
    if(Object.hasOwn(patch,"name"))row.name=patch.name;
    if(Object.hasOwn(patch,"pointIndex"))row.points[patch.pointIndex]=patch.pointValue;
    await persistList();renderTable();updateDisplay();
  });
}
function renderLists(){
  const root=$("#lists-container");root.innerHTML="";
  if(!lists.length){root.innerHTML='<div class="empty-list-note">Noch keine Korrekturlisten vorhanden.</div>';return;}
  const sorted=[...lists].sort((a,b)=>Number(b.id===activeList?.id)-Number(a.id===activeList?.id)||String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")));
  sorted.forEach(list=>{
    const card=document.createElement("article");card.className="list-card"+(list.id===activeList?.id?" active-list":"");
    const head=document.createElement("div");head.className="list-card-title";
    const name=document.createElement("span");name.textContent=list.name;head.append(name);
    if(list.id===activeList?.id){const badge=document.createElement("span");badge.className="badge active";badge.textContent="Aktiv";head.append(badge);}
    else{const badge=document.createElement("span");badge.className="badge";badge.textContent="Geschlossen";head.append(badge);}
    const meta=document.createElement("div");meta.className="list-card-meta";meta.textContent=`${list.tasks.length} reguläre Aufgaben · ${list.extras.length} Zusatzaufgaben · ${list.entries.length} Einträge`;
    const actions=document.createElement("div");actions.className="list-card-actions";
    const addAction=(label,fn,cls="secondary-button")=>{const b=document.createElement("button");b.className=cls;b.textContent=label;b.addEventListener("click",fn);actions.append(b);};
    if(list.id===activeList?.id){
      addAction("Einstellungen",()=>openListEditor(list.id));
      addAction("Schließen",()=>closeActiveList());
    }else{
      addAction("Öffnen",()=>openList(list.id),"primary-button");
      addAction("Einstellungen",()=>openListEditor(list.id));
      addAction("Löschen",()=>deleteList(list.id),"danger-button");
    }
    card.append(head,meta,actions);root.append(card);
  });
}
async function openList(id){
  if(activeList){activeList.active=false;await put("lists",activeList);}
  activeList=lists.find(l=>l.id===id)||null;
  if(!activeList)return;
  activeList.active=true;activeList.updatedAt=new Date().toISOString();
  await put("lists",activeList);await setMeta("activeListId",activeList.id);
  calc.clear();selectedEntryId=activeList.rosterId?(activeList.entries[0]?.id||null):null;
  if(selectedEntryId)loadEntryIntoCalculator(activeList.entries[0]);
  await reloadLists();updateAll();setView("calculator");toast("Korrekturliste geöffnet.");
}
async function closeActiveList(){
  if(!activeList)return;
  activeList.active=false;await put("lists",activeList);await setMeta("activeListId",null);
  activeList=null;selectedEntryId=null;calc.clear();await reloadLists();updateAll();setView("lists");toast("Korrekturliste geschlossen.");
}
async function reloadLists(){
  [lists,grades,rosters]=await Promise.all([getAll("lists"),getAll("grades"),getAll("rosters")]);
  if(activeList){activeList=lists.find(l=>l.id===activeList.id)||null;}
}
async function deleteList(id){
  const list=lists.find(l=>l.id===id);if(!list)return;
  showModal("Korrekturliste löschen",`<p>„${escapeHTML(list.name)}“ und alle darin gespeicherten Ergebnisse werden endgültig gelöscht.</p>`,[
    {label:"Abbrechen",onClick:closeModal},{label:"Endgültig löschen",danger:true,onClick:async()=>{await remove("lists",id);if(activeList?.id===id){activeList=null;await setMeta("activeListId",null);calc.clear();}await reloadLists();closeModal();updateAll();toast("Liste gelöscht.");}}
  ]);
}

function taskRowHTML(task,index,kind){
  const fieldId=`task-max-${kind}-${escapeHTML(task.id)}`;
  const label=`${kind==="regular"?"Aufgabe":"Zusatzaufgabe"} ${index+1}`;
  return `<div class="task-editor-row" data-kind="${kind}" data-id="${escapeHTML(task.id)}"><label class="task-label" for="${fieldId}">${label}</label><input id="${fieldId}" name="${fieldId}" type="number" min="0.01" step="0.01" class="task-max" value="${escapeHTML(task.max)}" aria-label="${label} Maximalpunkte"><button type="button" class="remove-task" title="Aufgabe entfernen" aria-label="Aufgabe entfernen">×</button></div>`;
}
function openListEditor(id=null){
  const original=id?(activeList?.id===id?activeList:lists.find(l=>l.id===id)):null;
  const isNew=!original;
  const list=original?structuredClone(original):{
    id:uid(),name:"Neue Korrekturliste",
    tasks:Array.from({length:4},(_,i)=>({id:uid(),max:10})),extras:[],gradeTableId:"",rosterId:"",
    entries:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()
  };
  const originalSnapshot=structuredClone(list);
  const gradeOptions=[{id:"",name:"Keine Notentabelle"},...grades];
  const rosterOptions=[{id:"",name:"Keine Namensliste"},...rosters];
  const body=`
    <div class="form-field"><label for="list-name">Bezeichnung der Liste</label><input id="list-name" maxlength="90" value="${escapeHTML(list.name)}"></div>
    <div class="section-label">Reguläre Aufgaben</div>
    <div id="regular-task-rows">${list.tasks.map((t,i)=>taskRowHTML(t,i,"regular")).join("")}</div>
    <button type="button" class="inline-add" id="add-regular">＋ Reguläre Aufgabe hinzufügen</button>
    <div class="section-label">Zusatzaufgaben</div>
    <div id="extra-task-rows">${list.extras.map((t,i)=>taskRowHTML(t,i,"extra")).join("")}</div>
    <button type="button" class="inline-add" id="add-extra">＋ Zusatzaufgabe hinzufügen</button>
    <div class="form-field" style="margin-top:18px"><label for="list-roster">Namensliste (optional)</label><select id="list-roster" ${!isNew?"disabled":""}>${rosterOptions.map(r=>`<option value="${escapeHTML(r.id)}" ${r.id===(list.rosterId||"")?"selected":""}>${escapeHTML(r.name)}</option>`).join("")}</select>${!isNew?'<p class="muted-small">Die Zuordnung wird beim Anlegen festgelegt und kann später nicht mehr geändert werden.</p>':'<p class="muted-small">Die Namensliste muss beim Anlegen ausgewählt werden.</p>'}</div>
    <div class="form-field"><label for="list-grade">Notentabelle</label><select id="list-grade">${gradeOptions.map(g=>`<option value="${escapeHTML(g.id)}" ${g.id===list.gradeTableId?"selected":""}>${escapeHTML(g.name)}</option>`).join("")}</select></div>
    <div class="summary-panel" id="list-summary"></div>
    ${!isNew?'<p class="muted-small">Änderungen werden auf alle vorhandenen Einträge angewendet. Punkte zu entfernten Aufgaben werden nur nach Bestätigung verworfen.</p>':""}`;
  showModal(isNew?"Neue Korrekturliste":"Listeneinstellungen",body,[
    {label:"Abbrechen",onClick:closeModal},
    {label:isNew?"Erstellen":"Änderungen speichern",primary:true,onClick:()=>saveListEditor(list,isNew,originalSnapshot)}
  ]);
  const regularRoot=$("#regular-task-rows"),extraRoot=$("#extra-task-rows");
  function renumber(root,kind){[...root.children].forEach((row,i)=>row.querySelector(".task-label").textContent=`${kind==="regular"?"Aufgabe":"Zusatzaufgabe"} ${i+1}`);updateSummary();}
  function addRow(root,kind){const arr=kind==="regular"?list.tasks:list.extras;arr.push({id:uid(),max:10});root.insertAdjacentHTML("beforeend",taskRowHTML(arr.at(-1),arr.length-1,kind));updateSummary();}
  $("#add-regular").addEventListener("click",()=>addRow(regularRoot,"regular"));
  $("#add-extra").addEventListener("click",()=>addRow(extraRoot,"extra"));
  [regularRoot,extraRoot].forEach(root=>root.addEventListener("click",e=>{
    const btn=e.target.closest(".remove-task");if(!btn)return;
    const row=btn.closest(".task-editor-row");
    if(root===regularRoot&&root.children.length<=1){toast("Mindestens eine reguläre Aufgabe ist erforderlich.");return;}
    row.remove();renumber(root,root===regularRoot?"regular":"extra");
  }));
  [regularRoot,extraRoot].forEach(root=>root.addEventListener("input",updateSummary));
  function updateSummary(){
    const read=root=>[...root.querySelectorAll(".task-editor-row")].reduce((s,r)=>s+(Number(r.querySelector(".task-max").value)||0),0);
    $("#list-summary").innerHTML=`<div class="summary-line"><span>Reguläre Maximalpunkte</span><strong>${formatNumber(read(regularRoot))}</strong></div><div class="summary-line"><span>Zusätzliche Maximalpunkte</span><strong>${formatNumber(read(extraRoot))}</strong></div><div class="summary-line"><span>Aufgaben insgesamt</span><strong>${regularRoot.children.length+extraRoot.children.length}</strong></div>`;
  }
  updateSummary();
}
async function saveListEditor(oldList,isNew,originalSnapshot=oldList){
  const name=$("#list-name").value.trim();if(!name){toast("Bitte eine Bezeichnung eingeben.");return;}
  const readRows=root=>[...root.querySelectorAll(".task-editor-row")].map(r=>({id:r.dataset.id,max:Number(r.querySelector(".task-max").value)}));
  const tasks=readRows($("#regular-task-rows")),extras=readRows($("#extra-task-rows"));
  if(!tasks.length){toast("Mindestens eine reguläre Aufgabe ist erforderlich.");return;}
  if([...tasks,...extras].some(t=>!Number.isFinite(t.max)||t.max<=0)){toast("Alle Maximalpunktzahlen müssen größer als 0 sein.");return;}
  // Immer gegen den unveränderten Ausgangsstand abgleichen. Die Arbeitskopie
  // wird beim Hinzufügen/Entfernen von Aufgaben bereits im Dialog verändert.
  const oldAll=[...originalSnapshot.tasks,...originalSnapshot.extras],newAll=[...tasks,...extras];
  const newIds=new Set(newAll.map(t=>t.id));
  const removed=oldAll.filter(t=>!newIds.has(t.id));
  const lostValues=removedScoredValues(originalSnapshot.entries,oldAll,newAll);
  if(lostValues.length){
    const affected=[...new Set(lostValues.map(x=>x.entryId))];
    if(!confirm(`Achtung: Beim Entfernen von ${removed.length} Aufgabe(n) gehen ${lostValues.length} gespeicherte Punktewerte aus ${affected.length} Einträgen verloren.

Betroffen sind: ${removed.map(t=>{const i=oldAll.findIndex(x=>x.id===t.id);return i<originalSnapshot.tasks.length?`Aufgabe ${i+1}`:`Zusatzaufgabe ${i-originalSnapshot.tasks.length+1}`;}).join(", ")}.

Möchtest du diese Daten wirklich löschen?`))return;
  }
  let entries=reconcilePointsByTaskId(originalSnapshot.entries,oldAll,newAll);
  const rosterId=isNew?$("#list-roster").value:(originalSnapshot.rosterId||"");
  if(rosterId && isNew){
    const roster=rosters.find(r=>r.id===rosterId);
    if(!roster){toast("Namensliste nicht gefunden.");return;}
    const oldByPerson=new Map(entries.filter(e=>e.rosterPersonId).map(e=>[e.rosterPersonId,e]));
    const oldByName=new Map();
    entries.filter(e=>!e.rosterPersonId).forEach(e=>{const key=String(e.name||"").trim().toLocaleLowerCase("de");const bucket=oldByName.get(key)||[];bucket.push(e);oldByName.set(key,bucket);});
    const used=new Set();
    const rosterEntries=roster.names.map(person=>{
      let match=oldByPerson.get(person.id);
      if(!match){const bucket=oldByName.get(String(person.name||"").trim().toLocaleLowerCase("de"));match=bucket?.shift();}
      if(match){used.add(match.id);return {...match,rosterPersonId:person.id,name:person.name};}
      return {id:uid(),rosterPersonId:person.id,name:person.name,points:newAll.map(()=>null)};
    });
    const retained=entries.filter(e=>!used.has(e.id)&&entryHasPoints(e));
    if(retained.length&&!confirm(`${retained.length} bisherige(n) Eintrag/Einträge können der neuen Namensliste nicht zugeordnet werden. Sie bleiben als zusätzliche Einträge erhalten. Fortfahren?`))return;
    entries=[...rosterEntries,...retained];
  }
  const updated={...oldList,name,tasks,extras,gradeTableId:$("#list-grade").value,rosterId,entries,updatedAt:new Date().toISOString()};
  await put("lists",updated);
  if(isNew){lists.push(updated);closeModal();await openList(updated.id);}else{
    if(activeList?.id===updated.id){
      activeList=updated;
      if(!updated.entries.some(e=>e.id===selectedEntryId))selectedEntryId=updated.rosterId?(updated.entries[0]?.id||null):null;
    }
    await reloadLists();updateAll();closeModal();toast("Listeneinstellungen gespeichert.");
  }
}
$("#new-list-button").addEventListener("click",()=>openListEditor());
$("#empty-create-list").addEventListener("click",()=>openListEditor());
$("#table-settings-button").addEventListener("click",()=>activeList&&openListEditor(activeList.id));

function openHelp(){
  const html=`<div class="help-content">
    <h3>1. Korrekturliste anlegen</h3><p>Öffne <strong>Einstellungen</strong> und wähle <strong>＋ Neu</strong>. Vergib einen Namen, lege die regulären Aufgaben und ihre Maximalpunkte fest. Zusatzaufgaben können ergänzt werden; sie zählen zur Gesamtpunktzahl, aber nicht zum Prozentnenner. Optional kannst du eine Notentabelle und eine Namensliste zuordnen.</p>
    <h3>2. Punkte erfassen</h3><p>Im Rechner gibst du die Punkte der Aufgaben mit den Zahlentasten ein und verbindest sie mit <strong>+</strong>. Die Aufgabennummern erscheinen über den Summanden. Mit <strong>C</strong> löschst du die Rechnung, mit der Rücktaste die letzte Eingabe. Einen Summanden kannst du antippen, um ihn zu bearbeiten.</p>
    <h3>3. Ergebnisse übertragen</h3><p>Bei einer aktiven Korrekturliste erscheint rechts unten der Übertragen-Pfeil. Übertragen wird nur, wenn die erforderliche Anzahl an Summanden eingegeben wurde und die Rechnung ausschließlich aus Additionen besteht. Das Ergebnis wird in die ausgewählte Tabellenzeile geschrieben.</p>
    <h3>4. Mit Namenslisten korrigieren</h3><p>Entscheide beim Anlegen der Korrekturliste, ob du eine Namensliste verwenden möchtest. Diese Zuordnung kann später nicht mehr geändert werden, damit keine bereits erfassten Punkte verloren gehen. Ohne Namensliste kannst du Namen frei in der Ergebnistabelle bearbeiten. Mit Namensliste kannst du die Namen bearbeiten und am Ende der Rechner-Namensliste weitere Personen hinzufügen.</p><p>Mit den Pfeilen wechselst du zwischen Personen. Eine neu eingegebene Punkte-Rechnung wird auf beliebig viele aufeinanderfolgende leere Personen übertragen. Sobald eine Person mit gespeicherten Punkten erreicht wird, werden deren eigene Punkte geladen. Diese geladenen Punkte werden beim nächsten Wechsel auf eine leere Person nicht weiterkopiert; dort beginnt der Rechner wieder bei 0.</p>
    <p>Am Ende der Namensliste kannst du über <strong>＋</strong> eine weitere Person hinzufügen. In der Ergebnistabelle lassen sich Namen und Punkte ebenfalls direkt bearbeiten.</p>
    <h3>5. Ergebnisse und Noten</h3><p>In <strong>Ergebnisse</strong> siehst du alle Einträge, Gesamtpunkte, Prozentwerte und – falls ausgewählt – Noten. Nicht bewertete Zeilen werden bei den Statistiken nicht berücksichtigt. Aufgabenpunkte und Namen lassen sich direkt in der Tabelle ändern.</p>
    <h3>6. Namenslisten und Notentabellen verwalten</h3><p>Unter <strong>Einstellungen</strong> kannst du mehrere Namenslisten und Notentabellen anlegen, bearbeiten und wiederverwenden. Namen werden zeilenweise eingetragen. Geeignet sind zum Beispiel „Nachname, Vorname“ oder Initialen.</p>
    <h3>7. Datensicherung und Passwortschutz</h3><p>Lege direkt hier ein lokales Backup an. Diese lokalen Sicherungen bleiben auf diesem Gerät und benötigen kein Passwort. Über „Daten exportieren“ erstellst du eine Sicherungsdatei für OneDrive, iCloud oder den Gerätewechsel. Jede exportierte JSON-Sicherungsdatei wird mit deinem Backup-Passwort verschlüsselt. Verwende für alle Sicherungsdateien dasselbe Passwort.</p><p>Beim ersten Export legst du das Passwort fest und bestätigst es. Bei weiteren Exporten und beim Import gibst du es erneut ein. Das Passwort wird weder in der App noch in der Datei gespeichert. Ohne das richtige Passwort ist eine Wiederherstellung nicht möglich. Wenn du es vergisst, können die exportierten Dateien nicht entschlüsselt werden.</p><p>Vor einem Import oder einer Wiederherstellung wird der aktuelle Datenbestand automatisch lokal gesichert. Der Import ersetzt anschließend den gesamten Datenbestand. Lokale Backups lassen sich wiederherstellen, umbenennen und löschen.</p>
    <h3>8. Darstellung</h3><p>Der Dunkelmodus lässt sich unter Einstellungen ein- und ausschalten.</p>
    <p class="help-version">Punkter• · Version 0.8.2</p>
  </div>`;
  showModal("Hilfe – Punkter•",html,[{label:"Schließen",primary:true,onClick:closeModal}]);
}
$("#help-button").addEventListener("click",openHelp);
function openAddRosterName(){
  const roster=rosters.find(r=>r.id===activeList?.rosterId);
  if(!roster)return;
  showModal("Namen hinzufügen",`<div class="form-field"><label for="new-roster-person">Name</label><input id="new-roster-person" placeholder="z. B. Nachname, Vorname oder Initialen" maxlength="120"></div>`,[
    {label:"Abbrechen",onClick:closeModal},
    {label:"Hinzufügen",primary:true,onClick:async()=>{
      const name=$("#new-roster-person").value.trim();if(!name){toast("Bitte einen Namen eingeben.");return;}
      const person={id:uid(),name};roster.names.push(person);await put("rosters",roster);
      const entry={id:uid(),rosterPersonId:person.id,name,points:[...activeList.tasks,...activeList.extras].map(()=>null)};
      activeList.entries.push(entry);await persistList();selectedEntryId=entry.id;calc.clear();
      await reloadLists();updateAll();closeModal();toast("Name hinzugefügt.");
    }}
  ]);
}

function openRosterManager(){
  if(modal.open)closeModal();
  const html=`<div class="button-row" style="margin-bottom:12px"><button class="primary-button" id="new-roster">＋ Neue Namensliste</button></div><div id="roster-list">${rosters.length?rosters.map(r=>`<div class="list-card" style="margin-bottom:8px"><div class="list-card-title">${escapeHTML(r.name)}</div><div class="list-card-meta">${r.names.length} Namen</div><div class="list-card-actions"><button class="secondary-button edit-roster" data-id="${r.id}">Bearbeiten</button><button class="danger-button delete-roster" data-id="${r.id}">Löschen</button></div></div>`).join(""):'<div class="empty-list-note">Noch keine Namenslisten gespeichert.</div>'}</div>`;
  showModal("Namenslisten verwalten",html,[{label:"Schließen",primary:true,onClick:closeModal}]);
  $("#new-roster").addEventListener("click",()=>openRosterEditor());
  $("#roster-list").addEventListener("click",e=>{
    const edit=e.target.closest(".edit-roster"),del=e.target.closest(".delete-roster");
    if(edit)openRosterEditor(edit.dataset.id);
    if(del){
      const id=del.dataset.id,used=lists.some(l=>l.rosterId===id);
      if(!confirm(used?"Diese Namensliste wird in Korrekturlisten verwendet. Sie wirklich löschen? Bereits übernommene Namen und Punkte bleiben dort erhalten.":"Namensliste wirklich löschen?"))return;
      rosters=rosters.filter(r=>r.id!==id);remove("rosters",id).then(async()=>{for(const list of lists.filter(l=>l.rosterId===id)){list.rosterId="";await put("lists",list);}if(activeList?.rosterId===id){activeList.rosterId="";selectedEntryId=null;}await reloadLists();updateAll();openRosterManager();toast("Namensliste gelöscht.");});
    }
  });
}
function openRosterEditor(id=null){
  if(modal.open)closeModal();
  const original=id?rosters.find(r=>r.id===id):null;
  const roster=original?structuredClone(original):{id:uid(),name:"Neue Namensliste",names:[]};
  const body=`<div class="form-field"><label for="roster-name">Bezeichnung</label><input id="roster-name" maxlength="80" value="${escapeHTML(roster.name)}"></div><div class="form-field"><label for="roster-names">Namen (je eine Person pro Zeile)</label><textarea id="roster-names" rows="12" placeholder="z. B. Nachname, Vorname oder Initialen">${escapeHTML(roster.names.map(x=>x.name).join("\n"))}</textarea></div><p class="muted-small">Die Reihenfolge entspricht der Reihenfolge in der Liste. Doppelte Namen sind möglich.</p>`;
  showModal(original?"Namensliste bearbeiten":"Neue Namensliste",body,[{label:"Abbrechen",onClick:()=>openRosterManager()},{label:"Speichern",primary:true,onClick:async()=>{
    const name=$("#roster-name").value.trim(),lines=$("#roster-names").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(!name){toast("Bitte eine Bezeichnung eingeben.");return;}
    if(!lines.length){toast("Bitte mindestens einen Namen eingeben.");return;}
    const oldByName=new Map();
    (roster.names||[]).forEach(x=>{const k=x.name;const a=oldByName.get(k)||[];a.push(x.id);oldByName.set(k,a);});
    const names=lines.map(n=>({id:(oldByName.get(n)?.shift())||uid(),name:n}));
    const updated={...roster,name,names};
    await put("rosters",updated);rosters=await getAll("rosters");
    for(const list of lists.filter(l=>l.rosterId===updated.id)){
      const old=new Map((list.entries||[]).filter(e=>e.rosterPersonId).map(e=>[e.rosterPersonId,e]));
      const current=names.map(person=>old.has(person.id)?({...old.get(person.id),name:person.name}):({id:uid(),rosterPersonId:person.id,name:person.name,points:[...list.tasks,...list.extras].map(()=>null)}));
      const retained=(list.entries||[]).filter(e=>e.rosterPersonId&&!names.some(person=>person.id===e.rosterPersonId)&&entryHasPoints(e));
      list.entries=[...current,...retained];
      await put("lists",list);
      if(activeList?.id===list.id)activeList=list;
    }
    await reloadLists();updateAll();openRosterManager();toast("Namensliste gespeichert.");
  }}]);
}
$("#manage-rosters-button").addEventListener("click",openRosterManager);

function openGradeManager(){
  if(modal.open)closeModal();
  const html=`<div class="button-row" style="margin-bottom:12px"><button class="primary-button" id="new-grade-table">＋ Neue Notentabelle</button></div><div id="grade-list">${grades.length?grades.map(g=>`<div class="list-card" style="margin-bottom:8px"><div class="list-card-title">${escapeHTML(g.name)} <span class="badge">${g.scale==="tendency"?"Mit Tendenzen":"Ganze Noten"}</span></div><div class="list-card-meta">${g.rows.length} Prozentgrenzen</div><div class="list-card-actions"><button class="secondary-button edit-grade" data-id="${g.id}">Bearbeiten</button><button class="danger-button delete-grade" data-id="${g.id}">Löschen</button></div></div>`).join(""):'<div class="empty-list-note">Noch keine Notentabellen gespeichert.</div>'}</div>`;
  showModal("Notentabellen verwalten",html,[{label:"Schließen",primary:true,onClick:closeModal}]);
  $("#new-grade-table").addEventListener("click",()=>openGradeEditor());
  $("#grade-list").addEventListener("click",e=>{
    const edit=e.target.closest(".edit-grade"),del=e.target.closest(".delete-grade");
    if(edit)openGradeEditor(edit.dataset.id);
    if(del){const id=del.dataset.id;const g=grades.find(x=>x.id===id);if(confirm(`Notentabelle „${g.name}“ löschen? Zugeordnete Listen erhalten dann keine Notentabelle mehr.`)){grades=grades.filter(x=>x.id!==id);remove("grades",id).then(()=>{lists.forEach(l=>{if(l.gradeTableId===id){l.gradeTableId="";put("lists",l);}});if(activeList?.gradeTableId===id)activeList.gradeTableId="";updateAll();openGradeManager();});}}
  });
}
function tendencyTemplateRows(){
  return [
    [100,"1+"],[96,"1"],[92,"1−"],
    [87,"2+"],[82,"2"],[77,"2−"],
    [72,"3+"],[67,"3"],[62,"3−"],
    [57,"4+"],[52,"4"],[47,"4−"],
    [38,"5+"],[29,"5"],[20,"5−"],
    [10,"6+"],[0,"6"]
  ].map(([percent,grade])=>({percent:String(percent),grade}));
}
function openGradeEditor(id=null){
  if(modal.open)closeModal();
  const original=id?grades.find(g=>g.id===id):null;
  const table=original?structuredClone(original):{id:uid(),name:"Neue Notentabelle",scale:"whole",rows:[{percent:"92",grade:"1"},{percent:"81",grade:"2"},{percent:"67",grade:"3"},{percent:"50",grade:"4"},{percent:"25",grade:"5"},{percent:"0",grade:"6"}]};
  const body=`<div class="form-field"><label for="grade-name">Name der Notentabelle</label><input id="grade-name" value="${escapeHTML(table.name)}" maxlength="70"></div>
    <div class="form-field"><label for="grade-scale">Notensystem</label><select id="grade-scale"><option value="whole" ${table.scale==="whole"?"selected":""}>Ganze Noten (1–6)</option><option value="tendency" ${table.scale==="tendency"?"selected":""}>Noten mit Tendenzen</option></select></div>
    <p class="muted-small">Die Prozentgrenzen werden nach Bestätigung der Eingabe absteigend sortiert. Die zugehörige Note bleibt mit ihrem Prozentwert verbunden. Alle Vorschlagswerte sind änderbar.</p>
    <div class="grade-row" style="font-size:11px;color:#7b858c;font-weight:800"><span>Ab Prozent</span><span>Note</span><span></span></div>
    <div id="grade-rows"></div><button class="inline-add" id="add-grade-row" type="button">＋ Grenze hinzufügen</button>
    <p class="muted-small">Eine Grenze bei 0 % ist erforderlich. Jede Prozentgrenze darf nur einmal vorkommen.</p>`;
  showModal(original?"Notentabelle bearbeiten":"Neue Notentabelle",body,[
    {label:"Zurück",onClick:()=>openGradeManager()},
    {label:"Speichern",primary:true,onClick:()=>saveGradeEditor(table)}
  ]);
  const root=$("#grade-rows");
  const gradesFor=()=>$("#grade-scale").value==="tendency"?TENDENCY_GRADES:WHOLE_GRADES;
  const rowHTML=(r={percent:"",grade:gradesFor()[0]})=>{const rowId=uid();return `<div class="grade-row" data-row><input id="grade-percent-${rowId}" name="grade-percent-${rowId}" class="grade-percent" type="number" min="0" max="100" step="0.1" value="${escapeHTML(r.percent)}" aria-label="Prozentgrenze"><select id="grade-value-${rowId}" name="grade-value-${rowId}" class="grade-value" aria-label="Note">${gradesFor().map(g=>`<option value="${g}" ${g===r.grade?"selected":""}>${g}</option>`).join("")}</select><button type="button" class="remove-grade" aria-label="Grenze entfernen">×</button></div>`;};
  function renderRows(rows){root.innerHTML=rows.map(rowHTML).join("");}
  function sortRowsAndFocus(row){
    const rows=[...root.querySelectorAll(".grade-row[data-row]")];
    rows.sort((a,b)=>Number(b.querySelector(".grade-percent").value)-Number(a.querySelector(".grade-percent").value));
    rows.forEach(r=>root.append(r));
    row?.querySelector(".grade-value")?.focus();
  }
  function readRows(){return [...root.querySelectorAll(".grade-row[data-row]")].map(r=>({percent:r.querySelector(".grade-percent").value,grade:r.querySelector(".grade-value").value}));}
  let initialRows=table.scale==="tendency"?(original?table.rows:tendencyTemplateRows()):table.rows;
  // Existing tendency tables are normalized to the complete available choice set without changing their saved thresholds.
  renderRows(initialRows);
  root.addEventListener("keydown",e=>{
    if(!e.target.classList.contains("grade-percent")||e.key!=="Enter")return;
    e.preventDefault();
    const input=e.target,raw=input.value.trim(),value=Number(raw);
    if(raw===""||!Number.isFinite(value)||value<0||value>100){toast("Bitte einen Prozentwert zwischen 0 und 100 eingeben.");input.focus();return;}
    const duplicate=[...root.querySelectorAll(".grade-percent")].some(other=>other!==input&&other.value!==""&&Number(other.value)===value);
    if(duplicate){toast("Diese Prozentgrenze ist bereits vorhanden.");input.focus();return;}
    input.value=String(value);
    sortRowsAndFocus(input.closest(".grade-row"));
  });
  root.addEventListener("click",e=>{if(e.target.closest(".remove-grade"))e.target.closest(".grade-row").remove();});
  $("#add-grade-row").addEventListener("click",()=>{
    root.insertAdjacentHTML("beforeend",rowHTML({percent:"",grade:gradesFor()[Math.min(2,gradesFor().length-1)]}));
    const added=root.lastElementChild;added.querySelector(".grade-percent").focus();
  });
  $("#grade-scale").addEventListener("change",()=>{
    const scale=$("#grade-scale").value;
    if(scale==="tendency"){
      const existing=readRows();
      const useTemplate=!original||table.scale!=="tendency";
      renderRows(useTemplate?tendencyTemplateRows():existing.map(r=>({...r,grade:TENDENCY_GRADES.includes(r.grade)?r.grade:TENDENCY_GRADES[0]})));
    }else{
      const existing=readRows();
      renderRows(existing.map(r=>({...r,grade:WHOLE_GRADES.includes(r.grade)?r.grade:WHOLE_GRADES[Math.max(0,Math.min(5,Math.floor((TENDENCY_GRADES.indexOf(r.grade)||0)/3)))]})));
    }
  });
}
async function saveGradeEditor(old){
  const name=$("#grade-name").value.trim(),scale=$("#grade-scale").value;
  const rows=[...$("#grade-rows").querySelectorAll(".grade-row")].map(r=>({percent:r.querySelector(".grade-percent").value.trim(),grade:r.querySelector(".grade-value").value}));
  if(!name){toast("Bitte einen Namen eingeben.");return;}
  if(!rows.length||rows.some(r=>r.percent===""||!Number.isFinite(Number(r.percent))||Number(r.percent)<0||Number(r.percent)>100)){toast("Bitte gültige Prozentgrenzen zwischen 0 und 100 eingeben.");return;}
  const values=rows.map(r=>Number(r.percent));if(new Set(values).size!==values.length){toast("Jede Prozentgrenze darf nur einmal vorkommen.");return;}
  if(!values.includes(0)){toast("Eine Grenze bei 0 % ist erforderlich.");return;}
  const valid=scale==="tendency"?TENDENCY_GRADES:WHOLE_GRADES;
  const updated=normalizeGradeTable({...old,name,scale,rows:rows.map(r=>({percent:String(Number(r.percent)),grade:valid.includes(r.grade)?r.grade:valid[0]}))});
  await put("grades",updated);await reloadLists();updateAll();openGradeManager();toast("Notentabelle gespeichert.");
}
$("#manage-grades-button").addEventListener("click",openGradeManager);
$("#export-current-button").addEventListener("click",()=>{
  if(!activeList)return;
  const blob=new Blob([csvForList(activeList,getGradeTable())],{type:"text/csv;charset=utf-8"});
  downloadBlob(blob,`${activeList.name.replace(/[^\w\-]+/g,"_")}.csv`);toast("CSV-Datei erstellt (in Excel öffnbar).");
});
async function refreshBackupUI(){
  const [allLists,allGrades,allRosters,backups]=await Promise.all([getAll("lists"),getAll("grades"),getAll("rosters"),listBackups()]);
  $("#backup-database-detail").textContent=`Dieser lokale Datenbestand · ${allLists.length} Korrekturlisten, ${allGrades.length} Notentabellen, ${allRosters.length} Namenslisten`;
  const root=$("#backup-list");root.innerHTML="";
  if(!backups.length){root.innerHTML='<p class="muted">Noch keine Backups vorhanden.</p>';return;}
  for(const b of backups){
    const row=document.createElement("div");row.className="backup-row";
    const info=document.createElement("button");info.type="button";info.className="backup-restore";info.innerHTML=`<strong>${escapeHTML(b.label)}</strong><small>${new Date(b.createdAt).toLocaleString("de-DE")} · ${b.kind==="auto"?"Automatisch vor Import/Wiederherstellung":"Manuell erstellt"}</small>`;
    info.addEventListener("click",()=>showModal("Backup wiederherstellen",`<p><strong>${escapeHTML(b.label)}</strong></p><p>Der aktuelle Datenbestand wird vorher automatisch gesichert und anschließend durch dieses Backup ersetzt.</p>`,[{label:"Abbrechen",onClick:closeModal},{label:"Wiederherstellen",primary:true,onClick:async()=>{try{await restoreBackup(b.id);await refreshData();await refreshBackupUI();closeModal();toast("Backup wiederhergestellt.");}catch(e){showModalError(e.message);}}}]));
    const menu=document.createElement("button");menu.type="button";menu.className="icon-button backup-menu-button";menu.textContent="⋮";menu.setAttribute("aria-label","Backup-Eigenschaften");
    menu.addEventListener("click",()=>showModal("Backup-Eigenschaften",`<p>${escapeHTML(b.label)}</p><div class="backup-property-actions"><button class="secondary-button" id="backup-rename-action">Umbenennen</button><button class="danger-button" id="backup-delete-action">Löschen</button></div>`,[{label:"Schließen",onClick:closeModal}]));
    row.append(info,menu);root.append(row);
    menu.addEventListener("click",()=>{
      $("#backup-rename-action")?.addEventListener("click",()=>{const body=`<div class="form-field"><label for="backup-new-name">Name</label><input id="backup-new-name" maxlength="100" value="${escapeHTML(b.label)}"></div>`;showModal("Backup umbenennen",body,[{label:"Abbrechen",onClick:closeModal},{label:"Speichern",primary:true,onClick:async()=>{const name=$("#backup-new-name").value.trim();if(!name){toast("Bitte einen Namen eingeben.");return;}await renameBackup(b.id,name);closeModal();await refreshBackupUI();toast("Backup umbenannt.");}}]);});
      $("#backup-delete-action")?.addEventListener("click",()=>showModal("Backup löschen",`<p>„${escapeHTML(b.label)}“ wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.</p>`,[{label:"Abbrechen",onClick:closeModal},{label:"Endgültig löschen",danger:true,onClick:async()=>{await deleteBackup(b.id);closeModal();await refreshBackupUI();toast("Backup gelöscht.");}}]));
    });
  }
}
$("#backup-create-button").addEventListener("click",async()=>{try{await createBackup("manual");await refreshBackupUI();toast("Backup angelegt.");}catch(e){toast(e.message);}});
async function askBackupPassword({firstTime=false,title="Backup-Passwort"}={}){
  const body=`<div class="form-field"><label for="backup-password">Backup-Passwort</label><input id="backup-password" type="password" autocomplete="${firstTime?"new-password":"current-password"}" minlength="8" placeholder="Mindestens 8 Zeichen"></div>${firstTime?'<div class="form-field"><label for="backup-password-confirm">Passwort wiederholen</label><input id="backup-password-confirm" type="password" autocomplete="new-password" minlength="8"></div>':''}<p class="muted-small">Verwende für alle Sicherungsdateien dasselbe Passwort. Es wird nicht gespeichert. Bei Verlust sind exportierte Dateien nicht wiederherstellbar.</p>`;
  return new Promise(resolve=>{
    showModal(title,body,[{label:"Abbrechen",onClick:()=>{closeModal();resolve(null);}},{label:"Weiter",primary:true,onClick:()=>{const pw=$("#backup-password").value;if(pw.length<8){showModalError("Das Passwort muss mindestens 8 Zeichen haben.");return;}if(firstTime&&pw!==$("#backup-password-confirm").value){showModalError("Die Passwörter stimmen nicht überein.");return;}closeModal();resolve(pw);}}]);
    $("#backup-password").focus();
  });
}
$("#backup-export-button").addEventListener("click",async()=>{
  const firstTime=!(await getMeta("backupPasswordConfigured"));
  const password=await askBackupPassword({firstTime,title:firstTime?"Backup-Passwort festlegen":"Backup exportieren"});if(!password)return;
  try{const saved=await exportBackup(password);if(saved){await registerBackupPassword(password);await setMeta("backupPasswordConfigured",true);toast("Verschlüsselte Sicherungsdatei erstellt.");}}catch(e){showModal("Export fehlgeschlagen",`<p>${escapeHTML(e.message)}</p>`,[{label:"Schließen",onClick:closeModal}]);}
});
$("#backup-import-button").addEventListener("click",async()=>{const file=await chooseBackupFile();if(file)await processBackupImport(file);});
async function processBackupImport(file){
  const password=await askBackupPassword({title:"Sicherungsdatei entschlüsseln"});if(!password)return;
  showModal("Daten importieren",`<p>Die ausgewählte Sicherung ersetzt den gesamten aktuellen Datenbestand.</p><p>Vorher wird automatisch ein Backup des aktuellen Datenbestands angelegt.</p>`,[
    {label:"Abbrechen",onClick:closeModal},
    {label:"Importieren und ersetzen",primary:true,onClick:async()=>{try{await assertBackupPassword(password);await importBackup(file,password);await registerBackupPassword(password);await setMeta("backupPasswordConfigured",true);await refreshData();await refreshBackupUI();closeModal();toast("Daten importiert.");}catch(e){showModalError(e.message);}}}
  ]);
}
$("#backup-file-input").addEventListener("change",async e=>{const file=e.target.files?.[0];if(file)await processBackupImport(file);e.target.value="";});
async function init(){
  try{
    await refreshData();
    updateAll();
    await refreshBackupUI();
    if("serviceWorker" in navigator && (location.protocol==="https:"||location.hostname==="localhost"))navigator.serviceWorker.register("./service-worker.js").catch(()=>{});
  }catch(err){console.error(err);alert(`Punkter konnte nicht initialisiert werden: ${err.message}`);}
}
init();
