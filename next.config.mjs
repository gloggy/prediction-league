/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Keep the client router cache of already-visited pages warm: revisiting a
    // screen you saw in the last 30s (back button, re-tapping a tab, bouncing
    // between שוק / ליגה / מה הדיבור?) renders instantly from cache instead of
    // hitting the server again. Mutations still call revalidatePath, which busts
    // the cache, so freshly-changed data is never shown stale.
    staleTimes: { dynamic: 30, static: 180 },
  },
};

export default nextConfig;
