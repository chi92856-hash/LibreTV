FROM node:22-alpine
WORKDIR /app
ENV PORT=8080
ENV HOST=0.0.0.0
COPY server.mjs ./
COPY remake/server.cjs remake/api.cjs remake/catalog.cjs remake/desktop-api.cjs ./remake/
COPY remake/web ./remake/web
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8080').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
