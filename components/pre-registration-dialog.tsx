"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { EventRecord, PlanType } from "@/lib/types";
import { computePricing } from "@/lib/pricing";
import { cn, formatCurrency } from "@/lib/utils";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Dialog } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { TurnstileWidget } from "./turnstile-widget";

interface Props {
  event: EventRecord;
  open: boolean;
  onClose: () => void;
}

const PLAN_OPTIONS: Array<{ value: PlanType; label: string; description: string }> = [
  {
    value: "event_only",
    label: "Billet seul",
    description: "Vous rejoignez l’évènement par vos propres moyens."
  },
  {
    value: "transport_only",
    label: "Trajet seul",
    description: "Rejoignez le groupe au départ de Bordeaux (sans billet)."
  },
  {
    value: "pack",
    label: "Pack complet",
    description: "Transport + billet : l’expérience clé en main par EventGo."
  }
];

const PLAN_LABELS: Record<PlanType, string> = {
  event_only: "Billet seul",
  transport_only: "Trajet seul",
  pack: "Pack complet"
};

type FeedbackState = { status: "success" | "error"; message: string } | null;

export function PreRegistrationDialog({ event, open, onClose }: Props) {
  const [plan, setPlan] = useState<PlanType>("pack");
  const [transportKey, setTransportKey] = useState<string | null>(event.transports?.[0]?.key ?? null);
  const [pickupKey, setPickupKey] = useState<string | null>(event.pickup_points?.[0]?.key ?? null);
  const [qty, setQty] = useState(1);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [addons, setAddons] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [comment, setComment] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const requiresCaptcha = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  const pricing = useMemo(() => {
    return computePricing(event, {
      plan,
      transportKey,
      addonKeys: addons,
      qty
    });
  }, [event, plan, transportKey, addons, qty]);

  useEffect(() => {
    if (plan === "event_only") {
      setTransportKey(null);
      setPickupKey(null);
    }
  }, [plan]);

  async function handleSubmit(eventSubmit: FormEvent<HTMLFormElement>) {
    eventSubmit.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/pre-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          plan,
          transportKey,
          pickupKey,
          qty,
          fullName,
          email,
          addons,
          consent,
          comment,
          captchaToken
        })
      });
      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload.error ?? "Une erreur est survenue");
      }
      setFeedback({
        status: "success",
        message: "Pré-inscription enregistrée ! Vous allez recevoir un email de confirmation."
      });
      setFullName("");
      setEmail("");
      setAddons([]);
      setConsent(false);
      setQty(1);
      setComment("");
      setCaptchaToken(null);
    } catch (error) {
      setFeedback({ status: "error", message: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }

  const hasTransportSelection = plan !== "event_only";
  const selectedTransport = event.transports?.find((item) => item.key === transportKey) ?? null;
  const selectedPickup = event.pickup_points?.find((item) => item.key === pickupKey) ?? null;
  const selectedAddons = event.addons?.filter((addon) => addons.includes(addon.key)) ?? [];

  return (
    <Dialog
      open={open}
      onClose={() => {
        setFeedback(null);
        setCaptchaToken(null);
        onClose();
      }}
      title={`Pré-inscription — ${event.title}`}
      description="Choisissez votre formule, vos options et laissez-nous vos coordonnées. Nous vous recontactons quand le départ est confirmé."
    >
      <form onSubmit={handleSubmit} className="grid gap-6 md:grid-cols-[2fr,1fr]">
        <div className="space-y-6">
          <section className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Formule</h4>
            <div className="grid gap-2 sm:grid-cols-3">
              {PLAN_OPTIONS.map((option) => {
                const isActive = plan === option.value;
                return (
                  <Button
                    key={option.value}
                    type="button"
                    variant="secondary"
                    className={cn(
                      "h-full w-full items-start justify-start text-left",
                      "border transition-all",
                      isActive
                        ? "border-brand-500 bg-brand-50 text-brand-700 shadow-sm ring-2 ring-brand-200"
                        : "hover:border-brand-200 hover:bg-brand-50/60"
                    )}
                    aria-pressed={isActive}
                    onClick={() => setPlan(option.value)}
                  >
                    <span className="space-y-1">
                      <span className="block text-sm font-semibold">{option.label}</span>
                      <span className="block text-xs text-slate-500">{option.description}</span>
                    </span>
                  </Button>
                );
              })}
            </div>
          </section>

          {hasTransportSelection ? (
            <section className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Transport</h4>
              <Select
                value={transportKey ?? ""}
                onChange={(eventChange) => setTransportKey(eventChange.target.value || null)}
                required
              >
                <option value="">Sélectionner un trajet</option>
                {event.transports?.map((transport) => (
                  <option key={transport.id} value={transport.key}>
                    {transport.label} (+{formatCurrency(transport.price)})
                  </option>
                ))}
              </Select>
            </section>
          ) : null}

          {hasTransportSelection && event.pickup_points?.length ? (
            <section className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Point de ramassage</h4>
              <Select
                value={pickupKey ?? ""}
                onChange={(eventChange) => setPickupKey(eventChange.target.value || null)}
              >
                <option value="">À définir avec l’équipe</option>
                {event.pickup_points.map((pickup) => (
                  <option key={pickup.id} value={pickup.key}>
                    {pickup.label}
                  </option>
                ))}
              </Select>
            </section>
          ) : null}

          {event.addons?.length ? (
            <section className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Options</h4>
              <div className="space-y-3">
                {event.addons.map((addon) => {
                  const checked = addons.includes(addon.key);
                  return (
                    <label key={addon.id} className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white/80 p-3 text-sm shadow-sm">
                      <Checkbox
                        checked={checked}
                        onChange={(changeEvent) => {
                          const isChecked = changeEvent.target.checked;
                          setAddons((current) =>
                            isChecked
                              ? [...current, addon.key]
                              : current.filter((item) => item !== addon.key)
                          );
                        }}
                      />
                      <span className="space-y-1">
                        <span className="block font-semibold text-slate-800">{addon.label}</span>
                        <span className="block text-xs text-slate-500">{formatCurrency(addon.price)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="qty">Participants</Label>
              <Input
                id="qty"
                type="number"
                min={1}
                value={qty}
                onChange={(eventChange) => setQty(Number(eventChange.target.value))}
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fullName">Nom complet</Label>
              <Input
                id="fullName"
                value={fullName}
                onChange={(eventChange) => setFullName(eventChange.target.value)}
                className="h-11"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(eventChange) => setEmail(eventChange.target.value)}
                className="h-11"
                required
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="comment">Informations complémentaires (optionnel)</Label>
              <Textarea
                id="comment"
                rows={3}
                value={comment}
                onChange={(eventChange) => setComment(eventChange.target.value)}
              />
            </div>
          </section>

          <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white/70 p-4 text-sm text-slate-600 shadow-sm">
            <Checkbox checked={consent} onChange={(eventChange) => setConsent(eventChange.target.checked)} />
            <span>
              J’accepte d’être recontacté pour confirmer ma place et payer si le minimum est atteint. Voir la politique de
              confidentialité.
            </span>
          </label>
        </div>
        <aside className="space-y-5 rounded-xl border border-slate-200 bg-slate-50/80 p-5">
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Récapitulatif</h4>
            <dl className="space-y-3 text-sm text-slate-600">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-slate-500">Formule</dt>
                <dd className="font-medium text-slate-900">{PLAN_LABELS[plan]}</dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-slate-500">Participants</dt>
                <dd className="font-medium text-slate-900">{qty}</dd>
              </div>
              {selectedTransport ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500">Transport</dt>
                  <dd className="text-right font-medium text-slate-900">
                    <span className="block">{selectedTransport.label}</span>
                    <span className="block text-xs text-slate-500">+{formatCurrency(selectedTransport.price)}</span>
                  </dd>
                </div>
              ) : null}
              {selectedPickup ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500">Ramassage</dt>
                  <dd className="text-right text-slate-900">{selectedPickup.label}</dd>
                </div>
              ) : null}
              {selectedAddons.length ? (
                <div className="space-y-1">
                  <dt className="text-slate-500">Options</dt>
                  <dd className="space-y-1">
                    {selectedAddons.map((addon) => (
                      <div key={addon.id} className="flex justify-between gap-2 text-xs">
                        <span className="text-slate-600">{addon.label}</span>
                        <span className="font-medium text-slate-900">{formatCurrency(addon.price)}</span>
                      </div>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
          <div className="space-y-2 rounded-lg bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-base font-semibold text-slate-900">
              <span>Total estimé</span>
              <span>{formatCurrency(pricing.total)}</span>
            </div>
            <p className="text-xs text-slate-500">Montant indicatif. Le calcul final est effectué avant le paiement Stripe.</p>
          </div>
          <Button
            type="submit"
            className="w-full"
            disabled={loading || !consent || (requiresCaptcha && !captchaToken)}
          >
            {loading ? "Envoi en cours..." : "Valider la pré-inscription"}
          </Button>
          {requiresCaptcha ? (
            <div className="space-y-2 text-xs text-slate-500">
              <TurnstileWidget onVerify={setCaptchaToken} />
              <p>Cette vérification protège le formulaire contre les robots.</p>
            </div>
          ) : null}
          {feedback ? (
            <p
              className={cn(
                "rounded-lg p-3 text-sm",
                feedback.status === "success"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-red-600"
              )}
              role="status"
            >
              {feedback.message}
            </p>
          ) : null}
        </aside>
      </form>
    </Dialog>
  );
}
