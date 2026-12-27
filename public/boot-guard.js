// Independent of the application bundle; never expose secrets or cached camera data.
(() => {
 function recover(){
  if(!document.body.dataset.booting)return;
  delete document.body.dataset.booting;document.body.dataset.page='error';
  const root=document.getElementById('app');root.setAttribute('aria-busy','false');
  const title=document.createElement('h1');title.textContent='No se pudo iniciar la aplicación';
  const p=document.createElement('p');p.textContent='Comprueba Internet y vuelve a cargar. Render puede tardar en despertar.';
  const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='Volver a cargar';b.onclick=()=>location.reload();
  root.replaceChildren(title,p,b);
 }
 window.addEventListener('error',event=>{if(document.body.dataset.booting&&(event.target?.tagName==='SCRIPT'||event.error))recover();},true);
 setTimeout(recover,55000);
})();
