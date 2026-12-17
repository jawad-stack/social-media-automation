/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    const backendOrigin = (process.env.BACKEND_INTERNAL_URL || 'http://localhost:5000').replace(
      /\/$/,
      ''
    );
    return [
      {
        source: '/api/:path*',
        destination: `${backendOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
