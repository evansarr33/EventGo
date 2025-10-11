"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EventAddon, EventRecord, EventTransport } from "@/lib/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Select } from "./ui/select";

interface Props {
  event?: EventRecord;
}

interface MutableTransport extends Omit<EventTransport, "id"> {
  id?: string;
}

interface MutableAddon extends Omit<EventAddon, "id"> {
  id?: string;
}

interface MutablePickup {
  id?: string;
  key: string;
  label: string;
}

export function AdminEventForm({ event }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(event?.title ?? "");
  const [city, setCity] = useState(event?.city ?? "Bordeaux");
  const [date, setDate] = useState(event?.date ?? "");
  const [category, setCategory] = useState(event?.category ?? "Sport");
  const [imageUrl, setImageUrl] = useState(event?.image_url ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [minToConfirm, setMinToConfirm] = useState(event?.min_to_confirm ?? 20);
  const [maxSeats, setMaxSeats] = useState(event?.max_seats ?? 50);
  const [basePrice, setBasePrice] = useState(event?.base_price ?? 0);
  const [status, setStatus] = useState(event?.status ?? "draft");
  const [transports, setTransports] = useState<MutableTransport[]>(event?.transports ?? []);
  const [pickupPoints, setPickupPoints] = useState<MutablePickup[]>(event?.pickup_points ?? []);
  const [addons, setAddons] = useState<MutableAddon[]>(event?.addons ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endpoint = event ? `/api/admin/events/${event.id}` : "/api/admin/events";
  const method = event ? "PUT" : "POST";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const response = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        city,
        date,
        category,
        imageUrl: imageUrl || null,
        description: description || null,
        minToConfirm,
        maxSeats,
        basePrice,
        status,
        transports,
        pickupPoints,
        addons
      })
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      setError(payload.error ?? "Impossible d'enregistrer l'événement");
    } else {
      router.push("/admin");
      router.refresh();
    }
    setLoading(false);
  }

  function addTransport() {
    setTransports((current) => [...current, { key: "bus", label: "Bus", price: 0 }]);
  }

  function updateTransport(index: number, patch: Partial<MutableTransport>) {
    setTransports((current) => {
      const copy = [...current];
      copy[index] = { ...copy[index], ...patch };
      return copy;
    });
  }

  function removeTransport(index: number) {
    setTransports((current) => current.filter((_, idx) => idx !== index));
  }

  function addPickup() {
    setPickupPoints((current) => [...current, { key: "", label: "" }]);
  }

  function updatePickup(index: number, patch: Partial<MutablePickup>) {
    setPickupPoints((current) => {
      const copy = [...current];
      copy[index] = { ...copy[index], ...patch };
      return copy;
    });
  }

  function removePickup(index: number) {
    setPickupPoints((current) => current.filter((_, idx) => idx !== index));
  }

  function addAddon() {
    setAddons((current) => [...current, { key: "", label: "", price: 0 }]);
  }

  function updateAddon(index: number, patch: Partial<MutableAddon>) {
    setAddons((current) => {
      const copy = [...current];
      copy[index] = { ...copy[index], ...patch };
      return copy;
    });
  }

  function removeAddon(index: number) {
    setAddons((current) => current.filter((_, idx) => idx !== index));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <section className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="title">Titre</Label>
          <Input id="title" value={title} onChange={(event) => setTitle(event.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="city">Ville de départ</Label>
          <Input id="city" value={city} onChange={(event) => setCity(event.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="date">Date</Label>
          <Input id="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="category">Catégorie</Label>
          <Select id="category" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="Sport">Sport</option>
            <option value="Concert">Concert</option>
            <option value="City-Trip">City-Trip</option>
          </Select>
        </div>
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="imageUrl">Image (URL)</Label>
          <Input id="imageUrl" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://..." />
        </div>
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Détails sur le programme, les temps forts, etc."
          />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="minToConfirm">Minimum à atteindre</Label>
          <Input
            id="minToConfirm"
            type="number"
            min={1}
            value={minToConfirm}
            onChange={(event) => setMinToConfirm(Number(event.target.value))}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="maxSeats">Maximum de places</Label>
          <Input
            id="maxSeats"
            type="number"
            min={1}
            value={maxSeats}
            onChange={(event) => setMaxSeats(Number(event.target.value))}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="basePrice">Prix de base (billet)</Label>
          <Input
            id="basePrice"
            type="number"
            min={0}
            step={0.01}
            value={basePrice}
            onChange={(event) => setBasePrice(Number(event.target.value))}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="status">Statut</Label>
          <Select id="status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="draft">Brouillon</option>
            <option value="published">Publié</option>
            <option value="confirmed">Confirmé</option>
            <option value="closed">Clôturé</option>
          </Select>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Transports</h3>
          <button type="button" className="text-sm text-brand-600" onClick={addTransport}>
            + Ajouter
          </button>
        </div>
        <div className="space-y-4">
          {transports.map((transport, index) => (
            <div key={index} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={transport.key} onChange={(event) => updateTransport(index, { key: event.target.value as "bus" | "train" })}>
                  <option value="bus">Bus</option>
                  <option value="train">Train</option>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Label</Label>
                <Input value={transport.label} onChange={(event) => updateTransport(index, { label: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Prix</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={transport.price}
                  onChange={(event) => updateTransport(index, { price: Number(event.target.value) })}
                />
              </div>
              <button
                type="button"
                className="text-left text-sm text-red-500 hover:underline md:col-span-3"
                onClick={() => removeTransport(index)}
              >
                Supprimer
              </button>
            </div>
          ))}
          {!transports.length ? (
            <p className="text-sm text-slate-500">Aucun transport configuré.</p>
          ) : null}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Points de ramassage</h3>
          <button type="button" className="text-sm text-brand-600" onClick={addPickup}>
            + Ajouter
          </button>
        </div>
        <div className="space-y-4">
          {pickupPoints.map((pickup, index) => (
            <div key={index} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Identifiant</Label>
                <Input value={pickup.key} onChange={(event) => updatePickup(index, { key: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Libellé</Label>
                <Input value={pickup.label} onChange={(event) => updatePickup(index, { label: event.target.value })} />
              </div>
              <button
                type="button"
                className="text-left text-sm text-red-500 hover:underline md:col-span-2"
                onClick={() => removePickup(index)}
              >
                Supprimer
              </button>
            </div>
          ))}
          {!pickupPoints.length ? (
            <p className="text-sm text-slate-500">Aucun point de ramassage configuré.</p>
          ) : null}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Options</h3>
          <button type="button" className="text-sm text-brand-600" onClick={addAddon}>
            + Ajouter
          </button>
        </div>
        <div className="space-y-4">
          {addons.map((addon, index) => (
            <div key={index} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Identifiant</Label>
                <Input value={addon.key} onChange={(event) => updateAddon(index, { key: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Libellé</Label>
                <Input value={addon.label} onChange={(event) => updateAddon(index, { label: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Prix</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={addon.price}
                  onChange={(event) => updateAddon(index, { price: Number(event.target.value) })}
                />
              </div>
              <button
                type="button"
                className="text-left text-sm text-red-500 hover:underline md:col-span-3"
                onClick={() => removeAddon(index)}
              >
                Supprimer
              </button>
            </div>
          ))}
          {!addons.length ? (
            <p className="text-sm text-slate-500">Aucune option n'a encore été configurée.</p>
          ) : null}
        </div>
      </section>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <Button type="submit" disabled={loading}>
        {loading ? "Enregistrement..." : "Enregistrer"}
      </Button>
    </form>
  );
}
