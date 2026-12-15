import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { Client } from 'pg'

const rootUrl = new URL('../', import.meta.url)
const envPath = fileURLToPath(new URL('.env', rootUrl))
const schemaPath = fileURLToPath(new URL('supabase/complete_schema.sql', rootUrl))
const envResult = dotenv.config({ path: envPath })
if (envResult.error) throw envResult.error

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL est absent de .env.')
}

const connectionUrl = new URL(connectionString)
if (!['postgres:', 'postgresql:'].includes(connectionUrl.protocol)) {
  throw new Error('DATABASE_URL doit être une URL PostgreSQL.')
}

const categories = [
  { name: 'Informatique', slug: 'informatique', displayOrder: 1 },
  { name: 'Électronique', slug: 'electronique', displayOrder: 2 },
  { name: 'Électrotechnique', slug: 'electrotechnique', displayOrder: 3 },
]

const products = [
  {
    sku: 'EM-INFO-001',
    name: 'Ordinateur portable ThinkPad E14',
    brand: 'Lenovo',
    categorySlug: 'informatique',
    priceFcfa: 525000,
    stock: 8,
    description: 'Portable professionnel 14 pouces pour la bureautique et le multitâche.',
    imageUrl:
      'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Processeur', value: 'Intel Core i5, 12e génération' },
      { key: 'Mémoire vive', value: '16 Go' },
      { key: 'Stockage', value: 'SSD NVMe 512 Go' },
      { key: 'Écran', value: '14 pouces Full HD' },
    ],
  },
  {
    sku: 'EM-INFO-002',
    name: 'SSD portable T7 1 To',
    brand: 'Samsung',
    categorySlug: 'informatique',
    priceFcfa: 72000,
    stock: 14,
    description: 'Stockage externe compact USB-C pour sauvegardes et transferts rapides.',
    imageUrl:
      'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Capacité', value: '1 To' },
      { key: 'Interface', value: 'USB 3.2 Gen 2, USB-C' },
      { key: 'Débit maximal', value: 'Jusqu’à 1 050 Mo/s' },
    ],
  },
  {
    sku: 'EM-ELEC-001',
    name: 'Multimètre numérique TRMS UT61E+',
    brand: 'UNI-T',
    categorySlug: 'electronique',
    priceFcfa: 48500,
    stock: 11,
    description: 'Multimètre de précision pour le diagnostic et la maintenance électronique.',
    imageUrl:
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Mesures', value: 'Tension AC/DC, courant, résistance' },
      { key: 'Précision', value: 'True RMS' },
      { key: 'Sécurité', value: 'CAT III 1 000 V' },
    ],
  },
  {
    sku: 'EM-ELEC-002',
    name: 'Station de soudage numérique 60 W',
    brand: 'YIHUA',
    categorySlug: 'electronique',
    priceFcfa: 42000,
    stock: 6,
    description: 'Station à température réglable pour les travaux de soudure électronique.',
    imageUrl:
      'https://images.unsplash.com/photo-1581092921461-eab62e97a780?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Puissance', value: '60 W' },
      { key: 'Plage de température', value: '200 à 480 °C' },
      { key: 'Alimentation', value: '220–240 V AC' },
    ],
  },
  {
    sku: 'EM-ETEC-001',
    name: 'Disjoncteur modulaire 16 A, 1P+N',
    brand: 'Schneider Electric',
    categorySlug: 'electrotechnique',
    priceFcfa: 8500,
    stock: 32,
    description: 'Protection modulaire pour circuit monophasé en installation résidentielle.',
    imageUrl:
      'https://images.unsplash.com/photo-1621905251918-48416bd8575a?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Courant nominal', value: '16 A' },
      { key: 'Nombre de pôles', value: '1P+N' },
      { key: 'Courbe', value: 'C' },
      { key: 'Montage', value: 'Rail DIN 35 mm' },
    ],
  },
  {
    sku: 'EM-ETEC-002',
    name: 'Contacteur modulaire 25 A, 2P',
    brand: 'Legrand',
    categorySlug: 'electrotechnique',
    priceFcfa: 19500,
    stock: 9,
    description: 'Contacteur modulaire pour la commande de circuits d’éclairage et de chauffage.',
    imageUrl:
      'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Courant nominal', value: '25 A' },
      { key: 'Nombre de pôles', value: '2' },
      { key: 'Tension de bobine', value: '230 V AC' },
    ],
  },
]

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
})

async function removeDatabaseSecrets() {
  const contents = await readFile(envPath, 'utf8')
  const retainedLines = contents
    .split(/\r?\n/)
    .filter((line) => /^(VITE_SUPABASE_URL|VITE_SUPABASE_ANON_KEY)\s*=/.test(line))
  if (retainedLines.length !== 2) {
    throw new Error('COUNT confirmé, mais nettoyage .env annulé : variables VITE attendues introuvables.')
  }
  await writeFile(envPath, `${retainedLines.join('\n')}\n`, 'utf8')
}

async function run() {
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query(await readFile(schemaPath, 'utf8'))

    for (const category of categories) {
      await client.query(
        `insert into public.categories (name, slug, display_order)
         values ($1, $2, $3)
         on conflict do nothing`,
        [category.name, category.slug, category.displayOrder],
      )
    }

    for (const product of products) {
      const { rows: categoryRows } = await client.query(
        'select id from public.categories where slug = $1',
        [product.categorySlug],
      )
      if (!categoryRows[0]) {
        throw new Error(`Catégorie introuvable : ${product.categorySlug}`)
      }

      await client.query(
        `insert into public.products (
           sku, name, brand, category_id, price_fcfa, stock,
           short_description, image_url, specs, is_active
         )
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, true)
         on conflict do nothing`,
        [
          product.sku,
          product.name,
          product.brand,
          categoryRows[0].id,
          product.priceFcfa,
          product.stock,
          product.description,
          product.imageUrl,
          JSON.stringify(product.specs),
        ],
      )
    }

    const [{ rows: categoryCount }, { rows: productCount }] = await Promise.all([
      client.query('select count(*)::text as count from public.categories'),
      client.query('select count(*)::text as count from public.products'),
    ])
    await client.query('COMMIT')

    console.log(`COUNT(*) categories: ${categoryCount[0].count}`)
    console.log(`COUNT(*) products: ${productCount[0].count}`)
    await removeDatabaseSecrets()
    console.log('DATABASE_URL et SUPABASE_SERVICE_ROLE_KEY supprimés de .env.')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    await client.end()
  }
}

run().catch((error) => {
  console.error(`Échec de la configuration PostgreSQL : ${error.message}`)
  process.exitCode = 1
})
