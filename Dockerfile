# Debian (glibc) base: onnxruntime has no musl build.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# CPU inference only: skip the ~500 MB CUDA download.
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 3003
# Migrations, seed and ingestion are idempotent, so they run on every start.
CMD ["sh", "-c", "npm run setup && npm start"]
