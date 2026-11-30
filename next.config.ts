import type { NextConfig } from "next";
import { desligadosDe, redirecionamentos } from "./src/lib/recursos";

const nextConfig: NextConfig = {
  // Pasta .next/standalone para a imagem Docker; a Vercel ignora esta opção.
  output: "standalone",
  cacheComponents: true,
  // Recursos escondidos na apresentação voltam para o início antes de renderizar.
  redirects: async () => redirecionamentos(desligadosDe(process.env.NEXT_PUBLIC_RECURSOS_DESLIGADOS)),
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
