const express = require('express');
const mysql = require('mysql2/promise');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const derive = require('node:util').promisify(crypto.scrypt);
require('dotenv').config({path: path.join(__dirname, '.env')});

function config() {
  return {host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME, dateStrings: true};
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64);
  return ['scrypt', salt, hash.toString('hex')].join('$');
}

async function matches(password, stored) {
  if (stored.startsWith('$2')) return require('bcrypt').compare(password, stored);
  const [scheme, salt, hash] = stored.split('$');
  return scheme === 'scrypt' && hash?.length === 128 &&
    crypto.timingSafeEqual(await derive(password, salt, 64), Buffer.from(hash, 'hex'));
}

const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const validText = v => typeof v === 'string' && v.trim().length > 0;
const wrap = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const invalid = res => res.status(400).json({error:'Vérifiez les champs du formulaire.'});

function createApp(db, folder = path.join(__dirname, 'uploads')) {
  const app = express();
  const sessions = new Map();
  const query = async (sql, params = []) => (await db.execute(sql, params))[0];
  app.use(express.json());
  app.use('/api', (req,res,next) => {
    res.set('Cache-Control','no-store');
    if (req.method === 'POST' && req.get('Sec-Fetch-Site') === 'cross-site') return res.sendStatus(403);
    next();
  });
  app.get('/api/status', (req,res) => res.json({ok:true}));
  app.post('/api/login', wrap(async (req,res) => {
    const {email,password} = req.body;
    if (![email,password].every(validText)) return invalid(res);
    const [user] = await query('SELECT id,email,password,role FROM users WHERE email=?',[email]);
    if (!user || !await matches(password,user.password)) {
      return res.status(401).json({error:'Identifiants invalides'});
    }
    const {id, role} = user;
    const sid = crypto.randomUUID();
    for (const [key, item] of sessions) if (item.until <= Date.now()) sessions.delete(key);
    sessions.set(sid, {id,role,until:Date.now()+3600000});
    res.cookie('phd_sid',sid,{httpOnly:true,sameSite:'strict',maxAge:3600000});
    res.json({user:{id, role, email:user.email}});
  }));
  app.use('/api', wrap(async (req,res,next) => {
    const sid = req.headers.cookie?.match(/(?:^|;\s*)phd_sid=([^;]+)/)?.[1];
    const session = sessions.get(sid);
    if (!session || session.until <= Date.now()) return res.sendStatus(401);
    if (req.path === '/logout' && req.method === 'POST') {
      sessions.delete(sid);
      return res.clearCookie('phd_sid').sendStatus(204);
    }
    if (session.role === 'doctorant') {
      const [student] = await query('SELECT id FROM doctorants WHERE user_id=?',[session.id]);
      if (!student) return res.sendStatus(403);
      req.student = student.id;
    } else if (session.role !== 'admin') return res.sendStatus(403);
    next();
  }));

  app.get('/api/notifications',wrap(async (req,res) => {
    if (!req.student) return res.sendStatus(403);
    res.json(await query('SELECT id,message,created_at FROM notifications WHERE doctorant_id=? OR doctorant_id IS NULL ORDER BY id DESC',[req.student]));
  }));
  app.post('/api/documents', (req,res,next) => req.student ? next() : res.sendStatus(403),
    express.raw({type:'application/octet-stream',limit:'5mb'}),wrap(async (req,res) => {
      const name = decodeURIComponent(req.get('X-Filename') || '');
      if (!Buffer.isBuffer(req.body) || !req.body.length || name.length>140 ||
          !/^[\p{L}\p{N} _.-]+\.(pdf|docx?|txt|jpe?g|png)$/iu.test(name)) return invalid(res);
      await fs.mkdir(folder,{recursive:true});
      const file = crypto.randomUUID()+'-'+name;
      await fs.writeFile(path.join(folder,file),req.body,{flag:'wx'});
      try {
        await query('INSERT INTO documents (doctorant_id,file_path) VALUES (?,?)',[req.student,'uploads/'+file]);
      } catch (error) {
        await fs.unlink(path.join(folder,file));
        throw error;
      }
      res.status(201).json({message:'Document enregistré.'});
    }));

  // All remaining API routes require an administrator.
  app.use('/api',(req,res,next) => req.student ? res.sendStatus(403) : next());
  app.get('/api/documents',wrap(async (req,res) => {
    const rows = await query('SELECT d.*,s.nom,s.prenom FROM documents d JOIN doctorants s ON s.id=d.doctorant_id ORDER BY d.id DESC');
    res.json(rows.map(row=>({...row,name:path.basename(row.file_path).replace(/^[\da-f-]{36}-/i,''),file_path:'/api/documents/'+row.id})));
  }));
  app.get('/api/documents/:id',wrap(async (req,res) => {
    const [row] = await query('SELECT file_path FROM documents WHERE id=?',[req.params.id]);
    if (!row) return res.sendStatus(404);
    const file = path.basename(row.file_path);
    res.set('X-Content-Type-Options','nosniff');
    res.download(file,file.replace(/^[\da-f-]{36}-/i,''),{root:folder});
  }));
  app.get('/api/stats',wrap(async (req,res) => {
    const [students] = await query("SELECT COUNT(*) students, COUNT(IF(statut='Actif',1,NULL)) active, COUNT(IF(statut='Suspendu',1,NULL)) suspended FROM doctorants");
    const [theses] = await query('SELECT COUNT(*) theses, COUNT(IF(date_soutenance>CURDATE(),1,NULL)) upcoming, COUNT(IF(date_soutenance<CURDATE(),1,NULL)) past, COUNT(IF(date_soutenance=CURDATE(),1,NULL)) today FROM theses');
    res.json({...students,...theses});
  }));
  app.get('/api/doctorants',wrap(async (req,res) => {
    res.json(await query('SELECT id,nom,prenom,statut,date_fin_predite,sujet_these FROM doctorants ORDER BY id DESC'));
  }));
  app.post('/api/doctorants',wrap(async (req,res) => {
    const {nom,prenom,statut,dateFinPredite,sujetThese,email,password} = req.body;
    if (![nom,prenom,sujetThese,email,password].every(validText) || !validDate(dateFinPredite) ||
        !['Actif','Suspendu'].includes(statut) || password.length<8 || !email.includes('@') ||
        Math.max(nom.length,prenom.length,email.length)>100) return invalid(res);
    const hashed = await hashPassword(password);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [account] = await conn.execute("INSERT INTO users (email,password,role) VALUES (?,?,'doctorant')",[email,hashed]);
      const [student] = await conn.execute('INSERT INTO doctorants (nom,prenom,statut,date_fin_predite,sujet_these,user_id) VALUES (?,?,?,?,?,?)',[nom,prenom,statut,dateFinPredite,sujetThese,account.insertId]);
      await conn.commit();
      res.status(201).json({id:student.insertId});
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally { conn.release(); }
  }));
  const joined = 'SELECT t.*,d.nom,d.prenom FROM theses t JOIN doctorants d ON t.doctorant_id=d.id';
  app.get('/api/theses',wrap(async (req,res) => res.json(await query(joined))));
  app.post('/api/theses',wrap(async (req,res) => {
    const {titre,sujet,dateDebut,dateSoutenance,doctorantId} = req.body;
    if (![titre,sujet].every(validText) || !validDate(dateDebut) || !validDate(dateSoutenance) ||
        dateDebut>dateSoutenance || !Number.isInteger(Number(doctorantId))) return invalid(res);
    const result = await query('INSERT INTO theses (titre,sujet,date_debut,date_soutenance,doctorant_id) VALUES (?,?,?,?,?)',[titre,sujet,dateDebut,dateSoutenance,doctorantId]);
    res.status(201).json((await query(joined+' WHERE t.id=?',[result.insertId]))[0]);
  }));
  app.post('/api/notifications',wrap(async (req,res) => {
    const {message,doctorantIds} = req.body;
    if (!validText(message) || !Array.isArray(doctorantIds) || !doctorantIds.length ||
        !doctorantIds.every(Number.isSafeInteger)) return invalid(res);
    const rows = [...new Set(doctorantIds)].map(id=>[message,id]);
    await db.query('INSERT INTO notifications (message,doctorant_id) VALUES ?', [rows]);
    res.status(201).json({sent:rows.length});
  }));
  app.use(express.static(path.join(__dirname,'../build')));
  app.use((err,req,res,next) => {
    if (res.headersSent) return next(err);
    const status = err.code==='ER_DUP_ENTRY' ? 409 : err.code==='ER_NO_REFERENCED_ROW_2' ? 400 : err.status || 500;
    res.status(status).json({error:status===413?'Fichier trop volumineux.':'Opération impossible.'});
  });
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 5000);
  createApp(mysql.createPool(config())).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
}
module.exports = {createApp, config, hashPassword};
