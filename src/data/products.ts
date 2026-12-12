import type { Category, Product } from '../types/product'

export const categories: Category[] = [
  { name: 'Informatique', slug: 'informatique' },
  { name: 'Électronique', slug: 'electronique' },
  { name: 'Électrotechnique', slug: 'electrotechnique' },
]

export const products: Product[] = [
  {
    sku: 'EM-INFO-001',
    name: 'Ordinateur portable ProBook 450',
    brand: 'HP',
    category: 'Informatique',
    description: 'Portable professionnel fiable pour la bureautique et le multitâche.',
    price: 485000,
    stock: 12,
    image:
      'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Processeur', value: 'Intel Core i5-1235U, 10 cœurs' },
      { key: 'Mémoire vive', value: '16 Go DDR4' },
      { key: 'Stockage', value: 'SSD NVMe 512 Go' },
      { key: 'Écran', value: '15,6 pouces Full HD antireflet' },
      { key: 'Système', value: 'Windows 11 Pro' },
    ],
  },
  {
    sku: 'EM-INFO-002',
    name: 'SSD portable T7 1 To',
    brand: 'Samsung',
    category: 'Informatique',
    description: 'Stockage externe compact à haut débit pour vos sauvegardes.',
    price: 72000,
    stock: 3,
    image:
      'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Capacité', value: '1 To' },
      { key: 'Interface', value: 'USB 3.2 Gen 2, USB-C' },
      { key: 'Débit maximal', value: 'Jusqu’à 1 050 Mo/s' },
      { key: 'Compatibilité', value: 'Windows, macOS, Android' },
    ],
  },
  {
    sku: 'EM-INFO-003',
    name: 'Routeur Wi-Fi double bande Archer C6',
    brand: 'TP-Link',
    category: 'Informatique',
    description: 'Routeur performant pour un réseau domestique ou de petit bureau.',
    price: 38500,
    stock: 18,
    image:
      'https://images.unsplash.com/photo-1633113214698-485cdb2e1ee5?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Norme Wi-Fi', value: '802.11ac Wave 2' },
      { key: 'Débit sans fil', value: 'AC1200, jusqu’à 1 200 Mbit/s' },
      { key: 'Fréquences', value: '2,4 GHz et 5 GHz' },
      { key: 'Ports', value: '1 WAN Gigabit, 4 LAN Gigabit' },
    ],
  },
  {
    sku: 'EM-ELEC-001',
    name: 'Multimètre numérique TRMS',
    brand: 'UNI-T',
    category: 'Électronique',
    description: 'Mesures précises pour le diagnostic et la maintenance électronique.',
    price: 27500,
    stock: 2,
    image:
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Mesures', value: 'Tension AC/DC, courant, résistance' },
      { key: 'Précision', value: 'True RMS' },
      { key: 'Affichage', value: 'LCD rétroéclairé, 6 000 points' },
      { key: 'Sécurité', value: 'CAT III 600 V' },
      { key: 'Fonctions', value: 'Continuité, diode, capacité, fréquence' },
    ],
  },
  {
    sku: 'EM-ELEC-002',
    name: 'Station de soudage numérique 60 W',
    brand: 'YIHUA',
    category: 'Électronique',
    description: 'Station compacte à température réglable pour composants traversants.',
    price: 42000,
    stock: 7,
    image:
      'https://images.unsplash.com/photo-1581092921461-eab62e97a780?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Puissance', value: '60 W' },
      { key: 'Plage de température', value: '200 à 480 °C' },
      { key: 'Stabilité', value: '± 2 °C' },
      { key: 'Alimentation', value: '220–240 V AC, 50 Hz' },
    ],
  },
  {
    sku: 'EM-ELEC-003',
    name: 'Alimentation stabilisée 30 V / 5 A',
    brand: 'MCH',
    category: 'Électronique',
    description: 'Alimentation de laboratoire réglable avec protections intégrées.',
    price: 89500,
    stock: 0,
    image:
      'https://images.unsplash.com/photo-1581092335878-2d9ff86ca2bf?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Tension de sortie', value: '0 à 30 V DC' },
      { key: 'Courant de sortie', value: '0 à 5 A' },
      { key: 'Ondulation', value: '< 1 mV RMS' },
      { key: 'Protections', value: 'Surcharge et court-circuit' },
    ],
  },
  {
    sku: 'EM-ETEC-001',
    name: 'Disjoncteur modulaire 16 A, 1P+N',
    brand: 'Schneider Electric',
    category: 'Électrotechnique',
    description: 'Protection modulaire des circuits monophasés en installation résidentielle.',
    price: 8500,
    stock: 26,
    image:
      'https://images.unsplash.com/photo-1621905251918-48416bd8575a?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Courant nominal', value: '16 A' },
      { key: 'Nombre de pôles', value: '1P+N' },
      { key: 'Courbe de déclenchement', value: 'C' },
      { key: 'Pouvoir de coupure', value: '6 kA' },
      { key: 'Montage', value: 'Rail DIN 35 mm' },
    ],
  },
  {
    sku: 'EM-ETEC-002',
    name: 'Contacteur modulaire 25 A, 2P',
    brand: 'Legrand',
    category: 'Électrotechnique',
    description: 'Commande silencieuse des circuits d’éclairage et de chauffage.',
    price: 19500,
    stock: 4,
    image:
      'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Courant nominal', value: '25 A' },
      { key: 'Nombre de pôles', value: '2' },
      { key: 'Tension de bobine', value: '230 V AC, 50 Hz' },
      { key: 'Catégorie d’emploi', value: 'AC-7a' },
    ],
  },
  {
    sku: 'EM-ETEC-003',
    name: 'Onduleur line-interactive 1 000 VA',
    brand: 'APC',
    category: 'Électrotechnique',
    description: 'Alimentation de secours et régulation de tension pour équipements sensibles.',
    price: 112000,
    stock: 9,
    image:
      'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Puissance apparente', value: '1 000 VA / 600 W' },
      { key: 'Technologie', value: 'Line-interactive avec AVR' },
      { key: 'Tension d’entrée', value: '230 V AC' },
      { key: 'Autonomie indicative', value: 'Jusqu’à 8 minutes à mi-charge' },
      { key: 'Sorties', value: '4 prises secourues' },
    ],
  },
]
