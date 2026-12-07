import type { NextConfig } from 'next';
import { lesEntetes } from './lib/les-entetes';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  // Les en-têtes de sécurité (lib/les-entetes.ts) : la console jamais encadrée, les apps servies si.
  headers: async () => lesEntetes(),
  // Une photo (8 Mo au plus, `lib/images/la-photo-fournie.ts`) ou une vidéo (60 Mo au plus, `lib/images/la-video.ts`) fournie
  // dans « Gérer le contenu » passe par un geste du serveur.
  // Le middleware reçoit une copie du corps, tronquée à 10 Mo par défaut : une vidéo plus lourde arrivait coupée.
  experimental: { serverActions: { bodySizeLimit: '61mb' }, middlewareClientMaxBodySize: '61mb' },
};

export default nextConfig;
