"use client";

import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import Loading from "@/app/loading";

export default function SessionGuard({
  children,
  guest = false,
}: {
  children: ReactNode;
  guest?: boolean;
}) {
  const { loading, authUser } = useAuth();
  if (loading) return <Loading />;
  if (!guest && !authUser) redirect("/login");
  if (guest && authUser) redirect("/");
  return children;
}
