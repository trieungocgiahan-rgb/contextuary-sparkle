import { usePersistentToggle } from "./use-persistent-toggle";

export const DARK_MODE_KEY = "contextuary:dark-mode";

/** Dark mode preference for the signed-in app, remembered on this device. */
export function useDarkMode() {
  return usePersistentToggle(DARK_MODE_KEY, false);
}
