/** Stands in for src/lib/firebase.ts: the local test database, reached
 * through the scenario's own breakable connection (see run.mjs). */
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  disableNetwork,
  enableNetwork,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'

const app = initializeApp({ apiKey: 'test', projectId: 'ck-connection-test' })
export const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
connectFirestoreEmulator(db, '127.0.0.1', (globalThis as unknown as { __port: number }).__port)

export async function reconnect(): Promise<void> {
  await disableNetwork(db)
  await enableNetwork(db)
}
