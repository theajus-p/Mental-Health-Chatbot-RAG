# frontend/Dockerfile

# Stage 1: build React app
FROM node:18 AS build

WORKDIR /app
ARG VITE_BACKEND_URL=http://localhost:8000
ENV VITE_BACKEND_URL=$VITE_BACKEND_URL
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Stage 2: serve with nginx
FROM nginx:stable-alpine

# copy build artifacts
COPY --from=build /app/dist /usr/share/nginx/html

# copy default nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
