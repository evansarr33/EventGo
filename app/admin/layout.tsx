import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import type { ReactNode } from "react";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const supabase = createServerSupabaseClient();
  const {
    data: { session }
  } = await supabase.auth.getSession();

  if (!session) {
    redirect("/admin/login");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-sm uppercase tracking-wide text-brand-600">EventGo Admin</p>
            <p className="text-xs text-slate-500">Pilotage des événements et pré-inscriptions</p>
          </div>
          <form action="/admin/logout" method="post">
            <button className="text-sm text-slate-600 hover:text-brand-600">Se déconnecter</button>
          </form>
        </div>
        <nav className="border-t border-slate-200 bg-slate-100">
          <div className="mx-auto flex max-w-6xl gap-6 px-6 py-2 text-sm">
            <Link href="/admin" className="text-slate-600 hover:text-brand-600">
              Dashboard
            </Link>
            <Link href="/admin/pre-registrations" className="text-slate-600 hover:text-brand-600">
              Pré-inscriptions
            </Link>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  );
}
