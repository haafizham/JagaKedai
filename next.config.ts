import type { NextConfig } from 'next'
const config: NextConfig = {
  poweredByHeader: false,
  experimental: { cpus: 2 },
  serverExternalPackages: ['pg'],
  async headers() {
    return [{source: '/:path*', headers: [
      {key:'X-Content-Type-Options',value:'nosniff'},

      {key:'Content-Security-Policy',value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"},
    ]},{source:'/:rest((?!api/health$).*)',headers:[{key:'Referrer-Policy',value:'no-referrer'}]}]
  }
}
export default config
