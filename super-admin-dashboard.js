// Super admin (egasi) paneli. Do'konlar, yaratish, tahrirlash, arizalar, yangiliklar.
// Eslatma: super-admin-chat.js shu fayldagi $, esc, api, toast, UNREAD, CHAT_SLUG, OKEY, render, showTab nomlaridan foydalanadi.
const FEATS = [['chat', 'Chat'], ['stories', 'Storislar'], ['banners', 'Bannerlar'], ['weekly', 'Hafta aksiyasi']];
// Tariflar: narxlarni shu yerda o'zgartiring (hozircha namunaviy)
const PLANS = [
  { m: 1, label: '1 oy', price: "150 000 so'm" },
  { m: 3, label: '3 oy', price: "400 000 so'm" },
  { m: 6, label: '6 oy', price: "750 000 so'm" },
  { m: 12, label: '12 oy', price: "1 400 000 so'm" }
];
let OKEY = ''; try { OKEY = sessionStorage.getItem('owner_key') || ''; } catch (e) {}
let TENANTS = [];
let UNREAD = {};
let CHAT_SLUG = '';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Yordamchilar ---------- */
function toast(m, ms) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast._t); toast._t = setTimeout(() => t.style.display = 'none', ms || 2600); }
async function api(path, body) {
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: Object.assign({ 'x-owner-key': OKEY }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || ('Xato ' + r.status));
  return j;
}
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Oyni qo'shish (31-yanvar + 1 oy = 28/29-fevral)
function addMonths(m, from) {
  let d;
  if (from) { const [y, mo, dd] = String(from).split('-').map(Number); d = new Date(y, mo - 1, dd, 12); } // mahalliy sana (UTC emas)
  else { d = new Date(); d.setHours(12, 0, 0, 0); }
  const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + m);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last));
  return ymd(d);
}
const slugify = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
function genKey() {
  const b = (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(12)) : Array.from({ length: 12 }, () => Math.floor(Math.random() * 256));
  return Array.from(b).map(x => x.toString(16).padStart(2, '0')).join('');
}
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); toast('Nusxa olindi'); return true; } catch (e) {}
  const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta);
  ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove();
  toast(ok ? 'Nusxa olindi' : "Nusxa olinmadi. Matnni qo'lda belgilab oling", 3500); return ok;
}
function status(t) {
  if (t.frozen) return '<span class="badge b-off">Muzlatilgan</span>';
  if (t.paid_until && Date.parse(t.paid_until) < Date.now()) return '<span class="badge b-off">Muddati tugagan</span>';
  return '<span class="badge b-ok">Faol</span>';
}
const dateOf = t => t.paid_until ? t.paid_until.slice(0, 10) : '—';
const daysLeft = t => t.paid_until ? Math.ceil((Date.parse(t.paid_until.slice(0, 10) + 'T23:59:59') - Date.now()) / 864e5) : null;
const daysTag = t => { const d = daysLeft(t); if (d === null) return '<span class="tag">Cheksiz</span>'; if (d < 0) return '<span class="tag bad">Tugagan</span>'; if (d <= 7) return '<span class="tag warn">' + d + ' kun qoldi</span>'; return '<span class="tag">' + d + ' kun qoldi</span>'; };
const avaOf = t => '<span class="ava">' + esc(String(t.name || '?').trim().slice(0, 1).toUpperCase()) + '</span>';
const planOpts = (sel) => PLANS.map(p => `<option value="${p.m}"${String(p.m) === String(sel) ? ' selected' : ''}>${p.label} — ${p.price}</option>`).join('');

/* ---------- Modal (oyna) ---------- */
function openModal(title, body, foot) {
  $('mTitle').textContent = title; $('mBody').innerHTML = body; $('mFoot').innerHTML = foot || '';
  $('modal').hidden = false; document.body.style.overflow = 'hidden';
}
function closeModal() { $('modal').hidden = true; $('mBody').innerHTML = ''; $('mFoot').innerHTML = ''; document.body.style.overflow = ''; }
function modalMsg(id, text, kind) { const el = $(id); if (!el) return; el.hidden = !text; el.className = 'msg ' + (kind || 'err'); el.textContent = text || ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });
$('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });

/* ---------- Bo'limlar ---------- */
function showTab(t) {
  document.querySelectorAll('[data-tab]').forEach(el => { if (el.tagName === 'SECTION') el.hidden = el.dataset.tab !== t; });
  document.querySelectorAll('[data-tab-btn]').forEach(b => { const on = b.dataset.tabBtn === t; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  try { sessionStorage.setItem('sa_tab', t); } catch (e) {}
  if (t === 'contact') loadContact();
  window.scrollTo(0, 0);
}

/* ---------- Do'konlar ro'yxati ---------- */
function featsHtml(t) { return FEATS.map(([k, n]) => `<button type="button" class="badge ${t.features[k] ? 'b-ok' : 'b-off'}" data-feat="${k}" data-slug="${esc(t.slug)}">${n}: ${t.features[k] ? 'yoniq' : "o'chiq"}</button>`).join(''); }
function loginLine(t) {
  return `<div class="meta small">Login: <code>${esc(t.admin_login || 'belgilanmagan')}</code> · Parol: <code>${esc(t.admin_key)}</code></div>`;
}
function actsHtml(t) {
  const chatBadge = UNREAD[t.slug] ? ' <span class="dot-n">' + UNREAD[t.slug] + '</span>' : '';
  return `<button type="button" data-act="edit" data-slug="${esc(t.slug)}">Tahrirlash</button>
  <button type="button" class="ghost" data-act="copy" data-slug="${esc(t.slug)}">Login/parol</button>
  <button type="button" class="${t.frozen ? 'ok' : 'ghost'}" data-act="freeze" data-slug="${esc(t.slug)}">${t.frozen ? 'Ochish' : 'Muzlatish'}</button>
  <button type="button" class="ghost" data-act="chat" data-slug="${esc(t.slug)}">Chat${chatBadge}</button>
  <button type="button" class="danger" data-act="del" data-slug="${esc(t.slug)}">O'chirish</button>`;
}
function shopFilter() {
  const q = ($('q_shops').value || '').trim().toLowerCase();
  return TENANTS.filter(t => !q || [t.name, t.slug, t.admin_login || ''].join(' ').toLowerCase().includes(q));
}
function render() {
  const list = shopFilter();
  $('cnt').textContent = TENANTS.length ? `(${list.length}${list.length !== TENANTS.length ? ' / ' + TENANTS.length : ''})` : '';
  $('tbl').querySelector('tbody').innerHTML = list.map(t => `<tr>
    <td><div class="who">${avaOf(t)}<div><b>${esc(t.name)}</b><div class="muted">${esc(t.slug)}${t.bot ? ' · bot: @' + esc(t.bot_username || '?') : " · bot yo'q"}</div>${loginLine(t)}</div></div></td>
    <td>${status(t)}</td><td>${dateOf(t)} ${daysTag(t)}</td><td><div class="feat">${featsHtml(t)}</div></td><td><div class="acts">${actsHtml(t)}</div></td></tr>`).join('')
    || `<tr><td colspan="5" class="muted">${TENANTS.length ? 'Qidiruvga mos do\'kon yo\'q' : "Do'kon yo'q"}</td></tr>`;
  $('cards').innerHTML = list.map(t => `<div class="shopcard">
    <div class="top"><div class="who">${avaOf(t)}<div><b>${esc(t.name)}</b><div class="muted">${esc(t.slug)}${t.bot ? ' · bot: @' + esc(t.bot_username || '?') : " · bot yo'q"}</div></div></div>${status(t)}</div>
    <div class="meta">Muddat: ${dateOf(t)} · ${daysTag(t)}</div>${loginLine(t)}
    <div class="feat">${featsHtml(t)}</div>
    <div class="acts" style="margin-top:12px">${actsHtml(t).replace('data-act="edit"', 'data-act="edit" class="wide"')}</div></div>`).join('')
    || `<div class="muted">${TENANTS.length ? 'Qidiruvga mos do\'kon yo\'q' : "Do'kon yo'q"}</div>`;
  // chat tanlovi, yangilik tanlovi
  $('c_shop').innerHTML = '<option value="">— sotuvchi —</option>' + TENANTS.map(t => `<option value="${esc(t.slug)}">${esc(t.name)}${UNREAD[t.slug] ? ' (' + UNREAD[t.slug] + ' yangi)' : ''}</option>`).join('');
  $('c_shop').value = CHAT_SLUG;
  const keep = $('a_to').value;
  $('a_to').innerHTML = '<option value="all">Hamma do\'konlar</option>' + TENANTS.map(t => `<option value="${esc(t.slug)}">${esc(t.name)}</option>`).join('');
  $('a_to').value = TENANTS.some(t => t.slug === keep) ? keep : 'all';
  // chat tugmasidagi umumiy yangi xabarlar
  const total = Object.values(UNREAD).reduce((s, n) => s + (n || 0), 0);
  $('navChat').textContent = total; $('navChat').hidden = !total;
  renderDash();
}
function renderDash() {
  const now = Date.now(), total = TENANTS.length;
  const frozen = TENANTS.filter(t => t.frozen).length;
  const expired = TENANTS.filter(t => !t.frozen && t.paid_until && Date.parse(t.paid_until) < now).length;
  const active = total - frozen - expired;
  const unread = Object.values(UNREAD).reduce((s, n) => s + (n || 0), 0);
  const apps = Number($('navApps').textContent) || 0;
  $('kpis').innerHTML = [["Do'konlar", total, ''], ['Faol', active, 'ok'], ['Muddati tugagan', expired, 'bad'], ['Muzlatilgan', frozen, 'warn'], ['Yangi arizalar', apps, 'pri'], ["O'qilmagan chat", unread, 'pri']]
    .map(([l, v, c]) => `<div class="kpi ${c}"><span>${l}</span><b>${v}</b></div>`).join('');
  const soon = TENANTS.filter(t => { const d = daysLeft(t); return !t.frozen && d !== null && d >= 0 && d <= 7; });
  $('dashExp').innerHTML = soon.length
    ? soon.map(t => `<div class="row">${avaOf(t)}<div class="grow"><b>${esc(t.name)}</b><div class="muted small">${esc(t.slug)} · ${dateOf(t)}</div></div><button type="button" class="sm" data-act="edit" data-slug="${esc(t.slug)}">Uzaytirish</button></div>`).join('')
    : '<div class="muted">7 kun ichida muddati tugaydigan do\'kon yo\'q</div>';
  const M = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
  const nowD = new Date(); $('dashDate').textContent = nowD.getDate() + ' ' + M[nowD.getMonth()] + ' ' + nowD.getFullYear() + ' yil';
}
async function loadApps() {
  const list = (await api('/api/owner/applications')).filter(a => a.status === 'new');
  $('navApps').textContent = list.length; $('navApps').hidden = !list.length;
  $('apps').innerHTML = list.length ? list.map(a => `<div class="shopcard" style="margin-bottom:12px"><div class="top"><div><b>${esc(a.name)}</b><div class="muted">${esc(a.first || '')} ${a.username ? '@' + esc(a.username) : ''} · ID: ${esc(a.tg)}</div></div></div><div class="acts" style="margin-top:12px"><button type="button" class="ok" data-app="ok" data-id="${esc(a.id)}">Tasdiqlash</button><button type="button" class="danger" data-app="no" data-id="${esc(a.id)}">Rad etish</button></div></div>`).join('') : '<div class="muted">Yangi ariza yo\'q</div>';
}
// refreshUnread super-admin-chat.js da (UNREAD yangilanadi va render() chaqiriladi)
async function load() { TENANTS = (await api('/api/owner/tenants')).filter(Boolean); await refreshUnread(); await loadApps().catch(() => {}); render(); }

/* ---------- Tahrirlash oynasi (bitta joyda barcha maydonlar) ---------- */
function featToggles(feat, prefix) {
  return FEATS.map(([k, n]) => `<label class="tg"><span>${esc(n)}</span><span class="switch"><input type="checkbox" id="${prefix}${k}"${feat[k] ? ' checked' : ''}><span class="sw"></span></span></label>`).join('');
}
function openEdit(t) {
  const paid = t.paid_until ? t.paid_until.slice(0, 10) : '';
  openModal(`Tahrirlash: ${t.name}`, `
    <div class="msg err" id="e_msg" hidden></div>
    <div class="field"><label for="e_name">Do'kon nomi</label><input id="e_name" value="${esc(t.name)}" autocomplete="off"></div>
    <div class="field"><label>Slug (manzil, o'zgarmaydi)</label><input value="${esc(t.slug)}" disabled></div>

    <h4 class="sec">Savdogar kirishi</h4>
    <div class="field"><label for="e_login">Admin login</label><input id="e_login" value="${esc(t.admin_login || '')}" autocomplete="off" placeholder="masalan: ali.shop"><div class="hint">Admin panelga kirish uchun. 3-40 belgi: harf, raqam, nuqta, _ yoki -</div></div>
    <div class="field"><label for="e_key">Admin paroli</label>
      <div class="inline"><input id="e_key" value="${esc(t.admin_key)}" autocomplete="off"><button type="button" class="ghost" id="e_genkey">Yangi</button><button type="button" class="ghost" id="e_copy">Nusxa</button></div>
    </div>

    <h4 class="sec">To'lov va holat</h4>
    <div class="field"><label for="e_paid">To'lov muddati</label>
      <input id="e_paid" type="date" value="${esc(paid)}">
      <div class="quick">${[1, 3, 6, 12].map(m => `<button type="button" class="ghost sm" data-addm="${m}">+${m} oy</button>`).join('')}<button type="button" class="ghost sm" id="e_clearpaid">Cheksiz</button></div>
      <div class="hint">Bo'sh bo'lsa — muddatsiz (cheksiz)</div>
    </div>
    <label class="tg"><span>Do'konni muzlatish</span><span class="switch"><input type="checkbox" id="e_frozen"${t.frozen ? ' checked' : ''}><span class="sw"></span></span></label>

    <h4 class="sec">Bot va buyurtma xabarlari</h4>
    <div class="field"><label for="e_tok">Bot tokeni</label><input id="e_tok" type="password" autocomplete="off" placeholder="${t.bot ? 'Ulangan. Yangisini ulash uchun kiriting' : "BotFather'dan token"}"><div class="hint">${t.bot ? 'Bot ulangan' + (t.bot_username ? ': @' + esc(t.bot_username) : '') + '. Bo\'sh qoldirsangiz o\'zgarmaydi.' : "Bo'sh qoldirsangiz bot ulanmaydi."}</div>
      ${t.bot ? '<div><button type="button" class="danger sm" id="e_nobot">Botni o\'chirish</button></div>' : ''}
    </div>
    <div class="field"><label for="e_oc">Buyurtma chat ID (ixtiyoriy)</label><input id="e_oc" value="${esc(t.owner_chat || '')}" autocomplete="off"><div class="hint">Bo'sh bo'lsa asosiy chat ishlatiladi</div></div>
    <div class="field"><label for="e_atg">Sotuvchining Telegram ID</label><input id="e_atg" value="${esc(t.admin_tg || '')}" inputmode="numeric" autocomplete="off"><div class="hint">Admin paneli menyusi uchun (@userinfobot dan bilib oling)</div></div>

    <h4 class="sec">Funksiyalar</h4>
    <div class="tg-list">${featToggles(t.features, 'e_f_')}</div>
    <div class="hint" style="margin:8px 0 4px">Hafta aksiyasi va bannerlar o'chirilsa, do'kon saytida ko'rinmaydi.</div>
  `, `<button type="button" class="ghost" data-close>Bekor</button><button type="button" id="e_save">Saqlash</button>`);

  $('e_genkey').onclick = () => { $('e_key').value = genKey(); };
  $('e_copy').onclick = () => copyText($('e_key').value);
  $('e_clearpaid').onclick = () => { $('e_paid').value = ''; };
  document.querySelectorAll('[data-addm]').forEach(b => b.onclick = () => {
    const cur = $('e_paid').value; const base = cur && Date.parse(cur) > Date.now() ? cur : ymd(new Date());
    $('e_paid').value = addMonths(Number(b.dataset.addm), base);
  });
  $('e_save').onclick = () => saveShop(t, false);
  if ($('e_nobot')) $('e_nobot').onclick = () => { if (confirm("Botni o'chirasizmi? Sotuvchi bot orqali xabar olmaydi.")) saveShop(t, true); };
}
async function saveShop(t, clearBot) {
  const name = $('e_name').value.trim();
  if (!name) return modalMsg('e_msg', "Do'kon nomini kiriting");
  const login = $('e_login').value.trim().toLowerCase();
  if (login && !/^[a-z0-9._-]{3,40}$/.test(login)) return modalMsg('e_msg', 'Login 3-40 belgi bo\'lishi kerak: harf, raqam, nuqta, _ yoki -');
  const key = $('e_key').value.trim();
  if (!key) return modalMsg('e_msg', 'Admin paroli bo\'sh bo\'lmasin (Yangi tugmasi bilan yarating)');
  const tok = clearBot ? '' : $('e_tok').value.trim();
  const features = {}; FEATS.forEach(([k]) => { features[k] = $('e_f_' + k).checked; });
  const body = {
    slug: t.slug, name, admin_login: login, frozen: $('e_frozen').checked,
    paid_until: $('e_paid').value || null, features,
    owner_chat: $('e_oc').value.trim(), admin_tg: $('e_atg').value.trim()
  };
  if (key !== t.admin_key) body.admin_key = key;
  if (clearBot) body.bot_token = '';
  else if (tok) body.bot_token = tok;
  const btn = $('e_save'); btn.disabled = true; modalMsg('e_msg', '');
  try {
    const r = await api('/api/owner/tenant/update', body);
    const botFail = !clearBot && tok && r.bot && !r.bot.ok;
    if (botFail) {
      modalMsg('e_msg', "Do'kon ma'lumotlari saqlandi, lekin bot ulanmadi: " + ((r.bot && r.bot.error) || 'tokenni tekshiring') + '. Tokenni to\'g\'rilab, qayta saqlang.');
      btn.disabled = false; await load(); return;
    }
    let text = 'Saqlandi';
    if (clearBot) text = "Saqlandi. Bot o'chirildi";
    else if (tok && r.bot && r.bot.ok) text = 'Saqlandi. Bot ulandi';
    else if (tok && !r.bot) text = "Saqlandi. Bot ulanmadi (server sozlamasi)";
    if (r.adminMenu && r.adminMenu.ok) text += '. Admin menyu o\'rnatildi';
    closeModal(); toast(text, 3500); await load();
  } catch (err) { modalMsg('e_msg', err.message); btn.disabled = false; }
}

/* ---------- Yaratish oynasi (tarif bilan) ---------- */
function updatePlanPreview() {
  const m = Number($('n_plan').value) || 1;
  $('n_prev').textContent = `To'lov muddati: ${addMonths(m)} gacha (${PLANS.find(p => p.m === m).price})`;
}
function credText(login, key) {
  return `Admin panel: ${location.origin}/admin.html\nLogin: ${login}\nParol: ${key}`;
}
function openCreated(login, key, name) {
  openModal("Do'kon yaratildi", `<div class="muted">${esc(name)} uchun savdogar kirish ma'lumoti. Saqlab oling, parolni keyinroq tahrirlashda ko'rish mumkin.</div>
    <div class="cred">
      <div><span class="muted">Admin panel</span><br><code>${esc(location.origin)}/admin.html</code></div>
      <div><span class="muted">Login</span><br><code>${esc(login)}</code></div>
      <div><span class="muted">Parol</span><br><code>${esc(key)}</code></div>
    </div>`,
    `<button type="button" class="ghost" data-close>Yopish</button><button type="button" id="cr_copy">Nusxa olish</button>`);
  $('cr_copy').onclick = () => copyText(credText(login, key));
}
async function createShop() {
  const slug = $('n_slug').value.trim().toLowerCase(), name = $('n_name').value.trim(), login = $('n_login').value.trim().toLowerCase();
  const key = $('n_key').value.trim(), m = Number($('n_plan').value) || 1;
  if (!name) return toast("Do'kon nomini kiriting");
  if (!/^[a-z0-9-]{3,30}$/.test(slug)) return toast("Manzil (slug): 3-30 ta harf, raqam yoki tire");
  if (!/^[a-z0-9._-]{3,40}$/.test(login)) return toast("Savdogar login: 3-40 belgi (harf, raqam, nuqta, _ yoki -)");
  const btn = $('n_add'); btn.disabled = true;
  try {
    const j = await api('/api/owner/tenants', { slug, name, admin_login: login, admin_key: key, paid_until: addMonths(m) });
    ['n_slug', 'n_name', 'n_login', 'n_key'].forEach(i => $(i).value = '');
    $('n_slug').dataset.touched = ''; updatePlanPreview();
    openCreated(login, j.admin_key, name);
    await load();
  } catch (err) { toast(err.message, 3500); }
  finally { btn.disabled = false; }
}

/* ---------- O'chirish (slug tasdiqlash) ---------- */
function openDelete(t) {
  openModal(`O'chirish: ${t.name}`, `<div class="msg err">Bu amal qaytarilmaydi. Do'konning barcha buyurtma, foydalanuvchi, chat va katalog ma'lumotlari o'chadi.</div>
    <div class="field"><label for="d_slug">Tasdiqlash uchun slug ni yozing: <b>${esc(t.slug)}</b></label><input id="d_slug" autocomplete="off" autocapitalize="off"></div>`,
    `<button type="button" class="ghost" data-close>Bekor</button><button type="button" class="danger" id="d_go" disabled>O'chirish</button>`);
  $('d_slug').oninput = () => { $('d_go').disabled = $('d_slug').value.trim() !== t.slug; };
  $('d_go').onclick = async () => {
    $('d_go').disabled = true;
    try { await api('/api/owner/tenant/delete', { slug: t.slug, confirm: $('d_slug').value.trim() }); closeModal(); toast("O'chirildi"); await load(); }
    catch (err) { $('d_go').disabled = false; toast(err.message, 3500); }
  };
}

/* ---------- Ariza tasdiqlash (slug + tarif) ---------- */
function openApprove(a) {
  openModal('Arizani tasdiqlash', `<div class="muted">${esc(a.name)} — ${esc(a.first || '')} ${a.username ? '@' + esc(a.username) : ''}</div>
    <div class="field" style="margin-top:12px"><label for="ap_slug">Do'kon manzili (slug)</label><input id="ap_slug" value="${esc(slugify(a.name))}" autocomplete="off"><div class="hint">a-z, 0-9, tire; 3-30 belgi</div></div>
    <div class="field"><label for="ap_plan">Tarif</label><select id="ap_plan">${planOpts(1)}</select></div>
    <div class="msg err" id="ap_msg" hidden></div>`,
    `<button type="button" class="ghost" data-close>Bekor</button><button type="button" class="ok" id="ap_go">Tasdiqlash</button>`);
  $('ap_go').onclick = async () => {
    const slug = $('ap_slug').value.trim().toLowerCase(), m = Number($('ap_plan').value) || 1;
    $('ap_go').disabled = true; modalMsg('ap_msg', '');
    try {
      const r = await api('/api/owner/applications/approve', { id: a.id, slug, paid_until: addMonths(m) });
      closeModal(); toast("Tasdiqlandi. Sotuvchiga xabar yuborildi. Endi login belgilang", 4000);
      await load();
      const t = TENANTS.find(x => x.slug === r.slug); if (t) openEdit(t);
    } catch (err) { modalMsg('ap_msg', err.message); $('ap_go').disabled = false; }
  };
}

/* ---------- Hodisalar ---------- */
document.addEventListener('click', async e => {
  const tb = e.target.closest('[data-tab-btn]'); if (tb) { showTab(tb.dataset.tabBtn); return; }
  if (e.target.closest('[data-close]')) { closeModal(); return; }
  const ap = e.target.closest('[data-app]');
  if (ap) {
    try {
      const a = (await api('/api/owner/applications')).find(x => x.id === ap.dataset.id);
      if (!a || a.status !== 'new') { toast("Ariza allaqachon ko'rib chiqilgan"); await load(); return; }
      if (ap.dataset.app === 'ok') openApprove(a);
      else {
        if (!confirm('Arizani rad etasizmi?')) return;
        await api('/api/owner/applications/reject', { id: ap.dataset.id }); toast('Rad etildi'); await load();
      }
    } catch (err) { toast(err.message, 3500); }
    return;
  }
  const f = e.target.closest('[data-feat]');
  if (f) {
    try {
      const t = TENANTS.find(x => x.slug === f.dataset.slug); if (!t) return;
      const on = !t.features[f.dataset.feat];
      await api('/api/owner/tenant/update', { slug: t.slug, features: { [f.dataset.feat]: on } });
      toast('Saqlandi'); await load();
    } catch (err) { toast(err.message, 3500); }
    return;
  }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const t = TENANTS.find(x => x.slug === b.dataset.slug); if (!t) return;
  try {
    switch (b.dataset.act) {
      case 'edit': openEdit(t); break;
      case 'copy': await copyText(credText(t.admin_login || '(belgilanmagan)', t.admin_key)); break;
      case 'freeze':
        await api('/api/owner/tenant/update', { slug: t.slug, frozen: !t.frozen });
        toast(t.frozen ? 'Ochildi' : 'Muzlatildi'); await load(); break;
      case 'chat': CHAT_SLUG = t.slug; $('c_shop').value = t.slug; showTab('chat'); await openChat(); break;
      case 'del': openDelete(t); break;
    }
  } catch (err) { toast(err.message, 3500); }
});

async function enter() {
  OKEY = $('okey').value.trim(); if (!OKEY) return;
  modalMsg('lerr', '');
  try {
    await load(); sessionStorage.setItem('owner_key', OKEY);
    $('login').hidden = true; $('app').hidden = false; $('hd').hidden = false;
    let st = 'dash'; try { st = sessionStorage.getItem('sa_tab') || 'dash'; } catch (e) {}
    showTab(st);
  } catch (e) { modalMsg('lerr', e.message); OKEY = ''; }
}
$('enter').onclick = enter;
$('okey').onkeydown = e => { if (e.key === 'Enter') enter(); };
$('logout').onclick = () => { OKEY = ''; try { sessionStorage.removeItem('owner_key'); } catch (e) {} location.reload(); };
$('q_shops').oninput = () => render();
$('n_plan').innerHTML = planOpts(1);
$('n_plan').onchange = updatePlanPreview; updatePlanPreview();
$('n_name').oninput = () => { if (!$('n_slug').dataset.touched) $('n_slug').value = slugify($('n_name').value); };
$('n_slug').oninput = () => { $('n_slug').dataset.touched = '1'; };
$('n_genkey').onclick = () => { $('n_key').value = genKey(); };
$('n_add').onclick = createShop;
async function loadContact() {
  try { const c = await api('/api/owner/platform-contact'); $('c_user').value = c.username || ''; $('c_phone').value = c.phone || ''; $('c_msg').value = c.message || ''; }
  catch (err) { toast(err.message, 3500); }
}
$('c_save').onclick = async () => {
  try {
    const c = await api('/api/owner/platform-contact', { username: $('c_user').value, phone: $('c_phone').value, message: $('c_msg').value });
    $('c_user').value = c.username; $('c_phone').value = c.phone; $('c_msg').value = c.message; toast('Saqlandi');
  } catch (err) { toast(err.message, 3500); }
};
$('a_send').onclick = async () => {
  try {
    await api('/api/owner/announce', { title: $('a_title').value, text: $('a_text').value, to: $('a_to').value });
    $('a_title').value = ''; $('a_text').value = ''; toast('Yuborildi');
  } catch (err) { toast(err.message, 3500); }
};
SAChat.init();
if (OKEY) { $('okey').value = OKEY; enter(); }
