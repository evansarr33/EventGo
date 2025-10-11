"use client";

import { useEffect, useMemo, useState } from "react";
import type { EventRecord, PlanType } from "@/lib/types";
import { computePricing } from "@/lib/pricing";
import { formatCurrency } from "@/lib/utils";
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
  const [feedback, setFeedback] = useState<string | null>(null);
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

  async function submitForm() {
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
      setFeedback("Pré-inscription enregistrée ! Vous allez recevoir un email de confirmation.");
      setFullName("");
      setEmail("");
      setAddons([]);
      setConsent(false);
      setQty(1);
      setCaptchaToken(null);
    } catch (error) {
      setFeedback((error as Error).message);
    } finally {
      setLoading(false);
    }
  }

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
      <div className="grid gap-6 md:grid-cols-[2fr,1fr]">
        <div className="space-y-4">
          <section className="space-y-2">
            <h4 className="text-sm font-semibold uppercase text-slate-500">Plan</h4>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { value: "event_only", label: "Billet seul" },
                { value: "transport_only", label: "Trajet seul" },
                { value: "pack", label: "Pack complet" }
              ].map((item) => (
                <button
                  key={item.value}
                  onClick={() => setPlan(item.value as PlanType)}
                  className={`rounded-lg border p-3 text-sm font-medium transition ${
                    plan === item.value
                      ? "border-brand-500 bg-brand-50 text-brand-700"
                      : "border-slate-200 bg-white text-slate-700 hover:border-brand-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {plan !== "event_only" ? (
            <section className="space-y-2">
              <h4 className="text-sm font-semibold uppercase text-slate-500">Transport</h4>
              <Select
                value={transportKey ?? ""}
                onChange={(event) => setTransportKey(event.target.value || null)}
              >
                <option value="">Sélectionner</option>
                {event.transports?.map((transport) => (
                  <option key={transport.id} value={transport.key}>
                    {transport.label} (+{formatCurrency(transport.price)})
                  </option>
                ))}
              </Select>
            </section>
          ) : null}

          {plan !== "event_only" && event.pickup_points?.length ? (
            <section className="space-y-2">
              <h4 className="text-sm font-semibold uppercase text-slate-500">Point de ramassage</h4>
              <Select value={pickupKey ?? ""} onChange={(event) => setPickupKey(event.target.value || null)}>
                <option value="">À définir</option>
                {event.pickup_points?.map((pickup) => (
                  <option key={pickup.id} value={pickup.key}>
                    {pickup.label}
                  </option>
                ))}
              </Select>
            </section>
          ) : null}

          {event.addons?.length ? (
            <section className="space-y-2">
              <h4 className="text-sm font-semibold uppercase text-slate-500">Options</h4>
              <div className="space-y-2">
                {event.addons.map((addon) => {
                  const checked = addons.includes(addon.key);
                  return (
                    <label key={addon.id} className="flex items-start gap-3 text-sm">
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
                      <span>
                        <span className="font-medium text-slate-800">{addon.label}</span>
                        <br />
                        <span className="text-slate-500">{formatCurrency(addon.price)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="qty">Participants</Label>
              <Input
                id="qty"
                type="number"
                min={1}
                value={qty}
                onChange={(event) => setQty(Number(event.target.value))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fullName">Nom complet</Label>
              <Input id="fullName" value={fullName} onChange={(event) => setFullName(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label htmlFor="comment">Informations complémentaires (optionnel)</Label>
              <Textarea
                id="comment"
                rows={3}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </div>
          </section>

          <label className="flex items-start gap-3 text-sm text-slate-600">
            <Checkbox checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            <span>
              J'accepte d'être recontacté pour confirmer ma place et payer si le minimum est atteint. Voir la politique de
              confidentialité.
            </span>
          </label>
        </div>
        <aside className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h4 className="text-sm font-semibold uppercase text-slate-500">Récapitulatif</h4>
          <div className="space-y-2 text-sm text-slate-600">
            <div className="flex justify-between">
              <span>Plan</span>
              <span>{plan}</span>
            </div>
            <div className="flex justify-between">
              <span>Participants</span>
              <span>{qty}</span>
            </div>
            <div className="flex justify-between text-base font-semibold text-slate-900">
              <span>Total estimé</span>
              <span>{formatCurrency(pricing.total)}</span>
            </div>
            <p className="text-xs text-slate-500">
              Montant indicatif. Le calcul final est effectué avant le paiement Stripe.
            </p>
          </div>
          <Button onClick={submitForm} disabled={loading || !consent || (requiresCaptcha && !captchaToken)}>
            {loading ? "Envoi en cours..." : "Valider la pré-inscription"}
          </Button>
          {requiresCaptcha ? (
            <div className="space-y-2 text-xs text-slate-500">
              <TurnstileWidget onVerify={setCaptchaToken} />
              <p>Cette vérification protège le formulaire contre les robots.</p>
            </div>
          ) : null}
          {feedback ? <p className="text-sm text-brand-600">{feedback}</p> : null}
        </aside>
      </div>
    </Dialog>
  );
}
