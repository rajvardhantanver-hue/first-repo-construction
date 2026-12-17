(() => {
  const config = window.SITE_CONFIG;
  const grid = document.querySelector('#property-grid');
  const search = document.querySelector('#property-search');
  const empty = document.querySelector('.empty-state');
  let activeFilter = 'all';
  let listedProperties = [];
  let currentUser = null;
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const api = async (path, data, method) => {
    const verb=method||(data?'POST':'GET');
    const response = await fetch(`/api${path}`, { method:verb, headers: data ? {'Content-Type':'application/json'} : {}, body: data ? JSON.stringify(data) : undefined, credentials:'same-origin' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Something went wrong. Please try again.');
    return result;
  };
  document.querySelectorAll('[data-business-name]').forEach(el => el.textContent = config.businessName);
  document.querySelectorAll('[data-email]').forEach(el => el.textContent = config.email);
  document.querySelectorAll('[data-email-link]').forEach(el => el.href = `mailto:${config.email}`);
  document.querySelectorAll('[data-phone]').forEach(el => el.textContent = config.phoneDisplay);
  document.querySelectorAll('[data-phone-link]').forEach(el => el.href = `tel:${config.phoneLink}`);
  document.querySelector('#year').textContent = new Date().getFullYear();
  const card = p => `<article class="property-card" tabindex="0" role="button" aria-label="View ${escapeHTML(p.title)}" data-id="${escapeHTML(p.id)}"><div class="property-image" style="background-image:url('${escapeHTML(p.image)}')"><span class="badge">${escapeHTML(p.status || 'For sale')}</span><span class="card-arrow">↗</span></div><div class="property-info"><div class="property-top"><h3>${escapeHTML(p.title)}</h3><span class="price">${escapeHTML(p.price)}</span></div><p class="property-place">${escapeHTML(p.location)}</p><div class="property-specs"><span>${escapeHTML(p.beds || 'Details on request')}</span><span>${escapeHTML(p.baths || '')}</span><span>${escapeHTML(p.area || '')}</span></div></div></article>`;
  const allProperties = () => [...config.properties, ...listedProperties];
  function render() {
    const term = search.value.trim().toLowerCase();
    const all = allProperties();
    const matches = all.filter(p => (activeFilter === 'all' || p.type === activeFilter) && `${p.title} ${p.location} ${p.status}`.toLowerCase().includes(term));
    grid.innerHTML = matches.map(card).join('');
    empty.hidden = matches.length > 0;
    document.querySelector('#all-count').textContent = all.length;
    document.querySelector('#sale-count').textContent = all.filter(p=>p.type==='sale').length;
  }
  function showToast(message, error=false) { const toast=document.querySelector('#toast'); toast.textContent=message; toast.classList.toggle('toast-error',error); toast.classList.add('show'); setTimeout(()=>toast.classList.remove('show'),4300); }
  document.querySelectorAll('.filter').forEach(button => button.addEventListener('click', () => {
    document.querySelector('.filter.active').classList.remove('active'); button.classList.add('active'); activeFilter = button.dataset.filter; render();
  }));
  search.addEventListener('input', render);
  document.querySelector('#clear-search').addEventListener('click', () => { search.value=''; activeFilter='all'; document.querySelectorAll('.filter').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all')); render(); });
  const dialog = document.querySelector('#property-dialog');
  function showProperty(id) {
    const p = allProperties().find(x => x.id === id); if (!p) return;
    document.querySelector('#dialog-content').innerHTML = `<div class="dialog-image" style="background-image:url('${escapeHTML(p.image)}')"></div><div class="dialog-body"><span class="badge">${escapeHTML(p.status || 'For sale')}</span><h2>${escapeHTML(p.title)}</h2><p>${escapeHTML(p.description || '')}</p><div class="dialog-detail"><span>${escapeHTML(p.location)}</span><span>${escapeHTML(p.beds || '')}</span><span>${escapeHTML(p.baths || '')}</span><span>${escapeHTML(p.area || '')}</span></div><div class="dialog-detail"><strong>${escapeHTML(p.price)}</strong><span>Interested? Get in touch and we’ll arrange a conversation.</span></div><a class="button button-dark" href="mailto:${encodeURIComponent(config.email)}?subject=${encodeURIComponent('Enquiry: '+p.title)}">Ask about this place <span>↗</span></a></div>`;
    dialog.showModal();
  }
  grid.addEventListener('click', e => { const item = e.target.closest('.property-card'); if (item) showProperty(item.dataset.id); });
  grid.addEventListener('keydown', e => { const item=e.target.closest('.property-card'); if(item && (e.key==='Enter'||e.key===' ')){e.preventDefault();showProperty(item.dataset.id);} });
  document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  const menu = document.querySelector('.menu-toggle');
  menu.addEventListener('click', () => { const nav=document.querySelector('.main-nav'); const open=nav.classList.toggle('open'); menu.setAttribute('aria-expanded',String(open)); });
  document.querySelectorAll('.main-nav a').forEach(a=>a.addEventListener('click',()=>{document.querySelector('.main-nav').classList.remove('open');menu.setAttribute('aria-expanded','false')}));
  document.querySelector('#contact-form').addEventListener('submit', e => {
    e.preventDefault(); const data = new FormData(e.currentTarget);
    const body = [`Name: ${data.get('name')}`,`Reply to: ${data.get('reply')}`,`Interested in: ${data.get('interest')}`,`Details: ${data.get('message') || 'Not provided'}`].join('\n');
    window.location.href = `mailto:${encodeURIComponent(config.email)}?subject=${encodeURIComponent(`Website enquiry — ${data.get('interest')}`)}&body=${encodeURIComponent(body)}`;
    showToast('Your email app is opening with the enquiry details.');
  });
  const authForm=document.querySelector('#auth-form');
  let authMode='signup';
  const nameField=authForm.elements.name;
  document.querySelectorAll('[data-auth-mode]').forEach(button=>button.addEventListener('click',()=>{
    authMode=button.dataset.authMode;
    document.querySelectorAll('[data-auth-mode]').forEach(b=>b.classList.toggle('active',b===button));
    nameField.closest('label').hidden=authMode==='login'; nameField.required=authMode==='signup';
    authForm.elements.password.autocomplete=authMode==='login'?'current-password':'new-password';
    document.querySelector('#auth-submit').innerHTML=authMode==='login'?'Sign in <span>↗</span>':'Create my account <span>↗</span>';
  }));
  function setSignedIn(user) {
    currentUser=user; document.querySelector('#auth-view').hidden=!!user; document.querySelector('#signed-in-view').hidden=!user;
    if(user){document.querySelector('#account-name').textContent=user.name; loadMyListings();}
  }
  async function refreshListings() {
    try { const data=await api('/properties'); listedProperties=data.properties; render(); }
    catch { /* Static sample listings remain visible if the server is unavailable. */ }
  }
  async function loadMyListings() {
    try {
      const data=await api('/my-listings');
      const list=document.querySelector('#my-listings-list');
      list.innerHTML=data.properties.length ? data.properties.map(p=>`<div class="my-listing"><span>${escapeHTML(p.title)} <small>${escapeHTML(p.price)}</small></span><button type="button" data-delete-id="${escapeHTML(p.id)}" aria-label="Remove ${escapeHTML(p.title)}">×</button></div>`).join('') : '<p class="account-note">You have not submitted a property yet.</p>';
    } catch (error) { showToast(error.message,true); }
  }
  document.querySelector('#my-listings-list').addEventListener('click',async e=>{
    const button=e.target.closest('[data-delete-id]'); if(!button)return;
    try { await api(`/my-listings/${encodeURIComponent(button.dataset.deleteId)}`,undefined,'DELETE'); await Promise.all([loadMyListings(),refreshListings()]); showToast('Your listing has been removed.'); }
    catch(error){showToast(error.message,true);}
  });
  authForm.addEventListener('submit',async e=>{
    e.preventDefault(); const data=new FormData(authForm);
    try { const user=await api(authMode==='signup'?'/signup':'/login',{name:data.get('name'),email:data.get('email'),password:data.get('password')}); setSignedIn(user); authForm.reset(); showToast(authMode==='signup'?'Your account is ready. Add your property below.':'Welcome back.'); }
    catch(error){showToast(error.message,true);}
  });
  document.querySelector('#signout-button').addEventListener('click',async()=>{
    try { await api('/logout',{}); setSignedIn(null); showToast('You have signed out.'); }
    catch(error){showToast(error.message,true);}
  });
  document.querySelector('#listing-form').addEventListener('submit',async e=>{
    e.preventDefault(); const form=e.currentTarget; const data=new FormData(form);
    try { await api('/my-listings',{title:data.get('title'),price:data.get('price'),location:data.get('location'),beds:data.get('beds'),baths:data.get('baths'),area:data.get('area'),image:data.get('image'),description:data.get('description')}); form.reset(); await Promise.all([loadMyListings(),refreshListings()]); showToast('Your property is now listed for sale.'); document.querySelector('#properties').scrollIntoView({behavior:'smooth'}); }
    catch(error){showToast(error.message,true);}
  });
  (async()=>{render(); await refreshListings(); try {const data=await api('/me'); if(data.user)setSignedIn(data.user);} catch { /* The account panel explains that a local server is needed. */ }})();
})();
