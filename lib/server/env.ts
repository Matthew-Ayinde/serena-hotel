import 'server-only'

const isProd = process.env.NODE_ENV === 'production'

function secret() {
  const s = process.env.AUTH_SECRET
  if (s && s.length >= 16) return s
  if (isProd && process.env.NEXT_PHASE !== 'phase-production-build') {
    console.error('[env] AUTH_SECRET is missing or too short. Set a long random value.')
  }
  return 'dev-only-secret-change-me-dev-only-secret'
}

export const env = {
  isProd,
  get siteUrl() {
    return (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
  },
  get mongoUri() {
    return process.env.MONGODB_URI || ''
  },
  get mongoDb() {
    return process.env.MONGODB_DB || 'serena_hms'
  },
  get authSecret() {
    return secret()
  },
  get cronSecret() {
    return process.env.CRON_SECRET || ''
  },
  admin: {
    get name() { return process.env.ADMIN_NAME || 'General Manager' },
    get email() { return (process.env.ADMIN_EMAIL || 'gm@serenahotelandsuites.ng').toLowerCase() },
    get password() { return process.env.ADMIN_PASSWORD || 'ChangeMe!2026' },
  },
  get seedStaffPassword() {
    return process.env.SEED_STAFF_PASSWORD || 'Welcome!2026'
  },
  get seedSample() {
    return process.env.SEED_SAMPLE_DATA !== 'false'
  },
  smtp: {
    get host() { return process.env.SMTP_HOST || 'smtp.gmail.com' },
    get port() { return Number(process.env.SMTP_PORT || 465) },
    get user() { return process.env.SMTP_USER || '' },
    get pass() { return (process.env.SMTP_PASS || '').replace(/\s+/g, '') },
    get from() { return process.env.MAIL_FROM || process.env.SMTP_USER || 'Serena Hotel and Suites <no-reply@localhost>' },
    get configured() { return !!(process.env.SMTP_USER && process.env.SMTP_PASS) },
  },
  get notifyEmail() {
    return process.env.HOTEL_NOTIFY_EMAIL || ''
  },
  get ablyKey() {
    return process.env.ABLY_API_KEY || ''
  },
  upstash: {
    get url() { return process.env.UPSTASH_REDIS_REST_URL || '' },
    get token() { return process.env.UPSTASH_REDIS_REST_TOKEN || '' },
  },
  paystack: {
    get secretKey() { return (process.env.PAYSTACK_SECRET_KEY || '').trim() },
    /** Only for tests against a mock server. */
    get apiBase() { return (process.env.PAYSTACK_API_BASE || 'https://api.paystack.co').replace(/\/$/, '') },
  },
  cloudinary: {
    get name() { return process.env.CLOUDINARY_CLOUD_NAME || '' },
    get key() { return process.env.CLOUDINARY_API_KEY || '' },
    get secret() { return process.env.CLOUDINARY_API_SECRET || '' },
    get configured() { return !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) },
  },
}
