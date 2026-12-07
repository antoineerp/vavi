# syntax=docker/dockerfile:1
# L'image de vavi : le serveur Next (sortie autonome) et le gabarit des apps,
# et npm pour l'atelier (qui installe et construit chaque app). Les NEXT_PUBLIC_* sont figés au build (Next les inscrit
# dans le code) : ils arrivent en arguments de build, jamais un secret ; les secrets sont posés chez l'hébergeur.
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_APP_URL
ARG VAVI_VERSION=inconnue
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
# La clé des gestes du serveur, la même à chaque build (`.github/workflows/deployer.yml`) : un bouton d'une page ouverte
# avant un déploiement reste reconnu. Un secret de build, jamais une couche de l'image ; absente, Next en tire une au hasard.
RUN --mount=type=secret,id=cle_des_gestes \
  if [ -s /run/secrets/cle_des_gestes ]; then export NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat /run/secrets/cle_des_gestes)"; fi; pnpm build

FROM node:22-bookworm-slim
WORKDIR /app
# bubblewrap : le bac à sable où tsc et vite construisent chaque app (lib/atelier/le-bac-a-sable.ts).
RUN apt-get update && apt-get install -y --no-install-recommends bubblewrap && rm -rf /var/lib/apt/lists/*
# Chromium par Playwright : le pré-rendu des pages publiques (lib/seo/le-pre-rendu.ts), avec son propre bac à sable, sous
# l'utilisateur node. Hors des dépendances de vavi : chargé à l'exécution par VAVI_PLAYWRIGHT.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright VAVI_PLAYWRIGHT=/opt/playwright/node_modules/playwright
RUN mkdir -p /opt/playwright && cd /opt/playwright && npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1.49.1 \
  && npx playwright install --with-deps chromium && rm -rf /var/lib/apt/lists/* /root/.npm && chmod -R a+rX /ms-playwright
# Les voix et le montage vidéo des apps (lib/capacites/la-voix.ts, le-montage.ts ; 29/11) : ffmpeg et la police des
# bandeaux, sherpa-onnx et deux modèles de synthèse LIBRES, posés hors des dépendances de vavi (chargés par VAVI_VOIX) :
# Kokoro multi-langue (Apache 2.0) et Piper fr_FR « upmc » (voix d'homme française ; données UPMC sous CC BY-SA 4.0).
# Ce que seul le chinois lit est retiré.
ENV VAVI_VOIX=/opt/voix
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core bzip2 curl ca-certificates \
  && mkdir -p /opt/voix && cd /opt/voix && npm init -y >/dev/null && npm install --no-audit --no-fund sherpa-onnx-node@1.13.8 \
  && curl -fsSL https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2 | tar -xj \
  && curl -fsSL https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-fr_FR-upmc-medium.tar.bz2 | tar -xj \
  && rm -rf kokoro-multi-lang-v1_0/dict kokoro-multi-lang-v1_0/lexicon-zh.txt kokoro-multi-lang-v1_0/lexicon-gb-en.txt kokoro-multi-lang-v1_0/*-zh.fst \
  && test -f kokoro-multi-lang-v1_0/model.onnx && test -f vits-piper-fr_FR-upmc-medium/fr_FR-upmc-medium.onnx \
  && apt-get purge -y bzip2 curl && rm -rf /var/lib/apt/lists/* /root/.npm && chmod -R a+rX /opt/voix
ARG VAVI_VERSION=inconnue
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 VAVI_VERSION=$VAVI_VERSION VAVI_DEPENDANCES_DES_APPS=/tmp/vavi-dependances-des-apps
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# Les images de la page d'accueil (`public/accueil`) : la sortie autonome de Next ne copie pas `public`.
COPY --from=build /app/public ./public
COPY --from=build /app/squelette/gabarit ./squelette/gabarit
USER node
EXPOSE 3000
CMD ["node", "server.js"]
