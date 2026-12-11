# ============================================================================
#  zS WoodStore - Imagen Docker
# ============================================================================
#  Etapa 1 (build): compila la app Angular con Node.
#  Etapa 2 (runtime): sirve solo los archivos compilados con Nginx, sin Node,
#  sin codigo fuente y como usuario sin privilegios (no root), en el puerto 8080.
#
#  Construir (usa src/environments/environment.production.ts):
#    docker build -t woodstore:1.0 .
#  O indicando el proyecto de Supabase:
#    docker build -t woodstore:1.0 --build-arg SUPABASE_URL=https://xxxx.supabase.co \
#      --build-arg SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx .
#  (La publishable key es publica por diseno; NUNCA pasar la service_role/secret key.)
# ============================================================================

# ---------- Etapa 1: compilar ----------
FROM node:22-alpine AS build
WORKDIR /app

# Primero solo las dependencias (se aprovecha la cache si no cambian)
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps --no-audit --no-fund

# Luego el codigo y la compilacion de produccion
COPY . .
ARG SUPABASE_URL=""
ARG SUPABASE_PUBLISHABLE_KEY=""
RUN SUPABASE_URL="$SUPABASE_URL" SUPABASE_PUBLISHABLE_KEY="$SUPABASE_PUBLISHABLE_KEY" npm run write-env \
 && npm run build:prod \
 && test -f docs/browser/index.html

# ---------- Etapa 2: servir ----------
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime

LABEL org.opencontainers.image.title="zS WoodStore" \
      org.opencontainers.image.description="Inventario WoodStore (Angular + Supabase) servido con Nginx sin privilegios"

COPY deploy/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/docs/browser /usr/share/nginx/html

# La imagen base ya corre como el usuario "nginx" (uid 101), nunca como root
USER 101
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
