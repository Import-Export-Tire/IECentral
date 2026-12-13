"use client";

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";

interface SidebarContextType {
  isOpen: boolean;
  toggle: () => void;
  close: () => void;
  open: () => void;
  desktopDocked: boolean;
  setDesktopDocked: (docked: boolean) => void;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [desktopDocked, setDesktopDockedState] = useState(true);

  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);
  const close = useCallback(() => setIsOpen(false), []);
  const open = useCallback(() => setIsOpen(true), []);
  const setDesktopDocked = useCallback((docked: boolean) => setDesktopDockedState(docked), []);

  return (
    <SidebarContext.Provider value={{ isOpen, toggle, close, open, desktopDocked, setDesktopDocked }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (context === undefined) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
}

/** Overlay the sidebar on desktop and show the floating hamburger. */
export function useUndockSidebar() {
  const { setDesktopDocked, close } = useSidebar();
  useEffect(() => {
    setDesktopDocked(false);
    close();
    return () => setDesktopDocked(true);
  }, [setDesktopDocked, close]);
}
