/* ==========================================================================
   ADMIN: PLATFORMA BILAN CHAT (sotuvchi va platforma o'rtasida yozishma)
   Mijoz chatiga o'xshash ko'rinish. Sotuvchi o'z xabarini tahrirlaydi/o'chiradi
   (super admin tarixda ko'radi). Egasining tahrir/o'chirishlari bu yerda ko'rinmaydi.
   ========================================================================== */
Admin.page('support', 'Platforma bilan chat', async app => {
  const A = Admin;
  const tm = iso => { try { return new Date(iso).toLocaleTimeString(A.UI() === 'ru' ? 'ru-RU' : 'uz-UZ', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  app.innerHTML = `<div class="sup-wrap">
      <div class="sup-head"><span class="sup-ava">P</span><div><b>Platforma</b><small>Savol, shikoyat yoki yordam uchun</small></div></div>
      <div class="sup-list" id="sup"></div>
      <div class="sup-input"><textarea id="supTxt" rows="1" placeholder="Xabar yozing..."></textarea><button type="button" id="supSend" aria-label="Yuborish">&#10148;</button></div>
    </div>`;
  const box = A.$('#sup');
  const bubble = m => {
    const mine = m.from === 'seller';
    const acts = mine ? `<div class="sup-acts"><button type="button" data-sact="edit" data-id="${A.esc(m.id)}" data-text="${A.esc(m.text)}">Tahrir</button><button type="button" data-sact="del" data-id="${A.esc(m.id)}">O'chirish</button></div>` : '';
    return `<div class="sup-msg ${mine ? 'me' : 'them'}">${A.esc(m.text)}<small>${tm(m.created)}${m.edited ? ' · tahrirlangan' : ''}</small>${acts}</div>`;
  };
  const load = async () => {
    const list = await A.api('/api/admin/owner-chat');
    box.innerHTML = list.length ? list.map(bubble).join('') : '<div class="muted small" style="margin:auto">Hozircha xabar yo\'q</div>';
    box.scrollTop = box.scrollHeight;
  };
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-sact]'); if (!b) return;
    try {
      if (b.dataset.sact === 'del') { if (!(await A.confirm(A.T("Xabarni o'chirasizmi?"), { danger: true, ok: A.T("O'chirish") }))) return; await A.api('/api/admin/owner-chat/delete', 'POST', { id: b.dataset.id }); }
      if (b.dataset.sact === 'edit') { const t = prompt(A.T('Xabarni tahrirlash:'), b.dataset.text || ''); if (t === null || !t.trim() || t.trim() === b.dataset.text) return; await A.api('/api/admin/owner-chat/edit', 'POST', { id: b.dataset.id, text: t.trim() }); }
      await load();
    } catch (err) { A.toast(err.message, 'err'); }
  });
  const send = async () => {
    const tx = A.$('#supTxt'), t = tx.value.trim(); if (!t) return;
    try { await A.api('/api/admin/owner-chat', 'POST', { text: t }); tx.value = ''; await load(); }
    catch (e) { A.toast(e.message, 'err'); }
  };
  A.$('#supSend').onclick = send;
  A.$('#supTxt').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && innerWidth > 900) { e.preventDefault(); send(); } });
  // klaviatura chiqqanda yozish maydoni uning ustida qoladi, yopilganda tushadi
  const fit = () => {
    const vv = window.visualViewport, W = window.Telegram && window.Telegram.WebApp;
    let h = vv ? vv.height : innerHeight; if (W && W.viewportHeight) h = Math.min(h, W.viewportHeight);
    document.documentElement.style.setProperty('--vvh', Math.round(h) + 'px'); box.scrollTop = box.scrollHeight;
  };
  fit();
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', fit); window.visualViewport.addEventListener('scroll', fit); }
  addEventListener('resize', fit);
  { const W = window.Telegram && window.Telegram.WebApp; if (W && W.onEvent) { try { W.onEvent('viewportChanged', fit); } catch (e) {} } }
  try { await load(); } catch (e) { if (e.status !== 401) box.innerHTML = '<div class="muted">' + A.esc(e.message) + '</div>'; }
  const timer = setInterval(() => { if (!document.body.contains(box)) return clearInterval(timer); load().catch(() => {}); }, 15000);
});
