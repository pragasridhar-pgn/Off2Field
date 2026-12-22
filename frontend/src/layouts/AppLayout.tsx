import type { ReactNode } from "react";

interface AppLayoutProps {
  children: ReactNode;
  className?: string;
}

/**
 * Shared application shell layout container for OFF2FIELD views.
 */
export function AppLayout({ children, className }: AppLayoutProps) {
  return <div className={className || "app-shell"}>{children}</div>;
}
