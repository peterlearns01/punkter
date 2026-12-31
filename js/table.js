import {formatNumber,percentFor,gradeForPercent} from "./grading.js";
export function rowMetrics(row,list,gradeTable){
  const regularMax=list.tasks.reduce((s,t)=>s+t.max,0);
  const total=(row.points||[]).reduce((s,v)=>s+(Number(v)||0),0);
  const scored=(row.points||[]).some(v=>v!==null&&v!==undefined&&v!=="");
  const percent=scored?percentFor(total,regularMax):null;
  const grade=scored?gradeForPercent(percent,gradeTable):null;
  return {total,percent,grade,regularMax,scored};
}
export function renderResultTable(root,list,gradeTable,onChange){
  root.innerHTML="";
  if(!list){return;}
  const hasGrade=!!gradeTable;
  const taskHeaders=[...list.tasks.map((t,i)=>({label:String(i+1),extra:false,max:t.max})),...list.extras.map((t,i)=>({label:`Z${i+1}`,extra:true,max:t.max}))];
  const table=document.createElement("table");table.className="result-table";
  const thead=document.createElement("thead"),hr=document.createElement("tr");
  ["Name",...taskHeaders.map(h=>h.label),"Gesamt","%"].concat(hasGrade?["Note"]:[]).forEach(label=>{const th=document.createElement("th");th.textContent=label;hr.append(th);});
  thead.append(hr);table.append(thead);
  const tbody=document.createElement("tbody");
  const rows=list.entries||[];
  rows.forEach((row,rowIndex)=>{
    const tr=document.createElement("tr");
    const nameTd=document.createElement("td");
    const name=document.createElement("input");name.id=`entry-name-${row.id}`;name.name=name.id;name.className="cell-input name-cell";name.value=row.name||"";name.placeholder="Name";name.setAttribute("aria-label",`Name Zeile ${rowIndex+1}`);
    name.addEventListener("change",()=>onChange(row.id,{name:name.value}));
    nameTd.append(name);tr.append(nameTd);
    taskHeaders.forEach((h,i)=>{
      const td=document.createElement("td");
      const input=document.createElement("input");input.id=`entry-points-${row.id}-${i}`;input.name=input.id;input.className="cell-input";input.inputMode="decimal";input.value=row.points?.[i]===null||row.points?.[i]===undefined?"":String(row.points[i]);input.setAttribute("aria-label",`${h.label} Punkte Zeile ${rowIndex+1}`);
      const n=Number(row.points?.[i]??0);
      if(n>h.max||n<0)input.classList.add("over");else if(h.extra)input.classList.add("extra");
      input.addEventListener("focus",()=>input.select());
      input.addEventListener("change",()=>{
        const value=Number(String(input.value).replace(",","."));
        if(!Number.isFinite(value)){input.value=row.points?.[i]===null||row.points?.[i]===undefined?"":String(row.points[i]);return;}
        onChange(row.id,{pointIndex:i,pointValue:value});
      });
      td.append(input);tr.append(td);
    });
    const m=rowMetrics(row,list,gradeTable);
    const totalTd=document.createElement("td");totalTd.className="table-value";totalTd.textContent=m.scored?formatNumber(m.total):"–";tr.append(totalTd);
    const percentTd=document.createElement("td");percentTd.className="table-value";percentTd.textContent=m.percent===null?"–":formatNumber(m.percent);tr.append(percentTd);
    if(hasGrade){const gradeTd=document.createElement("td");gradeTd.className="table-value";gradeTd.textContent=m.grade??"–";tr.append(gradeTd);}
    tbody.append(tr);
  });
  // Statistics are calculated from all entries; no note average.
  if(rows.length){
    const stats=[{label:"Ø",fn:arr=>arr.reduce((a,b)=>a+b,0)/arr.length},{label:"Min",fn:arr=>Math.min(...arr)},{label:"Max",fn:arr=>Math.max(...arr)}];
    const scoredRows=rows.filter(r=>rowMetrics(r,list,gradeTable).scored);
    stats.forEach(stat=>{
      const tr=document.createElement("tr");tr.className="stats-row";
      const td=document.createElement("td");td.textContent=stat.label;tr.append(td);
      taskHeaders.forEach((h,i)=>{
        const vals=scoredRows.map(r=>Number(r.points?.[i]??0));
        const cell=document.createElement("td");cell.textContent=vals.length?formatNumber(stat.fn(vals)):"–";tr.append(cell);
      });
      const totals=scoredRows.map(r=>rowMetrics(r,list,gradeTable).total);
      const totalCell=document.createElement("td");totalCell.textContent=totals.length?formatNumber(stat.fn(totals)):"–";tr.append(totalCell);
      const pcts=scoredRows.map(r=>rowMetrics(r,list,gradeTable).percent).filter(v=>v!==null);
      const pctCell=document.createElement("td");pctCell.textContent=pcts.length?formatNumber(stat.fn(pcts)):"–";tr.append(pctCell);
      if(hasGrade){const g=document.createElement("td");g.textContent="–";tr.append(g);}
      tbody.append(tr);
    });
  }
  table.append(tbody);root.append(table);
}
export function csvForList(list,gradeTable){
  const headers=["Name",...list.tasks.map((_,i)=>`Aufgabe ${i+1}`),...list.extras.map((_,i)=>`Zusatzaufgabe ${i+1}`),"Gesamtpunkte","Prozent",...(gradeTable?["Note"]:[])];
  const lines=[headers];
  (list.entries||[]).forEach(row=>{
    const m=rowMetrics(row,list,gradeTable);
    lines.push([row.name||"",...(row.points||[]),m.total,m.percent===null?"":formatNumber(m.percent),...(gradeTable?[m.grade||""]:[])]);
  });
  const sep=";";
  return "\uFEFF"+lines.map(r=>r.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(sep)).join("\r\n");
}
