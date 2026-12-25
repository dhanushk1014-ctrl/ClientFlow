const config = require('./utils/config');
const app = require('./app');
const prisma = require('./utils/prisma');

const server = app.listen(config.port, () => {
  console.log(`ClientFlow API running on http://localhost:${config.port}/api  (${config.env})`);
});

async function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
