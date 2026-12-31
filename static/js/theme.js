// Hero card for the next trip, plus the tile-grid home menu on phones.
(() => {
  const main = document.querySelector('.main');
  main.insertAdjacentHTML('afterbegin', `
    <div class="hero">
      <div class="hero-art"><p id="hero-when">Your next journey</p><h2 id="hero-title">Where to next?</h2>
        <button class="btn-primary" id="hero-add">Add a trip</button></div>
      <div class="hero-side"><strong id="hero-days">–</strong><span>days to go</span></div>
    </div>
    <nav class="tile-menu" aria-label="Menu"><h2>Menu</h2><div class="tiles"></div></nav>`);

  const open = id => { document.body.classList.remove('m-home'); switchSection(id); scrollTo(0, 0); };
  document.getElementById('hero-add').onclick = () => open('add');

  const tiles = main.querySelector('.tiles');
  const addTile = (html, action) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = html;
    b.onclick = action;
    tiles.append(b);
  };
  document.querySelectorAll('.nav-btn').forEach(n => addTile(n.innerHTML, () => open(n.dataset.section)));
  addTile('<span>⬇️</span>Export', () => exportTrips());
  addTile('<span>⬆️</span>Import', () => document.getElementById('import-file').click());
  addTile('<span>🚪</span>Log out', () => document.querySelector('.sidebar form').requestSubmit());

  document.getElementById('mobile-header').insertAdjacentHTML('beforeend',
    '<button type="button" class="menu-back">Menu</button>');
  document.querySelector('.menu-back').onclick = () => { document.body.classList.add('m-home'); scrollTo(0, 0); };
  document.body.classList.add('m-home');

  const update = () => {
    const next = trips.filter(t => new Date(t.dep) >= new Date())
      .sort((a, b) => new Date(a.dep) - new Date(b.dep))[0];
    document.getElementById('hero-title').textContent = next ? `${next.from} to ${next.to}` : 'Where to next?';
    document.getElementById('hero-when').textContent = next
      ? new Date(next.dep).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Your next journey';
    document.getElementById('hero-days').textContent = next ? Math.ceil((new Date(next.dep) - Date.now()) / 864e5) : '–';
  };
  const render = window.renderTickets;
  window.renderTickets = (...args) => { render(...args); update(); };
})();
