import type { Metadata } from "next";
import { Source_Sans_3 } from "next/font/google";
import "./globals.css";

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  weight: ["300", "400", "600", "700"],
  variable: "--font-source-sans"
});

export const metadata: Metadata = {
  title: "Plateforme des médiateurs académiques",
  description:
    "Saisissez et suivez les rapports de médiation de l’Éducation nationale dans un environnement sécurisé et conforme aux standards de l’administration française."
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body className={`${sourceSans.className} bg-republique-50 text-slate-900 antialiased`}>{children}</body>
    </html>
  );
}
