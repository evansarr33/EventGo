"use client";

import { useEffect, useState } from "react";
import type { EventRecord } from "@/lib/types";
import { EventCard } from "./event-card";
import { EventFilters } from "./event-filters";

export function EventsExplorer({ events }: { events: EventRecord[] }) {
  const [filtered, setFiltered] = useState<EventRecord[]>(events);

  useEffect(() => {
    setFiltered(events);
  }, [events]);

  const handleFiltered = (items: EventRecord[]) => {
    setFiltered(items);
  };

  return (
    <div className="space-y-6">
      <EventFilters events={events} onFiltered={handleFiltered} />
      {filtered.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Aucun événement ne correspond à vos filtres. Modifiez votre recherche pour découvrir d’autres départs.
        </p>
      )}
    </div>
  );
}
