const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['192.168.56.1'],
  async redirects() {
    return [
      {
        source: '/dashboard/websites/mastertemp/manage-entreprise-informations/:path*',
        destination: '/dashboard/websites/mastertemp/collections/siteContent',
        permanent: true,
      },
      {
        source: '/dashboard/websites/mastertrmp',
        destination: '/dashboard/websites/mastertemp',
        permanent: true,
      },
      {
        source: '/dashboard/websites/mastertrmp/:path*',
        destination: '/dashboard/websites/mastertemp/:path*',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
