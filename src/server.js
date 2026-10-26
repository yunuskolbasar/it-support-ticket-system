const { openDatabase, defaultDatabasePath } = require('./db');
const { seed } = require('./seed');
const { createApp } = require('./app');

const db = openDatabase(defaultDatabasePath());
if (!db.prepare('SELECT COUNT(*) AS n FROM users').get().n) {
  seed(db);
  console.log('Empty database: loaded synthetic demo data.');
}

const port = Number(process.env.PORT) || 3000;
createApp({ db }).listen(port, () => {
  console.log(`IT Support Desk running at http://localhost:${port}`);
});
