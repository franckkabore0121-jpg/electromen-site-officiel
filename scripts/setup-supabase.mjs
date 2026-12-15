import { createClient } from '@supabase/supabase-js'

function requiredEnv(name) {
  const value = process.env[name]?.trim()
  if (!value || value.startsWith('COLLE_ICI_')) {
    throw new Error(`Configurez ${name} dans .env avant de lancer ce script.`)
  }
  return value
}

function isMissingTable(error) {
  return (
    error &&
    (error.code === 'PGRST205' ||
      error.code === '42P01' ||
      /could not find the table|relation .* does not exist/i.test(error.message))
  )
}

function throwIfInvalidServiceKey(error) {
  if (/invalid api key/i.test(error?.message ?? '')) {
    throw new Error(
      'Supabase rejette SUPABASE_SERVICE_ROLE_KEY. Vérifiez qu’il s’agit de la clé secrète/service role complète de ce projet, et non de la clé anon.',
    )
  }
  if (error) throw error
}

const categorySeed = [
  { name: 'Informatique', slug: 'informatique', display_order: 1 },
  { name: 'Électronique', slug: 'electronique', display_order: 2 },
  { name: 'Électrotechnique', slug: 'electrotechnique', display_order: 3 },
]

const productSeed = [
  {
    sku: 'EM-INFO-001',
    name: 'Ordinateur portable ThinkPad E14',
    brand: 'Lenovo',
    category_slug: 'informatique',
    price_fcfa: 525000,
    stock: 8,
    short_description: 'Portable professionnel 14 pouces pour la bureautique et le multitâche.',
    image_url:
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
    category_slug: 'informatique',
    price_fcfa: 72000,
    stock: 14,
    short_description: 'Stockage externe compact USB-C pour sauvegardes et transferts rapides.',
    image_url:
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
    category_slug: 'electronique',
    price_fcfa: 48500,
    stock: 11,
    short_description: 'Multimètre de précision pour le diagnostic et la maintenance électronique.',
    image_url:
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
    category_slug: 'electronique',
    price_fcfa: 42000,
    stock: 6,
    short_description: 'Station à température réglable pour les travaux de soudure électronique.',
    image_url:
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
    category_slug: 'electrotechnique',
    price_fcfa: 8500,
    stock: 32,
    short_description: 'Protection modulaire pour circuit monophasé en installation résidentielle.',
    image_url:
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
    category_slug: 'electrotechnique',
    price_fcfa: 19500,
    stock: 9,
    short_description: 'Contacteur modulaire pour la commande de circuits d’éclairage et de chauffage.',
    image_url:
      'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=900&q=85',
    specs: [
      { key: 'Courant nominal', value: '25 A' },
      { key: 'Nombre de pôles', value: '2' },
      { key: 'Tension de bobine', value: '230 V AC' },
    ],
  },
]

async function setup() {
  process.loadEnvFile(new URL('../.env', import.meta.url))

  const supabaseUrl = requiredEnv('VITE_SUPABASE_URL')
  const anonKey = requiredEnv('VITE_SUPABASE_ANON_KEY')
  const serviceRoleKey = requiredEnv('SUPABASE_SERVICE_ROLE_KEY')
  const projectUrl = new URL(supabaseUrl)

  if (
    projectUrl.protocol !== 'https:' ||
    !/^[a-z0-9-]+\.supabase\.co$/i.test(projectUrl.hostname)
  ) {
    throw new Error('VITE_SUPABASE_URL doit être l’URL d’un projet Supabase hébergé.')
  }

  const publicClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const [categoryCheck, productCheck] = await Promise.all([
    publicClient.from('categories').select('id').limit(1),
    publicClient.from('products').select('id').limit(1),
  ])
  const missingTableError = [categoryCheck.error, productCheck.error].find(isMissingTable)

  if (missingTableError) {
    throw new Error(
      'L’API REST Supabase ne peut pas créer les tables (DDL). ' +
        'Collez supabase/complete_schema.sql dans le SQL Editor de Supabase, exécutez-le, puis relancez node scripts/setup-supabase.mjs.',
    )
  }
  if (categoryCheck.error) throw categoryCheck.error
  if (productCheck.error) throw productCheck.error

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: categories, error: categoryError } = await adminClient
    .from('categories')
    .upsert(categorySeed, { onConflict: 'slug' })
    .select('id, slug')
  throwIfInvalidServiceKey(categoryError)

  const categoryIds = new Map(categories.map(({ id, slug }) => [slug, id]))
  const productRows = productSeed.map(({ category_slug, ...product }) => {
    const categoryId = categoryIds.get(category_slug)
    if (!categoryId) throw new Error(`Catégorie introuvable après insertion : ${category_slug}`)
    return { ...product, category_id: categoryId, is_active: true }
  })

  const { data: products, error: productError } = await adminClient
    .from('products')
    .upsert(productRows, { onConflict: 'sku' })
    .select('sku')
  throwIfInvalidServiceKey(productError)

  console.log(
    `${categories.length} catégories et ${products.length} produits actifs insérés ou mis à jour dans Supabase.`,
  )
}

setup().catch((error) => {
  console.error(`Échec de la configuration Supabase : ${error.message}`)
  process.exitCode = 1
})
