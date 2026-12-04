/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Keep the database driver outside the bundle (recommended for Mongoose on the server)
  serverExternalPackages: ["mongoose"],
};

export default nextConfig;
