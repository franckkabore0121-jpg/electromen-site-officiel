import { readFile } from 'node:fs/promises'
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

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
})

async function run() {
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query(await readFile(schemaPath, 'utf8'))

    const [{ rows: categoryCount }, { rows: productCount }] = await Promise.all([
      client.query('select count(*)::text as count from public.categories'),
      client.query('select count(*)::text as count from public.products'),
    ])
    await client.query('COMMIT')

    console.log(`COUNT(*) categories: ${categoryCount[0].count}`)
    console.log(`COUNT(*) products: ${productCount[0].count}`)
    console.log('Aucune donnée produit de démonstration n’a été créée.')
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
