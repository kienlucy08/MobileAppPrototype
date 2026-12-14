// Roadmap features, Beta mode only. These are the ideas from the requirements register and the wireframes deck that are not in
// the MVP, drawn so the roadmapping meeting can see what they could feel like. Each one carries a small Phase label.
//   Phase 2: granular role toggles, review mode (lead reviews photos), reassign / PM actions, view submitted surveys
//   Phase 3: send a report to the dev team, site sign-in and sign-out, my schedule, voice-to-text, deficiency guidance, reassign
//   Phase 4: push notifications, thermal-aware uploads, AI read-from-photo
// Everything is simulated with placeholder data. In MVP none of this runs (see src/mode.js).

import { roadmap as beta } from './mode.js';
import { scenePhoto } from './capture.js';

/** Role presets (the deck's "how roles could differ" table, plus the crew lead the demo phone starts as). */
export const PRESETS = {
  training: { name: 'New person or subcontractor', gallery: false, review: true, submit: false, editOthers: false, share: false, wide: false, reassign: false },
  tech: { name: 'Higher-level tech', gallery: true, review: false, submit: true, editOthers: true, share: true, wide: true, reassign: false },
  full: { name: 'Crew lead', gallery: true, review: false, submit: true, editOthers: true, share: true, wide: true, reassign: true },
};
const TOGGLES = [
  ['gallery', 'Photos from the photo gallery', 'Off means every photo is taken on site.', 2],
  ['review', 'Review before submit', 'A crew lead checks the survey and its photos first.', 2],
  ['submit', 'Can submit', 'Off: a lead sends it after the review.', 2],
  ['editOthers', 'Edit other people’s entries', 'On, and every edit is logged.', 2],
  ['share', 'Share and assign surveys', 'Take a survey over, hand one to a teammate.', 2],
  ['wide', 'Sites and scopes visible', 'On: the wider set. Off: their own sites or assigned work.', 2],
  ['reassign', 'Reassign visits (PM actions)', 'Hand one of your visits to someone else on the crew.', 3],
];
const TEAM = [['sam@demo.test', 'Sam Okafor'], ['dana@demo.test', 'Dana Reyes']];
const SAMPLES = ['Gate lock is rusted and sticks. Landlord asked us to call before we leave. Photos four and five show the corrosion on the hasp.', 'Access road washed out near the second bend. Four wheel drive needed. Reported to the office.'];

export function install(M) {
  const { h, icon, engine, server, db, LS } = M;
  const role = () => LS.get('role', 'full');
  M.PRESETS = PRESETS;

  // ---- permissions: always defined (MVP keeps only the old gallery rule for training roles) -------
  M.perm = (k) => {
    if (!beta()) return k === 'gallery' ? role() !== 'training' : PRESETS.full[k];
    const o = LS.get('permo', {});
    if (o.role === role() && k in o) return o[k];
    return (PRESETS[role()] || PRESETS.full)[k];
  };
  if (!beta()) { M.phase = () => null; return; }

  M.undecided = () => h('span', { class: 'phase und', title: 'Not decided yet. For the roadmap meeting.' }, 'Undecided');
  M.phase = (n, text) => h('span', { class: `phase p${n}` }, text || `Phase ${n}`);
  const when = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const subOf = (id) => engine.subs.get(id);
  const nowSub = () => engine.subs.get(M.current().subId);

  // ---- Phase 2: granular permissions (Your access) ---------------------------------------------------
  const oldAccess = M.views.access;
  M.views.access = () => {
    const p = M.auth.profile || {}, cur = role(), o = LS.get('permo', {});
    const setRole = (r) => { LS.set('role', r); LS.del('permo'); M.render(); };
    const flip = (k) => { const on = !M.perm(k); LS.set('permo', { ...(o.role === cur ? o : {}), role: cur, [k]: on }); M.render(); };
    const seg = h('div', { class: 'seg three' }, Object.entries(PRESETS).map(([k, r]) => h('button', { type: 'button', class: cur === k ? 'on' : '', onclick: () => setRole(k) }, r.name.replace('New person or subcontractor', 'New or sub').replace('Higher-level tech', 'Senior tech'))));
    return h('div', { class: 'mcol' }, M.appbar('Your access', 'Roles and toggles'),
      h('div', { class: 'scroll pad' },
        h('div', { class: 'card pcard' }, h('span', { class: 'avatar big' }, (p.name || 'J')[0]), h('div', {}, h('b', {}, p.name || M.device.name), h('small', { class: 'muted block' }, M.orgName()), M.pill(PRESETS[cur]?.name || 'Crew lead', 'assigned'))),
        h('h3', {}, 'Role ', M.phase(2)), seg,
        h('small', { class: 'muted block' }, 'On the web app an admin picks the role, or builds a custom one. Here you can flip a role or a single toggle to see what changes on this phone.'),
        h('h3', {}, 'Toggles for this role'),
        h('div', { class: 'card plist' }, ...TOGGLES.map(([k, label, desc, ph]) => h('div', { class: 'prow static tgl' }, h('div', { class: 'grow' }, h('b', {}, label), h('small', { class: 'muted block' }, desc), k === 'review' || k === 'submit' ? M.undecided() : M.phase(ph)),
          h('button', { type: 'button', class: 'sw' + (M.perm(k) ? ' on' : ''), role: 'switch', 'aria-checked': String(!!M.perm(k)), 'aria-label': label, onclick: () => flip(k) }, h('i'))))),
        h('div', { class: 'info-card' }, h('b', {}, 'Try it'), h('small', { class: 'block' }, 'New or sub: the gallery is gone, Finish says “Submit for review”, and a lead sends it. Senior tech: no review, can share and assign.')),
        h('h3', {}, 'Scopes and sites you can access'), h('button', { type: 'button', class: 'scopecard', onclick: () => M.go('accesschanged') }, h('div', { class: 'chips' }, M.pill('Inspection', 'assigned'), M.pill('TMO CONS MOD Closeout', 'progress'), M.pill('Verizon CONS MOD Closeout', 'progress'))),
        h('small', { class: 'muted' }, 'Comes from your FieldSync account and updates when the phone syncs.')));
  };
  void oldAccess;

  // ---- Phase 2: review mode with a photo feedback loop ------------------------------------------------
  const REASONS = ['Blurry', 'Wrong subject', 'Too dark', 'Missing context'];
  /** Phase 4 (AI): a simulated photo check. It flags a couple of photos as too dark or blurry so the crew can retake them on site. */
  const aiFlags = (ms) => { const o = {}; if (ms.length >= 3) { o[ms[1].id] = 'Too dark'; o[ms[ms.length - 1].id] = 'Blurry'; } return o; };
  M.aiPhotoCheck = (sub) => {
    const ms = engine.mediaFor(sub.id).filter((m) => m.thumb), fl = aiFlags(ms), ids = Object.keys(fl);
    if (!ms.length) return null;
    const card = h('div', { class: ids.length ? 'warn-card ai-card' : 'info-card ok ai-card' }, h('b', {}, icon('sparkle', 16), ` AI photo check `, M.phase(4, 'AI')),
      h('small', { class: 'block' }, ids.length ? `${ids.length} of ${ms.length} photos look ${ids.length === 2 ? 'too dark or blurry' : 'unclear'}. Retake them while you are still on site.` : `${ms.length} photos look clear.`));
    if (ids.length) card.append(h('div', { class: 'rv-grid' }, ...ms.filter((m) => fl[m.id]).map((m) => h('div', { class: 'rv-tile' }, h('img', { src: m.thumb, alt: m.name }), h('b', { class: 'rv-flag' }, fl[m.id])))));
    return card;
  };
  M.submitForReview = async (sub) => {
    sub.review = { state: 'pending', at: Date.now(), handoff: !M.perm('submit'), photos: {} }; await db.put('submissions', sub); LS.del('resume');
    M.toast('Sent to your crew lead for review.');
    sub.visitId ? M.go('visit', { id: sub.visitId }, { replace: true }) : M.go('home', {}, { replace: true });
  };
  M.views.review = (v) => {
    const sub = subOf(v.subId); if (!sub) return h('div', { class: 'pad' }, 'That survey is no longer on this phone.');
    const rv = (sub.review ||= { state: 'pending', photos: {} }); rv.photos ||= {};
    const lead = !!v.asLead, body = h('div', { class: 'scroll pad' }), media = () => engine.mediaFor(sub.id).filter((m) => m.thumb);
    const noteBox = h('textarea', { class: 'minput', rows: 2, placeholder: 'Note for the crew (optional)' }); noteBox.value = rv.note || '';
    const draw = () => {
      const ms = media(), fl = aiFlags(ms), aiIds = Object.keys(fl).filter((id) => rv.photos[id] === undefined), bad = ms.filter((m) => rv.photos[m.id]?.ok === false).length;
      const tile = (m) => { const st = rv.photos[m.id] || {};
        return h('div', { class: 'rv-tile' + (st.ok === false ? ' no' : st.ok ? ' yes' : '') }, h('img', { src: m.thumb, alt: m.name }),
          lead ? h('div', { class: 'rv-btns' }, h('button', { type: 'button', class: 'iconbtn' + (st.ok ? ' on' : ''), 'aria-label': 'Looks good', onclick: () => { rv.photos[m.id] = { ok: true }; draw(); } }, icon('thumbup', 16)),
            h('button', { type: 'button', class: 'iconbtn' + (st.ok === false ? ' bad' : ''), 'aria-label': 'Needs a retake', onclick: () => { rv.photos[m.id] = { ok: false, reason: st.reason || REASONS[0] }; draw(); } }, icon('thumbdown', 16))) : (st.ok === false ? h('b', { class: 'rv-flag' }, 'Retake') : null),
          lead && st.ai ? h('small', { class: 'muted' }, 'Suggested by AI') : null,
          st.ok === false ? (lead ? h('div', { class: 'rv-why' }, ...REASONS.map((r) => h('button', { type: 'button', class: 'chip-btn' + (st.reason === r ? ' on' : ''), onclick: () => { st.reason = r; draw(); } }, r))) : h('small', { class: 'rv-reason' }, st.reason)) : null); };
      const sentBack = rv.state === 'changes';
      body.replaceChildren(...[
        h('div', { class: 'card' }, h('div', { class: 'vtop' }, h('b', {}, sub.surveyTitle), M.pill(rv.state === 'approved' ? 'Approved' : sentBack ? 'Changes asked' : 'In review', rv.state === 'approved' ? 'complete' : sentBack ? 'blocked' : 'progress')),
          h('small', { class: 'muted block' }, `${sub.siteLabel || sub.answers.siteId || 'Unallocated'} · by ${M.device.name}${rv.handoff ? ' · a lead sends it after review' : ''}`)),
        !lead && rv.state === 'pending' ? h('div', { class: 'info-card' }, h('b', {}, 'Waiting for Dana Reyes ', M.undecided()), h('small', { class: 'block' }, 'Your crew lead checks the answers and photos. You will hear back here.')) : null,
        sentBack ? h('div', { class: 'warn-card' }, h('b', {}, 'Dana asked for changes'), h('p', {}, rv.note || 'See the photos marked Retake.')) : null,
        rv.state === 'approved' ? h('div', { class: 'info-card ok' }, h('b', {}, `Approved by ${rv.by || 'Dana Reyes'}`), h('small', { class: 'block' }, 'It can be sent now.')) : null,
        lead && Object.keys(fl).length ? h('div', { class: 'info-card ai-card' }, h('b', {}, icon('sparkle', 16), ' AI checked the photos ', M.phase(4, 'AI')), h('small', { class: 'block' }, `${Object.keys(fl).length} may need a retake. You decide.`),
          aiIds.length ? h('button', { type: 'button', class: 'btn big', onclick: () => { for (const id of aiIds) rv.photos[id] = { ok: false, reason: fl[id], ai: true }; draw(); } }, 'Use the AI’s picks') : null) : null,
        h('h3', {}, `Photos (${ms.length})`, lead ? M.undecided() : null),
        ms.length ? h('div', { class: 'rv-grid' }, ...ms.map(tile)) : h('small', { class: 'muted' }, 'No photos on this survey.'),
        lead ? h('div', {}, h('h3', {}, 'Note'), noteBox, bad ? h('small', { class: 'muted block' }, `${bad} photo${bad === 1 ? '' : 's'} marked for a retake.`) : null) : null,
        !lead ? h('button', { type: 'button', class: 'btn big', onclick: () => M.go('review', { subId: sub.id, asLead: true }) }, 'Demo: open this as the crew lead') : null,
      ].filter(Boolean));
    };
    draw();
    const approve = async () => { rv.state = 'approved'; rv.by = 'Dana Reyes'; rv.note = noteBox.value.trim(); await db.put('submissions', sub);
      if (!M.perm('submit')) { M.toast('Approved. Sending it for Jordan.'); await M.sendSub(sub, false); } else { M.toast('Approved. Jordan can send it.'); M.back(); } };
    const sendBack = async () => { const bad = media().some((m) => rv.photos[m.id]?.ok === false); if (!noteBox.value.trim() && !bad) return M.toast('Mark a photo or add a note first.');
      rv.state = 'changes'; rv.note = noteBox.value.trim(); await db.put('submissions', sub); M.toast('Sent back to Jordan.'); M.back(); };
    const foot = lead ? h('div', { class: 'footbar' }, h('button', { type: 'button', class: 'btn primary big', onclick: approve }, M.perm('submit') ? 'Approve' : 'Approve and send'), h('button', { type: 'button', class: 'btn big', onclick: sendBack }, 'Send back with feedback'))
      : rv.state === 'changes' ? h('div', { class: 'footbar' }, h('button', { type: 'button', class: 'btn primary big', onclick: () => { rv.state = 'draft'; M.go('form', { subId: sub.id, banner: `Changes asked|${rv.note || 'Retake the photos marked in the review.'}` }, { replace: true }); } }, 'Fix it')) : null;
    return h('div', { class: 'mcol' }, M.appbar(lead ? 'Review as crew lead' : 'Review', sub.surveyTitle), body, foot);
  };
  M.reviewLabel = (sub) => (sub?.review && sub.status === 'draft' ? ({ pending: 'In review', changes: 'Changes asked' }[sub.review.state] || null) : null);

  // ---- Phase 3: voice-to-text, deficiency guidance; Phase 4: read from a photo -----------------------
  M.fieldTools = (f, input, set) => {
    const bar = h('div', { class: 'ftools' });
    if (f.appearance === 'multiline') {
      const mic = h('button', { type: 'button', class: 'ftool', 'aria-label': 'Speak a note' }, icon('mic', 16), 'Speak');
      mic.onclick = () => {
        if (mic.dataset.on) return; mic.dataset.on = '1'; mic.classList.add('live'); mic.replaceChildren(icon('mic', 16), 'Listening…');
        const words = SAMPLES[Math.floor(Math.random() * SAMPLES.length)].split(' '); let i = 0, base = input.value ? `${input.value.trim()} ` : '';
        const tick = setInterval(() => { i++; input.value = base + words.slice(0, i).join(' '); input.dispatchEvent(new Event('input', { bubbles: true }));
          if (i >= words.length) { clearInterval(tick); delete mic.dataset.on; mic.classList.remove('live'); mic.replaceChildren(icon('mic', 16), 'Speak'); } }, 170);
      };
      bar.append(mic, M.phase(3, 'Voice to text'));
    }
    if (f.guidance && f.appearance === 'multiline') {
      const b = h('button', { type: 'button', class: 'ftool ai', onclick: () => draftSheet(f, input) }, icon('sparkle', 16), 'Draft from photos');
      bar.append(b, M.phase(4, 'AI'));
    }
    if (f.ocr) {
      const b = h('button', { type: 'button', class: 'ftool ai', onclick: () => ocrSheet(f, input, set) }, icon('scan', 16), 'Read from photo');
      bar.append(b, M.phase(4, 'AI'));
    }
    return bar.childNodes.length ? bar : null;
  };
  function draftSheet(f, input) {
    const text = 'Corrosion on the guy anchor hardware at level 2, wire 1: surface rust on the turnbuckle and light section loss on the thimble. No broken strands seen. Recommend a follow-up inspection and wire brush treatment.';
    const out = h('div', { class: 'ocr-out' }, h('small', { class: 'muted' }, 'Looking at the photos…'));
    const close = M.sheet('Draft a note from the photos', out, h('small', { class: 'muted' }, 'A first draft from what the photos show. Read it, fix it, then keep it.'));
    setTimeout(() => out.replaceChildren(h('p', {}, text), M.pill('Medium confidence', 'assigned'),
      h('button', { type: 'button', class: 'btn primary big', onclick: () => { const t = input.value ? `${input.value.trim()} ${text}` : text; input.value = t; input.dispatchEvent(new Event('input', { bubbles: true })); close(); M.toast('Draft added. Check it.'); } }, 'Use this text'),
      h('button', { type: 'button', class: 'btn big', onclick: () => close() }, 'Write it myself')), 1100);
  }
  async function ocrSheet(f, input, set) {
    const file = await scenePhoto(5, 'gate_sign.jpg'), url = URL.createObjectURL(file);
    const out = h('div', { class: 'ocr-out' }, h('small', { class: 'muted' }, 'Reading the sign…'));
    const close = M.sheet('Read from a photo', h('div', { class: 'ocr-img' }, h('img', { src: url, alt: 'Gate sign' }), h('i', { class: 'ocr-box' })), out,
      h('small', { class: 'muted' }, 'Runs on the phone, so it works with no signal. You confirm before anything is filled in.'));
    setTimeout(() => {
      out.replaceChildren(h('div', { class: 'card ocr-row' }, h('div', {}, h('small', { class: 'cap' }, f.ocr.label), h('b', { class: 'bigt' }, f.ocr.value)), M.pill('High confidence', 'complete')),
        h('small', { class: 'muted block' }, 'Also seen: “SUMMIT TOWERS” · “CALL 24H”'),
        h('button', { type: 'button', class: 'btn primary big', onclick: () => { input.value = f.ocr.value; input.dispatchEvent(new Event('input', { bubbles: true })); set(f.ocr.value); close(); M.toast('Filled in from the photo. Check it.'); } }, `Use ${f.ocr.value}`),
        h('button', { type: 'button', class: 'btn big', onclick: () => close() }, 'Type it myself'));
    }, 1300);
  }
  M.guidanceBtn = (f) => {
    const g = f.guidance; if (!g) return null;
    return h('button', { type: 'button', class: 'link guide-btn', onclick: async () => {
      const url = URL.createObjectURL(await scenePhoto(2, 'reference.jpg'));
      const close = M.sheet(g.title, h('div', { class: 'ocr-img' }, h('img', { src: url, alt: 'Reference photo' }), h('b', { class: 'ref-tag' }, 'Reference')), h('p', {}, g.text),
        ...g.steps.map((s, i) => h('div', { class: 'guide-step' }, h('b', {}, String(i + 1)), h('span', {}, s))), h('button', { type: 'button', class: 'btn big', onclick: () => close() }, 'Got it'));
    } }, icon('eye', 14), 'See a good example ', M.phase(3));
  };

  // ---- Phase 3: site sign-in and sign-out, Phase 2/3: reassign ---------------------------------------
  const signins = () => LS.get('signins', {});
  const minutes = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
  const logVisit = (x, text) => { (x.history ||= []).push({ at: new Date().toISOString().slice(0, 10), text }); M.saveVisits?.(); M.redraw(); };
  M.visitExtras = (x) => {
    if (!x || x.status === 'unassigned') return [];
    const s = signins()[x.id] || {}, out = [];
    const onSite = s.inAt && !s.outAt;
    out.push(h('div', { class: 'card sitein' + (onSite ? ' on' : '') }, h('div', { class: 'vtop' }, h('b', {}, 'Site check-in'), M.phase(3)),
      onSite ? h('div', {}, h('small', { class: 'okline block' }, `On site since ${when(s.inAt)} · ${minutes(Date.now() - s.inAt)}`), h('button', { type: 'button', class: 'btn big', onclick: () => signOut(x, s) }, 'Sign out of site'))
        : s.outAt ? h('small', { class: 'muted block' }, `Signed out at ${when(s.outAt)} after ${minutes(s.outAt - s.inAt)} on site.`)
          : h('div', {}, h('small', { class: 'muted block' }, 'Tell the office you are on site. It checks your location against the site.'), h('button', { type: 'button', class: 'btn primary big', onclick: () => signIn(x) }, icon('pin', 16), 'Sign in to site'))));
    if (M.perm('reassign') && x.status !== 'complete') out.push(h('button', { type: 'button', class: 'vrow plain', onclick: () => reassign(x) }, h('span', {}, h('b', {}, 'Reassign this visit '), M.phase(3, 'PM action')), icon('chevron', 16)));
    return out;
  };
  function signIn(x) {
    const close = M.sheet('Sign in to site', h('div', { class: 'geo-ok' }, icon('check', 16), h('div', {}, h('b', {}, `${x.name}`), h('small', { class: 'block muted' }, 'You are 38 m from the site. Within 150 m.'))),
      h('small', { class: 'muted' }, 'Your crew lead and the office see you are on site. It works offline and sends when you have signal.'),
      h('button', { type: 'button', class: 'btn primary big', onclick: () => { LS.set('signins', { ...signins(), [x.id]: { inAt: Date.now() } }); close(); logVisit(x, `${M.device.name} signed in to site (syncs when you have signal)`); M.toast('Signed in to site.'); } }, 'Sign in now'),
      h('button', { type: 'button', class: 'link', onclick: () => close() }, 'Cancel'));
  }
  function signOut(x, s) {
    const close = M.sheet('Sign out of site', h('p', {}, `Time on site: ${minutes(Date.now() - s.inAt)}`), h('small', { class: 'muted' }, 'Unsent surveys stay in the queue. Signing out does not send anything.'),
      h('button', { type: 'button', class: 'btn primary big', onclick: () => { const t = Date.now(); LS.set('signins', { ...signins(), [x.id]: { ...s, outAt: t } }); close(); logVisit(x, `${M.device.name} signed out of site after ${minutes(t - s.inAt)} (syncs when you have signal)`); M.toast('Signed out of site.'); } }, 'Sign out'),
      h('button', { type: 'button', class: 'link', onclick: () => close() }, 'Stay signed in'));
  }
  function reassign(x) {
    const close = M.sheet('Reassign this visit', h('p', { class: 'muted' }, `${x.name} goes to the person you pick. It leaves your list and they are notified.`),
      ...TEAM.map(([email, name]) => h('button', { type: 'button', class: 'org-card', onclick: async () => {
        close(); try { await server.admin('visit', { id: x.id, op: 'reassign', email }); } catch { return M.toast('You need signal to reassign a visit.'); }
        M.toast(`Reassigned to ${name}.`); M.back(); M.refreshVisits?.(); } }, h('span', { class: 'org-badge' }, name[0]), h('div', { class: 'grow' }, h('b', {}, name), h('small', { class: 'muted block' }, 'Crew member')), icon('chevron', 14))),
      h('button', { type: 'button', class: 'link', onclick: () => close() }, 'Cancel'));
  }

  // ---- Phase 3: my schedule -------------------------------------------------------------------------------
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  M.scheduleView = (vis, v, draw) => {
    const start = new Date(); start.setHours(12, 0, 0, 0);
    const days = [...Array(7)].map((_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
    v.day ??= ymd(days[0]);
    const todayKey = ymd(days[0]), overdue = vis.filter((x) => x.due < todayKey && x.status !== 'complete');
    const on = (key) => vis.filter((x) => x.due === key);
    const strip = h('div', { class: 'daystrip' }, ...days.map((d) => { const k = ymd(d), n = on(k).length;
      return h('button', { type: 'button', class: 'day' + (v.day === k ? ' on' : ''), onclick: () => { v.day = k; draw(); } }, h('small', {}, d.toLocaleDateString([], { weekday: 'short' })), h('b', {}, String(d.getDate())), h('i', { class: n ? 'dot' : '' }, n ? String(n) : '')); }));
    const row = (x) => h('button', { type: 'button', class: 'card sched', onclick: () => M.go('visit', { id: x.id }) }, h('div', { class: 'vtop' }, h('b', {}, x.name), M.statusPill(x.status, M.overdue(x))), h('div', { class: 'vmeta' }, M.pill(x.scope, x.scope === 'CONS-MOD' ? 'violet' : 'progress'), h('small', { class: 'muted' }, `${(x.surveys || []).length} surveys`)));
    const day = on(v.day);
    return h('div', {}, h('div', { class: 'vtop' }, h('h3', {}, 'My schedule'), M.phase(3)), strip,
      h('h3', {}, v.day === todayKey ? 'Today' : new Date(`${v.day}T12:00:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })),
      day.length ? day.map(row) : h('small', { class: 'muted block' }, 'Nothing due this day.'),
      overdue.length ? h('div', {}, h('h3', { class: 'amber' }, `Overdue (${overdue.length})`), ...overdue.map(row)) : null);
  };

  // ---- Phase 4: push notifications ---------------------------------------------------------------------------
  M.notify = ({ title, body, onTap }) => {
    const host = document.querySelector('.device') || document.body; host.querySelector('.notif')?.remove();
    const n = h('button', { type: 'button', class: 'notif', onclick: () => { n.remove(); onTap?.(); } }, h('span', { class: 'notif-ico' }, icon('bell', 16)), h('span', { class: 'grow' }, h('b', {}, title), h('small', { class: 'block' }, body)), h('small', { class: 'muted' }, 'now'));
    host.append(n); setTimeout(() => n.classList.add('in'), 20); setTimeout(() => { n.classList.remove('in'); setTimeout(() => n.remove(), 400); }, 6500);
  };
  M.onVisits = (list) => {
    const mine = list.filter((x) => x.mine && x.status !== 'complete').map((x) => x.id), seen = LS.get('seenv', null); LS.set('seenv', mine);
    if (!seen) return;
    const fresh = list.find((x) => x.mine && !seen.includes(x.id) && x.status !== 'complete');
    if (fresh) M.notify({ title: 'New visit assigned to you', body: `${fresh.name} · ${fresh.scope} · due ${M.fmtDue(fresh.due)}`, onTap: () => M.go('visit', { id: fresh.id }) });
  };

  // ---- Phase 4: thermal-aware uploads ------------------------------------------------------------------------
  M.warm = () => !!LS.get('warm', false);
  M.queueExtras = () => (M.warm() ? [h('div', { class: 'card warm' }, h('div', { class: 'vtop' }, h('b', {}, icon('thermo', 16), ' Phone is warm'), M.phase(4)),
    h('small', { class: 'block' }, 'Uploads slowed to one photo at a time so it can cool. They speed up again on their own. Nothing is lost.'))] : []);

  // ---- Phase 3: send a report to the dev team ---------------------------------------------------------------------
  M.views.report = (v) => {
    const logs = engine.logs.length, q = engine.summary(), items = [['Sync log', `${Math.min(logs, 200)} lines`, true], ['Queue state', `${q.pending} photos waiting`, true], ['Device details', 'Phone model, OS, build, battery', true], ['The survey that failed', v.subId ? (subOf(v.subId)?.surveyTitle || 'Selected survey') : 'None selected', !!v.subId]];
    const on = items.map((i) => i[2]), note = h('textarea', { class: 'minput', rows: 3, placeholder: 'What were you doing? (optional)' });
    const box = h('div', { class: 'card plist' }, ...items.map(([a, b], i) => h('label', { class: 'prow static chk' }, h('input', { type: 'checkbox', checked: on[i], onchange: (e) => { on[i] = e.target.checked; } }), h('span', { class: 'grow' }, h('b', {}, a), h('small', { class: 'muted block' }, b)))));
    const sent = LS.get('reports', []);
    const send = () => { const ref = `RPT-${Math.floor(1000 + Math.random() * 9000)}`; const rec = { ref, at: Date.now(), waiting: !M.online() }; LS.set('reports', [rec, ...sent].slice(0, 5));
      M.toast(rec.waiting ? `Report ${ref} is saved and sends when you have signal.` : `Report ${ref} sent to the dev team.`, 4500); M.back(); };
    return h('div', { class: 'mcol' }, M.appbar('Send a report', 'To the dev team'),
      h('div', { class: 'scroll pad' }, h('div', { class: 'info-card' }, h('b', {}, 'No log files to hunt for'), h('small', { class: 'block' }, 'This sends what support needs. Your photos and answers are not included.')),
        h('h3', {}, 'Include ', M.phase(3)), box, h('h3', {}, 'Note'), note,
        sent.length ? h('div', {}, h('h3', {}, 'Sent from this phone'), ...sent.map((r) => h('div', { class: 'card rec' }, h('div', { class: 'vtop' }, h('b', {}, r.ref), M.pill(r.waiting ? 'Waiting' : 'Sent', r.waiting ? 'blocked' : 'complete')), h('small', { class: 'muted block' }, `${new Date(r.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · a ticket is opened for the team`)))) : null),
      h('div', { class: 'footbar' }, h('button', { type: 'button', class: 'btn primary big', onclick: send }, icon('send', 16), 'Send report')));
  };

  // ---- Phase 2: view or pull a submitted survey (it can be cleared from the phone) -------------------------
  M.views.submitted = (v) => {
    const sub = subOf(v.subId); if (!sub) return h('div', { class: 'pad' }, 'That survey is not on this phone.');
    const flat = (sub.survey?.pages || []).flatMap((p) => p.fields).filter((f) => !['calculate', 'note', 'image', 'repeat'].includes(f.type) && f.appearance !== 'hidden' && sub.answers[f.name] !== undefined && sub.answers[f.name] !== '');
    const cleared = !!(sub.cleared && !sub.pulled);
    return h('div', { class: 'mcol' }, M.appbar(sub.surveyTitle, `${sub.siteLabel || sub.answers.siteId || ''} · sent`),
      h('div', { class: 'scroll pad' }, h('div', { class: 'card' }, h('div', { class: 'vtop' }, h('b', {}, 'Delivered'), M.pill('Sent', 'complete')), h('small', { class: 'muted block' }, `${new Date(sub.committedAt || sub.submittedAt || Date.now()).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${engine.mediaFor(sub.id).length} photos`)),
        cleared ? h('div', { class: 'info-card' }, h('b', {}, 'Cleared from this phone to free space'), h('small', { class: 'block' }, 'It is safe on the server. Pull it back to look at it.'), h('button', { type: 'button', class: 'btn primary big', onclick: () => { sub.pulled = true; M.toast('Pulled a read-only copy.'); M.render(); } }, icon('download', 16), 'Pull to this phone'))
          : [h('h3', {}, 'Answers ', M.phase(2)), h('div', { class: 'card plist' }, ...flat.slice(0, 14).map((f) => h('div', { class: 'prow static' }, h('span', {}, f.label?.replace(/<[^>]+>/g, '') || f.name), h('b', {}, String(Array.isArray(sub.answers[f.name]) ? sub.answers[f.name].join(', ') : sub.answers[f.name]))))),
            h('small', { class: 'muted' }, 'Read-only. Edits to a sent survey are not allowed yet.')]),
      h('div', { class: 'footbar' }, h('button', { type: 'button', class: 'btn big', onclick: () => { sub.cleared = !cleared; M.toast(sub.cleared ? 'Cleared from the phone (demo).' : 'Back on the phone.'); sub.pulled = false; M.render(); } }, cleared ? 'Demo: put it back' : 'Demo: clear from the phone')));
  };

  // ---- demo helpers -------------------------------------------------------------------------------------------------
  M.demo = M.demo || {};
  Object.assign(M.demo, {
    setPreset: (r) => { LS.set('role', r); LS.del('permo'); M.render(); },
    warm: (on = true) => { LS.set('warm', !!on); M.render(); M.toast(on ? 'The phone is getting warm (demo).' : 'The phone cooled down (demo).'); },
    notifyAssigned: async () => { await M.demo.assignNew?.(); },
    pushDemo: () => M.notify({ title: 'New visit assigned to you', body: 'Stonewall · TX-171 · Inspection · due Dec 14', onTap: () => M.go('home', {}, { replace: true }) }),
    openReview: async () => { const sub = [...engine.subs.values()].find((x) => x.review && x.review.state !== 'approved'); if (sub) M.go('review', { subId: sub.id, asLead: true }); else M.toast('Submit a survey for review first (use the training role).', 4000); },
    openReport: () => M.go('report', {}),
  });
}
