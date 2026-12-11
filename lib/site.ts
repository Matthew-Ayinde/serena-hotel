/**
 * The public base URL (no trailing slash), used in emails, links, metadata and the sitemap.
 *
 * 1. NEXT_PUBLIC_SITE_URL, unless it points at localhost on a Vercel deployment (copied from .env.example).
 * 2. On Vercel: the project's production domain for production deployments, otherwise the branch or deployment URL.
 * 3. http://localhost:3000 for local development.
 */
export function siteUrl(): string {
  const onVercel = !!process.env.VERCEL
  const configured = process.env.NEXT_PUBLIC_SITE_URL
  if (configured && !(onVercel && /localhost|127\.0\.0\.1/.test(configured))) return clean(configured)

  const host =
    (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
    process.env.VERCEL_BRANCH_URL ||
    process.env.VERCEL_URL
  if (host) return clean(`https://${host}`)

  return 'http://localhost:3000'
}

const clean = (url: string) => url.trim().replace(/\/+$/, '')
