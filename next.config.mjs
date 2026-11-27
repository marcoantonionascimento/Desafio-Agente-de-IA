/** @type {import('next').NextConfig} */
const appUrlHost = (() => {
  try {
    return process.env.APP_URL ? new URL(process.env.APP_URL).hostname : null;
  } catch {
    return null;
  }
})();

const nextConfig = {
  serverExternalPackages: ['pg', 'firebase-admin'],
  allowedDevOrigins: [
    '**.run.app',
    '**.aistudio.google.com',
    '**.googleusercontent.com',
    '**.usercontent.goog',
    'localhost',
    '127.0.0.1',
    ...(appUrlHost ? [appUrlHost] : []),
  ],
};

export default nextConfig;
