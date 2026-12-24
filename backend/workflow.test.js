const test = require('node:test');
const assert = require('node:assert/strict');
const sandbox = require('./sandbox');
const password = require('node:crypto').randomUUID();

test('Two student accounts, an administrator and isolated MySQL tables',async t=>{
  const demo = await sandbox(password);
  t.after(demo.close);
  async function call(route, cookie='', body, expected=200, headers={}) {
    const binary = Buffer.isBuffer(body);
    const response = await fetch(demo.url+'/api/'+route,{
      method:body?'POST':'GET',
      headers:{cookie,'Content-Type':binary?'application/octet-stream':'application/json',...headers},
      body:binary?body:body?JSON.stringify(body):undefined
    });
    assert.equal(response.status,expected,route+' returned '+response.status);
    return response;
  }
  async function login(email) {
    const response = await call('login','',{email,password});
    return response.headers.get('set-cookie').split(';')[0];
  }
  await call('stats','',null,401);
  await call('login','',{email:'admin@example.org',password:'incorrect'},401);
  const admin = await login('admin@example.org');
  const row = {nom:'Exemple',prenom:'Lina',dateFinPredite:'2030-05-12',sujetThese:'Energie',
    statut:'Actif',email:'a@example.org',password};
  const a = (await (await call('doctorants',admin,row,201)).json()).id;
  await call('doctorants',admin,row,409);
  const b = (await (await call('doctorants',admin,{...row,email:'b@example.org',statut:'Suspendu'},201)).json()).id;
  const first = await login(row.email);
  const second = await login('b@example.org');
  await call('doctorants',first,null,403);
  await call('stats',second,null,403);
  const thesis = {titre:'Modèles',sujet:'Energie',dateDebut:'2026-01-01',dateSoutenance:'2099-04-01',doctorantId:a};
  await call('theses',admin,{...thesis,dateSoutenance:'2024-01-01'},400);
  assert.equal((await (await call('theses',admin,thesis,201)).json()).prenom,'Lina');
  assert.equal((await (await call('theses',admin)).json()).length,1);
  assert.deepEqual(await (await call('stats',admin)).json(),
    {students:2,active:1,suspended:1,theses:1,upcoming:1,past:0,today:0});
  await call('notifications',admin,{message:'Privé',doctorantIds:[a]},201);
  await call('notifications',admin,{message:'Groupe',doctorantIds:[a,b]},201);
  await call('notifications',first,{message:'Non',doctorantIds:[b]},403);
  for (const [cookie,expected] of [[first,['Groupe','Privé']],[second,['Groupe']]]) {
    const items = await (await call('notifications',cookie)).json();
    assert.deepEqual(items.map(n=>n.message),expected);
  }
  await call('documents',first,Buffer.from('exemple'),400,{'X-Filename':'test.exe'});
  await call('documents',first,Buffer.from('exemple'),201,{'X-Filename':'rapport.txt'});
  const [file] = await (await call('documents',admin)).json();
  assert.equal(file.doctorant_id,a);
  await call('documents/'+file.id,second,null,403);
  assert.equal(await (await call('documents/'+file.id,admin)).text(),'exemple');
  await call('logout',admin,{},204);
  await call('stats',admin,null,401);
});
