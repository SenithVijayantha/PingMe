import type { ReactNode } from "react";
import SessionGuard from "@/components/SessionGuard";

export default function Layout({ children }: { children: ReactNode }) {
  return <SessionGuard guest>{children}</SessionGuard>;
}
