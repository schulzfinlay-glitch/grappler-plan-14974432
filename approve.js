/* Foldline approval page. Loads clients/<c>/<m>.js (window.MONTH), renders each post as it
   will look, and keeps the client's answers (approve, change, missing facts) in localStorage
   until they send them. No build step. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SPOT = /\[\[([A-Z]\d+(?:\.\d+)?)\]\]/g;

  const q = new URLSearchParams(location.search);
  const ok = (v) => /^[a-z0-9-]{1,40}$/.test(v || '');
  const CFG = window.APPROVALS || {};
  const client = ok(q.get('c')) ? q.get('c') : (ok(CFG.client) ? CFG.client : 'grappler');
  const month = ok(q.get('m')) ? q.get('m') : (ok(CFG.month) ? CFG.month : '2027-01');
  const KEY = `foldline:${client}:${month}`;
  let remote = null; // the latest answers saved in the Google Sheet, if connected

  const s = document.createElement('script');
  s.src = `clients/${client}/${month}.js`;
  /* the sheet keeps the latest answers, so they follow the client to any device (and show for us) */
  async function fetchRemote() {
    if (!CFG.endpoint) return;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(`${CFG.endpoint}?client=${client}&month=${month}`, { signal: ctl.signal });
      clearTimeout(t);
      const j = await r.json();
      if (j && j.state && typeof j.state === 'object') remote = j.state;
    } catch { /* offline or not connected: local answers only */ }
  }
  s.onload = async () => { if (!window.MONTH) return fail(); await fetchRemote(); start(window.MONTH); };
  s.onerror = fail;
  document.head.append(s);

  function fail() {
    $('#title').textContent = 'We couldn’t find that month.';
    $('#lede').textContent = 'Check the link Foldline sent you, or ask us to send it again.';
    $('.board').hidden = true; $('.dock').hidden = true;
  }

  const BELTS = {
    White: ['#F3EEE4', '#171311'], Grey: ['#8E9094', '#171311'], Yellow: ['#E2B41F', '#171311'],
    Orange: ['#D9681E', '#171311'], Green: ['#2D7A3B', '#171311'], Blue: ['#2450A6', '#171311'],
    Purple: ['#5B2D8E', '#171311'], Brown: ['#6A4227', '#171311'], Black: ['#1B1716', '#B0271F'],
  };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const d8 = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const longDate = (iso) => { const d = d8(iso); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const shortDate = (iso) => { const d = d8(iso); return `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
  const FORMAT = { carousel: 'Feed post', story: 'Story', open: 'Open slot', single: 'Feed post', organic: 'Organic', shoot: 'Shoot day' };
  const isOrganic = (p) => p.format === 'organic' || p.format === 'shoot';
  const chipLabel = (p) => (p.format === 'shoot' ? 'Shoot' : p.format === 'organic' ? (p.kind === 'Story' ? 'Story' : 'Film') : p.format === 'story' ? 'Story' : 'Post');

  let M, st, view = 'all', mode = 'plan';

  function load() {
    const blank = { status: {}, notes: {}, answers: {}, sent: {}, savedAt: 0 };
    let local = {};
    try { local = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { local = {}; }
    /* whichever was saved last wins: this browser, or the last send to the sheet */
    const pick = remote && (+remote.savedAt || 0) > (+local.savedAt || 0) ? remote : local;
    return Object.assign(blank, pick);
  }
  const save = () => { st.savedAt = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* private mode: answers last for this visit */ } };

  /* every string in a post, for finding its spots */
  const strings = (p) => JSON.stringify([p.caption, p.fb, p.slides, p.frames, p.capture, p.who]);
  const needsOf = (p) => [...new Set([...strings(p).matchAll(SPOT)].map((m) => m[1]))].filter((id) => M.needs[id]);
  const answered = (id) => (M.needs[id]?.photo ? !!st.sent[id] : !!(st.answers[id] || '').trim());

  /* text with spots: unanswered spots show their label as a blue chip */
  function fill(str) {
    if (!str) return '';
    let out = '', last = 0;
    for (const m of str.matchAll(SPOT)) {
      out += esc(str.slice(last, m.index));
      out += spot(m[1]);
      last = m.index + m[0].length;
    }
    return (out + esc(str.slice(last))).replace(/\n/g, '<br>');
  }
  function spot(id) {
    const n = M.needs[id]; if (!n) return esc(id);
    const a = (st.answers[id] || '').trim();
    return `<span class="spot${a ? ' is-filled' : ''}" data-need="${id}" title="${esc(n.ask)}">${a ? esc(a) : esc(n.label)}</span>`;
  }
  const plain = (str) => (str || '').replace(SPOT, (_, id) => (st.answers[id] || '').trim() || `[${M.needs[id]?.label || id}]`);

  /* ---------- slides ---------- */
  const mark = () => `<span class="wm">GRAPPLER</span>`;
  function beltSvg(name) {
    const [c, rank] = BELTS[name] || BELTS.White;
    return `<svg class="belt-svg" viewBox="0 0 400 60" aria-hidden="true">
      <rect x="0" y="6" width="400" height="48" fill="${c}"/>
      <path d="M0 18H400M0 30H400M0 42H400" stroke="rgba(0,0,0,.16)" stroke-width="1.2" stroke-dasharray="4 3"/>
      <rect x="286" y="6" width="74" height="48" fill="${rank}"/>
    </svg>`;
  }
  function slide(sl, i, total, p) {
    const label = `Slide ${i + 1} of ${total}`;
    const wrap = (cls, inner) => `<div class="sl ${cls}" role="group" aria-roledescription="slide" aria-label="${label}">${inner}</div>`;
    switch (sl.t) {
      case 'belt': return wrap('sl-belt', `
        <p class="sl-k">White to black · ${String(sl.n).padStart(2, '0')}/09</p>
        <div class="sl-mid">${beltSvg(sl.belt)}<p class="sl-big">${esc(sl.belt)} belt</p><p class="sl-small">${esc(sl.stage)}</p></div>
        ${mark()}`);
      case 'type': return wrap(`sl-type bg-${sl.bg || 'clay'}`, `
        ${sl.kicker ? `<p class="sl-k">${fill(sl.kicker)}</p>` : '<span></span>'}
        <div class="sl-mid"><p class="sl-big">${fill(sl.big)}</p>${sl.small ? `<p class="sl-small">${fill(sl.small)}</p>` : ''}</div>
        ${mark()}`);
      case 'qa': return wrap('sl-qa', `
        <p class="sl-k">${String(sl.n).padStart(2, '0')}</p>
        <div class="sl-mid"><p class="sl-big">“${esc(sl.q)}”</p><p class="sl-small">${fill(sl.a)}</p></div>
        ${mark()}`);
      case 'cta': return wrap('sl-cta', `
        <span></span>
        <div class="sl-mid"><p class="sl-big">${fill(sl.big)}</p><p class="sl-small">${fill(sl.small)}</p></div>
        ${mark()}`);
      case 'rules': return wrap('sl-rules', `
        <p class="sl-k">The mat</p>
        <div class="sl-mid"><p class="sl-big">${esc(sl.big)}</p><ul>${sl.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
        ${mark()}`);
      case 'photo': {
        const sent = st.sent[sl.need];
        return wrap('sl-photo', `
          <div class="ph" data-photo="${sl.need}">
            <p class="ph-k">${sent ? 'Photo sent' : 'Your photo goes here'}</p>
            <p class="ph-b">${esc(sl.brief)}</p>
            <p class="ph-id">${esc(M.needs[sl.need]?.label || '')}</p>
          </div>`);
      }
      default: return wrap('', '');
    }
  }
  function frame(fr, i, total) {
    const label = `Frame ${i + 1} of ${total}`;
    let inner = '';
    if (fr.t === 'type') inner = `<div class="fr-mid"><p class="fr-big">${fill(fr.big)}</p>${fr.small ? `<p class="fr-small">${fill(fr.small)}</p>` : ''}</div>`;
    if (fr.t === 'poll') inner = `<div class="fr-mid"><p class="fr-big">${esc(fr.q)}</p><div class="stk stk-poll">${fr.opts.map((o) => `<span>${esc(o)}</span>`).join('')}</div><p class="fr-tag">Poll</p></div>`;
    if (fr.t === 'question') inner = `<div class="fr-mid"><div class="stk stk-q"><p>${esc(fr.q)}</p><span>Type something…</span></div><p class="fr-tag">Question box</p></div>`;
    if (fr.t === 'link') inner = `<div class="fr-mid"><p class="fr-big">${fill(fr.big)}</p><div class="stk stk-link">↗ ${esc(fr.label)}</div><p class="fr-tag">Link to ${fill(fr.url)}</p></div>`;
    if (fr.t === 'countdown') inner = `<div class="fr-mid"><div class="stk stk-cd"><p>${esc(fr.label)}</p><span>${fill(fr.when)}</span></div><p class="fr-tag">Countdown: followers can tap for a reminder</p></div>`;
    return `<div class="fr bg-${fr.bg || 'clay'}" role="group" aria-roledescription="frame" aria-label="${label}">${inner}${mark()}</div>`;
  }

  /* ---------- previews ---------- */
  function feedPreview(p, net) {
    const n = p.slides.length;
    const cap = net === 'facebook' && p.fb ? p.fb : p.caption;
    const tags = [M.tags, p.tags].filter(Boolean).join(' ');
    return `<div class="pv pv-feed" data-net="${net}">
      <div class="pv-head"><img src="${esc(M.logo)}" alt=""><span><b>${esc(M.handle)}</b><small>${net === 'facebook' ? 'Facebook Page' : 'Mackay'}</small></span></div>
      <div class="pv-media">
        <div class="track" tabindex="0" aria-label="${n > 1 ? `${n} slides. Use the arrows or swipe.` : 'Post image'}">${p.slides.map((sl, i) => slide(sl, i, n, p)).join('')}</div>
        ${n > 1 ? `<button class="nav prev" type="button" aria-label="Previous slide" disabled>‹</button><button class="nav next" type="button" aria-label="Next slide">›</button><span class="count" aria-hidden="true">1/${n}</span>` : ''}
      </div>
      ${n > 1 ? `<div class="dots" aria-hidden="true">${p.slides.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}
      <div class="pv-cap is-short"><p><b>${esc(M.handle)}</b> ${fill(cap)}${tags ? `<br><br><span class="tags">${esc(tags)}</span>` : ''}</p><button class="more" type="button">more</button></div>
    </div>`;
  }
  function storyPreview(p) {
    const n = p.frames.length;
    return `<div class="pv pv-story">
      <div class="bars" aria-hidden="true">${p.frames.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>
      <div class="pv-shead"><img src="${esc(M.logo)}" alt=""><b>${esc(M.handle)}</b></div>
      <div class="track" tabindex="0" aria-label="${n} story frames. Use the arrows or swipe.">${p.frames.map((f, i) => frame(f, i, n)).join('')}</div>
      <button class="nav prev" type="button" aria-label="Previous frame" disabled>‹</button><button class="nav next" type="button" aria-label="Next frame">›</button>
    </div>`;
  }
  function organicPreview(p) {
    const tall = p.kind === 'Reel' || p.kind === 'Story';
    return `<div class="pv pv-org${tall ? ' is-tall' : ''}">
      <p class="og-k">Organic · ${esc(p.kind)}</p>
      <p class="og-big">${esc(p.title)}</p>
      <p class="og-b">${esc(tall ? (p.kind === 'Reel' ? 'A short vertical video filmed at the gym' : 'Raw clips and photos, gone in 24 hours') : 'Photos from the gym')}</p>
      <p class="og-foot">Filmed or photographed at the gym · sent to you before it posts</p>
    </div>`;
  }
  function shootPreview(p) {
    return `<div class="pv pv-shoot">
      <p class="og-k">Shoot day</p>
      <p class="og-big">${esc(p.title)}</p>
      <p class="og-b">${longDate(p.date)} · about an hour</p>
      <p class="og-foot">What it makes:</p>
      <ul class="og-list">${M.posts.filter((x) => x.from?.includes(p.id)).map((x) => `<li>${esc(shortDate(x.date))} · ${esc(x.title)}</li>`).join('')}<li>Clips for February</li></ul>
    </div>`;
  }
  const ref = (id) => {
    const r = M.posts.find((x) => x.id === id);
    return r ? `<button class="ref" type="button" data-go="${r.id}"><span>${esc(shortDate(r.date))}</span> ${esc(r.title)}</button>` : '';
  };
  function openPreview(p) {
    return `<div class="pv pv-open"><p class="op-k">Open slot</p><p class="op-b">${esc(p.caption)}</p></div>`;
  }

  /* ---------- one post ---------- */
  const typeLabel = (p) => (p.format === 'shoot' ? 'Shoot day' : p.format === 'organic' ? ({ Reel: 'Reel', Story: 'Story', Post: 'Photos' }[p.kind] || p.kind) : p.format === 'story' ? 'Story' : p.format === 'open' ? 'Open slot' : 'Feed post');
  const kindOf = (p) => (p.format === 'shoot' ? 'shoot' : isOrganic(p) ? 'organic' : 'planned');
  function planBrief(p) {
    if (p.format === 'carousel') {
      const n = p.slides.length, photos = p.slides.some((x) => x.t === 'photo');
      return `${n > 1 ? `A ${n}-slide carousel` : 'A single image'}${photos ? ' using your photos' : ' in Grappler’s colours'}, with a caption.`;
    }
    if (p.format === 'story') {
      const st2 = [...new Set(p.frames.map((f) => ({ poll: 'a poll', question: 'a question box', link: 'a link', countdown: 'a countdown' }[f.t])).filter(Boolean))];
      return `A ${p.frames.length}-frame story${st2.length ? ` with ${st2.join(' and ')}` : ''}.`;
    }
    return '';
  }
  function infoBlock(p, panel) {
    const needs = needsOf(p);
    const okLabel = p.format === 'shoot' ? 'That works' : isOrganic(p) || p.format === 'open' ? 'Plan looks good' : panel ? 'Approve the plan' : 'Approve';
    const brief = planBrief(p);
    return `
        <p class="meta"><span class="kind-dot" aria-hidden="true"></span><time datetime="${p.date}">${longDate(p.date)}</time> · ${isOrganic(p) ? (p.format === 'shoot' ? 'Shoot day' : `Organic ${esc(p.kind.toLowerCase())}`) : `Planned ${FORMAT[p.format].toLowerCase()}`}${p.series ? ` · ${esc(p.series)}` : ''}</p>
        <h2 id="${p.id}-h${panel ? '-p' : ''}">${esc(p.title)}</h2>
        <p class="pillar"><span>${esc(p.pillar)}</span>${p.mustApprove ? '<span class="must">Needs your yes</span>' : ''}</p>
        ${panel && brief ? `<p class="brief"><b>What it is:</b> ${esc(brief)}</p>` : ''}
        <p class="why">${esc(p.why)}</p>
        ${p.reply ? `<p class="small">${esc(p.reply)}</p>` : ''}
        ${isOrganic(p) ? `<dl class="org">
          <div><dt>${p.format === 'shoot' ? 'What we’ll film' : 'What it will be'}</dt><dd>${fill(p.capture)}</dd></div>
          <div><dt>${p.format === 'shoot' ? 'When' : 'Who films'}</dt><dd>${fill(p.who)}</dd></div>
          ${p.format === 'organic' ? '<div><dt>Before it posts</dt><dd>We send it to you for a quick yes.</dd></div>' : ''}
        </dl>` : ''}
        ${p.from?.length || p.next ? `<div class="links">
          ${p.from?.length ? `<p><span class="lk">Builds on</span> ${p.from.map(ref).join(' ')}</p>` : ''}
          ${p.next ? `<p><span class="lk">Leads to</span> ${esc(p.next)}</p>` : ''}
        </div>` : ''}
        ${needs.length ? `<div class="post-needs"><h3>We need from you</h3>${needs.map((id) => needField(id)).join('')}</div>` : ''}
        ${panel && !isOrganic(p) && p.format !== 'open' ? `<p><button class="btn btn-line" type="button" data-draft="${p.id}">See the draft post</button></p>` : ''}
        ${!panel && p.alt ? `<details class="alt"><summary>Description for screen readers</summary><p>${esc(p.alt)}</p></details>` : ''}
        <div class="decide">
          <div class="decide-btns" role="group" aria-label="Your answer for ${esc(p.title)}">
            <button class="btn btn-ok" type="button" data-act="ok" aria-pressed="false">${okLabel}</button>
            <button class="btn btn-line" type="button" data-act="change" aria-pressed="false">Ask for a change</button>
          </div>
          <label class="change" hidden><span>What should change?</span><textarea rows="3" placeholder="e.g. Move this to the Saturday, or swap it for a kids’ class photo.">${esc(st.notes[p.id] || '')}</textarea></label>
          <p class="state" aria-live="polite"></p>
        </div>`;
  }
  function postHtml(p) {
    const pv = p.format === 'story' ? storyPreview(p) : p.format === 'open' ? openPreview(p) : p.format === 'organic' ? organicPreview(p) : p.format === 'shoot' ? shootPreview(p) : feedPreview(p, 'instagram');
    return `<article class="post${isOrganic(p) ? ' is-org' : ''}" id="${p.id}" data-id="${p.id}" data-kind="${kindOf(p)}" aria-labelledby="${p.id}-h">
      <div class="post-pv">
        ${p.format === 'carousel' ? `<div class="seg" role="radiogroup" aria-label="Show as"><button role="radio" aria-checked="true" data-net="instagram">Instagram</button><button role="radio" aria-checked="false" data-net="facebook">Facebook</button></div>` : ''}
        <div class="pv-slot">${pv}</div>
      </div>
      <div class="post-info">${infoBlock(p, false)}</div>
    </article>`;
  }
  function needField(id, extra = '') {
    const n = M.needs[id];
    const fid = `${id}-${Math.random().toString(36).slice(2, 7)}`;
    if (n.photo) {
      const up = CFG.uploadUrl?.[client];
      return `<div class="need need-photo" data-need-field="${id}"><p class="need-l">${esc(n.label)}</p><p class="need-a">${esc(n.ask)}</p>
        <div class="need-row">${up ? `<a class="btn btn-line" href="${esc(up)}" target="_blank" rel="noopener">Open the photo folder</a>` : '<span class="small">Send photos to your Foldline folder or by message.</span>'}
        <label class="tick"><input type="checkbox" data-sent="${id}" ${st.sent[id] ? 'checked' : ''}> I’ve sent it</label></div>${extra}</div>`;
    }
    return `<div class="need" data-need-field="${id}"><label class="need-l" for="${fid}">${esc(n.label)}</label><p class="need-a">${esc(n.ask)}</p>
      ${n.url ? `<input id="${fid}" type="url" inputmode="url" data-answer="${id}" value="${esc(st.answers[id] || '')}" placeholder="https://">`
               : `<textarea id="${fid}" rows="2" data-answer="${id}" placeholder="Your answer">${esc(st.answers[id] || '')}</textarea>`}${extra}</div>`;
  }

  /* ---------- carousels ---------- */
  function wireTrack(root) {
    const track = $('.track', root); if (!track) return;
    const prev = $('.prev', root), next = $('.next', root), count = $('.count', root);
    const dots = $$('.dots i, .bars i', root);
    const n = track.children.length;
    const at = () => Math.round(track.scrollLeft / track.clientWidth);
    const go = (i) => track.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const sync = () => {
      const i = at();
      if (prev) prev.disabled = i <= 0;
      if (next) next.disabled = i >= n - 1;
      if (count) count.textContent = `${i + 1}/${n}`;
      dots.forEach((d, k) => d.classList.toggle('on', root.classList.contains('pv-story') ? k <= i : k === i));
    };
    prev?.addEventListener('click', () => go(at() - 1));
    next?.addEventListener('click', () => go(at() + 1));
    track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    track.addEventListener('scrollend', sync);
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(at() + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(at() - 1); }
    });
    const cap = $('.pv-cap', root);
    const more = $('.more', root);
    if (cap && more) {
      requestAnimationFrame(() => { const p = $('p', cap); if (p.scrollHeight <= p.clientHeight + 2) more.hidden = true; });
      more.addEventListener('click', () => { cap.classList.remove('is-short'); more.hidden = true; });
    }
  }

  /* ---------- state ---------- */
  function statusOf(p) {
    const s = st.status[p.id];
    if (s === 'change') return 'change';
    if (s === 'ok') return 'ok';
    return 'todo';
  }
  function paintPost(el, p) {
    const s = statusOf(p);
    el.dataset.status = s;
    const [okB, chB] = $$('[data-act]', el);
    okB.setAttribute('aria-pressed', String(s === 'ok'));
    chB.setAttribute('aria-pressed', String(s === 'change'));
    const box = $('.change', el);
    box.hidden = s !== 'change';
    const open = needsOf(p).filter((id) => !answered(id));
    const msg = $('.state', el);
    if (s === 'ok' && p.format === 'organic') msg.textContent = 'Plan approved. We send the finished one to you before it posts.';
    else if (s === 'ok' && p.format === 'shoot') msg.textContent = open.length ? 'Plan approved. We still need a time that suits you, above.' : 'Booked. We’ll confirm the day before.';
    else if (s === 'ok' && el.classList.contains('item') && !open.length) msg.textContent = 'Approved. The draft is under Draft posts if you want to check the wording.';
    else if (s === 'ok') msg.textContent = open.length ? `Approved. Still waiting on ${open.length} answer${open.length > 1 ? 's' : ''} above before it can go out.` : 'Approved. Ready to schedule.';
    else if (s === 'change') msg.textContent = 'We’ll change it and send it back to you.';
    else msg.textContent = p.mustApprove ? 'This one goes out only with your yes.' : p.format === 'organic' ? 'You’re approving the plan. The finished clip comes to you before it posts.' : '';
  }
  function paintAll() {
    $$('.post, .item').forEach((el) => paintPost(el, M.posts.find((p) => p.id === el.dataset.id)));
    const total = M.posts.length;
    const nOk = M.posts.filter((p) => statusOf(p) === 'ok').length;
    const nCh = M.posts.filter((p) => statusOf(p) === 'change').length;
    const left = total - nOk - nCh;
    $('#bar-ok').style.width = `${(nOk / total) * 100}%`;
    $('#bar-ch').style.width = `${(nCh / total) * 100}%`;
    $('#tally-text').innerHTML = `<b>${nOk}</b> approved · <b>${nCh}</b> to change · <b>${left}</b> still to check`;
    const allNeeds = Object.keys(M.needs).filter((id) => M.posts.some((p) => needsOf(p).includes(id)));
    const open = allNeeds.filter((id) => !answered(id));
    $('#needs-count').textContent = open.length ? `${open.length} of ${allNeeds.length}` : 'All';
    $('#needs-line').textContent = open.length ? 'things we still need from you (dates, prices, photos).' : 'the answers are in. Thank you.';
    $('#dock-text').innerHTML = `<b>${nOk + nCh} of ${total}</b> answered${open.length ? ` · ${open.length} facts to go` : ''}`;
    $$('.bc-item').forEach((b) => { b.dataset.status = statusOf(M.posts.find((p) => p.id === b.dataset.go)); });
    filter();
  }
  function filter() {
    let shown = 0;
    $$('.post').forEach((el) => {
      const show = view === 'all' || el.dataset.status === view || el.dataset.kind === view;
      el.hidden = !show; if (show) shown++;
    });
    $('#empty').hidden = mode !== 'posts' || shown > 0;
    $$('.bc-item').forEach((b) => {
      const p = M.posts.find((x) => x.id === b.dataset.go);
      b.classList.toggle('is-dim', !(view === 'all' || statusOf(p) === view || kindOf(p) === view));
    });
  }
  function refreshSpots(id) {
    const a = (st.answers[id] || '').trim();
    $$(`.spot[data-need="${id}"]`).forEach((sp) => { sp.textContent = a || M.needs[id].label; sp.classList.toggle('is-filled', !!a); });
  }

  /* ---------- the big month calendar ---------- */
  function bigCalendar() {
    const first = d8(M.posts[0].date);
    const y = first.getFullYear(), m = first.getMonth();
    const days = new Date(y, m + 1, 0).getDate();
    const lead = (new Date(y, m, 1).getDay() + 6) % 7; // weeks start Monday
    let h = `<div class="bc-grid" role="list" aria-label="${esc(M.month)}">`;
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].forEach((d) => { h += `<span class="bc-dow" aria-hidden="true">${d}</span>`; });
    for (let i = 0; i < lead; i++) h += '<span class="bc-day is-pad" aria-hidden="true"></span>';
    for (let d = 1; d <= days; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const ps = M.posts.filter((p) => p.date === iso);
      const dow = d8(iso).getDay();
      h += `<div class="bc-day${ps.length ? '' : ' is-empty'}${dow === 0 || dow === 6 ? ' is-wkend' : ''}" role="listitem">
        <p class="bc-date"><span class="bc-n">${d}</span><span class="bc-wd">${DAYS[dow].slice(0, 3)}</span></p>
        ${ps.map((p) => `<button class="bc-item" type="button" data-go="${p.id}" data-kind="${kindOf(p)}" data-fmt="${p.format}" aria-haspopup="dialog">
          <span class="bc-type">${esc(typeLabel(p))}${p.series ? ` · ${esc(p.series.replace(' of ', '/'))}` : ''}${p.mustApprove ? '<span class="bc-yes">Your yes</span>' : ''}</span>
          <span class="bc-title">${esc(p.title)}</span>
          <span class="bc-mark" aria-hidden="true"></span>
        </button>`).join('')}
      </div>`;
    }
    const n = (k) => M.posts.filter((p) => kindOf(p) === k).length;
    return h + `</div>
      <p class="legend"><span data-kind="planned">Planned (${n('planned')}): designed by us</span><span data-kind="organic">Organic (${n('organic')}): filmed at the gym</span><span data-kind="shoot">Shoot day (${n('shoot')})</span><span class="lg-ok">✓ approved</span></p>`;
  }

  /* ---------- the panel for one item ---------- */
  function openItem(id) {
    const p = M.posts.find((x) => x.id === id); if (!p) return;
    const dlg = $('#item-dlg');
    $('#item-body').innerHTML = `<div class="item${isOrganic(p) ? ' is-org' : ''}" data-id="${p.id}" data-kind="${kindOf(p)}">${infoBlock(p, true)}</div>`;
    dlg.setAttribute('aria-labelledby', `${p.id}-h-p`);
    paintAll();
    if (!dlg.open) dlg.showModal();
    $('#item-body').scrollTop = 0;
  }

  /* ---------- sending ---------- */
  function summary() {
    const L = [];
    L.push(`${M.client} · ${M.month}: answers`);
    L.push('');
    const ok = M.posts.filter((p) => statusOf(p) === 'ok');
    const ch = M.posts.filter((p) => statusOf(p) === 'change');
    const todo = M.posts.filter((p) => statusOf(p) === 'todo');
    L.push(`Approved (${ok.length})`);
    ok.forEach((p) => L.push(`  ${shortDate(p.date)}  ${p.title}`));
    L.push('');
    L.push(`Changes (${ch.length})`);
    ch.forEach((p) => L.push(`  ${shortDate(p.date)}  ${p.title}: ${(st.notes[p.id] || '').trim() || '(no note)'}`));
    L.push('');
    L.push(`Not answered yet (${todo.length})`);
    todo.forEach((p) => L.push(`  ${shortDate(p.date)}  ${p.title}${p.mustApprove ? '  (needs a yes)' : ''}`));
    L.push('');
    L.push('What you told us');
    Object.keys(M.needs).forEach((id) => {
      const n = M.needs[id];
      if (!M.posts.some((p) => needsOf(p).includes(id))) return;
      const a = n.photo ? (st.sent[id] ? 'sent' : '') : (st.answers[id] || '').trim();
      L.push(`  ${id} ${n.label}: ${a || '(still needed)'}`);
    });
    return L.join('\n');
  }
  async function send() {
    const text = summary();
    if (CFG.endpoint) {
      try {
        const r = await fetch(CFG.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ client, month, state: st, text, source: new URL(`clients/${client}/${month}.json`, location.href).href }) });
        if (!r.ok) throw new Error(String(r.status));
        $('#send-note').textContent = 'Sent. Thank you. You can come back and change anything until the due date.';
        $('#send-now').hidden = true;
        return;
      } catch { $('#send-note').textContent = 'That didn’t send. Copy the text below and email it to us instead.'; return; }
    }
    if (CFG.email) {
      location.href = `mailto:${CFG.email}?subject=${encodeURIComponent(`${M.client} ${M.month}: answers`)}&body=${encodeURIComponent(text)}`;
    }
  }

  /* ---------- start ---------- */
  function overview() {
    const planned = M.posts.filter((p) => !isOrganic(p));
    const org = M.posts.filter((p) => p.format === 'organic');
    const shoots = M.posts.filter((p) => p.format === 'shoot');
    const feedP = planned.filter((p) => p.format !== 'story').length, storyP = planned.filter((p) => p.format === 'story').length;
    const reels = org.filter((p) => p.kind === 'Reel').length, storyO = org.filter((p) => p.kind === 'Story').length, postO = org.filter((p) => p.kind === 'Post').length;
    const days = new Set(M.posts.filter((p) => p.format !== 'shoot').map((p) => p.date)).size;
    const dateOf = (x) => (typeof x === 'string' ? M.posts.find((p) => p.id === x)?.date || '' : '9999');
    const byDate = (steps) => [...steps].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
    const step = (s2) => typeof s2 === 'string' ? `<li>${ref(s2)}</li>` : `<li class="future">${esc(s2.future)}</li>`;
    $('#plan').innerHTML = `
      <div class="msg">
        <p class="kicker">This month’s message</p>
        <p class="msg-big">${esc(M.message)}</p>
        <p class="msg-goal"><b>What it’s for:</b> ${esc(M.goal)}</p>
      </div>
      <div class="mix">
        <h2>What the ${new Date(+M.posts[0].date.slice(0, 4), +M.posts[0].date.slice(5, 7), 0).getDate()} days hold</h2>
        <p class="mix-sub">Something goes out on ${days} days. Tap anything on the calendar to see what it is, why it’s there and what it leads to.</p>
        <div class="mix-cols">
          <div class="mix-col" data-kind="planned"><p class="mix-n">${planned.length}</p><p class="mix-l">Planned</p><p class="mix-d">Designed by us: ${feedP} feed posts and ${storyP} story sets. Drafts are under Draft posts once you’re happy with the plan.</p></div>
          <div class="mix-col" data-kind="organic"><p class="mix-n">${org.length}</p><p class="mix-l">Organic</p><p class="mix-d">Filmed and photographed at the gym: ${reels} Reels, ${storyO} Sunday stories${postO ? ` and ${postO} photo post` : ''}. We show the type; you see each one before it posts.</p></div>
          <div class="mix-col" data-kind="shoot"><p class="mix-n">${shoots.length}</p><p class="mix-l">Shoot day</p><p class="mix-d">One hour that supplies the month’s coach content.</p></div>
        </div>
        <div class="bc" id="bigcal">${bigCalendar()}</div>
      </div>
      <div class="week">
        <h2>A normal week</h2>
        <ol class="week-row">${M.week.map((w) => `<li data-kind="${w.kind}"><span class="wk-d">${esc(w.day)}</span><span class="wk-w">${esc(w.what)}</span><span class="wk-n">${esc(w.note)}</span></li>`).join('')}</ol>
      </div>
      <div class="threads">
        <h2>How the posts connect</h2>
        <p class="mix-sub">Most posts set up a later one. Tap a step to see it.</p>
        ${M.threads.map((t) => `<div class="thread"><h3>${esc(t.title)}</h3><ol>${byDate(t.steps).map(step).join('')}</ol></div>`).join('')}
      </div>`;
  }

  function start(m) {
    M = m; st = load();
    M.posts.sort((a, b) => a.date.localeCompare(b.date) || (a.format === 'shoot') - (b.format === 'shoot'));
    document.title = `${M.client}: ${M.month} posts · Foldline`;
    const t = M.theme;
    const r = document.documentElement.style;
    r.setProperty('--c-ground', t.ground); r.setProperty('--c-paper', t.paper); r.setProperty('--c-ink', t.ink);
    r.setProperty('--c-clay', t.clay); r.setProperty('--c-clay-ink', t.clayInk); r.setProperty('--c-ember', t.ember);

    $('#top-who').textContent = `${M.client} · ${M.month}`;
    $('#kicker').textContent = `${M.client} · ${M.month} · ${M.posts.filter((p) => !isOrganic(p)).length} planned, ${M.posts.filter((p) => p.format === 'organic').length} organic, ${M.posts.filter((p) => p.format === 'shoot').length} shoot day`;
    $('#title').textContent = `Your ${M.month.split(' ')[0]} posts.`;
    $('#lede').textContent = M.intro;
    overview();
    const must = M.posts.filter((p) => p.mustApprove).length;
    $('#rule').innerHTML = `Please answer by <b>${longDate(M.due)}</b>. Anything you haven’t answered by then goes out as written, except the ${must} posts marked <span class="must">Needs your yes</span>, which wait for you.`;

    let rendered = false;
    function renderPosts() {
      if (rendered) return; rendered = true;
      $('#posts').innerHTML = M.posts.map(postHtml).join('');
      $$('.post').forEach((el) => {
        const p = M.posts.find((x) => x.id === el.dataset.id);
        wireTrack($('.pv', el));
        $$('.seg button', el).forEach((b) => b.addEventListener('click', () => {
          $$('.seg button', el).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
          $('.pv-slot', el).innerHTML = feedPreview(p, b.dataset.net);
          wireTrack($('.pv', el));
        }));
      });
      paintAll();
    }
    const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    function setMode(m2, focusId) {
      mode = m2;
      $$('.views [role=tab]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.mode === mode)));
      $('#plan').hidden = mode !== 'plan';
      $('#posts').hidden = mode !== 'posts';
      if (mode === 'posts') renderPosts();
      filter();
      if (focusId) {
        const el = document.getElementById(focusId);
        el.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
        el.classList.add('is-flash'); setTimeout(() => el.classList.remove('is-flash'), 1400);
      }
    }
    $$('.views [role=tab]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

    document.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (act) {
        const id = act.closest('[data-id]').dataset.id;
        st.status[id] = st.status[id] === act.dataset.act ? undefined : act.dataset.act;
        save(); paintAll();
        if (st.status[id] === 'change') $('.change textarea', act.closest('[data-id]')).focus();
        return;
      }
      const dr = e.target.closest('[data-draft]');
      if (dr) { $('#item-dlg').close(); if (view !== 'all') $('[data-f="all"]').click(); setMode('posts', dr.dataset.draft); return; }
      const b = e.target.closest('[data-go]'); if (!b) return;
      if (mode === 'plan') { openItem(b.dataset.go); return; }
      if (view !== 'all') $('[data-f="all"]').click();
      setMode('posts', b.dataset.go);
    });
    document.addEventListener('input', (e) => {
      if (!e.target.matches('.change textarea')) return;
      const id = e.target.closest('[data-id]').dataset.id;
      st.notes[id] = e.target.value; save();
      $$(`[data-id="${id}"] .change textarea`).forEach((x) => { if (x !== e.target) x.value = e.target.value; });
    });

    $$('.filters button').forEach((b) => b.addEventListener('click', () => {
      view = b.dataset.f;
      $$('.filters button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      filter();
    }));

    /* answers: typed anywhere, shown everywhere */
    document.addEventListener('input', (e) => {
      const id = e.target.dataset?.answer;
      if (id) {
        st.answers[id] = e.target.value; save();
        $$(`[data-answer="${id}"]`).forEach((x) => { if (x !== e.target) x.value = e.target.value; });
        refreshSpots(id); paintAll();
      }
    });
    document.addEventListener('change', (e) => {
      const id = e.target.dataset?.sent;
      if (id) {
        st.sent[id] = e.target.checked; save();
        $$(`[data-sent="${id}"]`).forEach((x) => { x.checked = e.target.checked; });
        $$(`[data-photo="${id}"] .ph-k`).forEach((x) => { x.textContent = e.target.checked ? 'Photo sent' : 'Your photo goes here'; });
        paintAll();
      }
    });

    const used = Object.keys(M.needs).filter((id) => M.posts.some((p) => needsOf(p).includes(id)));
    $('#needs-list').innerHTML = used.map((id) => {
      const where = M.posts.filter((p) => needsOf(p).includes(id)).map((p) => shortDate(p.date));
      return needField(id, `<p class="need-w">Used in ${where.length} post${where.length > 1 ? 's' : ''}: ${where.join(', ')}</p>`);
    }).join('');
    $('#open-needs').addEventListener('click', () => $('#needs-dlg').showModal());

    $('#send').addEventListener('click', () => {
      $('#send-text').textContent = summary();
      $('#send-now').hidden = false;
      $('#send-note').textContent = CFG.endpoint ? 'This sends your answers to Foldline. You can come back and change anything until the due date.'
        : CFG.email ? 'This opens an email to Foldline with your answers.'
        : 'Copy this and send it to us by email or message. Your answers also stay saved on this device.';
      if (!CFG.endpoint && !CFG.email) $('#send-now').hidden = true;
      $('#send-dlg').showModal();
    });
    $('#send-now').addEventListener('click', send);
    $('#copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText($('#send-text').textContent); $('#copy').textContent = 'Copied'; }
      catch { const r2 = document.createRange(); r2.selectNodeContents($('#send-text')); getSelection().removeAllRanges(); getSelection().addRange(r2); }
      setTimeout(() => { $('#copy').textContent = 'Copy'; }, 1600);
    });

    setMode('plan');
    paintAll();
  }
})();
