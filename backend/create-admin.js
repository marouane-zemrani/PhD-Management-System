const mysql = require('mysql2/promise');
const {config,hashPassword} = require('./server');

async function main() {
  const {ADMIN_EMAIL,ADMIN_PASSWORD} = process.env;
  if (!ADMIN_EMAIL?.includes('@') || !(ADMIN_PASSWORD?.length >= 12)) {
    throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12 characters minimum) in backend/.env');
  }
  const db = await mysql.createConnection(config());
  try {
    await db.execute("INSERT INTO users(email,password,role) VALUES (?,?,'admin')",
      [ADMIN_EMAIL,await hashPassword(ADMIN_PASSWORD)]);
    console.log('Administrator created. Remove ADMIN_PASSWORD from backend/.env.');
  } finally { await db.end(); }
}
main().catch(error=>{ console.error(error.code || error.message); process.exitCode=1; });
