import { webAppMode } from './web-app-switch.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  // The web app's pages are named *.web.tsx, so with it switched off Next does not see them at all.
  pageExtensions: webAppMode() === 'off' ? ['tsx', 'ts'] : ['web.tsx', 'tsx', 'ts'],
  // A real boolean: the text "false" would count as true.
  compiler: { define: { __DEV__: process.env.NODE_ENV !== "production" } },
  // The web app reuses the mobile app's shared modules; these point their phone-only imports at web versions.
  turbopack: {
    resolveAlias: {
      "react-native": "./src/shims/react-native.ts",
      "@react-native-async-storage/async-storage": "./src/shims/async-storage.ts",
      "react-native-nitro-image": "./src/shims/nitro-image.ts",
    },
  },
};
export default nextConfig;
