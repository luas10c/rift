import { useSyncExternalStore } from 'react'

import { getEnginesVersion, listEngines, subscribeEngines } from './registry'

/**
 * Live list of registered engines. Re-renders subscribers when an engine
 * extension is activated/deactivated at runtime.
 */
export function useEngines() {
  const version = useSyncExternalStore(subscribeEngines, getEnginesVersion)
  // `version` is the subscription snapshot; listEngines() is derived, so
  // consumers memoize on the snapshot.
  return { engines: listEngines(), version }
}
