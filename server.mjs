import { createRequire } from 'node:module';
try { process.loadEnvFile(); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const { startServer } = createRequire(import.meta.url)('./remake/server.cjs');
const port = Number(process.env.PORT || 8080);
await startServer(port, { host: process.env.HOST || '0.0.0.0', password: process.env.PASSWORD });
console.log(`LibreTV http://localhost:${port}`);
