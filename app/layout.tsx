import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EventGo — Le goût du voyage partagé",
  description:
    "EventGo organise des événements au départ de Bordeaux et coordonne transport, billets et options pour des groupes enthousiastes."
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
