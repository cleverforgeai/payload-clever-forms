# CleverForms dev/test image.
# Run: docker compose up --build   ->  http://localhost:3000
FROM node:22-bookworm

WORKDIR /app

# Install dependencies first so Docker caches this layer.
COPY package.json ./
RUN npm install

# Copy the rest of the source.
COPY . .

# Download Chromium + system deps for Playwright e2e tests.
RUN npx playwright install --with-deps chromium

EXPOSE 3000

# Generate Payload types + the admin import map (required before `next dev`),
# then start the dev application.
CMD ["sh", "-c", "npm run dev:generate-types && npm run dev:generate-importmap && npm run dev"]
