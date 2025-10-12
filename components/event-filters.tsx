"use client";

import { useEffect, useMemo, useState } from "react";
import type { EventRecord } from "@/lib/types";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select } from "./ui/select";

interface Props {
  events: EventRecord[];
  onFiltered: (events: EventRecord[]) => void;
}

export function EventFilters({ events, onFiltered }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [transport, setTransport] = useState("all");
  const [date, setDate] = useState("");

  const filtered = useMemo(() => {
    return events.filter((event) => {
      const matchesQuery = event.title.toLowerCase().includes(query.toLowerCase());
      const matchesCategory = category === "all" || event.category === category;
      const matchesDate = !date || event.date === date;
      const matchesTransport =
        transport === "all" || event.transports?.some((item) => item.key === transport);
      return matchesQuery && matchesCategory && matchesDate && matchesTransport;
    });
  }, [events, query, category, date, transport]);

  useEffect(() => {
    onFiltered(filtered);
  }, [filtered, onFiltered]);

  return (
    <div className="grid gap-5 rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm backdrop-blur-sm sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recherche</Label>
        <Input
          placeholder="Concert, match, city-trip..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-11"
        />
      </div>
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Catégorie</Label>
        <Select value={category} onChange={(event) => setCategory(event.target.value)} className="h-11">
          <option value="all">Toutes</option>
          <option value="Sport">Sport</option>
          <option value="Concert">Concert</option>
          <option value="City-Trip">City-Trip</option>
        </Select>
      </div>
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Transport</Label>
        <Select value={transport} onChange={(event) => setTransport(event.target.value)} className="h-11">
          <option value="all">Indifférent</option>
          <option value="bus">Bus</option>
          <option value="train">Train</option>
        </Select>
      </div>
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Date</Label>
        <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="h-11" />
      </div>
    </div>
  );
}
