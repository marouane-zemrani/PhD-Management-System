const sandbox = require('./sandbox');
const {hashPassword} = require('./server');
const crypto = require('node:crypto');

async function demo() {
  const password = crypto.randomBytes(12).toString('hex');
  const {conn,url,close} = await sandbox(password,5052);
  try {
    const hash = await hashPassword(password);
    const topics = ['Prévision de la demande','Optimisation des stocks','Qualité des données','Consommation énergétique','Maintenance prédictive','Mobilité urbaine'];
    for (const [i,subject] of topics.entries()) {
      const [account] = await conn.execute("INSERT INTO users(email,password,role) VALUES (?,?,'doctorant')",['student'+(i+1)+'@example.org',hash]);
      const [student] = await conn.execute('INSERT INTO doctorants(nom,prenom,statut,date_fin_predite,sujet_these,user_id) VALUES (?,?,?,DATE_ADD(CURDATE(),INTERVAL ? DAY),?,?)',
        ['Exemple',['Lina','Amine','Sara','Adam','Inès','Ali'][i],i===4?'Suspendu':'Actif',90+i*30,subject,account.insertId]);
      if (i!==4) await conn.execute('INSERT INTO theses(titre,sujet,date_debut,date_soutenance,doctorant_id) VALUES (?,?,DATE_SUB(CURDATE(),INTERVAL 3 YEAR),DATE_ADD(CURDATE(),INTERVAL ? DAY),?)',
        [subject,'Sciences des données',90*i-100,student.insertId]);
      await conn.execute('INSERT INTO notifications(doctorant_id,message) VALUES (?,?)',[student.insertId,'Bienvenue ! Déposez votre rapport dans la rubrique Documents.']);
    }
    console.log(url, 'admin@example.org / student1@example.org',password);
    process.once('SIGINT',async()=>{await close();process.exit(0);});
  } catch (err) { await close(); throw err; }
}
demo().catch(err=>{ console.error(err.code || err.message); process.exitCode=1; });
