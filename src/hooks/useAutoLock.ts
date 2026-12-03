import * as React from "react";
import { useVaultStore } from "@/stores/useVaultStore";

export function useAutoLock() {
  const { settings, userProfile, isLocked, setLocked } = useVaultStore();

  React.useEffect(() => {
    const mins = settings?.autoLockMinutes ?? 0;
    if (!userProfile?.hasPin || mins <= 0 || isLocked) return;

    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setLocked(true);
      }, mins * 60 * 1000);
    };

    const events = ["mousedown", "keydown", "mousemove", "scroll", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();

    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [settings?.autoLockMinutes, userProfile?.hasPin, isLocked, setLocked]);
}
