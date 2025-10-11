"use client";

import { useEffect, useRef } from "react";

interface Props {
  onVerify: (token: string) => void;
}

declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: { sitekey: string; callback: (token: string) => void }) => void;
      reset?: (element?: HTMLElement) => void;
    };
  }
}

export function TurnstileWidget({ onVerify }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (!siteKey) return;
    function loadScript() {
      if (window.turnstile && containerRef.current) {
        window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          callback: (token) => onVerify(token)
        });
      }
    }

    if (window.turnstile) {
      loadScript();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    script.async = true;
    script.onload = () => loadScript();
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, [onVerify, siteKey]);

  if (!siteKey) {
    return null;
  }

  return <div ref={containerRef} className="turnstile-widget" data-testid="turnstile" />;
}
