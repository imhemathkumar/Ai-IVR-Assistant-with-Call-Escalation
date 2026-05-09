/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  httpAgentOptions: {
    keepAlive: true,
    maxSockets: 50,
    maxFreeSockets: 10,
    timeout: 60000,
    freeSocketTimeout: 30000,
  },
  onDemandEntries: {
    maxInactiveAge: 30000,
    pagesBufferLength: 5,
  },
}

export default nextConfig
