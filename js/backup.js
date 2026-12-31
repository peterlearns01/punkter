import {getAll,put,remove,uid,setMeta,getMeta} from "./db.js";
const STORES=["lists","grades","rosters"];
const ITERATIONS=310000;
const enc=new TextEncoder();
const dec=new TextDecoder();
export async function snapshot(){return {format:"punkter-backup",version:3,exportedAt:new Date().toISOString(),lists:await getAll("lists"),grades:await getAll("grades"),rosters:await getAll("rosters")};}
function stamp(date=new Date()){const z=n=>String(n).padStart(2,"0");return `${date.getFullYear()}-${z(date.getMonth()+1)}-${z(date.getDate())}_${z(date.getHours())}-${z(date.getMinutes())}`;}
function toBase64(bytes){let binary="";for(const b of bytes)binary+=String.fromCharCode(b);return btoa(binary);}
function fromBase64(value){const binary=atob(value);return Uint8Array.from(binary,c=>c.charCodeAt(0));}
async function deriveBits(password,salt){
  const material=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:ITERATIONS,hash:"SHA-256"},material,256));
}
async function encryptionKey(password,salt){
  const material=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:ITERATIONS,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
function constantTimeEqual(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}
export async function assertBackupPassword(password){
  const saved=await getMeta("backupPasswordVerifier");
  if(!saved)return true;
  const candidate=await deriveBits(password,fromBase64(saved.salt));
  if(!constantTimeEqual(candidate,fromBase64(saved.hash)))throw new Error("Das ist nicht das festgelegte Backup-Passwort. Verwende dasselbe Passwort wie bei deinen bisherigen Sicherungsdateien.");
  return true;
}
export async function registerBackupPassword(password){
  const saved=await getMeta("backupPasswordVerifier");
  if(saved){await assertBackupPassword(password);return;}
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const hash=await deriveBits(password,salt);
  await setMeta("backupPasswordVerifier",{salt:toBase64(salt),hash:toBase64(hash)});
}
export async function encryptBackup(data,password){
  if(!password||password.length<8)throw new Error("Das Backup-Passwort muss mindestens 8 Zeichen haben.");
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await encryptionKey(password,salt);
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,enc.encode(JSON.stringify(data)));
  return {format:"punkter-encrypted-backup",version:1,algorithm:"AES-256-GCM",kdf:"PBKDF2-SHA-256",iterations:ITERATIONS,salt:toBase64(salt),iv:toBase64(iv),data:toBase64(new Uint8Array(cipher))};
}
export async function decryptBackup(envelope,password){
  if(envelope?.format!=="punkter-encrypted-backup"||envelope.version!==1||envelope.algorithm!=="AES-256-GCM"||envelope.kdf!=="PBKDF2-SHA-256")throw new Error("Die Datei ist keine unterstützte verschlüsselte Punkter-Sicherung.");
  try{
    const key=await encryptionKey(password,fromBase64(envelope.salt));
    const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:fromBase64(envelope.iv)},key,fromBase64(envelope.data));
    const data=JSON.parse(dec.decode(plain));
    validateBackup(data);
    return data;
  }catch(e){
    if(e instanceof SyntaxError)throw new Error("Die entschlüsselte Sicherung enthält keine gültigen Daten.");
    throw new Error("Passwort falsch oder Sicherungsdatei beschädigt.");
  }
}
function validateBackup(data){
  if(data?.format!=="punkter-backup"||!Array.isArray(data.lists)||!Array.isArray(data.grades)||!Array.isArray(data.rosters||[]))throw new Error("Die Sicherung enthält keine gültigen Punkter-Daten.");
  return data;
}
export async function createBackup(kind="manual",label=""){
  const data=await snapshot(),now=new Date();
  const record={id:uid(),kind,label:label|| (kind==="auto"?`Vor Import/Wiederherstellung ${stamp(now)}`:`Backup ${stamp(now)}`),createdAt:now.toISOString(),data};
  await put("backups",record);
  if(kind==="auto"){
    const autos=(await getAll("backups")).filter(x=>x.kind==="auto").sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    for(const old of autos.slice(5))await remove("backups",old.id);
  }
  return record;
}
export async function listBackups(){return (await getAll("backups")).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
export async function renameBackup(id,label){const b=(await getAll("backups")).find(x=>x.id===id);if(!b)throw new Error("Backup nicht gefunden.");b.label=label.trim();await put("backups",b);}
export async function deleteBackup(id){await remove("backups",id);}
async function replaceData(data){
  validateBackup(data);
  for(const store of STORES){for(const item of await getAll(store))await remove(store,item.id);}
  for(const item of data.lists)await put("lists",item);
  for(const item of data.grades)await put("grades",item);
  for(const item of data.rosters||[])await put("rosters",item);
  await setMeta("activeListId",null);
}
export async function restoreBackup(id){const b=(await getAll("backups")).find(x=>x.id===id);if(!b)throw new Error("Backup nicht gefunden.");validateBackup(b.data);await createBackup("auto");await replaceData(b.data);}
export async function importBackup(file,password){
  let raw;
  try{raw=JSON.parse(await file.text());}catch{throw new Error("Die Datei enthält kein gültiges Sicherungsformat.");}
  await assertBackupPassword(password);
  const data=await decryptBackup(raw,password);
  await registerBackupPassword(password);
  // Erst nach erfolgreicher Entschlüsselung und Validierung den aktuellen Stand sichern.
  await createBackup("auto");
  await replaceData(data);
  return true;
}
export async function exportBackup(password){
  await assertBackupPassword(password);
  const envelope=await encryptBackup(await snapshot(),password);
  const blob=new Blob([JSON.stringify(envelope,null,2)],{type:"application/json"});
  if(window.showSaveFilePicker){try{const handle=await window.showSaveFilePicker({suggestedName:`Punkter_Backup_${stamp()}.json`,types:[{description:"Verschlüsselte Punkter-Sicherung",accept:{"application/json":[".json"]}}],id:"punkter-backup"});const writable=await handle.createWritable();await writable.write(blob);await writable.close();return true;}catch(e){if(e.name==="AbortError")return false;}}
  downloadBlob(blob,`Punkter_Backup_${stamp()}.json`);return true;
}
export async function chooseBackupFile(){if(window.showOpenFilePicker){try{const [handle]=await window.showOpenFilePicker({multiple:false,types:[{description:"Verschlüsselte Punkter-Sicherung",accept:{"application/json":[".json"]}}],id:"punkter-backup"});return await handle.getFile();}catch(e){if(e.name==="AbortError")return null;}}
  document.querySelector("#backup-file-input").click();return undefined;
}
export function downloadBlob(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
