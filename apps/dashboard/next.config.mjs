/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@webassist/core", "@webassist/database", "@webassist/types", "@webassist/validation"],
};

export default nextConfig;
