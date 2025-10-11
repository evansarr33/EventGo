export const events = [
  {
    id: 'bordeaux-sport-1',
    title: 'Match des Girondins vs Marseille',
    city: 'Bordeaux',
    date: '2024-11-16',
    category: 'Sport',
    image: 'https://images.unsplash.com/photo-1508261305437-0689a76e0f78?auto=format&fit=crop&w=1200&q=80',
    minToConfirm: 40,
    maxSeats: 120,
    basePrice: 68,
    description: "Vibrez au Matmut Atlantique avec les supporters bordelais. Inclus : place latérale, animations d'avant match.",
    pickupPoints: [
      { key: 'quinconces', label: 'Quinconces' },
      { key: 'gare-saint-jean', label: 'Gare Saint-Jean' },
      { key: 'merignac', label: 'Mérignac' }
    ],
    transports: [
      { key: 'bus', label: 'Bus EventGo', price: 22 },
      { key: 'train', label: 'Train TER', price: 29 }
    ],
    addons: [
      { key: 'vip', label: 'Salon VIP + open bar', price: 45 },
      { key: 'merch', label: 'Maillot collector', price: 35 }
    ],
    stats: { pending: 36, invited: 0, paid: 18, cancelled: 2 }
  },
  {
    id: 'paris-concert-1',
    title: 'Concert Stromae — Accor Arena',
    city: 'Paris',
    date: '2024-12-07',
    category: 'Concert',
    image: 'https://images.unsplash.com/photo-1489515217757-5fd1be406fef?auto=format&fit=crop&w=1200&q=80',
    minToConfirm: 60,
    maxSeats: 180,
    basePrice: 98,
    description: "Un départ spécial depuis Bordeaux pour assister à l'unique date française de Stromae en 2024.",
    pickupPoints: [
      { key: 'quinconces', label: 'Quinconces' },
      { key: 'hotel-de-ville', label: 'Hôtel de Ville' }
    ],
    transports: [
      { key: 'train', label: 'TGV Inoui', price: 65 }
    ],
    addons: [
      { key: 'hotel', label: 'Nuit 4★ proche de Bercy', price: 120 },
      { key: 'backstage', label: 'Meet & greet', price: 150 }
    ],
    stats: { pending: 52, invited: 35, paid: 48, cancelled: 1 }
  },
  {
    id: 'lisbonne-citytrip-1',
    title: 'City-trip à Lisbonne 3J/2N',
    city: 'Lisbonne',
    date: '2025-02-14',
    category: 'City-Trip',
    image: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=1200&q=80',
    minToConfirm: 30,
    maxSeats: 60,
    basePrice: 360,
    description: "Un week-end prolongé au soleil avec visites guidées, rooftops et food tour inclus.",
    pickupPoints: [
      { key: 'aeroport-bod', label: 'Aéroport de Bordeaux' }
    ],
    transports: [
      { key: 'avion', label: 'Vol direct TAP', price: 155 }
    ],
    addons: [
      { key: 'surf', label: 'Session surf Costa da Caparica', price: 55 },
      { key: 'fado', label: 'Soirée fado & dîner', price: 70 },
      { key: 'insurance', label: 'Assurance multirisque', price: 25 }
    ],
    stats: { pending: 22, invited: 18, paid: 20, cancelled: 0 }
  }
];

export const defaultSettings = {
  paymentDeadlineDays: 5,
  contactEmail: 'hello@eventgo.fr',
  stripePublicKey: 'pk_live_51SH7ATRGWB7JyNLAWwtoBsaEpDSfW6PFjyvGRFokSYuJGkxhmMlZZpu4YL47CrUibjPdCtuZgbqcDsQMFMFiPdeY00PXAvt0ut',
  stripeDashboardUrl: 'https://dashboard.stripe.com/'
};
