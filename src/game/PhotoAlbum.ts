function open() {
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('hollow.album',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('frames',{autoIncrement:true})
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
export async function capture(frame:HTMLCanvasElement) {
  const c=document.createElement('canvas')
  c.width=320
  c.height=180
  const w=Math.min(frame.width,frame.height*16/9),h=w*9/16
  c.getContext('2d')!.drawImage(frame,(frame.width-w)/2,(frame.height-h)/2,w,h,0,0,320,180)
  const jpeg=c.toDataURL('image/jpeg',.81)
  const db=await open()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('frames','readwrite')
    const store=tx.objectStore('frames')
    store.add(jpeg)
    const keys=store.getAllKeys()
    keys.onsuccess=()=>keys.result.slice(0,-24).forEach(key=>store.delete(key))
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
    db.close()
  })
}
export async function photos() {
  const db=await open()
  return new Promise<string[]>((resolve,reject)=>{
    const req=db.transaction('frames').objectStore('frames').getAll()
    req.onsuccess=()=>resolve(req.result.reverse())
    req.onerror=()=>reject(req.error)
    db.close()
  })
}
