# --- Build ---
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Öffentliche Supabase-Werte kommen aus der eingecheckten .env (Live) bzw. .env.dev (Dev-Umgebung,
# BUILD_MODE=dev aus fly.dev.toml)
ARG BUILD_MODE=production
RUN npm run build -- --mode "$BUILD_MODE"

# --- Auslieferung (nur statische Dateien) ---
FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
