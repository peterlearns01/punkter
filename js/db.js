const DB_NAME = "punkter-db";
const DB_VERSION = 3;
let dbPromise;
export function openDB(){
  if(!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB wird von diesem Browser nicht unterstützt."));
  if(dbPromise) return dbPromise;
  dbPromise = new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,DB_VERSION);
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains("lists")) db.createObjectStore("lists",{keyPath:"id"});
      if(!db.objectStoreNames.contains("grades")) db.createObjectStore("grades",{keyPath:"id"});
      if(!db.objectStoreNames.contains("meta")) db.createObjectStore("meta",{keyPath:"key"});
      if(!db.objectStoreNames.contains("rosters")) db.createObjectStore("rosters",{keyPath:"id"});
      if(!db.objectStoreNames.contains("backups")) db.createObjectStore("backups",{keyPath:"id"});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return dbPromise;
}
async function requestStore(store,mode,fn){
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,mode), objectStore=tx.objectStore(store);
    let result;
    try{result=fn(objectStore);}catch(e){reject(e);return;}
    tx.oncomplete=()=>resolve(result?.result);
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error||new Error("Speichern abgebrochen"));
  });
}
export async function getAll(store){const db=await openDB();return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});}
export async function getOne(store,key){const db=await openDB();return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function put(store,value){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite");tx.objectStore(store).put(value);tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error);});}
export async function remove(store,key){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite");tx.objectStore(store).delete(key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}
export async function setMeta(key,value){return put("meta",{key,value});}
export async function getMeta(key){const x=await getOne("meta",key);return x?.value;}
export function uid(){return crypto.randomUUID?crypto.randomUUID():`id-${Date.now()}-${Math.random().toString(16).slice(2)}`;}
