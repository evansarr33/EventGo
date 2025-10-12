"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import type { EventRecord } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";
import { PreRegistrationDialog } from "./pre-registration-dialog";

export function EventCard({ event }: { event: EventRecord }) {
  const [open, setOpen] = useState(false);
  const minReached = (event.pre_registration_progress ?? 0) >= event.min_to_confirm;
  const seatsRemaining = Math.max(0, event.max_seats - (event.pre_registration_progress ?? 0));
  const basePrice = useMemo(() => {
    if (event.transports?.length) {
      const cheapestTransport = event.transports.reduce((min, current) =>
        current.price < min.price ? current : min
      );
      return event.base_price + cheapestTransport.price;
    }
    return event.base_price;
  }, [event.base_price, event.transports]);

  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-white shadow-sm">
      {event.image_url ? (
        <div className="relative h-48 w-full">
          <Image src={event.image_url} alt={event.title} fill className="object-cover" />
        </div>
      ) : (
        <div className="flex h-48 items-center justify-center bg-slate-100 text-slate-500">
          Pas d’image disponible
        </div>
      )}
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-center justify-between">
          <Badge>{event.category}</Badge>
          <span className="text-sm font-medium text-brand-600">{formatDate(event.date)}</span>
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-semibold text-slate-900">{event.title}</h3>
          <p className="text-sm text-slate-600">Départ de {event.city}</p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm text-slate-600">
            <span>Objectif</span>
            <span>
              {event.pre_registration_progress ?? 0}/{event.min_to_confirm}
            </span>
          </div>
          <Progress value={((event.pre_registration_progress ?? 0) / event.min_to_confirm) * 100} />
          <div className="flex justify-between text-xs text-slate-500">
            <span>Places restantes : {seatsRemaining}</span>
            <span>Max : {event.max_seats}</span>
          </div>
          {minReached ? (
            <p className="text-xs font-medium text-emerald-600">Seuil atteint — confirmation imminente !</p>
          ) : null}
        </div>
        <div className="mt-auto space-y-3">
          <p className="text-sm text-slate-600">
            À partir de <span className="font-semibold text-slate-900">{formatCurrency(basePrice)}</span>
          </p>
          <Button
            onClick={() => setOpen(true)}
            disabled={event.status === "closed"}
            size="lg"
            className="w-full justify-between"
          >
            <span>Pré-réserver</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
      <PreRegistrationDialog event={event} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
