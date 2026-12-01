import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Disable React Strict Mode double-mount in dev so Privy's single-use OAuth callback codes
  // (?privy_oauth_code=...) are never exchanged twice on localhost.
  reactStrictMode: false,
};

export default nextConfig;
