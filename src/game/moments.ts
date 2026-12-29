const storeName = "moments";
const limit = 18;
export type Moment = {id:string; at:number; map:string; owner:string; photo:Blob};

function openGallery(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("cyberrails-gallery",1);
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName,{keyPath:"id"}).createIndex("owner","owner");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}

async function withGallery<T>(mode:IDBTransactionMode, work:(store:IDBObjectStore,set:(result:T)=>void,fail:(error:unknown)=>void)=>void) {
  const database=await openGallery();
  try {
    return await new Promise<T>((resolve,reject)=>{
      const tx=database.transaction(storeName,mode);
      let result:T;
      tx.oncomplete=()=>resolve(result);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error);
      work(tx.objectStore(storeName),value=>{result=value;},reject);
    });
  } finally {database.close();}
}

export function listMoments(owner="guest") {
  return withGallery<Moment[]>("readonly",(store,set)=>{
    const request=store.index("owner").getAll(owner);
    request.onsuccess=()=>set((request.result as Moment[]).sort((a,b)=>b.at-a.at));
  });
}

export function saveMoment(photo:Blob,map:string,owner="guest") {
  return withGallery<void>("readwrite",(store,set,fail)=>{
    const count=store.index("owner").count(owner);
    count.onsuccess=()=>{
      if (count.result>=limit) {fail(new Error("A galeria tem 18 fotos. Exclua uma para liberar espaço."));return;}
      const moment:Moment={id:crypto.randomUUID(),at:Date.now(),map,owner,photo};
      store.add(moment).onsuccess=()=>set(undefined);
    };
  });
}

export function deleteMoment(id:string,owner="guest") {
  return withGallery<void>("readwrite",(store,set)=>{
    const item=store.get(id);
    item.onsuccess=()=>{
      if ((item.result as Moment | undefined)?.owner===owner) store.delete(id).onsuccess=()=>set(undefined);
      else set(undefined);
    };
  });
}
