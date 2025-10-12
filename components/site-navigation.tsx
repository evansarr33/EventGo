"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

type NavLink = {
  href: string;
  label: string;
};

interface SiteNavigationProps {
  navLinks: NavLink[];
}

export function SiteNavigation({ navLinks }: SiteNavigationProps) {
  const [isOpen, setIsOpen] = useState(false);

  const toggleMenu = () => setIsOpen((value) => !value);
  const closeMenu = () => setIsOpen(false);

  return (
    <header className="relative z-20">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link
          href="/"
          className="group flex items-center gap-3 rounded-full bg-white/5 px-3 py-2 text-white transition hover:bg-white/10"
          onClick={closeMenu}
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 font-semibold text-white shadow-lg ring-1 ring-white/40">
            EG
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-xs uppercase tracking-widest text-white/60">EventGo</span>
            <span className="text-base font-semibold">Voyage partagé</span>
          </div>
        </Link>
        <nav className="hidden items-center gap-8 text-sm font-medium text-white/80 lg:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="transition hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-4 lg:flex">
          <Link
            href="/pre-inscription"
            className="text-sm font-medium text-white/70 transition hover:text-white"
          >
            Espace membre
          </Link>
          <Link
            href="#evenements"
            className="inline-flex items-center justify-center rounded-full bg-white/90 px-5 py-2 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-white"
          >
            Voir les départs
          </Link>
        </div>
        <div className="lg:hidden">
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-full border border-white/20 p-2 text-white transition hover:border-white/40 hover:bg-white/10"
            onClick={toggleMenu}
            aria-expanded={isOpen}
            aria-controls="mobile-menu"
            aria-label="Ouvrir le menu principal"
          >
            {isOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
      <div
        id="mobile-menu"
        className={cn(
          "lg:hidden",
          "absolute inset-x-4 top-[calc(100%-0.5rem)] overflow-hidden rounded-3xl border border-white/15 bg-slate-950/95 shadow-2xl backdrop-blur transition-all",
          isOpen ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
        )}
      >
        <div className="flex flex-col gap-4 px-6 py-6 text-base text-white/80">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-xl bg-white/5 px-4 py-2 transition hover:bg-white/10 hover:text-white"
              onClick={closeMenu}
            >
              {link.label}
            </Link>
          ))}
          <div className="h-px bg-white/10" />
          <Link
            href="/pre-inscription"
            className="rounded-xl bg-white/5 px-4 py-2 text-sm font-medium text-white/70 transition hover:bg-white/10 hover:text-white"
            onClick={closeMenu}
          >
            Espace membre
          </Link>
          <Link
            href="#evenements"
            className="inline-flex w-full items-center justify-center rounded-2xl bg-white/90 px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-white"
            onClick={closeMenu}
          >
            Voir les départs
          </Link>
        </div>
      </div>
    </header>
  );
}
