import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { Client } from 'pg'

const rootUrl = new URL('../', import.meta.url)
const envPath = fileURLToPath(new URL('.env', rootUrl))
const schemaPath = fileURLToPath(new URL('supabase/complete_schema.sql', rootUrl))
const envResult = dotenv.config({ path: envPath })
if (envResult.error && envResult.error.code !== 'ENOENT') throw envResult.error

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL est absent de .env et de l’environnement.')

const connectionUrl = new URL(connectionString)
if (!['postgres:', 'postgresql:'].includes(connectionUrl.protocol)) {
  throw new Error('DATABASE_URL doit être une URL PostgreSQL.')
}

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
})

async function removeDatabaseUrl() {
  const contents = await readFile(envPath, 'utf8')
  const retainedLines = contents
    .split(/\r?\n/)
    .filter((line) =>
      /^(VITE_SITE_SUPABASE_URL|VITE_SITE_SUPABASE_ANON_KEY)\s*=/.test(line),
    )
  if (retainedLines.length !== 2) {
    throw new Error(
      'Initialisation confirmée, mais nettoyage .env annulé : variables VITE_SITE_SUPABASE attendues introuvables.',
    )
  }
  await writeFile(envPath, `${retainedLines.join('\n')}\n`, 'utf8')
}

async function initialize() {
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query(await readFile(schemaPath, 'utf8'))
    const [{ rows: categoryRows }, { rows: productRows }] = await Promise.all([
      client.query('select count(*)::text as count from public.categories'),
      client.query('select count(*)::text as count from public.products'),
    ])
    await client.query('COMMIT')

    console.log(`COUNT(*) categories: ${categoryRows[0].count}`)
    console.log(`COUNT(*) products: ${productRows[0].count}`)
    await removeDatabaseUrl()
    console.log('DATABASE_URL retiré de .env.')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    await client.end()
  }
}

initialize().catch((error) => {
  console.error(`Échec de l’initialisation PostgreSQL : ${error.message}`)
  process.exitCode = 1
})
