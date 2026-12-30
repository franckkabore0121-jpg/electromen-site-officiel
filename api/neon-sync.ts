import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'

interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse
  json(body: Record<string, string>): ApiResponse
}

function isAuthorized(request: IncomingMessage, expectedSecret: string) {
  const authorization = request.headers.authorization
  const match = typeof authorization === 'string'
    ? /^Bearer ([^\s]+)$/i.exec(authorization)
    : null
  if (!match) {
    return false
  }

  const provided = Buffer.from(match[1])
  const expected = Buffer.from(expectedSecret)
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}

export default async function handler(request: IncomingMessage, response: ApiResponse) {
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Content-Type', 'application/json; charset=utf-8')

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    return response.status(405).json({ error: 'Méthode non autorisée.' })
  }

  const syncSecret = process.env.NEON_SYNC_SECRET
  if (!syncSecret || syncSecret.length < 32) {
    return response.status(503).json({ error: 'Le pont Neon n’est pas disponible.' })
  }
  if (!isAuthorized(request, syncSecret)) {
    return response.status(401).json({ error: 'Authentification requise.' })
  }

  const connectionString = process.env.NEON_DATABASE_URL?.trim()
  if (!connectionString) {
    return response.status(503).json({ error: 'La connexion Neon n’est pas configurée.' })
  }

  let pool: Pool
  try {
    const parsedUrl = new URL(connectionString)
    if (!['postgres:', 'postgresql:'].includes(parsedUrl.protocol)) {
      return response.status(503).json({ error: 'L’URL Neon doit utiliser le protocole PostgreSQL.' })
    }
    pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: true },
      connectionTimeoutMillis: 5000,
      max: 1,
    })
  } catch (error) {
    console.error('Configuration Neon invalide.', error)
    return response.status(503).json({ error: 'La configuration Neon est invalide.' })
  }

  try {
    const client = await pool.connect()
    try {
      await client.query('select 1')
    } finally {
      client.release()
    }
    return response.status(200).json({ status: 'ready' })
  } catch (error) {
    console.error('Échec du contrôle de connexion Neon.', error)
    return response.status(502).json({ error: 'Connexion au service Neon impossible.' })
  } finally {
    await pool.end().catch((error: unknown) => {
      console.error('Impossible de fermer le pool Neon.', error)
    })
  }
}
