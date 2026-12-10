/* 샘이 깊은 국어 — 회원·시간표·제안·마이페이지·게시판·관리자 */
(() => {
const CFG = window.SAEM || { api: '' };
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const linkify = s => esc(s).replace(/(\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]|\bwww\.[^\s<]+[^\s<.,;:!?)\]'"])/g, u => `<a href="${/^www\./.test(u) ? 'https://' + u : u}" target="_blank" rel="noopener" style="text-decoration:underline;word-break:break-all">${u}</a>`);
const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
const TY = { n: '내신', e: 'EBS 선행', w: '수행평가 글쓰기', ne: '내신+EBS' };
const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const min = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
let SEQ = 0;
const S = { token: store.get('saem_t'), role: store.get('saem_r'), me: null, tt: null, adm: null, admTab: 'members' };


/* ── 내 교재 (curriculum.js) ──
   교습소 학년도는 1~12월. 회원 학년은 매년 1월 1일 서버에서 자동으로 올라갑니다. */
const CUR = window.SAEM_CUR;
function gradeKey(p) {
  let L = p.level, g = +p.grade;
  if (!L || !g) { const m = String(p.label || '').match(/(초|중|고)[^\d]*(\d)/); if (m) { L = L || m[1]; g = g || +m[2]; } }
  return L && g ? L + g : '';
}
const nextKey = k => ({ 초4: '초5', 초5: '초6', 초6: '중1', 중1: '중2', 중2: '중3', 중3: '고1', 고1: '고2', 고2: '고3' })[k];
const QN = ['①', '②', '③', '④'];
const qi = w => QN.indexOf(String(w).trim()[0]);
const bought = { get: () => { try { return JSON.parse(store.get('saem_bought') || '[]'); } catch (e) { return []; } }, has: id => bought.get().includes(id),
  add: ids => store.set('saem_bought', JSON.stringify([...new Set([...bought.get(), ...ids])])), del: id => store.set('saem_bought', JSON.stringify(bought.get().filter(x => x !== id))) };
function bookPlan(p) {
  if (!CUR || !p) return null;
  const k0 = gradeKey(p), mo = new Date().getMonth() + 1;
  const pre = mo <= 2;                                   // 1·2월은 학교보다 앞선 ‘예비’ 학년
  const k = k0, Y = CUR.PLAN[k];
  if (!Y) return { k, none: true };
  const BK = Object.fromEntries(CUR.B.map(b => [b.id, b]));
  const n = Math.max(...Y.map(r => qi(r[1]))) + 1, span = 12 / n, q = Math.floor((mo - 1) / span);
  const range = i => `${i * span + 1}~${(i + 1) * span}월`;
  const rows = Y.map(([id, w, rg]) => ({ b: BK[id], w, rg, i: qi(w) }));
  const nk = nextKey(k), NY = nk && CUR.PLAN[nk];
  const cur = rows.filter(r => r.i === q);
  const next = q + 1 < n ? rows.filter(r => r.i === q + 1) : NY ? NY.filter(r => qi(r[1]) === 0).map(([id, w, rg]) => ({ b: BK[id], w, rg, i: 0, nk })) : [];
  const lastMonth = (mo - 1) % span === span - 1;        // 다음 책을 준비할 때
  return { k, pre, n, span, q, range, rows, cur, next, nk, NY, BK, lastMonth };
}
/* 지금 사야 할 책: 이번 구간 책 + (구간 마지막 달이면) 다음 구간 책 — 산 책은 빼고 */
function toBuy(p) {
  const P = bookPlan(p); if (!P || P.none) return null;
  const now = P.cur.filter(r => r.b.u && !bought.has(r.b.id)), soon = P.lastMonth ? P.next.filter(r => r.b.u && !bought.has(r.b.id)) : [];
  return now.length || soon.length ? { now, soon, P } : null;
}
const covImg = b => `<img data-cov="${esc(b.id)}" alt="" style="width:34px;height:46px;object-fit:cover;border-radius:4px;flex:none;background:var(--fill)${window.SAEM_COV && window.SAEM_COV[b.id] ? '' : ';visibility:hidden'}"${window.SAEM_COV && window.SAEM_COV[b.id] ? ` src="${window.SAEM_COV[b.id]}"` : ''}>`;
addEventListener('saem-cov', () => $$('img[data-cov]').forEach(i => { const s = window.SAEM_COV[i.dataset.cov]; if (s) { i.src = s; i.style.visibility = ''; } }));
function myBooks(p) {
  const P = bookPlan(p); if (!P) return '';
  const tab = { 초: 'e', 중: 'm', 고: 'h' }[(P.k || '?')[0]] || 'e';
  const head = `<h2 class="hd" id="mybooks">내 교재<span class="sp"></span><a class="btn sm sec" href="books.html#grade-${tab}">전체 커리큘럼</a></h2>`;
  if (P.none) return head + `<div class="g"><div class="empty">${P.k ? esc(P.k) + ' 커리큘럼은 준비 중이에요.' : '학년 정보가 없어요. 선생님께 알려 주세요.'}</div></div>`;
  const row = (r, tag) => {
    const b = r.b, url = b.u ? CUR.Y24 + b.u : '', has = bought.has(b.id);
    return `<div class="r" style="gap:12px;align-items:flex-start">${covImg(b)}<span class="l"><b>${esc(r.w)} ${esc(b.n)}</b><small>${esc(r.rg || b.d)}${b.st && !b.u ? ' · ' + esc(b.st) : ''}</small>
      <span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px">${tag || ''}${url ? `<button class="pill ${has ? 'ok' : ''}" data-bt="${esc(b.id)}" style="border:0;cursor:pointer">${has ? '✓ 샀어요' : '샀어요?'}</button><a href="${url}" target="_blank" rel="noopener" style="color:var(--tint);font-size:14px;font-weight:600;margin-left:auto">예스24에서 구매 ›</a>` : ''}</span></span></div>`;
  };
  const NOW = '<span class="pill no">지금 필요</span>', NEXT = '<span class="pill hold">다음에 준비</span>';
  const nextIds = P.next.map(r => r.b.id);
  const rows = P.rows.map(r => row(r, r.i === P.q ? NOW : P.q + 1 < P.n && nextIds.includes(r.b.id) ? NEXT : '')).join('');
  const pre = P.q === P.n - 1 && P.NY ? `<p class="cap">예비 ${esc(P.nk)} · 내년 1월부터</p><div class="g">${P.next.map(r => row(r, NEXT)).join('')}</div>` : '';
  return head + `<p class="cap">${P.pre ? '예비 ' : ''}${esc(P.k)} · ${P.span}개월에 한 권 (지금은 ${P.range(P.q)})</p><div class="g">${rows}</div>${pre}
    <p class="foot">‘구매’를 누르면 예스24 상품 페이지가 열려요. 산 책은 ‘샀어요?’를 눌러 표시해 두면 알림이 사라져요.</p>`;
}
function buyNote(p) {
  const T = toBuy(p); if (!T) return '';
  const nm = r => `<b style="color:var(--red)">${esc(r.w)} ${esc(r.b.n)}</b>`, sn = r => `<b style="color:var(--amber)">${esc(r.w)} ${esc(r.b.n)}</b>`;
  return `<a class="buynote" href="#my" data-goto-books>
    <span class="bn-h">📚 교재 준비하셨나요?</span>
    ${T.now.length ? `<span>지금 필요한 책 ${T.now.map(nm).join(', ')}</span>` : ''}
    ${T.soon.length ? `<span>${T.P.next[0] && T.P.next[0].nk ? `내년 1월(예비 ${esc(T.P.nk)})` : '다음 달'}부터 쓸 책 ${T.soon.map(sn).join(', ')}</span>` : ''}
    <span class="bn-go">교재 안내 보기 ›</span></a>`;
}


/* ── 수업 진행 현황: 목차를 학년도(1~12월) 주차로 나눔 ── */
function unitsOf(b, parts) {
  if (b.un) return b.un.map(t => ({ t, p: '' }));
  if (!b.toc) return [];
  const out = []; let part = '', had = true;
  const flush = () => { if (part && !had) out.push({ t: part, p: part }); };
  b.toc.forEach(x => {
    if (x[0] === '#') { flush(); part = x.slice(1); had = false; return; }
    had = true;
    const [h, rest] = x.includes(' — ') ? x.split(' — ') : ['', x];
    (rest.includes(' · ') ? rest.split(' · ') : [rest]).forEach(s => out.push({ t: (h ? h.replace(/^\d+\s*/, '') + ': ' : '') + s.trim(), p: part }));
  });
  flush();
  return parts ? out.filter(u => parts.includes(u.p)) : out;
}
function weeksOf(Y) { const d = new Date(Y, 0, 1), out = []; while (d.getDay() !== 1) d.setDate(d.getDate() + 1); while (d.getFullYear() === Y) { out.push(new Date(d)); d.setDate(d.getDate() + 7); } return out; }
function yearPlan(Y) {
  if (!CUR) return null;
  const BK = Object.fromEntries(CUR.B.map(b => [b.id, b])), W = weeksOf(Y), plan = {};
  Object.entries(CUR.PLAN).forEach(([k, rows]) => {
    const n = Math.max(...rows.map(r => qi(r[1]))) + 1, span = 12 / n;
    const terms = Array.from({ length: n }, (_, i) => W.map((d, w) => ({ d, w })).filter(x => Math.floor(x.d.getMonth() / span) === i));
    plan[k] = W.map(() => null);
    terms.forEach((tw, i) => {
      const rs = rows.filter(r => qi(r[1]) === i); if (!rs.length) return;
      const [id, w, rg, parts] = rs[0], b = BK[id], U = unitsOf(b, parts), extra = rs.slice(1).map(r => BK[r[0]]);
      const teach = Math.max(1, tw.length - 1);
      tw.forEach(({ w: wi }, j) => {
        let units, review = j === tw.length - 1 && tw.length > 1;
        if (!U.length) units = [];
        else if (review) units = [];
        else { const a = Math.floor(j * U.length / teach), z = Math.floor((j + 1) * U.length / teach); units = U.slice(a, z); if (!units.length) units = [{ t: U[Math.min(a, U.length - 1)].t + ' (이어서 · 연습)', p: '' }]; }
        plan[k][wi] = { b, w, rg, extra, units, review, j: j + 1, of: tw.length, months: `${i * span + 1}~${(i + 1) * span}월`, nextUnits: null };
      });
    });
    plan[k].forEach((x, i) => { if (x) { const nx = plan[k][i + 1]; x.next = nx ? (nx.review ? [{ t: '복습 · 단원 평가' }] : nx.units.length ? nx.units : null) : null; x.nextB = nx && nx.b !== x.b ? nx.b : null; } });
  });
  return { W, plan };
}
const PY = 2027;   // 진도표 학년도
const fmtD = d => `${d.getMonth() + 1}월 ${d.getDate()}일`;
async function vProgress() {
  if (!CUR) return fail(new Error('커리큘럼 파일(curriculum.js)을 불러오지 못했어요.'));
  if (S.role === 'member' && !S.me) { try { const d = await api('home'); cache.set('c_home', d); S.tt = d.tt; S.me = d.me; chrome('progress'); } catch (e) {} }
  const P = yearPlan(PY), W = P.W, now = new Date();
  let wi = S.pw != null ? S.pw : (() => { if (now < W[0]) return 0; let i = W.findIndex((d, j) => now >= d && (!W[j + 1] || now < W[j + 1])); return i < 0 ? W.length - 1 : i; })();
  const mine = S.role === 'member' && S.me ? (() => { const k = gradeKey(S.me.profile); return now.getFullYear() < PY ? nextKey(k) || k : k; })() : '';
  let lv = S.pl || (mine ? mine[0] : '전체');
  const keys = Object.keys(CUR.PLAN), col = { 초: 'var(--amber)', 중: 'var(--green)', 고: 'var(--tint)' };
  const card = k => {
    const x = P.plan[k][wi], me = k === mine;
    if (!x) return '';
    const cov = covImg(x.b), bar = Math.round(x.j / x.of * 100);
    const body = x.review ? '<li>복습 · 단원 평가</li>' : x.units.length ? x.units.map(u => `<li>${esc(u.t)}</li>`).join('') : `<li style="color:var(--mut)">${esc(x.b.st || '교재 출간 후')} — 출간되면 주차별 진도를 올려요.</li>`;
    return `<div class="g pc${me ? ' mine' : ''}" style="--lc:${col[k[0]]}">
      <div class="pch">${cov}<span class="l"><span class="pgk">${esc(k)}${me ? ' <span class="pill ok">우리 아이</span>' : ''}</span><b>${esc(x.w)} ${esc(x.b.n)}</b><small>${esc(x.months)} · ${x.j}/${x.of}주${x.extra.length ? ' · ' + esc(x.extra.map(e => e.sn).join(', ')) + ' 함께' : ''}</small></span></div>
      <div class="pbar"><i style="width:${bar}%"></i></div>
      <ul class="pu">${body}</ul>
      ${x.next ? `<p class="pn">다음 주 · ${x.nextB ? '<b>' + esc(x.nextB.sn) + '</b> 시작 · ' : ''}${esc(x.next.slice(0, 3).map(u => u.t).join(', '))}${x.next.length > 3 ? ' 외' : ''}</p>` : ''}
    </div>`;
  };
  const draw = () => {
    const d = W[wi], e = new Date(d); e.setDate(e.getDate() + 6);
    const ks = keys.filter(k => lv === '전체' || k[0] === lv).sort((a, b) => (b === mine) - (a === mine));
    $('#view').innerHTML = `<h1 class="lt">이번 주에는<br>무엇을 배우나요?</h1>
      <p class="sub">${PY} 수업 진행 현황 · 주 4시간 EBS 선행 기준</p>
      ${now < W[0] ? `<div class="notice" style="margin-top:12px">${PY}년 수업은 ${fmtD(W[0])}(월)에 시작해요. 첫 주 진도를 미리 보여드려요.</div>` : ''}
      <div class="wk"><button class="btn sm sec" data-w="-1" aria-label="이전 주" ${wi ? '' : 'disabled'}>‹</button><span><b>${wi + 1}주차</b><small>${fmtD(d)}(월) ~ ${fmtD(e)}(일)</small></span><button class="btn sm sec" data-w="1" aria-label="다음 주" ${wi < W.length - 1 ? '' : 'disabled'}>›</button></div>
      <div class="chips" id="pchips">${['전체', '초', '중', '고'].map(v => `<button class="chip" data-l="${v}" aria-pressed="${lv === v}">${v === '전체' ? '전체' : v + '등'}</button>`).join('')}</div>
      <div class="pcs">${ks.map(card).join('')}</div>
      <p class="foot">학교 시험 기간 6주 동안은 4시간 중 2시간을 학교별 내신으로 진행해요. 진도는 그만큼 조정될 수 있어요. 각 구간 마지막 주는 복습과 단원 평가예요.</p>`;
    $$('[data-w]').forEach(b => b.onclick = () => { wi = S.pw = Math.max(0, Math.min(W.length - 1, wi + +b.dataset.w)); draw(); });
    $$('#pchips [data-l]').forEach(b => b.onclick = () => { lv = S.pl = b.dataset.l; draw(); });
  };
  draw();
}

/* ── API ── */
async function api(action, data = {}) {
  if (action === 'home') {   // 서버가 예전 버전이어도 동작하도록
    try { return await api1('home', data); }
    catch (e) { if (!/알 수 없는 요청/.test(e.message)) throw e; const [t, m] = await Promise.all([api1('timetable'), api1('me', data)]); return { tt: t, me: m }; }
  }
  return api1(action, data);
}
async function api1(action, data = {}) {
  if (!CFG.api) throw new Error('서버가 아직 연결되지 않았어요. config.js에 주소를 넣어 주세요.');
  const r = await fetch(CFG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: S.token, ...data }) });
  const j = await r.json();
  if (!j.ok) {
    if (/로그인/.test(j.error || '') && S.token && action !== 'login') { logoutLocal(); location.hash = '#login'; }
    throw new Error(j.error || '문제가 생겼어요.');
  }
  return j;
}
function logoutLocal() { S.token = S.role = null; S.me = S.adm = null; store.set('saem_t', null); store.set('saem_r', null); ['c_pub', 'c_home', 'c_adm'].forEach(k => store.set(k, null)); }
/* 지난번 결과를 먼저 보여 주고, 뒤에서 새 값을 받아 바뀌었을 때만 다시 그림 */
const cache = { get: k => { try { return JSON.parse(store.get(k) || 'null'); } catch (e) { return null; } }, set: (k, v) => store.set(k, JSON.stringify(v)) };
async function swr(key, fetcher, draw) {
  const old = cache.get(key), my = SEQ;
  if (old) draw(old, true); else loading();
  let fresh;
  try { fresh = await fetcher(); } catch (e) { if (!old) fail(e); else toast(e.message); return; }
  if (my !== SEQ) return;
  const changed = JSON.stringify(fresh) !== JSON.stringify(old);
  cache.set(key, fresh);
  if (!old || (changed && !$('.veil'))) draw(fresh, false);
}

/* ── UI helpers ── */
function toast(msg) { $$('.toast').forEach(t => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2600); }
function sheet(title, body, { save, saveText = '저장', onOpen } = {}) {
  const v = document.createElement('div'); v.className = 'veil';
  v.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="gb"></div><div class="sh-h"><button type="button" data-x>닫기</button><b>${esc(title)}</b>${save ? `<button type="button" data-s style="font-weight:700">${esc(saveText)}</button>` : '<span style="min-width:60px"></span>'}</div><div class="sb">${body}</div><p class="err" data-err role="alert"></p></div>`;
  const close = () => { v.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  v.addEventListener('click', e => { if (e.target === v || e.target.closest('[data-x]')) close(); });
  if (save) $('[data-s]', v).onclick = async () => {
    const b = $('[data-s]', v); b.disabled = true; $('[data-err]', v).textContent = '';
    try { const r = await save(v); if (r !== false) close(); } catch (e) { $('[data-err]', v).textContent = e.message; } finally { b.disabled = false; }
  };
  document.body.append(v); onOpen && onOpen(v);
  setTimeout(() => { const f = $('input,select,textarea', v); f && f.focus({ preventScroll: true }); }, 60);
  return { el: v, close };
}
function ask(msg, yes = '확인', danger) {
  return new Promise(res => {
    const s = sheet('확인', `<p style="text-align:center;font-size:17px;margin:6px 8px 18px">${msg}</p><div class="stack"><button class="btn ${danger ? 'danger' : ''}" data-y style="${danger ? 'background:var(--fill)' : ''}">${esc(yes)}</button><button class="btn sec" data-n>취소</button></div>`);
    $('[data-y]', s.el).onclick = () => { s.close(); res(true); };
    $('[data-n]', s.el).onclick = () => { s.close(); res(false); };
    s.el.addEventListener('click', e => { if (e.target === s.el || e.target.closest('[data-x]')) res(false); });
  });
}
function seg(el, items, val, on) {
  el.classList.add('seg');
  el.innerHTML = '<span class="th"></span>' + items.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === val}">${esc(l)}</button>`).join('');
  const th = $('.th', el), place = () => { const b = $('[aria-pressed=true]', el); if (b) { th.style.left = b.offsetLeft + 'px'; th.style.width = b.offsetWidth + 'px'; } };
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach(x => x.setAttribute('aria-pressed', x === b)); place(); on(b.dataset.v); };
  new ResizeObserver(place).observe(el); place();
}
const timeOpts = (sel, from = '09:00', to = '23:00') => { let o = ''; for (let m = min(from); m <= min(to); m += 30) o += `<option ${hm(m) === sel ? 'selected' : ''}>${hm(m)}</option>`; return o; };
const opt = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const today = () => { const d = new Date(Date.now() + 9 * 3600e3); return d.toISOString().slice(0, 10); };
const ym = () => today().slice(0, 7);
const shiftMonth = (m, k) => { const [y, mo] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 1 + k, 1)); return d.toISOString().slice(0, 7); };
const statusPill = s => `<span class="pill ${s === '채택' ? 'ok' : s === '보류' ? 'hold' : s === '검토 중' ? 'wait' : 'no'}">${esc(s)}</span>`;
const loading = () => { $('#view').innerHTML = '<div class="spin" aria-label="불러오는 중"></div>'; };
const fail = e => { $('#view').innerHTML = `<div class="g" style="margin-top:20px"><div class="empty">${esc(e.message)}</div></div>${!CFG.api ? demoNote() : ''}`; };
const demoNote = () => `<div class="banner">아직 신청 명부(구글 시트)와 연결되지 않은 미리보기예요. README의 순서대로 연결하면 로그인·시간표·제안이 모두 작동합니다.</div>`;

/* ── chrome ── */
const ICON = {
  tt: '<rect x="4" y="5.5" width="18" height="16" rx="3"/><path d="M4 10.5h18M9 3.5v4M17 3.5v4"/>',
  pr: '<path d="M5 20.5V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v12.5"/><path d="M3.5 20.5h19M9 12h8M13 8v8"/>',
  pg: '<path d="M5 21V6.5A2.5 2.5 0 0 1 7.5 4H20v14H7.5A2.5 2.5 0 0 0 5 20.5"/><path d="M10 9h6M10 13h4"/>',
  my: '<circle cx="13" cy="9" r="4"/><path d="M5 22c1.5-4.2 4.5-6 8-6s6.5 1.8 8 6"/>',
  bd: '<path d="M7 3.5h8l5 5v14H7z"/><path d="M15 3.5v5h5M10 13h7M10 17h5"/>',
  ad: '<path d="M13 3.5l7.5 4v6c0 4.4-3.2 7.8-7.5 9-4.3-1.2-7.5-4.6-7.5-9v-6z"/><path d="M9.5 13l2.5 2.5 4.5-5"/>',
  bk: '<path d="M5 5.5h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5zM21 5.5h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
  in: '<path d="M11 5H6v16h5M15 8l5 5-5 5M20 13H10"/>'
};
function chrome(route) {
  const nr = $('#navr');
  if (S.role === 'member' && S.me) nr.innerHTML = `<a class="me-chip" href="#my"><img src="assets/face-round.png" alt="">${esc(S.me.profile.name)}</a>`;
  else if (S.role === 'admin') nr.innerHTML = `<a class="me-chip" href="#admin"><img src="assets/face-round.png" alt="">관리자</a>`;
  else nr.innerHTML = `<a class="lk" href="books.html">교재</a><a class="me-chip" href="#login" style="padding-left:12px">로그인</a>`;
  const tabs = S.role === 'member' ? [['home', '시간표', 'tt'], ['progress', '이번 주', 'pg'], ['propose', '시간 제안', 'pr'], ['my', '마이', 'my'], ['board', '자료실', 'bd']]
    : S.role === 'admin' ? [['home', '시간표', 'tt'], ['progress', '이번 주', 'pg'], ['admin', '관리', 'ad'], ['board', '자료실', 'bd']]
    : [['home', '시간표', 'tt'], ['progress', '이번 주', 'pg'], ['books', '교재', 'bk'], ['login', '로그인', 'in']];
  const due = S.role === 'member' && S.me && toBuy(S.me.profile);
  $('#tab').innerHTML = tabs.map(([r, l, i]) => `<a href="${r === 'books' ? 'books.html' : '#' + r}" class="${r === route ? 'on' : ''}${r === 'my' && due ? ' due' : ''}" ${r === route ? 'aria-current="page"' : ''}><svg viewBox="0 0 26 26">${ICON[i]}</svg>${l}</a>`).join('');
}

/* ── timetable grid ── */
function ttGrid(tt, { focus = false } = {}) {
  const st = tt.settings, days = st.days, g0 = min(st.gridStart), g1 = min(st.gridEnd), rows = (g1 - g0) / 30;
  let h = `<div class="tt ${focus ? 'focus' : ''}" style="--cols:${days.length};--rows:${rows}"><div class="dh"></div>${days.map(d => `<div class="dh">${d}</div>`).join('')}`;
  h += `<div class="tl">${Array.from({ length: rows / 2 + 1 }, (_, i) => `<span style="top:calc(${i * 2} * var(--rh) + ${i === 0 ? 8 : 0}px)">${hm(g0 + i * 60).slice(0, 2)}</span>`).join('')}</div>`;
  days.forEach(d => {
    h += `<div class="tc">${Array.from({ length: rows }, (_, i) => `<div class="hr ${i % 2 ? 'half' : ''}" style="top:calc(${i} * var(--rh))"></div>`).join('')}`;
    tt.classes.filter(c => c.day === d).forEach(c => {
      const top = (min(c.start) - g0) / 30, len = (min(c.end) - min(c.start)) / 30;
      const type = c.clinic ? 'n' : c.type;
      const name = !c.clinic ? c.title : /내신\s*\+\s*EBS/.test(c.title) ? c.title.replace(/내신\s*\+\s*EBS/, '내신+클리닉') : c.title.replace(/EBS( 선행)?/, '내신 클리닉');
      h += `<div class="blk t-${type} ${c.mine ? 'me' : ''}" style="top:calc(${top} * var(--rh) + 1px);height:calc(${len} * var(--rh) - 2px)" title="${esc(c.title)} ${c.start}–${c.end}"><b>${esc(name)}</b><span class="tm2">${esc(c.start)}–${esc(c.end)}</span>${c.clinic ? '<br><span class="bd">클리닉 · 외부지문</span>' : ''}</div>`;
    });
    h += '</div>';
  });
  return h + '</div>';
}
const legend = () => `<div class="legend">${['n', 'e', 'ne', 'w'].map(k => `<span class="t-${k}"><i class="sw"></i>${TY[k]}</span>`).join('')}<span><span class="pill cl">클리닉</span> 시험 기간엔 EBS 선행이 내신 클리닉(외부지문)으로</span></div>`;

/* ── views ── */
async function vHome() {
  if (S.role === 'member') return swr('c_home', () => api('home'), d => { S.tt = d.tt; S.me = d.me; chrome('home'); drawHome(); });
  if (S.role === 'admin') return swr('c_adm', () => api('adminData'), d => { S.adm = d; S.tt = d.tt; S.tt.counts = d.counts; drawHome(); });
  return swr('c_pub', () => api('public'), d => { S.tt = d; drawHome(); });
}
function drawHome() {
  const tt = S.tt, isM = S.role === 'member', writeOpen = tt.today >= tt.settings.writingOpen;
  const focusOn = !!$('#fseg [data-v="me"][aria-pressed="true"]');
  $('#view').innerHTML = `
    <div class="hero"><img src="assets/face-round.png" alt="최진영 소장 캐릭터"><div class="bubble">${isM ? `<b>${esc(S.me.profile.label)}</b> ${esc(S.me.profile.name)} 학생, 반가워요!` : '샘이 깊은 국어의 이번 주 시간표예요.'}</div></div>
    ${isM ? buyNote(S.me.profile) : ''}
    <div class="notice t-w" style="margin-top:16px">✎ 수행평가 대비 글쓰기 — 국어 교과 수행평가만 준비해요. ${writeOpen ? '지금 신청할 수 있어요.' : esc(+tt.settings.writingOpen.slice(5, 7) + '월 ' + +tt.settings.writingOpen.slice(8, 10) + '일부터 신청 · 학기 중에만 운영')}</div>
    <h2 class="hd">시간표<span class="sp"></span></h2>
    ${isM ? '<div id="fseg" style="margin:0 0 12px"></div>' : ''}
    <div id="grid">${ttGrid(tt, { focus: focusOn })}</div>${legend()}
    ${isM ? `<button class="btn" style="margin-top:22px" onclick="location.hash='#propose'">빈 시간에 수업 제안하기</button>` : S.role === 'admin' ? '' : `<button class="btn" style="margin-top:22px" onclick="location.hash='#login'">로그인하고 시간 제안하기</button><p class="foot">아이디와 비밀번호는 등록하면 선생님이 직접 알려드려요.</p>`}
    ${!CFG.api ? demoNote() : ''}`;
  if (isM) seg($('#fseg'), [['all', '전체 시간표'], ['me', '우리 아이 시간표']], focusOn ? 'me' : 'all', v => {
    $('#grid .tt').classList.toggle('focus', v === 'me');
    if (v === 'me' && !tt.classes.some(c => c.mine)) toast('아직 확정된 수업이 없어요');
  });
}

function vLogin() {
  if (S.role) { location.hash = S.role === 'admin' ? '#admin' : '#home'; return; }
  $('#view').innerHTML = `<div class="login">
    <img class="face" src="assets/face-round.png" alt="">
    <span class="logo" role="img" aria-label="샘이 깊은 국어"></span>
    <p class="sub" style="margin-bottom:22px">선생님이 알려드린 아이디와 비밀번호로 들어와요.</p>
    <form id="lf" novalidate><div class="g" style="text-align:left">
      <div class="r"><label for="lid">아이디</label><input id="lid" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="아이디"></div>
      <div class="r"><label for="lpw">비밀번호</label><input id="lpw" type="password" autocomplete="current-password" placeholder="숫자 4자리"></div>
    </div><p class="err" id="lerr" role="alert"></p><button class="btn" type="submit" style="margin-top:8px">로그인</button></form>
    <p class="foot" style="margin-top:16px">비밀번호를 잊으면 선생님께 물어봐 주세요.</p>${!CFG.api ? demoNote() : ''}</div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const b = $('#lf .btn'); b.disabled = true; $('#lerr').textContent = '';
    try {
      const r = await api('login', { id: $('#lid').value.trim(), pw: $('#lpw').value });
      S.token = r.token; S.role = r.role; store.set('saem_t', r.token); store.set('saem_r', r.role);
      if (r.role === 'member') { const d = await api('home'); cache.set('c_home', d); S.tt = d.tt; S.me = d.me; }
      else { const d = await api('adminData'); cache.set('c_adm', d); S.adm = d; }
      location.hash = r.role === 'admin' ? '#admin' : '#home';
    } catch (x) { $('#lerr').textContent = x.message; } finally { b.disabled = false; }
  };
}

/* 영화 예매처럼 고르는 시간 제안 */
async function vPropose() {
  if (S.role !== 'member') { location.hash = '#login'; return; }
  loading();
  const my = SEQ, old = cache.get('c_home');
  if (old) { S.tt = old.tt; S.me = old.me; }
  else { loading(); try { const d = await api('home'); cache.set('c_home', d); S.tt = d.tt; S.me = d.me; } catch (e) { return fail(e); } if (my !== SEQ) return; }
  const tt = S.tt, st = tt.settings, days = st.days, g0 = min(st.gridStart), g1 = min(st.gridEnd);
  const writeOpen = tt.today >= st.writingOpen;
  let type = 'n', dur = 2;
  let taken = {};
  const mkTaken = () => { taken = {}; tt.classes.forEach(c => { for (let m = min(c.start); m < min(c.end); m += 30) taken[c.day + ' ' + hm(m)] = c.title; }); };
  mkTaken();
  $('#view').innerHTML = `
    <h1 class="lt">시간 제안</h1><p class="sub">비어 있는 칸을 눌러 원하는 시간을 골라 주세요. 여러 번 제안해도 돼요.</p>
    <div id="tseg" style="margin-top:12px"></div><div id="wbox"></div>
    <div class="legend" style="margin:12px 4px"><span><i class="seat" style="display:inline-block;width:18px;height:12px"></i>빈 시간</span><span><i class="seat taken" style="display:inline-block;width:18px;height:12px"></i>수업 있음</span><span><i class="seat hot" style="display:inline-block;width:18px;height:12px"></i>숫자 = 다른 제안 수</span></div>
    <div class="seats" id="seats" style="--cols:${days.length}" role="grid" aria-label="시간 선택"></div>
    <h2 class="hd">내 제안</h2><div class="g" id="mine"></div>`;
  const drawSeats = () => {
    let h = '<div></div>' + days.map(d => `<div class="dh">${d}</div>`).join('');
    for (let m = g0; m < g1; m += 30) {
      h += `<div class="tm">${m % 60 ? '' : hm(m)}</div>`;
      days.forEach(d => {
        const k = d + ' ' + hm(m), n = tt.counts[k] || 0, tk = taken[k];
        h += `<button type="button" class="seat ${m % 60 ? '' : ''} ${tk ? 'taken' : n ? 'hot' : ''}" data-k="${k}" data-d="${d}" data-m="${m}" ${n && !tk ? `data-n="${n}"` : ''} aria-label="${d}요일 ${hm(m)}${tk ? ' 수업 있음' : n ? ' 제안 ' + n + '건' : ' 비어 있음'}" ${tk ? 'aria-disabled="true"' : ''}></button>`;
      });
    }
    $('#seats').innerHTML = h;
  };
  const wbox = () => {
    if (type !== 'w') { $('#wbox').innerHTML = ''; return; }
    $('#wbox').innerHTML = writeOpen
      ? `<div class="notice">수행평가 대비 글쓰기는 학기 중에만 운영돼요. 국어 교과 수행평가만 준비합니다.</div><div id="dseg" style="margin-top:10px"></div>`
      : `<div class="notice">수행평가 대비 글쓰기는 ${esc(st.writingOpen)}부터 신청할 수 있어요. 학기 중에만 운영돼요.</div>`;
    if (writeOpen) seg($('#dseg'), [['1', '1시간'], ['2', '2시간']], String(dur), v => { dur = +v; });
  };
  seg($('#tseg'), [['n', '내신'], ['e', 'EBS 선행'], ['w', '글쓰기']], type, v => { type = v; dur = v === 'w' ? 1 : 2; wbox(); $('#seats').classList.toggle('t-w', v === 'w'); });
  $('#seats').className = 'seats t-n';
  drawSeats();
  $('#seats').onclick = e => {
    const b = e.target.closest('.seat'); if (!b) return;
    if (type === 'w' && !writeOpen) { toast(`글쓰기는 ${st.writingOpen}부터 신청할 수 있어요`); return; }
    const d = b.dataset.d, m0 = +b.dataset.m, cells = [];
    let okk = m0 + dur * 60 <= g1;
    for (let m = m0; m < m0 + dur * 60; m += 30) { const c = $(`.seat[data-k="${d} ${hm(m)}"]`); if (!c || c.classList.contains('taken')) okk = false; c && cells.push(c); }
    if (!okk) { b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); toast(m0 + dur * 60 > g1 ? '운영 시간을 넘어가요' : '중간에 수업이 있는 시간이에요'); return; }
    $$('.seat.pick').forEach(x => x.classList.remove('pick'));
    $('#seats').className = 'seats t-' + type;
    cells.forEach(c => c.classList.add('pick'));
    const start = hm(m0), end = hm(m0 + dur * 60), label = S.me.profile.label + ' ' + TY[type];
    const others = tt.counts[d + ' ' + start] || 0;
    const s = sheet('수업 제안', `
      <div class="g"><div class="r t-${type}"><i class="sw" style="width:16px;height:16px"></i><span class="l"><b>${esc(label)} 수업</b><small>${d}요일 ${start}–${end} · ${dur}시간 · 매주</small></span></div></div>
      ${others ? `<p class="foot">이 시간에 다른 제안이 ${others}건 있어요. 선생님이 모두 보고 정해요.</p>` : ''}
      ${type === 'w' ? '<p class="foot">글쓰기는 학기 중에만 운영돼요.</p>' : ''}
      <p class="cap">추신</p><div class="g"><div class="r col"><textarea id="pmemo" aria-label="추신" placeholder="선생님께 전할 말 (선택) — 예: 학원 끝나고 16시 이후 가능해요"></textarea></div></div>`,
      { saveText: '제안하기', save: async v => {
        await api('propose', { type, day: d, start, dur, memo: $('#pmemo', v).value });
        toast('제안했어요! 선생님이 확인 후 결정해요');
        const hd = await api('home'); cache.set('c_home', hd); S.tt = hd.tt; S.me = hd.me; Object.assign(tt, S.tt); mkTaken(); drawSeats(); mine();
      } });
    s.el.addEventListener('click', e2 => { if (e2.target === s.el || e2.target.closest('[data-x]')) $$('.seat.pick').forEach(x => x.classList.remove('pick')); });
  };
  const mine = () => {
    const P = S.me.proposals.filter(p => p.status !== '취소');
    $('#mine').innerHTML = P.length ? P.map(p => `<div class="r t-${p.type}"><i class="sw"></i><span class="l">${esc(p.label)}<small>${esc(p.day)} ${esc(p.start)}–${esc(p.end)}${p.memo ? ' · ' + esc(p.memo) : ''}</small></span>${statusPill(p.status)}${p.status === '검토 중' ? `<button class="btn sm sec" data-c="${esc(p.pid)}">취소</button>` : ''}</div>`).join('') : '<div class="empty">아직 제안이 없어요.</div>';
  };
  mine();
  if (old) api('home').then(d => {
    if (my !== SEQ) return; cache.set('c_home', d);
    if (JSON.stringify(d) === JSON.stringify(old)) return;
    S.tt = d.tt; S.me = d.me; Object.assign(tt, S.tt); mkTaken();
    if (!$('.veil')) drawSeats(); mine();
  }).catch(() => {});
  $('#mine').onclick = async e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    if (!await ask('이 제안을 취소할까요?', '제안 취소', true)) return;
    try { await api('cancelProposal', { pid: b.dataset.c }); const d = await api('home'); cache.set('c_home', d); S.tt = d.tt; S.me = d.me; Object.assign(tt, S.tt); mkTaken(); drawSeats(); mine(); toast('취소했어요'); } catch (x) { toast(x.message); }
  };
}

async function vMy() {
  if (S.role !== 'member') { location.hash = '#login'; return; }
  let month = S.month || ym();
  loading();
  const draw = async () => {
    const my = SEQ, key = 'c_me_' + month;
    const old = cache.get(key);
    if (old) { S.me = old; render(); } else loading();
    try { const d = await api('me', { month }); if (my !== SEQ) return; cache.set(key, d); if (JSON.stringify(d) === JSON.stringify(old)) return; S.me = d; } catch (e) { if (!old) return fail(e); return; }
    render();
  };
  const render = () => {
    const me = S.me, p = me.profile, E = me.estimate;
    const lines = E.lines.filter(l => !l.noClass);
    $('#view').innerHTML = `
      <div class="hero"><div style="width:64px;height:64px;border-radius:50%;background:var(--nF);color:var(--nI);display:grid;place-items:center;font-size:24px;font-weight:800;flex:none">${esc(p.name.slice(-2))}</div>
      <div><div style="font-size:22px;font-weight:800">${esc(p.name)}</div><div class="sub" style="margin:0">${esc(p.label)} · ${esc(p.id)}</div></div></div>
      ${myBooks(p)}
      <h2 class="hd">예상 수강료<span class="sp"></span><button class="btn sm sec" data-mo="-1" aria-label="이전 달">‹</button><span style="font-size:16px;font-variant-numeric:tabular-nums">${month.replace('-', '. ')}</span><button class="btn sm sec" data-mo="1" aria-label="다음 달">›</button></h2>
      <div class="g"><div class="r"><span class="l"><span class="big">${E.total.toLocaleString('ko-KR')}<small> 원</small></span><small style="margin-top:4px">출석 ${E.hours}시간 × 시간당 ${won(E.rate)}${E.lines.some(l => l.type === 'w' && l.amount) ? ` (글쓰기는 재료비 ${won(E.material)} 추가)` : ''}</small></span></div></div>
      <p class="foot">예상 금액이에요. 실제 청구는 선생님이 확인한 뒤 다음 달 초에 안내드려요. 수업에 늦거나 일찍 가도 수업 시간 전체로 계산해요.</p>
      <p class="cap">${month.slice(5).replace(/^0/, '')}월 수업</p>
      <div class="g">${lines.length ? lines.map(l => `<div class="r t-${l.clinic ? 'n' : l.type}"><i class="sw"></i><span class="l">${esc(l.date.slice(5).replace('-', '/'))} (${esc(l.day)}) ${esc(l.title)}${l.clinic ? ' <span class="pill cl">클리닉</span>' : ''}${l.extra ? ' <span class="pill">추가</span>' : ''}<small>${l.attended ? `등원 ${esc(l.in || '-')} · 하원 ${esc(l.out || '-')}` : (l.date <= today() ? '결석 · 청구 안 함' : '예정')}</small></span><span class="v">${l.amount ? won(l.amount) : '–'}</span></div>`).join('') : '<div class="empty">이 달에는 수업이 없어요.</div>'}</div>
      <h2 class="hd">출결 기록</h2>
      <div class="g">${me.attendance.length ? me.attendance.slice(0, 40).map(a => `<div class="r"><span class="l">${esc(a.date.slice(2).replace(/-/g, '/'))} (${esc(a.day)})</span><span class="v">등원 ${esc(a.in || '-')} · 하원 ${a.out ? esc(a.out) : '<span style="color:var(--amber)">미기록</span>'}</span></div>`).join('') : '<div class="empty">아직 출결 기록이 없어요.</div>'}</div>
      <h2 class="hd">계정</h2>
      <div class="g"><div class="r"><span class="l">교과서 출판사</span><span class="v">${esc(p.publisher || '미입력')}</span></div><button class="r" id="out"><span class="l" style="color:var(--red)">로그아웃</span></button></div>`;
    $$('[data-mo]').forEach(b => b.onclick = () => { month = S.month = shiftMonth(month, +b.dataset.mo); draw(); });
    $$('[data-bt]').forEach(b => b.onclick = () => { const id = b.dataset.bt; bought.has(id) ? bought.del(id) : bought.add([id]); render(); chrome('my'); });
    if (S.goBooks) { S.goBooks = false; const mb = $('#mybooks'); mb && mb.scrollIntoView({ block: 'start' }); }
    $('#out').onclick = async () => { try { await api('logout'); } catch (e) {} logoutLocal(); location.hash = '#home'; };
  };
  draw();
}


function postForm(p, done) {
  const isNew = !p;
  const s = sheet(isNew ? '자료 올리기' : '자료 수정', `<div class="g"><div class="r"><label for="b-t">제목</label><input id="b-t" value="${esc(p ? p.title : '')}" placeholder="예: 귀인중 2학년 1학기 중간 기출"></div><div class="r col"><label for="b-b">내용</label><textarea id="b-b" placeholder="링크를 붙여 넣으면 누를 수 있는 링크로 보여요.">${esc(p ? p.body || '' : '')}</textarea></div></div>
    ${p && p.files.length ? `<p class="cap">첨부 · 지울 파일을 고르세요</p><div class="g">${p.files.map(f => `<label class="r" style="cursor:pointer"><span class="l">${esc(f.name)}</span><input type="checkbox" class="rmf" value="${esc(f.fid)}" style="width:auto;flex:none"></label>`).join('')}</div>` : ''}
    <div class="g" style="margin-top:12px"><div class="r col"><label for="b-f">${isNew ? '첨부' : '첨부 추가'} (최대 10개, 각 20MB)</label><input id="b-f" type="file" multiple style="text-align:left"></div></div>`,
    { saveText: isNew ? '올리기' : '저장', save: async v => {
      const fs = [...$('#b-f', v).files];
      if (fs.some(f => f.size > 20 * 1024 * 1024)) throw new Error('20MB가 넘는 파일이 있어요.');
      const files = await Promise.all(fs.map(f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res({ name: f.name, mime: f.type || 'application/octet-stream', data: String(r.result).split(',')[1] }); r.onerror = rej; r.readAsDataURL(f); })));
      if (isNew) { await api('postSave', { title: $('#b-t', v).value, body: $('#b-b', v).value, files }); toast('올렸어요'); }
      else {
        try { await api('postUpdate', { pid: p.pid, title: $('#b-t', v).value, body: $('#b-b', v).value, files, remove: $$('.rmf:checked', v).map(i => i.value) }); }
        catch (e) { if (/알 수 없는 요청/.test(e.message)) throw new Error('수정하려면 서버(Apps Script)에 postUpdate를 추가해야 해요.'); throw e; }
        toast('고쳤어요');
      }
      done && done();
    } });
  return s;
}
async function postDel(p, done) {
  if (!await ask('이 글과 첨부 파일을 지울까요?', '삭제', true)) return false;
  try { await api('postDelete', { pid: p.pid }); toast('지웠어요'); done && done(); return true; } catch (x) { toast(x.message); return false; }
}

async function vBoard() {
  if (!S.role) { location.hash = '#login'; return; }
  loading();
  const my = SEQ;
  let posts; try { posts = (await api('board')).posts; } catch (e) { return fail(e); }
  if (my !== SEQ) return;
  const adm = S.role === 'admin';
  $('#view').innerHTML = `<h1 class="lt">자료실</h1><p class="sub">시험지와 학습지를 내려받을 수 있어요.</p>${adm ? '<div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn sm" id="padd">+ 글쓰기</button></div>' : ''}
    <div class="g" style="margin-top:14px">${posts.length ? posts.map((p, i) => `<button class="r" data-i="${i}"><span class="l"><b>${esc(p.title)}</b><small>${esc(p.created.slice(0, 10))}${p.files.length ? ' · 첨부 ' + p.files.length : ''}</small></span><span class="chev"></span></button>`).join('') : '<div class="empty">아직 올라온 자료가 없어요.</div>'}</div>`;
  $('#view').onclick = e => {
    if (e.target.closest('#padd')) { postForm(null, vBoard); return; }
    const b = e.target.closest('[data-i]'); if (!b) return;
    const p = posts[+b.dataset.i];
    const s = sheet(p.title, `<div class="g"><div class="post">${linkify(p.body || '')}</div></div>${p.files.length ? `<p class="cap">첨부</p><div class="g">${p.files.map(f => `<button class="r" data-f="${esc(f.fid)}" data-n="${esc(f.name)}"><span class="l">${esc(f.name)}<small>${(f.size / 1024 / 1024).toFixed(1)}MB</small></span><span class="v" style="color:var(--tint)">받기</span></button>`).join('')}</div>` : ''}${adm ? '<div style="display:flex;gap:8px;margin-top:18px"><button class="btn sec" data-pe>수정</button><button class="btn danger" data-pd>삭제</button></div>' : ''}`);
    s.el.addEventListener('click', async e2 => {
      if (e2.target.closest('[data-pe]')) { s.close(); postForm(p, vBoard); return; }
      if (e2.target.closest('[data-pd]')) { if (await postDel(p)) { s.close(); vBoard(); } return; }
      const f = e2.target.closest('[data-f]'); if (!f) return;
      f.querySelector('.v').textContent = '받는 중…';
      try { await download(f.dataset.f); f.querySelector('.v').textContent = '받기'; } catch (x) { toast(x.message); f.querySelector('.v').textContent = '받기'; }
    });
  };
}
async function download(fid) {
  const r = await api('file', { fid });
  const bin = atob(r.data), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([u], { type: r.mime }));
  const a = document.createElement('a'); a.href = url; a.download = r.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ── 관리자 ── */
const ATABS = [['members', '회원'], ['classes', '시간표'], ['proposals', '제안'], ['attendance', '출결'], ['billing', '수강료'], ['exams', '시험기간'], ['board', '자료실'], ['settings', '설정']];
async function vAdmin(sub) {
  if (S.role !== 'admin') { location.hash = '#login'; return; }
  S.admTab = sub || S.admTab;
  $('#view').className = 'wrap wide';
  $('#view').innerHTML = `<h1 class="lt">관리</h1><div class="chips" id="atabs" style="margin-top:8px">${ATABS.map(([k, l]) => `<button class="chip" data-t="${k}" aria-pressed="${k === S.admTab}">${l}</button>`).join('')}</div><div id="apane"><div class="spin"></div></div>`;
  $('#atabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = '#admin/' + b.dataset.t; };
  const my = SEQ, old = cache.get('c_adm');
  const P = { members: aMembers, classes: aClasses, proposals: aProposals, attendance: aAttendance, billing: aBilling, exams: aExams, board: aBoard, settings: aSettings }[S.admTab] || aMembers;
  if (old) { S.adm = old; P($('#apane')); }
  try { const d = await api('adminData'); if (my !== SEQ) return; cache.set('c_adm', d); if (old && JSON.stringify(d) === JSON.stringify(old)) return; S.adm = d; } catch (e) { if (!old) $('#apane').innerHTML = `<div class="g"><div class="empty">${esc(e.message)}</div></div>`; return; }
  if ($('.veil')) return;
  const P2 = { members: aMembers, classes: aClasses, proposals: aProposals, attendance: aAttendance, billing: aBilling, exams: aExams, board: aBoard, settings: aSettings }[S.admTab] || aMembers;
  P2($('#apane'));
}
const reloadAdm = async () => { S.adm = await api('adminData'); cache.set('c_adm', S.adm); vAdmin(S.admTab); };
const memberOpts = sel => opt(S.adm.members.filter(m => m.status !== '탈퇴').map(m => [m.id, `${m.name} (${m.label})`]), sel);

function aMembers(el) {
  const ms = S.adm.members;
  el.innerHTML = `<div class="hd">회원 ${ms.length}명<span class="sp"></span><small style="color:var(--mut);font-weight:500;font-size:13px">매년 1월 1일 자동 진급</small><button class="btn sm" id="add">+ 회원 추가</button></div>
  <div class="g scroll"><table class="lst"><thead><tr><th>이름</th><th>학교·학년</th><th>아이디</th><th>비밀번호</th><th>학부모 연락처</th><th>상태</th></tr></thead><tbody>
  ${ms.map((m, i) => `<tr data-i="${i}" style="cursor:pointer"><td><b>${esc(m.name)}</b>${m.memo ? `<br><small style="color:var(--mut)">${esc(m.memo.slice(0, 30))}</small>` : ''}</td><td>${esc(m.label)} <small style="color:var(--mut)">${esc(m.level)}</small></td><td>${esc(m.id)}</td><td class="num"><b>${esc(m.pin)}</b></td><td>${esc(m.phone)}</td><td>${esc(m.status || '재원')}</td></tr>`).join('') || '<tr><td colspan="6"><div class="empty">아직 회원이 없어요. ‘회원 추가’로 시작하세요.</div></td></tr>'}
  </tbody></table></div><p class="foot">비밀번호(4자리)는 태블릿 등원 번호와 같아요. 비워 두고 저장하면 겹치지 않게 자동으로 만들어져요.<br>학년은 매년 1월 1일에 한 학년씩 올라가요. 초6·중3은 다음 학교급 1학년이 되면서 학교 이름이 비워지니, 새 학교를 넣어 주세요.</p>`;
  $('#add', el).onclick = () => memberForm();
  $('tbody', el).onclick = e => { const tr = e.target.closest('[data-i]'); if (tr) memberForm(ms[+tr.dataset.i]); };
}
function memberForm(m) {
  const isNew = !m; m = m || { level: '중', status: '재원' };
  const schools = [...new Set(S.adm.members.map(x => x.school))];
  const s = sheet(isNew ? '회원 추가' : '회원 수정', `
    <div class="g">
      <div class="r"><label for="f-name">이름</label><input id="f-name" value="${esc(m.name || '')}" placeholder="필수"></div>
      <div class="r"><label for="f-level">학교급</label><select id="f-level">${opt([['초', '초등'], ['중', '중등'], ['고', '고등']], m.level)}</select></div>
      <div class="r"><label for="f-school">학교</label><input id="f-school" list="schl" value="${esc(m.school || '')}" placeholder="예: 귀인중"><datalist id="schl">${schools.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="r"><label for="f-grade">학년</label><select id="f-grade">${opt([...[1, 2, 3, 4, 5, 6].map(n => [n, n + '학년']), ['졸업', '졸업']], m.grade || 1)}</select></div>
    </div>
    <p class="cap">로그인</p><div class="g">
      <div class="r"><label for="f-id">아이디</label><input id="f-id" value="${esc(m.id || '')}" autocapitalize="none" placeholder="예: gwin2kim"></div>
      <div class="r"><label for="f-pin">비밀번호</label><input id="f-pin" value="${esc(m.pin || '')}" inputmode="numeric" maxlength="4" placeholder="비우면 자동 생성"></div>
    </div>
    <p class="cap">추가 정보 (선생님만 봄)</p><div class="g">
      <div class="r"><label for="f-phone">학부모 연락처</label><input id="f-phone" type="tel" value="${esc(m.phone || '')}" placeholder="010-0000-0000"></div>
      <div class="r"><label for="f-pub">교과서 출판사</label><input id="f-pub" value="${esc(m.publisher || '')}" placeholder="예: 비상, 천재(박)"></div>
      <div class="r"><label for="f-status">상태</label><select id="f-status">${opt([['재원', '재원'], ['휴원', '휴원'], ['탈퇴', '퇴원']], m.status || '재원')}</select></div>
      <div class="r col"><label for="f-memo">메모</label><textarea id="f-memo">${esc(m.memo || '')}</textarea></div>
    </div>
    ${isNew ? '' : '<button class="btn danger" id="f-del" style="margin-top:16px">회원 삭제</button>'}`,
    { save: async v => {
      const r = await api('memberSave', { orig: isNew ? '' : m.id, id: $('#f-id', v).value.trim(), pin: $('#f-pin', v).value.trim(), name: $('#f-name', v).value, level: $('#f-level', v).value, school: $('#f-school', v).value, grade: $('#f-grade', v).value, phone: $('#f-phone', v).value, publisher: $('#f-pub', v).value, status: $('#f-status', v).value, memo: $('#f-memo', v).value });
      toast(`저장했어요 · 아이디 ${r.id} / 비밀번호 ${r.pin}`); reloadAdm();
    } });
  const del = $('#f-del', s.el);
  if (del) del.onclick = async () => { if (!await ask(`${esc(m.name)} 학생을 삭제할까요?<br><small>출결 기록은 시트에 남고, 시간표에서는 빠져요. 그만둔 학생은 ‘퇴원’ 상태로 두는 걸 권해요.</small>`, '삭제', true)) return; try { await api('memberDelete', { id: m.id }); s.close(); toast('삭제했어요'); reloadAdm(); } catch (x) { toast(x.message); } };
}

async function aClasses(el) {
  const cs = S.adm.classes, st = S.adm.settings;
  const tt = S.adm.tt;
  el.innerHTML = `<div class="hd">확정 시간표<span class="sp"></span><button class="btn sm" id="add">+ 수업 추가</button></div>
    ${tt ? ttGrid(tt) + legend() : ''}
    <p class="cap">수업 목록 (요일순)</p>
    <div class="g">${cs.length ? cs.slice().sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || min(a.start) - min(b.start)).map(c => `<button class="r t-${c.type}" data-c="${esc(c.cid)}"><i class="sw"></i><span class="l"><b>${esc(c.title)}</b><small>${esc(c.day)} ${esc(c.start)}–${esc(c.end)} · ${TY[c.type]} · 학생 ${c.members ? c.members.split(',').length : 0}명${c.from ? ' · ' + esc(c.from) + '~' + esc(c.to || '') : ''}</small></span><span class="chev"></span></button>`).join('') : '<div class="empty">수업이 없어요.</div>'}</div>
    <p class="foot">선생님이 한 분이라 같은 시간에 두 수업을 넣을 수 없어요. 종료일을 넣으면 그날 이후엔 시간표에서 빠져요.</p>`;
  $('#add', el).onclick = () => classForm();
  el.onclick = e => { const b = e.target.closest('[data-c]'); if (b) classForm(cs.find(c => c.cid === b.dataset.c)); };
}
function classForm(c) {
  const isNew = !c; c = c || { type: 'n', day: '월', start: '16:00', end: '18:00', members: '', from: today() };
  const mem = (c.members || '').split(',');
  const s = sheet(isNew ? '수업 추가' : '수업 수정', `
    <div class="g">
      <div class="r"><label for="c-type">종류</label><select id="c-type">${opt(Object.entries(TY), c.type)}</select></div>
      <div class="r"><label for="c-title">수업 이름</label><input id="c-title" value="${esc(c.title || '')}" placeholder="예: 귀인중2 내신"></div>
      <div class="r"><label for="c-day">요일</label><select id="c-day">${opt(DAYS.map(d => [d, d + '요일']), c.day)}</select></div>
      <div class="r"><label for="c-start">시작</label><select id="c-start">${timeOpts(c.start)}</select></div>
      <div class="r"><label for="c-end">끝</label><select id="c-end">${timeOpts(c.end)}</select></div>
      <div class="r"><label for="c-from">시작일</label><input id="c-from" type="date" value="${esc(c.from || '')}"></div>
      <div class="r"><label for="c-to">종료일</label><input id="c-to" type="date" value="${esc(c.to || '')}"></div>
    </div>
    <p class="cap">듣는 학생</p><div class="g"><div class="mchk">${S.adm.members.filter(m => m.status !== '탈퇴').map(m => `<label><input type="checkbox" value="${esc(m.id)}" ${mem.includes(m.id) ? 'checked' : ''}>${esc(m.name)} <small style="color:var(--mut)">${esc(m.label)}</small></label>`).join('') || '<span class="empty">회원을 먼저 추가하세요</span>'}</div></div>
    <p class="cap">메모</p><div class="g"><div class="r col"><textarea id="c-note" aria-label="메모">${esc(c.note || '')}</textarea></div></div>
    ${isNew ? '' : '<button class="btn danger" id="c-del" style="margin-top:16px">수업 삭제</button>'}`,
    { save: async v => {
      await api('classSave', { cid: isNew ? '' : c.cid, type: $('#c-type', v).value, title: $('#c-title', v).value, day: $('#c-day', v).value, start: $('#c-start', v).value, end: $('#c-end', v).value, from: $('#c-from', v).value, to: $('#c-to', v).value, note: $('#c-note', v).value, members: $$('.mchk input:checked', v).map(i => i.value) });
      toast('저장했어요'); reloadAdm();
    } });
  const del = $('#c-del', s.el);
  if (del) del.onclick = async () => { if (!await ask('이 수업을 삭제할까요?<br><small>지난 달 예상 수강료 계산에서도 빠져요. 끝난 수업은 ‘종료일’을 넣는 걸 권해요.</small>', '삭제', true)) return; try { await api('classDelete', { cid: c.cid }); s.close(); toast('삭제했어요'); reloadAdm(); } catch (x) { toast(x.message); } };
}

function aProposals(el) {
  let f = '검토 중';
  const draw = () => {
    const ps = S.adm.proposals.filter(p => f === '전체' ? p.status !== '취소' : p.status === f);
    const by = {}; ps.forEach(p => { const k = p.day + ' ' + p.start + '–' + p.end; (by[k] = by[k] || []).push(p); });
    const keys = Object.keys(by).sort((a, b) => DAYS.indexOf(a[0]) - DAYS.indexOf(b[0]) || min(a.slice(2, 7)) - min(b.slice(2, 7)));
    $('#plist', el).innerHTML = keys.length ? keys.map(k => `<p class="cap">${esc(k)} · ${by[k].length}건</p><div class="g">${by[k].map(p => {
      const m = S.adm.members.find(x => x.id === p.id);
      return `<div class="r t-${p.type}"><i class="sw"></i><span class="l"><b>${esc(p.label)}</b> ${m ? `<small style="display:inline">${esc(m.name)}</small>` : ''}<small>${esc(p.created)}${p.memo ? ' · “' + esc(p.memo) + '”' : ''}</small></span>${statusPill(p.status)}
      <span style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">${p.status !== '채택' ? `<button class="btn sm" data-d="${esc(p.pid)}" data-s="채택">채택</button>` : ''}${p.status === '검토 중' ? `<button class="btn sm sec" data-d="${esc(p.pid)}" data-s="보류">보류</button>` : ''}${p.status === '보류' ? `<button class="btn sm sec" data-d="${esc(p.pid)}" data-s="검토 중">다시 검토</button>` : ''}</span></div>`;
    }).join('')}</div>`).join('') : '<div class="g"><div class="empty">해당하는 제안이 없어요.</div></div>';
  };
  el.innerHTML = `<div class="hd">시간 제안</div><div id="pf"></div><div id="plist"></div><p class="foot">‘채택’을 누르면 그 학생으로 확정 수업이 만들어지고, 같은 시간의 다른 제안은 자동으로 ‘보류’가 돼요. 여러 학생을 한 반으로 묶으려면 시간표에서 학생을 추가하세요.</p>`;
  seg($('#pf', el), [['검토 중', '검토 중'], ['채택', '채택'], ['보류', '보류'], ['전체', '전체']], f, v => { f = v; draw(); });
  draw();
  el.onclick = async e => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    if (b.dataset.s === '채택' && !await ask('이 제안을 채택해 시간표에 넣을까요?', '채택')) return;
    b.disabled = true;
    try { await api('decide', { pid: b.dataset.d, status: b.dataset.s }); S.adm = await api('adminData'); draw(); toast(b.dataset.s === '채택' ? '시간표에 넣었어요' : '바꿨어요'); } catch (x) { toast(x.message); b.disabled = false; }
  };
}

function aAttendance(el) {
  let month = ym();
  const draw = async () => {
    el.innerHTML = '<div class="spin"></div>';
    let d; try { d = await api('attendanceList', { month }); } catch (e) { el.innerHTML = `<div class="g"><div class="empty">${esc(e.message)}</div></div>`; return; }
    const rows = d.rows.sort((a, b) => a.date < b.date ? 1 : -1);
    el.innerHTML = `<div class="hd">출결<span class="sp"></span><button class="btn sm sec" data-mo="-1">‹</button><span>${month.replace('-', '. ')}</span><button class="btn sm sec" data-mo="1">›</button><button class="btn sm" id="add">+ 기록</button></div>
      <div class="g scroll"><table class="lst"><thead><tr><th>날짜</th><th>학생</th><th>등원</th><th>하원</th><th>메모</th></tr></thead><tbody>
      ${rows.map(a => `<tr data-i="${a.idx}" style="cursor:pointer"><td>${esc(a.date.slice(5))}</td><td>${esc(a.name)}</td><td class="num">${esc(a.in || '-')}</td><td class="num">${a.out ? esc(a.out) : '<span style="color:var(--amber)">미기록</span>'}</td><td>${esc(a.note)}</td></tr>`).join('') || '<tr><td colspan="5"><div class="empty">이 달 출결이 없어요.</div></td></tr>'}</tbody></table></div>
      <p class="foot">하원을 안 눌러도 등원 기록이 있으면 출석으로 계산해요. 수업 없는 날 등원은 기록만 남고, 청구하려면 아래 ‘추가 청구’에 시간을 넣으세요.</p>
      <div class="hd">추가 청구 (보강 등)<span class="sp"></span><button class="btn sm" id="addx">+ 추가</button></div>
      <div class="g">${d.extras.map(x => { const m = S.adm.members.find(y => y.id === x.id); return `<div class="r t-${x.type}"><i class="sw"></i><span class="l">${esc(x.date.slice(5))} ${esc(m ? m.name : x.id)} · ${esc(x.memo)}<small>${esc(x.hours)}시간 · ${TY[x.type] || ''}</small></span><button class="btn sm danger" data-xd="${x.idx}">삭제</button></div>`; }).join('') || '<div class="empty">추가 청구가 없어요.</div>'}</div>`;
    $$('[data-mo]', el).forEach(b => b.onclick = () => { month = shiftMonth(month, +b.dataset.mo); draw(); });
    $('#add', el).onclick = () => attForm();
    $('tbody', el).onclick = e => { const tr = e.target.closest('[data-i]'); if (tr) attForm(rows.find(r => String(r.idx) === tr.dataset.i)); };
    $('#addx', el).onclick = () => {
      sheet('추가 청구', `<div class="g"><div class="r"><label for="x-id">학생</label><select id="x-id">${memberOpts()}</select></div><div class="r"><label for="x-date">날짜</label><input id="x-date" type="date" value="${today()}"></div><div class="r"><label for="x-h">시간</label><select id="x-h">${opt([0.5, 1, 1.5, 2, 2.5, 3].map(h => [h, h + '시간']), 2)}</select></div><div class="r"><label for="x-type">종류</label><select id="x-type">${opt([['n', '내신'], ['e', 'EBS 선행'], ['w', '글쓰기(재료비 포함)']], 'n')}</select></div><div class="r"><label for="x-memo">내용</label><input id="x-memo" value="보강"></div></div>`,
        { save: async v => { await api('extraSave', { id: $('#x-id', v).value, date: $('#x-date', v).value, hours: $('#x-h', v).value, type: $('#x-type', v).value, memo: $('#x-memo', v).value }); toast('추가했어요'); draw(); } });
    };
    el.onclick = async e => { const b = e.target.closest('[data-xd]'); if (!b) return; if (!await ask('이 추가 청구를 지울까요?', '삭제', true)) return; try { await api('extraDelete', { idx: b.dataset.xd }); draw(); } catch (x) { toast(x.message); } };
  };
  const attForm = a => {
    a = a || { date: today(), in: '', out: '' };
    const s = sheet(a.idx ? '출결 수정' : '출결 기록', `<div class="g"><div class="r"><label for="a-id">학생</label><select id="a-id" ${a.idx ? 'disabled' : ''}>${memberOpts(a.id)}</select></div><div class="r"><label for="a-date">날짜</label><input id="a-date" type="date" value="${esc(a.date)}"></div><div class="r"><label for="a-in">등원</label><input id="a-in" type="time" value="${esc(a.in)}"></div><div class="r"><label for="a-out">하원</label><input id="a-out" type="time" value="${esc(a.out)}"></div><div class="r"><label for="a-note">메모</label><input id="a-note" value="${esc(a.note || '')}"></div></div>${a.idx ? '<button class="btn danger" id="a-del" style="margin-top:14px">기록 삭제</button>' : ''}`,
      { save: async v => { await api('attendanceSave', { idx: a.idx || '', id: $('#a-id', v).value, date: $('#a-date', v).value, in: $('#a-in', v).value, out: $('#a-out', v).value, note: $('#a-note', v).value }); toast('저장했어요'); draw(); } });
    const del = $('#a-del', s.el); if (del) del.onclick = async () => { if (!await ask('이 출결 기록을 지울까요?', '삭제', true)) return; await api('attendanceDelete', { idx: a.idx }); s.close(); draw(); };
  };
  draw();
}

function aBilling(el) {
  let month = ym();
  const draw = async () => {
    el.innerHTML = '<div class="spin"></div>';
    let d; try { d = await api('billing', { month }); } catch (e) { el.innerHTML = `<div class="g"><div class="empty">${esc(e.message)}</div></div>`; return; }
    const sum = d.list.reduce((s, x) => s + x.total, 0);
    el.innerHTML = `<div class="hd">예상 수강료<span class="sp"></span><button class="btn sm sec" data-mo="-1">‹</button><span>${month.replace('-', '. ')}</span><button class="btn sm sec" data-mo="1">›</button></div>
      <div class="cards"><div class="card"><div class="k">합계 (예상)</div><div class="n">${won(sum)}</div></div><div class="card"><div class="k">청구 대상</div><div class="n">${d.list.filter(x => x.total).length}명</div></div></div>
      <p class="cap">학생별 — 눌러서 날짜별 내역 보기</p>
      <div class="g">${d.list.map((x, i) => `<button class="r" data-i="${i}"><span class="l"><b>${esc(x.name)}</b> <small style="display:inline">${esc(x.label)}</small><small>${x.hours}시간 · 시간당 ${won(x.rate)}</small></span><span class="v" style="color:var(--ink);font-weight:700">${won(x.total)}</span><span class="chev"></span></button>`).join('') || '<div class="empty">회원이 없어요.</div>'}</div>
      <p class="foot">등원 기록이 있는 날의 수업 시간 전체로 계산한 예상 금액이에요. 지각·조퇴는 감안하지 않아요. 실제 청구 전에 확인해 주세요.</p>`;
    $$('[data-mo]', el).forEach(b => b.onclick = () => { month = shiftMonth(month, +b.dataset.mo); draw(); });
    el.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const x = d.list[+b.dataset.i];
      sheet(`${x.name} · ${month.replace('-', '. ')}`, `<div class="g">${x.lines.map(l => `<div class="r t-${l.clinic ? 'n' : l.type || 'n'}"><i class="sw"></i><span class="l">${esc(l.date.slice(5))} (${esc(l.day)}) ${esc(l.title)}${l.clinic ? ' <span class="pill cl">클리닉</span>' : ''}<small>${l.attended ? `등원 ${esc(l.in || '-')} · 하원 ${esc(l.out || '-')}` : '결석'}</small></span><span class="v">${l.amount ? won(l.amount) : '–'}</span></div>`).join('') || '<div class="empty">내역이 없어요.</div>'}</div><div class="g" style="margin-top:12px"><div class="r"><span class="l"><b>합계</b></span><span class="v" style="color:var(--ink);font-weight:800">${won(x.total)}</span></div></div>`); };
  };
  draw();
}

function aExams(el) {
  const xs = S.adm.exams.slice().sort((a, b) => a.start < b.start ? 1 : -1);
  el.innerHTML = `<div class="hd">시험 기간<span class="sp"></span><button class="btn sm" id="add">+ 기간 추가</button></div>
    <div class="g">${xs.map(x => `<div class="r"><span class="l"><b>${esc(x.school)}</b><small>${esc(x.start)} ~ ${esc(x.end)}${x.memo ? ' · ' + esc(x.memo) : ''}</small></span>${x.start <= S.adm.today && S.adm.today <= x.end ? '<span class="pill cl">진행 중</span>' : ''}<button class="btn sm danger" data-x="${x.idx}">삭제</button></div>`).join('') || '<div class="empty">등록된 시험 기간이 없어요.</div>'}</div>
    <p class="foot">기간 동안 그 학교 중·고등 학생의 EBS 선행 수업이 ‘내신 클리닉 · 외부지문’으로 표시돼요. 요금은 그대로예요.</p>`;
  $('#add', el).onclick = () => {
    const schools = [...new Set(S.adm.members.filter(m => m.level !== '초').map(m => m.school))];
    sheet('시험 기간 추가', `<div class="g"><div class="r"><label for="e-s">학교</label><input id="e-s" list="esl" placeholder="예: 귀인중"><datalist id="esl">${schools.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div><div class="r"><label for="e-a">시작일</label><input id="e-a" type="date"></div><div class="r"><label for="e-b">종료일</label><input id="e-b" type="date"></div><div class="r"><label for="e-m">메모</label><input id="e-m" placeholder="예: 1학기 중간고사"></div></div><p class="foot">보통 시험 2~3주 전부터 시험 마지막 날까지로 잡아요.</p>`,
      { save: async v => { await api('examSave', { school: $('#e-s', v).value, start: $('#e-a', v).value, end: $('#e-b', v).value, memo: $('#e-m', v).value }); toast('추가했어요'); reloadAdm(); } });
  };
  el.onclick = async e => { const b = e.target.closest('[data-x]'); if (!b) return; if (!await ask('이 시험 기간을 지울까요?', '삭제', true)) return; try { await api('examDelete', { idx: b.dataset.x }); reloadAdm(); } catch (x) { toast(x.message); } };
}

async function aBoard(el) {
  el.innerHTML = '<div class="spin"></div>';
  let posts; try { posts = (await api('board')).posts; } catch (e) { el.innerHTML = `<div class="g"><div class="empty">${esc(e.message)}</div></div>`; return; }
  el.innerHTML = `<div class="hd">자료실<span class="sp"></span><button class="btn sm" id="add">+ 글쓰기</button></div>
    <div class="g">${posts.map(p => `<div class="r"><span class="l"><b>${esc(p.title)}</b><small>${esc(p.created)} · 첨부 ${p.files.length}</small></span><button class="btn sm sec" data-e="${esc(p.pid)}">수정</button><button class="btn sm danger" data-x="${esc(p.pid)}">삭제</button></div>`).join('') || '<div class="empty">글이 없어요.</div>'}</div>
    <p class="foot">로그인한 회원 모두가 볼 수 있어요. 첨부 파일은 선생님 구글 드라이브의 ‘샘이 깊은 국어 — 게시판 첨부’ 폴더에 저장돼요.</p>`;
  $('#add', el).onclick = () => postForm(null, () => aBoard(el));
  el.onclick = async e => {
    const ed = e.target.closest('[data-e]'); if (ed) { postForm(posts.find(p => p.pid == ed.dataset.e), () => aBoard(el)); return; }
    const b = e.target.closest('[data-x]'); if (!b) return; await postDel(posts.find(p => p.pid == b.dataset.x) || { pid: b.dataset.x }, () => aBoard(el));
  };
}

function aSettings(el) {
  const s = S.adm.settings;
  el.innerHTML = `<div class="hd">교습비</div>
    <div class="g"><div class="r"><label for="s-1">초등</label><input id="s-1" inputmode="numeric" value="${esc(s.rate_초)}"><span class="v">원/분</span></div>
    <div class="r"><label for="s-2">중등</label><input id="s-2" inputmode="numeric" value="${esc(s.rate_중)}"><span class="v">원/분</span></div>
    <div class="r"><label for="s-3">고등</label><input id="s-3" inputmode="numeric" value="${esc(s.rate_고)}"><span class="v">원/분</span></div>
    <div class="r"><label for="s-4">글쓰기 재료비</label><input id="s-4" inputmode="numeric" value="${esc(s.material)}"><span class="v">원/시간</span></div></div>
    <p class="foot">안양과천교육지원청 교습비 조정기준(2024. 9. 1.) 기준값이 들어 있어요. 기준이 바뀌면 여기만 고치면 돼요.</p>
    <div class="hd">운영</div>
    <div class="g"><div class="r"><label for="s-5">제안 시작</label><select id="s-5">${timeOpts(s.gridStart, '06:00', '23:00')}</select></div>
    <div class="r"><label for="s-6">제안 끝</label><select id="s-6">${timeOpts(s.gridEnd, '12:00', '24:00')}</select></div>
    <div class="r"><label for="s-7">운영 요일</label><input id="s-7" value="${esc(s.days)}"></div>
    <div class="r"><label for="s-8">글쓰기 오픈</label><input id="s-8" type="date" value="${esc(s.writingOpen)}"></div></div>
    <button class="btn" id="ssave" style="margin-top:14px">설정 저장</button>
    <div class="hd">관리자 비밀번호</div>
    <div class="g"><div class="r"><label>아이디</label><span class="v">${esc(S.adm.adminId)}</span></div>
    <div class="r"><label for="p-o">현재 비밀번호</label><input id="p-o" type="password" autocomplete="current-password"></div>
    <div class="r"><label for="p-n">새 비밀번호</label><input id="p-n" type="password" autocomplete="new-password" placeholder="6자 이상"></div>
    <div class="r"><label for="p-c">새 비밀번호 확인</label><input id="p-c" type="password" autocomplete="new-password"></div></div>
    <p class="err" id="perr" role="alert"></p><button class="btn sec" id="psave">비밀번호 변경</button>
    <div class="hd">등원 태블릿</div>
    <div class="g"><a class="r" href="kiosk.html"><span class="l">등원 화면 열기<small>태블릿에서 이 주소를 열고, 처음 한 번 관리자 로그인으로 등록해요.</small></span><span class="chev"></span></a></div>
    <div class="g" style="margin-top:24px"><button class="r" id="out"><span class="l" style="color:var(--red)">로그아웃</span></button></div>`;
  $('#ssave', el).onclick = async () => {
    try { await api('settingsSave', { rate_초: $('#s-1').value.trim(), rate_중: $('#s-2').value.trim(), rate_고: $('#s-3').value.trim(), material: $('#s-4').value.trim(), gridStart: $('#s-5').value, gridEnd: $('#s-6').value, days: $('#s-7').value.replace(/\s/g, ''), writingOpen: $('#s-8').value }); toast('저장했어요'); reloadAdm(); } catch (x) { toast(x.message); }
  };
  $('#psave', el).onclick = async () => {
    $('#perr').textContent = '';
    if ($('#p-n').value !== $('#p-c').value) { $('#perr').textContent = '새 비밀번호가 서로 달라요.'; return; }
    try { await api('adminPassword', { old: $('#p-o').value, pw: $('#p-n').value }); logoutLocal(); toast('바꿨어요. 새 비밀번호로 다시 로그인해 주세요'); location.hash = '#login'; } catch (x) { $('#perr').textContent = x.message; }
  };
  $('#out', el).onclick = async () => { try { await api('logout'); } catch (e) {} logoutLocal(); location.hash = '#home'; };
}

/* ── router ── */
async function route() {
  const my = ++SEQ;
  const h = location.hash.slice(1) || 'home', [r, sub] = h.split('/');
  $('#view').className = 'wrap'; $('#view').onclick = null;
  if (S.role === 'member' && !S.me) { const c = cache.get('c_home'); if (c) S.me = c.me; }
  if (my !== SEQ) return;
  chrome(r);
  window.scrollTo(0, 0);
  ({ home: vHome, progress: vProgress, login: vLogin, propose: vPropose, my: vMy, board: vBoard, admin: () => vAdmin(sub) }[r] || vHome)();
}
document.addEventListener('click', e => { if (e.target.closest('[data-goto-books]')) S.goBooks = true; });
addEventListener('hashchange', route);
route();
})();
