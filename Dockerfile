FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends clamav clamav-freshclam ca-certificates gosu && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY vendor vendor
COPY *.js start.sh ./
COPY public public
COPY catalog catalog
RUN chmod -R a+rX /app
ENV NODE_ENV=production DATA_DIR=/data
CMD ["sh", "start.sh"]
