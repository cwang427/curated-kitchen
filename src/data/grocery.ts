import { useEffect, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDocsFromCache,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { planMerge, type Addition } from '../lib/grocery'
import { describeFirestoreError } from '../lib/errors'
import type { GroceryCategory, GroceryItem } from '../lib/types'

/**
 * The shared grocery list: one document per household (id = householdId) with an
 * `items` subcollection, so two people checking things off at once each write
 * their own item doc and never clobber each other. Realtime via onSnapshot.
 */

function toMillis(value: unknown): number | null {
  return value && typeof value === 'object' && 'toMillis' in value
    ? (value as { toMillis: () => number }).toMillis()
    : null
}

function toItem(id: string, data: DocumentData): GroceryItem {
  return {
    id,
    name: data.name ?? '',
    canonical: data.canonical ?? id,
    quantity: data.quantity ?? null,
    quantityMax: data.quantityMax ?? null,
    unit: data.unit ?? null,
    category: (data.category ?? 'other') as GroceryCategory,
    checked: data.checked ?? false,
    note: data.note ?? null,
    addedBy: data.addedBy ?? null,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  }
}

function itemsRef(householdId: string) {
  return collection(db, 'lists', householdId, 'items')
}

/** Firestore denies writes to items until the parent list doc exists. */
async function ensureList(householdId: string): Promise<void> {
  await setDoc(
    doc(db, 'lists', householdId),
    { householdId, name: 'Groceries', createdAt: serverTimestamp() },
    { merge: true },
  )
}

export interface GroceryState {
  items: GroceryItem[]
  loading: boolean
  error: string | null
}

export function useGroceryList(householdId: string | null): GroceryState {
  const [items, setItems] = useState<GroceryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!householdId) {
      setItems([])
      setLoading(false)
      return
    }
    setLoading(true)
    return onSnapshot(
      itemsRef(householdId),
      (snapshot) => {
        setItems(snapshot.docs.map((d) => toItem(d.id, d.data())))
        setError(null)
        setLoading(false)
      },
      (cause) => {
        setError(describeFirestoreError(cause, 'load the grocery list'))
        setLoading(false)
      },
    )
  }, [householdId])

  return { items, loading, error }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** The list right now — or, in a shop with no signal, as this phone last saw it. */
async function readItems(householdId: string) {
  const items = itemsRef(householdId)
  return (await Promise.race([getDocs(items), wait(2000).then(() => getDocsFromCache(items))])).docs
}

/**
 * Add recipe ingredients (or any additions), merging by canonical + unit.
 * With no signal it still works: the items show on this phone's list and are
 * sent when there's a connection, so nothing here waits long for an answer.
 */
export async function addToList(
  householdId: string,
  uid: string,
  additions: Addition[],
): Promise<{ created: number; updated: number }> {
  if (additions.length === 0) return { created: 0, updated: 0 }
  // Goes out before the items (writes are sent in order), without waiting.
  const listReady = ensureList(householdId)
  listReady.catch(() => {}) // Reported with the items, below.

  // Read the current items so the merge sees what's already there. The list is
  // small, so a one-off read is fine and avoids racing the live snapshot.
  const existing = (await readItems(householdId)).map((d) => toItem(d.id, d.data()))
  const plan = planMerge(existing, additions)

  const batch = writeBatch(db)
  for (const create of plan.creates) {
    batch.set(doc(itemsRef(householdId)), {
      name: create.name,
      canonical: create.canonical,
      quantity: create.quantity ?? null,
      quantityMax: create.quantityMax ?? null,
      unit: create.unit ?? null,
      category: create.category,
      checked: false,
      note: create.note ?? null,
      addedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  }
  for (const update of plan.updates) {
    batch.update(doc(itemsRef(householdId), update.id), {
      quantity: update.quantity,
      quantityMax: update.quantityMax,
      updatedAt: serverTimestamp(),
    })
  }
  // On this phone's list already. A moment for a refusal to come back, no more.
  await Promise.race([Promise.all([listReady, batch.commit()]), wait(2000)])
  return { created: plan.creates.length, updated: plan.updates.length }
}

export async function toggleItem(householdId: string, itemId: string, checked: boolean): Promise<void> {
  await updateDoc(doc(itemsRef(householdId), itemId), { checked, updatedAt: serverTimestamp() })
}

export async function removeItem(householdId: string, itemId: string): Promise<void> {
  await deleteDoc(doc(itemsRef(householdId), itemId))
}

/** Remove everything already checked off — a one-tap tidy after shopping. */
export async function clearChecked(householdId: string): Promise<number> {
  const checked = (await readItems(householdId)).filter((d) => d.data().checked === true)
  if (checked.length === 0) return 0
  const batch = writeBatch(db)
  for (const d of checked) batch.delete(d.ref)
  await batch.commit()
  return checked.length
}
