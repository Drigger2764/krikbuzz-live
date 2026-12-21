FROM node:20-slim AS base
WORKDIR /app

# Install server deps
COPY package*.json ./
RUN npm ci

# Install & build client
COPY client/package*.json ./client/
RUN npm --prefix client ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "start"]
