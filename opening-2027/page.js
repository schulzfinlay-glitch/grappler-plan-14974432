(() => {
  const P = window.PAGE, KEY = 'foldline:' + P.client + ':' + P.month;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const posts = $$('.post');
  const blank = () => ({ status: {}, notes: {}, answers: {}, sent: {}, savedAt: 0 });
  let st = blank(), touched = false, busy = false;
  const take = (o) => { const b = blank(); for (const k of ['status', 'notes', 'answers', 'sent']) Object.assign(b[k], (o && o[k]) || {}); b.savedAt = +(o && o.savedAt) || 0; return b; };
  try { st = take(JSON.parse(localStorage.getItem(KEY))); } catch { /* start clean */ }

  function paint() {
    posts.forEach((p) => {
      const s = st.status[p.id];
      $$('.ans button', p).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === s)));
      const c = $('.chg', p), t = $('textarea', c);
      c.hidden = s !== 'change';
      if (t !== document.activeElement) t.value = st.notes[p.id] || '';
    });
    $$('[data-tick]').forEach((t) => { t.checked = !!st.sent[t.dataset.tick]; });
    if ($('#F1') !== document.activeElement) $('#F1').value = st.answers.F1 || '';
    const n = posts.filter((p) => st.status[p.id]).length;
    $('#count').textContent = n === posts.length ? 'All ' + n + ' answered' : n + ' of ' + posts.length + ' answered';
  }
  function save() {
    touched = true; st.savedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* private mode */ }
    $('#msg').textContent = ''; $('#copy').hidden = true; paint();
  }

  posts.forEach((p) => {
    $$('.ans button', p).forEach((b) => b.addEventListener('click', () => {
      if (st.status[p.id] === b.dataset.v) delete st.status[p.id]; else st.status[p.id] = b.dataset.v;
      save(); if (st.status[p.id] === 'change') $('.chg textarea', p).focus();
    }));
    $('.chg textarea', p).addEventListener('input', (e) => { st.notes[p.id] = e.target.value; $('.chg', p).classList.remove('bad'); save(); });
  });
  $$('[data-tick]').forEach((t) => t.addEventListener('change', () => { st.sent[t.dataset.tick] = t.checked; save(); }));
  $('#F1').addEventListener('input', (e) => { st.answers.F1 = e.target.value; save(); });
  // "Yes to all" never overwrites a change already asked for
  $('#all').addEventListener('click', () => { $$('.post', $('#all').parentNode).forEach((p) => { if (st.status[p.id] !== 'change') st.status[p.id] = 'ok'; }); save(); });

  function summary(who) {
    const line = (p) => '  ' + p.dataset.when + '  ' + p.dataset.title;
    const by = (v) => posts.filter((p) => (st.status[p.id] || '') === v);
    const L = ['GRPLR opening posts, from ' + who, ''];
    L.push('Yes (' + by('ok').length + ')', ...by('ok').map(line), '');
    L.push('Change (' + by('change').length + ')', ...by('change').map((p) => line(p) + ': ' + (st.notes[p.id] || '').trim()), '');
    L.push('Not answered (' + by('').length + ')', ...by('').map(line), '');
    $$('[data-tick]').forEach((t) => L.push(t.parentNode.textContent.trim() + ': ' + (t.checked ? 'yes' : 'not ticked')));
    L.push('Filming day: ' + ((st.answers.F1 || '').trim() || 'not given'));
    return L.join('\n');
  }
  $$('[data-send]').forEach((b) => b.addEventListener('click', async () => {
    if (busy) return;
    const say = (t) => { $('#msg').textContent = t; };
    if (!posts.some((p) => st.status[p.id])) { say('Press Yes or Change it on at least one post first.'); return; }
    const empty = posts.find((p) => st.status[p.id] === 'change' && !(st.notes[p.id] || '').trim());
    if (empty) { $('.chg', empty).classList.add('bad'); say('Tell us what to change on “' + empty.dataset.title + '”.'); $('.chg textarea', empty).focus(); return; }
    busy = true; $$('[data-send]').forEach((x) => { x.disabled = true; }); say('Sending…');
    const text = summary(b.dataset.send), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
    try {
      const r = await fetch(P.endpoint, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ client: P.client, month: P.month, state: st, text, source: new URL('../clients/' + P.client + '/' + P.month + '.json', location.href).href }) });
      if (!r.ok || (await r.text()).trim() !== 'ok') throw new Error('not saved');
      $('#copy').hidden = true; say('Sent, thank you. You can come back and change anything.');
    } catch {
      say('That didn’t send. Try again, or copy this and text it to Fin.');
      $('#copy').value = text; $('#copy').hidden = false;
    } finally { clearTimeout(timer); busy = false; $$('[data-send]').forEach((x) => { x.disabled = false; }); }
  }));

  paint();
  // answers already sent, so they show on any phone; never over something just pressed
  fetch(P.endpoint + '?client=' + P.client + '&month=' + P.month).then((r) => r.json()).then((d) => {
    if (d && d.state && !touched && (+d.state.savedAt || 0) > st.savedAt) { st = take(d.state); paint(); }
  }).catch(() => {});
})();
