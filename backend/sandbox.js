const mysql = require('mysql2/promise');
const {config,createApp,hashPassword} = require('./server');
const {readFile,mkdtemp,rm} = require('node:fs/promises');
const path = require('node:path');
const {once} = require('node:events');

// Temporary tables belong to this connection only. Never reconnect to a permanent table.
async function sandbox(password, port=0) {
  const conn = await mysql.createConnection(config());
  const folder = await mkdtemp(path.join(require('node:os').tmpdir(),'phd-demo-'));
  const close = async () => {
    await conn.end();
    await rm(folder,{recursive:true,force:true});
  };
  try {
    const sql = await readFile(path.join(__dirname,'../database/schema.sql'),'utf8');
    const tables = sql.match(/CREATE TABLE [\s\S]*?;/g);
    if (tables.length !== 5) throw Error('Unexpected schema');
    for (const statement of tables) {
      await conn.query(statement.replace('CREATE TABLE','CREATE TEMPORARY TABLE')
        .replace(/,\s*FOREIGN KEY[^\n]*/g,''));
    }
    await conn.execute("INSERT INTO users(id,email,password,role) VALUES (71,?,?,'admin')",
      ['admin@example.org',await hashPassword(password)]);
    const db = {
      query:conn.query.bind(conn), execute:conn.execute.bind(conn),
      getConnection:async()=>({beginTransaction:conn.beginTransaction.bind(conn),
        execute:conn.execute.bind(conn), commit:conn.commit.bind(conn),
        rollback:conn.rollback.bind(conn), release(){} })
    };
    const server = createApp(db,folder).listen(port,'127.0.0.1');
    await once(server,'listening');
    return {url:'http://127.0.0.1:'+server.address().port,conn,close:async()=>{
      await new Promise(resolve=>server.close(resolve));
      await close();
    }};
  } catch (error) { await close(); throw error; }
}
module.exports = sandbox;
