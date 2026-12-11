import type { Project } from './types'

// Same DB/store names as before, so existing users keep their saved banks.
const open = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open('QuestionStudioDB', 1)
  req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath: 'id' })
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})

async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open).transaction('projects', mode)
  const req = op(tx.objectStore('projects'))
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result) // resolve on commit, not on request success
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

export const db = {
  all: () => run<Project[]>('readonly', (s) => s.getAll()),
  put: (p: Project) => run('readwrite', (s) => s.put(p)),
  del: (id: string) => run('readwrite', (s) => s.delete(id)),
}
