'use client'

/**
 * A choice kept in this browser across chats and reloads, such as the thinking effort or the permission mode.
 */

import { useCallback, useSyncExternalStore } from 'react'

type Store<T> = { listeners: Set<() => void>; picked: T | null }
const stores = new Map<string, Store<unknown>>()

function storeFor<T>(key: string): Store<T> {
  let store = stores.get(key)
  if (!store) {
    store = { listeners: new Set(), picked: null }
    stores.set(key, store)
  }
  return store as Store<T>
}

/** The choice made in this tab, for when the browser keeps no storage (private mode). */
function pick<T>(key: string, value: T) {
  storeFor<T>(key).picked = value
}

export function useStoredChoice<T extends string>(
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
): [T, (value: T) => void] {
  const read = useCallback((): T => {
    try {
      const stored = window.localStorage.getItem(key)
      if (isValid(stored)) return stored
    } catch {
      // No storage: fall through to this tab's choice.
    }
    return storeFor<T>(key).picked ?? fallback
  }, [fallback, isValid, key])

  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeFor(key)
      listeners.add(listener)
      // Another tab changed it.
      const onStorage = (event: StorageEvent) => event.key === key && listener()
      window.addEventListener('storage', onStorage)
      return () => {
        listeners.delete(listener)
        window.removeEventListener('storage', onStorage)
      }
    },
    [key],
  )

  const value = useSyncExternalStore(subscribe, read, () => fallback)
  const set = useCallback(
    (next: T) => {
      pick(key, next)
      try {
        window.localStorage.setItem(key, next)
      } catch {
        // No storage: the choice lasts until the tab closes.
      }
      for (const listener of storeFor(key).listeners) listener()
    },
    [key],
  )
  return [value, set]
}
