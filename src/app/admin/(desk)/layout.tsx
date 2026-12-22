import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/nav";
import { RunProvider } from "@/components/admin/run";
import { ROLE_LABELS } from "@/lib/constants";
import { getWorkspace } from "@/server/session";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin" },
  robots: { index: false },
};

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { user, events, event } = await getWorkspace();
  return (
    <RunProvider>
      <div className="min-h-dvh md:flex">
        <AdminNav
          user={{ name: user.name, role: ROLE_LABELS[user.role] }}
          events={events.map(({ id, title }) => ({ id, title }))}
          eventId={event?.id}
        />
        <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 pt-5 pb-28 sm:px-6 md:py-7 xl:px-8 xl:py-8">
          {children}
        </main>
      </div>
    </RunProvider>
  );
}
