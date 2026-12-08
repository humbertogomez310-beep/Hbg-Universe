import { useSyncExternalStore } from "react";
import { hbgConnectivity } from "../core/connectivity";

export function useHBGConnectivity() {
  return useSyncExternalStore(
    hbgConnectivity.subscribe,
    hbgConnectivity.getSnapshot,
    hbgConnectivity.getSnapshot,
  );
}
