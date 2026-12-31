const database = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("vouch-evidence", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("records");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
export async function load<T = any>(id: string): Promise<T | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("records");
    const r = tx.objectStore("records").get(id);
    tx.oncomplete = () => {
      resolve(r.result);
      db.close();
    };
    tx.onerror = () => reject(tx.error);
  });
}
export async function save(id: string, data: any) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("records", "readwrite");
    tx.objectStore("records").put(data, id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}
