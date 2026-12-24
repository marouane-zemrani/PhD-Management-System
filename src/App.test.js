import {render, screen, fireEvent} from '@testing-library/react';
import App from './App';

afterEach(()=>{ delete global.fetch; });

async function signIn(role, data) {
  global.fetch = jest.fn(async url => ({
    ok:true, json:async()=>url==='/api/login'?{user:{id:72,role}}:data
  }));
  render(<App />);
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'demo@example.org'}});
  fireEvent.change(screen.getByLabelText('Mot de passe'),{target:{value:'examplepass'}});
  fireEvent.click(screen.getByRole('button',{name:'Connexion'}));
}

test('administrator sees database counts and can log out',async()=>{
  await signIn('admin',{students:12,active:11,suspended:1,upcoming:2,today:1,past:3,theses:6});
  expect(await screen.findByText('12')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Déconnexion'}));
  expect(screen.getByRole('button',{name:'Connexion'})).toBeInTheDocument();
});

test('student opens personal inbox and upload form without admin navigation',async()=>{
  await signIn('doctorant',[{id:1,message:'Séminaire',created_at:'2026-01-01'}]);
  expect(await screen.findByText('Séminaire')).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Doctorants'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Documents'}));
  expect(await screen.findByText('Déposer un document')).toBeInTheDocument();
});
