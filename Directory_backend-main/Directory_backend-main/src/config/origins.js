// The websites allowed to call this server from a browser.
// On the live server the main domain is always allowed, so a leftover setting can't lock people out of their own site.
const MAIN_SITE_ORIGINS = ['https://lokallens.co', 'https://www.lokallens.co'];

export const allowedOrigins = (config) => [...new Set([
  config.CLIENT_URL,
  config.CLIENT_URL_2,
  ...(config.NODE_ENV === 'production' ? MAIN_SITE_ORIGINS : []),
].filter(Boolean))];
