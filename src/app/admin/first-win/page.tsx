import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactElement } from "react";

import { isAdminAuthed } from "@/lib/admin-auth";
import { adminRows } from "@/lib/first-win/admin-view";
import { buildsEnabled } from "@/lib/first-win/lease";

import { FirstWinAdmin } from "./first-win-admin";

export const metadata: Metadata = {
  title: "First Win requests",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function FirstWinAdminPage(): Promise<ReactElement> {
  if (!(await isAdminAuthed())) redirect("/admin/login?next=first-win");
  return <FirstWinAdmin rows={await adminRows()} buildsOn={buildsEnabled()} />;
}
