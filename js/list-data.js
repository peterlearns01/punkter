export function reconcilePointsByTaskId(entries,oldTasks,newTasks){
  const oldPointIndex=new Map(oldTasks.map((task,index)=>[task.id,index]));
  return entries.map(entry=>({...entry,points:newTasks.map(task=>{
    const oldIndex=oldPointIndex.get(task.id);
    return oldIndex===undefined?null:(entry.points?.[oldIndex]??null);
  })}));
}
export function removedScoredValues(entries,oldTasks,newTasks){
  const newIds=new Set(newTasks.map(task=>task.id));
  return entries.flatMap(entry=>oldTasks.flatMap((task,index)=>{
    const value=entry.points?.[index];
    return !newIds.has(task.id)&&value!==null&&value!==undefined&&value!==""
      ?[{entryId:entry.id,entryName:entry.name||"(ohne Namen)",taskId:task.id,taskIndex:index,value}]:[];
  }));
}
export function studentNavigationAction({targetHasPoints,hasFreshInput,canTransfer}){
  if(targetHasPoints)return "load";
  if(hasFreshInput&&canTransfer)return "carry";
  return "clear";
}
