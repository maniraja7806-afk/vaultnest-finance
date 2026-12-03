import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { PinLockScreen } from "@/components/security/PinLockScreen";
import { ToastContainer } from "@/components/ui/ToastContainer";
import { useVaultStore } from "@/stores/useVaultStore";
import { useAutoLock } from "@/hooks/useAutoLock";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { activeScreen, isLocked } = useVaultStore();
  useAutoLock();

  if (isLocked) {
    return (
      <>
        <PinLockScreen />
        <ToastContainer />
      </>
    );
  }

  if (activeScreen === "onboarding") {
    return (
      <>
        {children}
        <ToastContainer />
      </>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      <Sidebar />
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <Topbar />
        <main className="flex-1 overflow-y-auto p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeScreen}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <ToastContainer />
    </div>
  );
}
