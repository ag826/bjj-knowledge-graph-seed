const pages = process.env.GITHUB_PAGES === '1';
const config = {
  devIndicators: false,
  experimental: { cpus: 2 },
  ...(pages ? {
    output: 'export',
    basePath: '/bjj-knowledge-graph-seed',
    trailingSlash: true,
    images: { unoptimized: true }
  } : {})
};
export default config;
