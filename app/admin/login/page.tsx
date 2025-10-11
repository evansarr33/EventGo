import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { AdminLoginForm } from "@/components/admin-login-form";

export default async function AdminLoginPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { session }
  } = await supabase.auth.getSession();
  if (session) {
    redirect("/admin");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <div className="w-full max-w-md space-y-6 rounded-xl bg-white p-8 shadow-sm">
        <div className="space-y-2 text-center">
          <p className="text-sm uppercase tracking-wide text-brand-600">EventGo Admin</p>
          <h1 className="text-2xl font-semibold text-slate-900">Connexion</h1>
          <p className="text-sm text-slate-600">Identifiez-vous avec votre compte Supabase (email + mot de passe).</p>
        </div>
        <AdminLoginForm />
      </div>
    </div>
  );
}
