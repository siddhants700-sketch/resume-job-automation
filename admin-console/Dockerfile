FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate && pnpm install --prod --frozen-lockfile
COPY server.mjs ./
COPY public ./public
ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000
USER node
EXPOSE 10000
CMD ["node", "server.mjs"]
