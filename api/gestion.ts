import type { IncomingMessage, ServerResponse } from 'node:http'
import { applySecurityHeaders, sendJson } from './_gestion/_shared.js'
import authLoginHandler from './_gestion/auth/login.js'
import authMeHandler from './_gestion/auth/me.js'
import authStatusHandler from './_gestion/auth/status.js'
import decisionsHandler from './_gestion/decisions.js'
import financeHandler from './_gestion/finance.js'
import healthHandler from './_gestion/health.js'
import investmentsDecisionHandler from './_gestion/investments/decision.js'
import investorsHandler from './_gestion/investors.js'
import logsHandler from './_gestion/logs.js'
import managersHandler from './_gestion/managers.js'
import ordersStatusHandler from './_gestion/orders/status.js'
import paymentsActionHandler from './_gestion/payments/action.js'
import productsHandler from './_gestion/products.js'
import stocksHandler from './_gestion/stocks.js'
import syncInvestorHandler from './_gestion/sync/investor.js'
import treasuryHandler from './_gestion/treasury.js'

type RouteHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void> | void

const ROUTES: Record<string, RouteHandler> = {
  'auth/login': authLoginHandler,
  'auth/me': authMeHandler,
  'auth/status': authStatusHandler,
  decisions: decisionsHandler,
  finance: financeHandler,
  health: healthHandler,
  'investments/decision': investmentsDecisionHandler,
  investors: investorsHandler,
  logs: logsHandler,
  managers: managersHandler,
  'orders/status': ordersStatusHandler,
  'payments/action': paymentsActionHandler,
  products: productsHandler,
  stocks: stocksHandler,
  'sync/investor': syncInvestorHandler,
  treasury: treasuryHandler,
}

function normalizeRouteKey(raw: string): string {
  return raw
    .trim()
    .replace(/^\/+/, '')
    .replace(/^api\/gestion\/?/i, '')
    .replace(/\/+$/, '')
}

function resolveRouteFromRequest(req: IncomingMessage): {
  routeKey: string
  normalizedUrl: string
} {
  const parsed = new URL(req.url ?? '/api/gestion', 'http://localhost')
  const queryPath = parsed.searchParams.get('__path') ?? ''

  // Remove internal rewrite param before forwarding req.url to sub-handlers.
  parsed.searchParams.delete('__path')
  const remainingQuery = parsed.searchParams.toString()

  let routeKey = ''
  if (queryPath) {
    routeKey = normalizeRouteKey(queryPath)
  } else {
    routeKey = normalizeRouteKey(parsed.pathname)
  }

  const normalizedPathname = routeKey ? `/api/gestion/${routeKey}` : '/api/gestion'
  const normalizedUrl = remainingQuery
    ? `${normalizedPathname}?${remainingQuery}`
    : normalizedPathname

  return { routeKey, normalizedUrl }
}

/**
 * Single consolidated Vercel Serverless Function router for all /api/gestion/* endpoints.
 * Keeps total deployed Serverless Functions well under Vercel Hobby's 12-function limit
 * (only api/gestion.ts + api/neon-sync.ts = 2 functions total).
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  applySecurityHeaders(req, res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  try {
    const { routeKey, normalizedUrl } = resolveRouteFromRequest(req)
    req.url = normalizedUrl

    if (!routeKey) {
      sendJson(res, 200, {
        ok: true,
        router: 'api/gestion',
        routes: Object.keys(ROUTES).sort(),
      })
      return
    }

    const target = ROUTES[routeKey]
    if (!target) {
      sendJson(res, 404, {
        error: `Route /api/gestion/${routeKey} introuvable.`,
        availableRoutes: Object.keys(ROUTES).sort(),
      })
      return
    }

    await target(req, res)
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne du routeur /api/gestion.',
    })
  }
}
