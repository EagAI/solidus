# Solidus bot + panel API (port 3847). Deploy separately from the website.
FROM node:22-bookworm-slim

# Emoji for the images the bot draws (the text fonts are in assets/fonts).
RUN apt-get update && apt-get install -y --no-install-recommends fonts-noto-color-emoji \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production
# Dates typed in commands ("2027-01-15 20:00") mean Lithuanian time.
ENV TZ=Europe/Vilnius
ENV PANEL_API_HOST=0.0.0.0
ENV PANEL_API_PORT=3847

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

# Database + panel settings. Mount a persistent volume here or data is lost on redeploy.
VOLUME ["/app/data"]
EXPOSE 3847

CMD ["node", "src/index.js"]
