# ─── Stage 1: base ────────────────────────────────────────────────────────────
FROM node:26-alpine AS base
# corepack is no longer bundled with Node from this image onward — install
# pnpm directly via npm (still bundled) instead of enabling/activating it.
RUN npm install -g pnpm@10.30.1
WORKDIR /repo

# ─── Stage 2: install ─────────────────────────────────────────────────────────
FROM base AS install
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/

RUN pnpm install --frozen-lockfile

# ─── Stage 3: build ───────────────────────────────────────────────────────────
FROM base AS build

# Build-time args injected by the Docker workflow (e.g. from docker/metadata-action)
ARG VITE_APP_VERSION=dev
ARG VITE_APP_REPO_URL=

# Expose as env vars so Vite picks them up during the build
ENV VITE_APP_VERSION=$VITE_APP_VERSION
ENV VITE_APP_REPO_URL=$VITE_APP_REPO_URL

COPY --from=install /repo/node_modules ./node_modules
COPY --from=install /repo/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=install /repo/apps/web/node_modules ./apps/web/node_modules

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

# Build shared package first (web imports types from @roomer/shared)
RUN pnpm --filter @roomer/shared build

# Build the React SPA. Vite outputs to apps/web/dist.
RUN pnpm --filter @roomer/web build

# ─── Stage 4: runner ──────────────────────────────────────────────────────────
# Use nginx to serve the static bundle and proxy /api to the API service.
# This variant of the official image runs as the unprivileged nginx user (uid
# 101) and already includes envsubst.
FROM nginxinc/nginx-unprivileged:1.31-alpine AS runner

USER root

# nginx's default mime.types predates .mjs — add it to the javascript entry
RUN sed -i '/application\/javascript/s/js;/js mjs;/' /etc/nginx/mime.types

# Copy the built SPA
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html

# Copy the nginx template. The entrypoint substitutes ${API_URL} at runtime
# and writes the final config before nginx starts.
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template

# Remove the default nginx config, and let the entrypoint below write the
# generated files without root.
RUN rm /etc/nginx/conf.d/default.conf && \
    mkdir -p /etc/nginx/snippets && \
    chown nginx /etc/nginx/conf.d /etc/nginx/snippets

USER 101

# Port nginx listens on. Docker lets an unprivileged user bind port 80, so that
# stays the default and existing compose files keep working. Kubernetes may not,
# so the Helm chart sets 8080.
ENV LISTEN_PORT=80
EXPOSE 80

# Substitute environment variables in the nginx template, then start nginx.
# API_URL defaults to http://api:3001 (the docker-compose service name).
ENV API_URL=http://api:3001
# Space- or comma-separated CIDRs of any proxy sitting IN FRONT of this nginx
# (ingress controller, cloud LB, CDN), used to resolve the real client IP. Empty
# by default: clients reach this nginx directly, so $remote_addr is already the
# client and no X-Forwarded-For sent to us may be trusted.
ENV TRUSTED_PROXY_CIDRS=""
CMD ["/bin/sh", "-c", \
    ": > /etc/nginx/snippets/realip.conf && \
     for cidr in $(echo \"$TRUSTED_PROXY_CIDRS\" | tr ',' ' '); do \
       echo \"set_real_ip_from $cidr;\" >> /etc/nginx/snippets/realip.conf; \
     done && \
     envsubst '${API_URL} ${LISTEN_PORT}' < /etc/nginx/templates/default.conf.template \
     > /etc/nginx/conf.d/default.conf && nginx -g 'daemon off;'"]
