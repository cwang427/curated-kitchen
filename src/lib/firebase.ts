import { initializeApp } from 'firebase/app'
import { firebaseConfig } from './firebaseConfig'
import { getAuth } from 'firebase/auth'
import {
  disableNetwork,
  enableNetwork,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)

/**
 * Persistent cache means the recipe you opened at home still renders in a
 * basement kitchen with no signal, and grocery check-offs made in the store
 * sync when you surface. Multi-tab manager keeps phone-and-laptop use sane.
 */
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

/**
 * Drop a connection that has stopped answering and open a new one. Anything
 * waiting to be saved is kept and sent again; a read in progress ends as if
 * offline, so whoever needs the server's own answer has to ask once more.
 */
export async function reconnect(): Promise<void> {
  await disableNetwork(db)
  await enableNetwork(db)
}
