import { createClient } from '@supabase/supabase-js'

function requiredEnv(name) {
  const value = process.env[name]?.trim()
  if (!value || value.startsWith('COLLE_ICI_')) {
    throw new Error(`Configurez ${name} dans .env avant de lancer ce script.`)
  }
  return value
}

async function verifyProductsTable() {
  process.loadEnvFile(new URL('../.env', import.meta.url))

  const supabaseUrl = requiredEnv('VITE_SITE_SUPABASE_URL')
  const anonKey = requiredEnv('VITE_SITE_SUPABASE_ANON_KEY')
  const client = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { error } = await client.from('products').select('*').limit(1)
  if (error) {
    console.error('Détail erreur Supabase:', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    })
    throw new Error(`Impossible de vérifier public.products : [${error.code ?? 'UNKNOWN'}] ${error.message}`)
  }
  console.log('La table public.products est accessible. Aucune donnée produit n’a été créée.')
}

verifyProductsTable().catch((error) => {
  console.error(`Échec de la vérification Supabase : ${error.message}`)
  process.exitCode = 1
})
