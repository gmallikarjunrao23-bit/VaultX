FROM node:24-bookworm-slim AS design
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends librsvg2-bin ffmpeg fontconfig && rm -rf /var/lib/apt/lists/*
COPY fonts/ /usr/local/share/fonts/vaultx/
RUN fc-cache -f && fc-match "DM Serif Display" | grep -i dmserifdisplay && fc-match "Space Grotesk" | grep -i space
COPY artwork*.png banners.js package.json ./
RUN node banners.js
COPY *.js ./
COPY catalog catalog
COPY public/hero.png public/hero.png
COPY tests tests
RUN node tests/core.test.js && CHECK_CARDS=1 node tests/telegram.js

FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends clamav clamav-freshclam ca-certificates gosu && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY server.js core.js native.js telegram.js operations.js backup.js start.sh ./
COPY public/hero.png public/hero.png
COPY catalog catalog
COPY --from=design /app/public/cards public/cards
RUN chmod -R a+rX /app
ENV NODE_ENV=production DATA_DIR=/data
CMD ["sh", "start.sh"]
