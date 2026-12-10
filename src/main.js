'use strict';

const { loadConfig } = require('./config');
const { createServer } = require('./server');

try {
  const config = loadConfig(process.env);
  const server = createServer(config);
  server.http.once('error', error => {
    console.error(`O servidor não conseguiu abrir a porta (${error.code || 'erro de rede'}).`);
    process.exit(1);
  });
  server.http.listen(config.port, config.bind, () => {
    console.log(`CritterKart Server na porta ${config.port}, contrato v1.`);
  });
  let shuttingDown = false;
  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    await server.close();
  }
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
