import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  // A página de links é lida do disco: incluir o ficheiro no servidor
  outputFileTracingIncludes: { "/links": ["./app/links/page.html"] },
  // A chave pública da Supabase fica guardada na Vercel como SUPABASE_ANON_KEY e é passada ao browser aqui
  env: {
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "",
  },
};

export default nextConfig;
