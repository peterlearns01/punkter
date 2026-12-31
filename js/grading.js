export const WHOLE_GRADES=["1","2","3","4","5","6"];
export const TENDENCY_GRADES=["1+","1","1−","2+","2","2−","3+","3","3−","4+","4","4−","5+","5","5−","6+","6"];
export function sortGradeRows(rows){
  return [...rows].sort((a,b)=>(Number(b.percent)||0)-(Number(a.percent)||0));
}
export function gradeForPercent(percent,gradeTable){
  if(!gradeTable || !Array.isArray(gradeTable.rows)) return null;
  const rows=sortGradeRows(gradeTable.rows);
  const valid=rows.filter(r=>Number.isFinite(Number(r.percent)) && String(r.grade??"").trim()!=="");
  const match=valid.find(r=>percent >= Number(r.percent));
  return match ? match.grade : null;
}
export function percentFor(total,regularMax){
  if(!Number.isFinite(total)||!Number.isFinite(regularMax)||regularMax<=0) return null;
  return total/regularMax*100;
}
export function formatNumber(n,maxDecimals=2){
  if(!Number.isFinite(n)) return "–";
  return new Intl.NumberFormat("de-DE",{maximumFractionDigits:maxDecimals}).format(n);
}
export function normalizeGradeTable(table){
  const grades=table.scale==="tendency"?TENDENCY_GRADES:WHOLE_GRADES;
  const rows=(table.rows||[]).map(r=>({percent:String(r.percent),grade:grades.includes(r.grade)?r.grade:grades[0]}));
  if(!rows.some(r=>Number(r.percent)===0)) rows.push({percent:"0",grade:grades[grades.length-1]});
  return {...table,rows:sortGradeRows(rows)};
}
