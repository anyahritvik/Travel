// Packing, to-do, gadgets, medicines, contacts and custom (Markdown) sections.
const F = (name, label, type = 'text') => ({ name, label, type });
const list = (kind, title, icon, ...extra) => ({
  title, icon, api: 'items', kind,
  fields: [F('title', 'Item'), F('category', 'Category'), ...extra],
});
const VIEWS = {
  packing: list('packing', 'Packing checklist', '🧳', F('quantity', 'Quantity', 'number')),
  todo: list('todo', 'To-do list', '✅', F('due', 'Due date', 'date'), F('details', 'Details')),
  gadget: list('gadget', 'Gadgets', '🔌', F('quantity', 'Quantity', 'number'), F('details', 'Charger / cable / serial no.')),
  medicine: list('medicine', 'Medicines', '💊', F('quantity', 'Quantity', 'number'), F('details', 'Dosage / used for')),
  contacts: { title: 'Important contacts', icon: '📞', api: 'contacts',
    fields: [F('name', 'Name'), F('role', 'Relation / service'), F('phone', 'Phone', 'tel'), F('email', 'Email', 'email'), F('notes', 'Notes')] },
  pages: { title: 'Custom sections', icon: '📄', api: 'pages',
    fields: [F('title', 'Section title'), F('content', 'Markdown (paste here)', 'textarea')] },
};
const data = {};
const editing = {};
let currentPage = null;

for (const [id, v] of Object.entries(VIEWS)) {
  document.querySelector('.nav').insertAdjacentHTML('beforeend',
    `<button class="nav-btn" data-section="${id}"><span>${v.icon}</span>${v.title}</button>`);
  const inputs = v.fields.map((f, i) => `<div class="form-group ${f.type === 'textarea' ? 'wide' : ''}">
    <label for="${id}-${f.name}">${f.label}</label>
    ${f.type === 'textarea'
      ? `<textarea id="${id}-${f.name}" name="${f.name}" rows="10"></textarea>
         <label>Or load a .md file <input type="file" accept=".md,.markdown,.txt" onchange="loadMd(this)"></label>`
      : `<input id="${id}-${f.name}" name="${f.name}" type="${f.type}" ${i === 0 ? 'required' : ''} ${f.type === 'number' ? 'min="1" value="1"' : ''}>`}
  </div>`).join('');
  document.querySelector('.main').insertAdjacentHTML('beforeend', `
    <section id="sec-${id}" class="section">
      <div class="page-header"><h1>${v.title}</h1><p class="page-sub" id="${id}-sum"></p></div>
      <div id="${id}-list"></div>
      <form class="form-block extra-form" id="${id}-form" onsubmit="saveRow(event, '${id}')">
        ${inputs}
        <div class="form-actions wide"><button class="btn-primary">Save</button>
        <button type="button" class="btn-ghost" onclick="resetForm('${id}')">Clear</button></div>
      </form>
    </section>`);
}
document.querySelector('.nav').addEventListener('click', () => {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('mobile-overlay').classList.remove('open');
});

const btn = (label, call) => `<button type="button" class="btn-ghost small" onclick="${call}">${label}</button>`;
const tools = (id, r) => btn('Edit', `editRow('${id}',${r.id})`) + btn('Delete', `removeRow('${id}',${r.id})`);
const rowsOf = id => (data[VIEWS[id].api] || []).filter(r => !VIEWS[id].kind || r.kind === VIEWS[id].kind);

function draw(id) {
  const v = VIEWS[id], rows = rowsOf(id);
  const out = document.getElementById(`${id}-list`);
  const sum = document.getElementById(`${id}-sum`);
  if (id === 'pages') {
    const page = rows.find(p => p.id === currentPage) || rows[0];
    sum.textContent = 'Paste Markdown below to make a new section.';
    out.innerHTML = page ? `<div class="tabs">${rows.map(p =>
        `<button class="filter-btn ${p === page ? 'active' : ''}" onclick="currentPage=${p.id};draw('pages')">${esc(p.title)}</button>`).join('')}</div>
      <article class="form-block markdown">${page.html}</article><div class="tabs">${tools(id, page)}</div>` : '';
  } else if (id === 'contacts') {
    sum.textContent = `${rows.length} saved`;
    out.innerHTML = rows.map(c => `<div class="row"><div><strong>${esc(c.name)}</strong> <small>${esc(c.role)}</small><br>
      ${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a> ` : ''}
      ${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}
      <small>${esc(c.notes)}</small></div>${tools(id, c)}</div>`).join('');
  } else {
    const done = rows.filter(r => r.done).length;
    sum.innerHTML = `${done} of ${rows.length} ${id === 'todo' ? 'done' : 'packed'}
      <progress max="${rows.length || 1}" value="${done}"></progress> ${done ? btn('Untick all', `untick('${id}')`) : ''}`;
    let group;
    out.innerHTML = rows.map(r => {
      const head = r.category !== group ? `<h3>${esc(group = r.category) || 'General'}</h3>` : '';
      const meta = [r.quantity > 1 ? `× ${r.quantity}` : '', r.due ? `Due ${r.due}` : '', r.details].filter(Boolean).join(', ');
      return `${head}<div class="row ${r.done ? 'done' : ''}"><label><input type="checkbox" ${r.done ? 'checked' : ''}
        onchange="tick(${r.id}, this.checked)"><span>${esc(r.title)} <small>${esc(meta)}</small></span></label>${tools(id, r)}</div>`;
    }).join('');
  }
  if (!rows.length) out.innerHTML = '<p class="page-sub">Nothing here yet. Add the first one below.</p>';
}
const drawAll = () => Object.keys(VIEWS).forEach(draw);

async function reload(api) {
  data[api] = await apiGet(`/${api}/`);
  drawAll();
}
async function run(api, action) {
  try { await action(); }
  catch (e) { console.error(e); toast('That didn’t save. Check the fields, or reload and log in again.', 'error'); }
  await reload(api);
}
function resetForm(id) {
  delete editing[id];
  document.getElementById(`${id}-form`).reset();
}
function saveRow(e, id) {
  e.preventDefault();
  const v = VIEWS[id], old = editing[id];
  const body = { ...old, ...Object.fromEntries(new FormData(e.target)) };
  if (v.kind) body.kind = v.kind;
  if ('due' in body) body.due = body.due || null;
  if ('quantity' in body) body.quantity = body.quantity || 1;
  run(v.api, async () => {
    const saved = old ? await apiPut(`/${v.api}/${old.id}/`, body) : await apiPost(`/${v.api}/`, body);
    if (id === 'pages') currentPage = saved.id;
    resetForm(id);
    toast('Saved');
  });
}
function editRow(id, rowId) {
  const row = editing[id] = rowsOf(id).find(r => r.id === rowId);
  const form = document.getElementById(`${id}-form`);
  VIEWS[id].fields.forEach(f => { form.elements[f.name].value = row[f.name] ?? ''; });
  form.scrollIntoView();
}
function removeRow(id, rowId) {
  if (!confirm('Delete this?')) return;
  if (editing[id]?.id === rowId) resetForm(id);
  run(VIEWS[id].api, () => apiDelete(`/${VIEWS[id].api}/${rowId}/`));
}
const setDone = (r, done) => apiPut(`/items/${r.id}/`, { ...r, done });
const tick = (rowId, done) => run('items', () => setDone(data.items.find(r => r.id === rowId), done));
const untick = id => run('items', () => Promise.all(rowsOf(id).filter(r => r.done).map(r => setDone(r, false))));

async function loadMd(input) {
  const file = input.files[0];
  if (!file) return;
  const form = input.closest('form');
  form.elements.content.value = await file.text();
  form.elements.title.value ||= file.name.replace(/\.\w+$/, '');
}
['items', 'contacts', 'pages'].forEach(api => reload(api).catch(e => console.error(e)));
