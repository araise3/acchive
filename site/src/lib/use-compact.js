import { useSyncExternalStore } from "react";

// True in a compact width (under Tailwind's sm), where a popover gives way to a bottom sheet.
const query = matchMedia("(width < 40rem)");
const subscribe = (fn) => { query.addEventListener("change", fn); return () => query.removeEventListener("change", fn); };
export const useCompact = () => useSyncExternalStore(subscribe, () => query.matches);
