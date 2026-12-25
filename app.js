/* 샘이 깊은 국어 — 학생·시간표·제안·마이페이지·게시판·관리자 */
(() => {
const CFG = window.SAEM || { api: '' };
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const linkify = s => esc(s).replace(/(\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]|\bwww\.[^\s<]+[^\s<.,;:!?)\]'"])/g, u => `<a href="${/^www\./.test(u) ? 'https://' + u : u}" target="_blank" rel="noopener" style="text-decoration:underline;word-break:break-all">${u}</a>`);
const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
const TY = { n: '내신', e: 'EBS 선행', w: '수행평가 글쓰기', ne: '내신+EBS', s: '비문학 특강' };
const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const min = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
let SEQ = 0;
const S = { token: store.get('saem_t'), role: store.get('saem_r'), as: store.get('saem_as'), me: null, tt: null, adm: null, admTab: 'prep' };
/* 관리자가 '학생 화면으로 보기' 중이었으면 이어서 (새로고침해도 유지) */
try { const v = JSON.parse(store.get('saem_view') || 'null'); if (v && S.role === 'admin' && S.token) { S.view = v.id; S.viewName = v.name; S.role = 'member'; } } catch (e) {}


/* ── 내 교재 (curriculum.js) ──
   교습소 학년도는 1~12월. 학생 학년은 매년 1월 1일 서버에서 자동으로 올라갑니다. */
const CUR = window.SAEM_CUR;
function gradeKey(p) {
  let L = p.level, g = +p.grade;
  if (!L || !g) { const m = String(p.label || '').match(/(초|중|고)[^\d]*(\d)/); if (m) { L = L || m[1]; g = g || +m[2]; } }
  return L && g ? L + g : '';
}
/* 수업에 커리큘럼(과정)이 정해져 있으면 그걸로, 없으면 학생 학년으로 */
/* 학생이 속한 EBS 반: 지금 하는 반, 없으면 곧 시작할 반 (관리 화면용. 학생 화면은 서버가 profile.cls로 줘요) */
function admCls(p) {
  if (!S.adm || !p || !p.id) return null;
  const t = today(), L = S.adm.classes.filter(c => (c.type === 'e' || c.type === 'ne') && c.cur && (!c.to || c.to >= t) && String(c.members || '').split(',').map(x => x.trim()).includes(p.id));
  const c = L.find(c => !c.from || c.from <= t) || L.sort((a, b) => a.from < b.from ? -1 : 1)[0];
  return c ? { track: c.cur, book: c.book || '', from: c.from || '', title: c.title } : null;
}
const clsOf = p => (p && p.cls) || admCls(p);
const trackOf = p => (typeof trackOfP === 'function' ? trackOfP(p) : '') || (p && p.cls && p.cls.track) || (p && p.track) || '';
const curKey = p => trackOf(p) || gradeKey(p);
const relOf = m => (m && m.rel) || '형제';
/* 과정 + 달 → 그 구간 교재 */
function bookAt(track, month) {
  const Y = CUR && CUR.PLAN[track]; if (!Y) return null;
  const mo = +String(month).slice(5, 7), TM = termMonths(Y), q = TM.findIndex(t => mo >= t[0] && mo <= t[1]); if (q < 0) return null;
  const r = Y.find(r => qi(r[1]) === q); return r ? { id: r[0], w: r[1], q, track, months: tmLabel(TM[q]) } : null;
}
/* 수강 이력: 들은 교재(학생·관리자) + 과정을 바꿔서 건너뛴 교재(관리자만) */
function courseList(rows, withSkip) {
  if (!CUR) return { taken: [], skipped: [] };
  const BK = Object.fromEntries(CUR.B.map(b => [b.id, b])), T = {}, K = {};
  (rows || []).slice().sort((a, b) => a.month < b.month ? -1 : 1).forEach(x => {
    const bk = x.book ? { id: x.book, w: ((CUR.PLAN[x.track] || []).find(r => r[0] === x.book) || [])[1] || '' } : bookAt(x.track, x.month);
    if (!bk || !BK[bk.id]) return;
    const t = T[bk.id] = T[bk.id] || { b: BK[bk.id], w: bk.w, track: x.track, months: [], titles: [], hids: [] };
    t.months.push(x.month); if (x.title && !t.titles.includes(x.title)) t.titles.push(x.title); if (x.hid) t.hids.push(x.hid);
    if (withSkip && x.reg && x.reg !== x.track) { const rb = bookAt(x.reg, x.month); if (rb && BK[rb.id]) { const k = K[rb.id] = K[rb.id] || { b: BK[rb.id], w: rb.w, track: x.reg, months: [], instead: x.track }; k.months.push(x.month); } }
  });
  Object.keys(K).forEach(id => { if (T[id]) delete K[id]; });
  return { taken: Object.values(T), skipped: Object.values(K) };
}
const monthSpan = ms => { const a = ms[0], z = ms[ms.length - 1]; return a === z ? `${a.slice(0, 4)}.${+a.slice(5)}월` : `${a.slice(0, 4)}.${+a.slice(5)}~${a.slice(0, 4) === z.slice(0, 4) ? '' : z.slice(0, 4) + '.'}${+z.slice(5)}월`; };
const nextKey = k => ({ 초4: '초5', 초5: '초6', 초6: '중1', 중1: '중2', 중2: '중3', 중3: '고1', 고1: '고2', 고2: '고3' })[k];
const QN = ['①', '②', '③', '④'];
const qi = w => QN.indexOf(String(w).trim()[0]);
/* 산 교재 체크: 학생마다 서버에 저장 (관리 화면에서 '교재 미구매'로 모아 봐요) */
const boughtOf = p => { const v = p && p.bought; if (Array.isArray(v)) return v; try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const bought = { has: (id, p) => boughtOf(p || (S.me && S.me.profile)).includes(id) };
async function boughtToggle(id, on) {
  const r = await api('boughtSave', { book: id, on });
  S.me.profile.bought = r.bought;
  Object.keys(localStorage).filter(k => /^c_(home|me_)/.test(k)).forEach(k => store.set(k, null));
}
/* '샀어요' 버튼 (마이 › 교재, 이번 주 › 내신 어디서든): 그 자리에서 바로 바뀌어요 */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-bt]'); if (!b || b.disabled || !S.me) return;
  b.disabled = true; const id = b.dataset.bt, on = !bought.has(id);
  try {
    await boughtToggle(id, on);
    $$(`[data-bt="${CSS.escape(id)}"]`).forEach(x => { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.innerHTML = `<span class="bx">${on ? '✓' : ''}</span>${on ? '샀어요 · 다시 누르면 취소' : '샀으면 눌러서 체크하세요'}`; });
    toast(on ? '체크했어요' : '체크를 풀었어요');
    const r = (location.hash.slice(1) || 'home').split(/[/?]/)[0]; chrome(r);
    const T = toBuy(S.me.profile), c = $('#mytabs [data-mt="bk"] .cnt'); if (c) { if (T) c.textContent = T.soon.length; else c.remove(); }
  } catch (x) { toast(x.message); }
  b.disabled = false;
});
/* 예전에 이 기기에만 저장해 둔 체크는 한 번 서버로 옮겨요 */
async function boughtMigrate() {
  if (S.view || !S.me || S.role !== 'member') return;
  let old = []; try { old = JSON.parse(store.get('saem_bought') || '[]'); } catch (e) {}
  const add = old.filter(id => !boughtOf(S.me.profile).includes(id)); if (!add.length) { store.set('saem_bought', null); return; }
  try { const r = await api('boughtSave', { ids: add, on: true }); S.me.profile.bought = r.bought; store.set('saem_bought', null); } catch (e) {}
}
/* 학년별 구간(①②③④)의 [시작월, 끝월]. 기본은 12달을 똑같이 나누고, 행의 5번째 값이 있으면 그걸 씀 */
function termMonths(rows) {
  const n = Math.max(...rows.map(r => qi(r[1]))) + 1, span = 12 / n;
  const T = Array.from({ length: n }, (_, i) => [i * span + 1, (i + 1) * span]);
  rows.forEach(r => { if (r[4]) T[qi(r[1])] = r[4]; });
  return T;
}
const tmLabel = t => t[0] === t[1] ? `${t[0]}월` : `${t[0]}~${t[1]}월`;
/* ── 학생의 수업과 그 수업의 교재 ──
   지금 듣는 수업이 있으면 그것만, 없으면 곧 들을 수업(다음 학기 시간표·시작 전 수업)만 */
const nextQStart = () => { const d = new Date(), m = d.getMonth(), q = Math.floor(m / 3) + 1; return q > 3 ? `${d.getFullYear() + 1}-01-01` : `${d.getFullYear()}-${String(q * 3 + 1).padStart(2, '0')}-01`; };
function myClassList(p) {
  let L = p && p.classes;
  if (!L && S.adm && p && p.id) L = S.adm.classes.filter(c => String(c.members || '').split(',').map(x => x.trim()).includes(p.id) && (!c.to || c.to >= today()));
  L = L || [];
  const t = today(), now = L.filter(c => c.term !== 'next' && (!c.from || c.from <= t)), soon = L.filter(c => c.term === 'next' || (c.from && c.from > t));
  return { now, soon, use: now.length ? now : soon, upcoming: !now.length && soon.length > 0 };
}
/* 그 수업이 시작되는(또는 지금) 날짜 */
const classRef = c => c.from && c.from > today() ? c.from : c.term === 'next' ? ((S.tt && S.tt.nextInfo && S.tt.nextInfo.start) || (S.adm && S.adm.settings && S.adm.settings.nextStart) || nextQStart()) : today();
function classBooks(c, p) {
  if (!CUR || !c) return [];
  const BK = Object.fromEntries(CUR.B.map(b => [b.id, b]));
  if (c.type === 's') return c.book && BK[c.book] ? [{ b: BK[c.book], w: '', k: '특강', c }] : [];
  if (c.type !== 'e' && c.type !== 'ne') return [];
  const ref = classRef(c);
  let k = c.cur; if (!k) { k = gradeKey(p); if (+ref.slice(0, 4) > new Date().getFullYear()) k = nextKey(k) || k; }
  const Y = CUR.PLAN[k]; if (!Y) return [];
  let row = c.cur && c.book ? Y.find(r => r[0] === c.book) : null;
  if (!row) { const bk = bookAt(k, ref.slice(0, 7)); row = bk && Y.find(r => r[0] === bk.id); }
  if (!row) return [];
  const q = qi(row[1]), TM = termMonths(Y)[q];
  return Y.filter(r => r[0] === row[0] || (qi(r[1]) === q && String(r[1]).includes('함께') && !String(row[1]).includes('함께')))
    .filter(r => BK[r[0]]).map(r => ({ b: BK[r[0]], w: r[1], rg: r[2], parts: r[3], k, c, q, TM, ref }));
}
const trackOfP = p => { const M = myClassList(p), b = M.use.map(c => classBooks(c, p)[0]).find(x => x && x.k !== '특강'); return b ? b.k : ''; };
function bookPlan(p) {
  if (!CUR || !p) return null;
  const M = myClassList(p), L = M.use.flatMap(c => classBooks(c, p));
  return { M, L, upcoming: M.upcoming };
}
/* 교재 구매: 네이버 도서 가격비교(최저가)에서 책 이름으로 바로 검색 */
const buyUrl = b => 'https://search.shopping.naver.com/book/search?query=' + encodeURIComponent(b.n);
const covImg = b => `<img data-cov="${esc(b.id)}" alt="" style="width:34px;height:46px;object-fit:cover;border-radius:4px;flex:none;background:var(--fill)${window.SAEM_COV && window.SAEM_COV[b.id] ? '' : ';visibility:hidden'}"${window.SAEM_COV && window.SAEM_COV[b.id] ? ` src="${window.SAEM_COV[b.id]}"` : ''}>`;
addEventListener('saem-cov', () => $$('img[data-cov]').forEach(i => { const s = window.SAEM_COV[i.dataset.cov]; if (s) { i.src = s; i.style.visibility = ''; } }));
function toBuy(p) {
  const P = bookPlan(p); if (!P || !P.L.length) return null;
  const seen = new Set(), soon = P.L.filter(r => r.b.u && !bought.has(r.b.id, p) && !seen.has(r.b.id) && seen.add(r.b.id));
  return soon.length ? { now: [], soon, P } : null;
}
function myBooks(p) {
  const P = bookPlan(p); if (!P) return '';
  const tab = { 초: 'e', 중: 'm', 고: 'h' }[(gradeKey(p) || '?')[0]] || 'm';
  const head = `<h2 class="hd" id="mybooks">내 교재<span class="sp"></span><a class="btn sm sec" href="books.html#grade-${tab}">전체 커리큘럼</a></h2>`;
  if (!P.M.use.length) return head + '<div class="g"><div class="empty">수업이 정해지면 그 수업의 교재를 여기에서 알려 드려요.</div></div>';
  const seen = new Set();
  const h = P.M.use.map(c => {
    const bs = classBooks(c, p).filter(r => !seen.has(r.b.id) && seen.add(r.b.id)); if (!bs.length) return '';
    const when = P.upcoming ? (c.from && c.from > today() ? `${+c.from.slice(5, 7)}월 ${+c.from.slice(8)}일부터` : '다음 학기부터') : '지금 수업 교재';
    return `<p class="cap">${P.upcoming ? '곧 들을 수업' : '지금 듣는 수업'} · ${esc(c.title)} <span style="font-weight:500">${esc(c.day)} ${esc(c.start)}</span></p><div class="g">${bs.map(r => {
      const b = r.b, url = b.u ? buyUrl(b) : '', has = bought.has(b.id, p);
      return `<div class="r" style="gap:12px;align-items:flex-start">${covImg(b)}<span class="l"><b>${r.w ? esc(String(r.w)[0]) + ' ' : ''}${esc(b.n)}</b><small>${esc(r.k === '특강' ? '특강 교재' : r.k + ' 과정')}${r.rg ? ' · ' + esc(r.rg) : b.d ? ' · ' + esc(b.d) : ''}${b.st && !b.u ? ' · ' + esc(b.st) : ''}</small>
        <span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px"><span class="pill hold">${when}</span>${url ? `<a href="${url}" target="_blank" rel="noopener" class="lnk" style="font-size:13px;margin-left:auto">네이버 최저가 ›</a>` : ''}</span>${url ? `<button class="buybtn${has ? ' on' : ''}" data-bt="${esc(b.id)}" aria-pressed="${has}"><span class="bx">${has ? '✓' : ''}</span>${has ? '샀어요 · 다시 누르면 취소' : '샀으면 눌러서 체크하세요'}</button>` : ''}<span></span></span></div>`;
    }).join('')}</div>`;
  }).join('');
  return head + (h || '<div class="g"><div class="empty">지금 수업에는 따로 살 교재가 없어요.</div></div>') + `<p class="foot">${P.upcoming ? '다음 학기에 들을 수업의 교재예요. 수업이 시작되면 그 수업 교재로 바뀌어요.' : '지금 듣는 수업마다 쓰는 교재예요.'} 산 책은 노란 버튼을 눌러 체크하면 알림이 사라져요. 1년 전체 교재는 ‘전체 커리큘럼’에서 볼 수 있어요.</p>`;
}
/* 홈: 시험 4주 전부터 '시험 D-○ · 범위 보기' */
function nsNote(me) {
  const ns = me && me.naesin; if (!ns || !ns.exams || !ns.exams.length) return '';
  const x = ns.exams[0], d = x.exam ? dday(x.exam) : null;
  return `<a class="buynote ns" href="#progress" data-goto-ns><span class="bn-h">📝 ${esc(x.title)} ${d != null ? (d > 0 ? 'D-' + d : d === 0 ? 'D-DAY' : '시험 중') : ''}</span><span>${x.range ? '시험 범위와 교재를 확인하세요.' : '시험 범위는 선생님이 곧 올려 드려요.'}</span><span class="bn-go">범위·교재 보기 ›</span></a>`;
}
document.addEventListener('click', e => { if (e.target.closest('[data-goto-ns]')) S.pmode = 'n'; });
function buyNote(p) {
  const T = toBuy(p); if (!T) return '';
  const sn = r => `<b>${r.w ? esc(String(r.w)[0]) + ' ' : ''}${esc(r.b.n)}</b>`;
  return `<a class="buynote bkn" href="#my" data-goto-books>
    <span class="bn-h"><span class="bn-ic">📚</span> 교재 준비하셨나요? <span class="bn-n">${T.soon.length}권</span></span>
    <span>${T.P.upcoming ? '곧 들을 수업에서 쓸 책' : '지금 수업에서 쓰는 책'} ${T.soon.map(sn).join(', ')}</span>
    <span class="bn-go">눌러서 교재 확인하기 ›</span></a>`;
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
const DEF_REST = { 2027: ['2027-02-08', '2027-08-02', '2027-09-13', '2027-12-27'] };
/* 중·고 학교 시험 대비 주간(대표값): 시험 주 포함 3주씩, 1년 12주. 이 주는 4시간 중 2시간이 내신이라 EBS 진도를 절반만 */
const DEF_EXAM = { 2027: ['2027-04-12', '2027-04-19', '2027-04-26', '2027-06-21', '2027-06-28', '2027-07-05', '2027-10-11', '2027-10-18', '2027-10-25', '2027-11-22', '2027-11-29', '2027-12-06'] };
const EXAM_NAME = d => { const m = +d.slice(5, 7); return m <= 5 ? '1학기 중간' : m <= 7 ? '1학기 기말' : m <= 10 ? '2학기 중간' : '2학기 기말'; };
const REST_NAME = { '2027-02-08': '설 연휴', '2027-09-13': '추석 연휴' };
function planCfg(Y) { const p = S.tt && S.tt.plans && S.tt.plans[Y]; return { rest: p ? p.rest || [] : (DEF_REST[Y] || []).slice(), ov: p ? p.ov || {} : {}, exam: p && p.exam ? p.exam : (DEF_EXAM[Y] || []).slice() }; }
const restName = (d, Y) => REST_NAME[d] || (+d.slice(5, 7) >= 6 && +d.slice(5, 7) <= 8 ? '여름 휴가' : +d.slice(5, 7) <= 2 || +d.slice(5, 7) === 12 ? '겨울 휴가' : '휴가');
/* 한 수업의 주차별 진도: 그 교재를 수업 구간(학기)의 주에 고르게 (쉬는 주 빼고, 시험 주는 절반, 마지막 주 복습) */
const CPLAN = {};
function classPlan(c, p) {
  const bs = classBooks(c, p); if (!bs.length || bs[0].k === '특강') return null;
  const key = c.cid + '|' + bs[0].b.id + '|' + (p && p.id); if (CPLAN[key]) return CPLAN[key];
  const m = bs[0], Y = +m.ref.slice(0, 4), YP = yearPlan(Y), W = YP.W, rest = new Set(YP.cfg.rest), exam = new Set(YP.cfg.exam || []), sec = /^[중고]/.test(m.k);
  /* 수업 구간 = 그 수업이 열리는(또는 지금) 달이 속한 학기. 교재가 정규 순서와 달라도(예: 1월에 ② 문법) 그 학기에 진도를 나눠요 */
  const TMs = termMonths(CUR.PLAN[m.k]), rm = +m.ref.slice(5, 7), win = TMs.find(t => rm >= t[0] && rm <= t[1]) || m.TM;
  const [a, z] = win, out = W.map(() => null);
  const inWin = d => d.getMonth() + 1 >= a && d.getMonth() + 1 <= z && (!c.from || ds(d) >= ds(mon(pd(c.from)))) && (!c.to || ds(d) <= c.to);
  W.forEach((d, i) => { if (inWin(d) && rest.has(ds(d))) out[i] = { rest: restName(ds(d), Y) }; });
  const tw = W.map((d, w) => ({ d, w, ex: sec && exam.has(ds(d)) })).filter(x => inWin(x.d) && !rest.has(ds(x.d)));
  const U = unitsOf(m.b, m.parts), extra = bs.slice(1).map(x => x.b);
  const wt = tw.map((x, j) => j === tw.length - 1 && tw.length > 1 ? 0 : x.ex ? .5 : 1), tot = wt.reduce((s, v) => s + v, 0) || 1;
  let cum = 0;
  tw.forEach(({ w: wi, ex }, j) => {
    const review = j === tw.length - 1 && tw.length > 1, A = Math.round(cum / tot * U.length); cum += wt[j]; const Z = Math.round(cum / tot * U.length);
    let units = []; if (U.length && !review) { units = U.slice(A, Z); if (!units.length) units = [{ t: U[Math.min(A, U.length - 1)].t + ' (이어서 · 연습)', p: '' }]; }
    out[wi] = { b: m.b, w: m.w, rg: m.rg, extra, units, review, exam: ex ? EXAM_NAME(ds(W[wi])) : '', j: j + 1, of: tw.length, months: tmLabel(win), k: m.k, c };
  });
  out.forEach((x, i) => { if (x && !x.rest) { let nx = out[i + 1]; if (nx && nx.rest) nx = out[i + 2]; x.next = nx ? (nx.review ? [{ t: '복습 · 단원 평가' }] : nx.units && nx.units.length ? nx.units : null) : null; } });
  return (CPLAN[key] = out);
}
function yearPlan(Y, cfg) {
  if (!CUR) return null;
  cfg = cfg || planCfg(Y);
  const rest = new Set(cfg.rest), exam = new Set(cfg.exam || []);
  const BK = Object.fromEntries(CUR.B.map(b => [b.id, b])), W = weeksOf(Y), plan = {};
  Object.entries(CUR.PLAN).forEach(([k, rows]) => {
    const TM = termMonths(rows), n = TM.length, sec = /^[중고]/.test(k);
    const terms = TM.map(([a, z]) => W.map((d, w) => ({ d, w, ex: sec && exam.has(ds(d)) })).filter(x => x.d.getMonth() + 1 >= a && x.d.getMonth() + 1 <= z && !rest.has(ds(x.d))));
    plan[k] = W.map((d, w) => rest.has(ds(d)) ? { rest: restName(ds(d), Y) } : null);
    terms.forEach((tw, i) => {
      const rs = rows.filter(r => qi(r[1]) === i); if (!rs.length) return;
      const [id, w, rg, parts] = rs[0], b = BK[id], U = unitsOf(b, parts), extra = rs.slice(1).map(r => BK[r[0]]);
      /* 마지막 주는 복습. 시험 대비 주는 무게 0.5 → 그 주는 진도 절반, 남은 건 다른 주에 고르게 */
      const wt = tw.map((x, j) => j === tw.length - 1 && tw.length > 1 ? 0 : x.ex ? .5 : 1), tot = wt.reduce((a, v) => a + v, 0) || 1;
      let cum = 0;
      tw.forEach(({ w: wi, ex }, j) => {
        let units, review = j === tw.length - 1 && tw.length > 1;
        const a = Math.round(cum / tot * U.length); cum += wt[j]; const z = Math.round(cum / tot * U.length);
        if (!U.length) units = [];
        else if (review) units = [];
        else { units = U.slice(a, z); if (!units.length) units = [{ t: U[Math.min(a, U.length - 1)].t + ' (이어서 · 연습)', p: '' }]; }
        plan[k][wi] = { b, w, rg, extra, units, review, exam: ex ? EXAM_NAME(ds(W[wi])) : '', j: j + 1, of: tw.length, months: tmLabel(TM[i]), nextUnits: null };
      });
    });
    Object.entries((cfg.ov || {})[k] || {}).forEach(([w, v]) => { if (plan[k][+w]) plan[k][+w].ov = v; });
    plan[k].forEach((x, i) => { if (x && !x.rest) { let nx = plan[k][i + 1]; if (nx && nx.rest) nx = plan[k][i + 2]; x.next = nx ? (nx.review ? [{ t: '복습 · 단원 평가' }] : nx.units.length ? nx.units : null) : null; x.nextB = nx && nx.b !== x.b ? nx.b : null; } });
  });
  return { W, plan, cfg };
}
const PY = 2027;   // 진도표 학년도
const fmtD = d => `${d.getMonth() + 1}월 ${d.getDate()}일`;
/* 비문학 특강: 시간표의 ‘비문학 특강’ 수업 시작일부터 요일마다 1회차 */
const mon = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
const ds = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const DIX = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
function spGroups(tt) {
  if (!CUR || !tt) return [];
  const BK = Object.fromEntries(CUR.B.map(b => [b.id, b])), G = {};
  const restSet = new Set(Object.keys(tt.plans || {}).flatMap(y => (tt.plans[y].rest || [])).concat(Object.keys(DEF_REST).filter(y => !(tt.plans || {})[y]).flatMap(y => DEF_REST[y])));
  const cx = {}; (tt.cancels || []).forEach(x => { (cx[x.cid] = cx[x.cid] || {})[x.date] = x.memo || '휴강'; });
  tt.classes.filter(c => c.type === 's' && c.from).forEach(c => { const k = c.title + '|' + (c.book || ''); (G[k] = G[k] || []).push(c); });
  return Object.values(G).map(cs => {
    const b = BK[cs[0].book] || null, U = b ? unitsOf(b) : [], hrs = (min(cs[0].end) - min(cs[0].start)) / 60;
    const per = b ? Math.max(1, Math.round((b.sp || 2) * hrs / 2)) : 1, total = b ? Math.ceil(U.length / per) : Infinity;
    const all = [], skip = [];
    cs.forEach(c => { const d = pd(c.from), end = c.to ? pd(c.to) : null; while (d.getDay() !== DIX[c.day]) d.setDate(d.getDate() + 1); for (let i = 0; i < 120 && (!end || d <= end) && (end || i < 60); i++) { all.push({ d: new Date(d), c }); d.setDate(d.getDate() + 7); } });
    all.sort((a, b) => a.d - b.d);
    const ss = [];
    for (const x of all) {
      if (ss.length >= total) break;
      const why = restSet.has(ds(mon(x.d))) ? '쉬는 주' : cx[x.c.cid] && cx[x.c.cid][ds(x.d)];
      if (why) { skip.push({ ...x, why }); continue; }
      const i = ss.length; ss.push({ ...x, n: i + 1, units: b ? U.slice(i * per, (i + 1) * per) : [] });
    }
    const tot = b ? total : ss.length;
    return { title: cs[0].title, b, cs, ss, skip, total: tot, mine: cs.some(c => c.mine), sp: b ? CUR.SP.find(s => s.ids.includes(b.id)) : null, period: !b };
  });
}
async function vProgress() {
  if (!CUR) return fail(new Error('커리큘럼 파일(curriculum.js)을 불러오지 못했어요.'));
  if (S.role === 'member' && !S.me) { try { const d = await api('home'); cache.set('c_home', d); S.tt = d.tt; S.me = d.me; chrome('progress'); } catch (e) {} }
  if (!S.tt) { try { if (S.role === 'admin') { S.adm = await api('adminData'); S.tt = S.adm.tt; } else if (S.role !== 'member') S.tt = await api('public'); } catch (e) {} }
  const P = yearPlan(PY), W = P.W, now = new Date();
  let wi = S.pw != null ? S.pw : (() => { if (now < W[0]) return 0; let i = W.findIndex((d, j) => now >= d && (!W[j + 1] || now < W[j + 1])); return i < 0 ? W.length - 1 : i; })();
  let so = S.pso || 0;                                   // 특강: 이번 주로부터 몇 주
  const kOf = p => { if (trackOf(p)) return trackOf(p); const k = gradeKey(p); return now.getFullYear() < PY ? nextKey(k) || k : k; };
  const MK = {};                                          // 학년 칸 → 우리 아이 이름들 (형제면 여러 칸)
  const CC = [];                                          // 우리 아이가 듣는 EBS 수업마다 카드
  if (S.role === 'member' && S.me) (fam().length ? fam() : [S.me.profile]).forEach(p => {
    const M = myClassList(p.id === S.me.profile.id ? S.me.profile : p), ebs = M.use.filter(c => c.type === 'e' || c.type === 'ne');
    if (ebs.length) ebs.forEach(c => CC.push({ c, p })); else { const k = kOf(p); (MK[k] = MK[k] || []).push(p.name); }
  });
  const mine = Object.keys(MK).find(k => P.plan[k]) || '';
  const myName = S.role === 'member' && S.me ? S.me.profile.name : '';
  let lv = S.pl || '전체', mode = S.pmode || 'e';
  const keys = Object.keys(CUR.PLAN), col = { 초: 'var(--amber)', 중: 'var(--green)', 고: 'var(--tint)' };
  const ribbon = names => { const n = names && names.length ? names.join(' · ') : myName; return `<div class="mine-rb">★ 우리 아이${n ? ' · ' + esc(n) : ''}</div>`; };
  const card = (k, X, NM) => {
    const x = X !== undefined ? X : P.plan[k][wi], me = X !== undefined || !!MK[k], names = NM || MK[k];
    if (!x) return '';
    if (x.rest) return `<div class="g pc rest${me ? ' mine' : ''}" style="--lc:${col[k[0]]}">${me ? ribbon(names) : ''}<div class="pch"><span class="l"><span class="pgk">${esc(k)}</span><b>쉬는 주 · ${esc(x.rest)}</b><small>이번 주는 수업이 없어요</small></span></div></div>`;
    const bar = Math.round(x.j / x.of * 100);
    const body = x.review ? '<li>복습 · 단원 평가</li>' : x.units.length ? x.units.map(u => `<li>${esc(u.t)}</li>`).join('') : `<li style="color:var(--mut)">${esc(x.b.st || '교재 출간 후')} — 출간되면 주차별 진도를 올려요.</li>`;
    return `<div class="g pc${me ? ' mine' : ''}" style="--lc:${col[k[0]] || 'var(--tint)'}">${me ? ribbon(names) : ''}
      <div class="pch">${covImg(x.b)}<span class="l"><span class="pgk">${esc(k)}</span><b>${esc(x.w)} ${esc(x.b.n)}</b><small>${esc(x.months)} · ${x.j}/${x.of}주${x.extra.length ? ' · ' + esc(x.extra.map(e => e.sn).join(', ')) + ' 함께' : ''}</small></span></div>
      <div class="pbar"><i style="width:${bar}%"></i></div>
      ${x.exam ? `<p class="pov exb">📝 ${esc(x.exam)} 대비 주간 · 4시간 중 2시간은 학교별 내신, EBS는 절반만</p>` : ''}${x.ov ? `<p class="pov">📌 ${esc(x.ov)}</p>` : ''}<ul class="pu">${body}</ul>
      ${x.next ? `<p class="pn">다음 주 · ${x.nextB ? '<b>' + esc(x.nextB.sn) + '</b> 시작 · ' : ''}${esc(x.next.slice(0, 3).map(u => u.t).join(', '))}${x.next.length > 3 ? ' 외' : ''}</p>` : ''}
    </div>`;
  };
  const spCard = (g, a, z) => {
    const inW = g.ss.filter(s => s.d >= a && s.d <= z), first = g.ss[0], last = g.ss[g.ss.length - 1];
    const done = g.ss.filter(s => s.d <= z).length, bar = Math.round(done / g.total * 100);
    const when = g.cs.map(c => `${c.day} ${c.start}`).join(' · ');
    let body;
    const sk = g.skip.filter(s => s.d >= a && s.d <= z).map(s => `<li style="color:var(--mut)">${s.d.getMonth() + 1}/${s.d.getDate()}(${s.c.day}) ${esc(s.why)} · 진도는 다음 수업으로</li>`).join('');
    if (!g.ss.length) body = '<li style="color:var(--mut)">일정이 없어요.</li>';
    else if (inW.length) body = inW.map(s => `<li><b>${s.n}회차</b> <small>${s.d.getMonth() + 1}/${s.d.getDate()}(${s.c.day})</small>${s.units.length ? '<br>' + esc(s.units.map(u => u.t).join(', ')) : ''}</li>`).join('') + sk;
    else if (sk) body = sk;
    else if (z < first.d) body = `<li style="color:var(--mut)">${fmtD(first.d)}(${first.c.day}) 시작 예정 · 모두 ${g.total}회</li>`;
    else if (a > last.d) body = `<li style="color:var(--mut)">${fmtD(last.d)}에 마쳤어요 · 모두 ${g.total}회</li>`;
    else body = '<li style="color:var(--mut)">이번 주에는 수업이 없어요.</li>';
    const nx = g.ss.find(s => s.d > z);
    return `<div class="g pc${g.mine ? ' mine' : ''}" style="--lc:var(--red)">${g.mine ? ribbon([...new Set(g.cs.flatMap(c => c.kids || []))]) : ''}
      <div class="pch">${g.b ? covImg(g.b) : ''}<span class="l"><span class="pgk">${esc(g.sp ? g.sp.n : g.period ? '기간 특강' : '비문학 특강')}</span><b>${esc(g.title)}</b><small>${g.b ? esc(g.b.n) + ' · ' : ''}${esc(when)}${g.period && g.cs[0].to ? ' · ~' + esc(g.cs[0].to.slice(5).replace('-', '/')) : ''}</small></span></div>
      <div class="pbar"><i style="width:${bar}%"></i></div><p class="pn" style="margin:-4px 0 8px">${done}/${g.total}회차</p>
      <ul class="pu">${body}</ul>
      ${nx && inW.length ? `<p class="pn">다음 · ${nx.n}회차 ${nx.d.getMonth() + 1}/${nx.d.getDate()}${nx.units.length ? ' · ' + esc(nx.units.map(u => u.t).slice(0, 3).join(', ')) : ''}</p>` : ''}
    </div>`;
  };
  const nsX = S.role === 'member' && S.me && S.me.naesin && S.me.naesin.exams && S.me.naesin.exams[0], nsD = nsX && nsX.exam ? (dday(nsX.exam) > 0 ? 'D-' + dday(nsX.exam) : 'D-DAY') : nsX ? '시험' : '';
  const draw = () => {
    const seg = `<div class="pmode" role="tablist">${[['e', 'EBS 선행'], ['s', '비문학 특강'], ['n', '내신']].map(([k, l]) => `<button role="tab" data-m="${k}" aria-selected="${mode === k}">${l}${k === 'n' && nsD ? ` <small class="dd">${nsD}</small>` : ''}</button>`).join('')}</div>`;
    let nav = '', body = '';
    if (mode === 'e') {
      const d = W[wi], e = new Date(d); e.setDate(e.getDate() + 6);
      const ks = keys.filter(k => lv === '전체' || k[0] === lv);
      const mks = Object.keys(MK).filter(k => P.plan[k]), ccs = CC.map(({ c, p }) => { const X = classPlan(c, p); if (!X) return ''; const k0 = (X.find(x => x && x.k) || {}).k || ''; return card(`${k0} · ${c.title}`, X[wi] || null, [p.name]); }).filter(Boolean), mineCard = ccs.join('') + mks.map(k => card(k)).join('');
      nav = `${now < W[0] ? `<div class="notice" style="margin-top:12px">${PY}년 수업은 ${fmtD(W[0])}(월)에 시작해요. 첫 주 진도를 미리 보여드려요.</div>` : ''}
      <div class="wk"><button class="btn sm sec" data-w="-1" aria-label="이전 주" ${wi ? '' : 'disabled'}>‹</button><span><b>${wi + 1}주차</b><small>${fmtD(d)}(월) ~ ${fmtD(e)}(일)</small></span><button class="btn sm sec" data-w="1" aria-label="다음 주" ${wi < W.length - 1 ? '' : 'disabled'}>›</button></div>`;
      body = `${mineCard ? `<div class="pcs${mks.length + ccs.length > 1 ? '' : ' one'}">${mineCard}</div>` : ''}
      <div class="chips" id="pchips" style="margin-top:${mineCard ? 18 : 0}px">${['전체', '초', '중', '고'].map(v => `<button class="chip" data-l="${v}" aria-pressed="${lv === v}">${v === '전체' ? '전체' : v + '등'}</button>`).join('')}</div>
      <div class="pcs">${ks.filter(k => !MK[k]).map(k => card(k)).join('')}</div>
      <p class="foot">학교 시험 기간 6주 동안은 4시간 중 2시간을 학교별 내신으로 진행해요. 진도는 그만큼 조정될 수 있어요. 각 구간 마지막 주는 복습과 단원 평가예요.</p>`;
    } else if (mode === 's') {
      const a = mon(now); a.setDate(a.getDate() + so * 7); const z = new Date(a); z.setDate(z.getDate() + 6); z.setHours(23, 59);
      const gs = spGroups(S.tt).sort((x, y) => y.mine - x.mine);
      nav = `<div class="wk"><button class="btn sm sec" data-s="-1" aria-label="이전 주">‹</button><span><b>${so === 0 ? '이번 주' : so > 0 ? so + '주 뒤' : -so + '주 전'}</b><small>${fmtD(a)}(월) ~ ${fmtD(z)}(일)</small></span><button class="btn sm sec" data-s="1" aria-label="다음 주">›</button></div>`;
      body = gs.length ? `<div class="pcs">${gs.map(g => spCard(g, a, z)).join('')}</div>` : `<div class="g"><div class="empty">지금 열린 비문학 특강이 없어요.<br><small>특강이 시작되면 회차별 진도가 여기에 올라와요.</small></div></div>`;
      body += `<p class="foot">특강은 반마다 시작일부터 수업 요일마다 1회차씩 나가요. 교재 한 권을 끝까지 다룹니다. 휴강하면 회차가 한 주씩 밀릴 수 있어요.</p>`;
    } else {
      const ns = S.role === 'member' && S.me && S.me.naesin, cards = ns ? naesinCards(S.me.profile, ns, true) : '';
      body = cards ? `<div class="pcs one" style="margin-top:12px">${cards}</div><p class="foot">시험 4주 전부터 우리 학교·학년의 시험 범위와 교재가 여기에 보여요. 산 교재는 노란 버튼으로 체크해 두세요.</p>`
        : `<div class="g pc" style="--lc:var(--tint);margin-top:12px"><div class="pch"><span class="l"><span class="pgk">내신</span><b>시험 4주 전에 열려요</b><small>${S.role === 'member' ? '우리 학교 시험이 4주 앞으로 다가오면' : '로그인하면 우리 학교 시험을 볼 수 있어요'}</small></span></div>
        <ul class="pu" style="margin-top:10px"><li>학교·학년별 시험 범위</li><li>시험 날짜와 D-day</li><li>교과서·자습서·평가문제집 안내</li></ul></div>`;
    }
    $('#view').innerHTML = `<h1 class="lt">이번 주에는<br>무엇을 배우나요?</h1>
      <p class="sub">${PY} 수업 진행 현황 · 주 4시간 기준</p>${S.role === 'member' || S.role === 'admin' ? `<div style="display:flex;justify-content:flex-end;margin-top:6px"><a class="btn sm sec" href="#plan">연간 계획표 ›</a></div>` : ''}${seg}${nav}${body}`;
    $$('[data-m]').forEach(b => b.onclick = () => { mode = S.pmode = b.dataset.m; draw(); });
    $$('[data-w]').forEach(b => b.onclick = () => { wi = S.pw = Math.max(0, Math.min(W.length - 1, wi + +b.dataset.w)); draw(); });
    $$('[data-s]').forEach(b => b.onclick = () => { so = S.pso = so + +b.dataset.s; draw(); });
    $$('#pchips [data-l]').forEach(b => b.onclick = () => { lv = S.pl = b.dataset.l; draw(); });
  };
  draw();
}


/* ── 연간 계획표: 학생 보기 · 관리자 수정 (쉬는 주, 주차 메모) ── */
async function vPlan() {
  if (S.role !== 'member' && S.role !== 'admin') { location.hash = '#login'; return; }
  if (!CUR) return fail(new Error('커리큘럼 파일(curriculum.js)을 불러오지 못했어요.'));
  loading();
  try {
    if (S.role === 'admin' && !S.adm) { S.adm = await api('adminData'); }
    if (S.role === 'admin') S.tt = S.adm.tt;
    if (S.role === 'member' && (!S.me || !S.tt)) { const d = await api('home'); cache.set('c_home', d); S.tt = d.tt; S.me = d.me; chrome('plan'); }
  } catch (e) { return fail(e); }
  const adm = S.role === 'admin', Y = PY, now = new Date();
  let cfg = JSON.parse(JSON.stringify(planCfg(Y))), dirty = false;
  const mineK = S.role === 'member' ? (() => { if (trackOf(S.me.profile)) return trackOf(S.me.profile); const k = gradeKey(S.me.profile); return now.getFullYear() < Y ? nextKey(k) || k : k; })() : '';
  let k = S.planK || (CUR.PLAN[mineK] ? mineK : '중1');
  const keys = Object.keys(CUR.PLAN);
  const draw = () => {
    const P = yearPlan(Y, cfg), rows = P.plan[k], W = P.W;
    let lastB = null, h = '';
    W.forEach((d, i) => {
      const x = rows[i], e = new Date(d); e.setDate(e.getDate() + 6);
      if (x && !x.rest && x.b !== lastB) { lastB = x.b; h += `<p class="cap" style="margin-top:18px">${esc(x.w)} ${esc(x.months)} · ${esc(x.b.n)}</p>`; }
      const cur = now >= d && now <= e;
      const txt = !x ? '<small>—</small>' : x.rest ? `<b style="color:var(--red)">쉬는 주</b> <small>${esc(x.rest)}</small>` : x.review ? '복습 · 단원 평가' : x.units.length ? esc(x.units.map(u => u.t).join(', ')) : `<small>${esc(x.b.st || '')} — 출간 후 진도</small>`;
      h += `<div class="plr${x && x.rest ? ' rest' : ''}${cur ? ' now' : ''}${x && x.exam ? ' ex' : ''}"><span class="plw"><b>${i + 1}주</b><small>${d.getMonth() + 1}/${d.getDate()}~${e.getMonth() + 1}/${e.getDate()}</small></span>
        <span class="plt">${x && x.exam ? `<span class="exb" title="${esc(x.exam)} 대비 · 진도 절반">📝 ${esc(x.exam.replace('학기 ', '·'))} · 절반</span>` : ''}${txt}${x && x.ov ? `<span class="pov">📌 ${esc(x.ov)}</span>` : ''}</span>
        ${adm ? `<span class="pla"><button class="btn sm ${x && x.rest ? '' : 'sec'}" data-rest="${ds(d)}">${x && x.rest ? '수업' : '쉼'}</button>${/^[중고]/.test(k) && x && !x.rest ? `<button class="btn sm ${x.exam ? '' : 'sec'}" data-exam="${ds(d)}">${x.exam ? '시험 ✓' : '시험'}</button>` : ''}${x && !x.rest ? `<button class="btn sm sec" data-ov="${i}">메모</button>` : ''}</span>` : ''}</div>`;
    });
    const exTxt = (cfg.exam || []).length;
    const restTxt = cfg.rest.slice().sort().map(r => `${+r.slice(5, 7)}/${+r.slice(8)} ${restName(r, Y)}`).join(' · ') || '없음';
    $('#view').innerHTML = `<h1 class="lt">${Y} 연간 계획표</h1><p class="sub">${adm ? '쉬는 주와 주차 메모를 바꾸면 진도가 다시 나뉘어요. 모든 반에 똑같이 적용돼요.' : '1년 동안 어떤 교재를 어떤 순서로 배우는지 볼 수 있어요.'}</p>
      <div class="notice" style="margin-top:10px">쉬는 주 ${cfg.rest.length}주 · ${esc(restTxt)}</div>
      <div class="notice exn" style="margin-top:8px">📝 중·고 시험 대비 ${exTxt}주 — 이 주는 4시간 중 2시간이 학교별 내신이라 EBS 진도를 절반만 나가고, 나머지 주에 나눠 담았어요.${adm ? ' 주마다 ‘시험’ 버튼으로 바꿀 수 있어요.' : ''}</div>
      ${adm ? `<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn sm sec" id="pl-reset">기본값으로</button><button class="btn sm" id="pl-save" ${dirty ? '' : 'disabled'}>저장</button></div>` : ''}
      <div class="chips" id="pk" style="margin-top:12px">${keys.map(v => `<button class="chip" data-k="${v}" aria-pressed="${v === k}">${v}${v === mineK ? ' ★' : ''}</button>`).join('')}</div>
      <div class="g plan">${h}</div>
      <p class="foot">시험 대비 주간은 대표 날짜예요(학교마다 1~2주 다를 수 있어요). 대체공휴일에는 정상 수업해요.</p>`;
    $$('#pk [data-k]').forEach(b => b.onclick = () => { k = S.planK = b.dataset.k; draw(); });
    if (!adm) return;
    $$('[data-exam]').forEach(b => b.onclick = () => { const r = b.dataset.exam, L = cfg.exam || []; cfg.exam = L.includes(r) ? L.filter(x => x !== r) : [...L, r]; dirty = true; draw(); });
    $$('[data-rest]').forEach(b => b.onclick = () => { const r = b.dataset.rest; cfg.rest = cfg.rest.includes(r) ? cfg.rest.filter(x => x !== r) : [...cfg.rest, r]; dirty = true; draw(); });
    $$('[data-ov]').forEach(b => b.onclick = () => {
      const w = b.dataset.ov, cur = ((cfg.ov || {})[k] || {})[w] || '';
      sheet(`${k} · ${+w + 1}주 메모`, `<div class="g"><div class="r col"><label for="ov-t">이 주에 보여줄 메모</label><textarea id="ov-t" placeholder="예: 모의고사 대비 · 진도 대신 기출 풀이">${esc(cur)}</textarea></div></div><p class="foot">비워 두고 저장하면 메모가 지워져요. 진도는 그대로 나가고, 메모가 진도 위에 함께 보여요.</p>`,
        { save: async v => { const val = $('#ov-t', v).value.trim(); cfg.ov = cfg.ov || {}; cfg.ov[k] = cfg.ov[k] || {}; if (val) cfg.ov[k][w] = val; else delete cfg.ov[k][w]; dirty = true; draw(); } });
    });
    $('#pl-reset').onclick = () => { cfg = { rest: (DEF_REST[Y] || []).slice(), ov: cfg.ov, exam: (DEF_EXAM[Y] || []).slice() }; dirty = true; draw(); };
    $('#pl-save').onclick = async e => {
      e.target.disabled = true;
      try { await api('planSave', { year: Y, rest: cfg.rest, ov: cfg.ov, exam: cfg.exam }); S.tt.plans = S.tt.plans || {}; S.tt.plans[Y] = JSON.parse(JSON.stringify(cfg)); if (S.adm) cache.set('c_adm', S.adm); dirty = false; toast('저장했어요'); draw(); }
      catch (x) { toast(x.message); e.target.disabled = false; }
    };
  };
  draw();
}


/* ── 프로필 사진 ── */
const avatar = (p, size = 64) => p && p.photo ? `<img class="av" src="${p.photo}" alt="" style="width:${size}px;height:${size}px">`
  : `<span class="av av0" style="width:${size}px;height:${size}px;font-size:${Math.max(11, Math.round(size / (String(p ? p.name : '').length > 2 ? 4.2 : 3.4)))}px">${esc(p ? p.name : '')}</span>`;
function pickPhoto() {
  return new Promise((res, rej) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = () => { const f = i.files[0]; if (!f) return res(null); const img = new Image(), u = URL.createObjectURL(f);
      img.onload = () => { const s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 256;
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256); URL.revokeObjectURL(u);
        res(c.toDataURL('image/jpeg', .82).split(',')[1]); };
      img.onerror = () => rej(new Error('사진을 읽지 못했어요.')); img.src = u; };
    i.click();
  });
}


/* ── 보강: 학생 요청 · 관리자 추가 ── */
const KDAY = ['일', '월', '화', '수', '목', '금', '토'];
const dayOf = s => KDAY[pd(s).getDay()];
function makeupForm(done, adminCtx, pre) {
  pre = pre || {};
  let tt = S.tt || (S.adm && S.adm.tt), st = tt ? tt.settings : { gridStart: '10:00', gridEnd: '22:00', days: [] };
  const x = adminCtx && adminCtx.x;
  /* 그 날 10~22시를 30분 칸으로: 찬 시간은 색칠, 빈 칸을 누르면 시작 시간 선택 */
  const busyOn = (date, v) => {
    if (!tt || !date) return '날짜를 고르면 그 날 비어 있는 시간을 그림으로 보여 드려요.';
    const dw = dayOf(date), days = st.days || [];
    if (days.length && !days.includes(dw)) return `<b>${dw}요일은 쉬는 날이에요.</b>`;
    const cl = tt.classes.filter(c => c.day === dw && (!c.from || c.from <= date) && (!c.to || date <= c.to)).map(c => ({ a: min(c.start), z: min(c.end), k: 'cls', t: adminCtx ? c.title : '수업' }));
    const mk = (tt.busy || []).filter(b => b.date === date && !(x && b.start === x.start && b.end === x.end)).map(b => ({ a: min(b.start), z: min(b.end), k: 'mk', t: '보강' }));
    const occ = cl.concat(mk), g0 = min(st.gridStart || '10:00'), g1 = min(st.gridEnd || '22:00');
    const selA = min($('#mk-start', v).value), selZ = adminCtx ? min($('#mk-end', v).value) : selA + 60 * +$('#mk-dur', v).value;
    let cells = '';
    for (let m = g0; m < g1; m += 30) {
      const o = occ.find(q => m >= q.a && m < q.z), sel = m >= selA && m < selZ;
      cells += `<button type="button" class="sl ${o ? o.k : 'free'}${sel ? ' sel' : ''}${sel && o ? ' clash' : ''}" ${o ? 'disabled' : `data-sl="${hm(m)}"`} title="${hm(m)}${o ? ' · ' + esc(o.t) : ' · 비어 있음'}"></button>`;
    }
    let ticks = ''; for (let m = g0; m <= g1; m += 120) ticks += `<span style="left:${(m - g0) / (g1 - g0) * 100}%">${m / 60}</span>`;
    const clash = occ.some(q => selA < q.z && q.a < selZ);
    return `<div class="slots">${cells}</div><div class="sltk">${ticks}</div>
      <div class="sllg"><span><i class="free"></i>빈 시간 (눌러서 선택)</span><span><i class="cls"></i>수업</span><span><i class="mk"></i>보강</span><span><i class="sel"></i>내 요청</span></div>
      ${clash ? '<b style="color:var(--red)">고른 시간이 다른 수업과 겹쳐요.</b>' : ''}`;
  };
  const s = sheet(adminCtx ? (x ? '보강 수정' : '보강 추가') : '보강 요청', `<div class="g">
    ${adminCtx ? `<div class="r"><label for="mk-id">학생</label><select id="mk-id">${S.adm.members.filter(m => m.status !== '탈퇴').map(m => `<option value="${esc(m.id)}" ${x && x.id === m.id ? 'selected' : ''}>${esc(m.name)} · ${esc(m.label)}</option>`).join('')}</select></div>` : ''}
    <div class="r"><label for="mk-date">날짜</label><input id="mk-date" type="date" min="${today()}" value="${esc(x ? x.date : pre.date || '')}"></div>
    <div class="r"><label for="mk-type">어떤 수업</label><select id="mk-type">${opt([['e', 'EBS 선행'], ['n', '내신'], ['s', '특강'], ['w', '글쓰기']], x ? x.type : pre.type || 'e')}</select></div>
    <div class="r"><label for="mk-start">시작</label><select id="mk-start">${timeOpts(x ? x.start : '14:00', st.gridStart, st.gridEnd)}</select></div>
    ${adminCtx ? `<div class="r"><label for="mk-end">끝</label><select id="mk-end">${timeOpts(x ? x.end : '16:00', st.gridStart, st.gridEnd)}</select></div><div class="r"><label for="mk-st">상태</label><select id="mk-st">${opt([['승인', '확정'], ['검토 중', '검토 중'], ['보류', '보류'], ['취소', '취소']], x ? x.status : '승인')}</select></div>`
      : `<div class="r"><label for="mk-dur">시간</label><select id="mk-dur">${opt([[2, '2시간'], [1, '1시간']], 2)}</select></div>`}
    <div class="r col"><label for="mk-memo">메모</label><textarea id="mk-memo" placeholder="${adminCtx ? '예: 어머님 전화 · 12/3 결석분' : '예: 12월 3일 결석분이에요'}">${esc(x ? x.memo : pre.memo || '')}</textarea></div></div>
    ${!adminCtx && fam().length > 1 ? `<p class="cap">${relOf(fam()[0])}도 같이 보강</p><div class="g">${fam().filter(k => k.id !== S.me.profile.id).map(k => `<label class="r" style="cursor:pointer"><span class="l">${esc(k.name)}<small>${esc(k.label)} · 같은 시간으로 같이 요청해요</small></span><input type="checkbox" class="mk-with" value="${esc(k.id)}" style="width:auto;flex:none"></label>`).join('')}</div>` : ''}
    <div class="foot" id="mk-busy">날짜를 고르면 그 날 비어 있는 시간을 그림으로 보여 드려요.</div>
    ${adminCtx ? `<label class="r" style="cursor:pointer;margin-top:8px"><span class="l">다른 수업과 겹쳐도 저장</span><input type="checkbox" id="mk-force" style="width:auto;flex:none"></label>${x ? '<button class="btn danger" id="mk-del" style="margin-top:12px">보강 삭제</button>' : ''}` : ''}`,
    { saveText: adminCtx ? '저장' : '요청', onOpen: v => {
        const re = () => { $('#mk-busy', v).innerHTML = busyOn($('#mk-date', v).value, v); };
        ['#mk-date', '#mk-start', '#mk-dur', '#mk-end'].forEach(id => { const f = $(id, v); if (f) f.addEventListener('change', re); });
        $('#mk-busy', v).onclick = e => { const b = e.target.closest('[data-sl]'); if (!b) return; $('#mk-start', v).value = b.dataset.sl; if (adminCtx) { const d0 = min($('#mk-end', v).value) - min($('#mk-start', v).value); $('#mk-end', v).value = hm(min(b.dataset.sl) + (d0 > 0 ? d0 : 120)); } re(); };
        re();
        if (!tt) api(S.role === 'admin' ? 'adminData' : 'timetable').then(d => { tt = S.role === 'admin' ? d.tt : d; st = tt.settings || st; if (!S.tt) S.tt = tt; re(); }).catch(() => {}); },
      save: async v => {
        if (adminCtx) await api('makeupSave', { mid: x ? x.mid : '', id: $('#mk-id', v).value, date: $('#mk-date', v).value, start: $('#mk-start', v).value, end: $('#mk-end', v).value, type: $('#mk-type', v).value, status: $('#mk-st', v).value, memo: $('#mk-memo', v).value, force: $('#mk-force', v).checked });
        else { const w = $$('.mk-with:checked', v).map(i => i.value); const r = await api('makeupRequest', { date: $('#mk-date', v).value, start: $('#mk-start', v).value, dur: +$('#mk-dur', v).value, type: $('#mk-type', v).value, memo: $('#mk-memo', v).value, with: w, aid: pre.aid || '' });
          if (w.length) { if ((r.count || 1) < w.length + 1) throw new Error(relOf(fam()[0]) + ' 같이 요청은 서버를 새 버전으로 배포해야 돼요.'); toast(`${w.length + 1}명 같이 요청했어요`); } }
        toast(adminCtx ? '저장했어요' : '요청했어요. 선생님이 확인하면 확정돼요.'); done && done();
      } });
  const del = $('#mk-del', s.el);
  if (del) del.onclick = async () => { if (!await ask('이 보강을 삭제할까요?', '삭제', true)) return; try { await api('makeupDelete', { mid: x.mid }); s.close(); done && done(); } catch (e) { toast(e.message); } };
}
function aMakeups(el) {
  let f = '검토 중';
  const draw = () => {
    const L = (S.adm.makeups || []).filter(x => f === '전체' ? true : x.status === f).sort((a, b) => a.date < b.date ? -1 : 1);
    $('#mlist', el).innerHTML = L.length ? `<div class="g">${L.map(x => { const m = S.adm.members.find(y => y.id === x.id);
      return `<div class="r t-${x.type}"><i class="sw"></i><span class="l"><b>${esc(m ? m.name : x.id)}</b> <small style="display:inline">${esc(m ? m.label : '')}</small><small>${esc(x.date.slice(5).replace('-', '/'))} (${esc(dayOf(x.date))}) ${esc(x.start)}–${esc(x.end)} · ${esc(TY[x.type] || '')}${x.memo ? ' · “' + esc(x.memo) + '”' : ''}</small></span>
      <span style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">${x.status === '검토 중' ? `<button class="btn sm" data-md="${esc(x.mid)}" data-s="승인">확정</button><button class="btn sm sec" data-md="${esc(x.mid)}" data-s="보류">보류</button>` : `<span class="pill ${x.status === '승인' ? 'ok' : 'hold'}">${esc(x.status === '승인' ? '확정' : x.status)}</span>`}<button class="btn sm sec" data-me="${esc(x.mid)}">수정</button></span></div>`; }).join('')}</div>` : '<div class="g"><div class="empty">해당하는 보강이 없어요.</div></div>';
  };
  el.innerHTML = `<div class="hd">보강<span class="sp"></span><button class="btn sm" id="mk-new">+ 보강 추가</button></div><div id="mf"></div><div id="mlist"></div><p class="foot">학생이 요청하면 ‘검토 중’으로 들어와요. 학부모 전화로 받은 보강은 ‘+ 보강 추가’로 바로 확정할 수 있어요. 확정된 보강은 출석하면 수강료에 들어가요.</p>`;
  seg($('#mf', el), [['검토 중', '검토 중'], ['승인', '확정'], ['보류', '보류'], ['전체', '전체']], f, v => { f = v; draw(); });
  draw();
  const reload = async () => { S.adm = await api('adminData'); cache.set('c_adm', S.adm); draw(); };
  $('#mk-new', el).onclick = () => makeupForm(reload, {});
  el.onclick = async e => {
    const ed = e.target.closest('[data-me]'); if (ed) { makeupForm(reload, { x: S.adm.makeups.find(x => x.mid === ed.dataset.me) }); return; }
    const b = e.target.closest('[data-md]'); if (!b) return;
    b.disabled = true;
    try { await api('makeupDecide', { mid: b.dataset.md, status: b.dataset.s }); toast('바꿨어요'); await reload(); }
    catch (x) { if (/수업이 있어요|보강이 잡혀/.test(x.message) && await ask(esc(x.message) + '<br><small>그래도 확정할까요?</small>', '확정')) { await api('makeupDecide', { mid: b.dataset.md, status: b.dataset.s, force: true }); await reload(); } else { toast(x.message); b.disabled = false; } }
  };
}


/* ── 강의 노트 (교재·회차별, 로그인 학생 전체) ── */
const ytId = u => { const m = String(u || '').match(/(?:youtu\.be\/|v=|\/embed\/|\/live\/|\/shorts\/)([\w-]{11})/); return m ? m[1] : ''; };
const tSec = s => { const p = String(s).trim().split(':').map(Number); if (p.some(isNaN)) return NaN; return p.reduce((a, b) => a * 60 + b, 0); };
const tStr = n => { n = Math.round(n); const h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), s = n % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const notesBooks = () => CUR ? [...new Set([...Object.values(CUR.PLAN).flatMap(r => r.map(x => x[0])), ...CUR.SP.filter(s => s.k !== 'st').flatMap(s => s.ids)])].map(id => CUR.B.find(b => b.id === id)).filter(Boolean) : [];
async function loadNotes(force) {
  const old = cache.get('c_notes');
  if (old && !force) { S.notes = old; api('notes').then(d => { S.notes = d.notes; cache.set('c_notes', d.notes); }).catch(() => {}); return old; }
  const d = await api('notes'); S.notes = d.notes; cache.set('c_notes', d.notes); return d.notes;
}
/* 결석한 수업의 노트 찾기: EBS는 연간 계획의 그 주 회차, 특강은 그 날 회차 */
function missedNotes() {
  if (S.role !== 'member' || !S.me || !S.tt || !S.notes || !CUR) return [];
  const came = new Set((S.me.attendance || []).map(a => a.date)), now = new Date(), out = [];
  const seen = (() => { try { return JSON.parse(store.get('saem_seen_notes') || '[]'); } catch (e) { return []; } })();
  const k = curKey(S.me.profile), YP = yearPlan(now.getFullYear()), sg = spGroups(S.tt);
  for (let i = 1; i <= 21; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i); const dd = ds(d), dw = '일월화수목금토'[d.getDay()];
    S.tt.classes.filter(c => c.mine && c.day === dw && (!c.from || c.from <= dd) && (!c.to || dd <= c.to)).forEach(c => {
      if (came.has(dd)) return;
      let book = '', seq = 0;
      if (c.type === 'e' || c.type === 'ne') { if (!YP || !YP.plan[k]) return; const wi = YP.W.findIndex(w => ds(w) === ds(mon(d))); const x = wi > -1 && YP.plan[k][wi]; if (!x || x.rest || x.review) return; book = x.b.id; seq = x.j; }
      else if (c.type === 's') { const g = sg.find(g => g.cs.some(z => z.cid === c.cid)); const s = g && g.ss.find(s => ds(s.d) === dd); if (!s || !g.b) return; book = g.b.id; seq = s.n; }
      else return;
      S.notes.filter(n => n.book === book && n.seq === seq).forEach(n => { if (!seen.includes(n.nid) && !out.some(o => o.nid === n.nid)) out.push({ ...n, missed: dd }); });
    });
  }
  return out;
}

/* ── 백지 복습: 하원할 때 찍은 ‘오늘 배운 것’ 종이 ── */
const STARS = ['선생님 확인 전', '조금 더 채워 봐요', '잘 기억했어요', '거의 다 기억했어요'];
const starHtml = n => n ? `<span class="stars" aria-label="기억도 ${n}/3">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span>` : '<span class="stars none">확인 전</span>';
const rcKey = r => r && r.last ? r.last + '#' + r.count + '#' + (r.stars || 0) : '';
const rcSeen = (id, r) => store.get('saem_seen_recall_' + id) === rcKey(r);
const recallNew = () => { if (!S.me) return false; const r = S.me.recall; if (r && r.last && !rcSeen(S.me.profile.id, r)) return true; return fam().some(k => k.id !== S.me.profile.id && k.recall && k.recall.last && !rcSeen(k.id, k.recall)); };
/* ── 형제·자매: 한 번 로그인하고 아이를 바꿔 가며 보기 ── */
const fam = () => (S.me && S.me.family) || [];
function switchKid(id, hash) {
  if (!S.me || id === S.me.profile.id) { if (hash) location.hash = hash; return; }
  S.as = id; store.set('saem_as', id);
  Object.keys(localStorage).filter(k => /^c_(home|me_|rc_)/.test(k)).forEach(k => store.set(k, null));
  S.me = null; S.tt = null; S.notes = null; S.month = null; S.rcm = null;
  const h = hash || location.hash || '#home';
  if (location.hash === h) route(); else location.hash = h;
}
function kidBar() {
  const F = fam(); if (F.length < 2) return '';
  return `<div class="kids" role="group" aria-label="아이 고르기">${F.map(k => `<button type="button" data-kid="${esc(k.id)}" aria-pressed="${k.id === S.me.profile.id}" class="${k.photo ? '' : 'np'}">${k.photo ? avatar(k, 30) : ''}<span>${esc(k.name)}</span><small>${esc(k.label)}</small></button>`).join('')}</div>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-kid]'); if (!b || !S.me) return; e.preventDefault(); switchKid(b.dataset.kid, b.dataset.go || null); });
/* 수강료 탭: 납부 확인 상태 (후불, 다음 달 5일까지) */
function payStatus(me, month) {
  if (!month || !me.payments) return '';
  const p = me.payments.find(x => x.month === month), t = today(), due = shiftMonth(month, 1) + '-05';
  if (p) return `<div class="paid ok">✓ ${+month.slice(5)}월 수강료 납부 완료 <small>${+p.paid.slice(5, 7)}/${+p.paid.slice(8)} 입금 확인${p.amount ? ' · ' + won(p.amount) : ''}</small></div>`;
  if (month >= ym()) return `<div class="paid">${+month.slice(5)}월 수강료는 수업이 끝난 뒤 <b>${+due.slice(5, 7)}월 5일</b>까지 내시면 돼요.</div>`;
  if (t > due) return `<div class="paid soft">${+month.slice(5)}월 수강료 입금 확인 전이에요. 이미 보내셨다면 확인하는 대로 표시돼요.</div>`;
  return `<div class="paid">${+month.slice(5)}월 수강료는 <b>${+due.slice(5, 7)}월 5일</b>까지 내시면 돼요.</div>`;
}
/* 마이페이지: 형제가 있으면 가족 합계 + 아이별 금액 (누르면 그 아이 화면으로) */
function famTotal(me, E) {
  const F = me.family || []; if (F.length < 2) return '';
  const rows = F.map(k => k.id === me.profile.id ? { ...k, total: E.total, hours: E.hours, cur: true } : k);
  const sum = rows.reduce((a, k) => a + (+k.total || 0), 0);
  return `<div class="g famt"><div class="r"><span class="l"><small>가족 합계 · 한 번에 내실 금액</small><span class="big">${sum.toLocaleString('ko-KR')}<small> 원</small></span></span></div>
    ${rows.map(k => `<button class="r" ${k.cur ? 'disabled' : `data-kid="${esc(k.id)}"`}><span class="l">${esc(k.name)}<small>${esc(k.label)} · 출석 ${k.hours || 0}시간${k.cur ? ' · 지금 보는 중' : ''}</small></span><span class="v">${won(+k.total || 0)}</span>${k.cur ? '' : '<span class="chev"></span>'}</button>`).join('')}</div>
    <p class="cap" style="margin-top:14px">${esc(me.profile.name)} 내역</p>`;
}
function recallNudge() {
  if (!S.me) return '';
  const me = S.me.profile, F = fam().length > 1;
  const L = [{ id: me.id, name: me.name, recall: S.me.recall }].concat(fam().filter(k => k.id !== me.id)).filter(k => k.recall && k.recall.last && !rcSeen(k.id, k.recall));
  return L.map(k => {
    const r = k.recall, d = r.last, md = +d.slice(5, 7) + '/' + +d.slice(8), other = k.id !== me.id;
    return `<a class="buynote rcn" href="#my/recall" ${other ? `data-kid="${esc(k.id)}" data-go="#my/recall"` : ''} style="margin-left:4px;border-radius:18px;--red:var(--green)"><span class="bn-h">📝 ${F ? esc(k.name) + ' · ' : ''}${d === today() ? '오늘' : md} 배운 것을 백지에 적었어요</span><span>${r.count}장 · ${r.stars ? '기억도 ' + starHtml(r.stars) : '선생님 확인 전'}</span><span class="bn-go">백지 복습 보기 ›</span></a>`;
  }).join('');
}
/* 크게 보기: 미리보기를 먼저 띄우고 원본을 받아 바꿔요. 같은 날 여러 장이면 넘겨 보기 */
function recallViewer(list, i, { admin, onChange } = {}) {
  let k = i;
  const s = sheet(`${list[0].date.slice(5).replace('-', '/')} (${list[0].day}) ${admin ? list[0].name + ' · ' : ''}백지 복습`, `<div class="rcv"><img id="rv-img" alt="백지 복습 사진"><div class="rcv-n"><button class="btn sm sec" id="rv-p" aria-label="이전 장">‹</button><span id="rv-c"></span><button class="btn sm sec" id="rv-n" aria-label="다음 장">›</button></div></div>
    <div class="g"><div class="r"><span class="l">기억도<small>${STARS.slice(1).map((t, j) => '★'.repeat(j + 1) + ' ' + t).join(' · ')}</small></span><span class="v" id="rv-st"></span></div></div>
    ${admin ? '<p class="cap">기억도 매기기</p><div class="seg3" id="rv-set"></div><div style="display:flex;gap:8px;margin-top:14px"><button class="btn sec" id="rv-re" style="flex:1">다시 찍어 바꾸기</button><button class="btn danger" id="rv-del" style="flex:1;background:var(--fill)">이 장 지우기</button></div><p class="foot">잘못 찍힌 사진은 ‘다시 찍어 바꾸기’로 새 사진으로 바꿔요. 날짜와 기억도는 그대로예요.</p>' : ''}`);
  const show = async () => {
    const x = list[k], img = $('#rv-img', s.el);
    if (x.thumb) img.src = x.thumb; else img.removeAttribute('src'); img.classList.add('lo');
    $('#rv-c', s.el).textContent = `${k + 1} / ${list.length}`;
    $('#rv-p', s.el).disabled = k === 0; $('#rv-n', s.el).disabled = k === list.length - 1;
    $('#rv-p', s.el).parentNode.style.display = list.length > 1 ? '' : 'none';
    $('#rv-st', s.el).innerHTML = starHtml(x.stars);
    if (admin) $('#rv-set', s.el).innerHTML = [0, 1, 2, 3].map(n => `<button class="chip" data-st="${n}" aria-pressed="${x.stars === n}">${n ? '★'.repeat(n) : '없음'}</button>`).join('');
    try { const r = await api('recallImage', { rid: x.rid }); if (list[k] === x && document.contains(img)) { img.src = r.data; img.classList.remove('lo'); } } catch (e) { toast(e.message); }
  };
  $('#rv-p', s.el).onclick = () => { if (k > 0) { k--; show(); } };
  $('#rv-n', s.el).onclick = () => { if (k < list.length - 1) { k++; show(); } };
  let sx = null; const im = $('.rcv', s.el);
  im.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  im.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) (dx < 0 ? $('#rv-n', s.el) : $('#rv-p', s.el)).click(); });
  if (admin) {
    $('#rv-set', s.el).onclick = async e => {
      const b = e.target.closest('[data-st]'); if (!b) return; const n = +b.dataset.st, x = list[k];
      try { await api('recallStar', { id: x.id, date: x.date, stars: n }); list.forEach(y => y.stars = n); show(); onChange && onChange(); toast(n ? '기억도 ' + '★'.repeat(n) : '기억도를 지웠어요'); } catch (er) { toast(er.message); }
    };
    $('#rv-re', s.el).onclick = async e => {
      const f = await pickCam(); if (!f) return; const b = e.target, x = list[k];
      b.disabled = true; b.textContent = '바꾸는 중…';
      try { const ph = await shrinkPhoto(f); const r = await api('recallReplace', { rid: x.rid, ...ph }); x.thumb = r.thumb; onChange && onChange(); toast('사진을 바꿨어요'); show(); }
      catch (er) { toast(er.message); } b.disabled = false; b.textContent = '다시 찍어 바꾸기';
    };
    $('#rv-del', s.el).onclick = async () => {
      if (!await ask('이 장을 지울까요? 학부모 화면에서도 사라져요.', '지우기', true)) return;
      try { await api('recallDelete', { rid: list[k].rid }); list.splice(k, 1); onChange && onChange(); if (!list.length) return s.close(); k = Math.min(k, list.length - 1); show(); } catch (er) { toast(er.message); }
    };
  }
  show();
  return s;
}
const byDate = items => { const g = {}; items.forEach(x => (g[x.date] = g[x.date] || []).push(x)); return Object.entries(g).sort((a, b) => a[0] < b[0] ? 1 : -1); };
/* 사진 줄이기 (관리자가 다시 찍거나 대신 올릴 때): 원본 1600px, 미리보기 240px */
function shrinkPhoto(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const cv = (max, q) => { const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
      const data = cv(1600, .72).split(',')[1]; let thumb = cv(240, .55); if (thumb.length > 44000) thumb = cv(200, .4);
      URL.revokeObjectURL(u); res({ data, thumb });
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('사진을 읽지 못했어요.')); };
    im.src = u;
  });
}
const pickCam = () => new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.capture = 'environment'; i.onchange = () => res(i.files && i.files[0]); i.click(); });
/* 마이페이지: 최근 날짜부터 4일치씩, 미리보기는 그날 첫 장만 (나머지는 누르면 원본으로) */
async function myRecall(box) {
  let items = [], more = false, monthDays = 0;
  const head = '<h2 class="hd">백지 복습</h2><p class="foot" style="margin:-4px 4px 10px">수업이 끝나면 오늘 배운 것을 빈 종이에 모두 적어요. 하원할 때 찍어 올린 종이예요.</p>';
  const draw = () => {
    const G = byDate(items), mo = ym(), aDays = new Set((S.me.attendance || []).filter(a => a.in && a.date.startsWith(mo)).map(a => a.date)).size;
    box.innerHTML = head + (aDays || monthDays ? `<div class="rcsum"><b>${monthDays}</b>일 적었어요<small>이번 달 등원 ${aDays}일</small></div>` : '')
      + `<div class="g">${G.length ? G.map(([dt, L]) => `<button class="r rcrow" data-rd="${dt}"><span class="rcth"><img src="${L[0].thumb}" alt="">${L.length > 1 ? `<i>${L.length}장</i>` : ''}</span><span class="l"><b>${+dt.slice(5, 7)}/${+dt.slice(8)} (${esc(L[0].day)})</b><small>${starHtml(L[0].stars)}${L[0].stars ? ' ' + STARS[L[0].stars] : ''}</small></span><span class="chev"></span></button>`).join('')
        : '<div class="empty">아직 올린 백지가 없어요.</div>'}</div>${more ? '<button class="btn sec" id="rcmore" style="width:100%;margin-top:10px">지난 기록 더 보기</button>' : ''}`;
    $$('[data-rd]', box).forEach(b => b.onclick = () => recallViewer(G.find(g => g[0] === b.dataset.rd)[1], 0));
    const m = $('#rcmore', box); if (m) m.onclick = async () => { m.disabled = true; m.textContent = '불러오는 중…'; try { const d = await api('recall', { before: items[items.length - 1].date }); items = items.concat(d.items); more = d.more; draw(); } catch (e) { toast(e.message); m.disabled = false; m.textContent = '지난 기록 더 보기'; } };
  };
  const key = 'c_rc_' + S.me.profile.id, old = cache.get(key);
  if (old) { ({ items, more, monthDays } = old); draw(); } else box.innerHTML = head + '<div class="g"><div class="empty">불러오는 중…</div></div>';
  try {
    const d = await api('recall', {}); if (!document.contains(box)) return;
    const fresh = { items: d.items, more: d.more, monthDays: d.monthDays || 0 };
    try { cache.set(key, fresh); } catch (e) {}
    if (!old || JSON.stringify(old) !== JSON.stringify(fresh)) { ({ items, more, monthDays } = fresh); draw(); }
  } catch (e) { if (!old) box.innerHTML = head + `<div class="g"><div class="empty">${/알 수 없는 요청/.test(e.message) ? '서버를 새 버전으로 배포하면 보여요.' : esc(e.message)}</div></div>`; }
  if (S.me.recall && S.me.recall.last) { store.set('saem_seen_recall_' + S.me.profile.id, rcKey(S.me.recall)); chrome('my'); }
}
/* 관리자: 날짜별로 학생들 백지 보고 기억도 매기기 */
async function aRecall(el) {
  let date = S.rcd || today();
  const draw = d => {
    const G = {}; d.items.forEach(x => (G[x.id] = G[x.id] || []).push(x));
    const rows = Object.values(G).sort((a, b) => a[0].name.localeCompare(b[0].name, 'ko'));
    el.innerHTML = `<div style="display:flex;align-items:center;gap:8px;margin:14px 0 6px"><button class="btn sm sec" data-rdd="-1" aria-label="전날">‹</button><input type="date" id="rc-date" value="${date}" style="width:auto;text-align:left" aria-label="날짜"><button class="btn sm sec" data-rdd="1" aria-label="다음 날" ${date >= today() ? 'disabled' : ''}>›</button><span class="sp" style="flex:1"></span><small style="color:var(--mut)">${rows.length}명 · ${d.items.length}장</small></div>
      <div class="g">${rows.length ? rows.map(L => `<div class="r rcrow"><span class="l"><b>${esc(L[0].name)}</b><small>${L.length}장 · ${esc(L[0].created.slice(11))}</small></span><span class="rcth">${L.map((x, j) => `<button data-ri="${esc(x.id)}" data-rj="${j}" aria-label="크게 보기"><img src="${x.thumb}" alt=""></button>`).join('')}</span><span class="rcst" role="group" aria-label="${esc(L[0].name)} 기억도">${[1, 2, 3].map(n => `<button data-sid="${esc(L[0].id)}" data-sn="${n}" aria-pressed="${L[0].stars >= n}" aria-label="★${n}">★</button>`).join('')}</span></div>`).join('')
        : '<div class="empty">이 날 올라온 백지가 없어요.</div>'}</div>
      ${d.missing.length ? `<p class="cap">등원했는데 안 올린 학생</p><div class="g">${d.missing.map(m => `<div class="r"><span class="l">${esc(m.name)}</span><button class="btn sm sec" data-add="${esc(m.id)}">대신 찍어 올리기</button></div>`).join('')}</div>` : ''}
      <p class="foot">별을 누르면 바로 저장돼요. 같은 별을 다시 누르면 지워져요. 사진을 누르면 크게 보고 장을 지울 수 있어요.</p>`;
    $$('[data-rdd]', el).forEach(b => b.onclick = () => { const t = pd(date); t.setDate(t.getDate() + +b.dataset.rdd); date = S.rcd = ds(t); load(); });
    $('#rc-date', el).onchange = e => { if (e.target.value) { date = S.rcd = e.target.value; load(); } };
    $$('[data-add]', el).forEach(b => b.onclick = async () => {
      const f = await pickCam(); if (!f) return; b.disabled = true; b.textContent = '올리는 중…';
      try { const ph = await shrinkPhoto(f); await api('recallAdd', { id: b.dataset.add, date, ...ph }); toast('올렸어요'); load(); } catch (e) { toast(e.message); b.disabled = false; b.textContent = '대신 찍어 올리기'; }
    });
    $$('[data-ri]', el).forEach(b => b.onclick = () => recallViewer(G[b.dataset.ri], +b.dataset.rj, { admin: true, onChange: () => draw(d) }));
    $$('[data-sid]', el).forEach(b => b.onclick = async () => {
      const L = G[b.dataset.sid], n = +b.dataset.sn, v = L[0].stars === n ? 0 : n;
      try { await api('recallStar', { id: b.dataset.sid, date, stars: v }); L.forEach(y => y.stars = v); draw(d); } catch (e) { toast(e.message); }
    });
  };
  const load = async () => {
    el.innerHTML = '<div class="spin"></div>';
    try { const d = await api('recallDay', { date }); d.items.forEach(x => x.stars = +x.stars || 0); draw(d); }
    catch (e) { el.innerHTML = `<div class="g" style="margin-top:14px"><div class="empty">${/알 수 없는 요청/.test(e.message) ? '서버(Apps Script)를 새 버전으로 배포하면 보여요.' : esc(e.message)}</div></div>`; }
  };
  load();
}

/* ── 월별 학습 리포트 ── */
function monthProgress(prof, month) {
  const Y = +month.slice(0, 4), mo = +month.slice(5, 7);
  if (Y < PY || !CUR) return null;
  const k = curKey(prof), YP = yearPlan(Y, planCfg(Y)), plan = YP && YP.plan; if (!plan || !plan[k]) return [];
  const W = YP.W, out = [];
  W.forEach((d, wi) => { if (d.getMonth() + 1 !== mo) return; const x = plan[k][wi]; if (!x) return;
    out.push({ d, rest: x.rest, review: x.review, exam: x.exam, book: x.b ? (x.b.sn || x.b.n) : '', units: (x.units || []).map(u => u.t) }); });
  return out;
}
function reportHtml(d, prof) {
  const mo = +d.month.slice(5, 7), att = d.lines.filter(l => l.attended), miss = d.lines.filter(l => !l.attended && l.date <= today());
  const days = new Set(att.map(l => l.date)).size, rc = d.recall, avg = rc.filter(x => x.stars).length ? (rc.filter(x => x.stars).reduce((a, x) => a + x.stars, 0) / rc.filter(x => x.stars).length) : 0;
  const pg = monthProgress(prof, d.month);
  return `<div class="rpt" id="rpt">
    <div class="rph"><span><small>${d.month.slice(0, 4)}년 ${+d.month.slice(5)}월 학습 리포트</small><b>${esc(d.name)}</b><i>${esc(d.label)}</i></span><img src="face-dark.png" alt=""></div>
    <div class="cards rpc"><div class="card"><div class="k">출석</div><div class="n">${days}<small>일</small></div></div><div class="card"><div class="k">수업 시간</div><div class="n">${+d.hours.toFixed(1)}<small>시간</small></div></div>
      <div class="card"><div class="k">백지 복습</div><div class="n">${rc.length}<small>일</small></div></div><div class="card"><div class="k">기억도 평균</div><div class="n">${avg ? avg.toFixed(1) : '–'}<small>${avg ? ' / 3' : ''}</small></div></div></div>
    ${d.comment ? `<p class="cap">선생님 총평</p><div class="g rpcm"><p>${esc(d.comment).replace(/\n/g, '<br>')}</p><small>최진영 선생님</small></div>` : ''}
    <p class="cap">이번 달 진도</p><div class="g">${pg === null ? '<div class="empty">진도표는 2027년 1월부터 시작해요.</div>' : pg.length ? pg.map(w => `<div class="r"><span class="l"><b>${w.d.getMonth() + 1}/${w.d.getDate()} 주</b><small>${w.rest ? '쉬는 주' : w.review ? esc(w.book) + ' · 복습' : esc(w.book) + (w.units.length ? ' · ' + esc(w.units.join(', ')) : '')}${w.exam ? ' · 📝 ' + esc(w.exam) + ' 대비' : ''}</small></span></div>`).join('') : '<div class="empty">이 달 진도 계획이 없어요.</div>'}</div>
    <p class="cap">백지 복습</p><div class="g">${rc.length ? `<div class="rpdots">${rc.map(x => `<span title="${esc(x.date)}"><b>${+x.date.slice(8)}</b>${x.stars ? '★'.repeat(x.stars) : '·'}</span>`).join('')}</div>` : '<div class="empty">이 달에는 올린 백지가 없어요.</div>'}</div>
    <p class="cap">출결 · 수업</p><div class="g">${d.lines.length ? d.lines.filter(l => l.date <= today()).map(l => `<div class="r"><span class="l">${+l.date.slice(5, 7)}/${+l.date.slice(8)} (${esc(l.day)}) ${esc(l.title)}${l.makeup ? ' <span class="pill hold">보강</span>' : ''}<small>${l.attended ? `${esc(l.in || '')}${l.out ? ' ~ ' + esc(l.out) : ''} · ${l.hours}시간` : '결석'}</small></span><span class="v">${l.attended ? '✓' : '–'}</span></div>`).join('') : '<div class="empty">이 달 수업 기록이 없어요.</div>'}</div>
    ${miss.length ? `<p class="foot">빠진 수업 ${miss.length}회는 강의 노트와 보강으로 따라잡을 수 있어요.</p>` : ''}
  </div>`;
}
async function myReport(box) {
  if (!box) return;
  let month = S.rpm || ym();
  const load = async () => {
    box.innerHTML = '<div class="spin"></div>';
    let d; try { d = await api('report', { month }); } catch (e) { box.innerHTML = `<div class="g"><div class="empty">${/알 수 없는 요청/.test(e.message) ? '서버를 새 버전으로 배포하면 보여요.' : esc(e.message)}</div></div>`; return; }
    if (!document.contains(box)) return;
    box.innerHTML = `<h2 class="hd">월별 리포트<span class="sp"></span><button class="btn sm sec" data-rpm="-1" aria-label="이전 달">‹</button><span style="font-size:16px">${month.replace('-', '. ')}</span><button class="btn sm sec" data-rpm="1" aria-label="다음 달" ${month >= ym() ? 'disabled' : ''}>›</button></h2>
      ${reportHtml(d, S.me.profile)}<button class="btn sec" id="rpprint" style="width:100%;margin-top:14px">PDF로 저장 · 인쇄</button>`;
    $$('[data-rpm]', box).forEach(b => b.onclick = () => { month = S.rpm = shiftMonth(month, +b.dataset.rpm); load(); });
    $('#rpprint', box).onclick = () => { document.body.classList.add('printing'); setTimeout(() => { print(); document.body.classList.remove('printing'); }, 50); };
  };
  load();
}
function aReports(el) {
  let month = S.rpa || ym();
  const draw = async () => {
    el.innerHTML = '<div class="spin"></div>';
    let d; try { d = await api('reportAdmin', { month }); } catch (e) { el.innerHTML = `<div class="g"><div class="empty">${/알 수 없는 요청/.test(e.message) ? '서버(Apps Script)를 새 버전으로 배포하면 보여요.' : esc(e.message)}</div></div>`; return; }
    const done = d.list.filter(x => x.comment).length;
    el.innerHTML = `<div class="hd">월별 리포트<span class="sp"></span><button class="btn sm sec" data-mo="-1">‹</button><span>${month.replace('-', '. ')}</span><button class="btn sm sec" data-mo="1" ${month >= ym() ? 'disabled' : ''}>›</button></div>
      <p class="foot" style="margin-top:0">출결·백지·진도는 자동으로 채워져요. 총평은 쓰면 바로 학부모 마이페이지 ‘리포트’에 보여요. (${done}/${d.list.length}명 작성)</p>
      <div class="g">${d.list.map(x => `<button class="r" data-id="${esc(x.id)}"><span class="l"><b>${esc(x.name)}</b> <small style="display:inline">${esc(x.label)}</small><small>${x.comment ? esc(x.comment.slice(0, 40)) + (x.comment.length > 40 ? '…' : '') : '총평 아직 없음'}</small></span>${x.comment ? '<span class="pill ok">작성</span>' : ''}<span class="chev"></span></button>`).join('')}</div>`;
    $$('[data-mo]', el).forEach(b => b.onclick = () => { month = S.rpa = shiftMonth(month, +b.dataset.mo); draw(); });
    $$('[data-id]', el).forEach(b => b.onclick = async () => {
      let r; try { r = await api('reportAdmin', { month, id: b.dataset.id }); } catch (e) { return toast(e.message); }
      S.tt = S.tt || S.adm.tt;
      sheet(`${r.name} · ${month.replace('-', '. ')} 리포트`, `<p class="cap">선생님 총평</p><div class="g"><div class="r col"><textarea id="rp-c" rows="5" placeholder="이번 달 잘한 점, 다음 달 목표를 짧게 적어 주세요.">${esc(r.comment)}</textarea></div></div>
        <p class="cap">학부모에게 보이는 화면</p>${reportHtml(r, r)}`, { save: async v => { await api('reportSave', { id: b.dataset.id, month, comment: $('#rp-c', v).value }); toast('저장했어요'); draw(); } });
    });
  };
  draw();
}

/* ── 상담 신청 (로그인 없이): 신상 기록 + 시간표의 빈 30분 칸 고르기 ── */
const CGRADES = ['초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3', '기타'];
const CTOPICS = ['EBS 선행 (정규)', '내신 대비', '비문학 특강', '수행평가 글쓰기', '그 밖의 고민'];
const CST = { '대기': ['확인 중', '선생님이 확인하고 있어요. 확정되면 여기와 문자로 알려 드려요.'], '확정': ['확정', '이 시간에 교습소에서 만나요.'], '완료': ['상담 완료', '와 주셔서 고마워요.'], '취소': ['취소됨', '시간이 맞지 않아 취소됐어요. 다시 신청하거나 010-3707-0531로 연락 주세요.'] };
async function vConsult() {
  let mine = []; try { mine = JSON.parse(store.get('saem_consult') || '[]').slice(-3); } catch (e) {}
  if (!S.tt) { try { S.tt = cache.get('c_pub') || await api('public'); } catch (e) {} }
  const st = (S.tt && S.tt.settings) || {}, open = Array.isArray(st.days) ? st.days : String(st.days || '월,화,수,목,금,토').split(',');
  const days = []; const d0 = new Date(); d0.setHours(12);
  for (let i = 1; days.length < 14 && i < 40; i++) { const d = new Date(d0); d.setDate(d.getDate() + i); if (open.includes(KDAY[d.getDay()])) days.push(ds(d)); }
  const F = S.cf = S.cf || { date: days[0], start: '', topics: [] };
  if (!days.includes(F.date)) F.date = days[0];
  $('#view').innerHTML = `<h1 class="lt">상담 신청</h1><p class="sub">아이에게 맞는 수업을 함께 찾아봐요. 30분 정도 교습소에서 만나 이야기 나눠요.</p>
    <div id="cmine"></div>
    <p class="cap">1. 날짜</p><div class="chips cdays">${days.map(x => `<button class="chip" data-cd="${x}" aria-pressed="${x === F.date}">${+x.slice(5, 7)}/${+x.slice(8)} <small>${KDAY[pd(x).getDay()]}</small></button>`).join('')}</div>
    <p class="cap">2. 시간 <small style="font-weight:500">· 빈 칸을 눌러 골라요 (30분)</small></p><div class="g" style="padding:12px 14px"><div id="cslots"><div class="spin"></div></div></div>
    <p class="cap">3. 학생 정보</p>
    <div class="g"><div class="r"><label for="c-n">학생 이름</label><input id="c-n" autocomplete="off" value="${esc(F.name || '')}" placeholder="홍길동"></div>
      <div class="r"><label for="c-g">학년</label><select id="c-g">${opt([['', '고르기']].concat(CGRADES.map(g => [g, g])), F.grade || '')}</select></div>
      <div class="r"><label for="c-s">학교</label><input id="c-s" value="${esc(F.school || '')}" placeholder="예: 귀인중"></div>
      <div class="r"><label for="c-p">보호자 연락처</label><input id="c-p" type="tel" inputmode="tel" value="${esc(F.phone || '')}" placeholder="010-0000-0000"></div></div>
    <p class="cap">4. 관심 있는 수업 <small style="font-weight:500">· 여러 개 골라도 돼요</small></p><div class="chips" id="ctp">${CTOPICS.map(t => `<button class="chip" data-tp="${t}" aria-pressed="${F.topics.includes(t)}">${t}</button>`).join('')}</div>
    <div class="g" style="margin-top:12px"><div class="r col"><label for="c-b">요즘 국어 공부 고민 (선택)</label><textarea id="c-b" rows="3" placeholder="예: 문학은 괜찮은데 문법이 약해요. 내신 점수가 들쭉날쭉해요.">${esc(F.body || '')}</textarea></div></div>
    <label class="cagree"><input type="checkbox" id="c-ok"> 상담 연락을 위해 이름·학년·학교·연락처를 받아요. 상담에만 쓰고, 끝나면 지워요.</label>
    <p class="err" id="c-err" role="alert"></p>
    <button class="btn" id="c-go" style="width:100%;margin-top:6px">상담 신청하기</button>
    <p class="foot">급하시면 010-3707-0531로 연락 주셔도 돼요.</p>`;
  const keep = () => Object.assign(F, { name: $('#c-n').value, grade: $('#c-g').value, school: $('#c-s').value, phone: $('#c-p').value, body: $('#c-b').value });
  const slots = async () => {
    const box = $('#cslots'); box.innerHTML = '<div class="spin"></div>';
    let r; try { r = await api('consultSlots', { date: F.date }); } catch (e) { box.innerHTML = `<div class="empty">${/알 수 없는 요청/.test(e.message) ? '상담 신청 준비 중이에요. 010-3707-0531로 연락 주세요.' : esc(e.message)}</div>`; return; }
    if (!document.contains(box)) return;
    const mm = t => +t.slice(0, 2) * 60 + +t.slice(3), hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const a = mm(r.start || '10:00'), z = mm(r.end || '22:00'), busy = r.busy.map(b => [mm(b[0]), mm(b[1])]);
    let cells = '', ticks = '';
    for (let m = a; m < z; m += 30) {
      const b = busy.some(q => m < q[1] && q[0] < m + 30), sel = F.start === hm(m);
      cells += `<button type="button" class="sl ${b ? 'cls' : 'free'}${sel ? ' sel' : ''}" ${b ? 'disabled' : `data-cs="${hm(m)}"`} aria-label="${hm(m)}${b ? ' 불가' : ''}" title="${hm(m)}"></button>`;
    }
    for (let m = a; m <= z; m += 120) ticks += `<span style="left:${(m - a) / (z - a) * 100}%">${m / 60}</span>`;
    box.innerHTML = `<div class="slots">${cells}</div><div class="sltk">${ticks}</div>
      <div class="sllg"><span><i class="sl free"></i>비어 있음</span><span><i class="sl cls"></i>수업 중</span><span><i class="sl sel"></i>고른 시간</span></div>
      <p class="csel">${F.start ? `<b>${+F.date.slice(5, 7)}/${+F.date.slice(8)} (${KDAY[pd(F.date).getDay()]}) ${F.start} ~ ${hm(mm(F.start) + 30)}</b>` : '아직 시간을 고르지 않았어요.'}</p>`;
    box.onclick = e => { const c = e.target.closest('[data-cs]'); if (!c) return; F.start = c.dataset.cs; slots(); };
  };
  slots();
  $$('[data-cd]').forEach(b => b.onclick = () => { keep(); F.date = b.dataset.cd; F.start = ''; $$('[data-cd]').forEach(x => x.setAttribute('aria-pressed', x === b)); slots(); });
  $('#ctp').onclick = e => { const b = e.target.closest('[data-tp]'); if (!b) return; const t = b.dataset.tp; F.topics = F.topics.includes(t) ? F.topics.filter(x => x !== t) : [...F.topics, t]; b.setAttribute('aria-pressed', F.topics.includes(t)); };
  $('#c-go').onclick = async () => {
    keep(); const er = $('#c-err'); er.textContent = '';
    if (!F.start) return er.textContent = '2번에서 상담 시간을 골라 주세요.';
    if (!F.name.trim()) return er.textContent = '학생 이름을 적어 주세요.';
    if (!F.grade) return er.textContent = '학년을 골라 주세요.';
    if (!/^01\d-?\d{3,4}-?\d{4}$/.test(F.phone.replace(/\s/g, ''))) return er.textContent = '연락처를 확인해 주세요 (예: 010-1234-5678).';
    if (!$('#c-ok').checked) return er.textContent = '개인정보 안내에 동의해 주세요.';
    try {
      const r = await api('consultRequest', { name: F.name, grade: F.grade, school: F.school, phone: F.phone, topic: F.topics.join(', '), body: F.body, date: F.date, start: F.start });
      store.set('saem_consult', JSON.stringify(mine.concat([{ cid: r.cid, phone: F.phone }]).slice(-3))); S.cf = null;
      toast('신청했어요'); vConsult(); window.scrollTo(0, 0);
    } catch (e) { er.textContent = e.message; if (/찼어요/.test(e.message)) { F.start = ''; slots(); } }
  };
  if (mine.length) {
    const box = $('#cmine'); const L = [];
    for (const c of mine.slice().reverse()) { try { L.push(await api('consultStatus', c)); } catch (e) {} }
    if (L.length && document.contains(box)) box.innerHTML = `<p class="cap">내 상담 신청</p><div class="g">${L.map(x => `<div class="r"><span class="l"><b>${esc(x.name)} · ${+x.date.slice(5, 7)}/${+x.date.slice(8)} (${esc(x.day)}) ${esc(x.start)}</b><small>${esc((CST[x.status] || ['', ''])[1])}</small></span><span class="pill ${x.status === '확정' ? 'ok' : x.status === '취소' ? 'no' : 'hold'}">${esc((CST[x.status] || [x.status])[0])}</span></div>`).join('')}</div><p class="cap">새로 신청하기</p>`;
  }
}
/* 관리자: 상담 신청 */
function aConsults(el) {
  let f = S.cfl || '대기';
  const draw = async () => {
    el.innerHTML = '<div class="spin"></div>';
    let d; try { d = await api('consults'); } catch (e) { el.innerHTML = `<div class="g"><div class="empty">${/알 수 없는 요청/.test(e.message) ? '서버(Apps Script)를 새 버전으로 배포하면 보여요.' : esc(e.message)}</div></div>`; return; }
    const L = d.list.filter(x => f === '전체' || x.status === f).sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1);
    el.innerHTML = `<div class="chips" style="margin:14px 0 10px">${['대기', '확정', '완료', '취소', '전체'].map(k => `<button class="chip" data-f="${k}" aria-pressed="${k === f}">${k}${k !== '전체' ? ` <small class="bcn">${d.list.filter(x => x.status === k).length}</small>` : ''}</button>`).join('')}</div>
      <div class="g">${L.length ? L.map(x => `<button class="r" data-c="${esc(x.cid)}"><span class="l"><b>${+x.date.slice(5, 7)}/${+x.date.slice(8)} (${esc(x.day)}) ${esc(x.start)} · ${esc(x.name)}</b><small>${esc(x.grade)}${x.school ? ' · ' + esc(x.school) : ''} · ${esc(x.phone)}${x.topic ? ' · ' + esc(x.topic) : ''}</small></span><span class="pill ${x.status === '확정' ? 'ok' : x.status === '취소' ? 'no' : 'hold'}">${esc(x.status)}</span><span class="chev"></span></button>`).join('') : '<div class="empty">신청이 없어요.</div>'}</div>
      <p class="foot">방문자가 홈의 ‘상담 신청’에서 빈 30분 칸을 골라 신청해요. 확정하면 신청자 화면에 ‘확정’으로 보여요. 상담이 끝나면 ‘완료’ 후 지워 주세요.</p>`;
    $$('[data-f]', el).forEach(b => b.onclick = () => { f = S.cfl = b.dataset.f; draw(); });
    $$('[data-c]', el).forEach(b => b.onclick = () => {
      const x = d.list.find(y => y.cid === b.dataset.c);
      const s = sheet(`${x.name} 상담`, `<div class="g"><div class="r"><span class="l">학년 · 학교</span><span class="v">${esc(x.grade)} ${esc(x.school || '')}</span></div>
        <a class="r" href="tel:${esc(x.phone.replace(/-/g, ''))}"><span class="l">연락처</span><span class="v" style="color:var(--tint)">${esc(x.phone)} ›</span></a>
        <div class="r"><span class="l">관심</span><span class="v">${esc(x.topic || '–')}</span></div>${x.body ? `<div class="r col"><span class="l">고민</span><p style="margin:4px 0 0;line-height:1.55">${esc(x.body)}</p></div>` : ''}<div class="r"><span class="l">신청한 때</span><span class="v">${esc(x.created)}</span></div></div>
        <p class="cap">날짜 · 시간</p><div class="g"><div class="r"><label for="cs-d">날짜</label><input type="date" id="cs-d" value="${esc(x.date)}"></div><div class="r"><label for="cs-t">시작</label><select id="cs-t">${timeOpts(x.start)}</select></div></div>
        <p class="cap">메모</p><div class="g"><div class="r col"><textarea id="cs-m" rows="2">${esc(x.memo || '')}</textarea></div></div>
        <div class="seg3" style="margin-top:14px">${['확정', '완료', '취소', '대기'].map(k => `<button class="btn ${k === '확정' ? '' : 'sec'} sm" data-st="${k}">${k === '대기' ? '대기로' : k}</button>`).join('')}</div>
        <button class="btn danger" id="cs-del" style="margin-top:12px;background:var(--fill)">신청 지우기</button>`);
      const save = async status => { try { await api('consultSave', { cid: x.cid, status, date: $('#cs-d', s.el).value, start: $('#cs-t', s.el).value, memo: $('#cs-m', s.el).value }); toast(status ? status + '으로 바꿨어요' : '저장했어요'); s.close(); draw(); reloadAdmCounts(); } catch (e) { toast(e.message); } };
      $$('[data-st]', s.el).forEach(b2 => b2.onclick = () => save(b2.dataset.st));
      $('#cs-del', s.el).onclick = async () => { if (!await ask('이 상담 신청을 지울까요? 신상 정보도 함께 지워져요.', '지우기', true)) return; try { await api('consultDelete', { cid: x.cid }); s.close(); draw(); reloadAdmCounts(); } catch (e) { toast(e.message); } };
    });
  };
  draw();
}
const reloadAdmCounts = async () => { try { S.adm = await api('adminData'); cache.set('c_adm', S.adm); const t = $('#atabs'); if (t) vAdmin(S.admTab); } catch (e) {} };

/* ── 홈 화면 앱 설치: 안드로이드·PC 크롬은 설치 창으로 묻고, 아이폰은 방법을 안내 ── */
let INSTALL = null;
const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); INSTALL = e; $$('.inst').forEach(x => x.hidden = false); });
addEventListener('appinstalled', () => { INSTALL = null; $$('.inst').forEach(x => x.hidden = true); toast('홈 화면에 앱을 추가했어요'); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
function installCard() {
  if (isApp()) return '';
  const can = INSTALL || isIOS();
  return `<div class="inst g" ${can ? '' : 'hidden'}><div class="r"><img src="icon-192.png" alt="" class="insti"><span class="l"><b>홈 화면에 앱으로 추가</b><small>주소창 없이 앱처럼 열리고, 등·하원 알림도 받을 수 있어요.</small></span><button class="btn sm" data-install>추가</button></div></div>`;
}
async function doInstall() {
  if (INSTALL) { INSTALL.prompt(); const r = await INSTALL.userChoice; if (r.outcome !== 'accepted') toast('다음에 다시 추가할 수 있어요'); INSTALL = null; return; }
  location.hash = '#install';
}
document.addEventListener('click', e => { if (e.target.closest('[data-install]')) doInstall(); });
function noteNudge() {
  const L = missedNotes(); if (!L.length) return '';
  return `<a class="buynote" href="#notes" style="margin-left:4px;border-radius:18px;--red:var(--tint)"><span class="bn-h">🎬 놓친 수업 노트가 올라왔어요</span>${L.slice(0, 3).map(n => `<span><b style="color:var(--tint)">${esc(n.title)}</b> <small style="color:var(--mut)">${esc(n.missed.slice(5).replace('-', '/'))} 결석</small></span>`).join('')}<span class="bn-go">강의 노트 보기 ›</span></a>`;
}
async function vNotes() {
  if (S.role !== 'member' && S.role !== 'admin') { location.hash = '#login'; return; }
  const adm = S.role === 'admin';
  loading();
  try { if (S.role === 'member' && (!S.me || !S.tt)) { const d = await api('home'); cache.set('c_home', d); S.tt = d.tt; S.me = d.me; } await loadNotes(); } catch (e) { return fail(e); }
  const books = notesBooks(), BK = Object.fromEntries(CUR.B.map(b => [b.id, b]));
  const mine = S.role === 'member' ? new Set((CUR.PLAN[curKey(S.me.profile)] || []).map(r => r[0]).concat((S.tt.classes || []).filter(c => c.mine && c.book).map(c => c.book))) : new Set();
  const missed = new Set(missedNotes().map(n => n.nid));
  let f = S.nf || (mine.size ? 'mine' : 'all');
  const draw = () => {
    const L = S.notes.filter(n => f === 'all' || (f === 'mine' ? mine.has(n.book) : n.book === f));
    const by = {}; L.forEach(n => (by[n.book] = by[n.book] || []).push(n));
    const used = [...new Set(S.notes.map(n => n.book))].filter(id => BK[id]);
    $('#view').innerHTML = `<h1 class="lt">강의 노트</h1><p class="sub">빠진 수업은 여기서 따라잡아요. 교재·회차별로 핵심 정리가 올라와요.</p>
      ${adm ? '<div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn sm" id="n-add">+ 노트 쓰기</button></div>' : ''}
      <div class="chips" id="nf" style="margin-top:12px">${S.role === 'member' ? `<button class="chip" data-f="mine" aria-pressed="${f === 'mine'}">내 교재</button>` : ''}<button class="chip" data-f="all" aria-pressed="${f === 'all'}">전체</button>${used.map(id => `<button class="chip" data-f="${id}" aria-pressed="${f === id}">${esc(BK[id].sn)}</button>`).join('')}</div>
      ${Object.keys(by).length ? Object.entries(by).map(([id, ns]) => `<p class="cap" style="margin-top:16px">${esc(BK[id] ? BK[id].n : id)}</p><div class="g">${ns.sort((a, b) => a.seq - b.seq).map(n => `<button class="r" data-n="${esc(n.nid)}"><span class="l"><b>${n.seq}회차 · ${esc(n.title)}</b><small>${esc(n.created.slice(0, 10))}${n.clips.length ? ' · 영상 클립 ' + n.clips.length + '개' : n.video ? ' · 영상' : ''}${n.files.length ? ' · 첨부 ' + n.files.length : ''}</small></span>${missed.has(n.nid) ? '<span class="pill no">결석</span>' : ''}<span class="v">›</span></button>`).join('')}</div>`).join('')
        : `<div class="g"><div class="empty">${f === 'mine' ? '내 교재 노트가 아직 없어요.' : '아직 올라온 노트가 없어요.'}</div></div>`}`;
    $$('#nf [data-f]').forEach(b => b.onclick = () => { f = S.nf = b.dataset.f; draw(); });
    if (adm) $('#n-add').onclick = () => noteForm(null, async () => { await loadNotes(true); draw(); });
  };
  draw();
  $('#view').onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; const n = S.notes.find(x => x.nid === b.dataset.n); if (n) openNote(n, adm ? async () => { await loadNotes(true); draw(); } : null); };
}
function openNote(n, reload) {
  try { const s = JSON.parse(store.get('saem_seen_notes') || '[]'); if (!s.includes(n.nid)) store.set('saem_seen_notes', JSON.stringify([...s, n.nid].slice(-300))); } catch (e) {}
  const b = CUR && CUR.B.find(x => x.id === n.book), id = ytId(n.video);
  const src = (s, e, auto) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1${s ? '&start=' + Math.floor(s) : ''}${e ? '&end=' + Math.floor(e) : ''}${auto ? '&autoplay=1' : ''}`;
  const s = sheet(`${n.seq}회차 · ${n.title}`, `<p class="cap" style="margin-top:0">${esc(b ? b.n : n.book)}</p>
    ${id ? `<div class="yt"><iframe id="yt" src="${src(0, 0)}" title="강의 영상" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>` : ''}
    ${n.clips.length ? `<p class="cap">구간별로 보기</p><div class="g">${n.clips.map((c, i) => `<button class="r" data-clip="${i}"><span class="l"><b>${esc(c.t)}</b><small>${tStr(c.s)} ~ ${tStr(c.e)}</small></span><span class="v">▶</span></button>`).join('')}</div>` : ''}
    ${n.body ? `<p class="cap">핵심 정리</p><div class="g"><div class="post">${linkify(n.body)}</div></div>` : ''}
    ${n.files.length ? `<p class="cap">첨부</p><div class="g">${n.files.map(f => `<button class="r" data-f="${esc(f.fid)}"><span class="l">${esc(f.name)}</span><span class="v" style="color:var(--tint)">받기</span></button>`).join('')}</div>` : ''}
    ${reload ? '<div style="display:flex;gap:8px;margin-top:18px"><button class="btn sec" data-ne>수정</button><button class="btn danger" data-nd>삭제</button></div>' : ''}`);
  s.el.addEventListener('click', async e => {
    const c = e.target.closest('[data-clip]'); if (c) { const x = n.clips[+c.dataset.clip]; $('#yt', s.el).src = src(x.s, x.e, true); $('#yt', s.el).scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    if (e.target.closest('[data-ne]')) { s.close(); noteForm(n, reload); return; }
    if (e.target.closest('[data-nd]')) { if (!await ask('이 노트를 지울까요?', '삭제', true)) return; try { await api('noteDelete', { nid: n.nid }); s.close(); reload && reload(); } catch (x) { toast(x.message); } return; }
    const f = e.target.closest('[data-f]'); if (!f) return;
    try { toast('받는 중…'); await download(f.dataset.f); } catch (x) { toast(x.message); }
  });
}
function noteForm(n, done, pre) {
  const books = notesBooks(), P0 = n || pre || null;
  const s = sheet(n ? '노트 수정' : '강의 노트 쓰기', `<div class="g">
    <div class="r"><label for="n-book">교재</label><select id="n-book">${opt(books.map(b => [b.id, b.sn]), P0 ? P0.book : '')}</select></div>
    <div class="r"><label for="n-seq">회차</label><input id="n-seq" type="number" min="1" max="60" value="${P0 ? P0.seq : 1}"></div>
    <div class="r"><label for="n-title">제목</label><input id="n-title" value="${esc(P0 ? P0.title || '' : '')}" placeholder="예: 화자의 정서와 태도"></div>
    <div class="r col"><label for="n-body">핵심 정리</label><textarea id="n-body" style="min-height:140px" placeholder="링크를 붙이면 누를 수 있게 보여요.">${esc(n ? n.body : '')}</textarea></div>
    <div class="r"><label for="n-video">유튜브 주소</label><input id="n-video" value="${esc(n ? n.video : '')}" placeholder="https://youtu.be/…" autocapitalize="none"></div>
    <div class="r col"><label for="n-clips">클립 (한 줄에 하나)</label><textarea id="n-clips" style="min-height:110px;font-family:ui-monospace,monospace;font-size:14px" placeholder="12:30-18:10 화자의 정서와 태도&#10;1:02:05-1:10:00 기출 풀이">${esc(n ? n.clips.map(c => `${tStr(c.s)}-${tStr(c.e)} ${c.t}`).join('\n') : '')}</textarea></div></div>
    <p class="foot">회차: EBS 교재는 ‘이번 주’에 보이는 주차 번호(예: 6/13주 → 6), 특강은 회차 번호예요. 결석한 학생에게는 이 노트가 자동으로 알림돼요. Claude에게 SRT 자막을 주면 클립 줄을 만들어 드려요.</p>
    ${n && n.files.length ? `<p class="cap">첨부 · 지울 파일을 고르세요</p><div class="g">${n.files.map(f => `<label class="r" style="cursor:pointer"><span class="l">${esc(f.name)}</span><input type="checkbox" class="rmf" value="${esc(f.fid)}" style="width:auto;flex:none"></label>`).join('')}</div>` : ''}
    <div class="g" style="margin-top:12px"><div class="r col"><label for="n-f">${n ? '첨부 추가' : '첨부'} (판서 사진·학습지, 각 20MB)</label><input id="n-f" type="file" multiple style="text-align:left"></div></div>`,
    { saveText: n ? '저장' : '올리기', save: async v => {
      const clips = $('#n-clips', v).value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^([\d:]+)\s*[-~]\s*([\d:]+)\s*(.*)$/); if (!m) throw new Error('클립 줄을 확인해 주세요: ' + l); const a = tSec(m[1]), b = tSec(m[2]); if (!(b > a)) throw new Error('끝 시간이 시작보다 늦어야 해요: ' + l); return { s: a, e: b, t: m[3] || '구간' }; });
      const fs = [...$('#n-f', v).files]; if (fs.some(f => f.size > 20 * 1024 * 1024)) throw new Error('20MB가 넘는 파일이 있어요.');
      const files = await packFiles(fs);
      await api('noteSave', { nid: n ? n.nid : '', book: $('#n-book', v).value, seq: +$('#n-seq', v).value, title: $('#n-title', v).value, body: $('#n-body', v).value, video: $('#n-video', v).value.trim(), clips, files, remove: $$('.rmf:checked', v).map(i => i.value) });
      toast(n ? '고쳤어요' : '올렸어요'); done && done();
    } });
  return s;
}

/* ── 수강 규정 (공개) ── */
async function vRules() {
  if (!S.tt) { try { S.tt = S.role === 'admin' && S.adm ? S.adm.tt : (cache.get('c_home') || {}).tt || await api('public'); } catch (e) {} }
  const st = (S.tt && S.tt.settings) || {}, r초 = +st['rate_초'] || 210, r중 = +st['rate_중'] || 235, mat = +st.material || 10000, m4 = 4 * 4 * 60;
  $('#view').innerHTML = `<h1 class="lt">수강 규정</h1><p class="sub">샘이 깊은 국어 교습소의 교습비와 수업 운영 안내예요.</p>
    <h2 class="hd">교습비</h2><div class="g">
      <div class="r"><span class="l"><b>초등</b><small>주 4시간 · 4주 기준 예) ${won(r초 * m4)}</small></span><span class="v">분당 ${r초}원</span></div>
      <div class="r"><span class="l"><b>중등</b><small>주 4시간 · 4주 기준 예) ${won(r중 * m4)}</small></span><span class="v">분당 ${r중}원</span></div>
      <div class="r"><span class="l"><b>고등</b><small>특강 별도</small></span><span class="v">월 300,000원</span></div>
      <div class="r"><span class="l"><b>수행평가 글쓰기</b><small>재료비 별도</small></span><span class="v">시간당 ${won(mat)}</span></div></div>
    <p class="foot">교재비는 별도예요. 학년별 교재는 마이페이지 ‘내 교재’에서 확인하고 직접 구입해 주세요.</p>
    <h2 class="hd">납부</h2><div class="g">
      <div class="r"><span class="l">방식</span><span class="v">후불 · 지난 달 수업분</span></div>
      <div class="r"><span class="l">납부일</span><span class="v">매달 5일</span></div>
      <div class="r"><span class="l">납부 방법</span><span class="v" style="color:var(--mut)">준비 중</span></div></div>
    <h2 class="hd">출결과 청구</h2><div class="g"><div class="post">• 출석한 수업만 청구하고, 결석한 수업은 청구하지 않아요.
• 지각·조퇴를 해도 수업 시간 전체로 계산해요.
• 결석했다면 마이페이지에서 보강을 요청할 수 있어요. 보강을 받으면 그 시간만큼 청구해요.
• 반 전체가 빠진 EBS 선행 진도는 다시 하지 않고 다음으로 넘어가요. 빠진 내용은 ‘강의 노트’로 따라잡아요.
• 특강은 반 전체가 쉬면 진도를 한 주 미뤄요.</div></div>
    <h2 class="hd">쉬는 주</h2><div class="g"><div class="post">• 1년에 4주를 쉬어요: 설 연휴 주, 추석 연휴 주, 여름 휴가 1주, 겨울 휴가 1주.
• 쉬는 주에는 수업과 청구가 없어요. 날짜는 ‘연간 계획표’와 ‘이번 주’에서 미리 알려 드려요.
• 대체공휴일에는 정상 수업해요.
• 학교 시험 기간 6주 동안은 4시간 중 2시간을 학교별 내신으로 진행해요.</div></div>
    <h2 class="hd">교습소</h2><div class="g">
      <div class="r"><span class="l">상호</span><span class="v">샘이 깊은 국어 교습소</span></div>
      <div class="r"><span class="l">대표</span><span class="v">최진영</span></div>
      <div class="r"><span class="l">교습소 등록번호</span><span class="v" style="color:var(--mut)">등록 예정</span></div>
      <div class="r"><span class="l">주소</span><span class="v" style="text-align:right">경기 안양시 동안구 부림로 48<br>초원아파트 상가동 302호</span></div>
      <div class="r"><span class="l">전화</span><span class="v">010-3707-0531</span></div></div>`;
}


/* ── 수업 준비 (관리자 할 일): 시간표 × 연간 계획 ── */
async function aPrep(el) {
  if (!CUR) { el.innerHTML = '<div class="g"><div class="empty">curriculum.js를 불러오지 못했어요.</div></div>'; return; }
  const A = S.adm, tt = A.tt, now = new Date(), BK = Object.fromEntries(CUR.B.map(b => [b.id, b]));
  let done = []; try { done = JSON.parse((A.settings || {}).prep_done || '[]'); } catch (e) {}
  const mem = Object.fromEntries(A.members.map(m => [m.id, m]));
  const live = c => (!c.to || c.to >= ds(now));
  const keyOf = (m, y) => { const k = gradeKey(m); return y > now.getFullYear() ? nextKey(k) || k : k; };
  const wk0 = mon(now), weeks = [0, 1].map(i => { const a = new Date(wk0); a.setDate(a.getDate() + 7 * i); const z = new Date(a); z.setDate(z.getDate() + 6); return { a, z, i }; });
  const plans = {}; const YPf = y => plans[y] || (plans[y] = yearPlan(y));
  const pageOf = (b, parts, n) => { const U = unitsOf(b, parts).length; return b.pg && U ? Math.max(1, Math.round(b.pg * n / U)) : 0; };
  const chip = c => `<span class="pchip">${esc(c.day)} ${esc(c.start)} ${esc(c.title)}</span>`;
  const items = [];   // {sec, key, html}
  // 1) 주별 예습: EBS(교재·분량별로 묶음)
  weeks.forEach(W => {
    const y = W.a.getFullYear(), YP = YPf(y), wi = YP.W.findIndex(d => ds(d) === ds(W.a));
    const G = {};
    A.classes.filter(c => (c.type === 'e' || c.type === 'ne') && live(c) && c.term !== 'next').forEach(c => {
      if (c.cur) { const X = classPlan(c, { id: '' }), x = X && wi > -1 && X[wi]; if (!x) return; const gk = x.rest ? 'rest' : x.b.id + '|' + (x.review ? 'review' : x.units.map(u => u.t).join('|')); (G[gk] = G[gk] || { x, k: c.cur, cs: new Set(), ks: new Set() }).cs.add(c); G[gk].ks.add(c.cur); return; }
      const ks = c.cur ? [c.cur] : [...new Set(String(c.members || '').split(',').map(s => mem[s.trim()]).filter(Boolean).map(m => keyOf(m, y)))];
      ks.forEach(k => {
        const x = wi > -1 && YP.plan[k] && YP.plan[k][wi]; if (!x) return;
        const gk = x.rest ? 'rest' : x.b.id + '|' + (x.review ? 'review' : x.units.map(u => u.t).join('|'));
        (G[gk] = G[gk] || { x, k, cs: new Set(), ks: new Set() }).cs.add(c); G[gk].ks.add(k);
      });
    });
    Object.entries(G).forEach(([gk, g]) => {
      const x = g.x, cs = [...g.cs];
      if (x.rest) { items.push({ sec: W.i, kind: '쉼', key: '', html: `<b>쉬는 주 · ${esc(x.rest)}</b><small>수업 없음</small>` }); return; }
      const row = CUR.PLAN[g.k].find(r => r[0] === x.b.id), pg = x.review ? 0 : pageOf(x.b, row && row[3], x.units.length);
      items.push({ sec: W.i, kind: '예습', key: `w:${ds(W.a)}:${gk}`.slice(0, 120), html: `<b>${esc(x.b.sn)} · ${x.review ? '복습·단원 평가 준비' : esc(x.units.map(u => u.t).join(', '))}</b><small>${[...g.ks].join('·')} · ${x.j}/${x.of}주${pg ? ` · 약 ${pg}쪽` : ''}${x.ov ? ' · 📌 ' + esc(x.ov) : ''}</small><span class="pchips">${cs.map(chip).join('')}</span>` });
    });
    // 특강 회차
    spGroups(tt).forEach(g => {
      g.ss.filter(s => s.d >= W.a && s.d <= new Date(W.z.getTime() + 864e5 - 1)).forEach(s => items.push({ sec: W.i, kind: '특강', key: `s:${g.cs[0].cid}:${s.n}`, html: `<b>${esc(g.title)} · ${s.n}회차</b><small>${s.d.getMonth() + 1}/${s.d.getDate()}(${s.c.day}) ${esc(s.c.start)}${s.units.length ? ' · ' + esc(s.units.map(u => u.t).join(', ')) : ''}${g.b && s.units.length ? ` · 약 ${pageOf(g.b, null, s.units.length)}쪽` : ''}</small>` }));
      g.skip.filter(s => s.d >= W.a && s.d <= W.z).forEach(s => items.push({ sec: W.i, kind: '특강', key: '', html: `<b>${esc(g.title)} · 휴강</b><small>${s.d.getMonth() + 1}/${s.d.getDate()}(${s.c.day}) ${esc(s.why)} · 진도 한 주 밀림</small>` }));
    });
    // 결석 알림
    (A.absences || []).filter(x => x.date >= ds(W.a) && x.date <= ds(W.z)).forEach(x => { const m = mem[x.id];
      items.push({ sec: W.i, kind: '결석', key: '', html: `<b>결석 · ${esc(m ? m.name : x.id)}</b><small>${esc(x.date.slice(5).replace('-', '/'))}(${esc(dayOf(x.date))}) ${esc(x.start)} ${esc(x.title)}${x.reason ? ' · ' + esc(x.reason) : ''}${x.mid ? ' · 보강 신청함' : ''}</small>` }); });
    // 보강
    (A.makeups || []).filter(x => x.status === '승인' && x.date >= ds(W.a) && x.date <= ds(W.z)).forEach(x => { const m = mem[x.id];
      items.push({ sec: W.i, kind: '보강', key: `m:${x.mid}`, html: `<b>보강 · ${esc(m ? m.name : x.id)}</b><small>${esc(x.date.slice(5).replace('-', '/'))}(${esc(dayOf(x.date))}) ${esc(x.start)}–${esc(x.end)} · ${esc(TY[x.type] || '')}${x.memo ? ' · ' + esc(x.memo) : ''}</small>` }); });
  });
  // 2) 선생님용 교재 구입: 4주 안에 새로 시작하는 교재
  const buy = {};
  for (let i = 0; i < 5; i++) {
    const a = new Date(wk0); a.setDate(a.getDate() + 7 * i); const y = a.getFullYear(), YP = YPf(y), wi = YP.W.findIndex(d => ds(d) === ds(a));
    A.classes.filter(c => (c.type === 'e' || c.type === 'ne') && live(c)).forEach(c => String(c.members || '').split(',').map(s => mem[s.trim()]).filter(Boolean).forEach(m => {
      const k = keyOf(m, y), x = wi > -1 && YP.plan[k] && YP.plan[k][wi];
      if (x && !x.rest && x.j === 1) (buy[x.b.id] = buy[x.b.id] || { b: x.b, a, ks: new Set() }).ks.add(k);
    }));
  }
  spGroups(tt).forEach(g => { if (g.b && g.ss[0] && g.ss[0].d >= wk0 && (g.ss[0].d - wk0) < 35 * 864e5) (buy[g.b.id] = buy[g.b.id] || { b: g.b, a: g.ss[0].d, ks: new Set() }).ks.add(g.title); });
  Object.values(buy).forEach(v => items.push({ sec: 'buy', kind: '구입', key: `b:${v.b.id}:${v.a.getFullYear()}`, html: `<b>${esc(v.b.n)}</b><small>${fmtD(v.a)} 주 시작 · ${[...v.ks].join(', ')}${v.b.st && !v.b.u ? ' · ' + esc(v.b.st) : ''}</small>${v.b.u ? `<a class="pbuy" href="${buyUrl(v.b)}" target="_blank" rel="noopener">네이버 최저가 ›</a>` : ''}` }));
  el.innerHTML = '<div class="spin"></div>';
  // 3) 강의 노트: 최근 2주 결석이 있는 수업 중 노트 없는 회차
  let att = [];
  try { const ms = [ym(), shiftMonth(ym(), -1)]; const r = await Promise.all(ms.map(month => api('attendanceList', { month }))); att = r.flatMap(d => d.rows); if (!S.notes) await loadNotes(); } catch (e) {}
  const came = new Set(att.filter(a => a['in']).map(a => a.id + '|' + a.date)), noteKey = new Set((S.notes || []).map(n => n.book + '|' + n.seq)), seenN = {};
  for (let i = 1; i <= 14; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i); const dd = ds(d), dw = '일월화수목금토'[d.getDay()], y = d.getFullYear(), YP = YPf(y), wi = YP.W.findIndex(w => ds(w) === ds(mon(d)));
    A.classes.filter(c => c.day === dw && (!c.from || c.from <= dd) && (!c.to || dd <= c.to)).forEach(c => {
      const ids = String(c.members || '').split(',').map(s => s.trim()).filter(Boolean), abs = ids.filter(id => !came.has(id + '|' + dd)); if (!abs.length || abs.length === ids.length && !att.some(a => a.date === dd)) return;
      let book = '', seq = 0;
      if (c.type === 'e' || c.type === 'ne') { const m = mem[abs[0]]; const x = m && wi > -1 && YP.plan[keyOf(m, y)] && YP.plan[keyOf(m, y)][wi]; if (!x || x.rest || x.review) return; book = x.b.id; seq = x.j; }
      else if (c.type === 's') { const g = spGroups(tt).find(g => g.cs.some(z => z.cid === c.cid)), s = g && g.ss.find(s => ds(s.d) === dd); if (!s || !g.b) return; book = g.b.id; seq = s.n; }
      else return;
      if (noteKey.has(book + '|' + seq) || seenN[book + '|' + seq]) return; seenN[book + '|' + seq] = 1;
      items.push({ sec: 'note', kind: '노트', key: `n:${book}:${seq}`, book, seq, html: `<b>${esc(BK[book] ? BK[book].sn : book)} ${seq}회차 노트</b><small>${dd.slice(5).replace('-', '/')}(${dw}) ${esc(c.title)} · 결석 ${abs.map(id => mem[id] ? mem[id].name : id).join(', ')}</small><button class="btn sm sec" data-wn="${esc(book)}|${seq}">노트 쓰기</button>` });
    });
  }
  const draw = () => {
    const box = (sec, title, sub) => { const L = items.filter(x => x.sec === sec).sort((a, b) => done.includes(a.key) - done.includes(b.key)); const left = L.filter(x => x.key && !done.includes(x.key)).length;
      return `<h2 class="hd">${title}${left ? ` <span class="pill no">${left}</span>` : ''}<span class="sp"></span><small style="font-weight:500;color:var(--mut);font-size:13px">${sub || ''}</small></h2><div class="g">${L.length ? L.map(x => `<div class="r prep${done.includes(x.key) ? ' done' : ''}">${x.key ? `<input type="checkbox" data-pk="${esc(x.key)}" ${done.includes(x.key) ? 'checked' : ''} aria-label="완료">` : '<span style="width:22px;flex:none"></span>'}<span class="l"><span class="pkd">${x.kind}</span>${x.html}</span></div>`).join('') : '<div class="empty">할 일이 없어요.</div>'}</div>`; };
    el.innerHTML = `<div class="hd">수업 준비<span class="sp"></span><small style="font-weight:500;color:var(--mut);font-size:13px">시간표의 학생 학년 × 연간 계획 기준</small></div>
      ${box(0, '이번 주', `${fmtD(weeks[0].a)} ~ ${fmtD(weeks[0].z)}`)}${box(1, '다음 주', `${fmtD(weeks[1].a)} ~ ${fmtD(weeks[1].z)}`)}
      ${box('buy', '교재 구입', '4주 안에 시작하는 교재')}${box('note', '강의 노트 작성', '최근 2주 결석 · 노트 없는 회차')}
      <p class="foot">예습 분량의 쪽수는 교재 전체 쪽수를 목차 수로 나눈 대략값이에요. 체크는 서버에 저장돼서 어느 기기에서 봐도 같아요.</p>`;
  };
  draw();
  el.onclick = async e => {
    const wn = e.target.closest('[data-wn]'); if (wn) { const [book, seq] = wn.dataset.wn.split('|'); noteForm(null, async () => { await loadNotes(true); aPrep(el); }, { book, seq: +seq, title: '' }); return; }
    const cb = e.target.closest('[data-pk]'); if (!cb) return;
    cb.disabled = true;
    try { const r = await api('prepToggle', { key: cb.dataset.pk, done: cb.checked }); done = r.done; A.settings = A.settings || {}; A.settings.prep_done = JSON.stringify(done); cache.set('c_adm', A); draw(); }
    catch (x) { toast(x.message); cb.checked = !cb.checked; cb.disabled = false; }
  };
}

/* ── API ── */
async function api(action, data = {}) {
  if (action === 'home') {   // 서버가 예전 버전이어도 동작하도록
    try { return await api1('home', data); }
    catch (e) { if (!/알 수 없는 요청/.test(e.message)) throw e; const [t, m] = await Promise.all([api1('timetable'), api1('me', data)]); return { tt: t, me: m }; }
  }
  return api1(action, data);
}
/* 서버를 기다리는 동안: 위쪽 진행 막대 + 0.4초 넘으면 '불러오는 중…' */
const NET = { n: 0, t: 0 };
function netStart() {
  if (NET.n++ === 0) {
    document.body.classList.add('net');
    clearTimeout(NET.t); NET.t = setTimeout(() => { if (NET.n > 0) document.body.classList.add('net-slow'); }, 400);
  }
}
function netEnd() { if (--NET.n <= 0) { NET.n = 0; clearTimeout(NET.t); document.body.classList.remove('net', 'net-slow'); } }
async function api1(action, data = {}) {
  netStart();
  try { return await api0(action, data); } finally { netEnd(); }
}
async function api0(action, data = {}) {
  if (!CFG.api) throw new Error('서버가 아직 연결되지 않았어요. config.js에 주소를 넣어 주세요.');
  const r = await fetch(CFG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: S.token, ...(S.view ? { view: S.view } : {}), ...(S.role === 'member' && S.as && !('as' in data) ? { as: S.as } : {}), ...data }) });
  const j = await r.json();
  if (!j.ok) {
    if (/같은 가족/.test(j.error || '') && S.as && data.as === undefined) { S.as = null; store.set('saem_as', null); return api0(action, data); }
    if (/로그인/.test(j.error || '') && S.token && action !== 'login') { logoutLocal(); location.hash = '#login'; }
    throw new Error(j.error || '문제가 생겼어요.');
  }
  return j;
}
function logoutLocal() { S.view = null; store.set('saem_view', null); S.as = null; store.set('saem_as', null); S.token = S.role = null; S.me = S.adm = null; store.set('saem_t', null); store.set('saem_r', null); ['c_pub', 'c_home', 'c_adm', 'c_board'].forEach(k => store.set(k, null)); }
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
    const b = $('[data-s]', v); if (b.disabled) return; b.disabled = true; b.classList.add('busy'); $('[data-err]', v).textContent = '';
    try { const r = await save(v); if (r !== false) close(); } catch (e) { $('[data-err]', v).textContent = e.message; } finally { b.disabled = false; b.classList.remove('busy'); }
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
const SKEL = '<div class="skel" aria-label="불러오는 중" role="status"><i class="sk-h"></i><i class="sk-s"></i><i class="sk-c"></i><i class="sk-c"></i><i class="sk-c sk-short"></i></div>';
const loading = () => { $('#view').innerHTML = SKEL; };
const fail = e => { $('#view').innerHTML = `<div class="g" style="margin-top:20px"><div class="empty">${esc(e.message)}</div></div>${!CFG.api ? demoNote() : ''}`; };
const demoNote = () => `<div class="banner">아직 신청 명부(구글 시트)와 연결되지 않은 미리보기예요. README의 순서대로 연결하면 로그인·시간표·제안이 모두 작동합니다.</div>`;

/* ── chrome ── */
const ICON = {
  tt: '<rect x="4" y="5.5" width="18" height="16" rx="3"/><path d="M4 10.5h18M9 3.5v4M17 3.5v4"/>',
  pr: '<path d="M5 20.5V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v12.5"/><path d="M3.5 20.5h19M9 12h8M13 8v8"/>',
  nt: '<rect x="5" y="4" width="16" height="18" rx="2.5"/><path d="m11 10.5 4.5 2.5-4.5 2.5z"/>',
  pg: '<path d="M5 21V6.5A2.5 2.5 0 0 1 7.5 4H20v14H7.5A2.5 2.5 0 0 0 5 20.5"/><path d="M10 9h6M10 13h4"/>',
  my: '<circle cx="13" cy="9" r="4"/><path d="M5 22c1.5-4.2 4.5-6 8-6s6.5 1.8 8 6"/>',
  bd: '<path d="M7 3.5h8l5 5v14H7z"/><path d="M15 3.5v5h5M10 13h7M10 17h5"/>',
  ad: '<path d="M13 3.5l7.5 4v6c0 4.4-3.2 7.8-7.5 9-4.3-1.2-7.5-4.6-7.5-9v-6z"/><path d="M9.5 13l2.5 2.5 4.5-5"/>',
  bk: '<path d="M5 5.5h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5zM21 5.5h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
  in: '<path d="M11 5H6v16h5M15 8l5 5-5 5M20 13H10"/>',
  ab: '<circle cx="13" cy="8.5" r="3.8"/><path d="M6 22v-1.5A5.5 5.5 0 0 1 11.5 15h3a5.5 5.5 0 0 1 5.5 5.5V22"/><path d="m13 15 1.2 3.2L13 21l-1.2-2.8z"/>'
};
function chrome(route) {
  const nr = $('#navr');
  const inst = isApp() ? `<a class="lk ins" href="#install" aria-label="알림 설정">🔔</a>` : `<a class="lk ins" href="#install">📲 앱 설치</a>`;
  viewBar();
  if (S.role === 'member' && S.me) nr.innerHTML = `${inst}<a class="me-chip${S.me.profile.photo ? '' : ' np'}" href="#my">${S.me.profile.photo ? `<img src="${S.me.profile.photo}" alt="">` : ''}${esc(S.me.profile.name)}</a>`;
  else if (S.role === 'member') nr.innerHTML = inst;
  else if (S.role === 'admin') { nr.innerHTML = `<a class="me-chip adm" href="#admin"><img src="face-dark.png" alt=""><span>관리자</span></a><a class="me-chip gear${route === 'admin' && S.admTab === 'settings' ? ' on' : ''}" href="#admin/settings" aria-label="설정" title="설정">⚙︎</a><button class="me-chip out" id="navout" style="padding-left:12px">로그아웃</button>`; $('#navout').onclick = async () => { if (!await ask('로그아웃할까요?', '로그아웃')) return; try { await api('logout'); } catch (e) {} logoutLocal(); location.hash = '#home'; chrome('home'); }; }
  else nr.innerHTML = `${inst}<a class="lk" href="#consult">상담</a><a class="me-chip" href="#login" style="padding-left:12px">로그인</a>`;
  const tabs = S.role === 'member' ? [['home', '시간표', 'tt'], ['progress', '이번 주', 'pg'], ['notes', '강의노트', 'nt'], ['apply', '보강·결석', 'pr'], ['my', '마이', 'my'], ['board', '자료실', 'bd'], ['about', '대표 소개', 'ab']]
    : S.role === 'admin' ? [['home', '시간표', 'tt'], ['progress', '이번 주', 'pg'], ['notes', '강의노트', 'nt'], ['admin', '관리', 'ad'], ['board', '자료실', 'bd'], ['about', '대표 소개', 'ab']]
    : [['home', '시간표', 'tt'], ['progress', '이번 주', 'pg'], ['about', '대표 소개', 'ab'], ['login', '로그인', 'in']];
  const due = S.role === 'member' && S.me && toBuy(S.me.profile);
  $('#tab').innerHTML = tabs.map(([r, l, i]) => `<a href="${r === 'books' ? 'books.html' : '#' + r}" class="${r === route ? 'on' : ''}${r === 'my' && due ? ' due bkn' : (r === 'my' && recallNew()) || (r === 'notes' && S.role === 'member' && missedNotes().length) ? ' due' : ''}" ${r === 'my' && due ? `data-n="${due.soon.length}" aria-label="마이, 살 교재 ${due.soon.length}권"` : ''} ${r === route ? 'aria-current="page"' : ''}><svg viewBox="0 0 26 26">${ICON[i]}</svg>${l}</a>`).join('');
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
      h += `<div class="blk t-${type} ${c.mine ? 'me' : ''}" data-cid="${esc(c.cid || '')}" style="top:calc(${top} * var(--rh) + 1px);height:calc(${len} * var(--rh) - 2px)" title="${esc(c.title)} ${c.start}–${c.end}"><b>${esc(name)}</b><span class="tm2">${esc(c.start)}–${esc(c.end)}</span>${c.clinic ? '<br><span class="bd">클리닉 · 외부지문</span>' : ''}</div>`;
    });
    h += '</div>';
  });
  return h + '</div>';
}
const legend = () => `<div class="legend">${['n', 'e', 'ne', 'w', 's'].map(k => `<span class="t-${k}"><i class="sw"></i>${TY[k]}</span>`).join('')}<span><span class="pill cl">클리닉</span> 시험 기간엔 EBS 선행이 내신 클리닉(외부지문)으로</span></div>`;

/* ── views ── */
async function vHome() {
  if (S.role === 'member') { if (!S.notes) loadNotes().then(() => { if (location.hash.replace('#', '') === 'home' || !location.hash) { chrome('home'); drawHome(); } }).catch(() => {}); return swr('c_home', () => api('home'), (d, old) => { S.tt = d.tt; S.me = d.me; chrome('home'); drawHome(); if (!old && !S.bm) { S.bm = 1; boughtMigrate().then(() => { if (/^#?(home)?$/.test(location.hash)) { chrome('home'); drawHome(); } }); } }); }
  if (S.role === 'admin') return swr('c_adm', () => api('adminData'), d => { S.adm = d; S.tt = d.tt; S.tt.counts = d.counts; drawHome(); });
  return swr('c_pub', () => api('public'), d => { S.tt = d; drawHome(); });
}
function whoIn(cid) {
  if (S.role !== 'admin' || !S.adm) return;
  const c = S.adm.classes.find(x => x.cid === cid); if (!c) return;
  const ids = String(c.members || '').split(',').map(s => s.trim()).filter(Boolean), ms = ids.map(id => S.adm.members.find(m => m.id === id)).filter(Boolean);
  const bk = c.type === 's' && CUR && c.book ? CUR.B.find(b => b.id === c.book) : null;
  const s = sheet(c.title || TY[c.type], `<div class="g"><div class="r"><span class="l">${esc(c.day)}요일 ${esc(c.start)}–${esc(c.end)}<small>${esc(TY[c.type] || '')}${bk ? ' · ' + esc(bk.sn) : ''}${c.cur ? ' · ' + esc(c.cur) + ' 과정' + (c.book && CUR && CUR.B.find(b => b.id === c.book) ? ' ' + esc(CUR.B.find(b => b.id === c.book).sn) : '') : ''}${c.from ? ' · ' + esc(c.from) + ' 시작' : ''}${c.to ? ' · ' + esc(c.to) + ' 종료' : ''}</small></span></div></div>
    <p class="cap">듣는 학생 ${ms.length}명</p><div class="g">${ms.length ? ms.map(m => `<div class="r"><span class="l"><b>${esc(m.name)}</b>${sibs(m).length ? ` <span class="pill sib">${relOf(m)} ${esc(sibs(m).map(x => x.name).join('·'))}</span>` : ''}<small>${esc(m.label)}${m.phone ? ' · ' + esc(m.phone) : ''}</small></span><span class="v">${esc(m.status || '재원')}</span></div>`).join('') : '<div class="empty">아직 학생이 없어요.</div>'}</div>
    ${c.type === 's' ? `<p class="cap">반 전체 휴강 · 진도를 한 주 미뤄요</p><div class="g">${(S.adm.cancels || []).filter(x => x.cid === c.cid).map(x => `<div class="r"><span class="l">${esc(x.date)} (${esc(dayOf(x.date))})<small>${esc(x.memo || '휴강')}</small></span><button class="btn sm sec" data-cxd="${x.idx}">되돌리기</button></div>`).join('')}
      <div class="r"><input id="cx-date" type="date" aria-label="휴강 날짜" style="text-align:left"><button class="btn sm" id="cx-add">휴강 넣기</button></div></div><p class="foot">${esc(c.day)}요일 날짜를 골라 주세요. 쉬는 주(연간 계획)는 따로 넣지 않아도 자동으로 빠져요.</p>` : ''}
    <button class="btn sec" id="who-edit" style="margin-top:16px">수업 수정</button>`);
  $('#who-edit', s.el).onclick = () => { s.close(); classForm(c); };
  const reW = async () => { S.adm = await api('adminData'); S.tt = S.adm.tt; cache.set('c_adm', S.adm); s.close(); drawHome(); whoIn(cid); };
  const ca = $('#cx-add', s.el); if (ca) ca.onclick = async () => { try { await api('cancelAdd', { cid, date: $('#cx-date', s.el).value }); toast('휴강으로 넣었어요'); await reW(); } catch (e) { toast(e.message); } };
  $$('[data-cxd]', s.el).forEach(b => b.onclick = async () => { try { await api('cancelDelete', { idx: b.dataset.cxd }); await reW(); } catch (e) { toast(e.message); } });
}
function drawHome() {
  const tt = S.tt, isM = S.role === 'member', writeOpen = tt.today >= tt.settings.writingOpen;
  const focusOn = !!$('#fseg [data-v="me"][aria-pressed="true"]');
  const htab = S.htab || 'tt';
  const showNext = !!(tt.nextInfo && tt.nextInfo.show && (tt.next || []).length), onNext = showNext && S.hterm === 'next', gt = onNext ? { ...tt, classes: tt.next } : tt;
  $('#view').innerHTML = `${heroBand(isM)}
    ${isM ? kidBar() : ''}
    ${isM ? recallNudge() + '<div id="schn"></div>' + buyNote(S.me.profile) + nsNote(S.me) + noteNudge() + '<div id="hpush" class="hpush"></div>' : ''}
    <div class="hsw" role="tablist" aria-label="시간표와 교재"><button role="tab" data-ht="tt" aria-selected="${htab === 'tt'}">시간표</button><button role="tab" data-ht="bk" aria-selected="${htab === 'bk'}">교재</button></div>
    <div id="hp-tt" ${htab === 'tt' ? '' : 'hidden'}>
    <div class="notice t-w" style="margin:0 0 14px">✎ 수행평가 대비 글쓰기 — 국어 교과 수행평가만 준비해요. ${writeOpen ? '지금 신청할 수 있어요.' : esc(+tt.settings.writingOpen.slice(5, 7) + '월 ' + +tt.settings.writingOpen.slice(8, 10) + '일부터 신청 · 학기 중에만 운영')}</div>
    ${showNext ? `<div class="chips" id="tseg" style="margin:0 0 10px"><button class="chip" data-tm="now" aria-pressed="${!onNext}">지금 학기</button><button class="chip" data-tm="next" aria-pressed="${onNext}">다음 학기${tt.nextInfo.start ? ` <small class="bcn">${+tt.nextInfo.start.slice(5, 7)}월~</small>` : ''}</button></div>` : ''}
    ${isM ? '<div id="fseg" style="margin:0 0 12px"></div>' : ''}
    <div id="grid">${ttGrid(gt, { focus: focusOn })}</div>${legend()}${isM && tt.classes.some(c => c.mine) ? '<p class="foot" style="margin-top:6px">우리 아이 수업을 누르면 같은 반 친구를 볼 수 있어요.</p>' : ''}
    ${isM ? `<button class="btn" style="margin-top:22px" onclick="location.hash='#propose'">빈 시간에 수업 제안하기</button>` : S.role === 'admin' ? '' : `<button class="btn" style="margin-top:22px" onclick="location.hash='#login'">로그인하고 시간 제안하기</button><p class="foot">아이디와 비밀번호는 등록하면 선생님이 직접 알려드려요.</p>`}
    </div>
    <div id="hp-bk" ${htab === 'bk' ? '' : 'hidden'}></div>
    ${S.role && +(store.get('saem_inst_n') || 0) < 6 ? `<div style="margin-top:22px">${installCard()}</div>` : ''}
    ${!CFG.api ? demoNote() : ''}`;
  if (S.role && !isApp()) store.set('saem_inst_n', String(+(store.get('saem_inst_n') || 0) + 1));
  heroSnow(); if (isM) { schoolNudge($('#schn')); homePushNudge($('#hpush')); }
  $$('.hsw [data-ht]').forEach(b => b.onclick = () => { S.htab = b.dataset.ht; $$('.hsw [data-ht]').forEach(x => x.setAttribute('aria-selected', x === b)); $('#hp-tt').hidden = S.htab !== 'tt'; $('#hp-bk').hidden = S.htab !== 'bk'; if (S.htab === 'bk') bookShelf($('#hp-bk')); });
  if (htab === 'bk') bookShelf($('#hp-bk'));
  if (S.role === 'admin') $('#grid').onclick = e => { const b = e.target.closest('.blk[data-cid]'); if (b) whoIn(b.dataset.cid); };
  if (isM) $('#grid').onclick = e => { const b = e.target.closest('.blk[data-cid]'); if (!b) return; const c = gt.classes.find(x => x.cid === b.dataset.cid); if (c && c.mine) matesSheet(c); };
  if (showNext) $('#tseg').onclick = e => { const b = e.target.closest('[data-tm]'); if (!b) return; S.hterm = b.dataset.tm; drawHome(); };
  if (isM) seg($('#fseg'), [['all', '전체 시간표'], ['me', '우리 아이 시간표']], focusOn ? 'me' : 'all', v => {
    $('#grid .tt').classList.toggle('focus', v === 'me');
    if (v === 'me' && !gt.classes.some(c => c.mine)) toast('아직 확정된 수업이 없어요');
  });
}

function vLogin() {
  if (S.role) { location.hash = S.role === 'admin' ? '#admin' : '#home'; return; }
  $('#view').innerHTML = `<div class="login">
    <img class="face" src="face-dark.png" alt="">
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
      S.token = r.token; S.role = r.role; store.set('saem_t', r.token); store.set('saem_r', r.role); S.as = null; store.set('saem_as', null);
      if (r.role === 'member') { const d = await api('home'); S.tt = d.tt; S.me = d.me; S.bm = 1; await boughtMigrate(); cache.set('c_home', d); }
      else { const d = await api('adminData'); cache.set('c_adm', d); S.adm = d; }
      location.hash = r.role === 'admin' ? '#admin' : '#home'; setTimeout(pushAuto, 1500);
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
  seg($('#tseg'), [['n', '내신'], ['e', 'EBS 선행'], ['s', '특강'], ['w', '글쓰기']], type, v => { type = v; dur = v === 'w' ? 1 : 2; wbox(); $('#seats').classList.toggle('t-w', v === 'w'); });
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

const MYTABS = [['rc', '백지 복습'], ['rp', '리포트'], ['bk', '교재'], ['hs', '수강 이력'], ['fee', '수강료'], ['att', '출결'], ['acc', '내 정보']];
async function vMy() {
  if (S.role !== 'member') { location.hash = '#login'; return; }
  if (location.hash === '#my/recall') S.myTab = 'rc';
  if (S.goBooks) S.myTab = 'bk';
  if (!MYTABS.some(t => t[0] === S.myTab)) S.myTab = 'rc';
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
      ${kidBar()}<div class="hero"><button class="avb" id="avb" aria-label="프로필 사진 바꾸기">${avatar(p, 72)}<span class="avc">사진</span></button>
      <div><div style="font-size:22px;font-weight:800">${esc(p.name)}</div><div class="sub" style="margin:0">${esc(p.label)} · ${esc(p.id)}</div></div></div>
      ${noteNudge()}
      <div class="chips mytabs" id="mytabs" role="tablist">${MYTABS.map(([k, l]) => `<button class="chip" role="tab" data-mt="${k}" aria-pressed="${k === S.myTab}">${l}${k === 'bk' && toBuy(p) ? ` <span class="cnt hot">${toBuy(p).soon.length}</span>` : ''}</button>`).join('')}</div>
      <div data-pane="rc"><div id="myrc"></div></div>
      <div data-pane="rp"><div id="myrp"></div></div>
      <div data-pane="bk">${me.naesin && me.naesin.exams && me.naesin.exams.length ? `<h2 class="hd">내신 시험 대비</h2>${naesinCards(p, me.naesin, true)}` : ''}${myBooks(p)}</div>
      <div data-pane="hs">${myCourses(me)}</div>
      <div data-pane="fee"><h2 class="hd">예상 수강료<span class="sp"></span><button class="btn sm sec" data-mo="-1" aria-label="이전 달">‹</button><span style="font-size:16px;font-variant-numeric:tabular-nums">${month.replace('-', '. ')}</span><button class="btn sm sec" data-mo="1" aria-label="다음 달">›</button></h2>
      ${payStatus(me, E.month)}${famTotal(me, E)}<div class="g"><div class="r"><span class="l"><span class="big">${E.total.toLocaleString('ko-KR')}<small> 원</small></span><small style="margin-top:4px">출석 ${E.hours}시간 × 시간당 ${won(E.rate)}${E.lines.some(l => l.type === 'w' && l.amount) ? ` (글쓰기는 재료비 ${won(E.material)} 추가)` : ''}</small></span></div></div>
      <p class="foot">예상 금액이에요. 실제 청구는 선생님이 확인한 뒤 다음 달 초에 안내드려요. 수업에 늦거나 일찍 가도 수업 시간 전체로 계산해요.</p>
      <p class="cap">${month.slice(5).replace(/^0/, '')}월 수업</p>
      <div class="g">${lines.length ? lines.map(l => `<div class="r t-${l.clinic ? 'n' : l.type}"><i class="sw"></i><span class="l">${esc(l.date.slice(5).replace('-', '/'))} (${esc(l.day)}) ${esc(l.title)}${l.clinic ? ' <span class="pill cl">클리닉</span>' : ''}${l.extra ? ' <span class="pill">추가</span>' : ''}<small>${l.attended ? `등원 ${esc(l.in || '-')} · 하원 ${esc(l.out || '-')}` : (l.date <= today() ? '결석 · 청구 안 함' : '예정')}</small></span><span class="v">${l.amount ? won(l.amount) : '–'}</span></div>`).join('') : '<div class="empty">이 달에는 수업이 없어요.</div>'}</div>
      </div><div data-pane="att"><h2 class="hd">출결 기록</h2>
      <div class="g">${me.attendance.length ? me.attendance.slice(0, 40).map(a => `<div class="r"><span class="l">${esc(a.date.slice(2).replace(/-/g, '/'))} (${esc(a.day)})</span><span class="v">등원 ${esc(a.in || '-')} · 하원 ${a.out ? esc(a.out) : '<span style="color:var(--amber)">미기록</span>'}</span></div>`).join('') : '<div class="empty">아직 출결 기록이 없어요.</div>'}</div>
      </div><div data-pane="acc"><h2 class="hd">앱 알림</h2><div id="mypush"></div>
      <h2 class="hd">내 정보<span class="sp"></span><button class="btn sm" id="pfe">수정</button></h2>
      <div class="g"><div class="r"><span class="l">학년</span><span class="v">${esc(p.label || '미입력')}</span></div><div class="r"><span class="l">학교</span><span class="v">${esc(p.school || '미입력')}</span></div>
      <div class="r"><span class="l">주소</span><span class="v" style="text-align:right">${esc(p.address || '미입력')}</span></div><div class="r"><span class="l">교과서 출판사</span><span class="v">${esc(p.publisher || '미입력')}</span></div></div>
      <p class="foot">학교, 학년, 주소, 교과서 출판사는 직접 고칠 수 있어요. 이름이나 연락처를 바꾸려면 선생님께 말씀해 주세요.</p>
      <h2 class="hd">계정</h2><div class="g"><button class="r" id="out"><span class="l" style="color:var(--red)">로그아웃</span></button></div></div>`;
    hscroll($('#mytabs'), 'mytabs');
    const showPane = () => $$('[data-pane]').forEach(x => x.hidden = x.dataset.pane !== S.myTab);
    showPane();
    $('#mytabs').onclick = e => { const b = e.target.closest('[data-mt]'); if (!b) return; S.myTab = b.dataset.mt; $$('#mytabs [data-mt]').forEach(x => x.setAttribute('aria-pressed', x === b)); showPane(); };
    $$('[data-mo]').forEach(b => b.onclick = () => { month = S.month = shiftMonth(month, +b.dataset.mo); draw(); });
    myRecall($('#myrc')); myReport($('#myrp'));
    S.goBooks = false;
    $('#avb').onclick = async () => { try { const data = await pickPhoto(); if (!data) return; toast('사진을 올리는 중…'); const r = await api('avatarSave', { data }); S.me.profile.photo = r.photo; cache.set('c_me_' + month, S.me); const h = cache.get('c_home'); if (h) { h.me.profile.photo = r.photo; cache.set('c_home', h); } render(); chrome('my'); toast('바꿨어요'); } catch (e) { toast(e.message); } };
    $('#pfe').onclick = () => profileForm(p, () => { Object.keys(localStorage).filter(k => /^c_(home|me_)/.test(k)).forEach(k => store.set(k, null)); draw(); });
    $('#out').onclick = async () => { if (S.view) return viewExit(); try { await api('logout'); } catch (e) {} logoutLocal(); location.hash = '#home'; };
    pushBox($('#mypush'));
  };
  draw();
}


/* 마이페이지 수강 이력: 학생은 들은 것만 + 다음 수업 */
function myCourses(me) {
  if (!CUR) return '';
  const p = me.profile, M = myClassList(p), cur = new Set(M.use.flatMap(c => classBooks(c, p)).map(r => r.b.id));
  const done = courseList(me.courses || []).taken.filter(t => !cur.has(t.b.id)).reverse();
  const nowH = M.use.length ? M.use.map(c => { const bs = classBooks(c, p); return `<div class="r" style="gap:12px">${bs[0] ? covImg(bs[0].b) : ''}<span class="l"><b>${esc(c.title)}</b><small>${esc(c.day)} ${esc(c.start)}–${esc(c.end)}${bs.length ? ' · ' + esc(bs.map(r => (r.w ? String(r.w)[0] + ' ' : '') + r.b.sn).join(', ')) : ''}${M.upcoming ? (c.from && c.from > today() ? ` · ${+c.from.slice(5, 7)}/${+c.from.slice(8)} 시작` : ' · 다음 학기') : ''}</small></span><span class="pill ${M.upcoming ? 'hold' : 'ok'}">${M.upcoming ? '곧 시작' : '듣는 중'}</span></div>`; }).join('')
    : '<div class="empty">아직 정해진 수업이 없어요.</div>';
  return `<h2 class="hd">${M.upcoming ? '곧 들을 수업' : '지금 듣는 수업'}</h2><div class="g">${nowH}</div>
    <h2 class="hd">들은 수업 <small style="font-weight:600;color:var(--mut);font-size:14px">${done.length}권</small></h2>
    ${done.length ? `<div class="ach">${done.map(t => `<div class="achi"><span class="achc">${covImg(t.b)}<i>✓</i></span><b>${esc(t.b.sn || t.b.n)}</b><small>${esc(monthSpan(t.months))} · ${esc(t.track)}</small></div>`).join('')}</div>`
      : '<div class="g"><div class="empty">수업을 마치면 여기에 하나씩 쌓여요.</div></div>'}
    <p class="foot">들은 교재는 달마다 자동으로 기록되고, 수업이 끝나면 ‘들은 수업’에 ✓로 남아요.</p>`;
}
/* 학생이 직접 고치는 내 정보: 학교, 학년, 주소, 출판사 */
function profileForm(p, done) {
  sheet('내 정보 수정', `<div class="g">
      <div class="r"><label for="pf-lv">학교급</label><select id="pf-lv">${opt([['초', '초등'], ['중', '중등'], ['고', '고등']], p.level || '중')}</select></div>
      <div class="r"><label for="pf-g">학년</label><select id="pf-g">${opt([1, 2, 3, 4, 5, 6].map(n => [String(n), n + '학년']), String(p.grade || 1))}</select></div>
      <div class="r"><label for="pf-s">학교</label><input id="pf-s" value="${esc(p.school || '')}" placeholder="예: 귀인중"></div>
      <div class="r"><label for="pf-a">주소</label><input id="pf-a" value="${esc(p.address || '')}" placeholder="예: 안양시 동안구 ○○아파트"></div>
      <div class="r"><label for="pf-p">교과서 출판사</label><input id="pf-p" value="${esc(p.publisher || '')}" placeholder="예: 비상, 천재(박)"></div></div>
    <p class="foot">학교 시험 기간과 내신 자료를 맞추는 데 써요.</p>`,
    { save: async v => { await api('profileSave', { level: $('#pf-lv', v).value, grade: $('#pf-g', v).value, school: $('#pf-s', v).value, address: $('#pf-a', v).value, publisher: $('#pf-p', v).value }); toast('저장했어요'); done(); } });
}

/* 옆으로 넘기는 줄: 더 있으면 오른쪽 흐림 + › 버튼, 처음 한 번은 살짝 밀었다 돌아와요 */
function hscroll(el, key) {
  if (!el || el.dataset.hs) return; el.dataset.hs = 1;
  const w = document.createElement('div'); w.className = 'hs-wrap'; el.parentNode.insertBefore(w, el); w.appendChild(el);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'hs-next'; b.textContent = '›'; b.setAttribute('aria-label', '옆으로 더 보기'); w.appendChild(b);
  const edge = () => { if (!document.contains(el)) { removeEventListener('resize', edge); return; } const over = el.scrollWidth > el.clientWidth + 4, end = !over || el.scrollLeft + el.clientWidth >= el.scrollWidth - 6; w.classList.toggle('over', over); w.classList.toggle('atend', end); };
  el.addEventListener('scroll', edge, { passive: true }); addEventListener('resize', edge); setTimeout(edge, 30);
  b.onclick = () => el.scrollBy({ left: el.clientWidth * .7, behavior: 'smooth' });
  const on = el.querySelector('[aria-pressed="true"],[aria-selected="true"]'); if (on) setTimeout(() => { const r = on.offsetLeft + on.offsetWidth - el.clientWidth + 40; if (r > 0) el.scrollLeft = r; edge(); }, 0);
  if (key && !store.get('saem_hs_' + key)) setTimeout(() => { if (!document.contains(el) || el.scrollWidth <= el.clientWidth + 4 || el.scrollLeft) return; store.set('saem_hs_' + key, 1); el.scrollTo({ left: 80, behavior: 'smooth' }); setTimeout(() => el.scrollTo({ left: 0, behavior: 'smooth' }), 650); }, 900);
}

/* 자료실 분류 탭. 분류가 없던 예전 글은 ‘국어’로 */
const BCATS = ['복습하기', '국어', '역사', '사회', '한문', '코딩', '과학'];
/* 제목 앞의 학교·학년으로 ‘우리 학교 자료’ 알아보기: 대안여중2_… / 신성고1 … */
const normSchool = s => String(s || '').replace(/\s/g, '').replace(/여자중학교$/, '여중').replace(/여자고등학교$/, '여고').replace(/초등학교$/, '초').replace(/중학교$/, '중').replace(/고등학교$/, '고');
function postSchool(t) { const m = String(t || '').replace(/\s/g, '').match(/^([가-힣]{1,10}?(?:여중|여고|중|고|초))(\d)?/); return m ? { school: m[1], grade: m[2] || '' } : null; }
function myPost(p, prof) { const ps = postSchool(p.title); if (!ps || !prof || !prof.school) return false; return normSchool(prof.school) === ps.school && (!ps.grade || ps.grade === String(prof.grade)); }
async function schoolNudge(box) {
  const prof = S.me && S.me.profile; if (!prof || !box) return;
  let posts = cache.get('c_board');
  if (!posts && !S.boardTried) { S.boardTried = true; try { posts = (await api('board')).posts; cache.set('c_board', posts); } catch (e) { return; } }
  if (!posts || !document.contains(box)) return;
  const seen = new Set((store.get('saem_seen_posts_' + prof.id) || '').split(',')), L = posts.filter(p => myPost(p, prof));
  const fresh = L.filter(p => !seen.has(p.pid));
  if (!fresh.length) return;
  box.innerHTML = `<a class="buynote" href="#board" style="margin-left:4px;border-radius:18px;--red:var(--tint)"><span class="bn-h">🏫 우리 학교 자료가 올라왔어요</span>${fresh.slice(0, 3).map(p => `<span><b>${esc(p.title)}</b></span>`).join('')}<span class="bn-go">자료실에서 보기 ›</span></a>`;
}
const urlsOf = t => [...new Set((String(t || '').match(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]|\bwww\.[^\s<]+[^\s<.,;:!?)\]'"]/g) || []).map(u => /^www\./.test(u) ? 'https://' + u : u))];
let QRLIB = null;
const loadQR = () => QRLIB || (QRLIB = new Promise((res, rej) => { if (window.qrcode) return res(window.qrcode); const sc = document.createElement('script'); sc.src = 'qrcode.min.js'; sc.onload = () => res(window.qrcode); sc.onerror = () => { QRLIB = null; rej(new Error('QR을 만들지 못했어요.')); }; document.head.append(sc); }));
async function qrSvg(url) { const q = (await loadQR())(0, 'M'); q.addData(url, 'Byte'); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
async function fillQR(root) {
  for (const el of $$('[data-qr]', root)) { try { el.innerHTML = await qrSvg(el.dataset.qr); } catch (e) { el.textContent = 'QR 없음'; } }
}
function qrBig(url) {
  const s = sheet('QR 코드', `<div class="qrbig" data-qr="${esc(url)}"></div><p class="foot" style="word-break:break-all;text-align:center">${esc(url)}</p><p class="foot" style="text-align:center">휴대폰 카메라로 비추면 링크가 열려요.</p>`);
  fillQR(s.el);
}
function postForm(p, done) {
  const isNew = !p;
  const s = sheet(isNew ? '자료 올리기' : '자료 수정', `<div class="g"><div class="r"><label for="b-c">분류</label><select id="b-c">${opt(BCATS.map(c => [c, c]), p ? p.cat || '국어' : BCATS.includes(S.bcat) ? S.bcat : '국어')}</select></div><div class="r"><label for="b-t">제목</label><input id="b-t" value="${esc(p ? p.title : '')}" placeholder="예: 귀인중 2학년 1학기 중간 기출"></div><div class="r col"><label for="b-b">내용</label><textarea id="b-b" placeholder="링크를 붙여 넣으면 누를 수 있는 링크와 QR 코드가 함께 생겨요.">${esc(p ? p.body || '' : '')}</textarea></div></div>
    ${p && p.files.length ? `<p class="cap">첨부 · 지울 파일을 고르세요</p><div class="g">${p.files.map(f => `<label class="r" style="cursor:pointer"><span class="l">${esc(f.name)}</span><input type="checkbox" class="rmf" value="${esc(f.fid)}" style="width:auto;flex:none"></label>`).join('')}</div>` : ''}
    <div class="g" style="margin-top:12px"><div class="r col"><label for="b-f">${isNew ? '첨부' : '첨부 추가'} (최대 10개, 각 20MB)</label><input id="b-f" type="file" multiple style="text-align:left"></div></div>`,
    { saveText: isNew ? '올리기' : '저장', save: async v => {
      const fs = [...$('#b-f', v).files];
      if (fs.some(f => f.size > 20 * 1024 * 1024)) throw new Error('20MB가 넘는 파일이 있어요.');
      const files = await packFiles(fs);
      if (isNew) { await api('postSave', { cat: $('#b-c', v).value, title: $('#b-t', v).value, body: $('#b-b', v).value, files }); toast('올렸어요'); }
      else {
        try { await api('postUpdate', { pid: p.pid, cat: $('#b-c', v).value, title: $('#b-t', v).value, body: $('#b-b', v).value, files, remove: $$('.rmf:checked', v).map(i => i.value) }); }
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

/* 자료실 이용 안내: 처음 들어올 때 한 번, 그 뒤로는 ‘이용 안내’를 누르면 */
const bgKey = () => 'saem_bguide_' + (S.me && S.me.profile ? S.me.profile.id : 'guest');
function boardGuide() {
  const s = sheet('자료실 이용 안내', `<div class="guide">
    <p>자료실의 학습지와 웹 앱은 <b>샘이 깊은 국어 친구들</b>을 위해 준비한 자료예요.</p>
    <p>링크가 바깥으로 많이 퍼지면 서버가 느려져서, 정작 우리 친구들이 쓸 때 불편해질 수 있어요. 링크는 우리 교습소 안에서만 나눠 주시면 고맙겠어요.</p>
    <p>국어 공부할 시간을 조금이라도 더 넉넉하게 만들어 드리고 싶어서, 역사·사회·한문 같은 다른 과목 자료도 함께 무료로 드려요.</p>
    <p>이런 웹 앱이 있으면 좋겠다 싶은 게 있으면 언제든 편하게 말씀해 주세요. 함께 만들어 볼게요.</p></div>
    <button class="btn" id="bg-ok" style="width:100%;margin-top:16px">알겠어요</button>`);
  store.set(bgKey(), '1');
  $('#bg-ok', s.el).onclick = () => s.close();
}
async function vBoard() {
  if (!S.role) { location.hash = '#login'; return; }
  loading();
  const my = SEQ;
  let posts; try { posts = (await api('board')).posts; cache.set('c_board', posts); } catch (e) { return fail(e); }
  if (my !== SEQ) return;
  const adm = S.role === 'admin', mg = adm && S.bcat === '__m', cat = BCATS.includes(S.bcat) ? S.bcat : BCATS[0];
  const prof = !adm && S.me ? S.me.profile : null, mineL = prof ? posts.map((p, i) => ({ p, i })).filter(({ p }) => myPost(p, prof)) : [];
  if (prof) store.set('saem_seen_posts_' + prof.id, posts.map(p => p.pid).join(','));
  const cnt = c => posts.filter(p => (p.cat || '국어') === c).length;
  const list = posts.map((p, i) => ({ p, i })).filter(({ p }) => (p.cat || '국어') === cat);
  $('#view').innerHTML = `<h1 class="lt">자료실</h1><p class="sub">학습지와 학습용 웹 앱을 모아 두었어요. <button class="lnk" id="bguide">이용 안내</button></p>${adm ? '<div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn sm" id="padd">+ 글쓰기</button></div>' : ''}
    ${mineL.length ? `<div class="mysch"><p class="cap">🏫 우리 학교 자료 · ${esc(prof.school)} ${esc(prof.grade)}학년</p><div class="g">${mineL.map(({ p, i }) => `<button class="r" data-i="${i}"><span class="l"><b>${esc(p.title)}</b><small>${esc(p.cat || '국어')} · ${esc(p.created.slice(0, 10))}</small></span><span class="chev"></span></button>`).join('')}</div></div>` : ''}
    <div class="chips" id="bchips" style="margin-top:12px">${BCATS.map(c => `<button class="chip${c === '복습하기' ? ' rv' : ''}" data-bc="${c}" aria-pressed="${!mg && c === cat}">${c}${cnt(c) ? ` <small class="bcn">${cnt(c)}</small>` : ''}</button>`).join('')}${adm ? `<button class="chip mg" data-bc="__m" aria-pressed="${mg}">한눈에 관리 <small class="bcn">${posts.length}</small></button>` : ''}</div>
    ${mg ? `<div class="g" style="margin-top:12px">${posts.map((p, i) => `<div class="r"><span class="l"><b>${esc(p.title)}</b><small>${esc(p.cat || '국어')} · ${esc(p.created.slice(0, 10))}${p.files.length ? ' · 첨부 ' + p.files.length : ''}${urlsOf(p.body).length ? ' · 링크 ' + urlsOf(p.body).length : ''}</small></span><button class="btn sm sec" data-me2="${i}">수정</button><button class="btn sm danger" data-md2="${i}">삭제</button></div>`).join('') || '<div class="empty">글이 없어요.</div>'}</div><p class="foot">모든 분류의 글을 한 번에 보고 고쳐요. 이 보기는 관리자에게만 보여요.</p>` :
    `<div class="g" style="margin-top:12px">${list.length ? list.map(({ p, i }) => `<button class="r" data-i="${i}"><span class="l"><b>${esc(p.title)}</b><small>${esc(p.created.slice(0, 10))}${p.files.length ? ' · 첨부 ' + p.files.length : ''}${urlsOf(p.body).length ? ' · 링크 ' + urlsOf(p.body).length : ''}</small></span><span class="chev"></span></button>`).join('') : `<div class="empty">${esc(cat)} 자료는 아직 없어요.</div>`}</div>`}`;
  hscroll($('#bchips'), 'board');
  if (!adm && !store.get(bgKey())) boardGuide();
  $('#view').onclick = e => {
    const bc = e.target.closest('[data-bc]'); if (bc) { S.bcat = bc.dataset.bc; vBoard(); return; }
    if (e.target.closest('#bguide')) { boardGuide(); return; }
    if (e.target.closest('#padd')) { postForm(null, vBoard); return; }
    const e2b = e.target.closest('[data-me2]'); if (e2b) { postForm(posts[+e2b.dataset.me2], vBoard); return; }
    const d2b = e.target.closest('[data-md2]'); if (d2b) { postDel(posts[+d2b.dataset.md2]).then(ok => ok && vBoard()); return; }
    const b = e.target.closest('[data-i]'); if (!b) return;
    const p = posts[+b.dataset.i], U = urlsOf(p.body);
    const s = sheet(p.title, `<div class="g"><div class="post">${linkify(p.body || '')}</div></div>${U.length ? `<p class="cap">링크 QR · 누르면 크게 보여요</p><div class="qrs">${U.map(u => `<button class="qrc" data-qbig="${esc(u)}" aria-label="QR 크게 보기"><span data-qr="${esc(u)}"></span><small>${esc(u.replace(/^https?:\/\//, '').slice(0, 40))}</small></button>`).join('')}</div>` : ''}${p.files.length ? `<p class="cap">첨부</p><div class="g">${p.files.map(f => `<button class="r" data-f="${esc(f.fid)}" data-n="${esc(f.name)}"><span class="l">${esc(f.name)}<small>${(f.size / 1024 / 1024).toFixed(1)}MB</small></span><span class="v" style="color:var(--tint)">받기</span></button>`).join('')}</div>` : ''}${adm ? '<div style="display:flex;gap:8px;margin-top:18px"><button class="btn sec" data-pe>수정</button><button class="btn danger" data-pd>삭제</button></div>' : ''}`);
    fillQR(s.el);
    s.el.addEventListener('click', async e2 => {
      const qb = e2.target.closest('[data-qbig]'); if (qb) { qrBig(qb.dataset.qbig); return; }
      if (e2.target.closest('[data-pe]')) { s.close(); postForm(p, vBoard); return; }
      if (e2.target.closest('[data-pd]')) { if (await postDel(p)) { s.close(); vBoard(); } return; }
      const f = e2.target.closest('[data-f]'); if (!f) return;
      f.querySelector('.v').textContent = '받는 중…';
      try { await download(f.dataset.f); f.querySelector('.v').textContent = '받기'; } catch (x) { toast(x.message); f.querySelector('.v').textContent = '받기'; }
    });
  };
}
/* 첨부 올리기: 새 서버(Cloudflare)는 파일을 그대로 올리고, 예전 서버(Apps Script)는 글자로 바꿔 보내요 */
const WORKER = () => CFG.api && !/script\.google/.test(CFG.api);
async function packFiles(fs) {
  if (WORKER()) return Promise.all(fs.map(async f => {
    const r = await fetch(CFG.api.replace(/\/$/, '') + '/up', { method: 'POST', headers: { 'x-token': S.token || '', 'x-name': encodeURIComponent(f.name), 'content-type': f.type || 'application/octet-stream' }, body: f });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || '파일을 올리지 못했어요.');
    return { name: f.name, mime: f.type || 'application/octet-stream', fid: j.fid, size: f.size, up: 1 };
  }));
  return Promise.all(fs.map(f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res({ name: f.name, mime: f.type || 'application/octet-stream', data: String(r.result).split(',')[1] }); r.onerror = rej; r.readAsDataURL(f); })));
}
async function download(fid) {
  const r = await api('file', { fid });
  if (r.url) { const b = await (await fetch(r.url)).blob(); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = r.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return; }
  const bin = atob(r.data), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([u], { type: r.mime }));
  const a = document.createElement('a'); a.href = url; a.download = r.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ── 관리자 ── */
const ATABS = [['prep', '수업 준비'], ['inbox', '신청함'], ['consults', '상담'], ['recall', '백지 복습'], ['reports', '리포트'], ['members', '학생'], ['classes', '시간표'], ['plan', '연간 계획'], ['attendance', '출결'], ['billing', '수강료'], ['exams', '내신 관리'], ['notice', '공지·알림']];
async function vAdmin(sub) {
  if (S.role !== 'admin') { location.hash = '#login'; return; }
  if (sub === 'board') { location.hash = '#board'; return; }
  if (['proposals', 'makeups', 'absences'].includes(sub)) { S.inSub = sub; sub = 'inbox'; }
  S.admTab = sub || S.admTab || 'prep';
  if (!ATABS.some(t => t[0] === S.admTab) && S.admTab !== 'settings') S.admTab = 'prep';
  chrome('admin');
  $('#view').className = 'wrap wide';
  const nowD = new Date(), bookAlert = (nowD.getMonth() === 10 && nowD.getDate() >= 20) || nowD.getMonth() === 11;
  const cnt = d => ({ consults: d ? d.consultsPending || 0 : 0, inbox: d ? d.proposals.filter(p => p.status === '검토 중').length + (d.makeups || []).filter(x => x.status === '검토 중').length + (d.absences || []).filter(x => x.status === '접수').length : 0 });
  const tabsHtml = d => ATABS.map(([k, l]) => { const n = cnt(d)[k]; return `<button class="chip" data-t="${k}" aria-pressed="${k === S.admTab}">${l}${n ? ` <span class="cnt">${n}</span>` : ''}</button>`; }).join('');
  $('#view').innerHTML = `<div style="display:flex;align-items:center;gap:8px"><h1 class="lt">관리</h1><span class="sp" style="flex:1"></span><a class="btn sm sec" href="#allpass">📚 올패스 대조</a></div><div id="cfalert"></div>${bookAlert ? `<div class="notice" style="margin-top:10px">📚 내년 EBS 교재를 확인할 때예요. 개정·출간 여부를 보고 Claude에게 교재·목차·표지 갱신을 요청해 주세요.</div>` : ''}<div class="chips" id="atabs" style="margin-top:8px">${tabsHtml(cache.get('c_adm'))}</div><div id="apane"><div class="spin"></div></div>`;
  cfAlerts($('#cfalert'));
  $('#atabs').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; location.hash = b.dataset.t === 'plan' ? '#plan' : b.dataset.t === 'notes' ? '#notes' : '#admin/' + b.dataset.t; };
  const my = SEQ, old = cache.get('c_adm');
  const P = { prep: aPrep, consults: aConsults, reports: aReports, recall: aRecall, members: aMembers, classes: aClasses, inbox: aInbox, attendance: aAttendance, billing: aBilling, exams: aNaesin, notice: aNotice, board: aBoard, settings: aSettings }[S.admTab] || aMembers;
  if (old) { S.adm = old; P($('#apane')); }
  try { const d = await api('adminData'); if (my !== SEQ) return; cache.set('c_adm', d); if (old && JSON.stringify(d) === JSON.stringify(old)) return; S.adm = d; } catch (e) { if (!old) $('#apane').innerHTML = `<div class="g"><div class="empty">${esc(e.message)}</div></div>`; return; }
  if ($('.veil')) return;
  $('#atabs').innerHTML = tabsHtml(S.adm); hscroll($('#atabs'), 'atabs');
  const P2 = { prep: aPrep, consults: old ? () => {} : aConsults, reports: old ? () => {} : aReports, recall: old ? () => {} : aRecall, members: aMembers, classes: aClasses, inbox: aInbox, attendance: aAttendance, billing: aBilling, exams: old ? () => {} : aNaesin, notice: old ? () => {} : aNotice, board: aBoard, settings: aSettings }[S.admTab] || aMembers;
  P2($('#apane'));
}
const reloadAdm = async () => { S.adm = await api('adminData'); cache.set('c_adm', S.adm); vAdmin(S.admTab); };
const memberOpts = sel => opt(S.adm.members.filter(m => m.status !== '탈퇴').map(m => [m.id, `${m.name} (${m.label})`]), sel);

const sibs = m => m && m.family && S.adm ? S.adm.members.filter(x => x.family === m.family && x.id !== m.id) : [];
function aMembers(el) {
  const all = S.adm.members, t = today(), F = S.mf = S.mf || { st: '수업 중', gr: '', sc: '', pub: '', cl: '', q: '', bk: '' };
  const due = m => toBuy(m), dueN = all.filter(m => m.status === '재원' && due(m)).length;
  const live = S.adm.classes.filter(c => (!c.from || c.from <= t) && (!c.to || t <= c.to));
  const inCls = id => live.filter(c => String(c.members || '').split(',').map(x => x.trim()).includes(id));
  const gk = m => (m.level || '') + (m.grade || ''), ord = { 초: 0, 중: 1, 고: 2 };
  const uniq = f => [...new Set(all.filter(m => m.status !== '탈퇴').map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  const grades = [...new Set(all.filter(m => m.status !== '탈퇴').map(gk).filter(Boolean))].sort((a, b) => (ord[a[0]] ?? 9) - (ord[b[0]] ?? 9) || a.localeCompare(b, 'ko'));
  const pass = m => (F.st === '전체' || (F.st === '수업 중' ? m.status === '재원' && inCls(m.id).length : m.status === F.st))
    && (!F.gr || gk(m) === F.gr) && (!F.sc || m.school === F.sc) && (!F.pub || (F.pub === '(미입력)' ? !m.publisher : m.publisher === F.pub))
    && (!F.cl || inCls(m.id).some(c => c.cid === F.cl)) && (!F.q || (m.name + m.id + (m.phone || '')).includes(F.q))
    && (!F.bk || (F.bk === 'no' ? !!due(m) : !due(m) && bookPlan(m) && bookPlan(m).L.length));
  const sel = (k, label, L) => `<select data-f="${k}" aria-label="${label}"><option value="">${label} 전체</option>${L.map(([v, l]) => `<option value="${esc(v)}"${F[k] === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const cnt = st => all.filter(m => st === '전체' || (st === '수업 중' ? m.status === '재원' && inCls(m.id).length : m.status === st)).length;
  const ms = all.filter(pass), on = F.gr || F.sc || F.pub || F.cl || F.q || F.bk;
  el.innerHTML = `<div class="hd">학생 ${ms.length}명<small style="color:var(--mut);font-weight:500;font-size:13px;margin-left:6px">/ 전체 ${all.length}</small><span class="sp"></span><button class="btn sm" id="add">+ 학생 추가</button></div>
  ${dueN && F.bk !== 'no' ? `<button class="buynote bkn" id="bkdue" style="margin:4px 0 10px;width:100%;text-align:left;border:0;font:inherit;cursor:pointer;border-radius:16px"><span class="bn-h"><span class="bn-ic">📚</span> 교재 체크 안 한 학생 <span class="bn-n">${dueN}명</span></span><span class="bn-go">모아 보기 ›</span></button>` : ''}
  <div class="chips" id="mst">${['수업 중', '재원', '휴원', '탈퇴', '전체'].map(k => `<button class="chip" data-st="${k}" aria-pressed="${F.st === k}">${k === '탈퇴' ? '퇴원' : k} <small class="bcn">${cnt(k)}</small></button>`).join('')}</div>
  <div class="mflt">${sel('gr', '학년', grades.map(g => [g, g + '학년']))}${sel('sc', '학교', uniq(m => m.school).map(x => [x, x]))}${sel('pub', '출판사', uniq(m => m.publisher).map(x => [x, x]).concat([['(미입력)', '출판사 미입력']]))}${sel('bk', '교재', [['no', '교재 미구매 (체크 안 함)'], ['ok', '교재 다 샀음']])}${sel('cl', '수업', live.slice().sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || min(a.start) - min(b.start)).map(c => [c.cid, `${c.day} ${c.start} ${c.title}`]))}
    <input type="search" data-f="q" placeholder="이름·아이디·연락처" value="${esc(F.q)}">${on ? '<button class="btn sm sec" id="mfr">필터 지우기</button>' : ''}</div>
  <div class="g scroll"><table class="lst"><thead><tr><th>이름</th><th>학교·학년</th><th>아이디</th><th>비밀번호</th><th>출판사</th><th>학부모 연락처</th><th>상태</th></tr></thead><tbody>
  ${ms.length ? '' : '<tr><td colspan="7" class="empty">조건에 맞는 학생이 없어요.</td></tr>'}${ms.map((m, i) => `<tr data-i="${i}" style="cursor:pointer"><td><b>${esc(m.name)}</b>${sibs(m).length ? ` <span class="pill sib">${relOf(m)} ${esc(sibs(m).map(x => x.name).join('·'))}</span>` : ''}${m.memo ? `<br><small style="color:var(--mut)">${esc(m.memo.slice(0, 30))}</small>` : ''}</td><td>${esc(m.label)} <small style="color:var(--mut)">${esc(m.level)}</small>${due(m) ? `<br><span class="pill" style="background:#ff4d2e;color:#fff">교재 ${due(m).soon.length}권 미체크</span>` : ''}</td><td>${esc(m.id)}</td><td class="num"><b>${esc(m.pin)}</b></td><td>${esc(m.publisher || '')}</td><td>${esc(m.phone)}</td><td>${esc(m.status || '재원')}</td></tr>`).join('') || '<tr><td colspan="6"><div class="empty">아직 학생이 없어요. ‘학생 추가’로 시작하세요.</div></td></tr>'}
  </tbody></table></div><p class="foot">비밀번호(4자리)는 태블릿 등원 번호와 같아요. 비워 두고 저장하면 겹치지 않게 자동으로 만들어져요.<br>학년은 매년 1월 1일에 한 학년씩 올라가요. 초6·중3은 다음 학교급 1학년이 되면서 학교 이름이 비워지니, 새 학교를 넣어 주세요.</p>`;
  $('#add', el).onclick = () => memberForm();
  $('#mst', el).onclick = e => { const b = e.target.closest('[data-st]'); if (b) { F.st = b.dataset.st; aMembers(el); } };
  $$('select[data-f]', el).forEach(x => x.onchange = () => { F[x.dataset.f] = x.value; aMembers(el); });
  const q = $('input[data-f="q"]', el); let qt; q.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { F.q = q.value.trim(); aMembers(el); const n = $('input[data-f="q"]', el); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 350); };
  const r = $('#mfr', el); if (r) r.onclick = () => { Object.assign(F, { gr: '', sc: '', pub: '', cl: '', q: '', bk: '' }); aMembers(el); };
  const bd = $('#bkdue', el); if (bd) bd.onclick = () => { Object.assign(F, { st: '재원', bk: 'no' }); aMembers(el); };
  $('tbody', el).onclick = e => { const tr = e.target.closest('[data-i]'); if (tr) memberForm(ms[+tr.dataset.i]); };
}
function memberPhoto(s, m) {
  const box = $('#f-av', s.el); if (!box) return;
  api('avatarGet', { id: m.id }).then(r => { if (r.photo) box.innerHTML = `<img src="${r.photo}" alt="" style="width:100%;height:100%;object-fit:cover">`; }).catch(() => {});
  $('#f-avdel', s.el).onclick = async () => { if (!await ask('이 학생의 프로필 사진을 지울까요?', '지우기', true)) return; try { await api('avatarDelete', { id: m.id }); $('#f-photo', s.el).remove(); m.photo = ''; toast('지웠어요'); } catch (e) { toast(e.message); } };
}
function memberForm(m) {
  const isNew = !m; m = m || { level: '중', status: '재원' };
  const schools = [...new Set(S.adm.members.map(x => x.school))];
  const s = sheet(isNew ? '학생 추가' : '학생 수정', `
    ${isNew ? '' : `<button type="button" class="btn sec viewas" id="f-view">👀 ${esc(m.name)} 학생 화면으로 보기</button>`}
    ${!isNew && m.photo ? `<div class="g" id="f-photo"><div class="r"><span class="l">프로필 사진<small>학생이 직접 올린 사진이에요</small></span><span id="f-av" style="width:44px;height:44px;border-radius:50%;background:var(--fill);flex:none;overflow:hidden"></span><button type="button" class="btn sm danger" id="f-avdel">지우기</button></div></div><p></p>` : ''}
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
      <div class="r"><label for="f-addr">주소</label><input id="f-addr" value="${esc(m.address || '')}" placeholder="예: 안양시 동안구 ○○아파트"></div>
      <div class="r"><label for="f-status">상태</label><select id="f-status">${opt([['재원', '재원'], ['휴원', '휴원'], ['탈퇴', '퇴원']], m.status || '재원')}</select></div>
      <div class="r"><label for="f-sib">형제·자매</label><select id="f-sib">${opt([['', '없음']].concat(S.adm.members.filter(x => x.id !== m.id && x.status !== '탈퇴').map(x => [x.id, x.name + ' · ' + x.label])), (sibs(m)[0] || {}).id || '')}</select></div>
      <div class="r" id="f-relr" style="${sibs(m).length ? '' : 'display:none'}"><label for="f-rel">관계</label><select id="f-rel">${opt([['형제', '형제'], ['자매', '자매'], ['남매', '남매']], m.rel || '형제')}</select></div>
      <div class="r col"><label for="f-memo">메모 <small style="color:var(--mut)">선생님만 봐요</small></label><textarea id="f-memo">${esc(m.memo || '')}</textarea></div>
    </div>
    ${isNew ? '' : courseAdminHtml(m)}
    ${isNew ? '' : '<button class="btn danger" id="f-del" style="margin-top:16px">학생 삭제</button>'}`,
    { save: async v => {
      const r = await api('memberSave', { orig: isNew ? '' : m.id, id: $('#f-id', v).value.trim(), pin: $('#f-pin', v).value.trim(), name: $('#f-name', v).value, level: $('#f-level', v).value, school: $('#f-school', v).value, grade: $('#f-grade', v).value, phone: $('#f-phone', v).value, publisher: $('#f-pub', v).value, address: $('#f-addr', v).value, rel: $('#f-rel', v).value, status: $('#f-status', v).value, memo: $('#f-memo', v).value, sib: $('#f-sib', v).value });
      toast(`저장했어요 · 아이디 ${r.id} / 비밀번호 ${r.pin}`); reloadAdm();
    } });
  const del = $('#f-del', s.el);
  if (del) del.onclick = async () => { if (!await ask(`${esc(m.name)} 학생을 삭제할까요?<br><small>출결 기록은 시트에 남고, 시간표에서는 빠져요. 그만둔 학생은 ‘퇴원’ 상태로 두는 걸 권해요.</small>`, '삭제', true)) return; try { await api('memberDelete', { id: m.id }); s.close(); toast('삭제했어요'); reloadAdm(); } catch (x) { toast(x.message); } };
  { const vb = $('#f-view', s.el); if (vb) vb.onclick = () => { s.close(); viewAs(m); }; }
  if (!isNew && m.photo) memberPhoto(s, m);
  $('#f-sib', s.el).onchange = e => { $('#f-relr', s.el).style.display = e.target.value ? '' : 'none'; };
  if (!isNew) courseAdminBind(s, m);
}
/* 관리자: 학생 수정 화면의 수강 이력 · 건너뛴 교재 · 다음 수업 */
function courseAdminHtml(m) {
  if (!CUR) return '';
  const rows = (S.adm.courses || []).filter(x => x.id === m.id), L = courseList(rows, true);
  const row = (t, sk) => `<div class="r"><span class="l"><b>${esc(t.track)} ${esc(String(t.w || '')[0] || '')} ${esc(t.b.sn || t.b.n)}</b><small>${esc(monthSpan(t.months))}${sk ? ` · ${esc(t.instead)} 과정을 듣느라 건너뜀` : t.titles.length ? ' · ' + esc(t.titles.join(', ')) : ''}</small></span>${sk ? '<span class="pill hold">건너뜀</span>' : `<button type="button" class="btn sm sec" data-chd="${esc(t.hids.join(','))}" aria-label="이력 지우기">지우기</button>`}</div>`;
  return `<p class="cap">수강 이력</p><div class="g" id="f-hist">${L.taken.length ? L.taken.map(t => row(t)).join('') : '<div class="empty">아직 기록이 없어요. 수업을 들으면 달마다 자동으로 남아요.</div>'}
      <button type="button" class="r" id="f-hadd"><span class="l" style="color:var(--tint)">+ 이력 직접 넣기</span></button></div>
    ${L.skipped.length ? `<p class="cap">건너뛴 교재 (선생님만 봐요)</p><div class="g">${L.skipped.map(t => row(t, 1)).join('')}</div>` : ''}`;
}
function courseAdminBind(s, m) {
  const h = $('#f-hist', s.el); if (!h) return;
  h.onclick = async e => {
    const d = e.target.closest('[data-chd]');
    if (d) { if (!await ask('이 수강 이력을 지울까요?', '지우기', true)) return; try { let r; for (const hid of d.dataset.chd.split(',')) r = await api('courseDelete', { hid }); S.adm.courses = r.courses; cache.set('c_adm', S.adm); d.closest('.r').remove(); toast('지웠어요'); } catch (x) { toast(x.message); } return; }
    if (e.target.closest('#f-hadd')) {
      const keys = Object.keys(CUR.PLAN);
      const bopts = k => opt([['', '그 달의 정규 교재']].concat((CUR.PLAN[k] || []).map(r => { const b = CUR.B.find(x => x.id === r[0]); return b ? [b.id, `${String(r[1])[0]} ${b.sn}`] : null; }).filter(Boolean)), '');
      const s2 = sheet('수강 이력 넣기', `<div class="g"><div class="r"><label for="h-m">달</label><input id="h-m" type="month" value="${today().slice(0, 7)}"></div>
        <div class="r"><label for="h-k">과정</label><select id="h-k">${opt(keys.map(k => [k, k + ' 과정']), curKey(m) || keys[0])}</select></div>
        <div class="r"><label for="h-b">교재</label><select id="h-b">${bopts(curKey(m) || keys[0])}</select></div>
        <div class="r"><label for="h-t">메모</label><input id="h-t" placeholder="예: 다른 학원에서 들음"></div></div><p class="foot">개원 전에 들은 과정이나 빠진 기록을 넣어 두면 같은 교재를 다시 넣을 때 알려 드려요.</p>`,
        { save: async v => { const r = await api('courseSave', { id: m.id, month: $('#h-m', v).value, track: $('#h-k', v).value, book: $('#h-b', v).value, title: $('#h-t', v).value || '직접 입력' }); S.adm.courses = r.courses; cache.set('c_adm', S.adm); toast('넣었어요'); s.close(); memberForm(S.adm.members.find(x => x.id === m.id)); } });
      $('#h-k', s2.el).onchange = e2 => { $('#h-b', s2.el).innerHTML = bopts(e2.target.value); };
    }
  };
}

async function aClasses(el) {
  const st = S.adm.settings, tt = S.adm.tt, nx = S.ctTerm === 'next';
  const cs = S.adm.classes.filter(c => nx ? c.term === 'next' : c.term !== 'next');
  const ni = (tt && tt.nextInfo) || {}, start = st.nextStart || nextQStart();
  el.innerHTML = `<div class="chips" id="ctseg" style="margin-bottom:12px"><button class="chip" data-ct="now" aria-pressed="${!nx}">지금 학기</button><button class="chip" data-ct="next" aria-pressed="${nx}">다음 학기${S.adm.classes.some(c => c.term === 'next') ? ` <small class="bcn">${S.adm.classes.filter(c => c.term === 'next').length}</small>` : ''}</button></div>
    ${nx ? `<div class="g"><div class="r"><label for="nx-start">학기 시작일</label><input id="nx-start" type="date" value="${esc(start)}"></div>
      <label class="r" style="cursor:pointer"><span class="l">첫 화면에 보이기<small>켜면 학생·학부모 시간표에 ‘다음 학기’ 탭이 생겨요</small></span><input type="checkbox" id="nx-show" ${st.nextShow === '1' ? 'checked' : ''} style="width:auto;flex:none"></label>
      <div class="r"><label for="nx-from">보이는 기간</label><span style="display:flex;gap:6px;align-items:center;flex:1;justify-content:flex-end"><input id="nx-from" type="date" value="${esc(st.nextFrom || '')}" style="max-width:150px"> ~ <input id="nx-to" type="date" value="${esc(st.nextTo || '')}" style="max-width:150px"></span></div></div>
      <div class="stack" style="margin-top:10px"><button class="btn sm sec" id="nx-save">설정 저장</button></div>
      <p class="foot">기간을 비워 두면 켜 둔 동안 계속 보여요. 지금 상태: ${ni.show ? '<b>보이는 중</b>' : '숨김'}. 다음 학기 수업에 들어간 학생은 숨김이어도 자기 교재 안내는 받아요.</p>` : ''}
    <div class="hd">${nx ? '다음 학기 시간표' : '확정 시간표'}<span class="sp"></span><button class="btn sm" id="add">+ 수업 추가</button></div>
    ${tt ? ttGrid(nx ? { ...tt, classes: tt.next || [] } : tt) + legend() : ''}
    <p class="cap">수업 목록 (요일순)</p>
    <div class="g">${cs.length ? cs.slice().sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || min(a.start) - min(b.start)).map(c => `<button class="r t-${c.type}" data-c="${esc(c.cid)}"><i class="sw"></i><span class="l"><b>${esc(c.title)}</b><small>${esc(c.day)} ${esc(c.start)}–${esc(c.end)} · ${TY[c.type]} · 학생 ${c.members ? c.members.split(',').length : 0}명${c.cur ? ' · ' + esc(c.cur) + ' 과정' : ''}${c.from ? ' · ' + esc(c.from) + '~' + esc(c.to || '') : ''}</small></span><span class="chev"></span></button>`).join('') : `<div class="empty">${nx ? '다음 학기 수업을 ‘+ 수업 추가’로 짜 두세요.' : '수업이 없어요.'}</div>`}</div>
    ${nx && cs.length ? `<button class="btn" id="nx-apply" style="margin-top:16px">${esc(start)}부터 지금 학기로 반영</button><p class="foot">반영하면 지금 학기 수업은 시작일 전날로 끝나고, 다음 학기 수업이 그날부터 시간표에 들어가요. 학생들의 지금 수업·교재 안내도 바로 바뀌어요.</p>`
      : '<p class="foot">선생님이 한 분이라 같은 학기 안에서는 같은 시간에 두 수업을 넣을 수 없어요. 종료일을 넣으면 그날 이후엔 시간표에서 빠져요.</p>'}`;
  $('#ctseg', el).onclick = e => { const b = e.target.closest('[data-ct]'); if (!b) return; S.ctTerm = b.dataset.ct; aClasses(el); };
  $('#add', el).onclick = () => classForm(null, nx ? 'next' : '');
  el.onclick = e => { const b = e.target.closest('[data-c]'); if (b) classForm(S.adm.classes.find(c => c.cid === b.dataset.c)); };
  if (nx) {
    $('#nx-save', el).onclick = async () => { try { await api('settingsSave', { nextStart: $('#nx-start', el).value, nextShow: $('#nx-show', el).checked ? '1' : '0', nextFrom: $('#nx-from', el).value, nextTo: $('#nx-to', el).value }); toast('저장했어요'); reloadAdm(); } catch (x) { toast(x.message); } };
    const ap = $('#nx-apply', el); if (ap) ap.onclick = async () => {
      const d = $('#nx-start', el).value; if (!d) return toast('학기 시작일을 골라 주세요');
      if (!await ask(`${esc(d)}부터 다음 학기 시간표로 바꿀까요?<br><small>지금 학기 수업은 ${esc(d)} 전날로 끝나요. 되돌리려면 수업마다 날짜를 고쳐야 해요.</small>`, '반영')) return;
      try { const r = await api('applyNext', { start: d }); toast(`반영했어요 · 새 수업 ${r.moved}개`); S.ctTerm = 'now'; reloadAdm(); } catch (x) { toast(x.message); }
    };
  }
}
function classForm(c, term) {
  const isNew = !c; c = c || { type: 'n', day: '월', start: '16:00', end: '18:00', members: '', from: term === 'next' ? '' : today(), term: term || '' };
  const mem = (c.members || '').split(',');
  const s = sheet((isNew ? '수업 추가' : '수업 수정') + (c.term === 'next' ? ' · 다음 학기' : ''), `
    <div class="g">
      <div class="r"><label for="c-type">종류</label><select id="c-type">${opt(Object.entries(TY), c.type)}</select></div>
      <div class="r" id="c-bookr" style="${c.type === 's' ? '' : 'display:none'}"><label for="c-book">특강 교재</label><select id="c-book">${CUR ? opt([['', '교재 없음 · 기간 특강'], ...CUR.SP.filter(s => s.k !== 'st').flatMap(s => s.ids).map(id => { const b = CUR.B.find(x => x.id === id); return [id, b.sn]; })], c.book || '') : ''}</select></div>
      <div class="r" id="c-curr" style="${c.type === 'e' || c.type === 'ne' ? '' : 'display:none'}"><label for="c-cur">커리큘럼</label><select id="c-cur">${CUR ? opt([['', '학생 학년대로']].concat(Object.keys(CUR.PLAN).map(k => [k, k + ' 과정'])), c.cur || '') : ''}</select></div>
      <div class="r" id="c-ebr" style="${(c.type === 'e' || c.type === 'ne') && c.cur ? '' : 'display:none'}"><label for="c-eb">교재</label><select id="c-eb"></select></div>
      <div class="r"><label for="c-title">수업 이름</label><input id="c-title" value="${esc(c.title || '')}" placeholder="예: 귀인중2 내신"></div>
      <div class="r"><label for="c-day">요일</label><select id="c-day">${opt(DAYS.map(d => [d, d + '요일']), c.day)}</select></div>
      <div class="r"><label for="c-start">시작</label><select id="c-start">${timeOpts(c.start)}</select></div>
      <div class="r"><label for="c-end">끝</label><select id="c-end">${timeOpts(c.end)}</select></div>
      <div class="r"><label for="c-from">시작일</label><input id="c-from" type="date" value="${esc(c.from || '')}"></div>
      <div class="r"><label for="c-to">종료일</label><input id="c-to" type="date" value="${esc(c.to || '')}"></div>
    </div>
    <p class="cap">듣는 학생</p><div class="g"><div class="mchk">${S.adm.members.filter(m => m.status !== '탈퇴').map(m => `<label><input type="checkbox" value="${esc(m.id)}" ${mem.includes(m.id) ? 'checked' : ''}>${esc(m.name)} <small style="color:var(--mut)">${esc(m.label)}</small></label>`).join('') || '<span class="empty">학생을 먼저 추가하세요</span>'}</div></div>
    <p class="cap">메모</p><div class="g"><div class="r col"><textarea id="c-note" aria-label="메모">${esc(c.note || '')}</textarea></div></div>
    <p class="foot" id="c-sp" style="${c.type === 's' ? '' : 'display:none'}">특강은 ‘시작일’부터 이 요일마다 1회차씩 나가요. 교재를 고르면 교재 한 권 끝까지, ‘교재 없음’이면 시작일~종료일 기간 특강이 돼요. 이름도 자유롭게 정하세요. 같은 이름·같은 교재로 요일을 하나 더 만들면 한 반으로 묶여요.</p>
    ${isNew ? '' : '<button class="btn danger" id="c-del" style="margin-top:16px">수업 삭제</button>'}`,
    { onOpen: v => {
        /* EBS: 과정을 고르면 그 과정의 교재를 고를 수 있어요. 처음엔 시작일 무렵의 정규 교재 */
        const ebOpts = (k, sel) => { const Y = (CUR && CUR.PLAN[k]) || []; const def = sel || (bookAt(k, ($('#c-from', v).value || today()).slice(0, 7)) || {}).id; $('#c-eb', v).innerHTML = opt(Y.map(r => { const b = CUR.B.find(x => x.id === r[0]); return b ? [b.id, `${String(r[1]).replace(' 함께', '+')} ${b.sn}`] : null; }).filter(Boolean), def || ''); };
        const showEb = () => { const ebs = ['e', 'ne'].includes($('#c-type', v).value), k = $('#c-cur', v).value; $('#c-curr', v).style.display = ebs ? '' : 'none'; $('#c-ebr', v).style.display = ebs && k ? '' : 'none'; };
        if (c.cur) ebOpts(c.cur, c.book);
        $('#c-cur', v).onchange = e => { if (e.target.value) ebOpts(e.target.value); showEb(); };
        $('#c-type', v).onchange = e => { const on = e.target.value === 's'; $('#c-bookr', v).style.display = on ? '' : 'none'; $('#c-sp', v).style.display = on ? '' : 'none'; showEb(); };
      },
      save: async v => {
      const ty = $('#c-type', v).value, cur = ty === 'e' || ty === 'ne' ? $('#c-cur', v).value : '', ebook = cur ? $('#c-eb', v).value : '', picked = $$('.mchk input:checked', v).map(i => i.value);
      /* 새로 넣는 학생이 이 수업의 지금 교재를 이미 들었으면 알려요 (재수강이면 넣을 수 있어요) */
      if ((ty === 'e' || ty === 'ne') && CUR) {
        const mo = ($('#c-from', v).value > today() ? $('#c-from', v).value : today()).slice(0, 7), dup = [];
        picked.filter(id => !mem.includes(id) || cur !== (c.cur || '')).forEach(id => {
          const m = S.adm.members.find(x => x.id === id); if (!m) return;
          const bk = ebook ? { id: ebook } : bookAt(cur || gradeKey(m), mo); if (!bk) return;
          if (courseList((S.adm.courses || []).filter(x => x.id === id)).taken.some(t => t.b.id === bk.id)) dup.push(`${esc(m.name)} · ${esc(CUR.B.find(b => b.id === bk.id).sn)}`);
        });
        if (dup.length && !await ask(`이미 들은 교재예요.<br><small>${dup.join('<br>')}</small><br>그래도 넣을까요?`, '넣기')) throw new Error('저장하지 않았어요.');
      }
      await api('classSave', { cur, term: c.term || '', cid: isNew ? '' : c.cid, type: $('#c-type', v).value, book: $('#c-type', v).value === 's' ? $('#c-book', v).value : ebook, title: $('#c-title', v).value, day: $('#c-day', v).value, start: $('#c-start', v).value, end: $('#c-end', v).value, from: $('#c-from', v).value, to: $('#c-to', v).value, note: $('#c-note', v).value, members: $$('.mchk input:checked', v).map(i => i.value) });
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
      <div class="g">${d.list.map((x, i) => `<button class="r" data-i="${i}"><span class="l"><b>${esc(x.name)}</b> <small style="display:inline">${esc(x.label)}</small><small>${x.hours}시간 · 시간당 ${won(x.rate)}</small></span>${x.paid ? `<span class="pill ok">입금 ${+x.paid.slice(5, 7)}/${+x.paid.slice(8)}</span>` : ''}<span class="v" style="color:var(--ink);font-weight:700">${won(x.total)}</span><span class="chev"></span></button>`).join('') || '<div class="empty">학생이 없어요.</div>'}</div>
      <p class="foot">등원 기록이 있는 날의 수업 시간 전체로 계산한 예상 금액이에요. 지각·조퇴는 감안하지 않아요. 실제 청구 전에 확인해 주세요.</p>`;
    $$('[data-mo]', el).forEach(b => b.onclick = () => { month = shiftMonth(month, +b.dataset.mo); draw(); });
    el.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const x = d.list[+b.dataset.i];
      const ps = sheet(`${x.name} · ${month.replace('-', '. ')}`, `<div class="g paybox"><div class="r"><span class="l"><b>${x.paid ? '✓ 입금 확인됨' : '입금 확인 전'}</b><small>${x.paid ? `${x.paid} · ${won(x.paidAmount)}` : `${month.slice(5)}월분은 다음 달 5일까지 받아요`}</small></span>${x.paid ? '<button class="btn sm sec" id="pay-x">확인 취소</button>' : ''}</div>
        ${x.paid ? '' : `<div class="r"><label for="pay-d">입금일</label><input type="date" id="pay-d" value="${today()}"></div><div class="r"><label for="pay-a">금액</label><input type="number" id="pay-a" inputmode="numeric" value="${x.total}"></div><div class="r"><button class="btn" id="pay-ok" style="width:100%">입금 확인</button></div>`}</div>
        <p class="cap">날짜별 내역</p>` + `<div class="g">${x.lines.map(l => `<div class="r t-${l.clinic ? 'n' : l.type || 'n'}"><i class="sw"></i><span class="l">${esc(l.date.slice(5))} (${esc(l.day)}) ${esc(l.title)}${l.clinic ? ' <span class="pill cl">클리닉</span>' : ''}<small>${l.attended ? `등원 ${esc(l.in || '-')} · 하원 ${esc(l.out || '-')}` : '결석'}</small></span><span class="v">${l.amount ? won(l.amount) : '–'}</span></div>`).join('') || '<div class="empty">내역이 없어요.</div>'}</div><div class="g" style="margin-top:12px"><div class="r"><span class="l"><b>합계</b></span><span class="v" style="color:var(--ink);font-weight:800">${won(x.total)}</span></div></div>`);
      const pay = async (paid, amount) => { try { await api('paySave', { id: x.id, month, paid, amount }); toast(paid ? '입금 확인했어요' : '확인을 취소했어요'); ps.close(); draw(); } catch (er) { toast(er.message); } };
      const ok = $('#pay-ok', ps.el); if (ok) ok.onclick = () => pay($('#pay-d', ps.el).value, +$('#pay-a', ps.el).value);
      const nx = $('#pay-x', ps.el); if (nx) nx.onclick = async () => { if (await ask('입금 확인을 취소할까요?', '취소하기', true)) pay('', 0); };
    };
  };
  draw();
}

async function aBoard(el) {
  el.innerHTML = '<div class="spin"></div>';
  let posts; try { posts = (await api('board')).posts; } catch (e) { el.innerHTML = `<div class="g"><div class="empty">${esc(e.message)}</div></div>`; return; }
  el.innerHTML = `<div class="hd">자료실<span class="sp"></span><button class="btn sm" id="add">+ 글쓰기</button></div>
    <div class="g">${posts.map(p => `<div class="r"><span class="l"><b>${esc(p.title)}</b><small>${esc(p.cat || '국어')} · ${esc(p.created)} · 첨부 ${p.files.length}</small></span><button class="btn sm sec" data-e="${esc(p.pid)}">수정</button><button class="btn sm danger" data-x="${esc(p.pid)}">삭제</button></div>`).join('') || '<div class="empty">글이 없어요.</div>'}</div>
    <p class="foot">로그인한 학생 모두가 볼 수 있어요. 첨부 파일은 선생님 구글 드라이브의 ‘샘이 깊은 국어 — 게시판 첨부’ 폴더에 저장돼요.</p>`;
  $('#add', el).onclick = () => postForm(null, () => aBoard(el));
  el.onclick = async e => {
    const ed = e.target.closest('[data-e]'); if (ed) { postForm(posts.find(p => p.pid == ed.dataset.e), () => aBoard(el)); return; }
    const b = e.target.closest('[data-x]'); if (!b) return; await postDel(posts.find(p => p.pid == b.dataset.x) || { pid: b.dataset.x }, () => aBoard(el));
  };
}

/* Cloudflare 알림(요금·사용량)과 저장 공간: 새 서버에서만 */
async function cfAlerts(box, withStorage) {
  if (!box || !WORKER()) return;
  let r; try { r = await api('alerts'); } catch (e) { return; }
  if (!document.contains(box) || !r || !r.storage || !r.alerts) return;
  const gb = n => (n / 1024 ** 3).toFixed(n < 1024 ** 3 ? 2 : 1) + 'GB', pct = Math.min(100, r.storage.used / r.storage.free * 100);
  box.innerHTML = (r.alerts.length && !withStorage ? `<div class="notice cfal"><b>⚠️ Cloudflare 알림 ${r.alerts.length}건</b>${r.alerts.slice(0, 3).map(a => `<span>${esc(a.at)} · ${esc(a.text)}</span>`).join('')}<button class="btn sm sec" id="cfclr">확인했어요</button></div>` : '')
    + (withStorage ? `<div class="g" style="margin-top:14px"><div class="r col"><span class="l">파일 저장 공간 <small>무료 10GB · 9.5GB에서 새 사진·첨부를 막아요</small></span><div class="gauge"><i style="width:${pct.toFixed(1)}%"></i></div><small style="color:var(--mut)">${gb(r.storage.used)} 사용 중 (${pct.toFixed(1)}%)</small></div></div>` : '');
  const c = $('#cfclr', box); if (c) c.onclick = async () => { try { await api('alertClear'); cfAlerts(box, withStorage); } catch (e) { toast(e.message); } };
}
function aSettings(el) {
  const s = S.adm.settings;
  el.innerHTML = `<h2 class="hd" style="margin-top:4px">⚙︎ 설정</h2><div id="cfst"></div>${installCard() ? `<div style="margin-top:14px">${installCard()}</div>` : ''}<div class="hd">교습비</div>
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
  cfAlerts($('#cfst', el), true);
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

/* ── 보강·결석 신청 (학생) ── */
const sl = s => s.slice(5).replace('-', '/').replace(/^0/, '');
/* 앞으로 4주 동안 우리 아이 수업 회차 */
function mySessions(tt, days = 28) {
  const out = [], t = today(), now = new Date(Date.now() + 9 * 3600e3), nowM = now.getUTCHours() * 60 + now.getUTCMinutes();
  for (let i = 0; i < days; i++) {
    const d = pd(t); d.setDate(d.getDate() + i); const dd = ds(d), dw = KDAY[d.getDay()];
    tt.classes.filter(c => c.mine && c.day === dw && (!c.from || c.from <= dd) && (!c.to || dd <= c.to)).forEach(c => {
      if (dd === t && nowM >= min(c.start)) return;
      if ((tt.cancels || []).some(x => x.cid === c.cid && x.date === dd)) return;
      out.push({ c, date: dd });
    });
  }
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : min(a.c.start) - min(b.c.start));
}
/* 보강 추천: 결석한 수업의 다음 회차 바로 앞이나 바로 뒤의 빈 시간 */
function mkCands(a) {
  const tt = S.tt, st = tt.settings, g0 = min(st.gridStart), g1 = min(st.gridEnd), c = tt.classes.find(x => x.cid === a.cid); if (!c) return [];
  const len = min(c.end) - min(c.start), dur = len >= 120 ? 2 : 1, D = dur * 60, out = [], t = today();
  for (let i = 1; i <= 35 && out.length < 6; i++) {
    const d = pd(a.date); d.setDate(d.getDate() + i); const dd = ds(d), dw = KDAY[d.getDay()];
    if (dd < t || dw !== c.day || (c.from && c.from > dd) || (c.to && dd > c.to)) continue;
    if ((tt.cancels || []).some(x => x.cid === c.cid && x.date === dd)) continue;
    const occ = tt.classes.filter(x => x.day === dw && (!x.from || x.from <= dd) && (!x.to || dd <= x.to)).map(x => [min(x.start), min(x.end)])
      .concat((tt.busy || []).filter(b => b.date === dd).map(b => [min(b.start), min(b.end)]));
    [[min(c.start) - D, min(c.start), '다음 수업 바로 앞'], [min(c.end), min(c.end) + D, '다음 수업 바로 뒤']].forEach(([s, e, l]) => {
      if (s < g0 || e > g1 || occ.some(([p, q]) => s < q && p < e)) return;
      out.push({ date: dd, start: hm(s), end: hm(e), dur, lbl: l });
    });
  }
  return out.slice(0, 6);
}
const mkType = t => t === 'ne' ? 'n' : ['n', 'e', 's', 'w'].includes(t) ? t : 'e';
async function reHome() { const d = await api('home'); cache.set('c_home', d); S.tt = d.tt; S.me = d.me; return d; }
function mkSuggest(a, done) {
  const L = mkCands(a), c = S.tt.classes.find(x => x.cid === a.cid) || a, memo = `${sl(a.date)} 결석분`;
  const s = sheet('보강 시간 잡기', `<p class="sub" style="margin:0 0 12px">${sl(a.date)} (${dayOf(a.date)}) ${esc(a.title || c.title || '')} 결석분이에요. 다음 수업 앞뒤로 이어서 오면 편해요.</p>
    ${L.length ? `<p class="cap">추천 · 비어 있는 시간</p><div class="g">${L.map((x, i) => `<button class="r" data-mc="${i}"><span class="l"><b>${sl(x.date)} (${dayOf(x.date)}) ${x.start}–${x.end}</b><small>${x.lbl} · ${x.dur}시간</small></span><span class="v" style="color:var(--tint)">신청</span></button>`).join('')}</div>`
      : '<div class="g"><div class="empty">다음 수업 앞뒤로는 빈 시간이 없어요. 아래에서 다른 날을 골라 주세요.</div></div>'}
    <button class="btn sec" id="mc-other" style="margin-top:14px">다른 빈 시간 직접 고르기</button>
    <button class="btn sec" id="mc-later" style="margin-top:8px">나중에 할게요</button>`);
  $('#mc-later', s.el).onclick = () => s.close();
  $('#mc-other', s.el).onclick = () => { s.close(); makeupForm(done, null, { aid: a.aid, type: mkType(c.type), memo, date: '' }); };
  $$('[data-mc]', s.el).forEach(b => b.onclick = async () => {
    const x = L[+b.dataset.mc];
    if (!await ask(`${sl(x.date)} (${dayOf(x.date)}) ${x.start}–${x.end}<br>보강을 신청할까요?`, '신청')) return;
    try { await api('makeupRequest', { date: x.date, start: x.start, dur: x.dur, type: mkType(c.type), memo, aid: a.aid }); s.close(); toast('보강을 신청했어요. 선생님이 확인하면 확정돼요.'); done && done(); }
    catch (e) { toast(e.message); }
  });
}
function absenceForm(x, done) {
  const c = x.c, me = S.me.profile, sib = fam().filter(k => k.id !== me.id && (c.kids || []).includes(k.name));
  sheet('결석 알리기', `<div class="g"><div class="r t-${c.type}"><i class="sw"></i><span class="l"><b>${sl(x.date)} (${dayOf(x.date)}) ${esc(c.start)}–${esc(c.end)}</b><small>${esc(c.title)} · ${esc(me.name)}</small></span></div></div>
    <p class="cap">사유 (선택)</p><div class="g"><div class="r col"><textarea id="ab-why" maxlength="200" placeholder="예: 학교 행사, 병원 진료"></textarea></div></div>
    ${sib.length ? `<p class="cap">같은 반 ${relOf(fam()[0])}도 같이</p><div class="g">${sib.map(k => `<label class="r" style="cursor:pointer"><span class="l">${esc(k.name)}<small>같은 수업이라 같이 결석으로 알려요</small></span><input type="checkbox" class="ab-with" value="${esc(k.id)}" checked style="width:auto;flex:none"></label>`).join('')}</div>` : ''}
    <p class="foot">선생님께 바로 전달돼요. 결석한 수업은 수강료에 들어가지 않아요.</p>`,
    { saveText: '알리기', save: async v => {
      const r = await api('absenceRequest', { date: x.date, cid: c.cid, reason: $('#ab-why', v).value, with: $$('.ab-with:checked', v).map(i => i.value) });
      toast(r.count > 1 ? `${r.count}명 결석을 알렸어요` : '결석을 알렸어요');
      await reHome(); done();
      if (await ask('보강 날짜도 지금 잡을까요?', '보강 잡기')) mkSuggest({ aid: r.aid, cid: c.cid, date: x.date, title: c.title }, async () => { await reHome(); done(); });
    } });
}
async function vApply() {
  if (S.role !== 'member') { location.hash = '#login'; return; }
  const my = SEQ, old = cache.get('c_home');
  if (old) { S.tt = old.tt; S.me = old.me; } else { loading(); try { await reHome(); } catch (e) { return fail(e); } if (my !== SEQ) return; }
  chrome('apply');
  const render = () => {
    const me = S.me, A = me.absences || [], MK = me.makeups || [], t = today();
    const up = mySessions(S.tt), absOn = x => A.find(a => a.cid === x.c.cid && a.date === x.date);
    const mine = A.filter(a => a.date >= shiftDay(t, -14)).sort((a, b) => a.date < b.date ? -1 : 1);
    $('#view').innerHTML = `${kidBar()}<h1 class="lt">보강·결석 신청</h1><p class="sub">못 오는 날을 미리 알려 주세요. 보강 시간도 이어서 잡을 수 있어요.</p>
      ${me.absences === undefined ? '<div class="notice" style="margin-top:12px">결석 신청은 서버를 새 버전으로 바꾼 뒤에 쓸 수 있어요.</div>' : ''}
      <h2 class="hd">결석 알리기</h2>
      <div class="g">${up.length ? up.slice(0, 16).map((x, i) => { const a = absOn(x); return `<button class="r t-${x.c.type}" data-up="${i}" ${a ? 'disabled' : ''}><i class="sw"></i><span class="l"><b>${sl(x.date)} (${dayOf(x.date)}) ${esc(x.c.start)}–${esc(x.c.end)}</b><small>${esc(x.c.title)}</small></span>${a ? '<span class="pill hold">결석 알림</span>' : '<span class="v" style="color:var(--tint)">결석 알리기</span>'}</button>`; }).join('') : '<div class="empty">4주 안에 예정된 수업이 없어요.</div>'}</div>
      <p class="foot">앞으로 4주 동안의 수업이에요. 이미 시작한 수업은 선생님께 전화로 알려 주세요.</p>
      <h2 class="hd">알린 결석</h2>
      <div class="g">${mine.length ? mine.map(a => { const m = a.mid && MK.find(k => k.mid === a.mid);
        return `<div class="r" style="flex-wrap:wrap"><span class="l"><b>${sl(a.date)} (${dayOf(a.date)}) ${esc(a.start)} ${esc(a.title)}</b><small>${a.reason ? esc(a.reason) + ' · ' : ''}${m ? `보강 ${sl(m.date)} ${esc(m.start)} · ${m.status === '승인' ? '확정' : esc(m.status)}` : '보강 아직 안 잡음'}</small></span><span class="pill ${a.status === '확인' ? 'ok' : 'hold'}">${a.status === '확인' ? '선생님 확인' : '전달됨'}</span>
        ${!m || a.date >= t ? `<span style="display:flex;gap:6px;width:100%;justify-content:flex-end">${!m ? `<button class="btn sm" data-mk="${esc(a.aid)}">보강 잡기</button>` : ''}${a.date >= t ? `<button class="btn sm sec" data-ac="${esc(a.aid)}">결석 취소</button>` : ''}</span>` : ''}</div>`; }).join('') : '<div class="empty">알린 결석이 없어요.</div>'}</div>
      <h2 class="hd">보강<span class="sp"></span><button class="btn sm" id="mk-add">+ 보강 요청</button></h2>
      <div class="g">${MK.length ? MK.slice(0, 12).map(x => `<div class="r t-${x.type}"><i class="sw"></i><span class="l">${sl(x.date)} (${esc(dayOf(x.date))}) ${esc(x.start)}–${esc(x.end)}<small>${esc(TY[x.type] || '')} 보강${x.memo ? ' · ' + esc(x.memo) : ''}</small></span><span class="pill ${x.status === '승인' ? 'ok' : x.status === '보류' ? 'no' : 'hold'}">${esc(x.status === '승인' ? '확정' : x.status)}</span>${x.status === '검토 중' ? `<button class="btn sm sec" data-mkc="${esc(x.mid)}">취소</button>` : ''}</div>`).join('') : '<div class="empty">보강 내역이 없어요.</div>'}</div>
      <p class="foot">보강은 수업이 없는 빈 시간에만 잡을 수 있어요. 보강을 받으면 그 시간만큼 수강료에 들어가요.</p>
      <a class="bk-more" href="#propose" style="margin-top:18px">새 수업 시간이 필요하면 · 빈 시간에 수업 제안하기 ›</a>`;
    const again = async () => { try { await reHome(); } catch (e) {} if (location.hash === '#apply') render(); };
    $$('[data-up]').forEach(b => b.onclick = () => absenceForm(up[+b.dataset.up], render));
    $$('[data-mk]').forEach(b => b.onclick = () => mkSuggest(A.find(a => a.aid === b.dataset.mk), again));
    $$('[data-ac]').forEach(b => b.onclick = async () => { if (!await ask('결석 알림을 취소할까요?<br><small>수업에 올 수 있게 됐을 때 눌러 주세요.</small>', '알림 취소', true)) return; try { await api('absenceCancel', { aid: b.dataset.ac }); toast('취소했어요'); again(); } catch (e) { toast(e.message); } });
    $('#mk-add').onclick = () => makeupForm(again);
    $$('[data-mkc]').forEach(b => b.onclick = async () => { if (!await ask('보강 요청을 취소할까요?', '요청 취소', true)) return; try { await api('makeupCancel', { mid: b.dataset.mkc }); again(); } catch (e) { toast(e.message); } });
  };
  render();
  if (old) reHome().then(d => { if (my === SEQ && !$('.veil') && JSON.stringify(d) !== JSON.stringify(old)) render(); }).catch(() => {});
}
const shiftDay = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };

/* 우리 아이 수업을 누르면: 같은 반 친구 (다른 반은 서버가 보내지 않아요) */
function matesSheet(c) {
  const L = c.mates || [], lab = m => m.school ? `${m.school}${m.grade && m.grade !== '졸업' ? ' ' + m.grade + '학년' : m.grade === '졸업' ? ' 졸업' : ''}` : `${m.level || ''}${m.grade || ''}`;
  sheet(c.title || TY[c.type], `<div class="g"><div class="r t-${c.type}"><i class="sw"></i><span class="l"><b>${esc(c.day)}요일 ${esc(c.start)}–${esc(c.end)}</b><small>${esc(TY[c.type] || '')}</small></span></div></div>
    <p class="cap">함께 듣는 친구 ${L.length}명</p><div class="g">${L.length ? L.map(m => `<div class="r"><span class="l"><b>${esc(m.name)}</b>${m.me ? ' <span class="pill ok">우리 아이</span>' : ''}<small>${esc(lab(m))}</small></span></div>`).join('') : '<div class="empty">아직 보여 드릴 수 없어요.</div>'}</div>
    <p class="foot">우리 아이가 듣는 반의 친구만 보여요.</p>`);
}

/* ── 대표 소개 ── */
const TV = [['Gn0iWkBj5Og', '뉴스분석 - 연대보증, 다 폐지된 게 아니라고? 부작용까지?'], ['hsd0A7IOnNc', '뉴스분석 - 금융권 협업 부재에 지체되는 혁신금융'], ['mxP9zCYE7Ao', '농협 하나로마트 최초 일제 불매운동 동참...이례적'], ['2QunZ8XCSEw', '카드업계, VAN 수수료...일방적 인하 여전'],
  ['6_-2H2MUyw8', '갈 길 급한 혁신금융...뭉그적 금융사에 "속 탄다"'], ['Hm5ArOdt0oQ', "오픈뱅킹 이용기관 보안점검...비용 걸림돌은 '추경'"], ['1xH4m-oh3Co', '혁신금융 선정 6개 기업...빅데이터 다수 포함'], ['xioCYh5bgzc', '경실련, 금융 빅테이터 플랫폼 개인정보 유출 우려'],
  ['G9ZVTTrFWK0', '금융권에 불어닥친 수평관계, 의외로 반응이?!'], ['lYjhYXQWYH8', '키코(K.I.K.O.) 중소기업은 손해만 볼 뿐..아무런 힘도..없네요'], ['rWDREBNkuhI', '2019 여신금융협회 회장후보..벌써 치열하네요.'], ['zUJd9u1m2_Y', '금융권, 독거노인 돕기 앞장...사회적 책임 일환'],
  ['XwhypBEQrSs', '농협, 대학생 농촌봉사단 통해 농업가치 제고'], ['Lj96BvAlUXg', '농협중앙회 장애인고용 솔선수범'], ['VmTp1GVUaaQ', '최기철의 뉴스카페 (2019.6.12)']];
const CAREER = [
  ['지금', [['샘이 깊은 국어 교습소 대표', '안양 · 초4 – 고3 국어']]],
  ['가르친 곳', [['기파랑문해원 강사', ''], ['정동민국어논술 강사', ''], ['씨큐브코딩(CMS 코딩) 강사', '']]],
  ['기자', [['뉴스토마토 금융부 방송 기자', '방송 리포트 출연'], ['국회 정무위원회 장기 출입기자', '국회 출입기자 교육 수료'], ['국민의당 출입기자', ''], ['금융경제신문 금융부 기자', ''], ['테크월드 기자', '']]],
  ['학력 · 자격', [['전북대학교 경제학과 졸업', ''], ['신성고등학교 졸업', ''], ['독서논술지도사 1급', '한국직업능력진흥원']]]
];
const tvThumb = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
/* 직접 올린 영상: 파일 이름으로 제목과 기본 순서를 맞춰요 (관리 화면에서 바꿀 수 있어요) */
const TV_ORDER = ['뉴스분석 - 연대보증, 다 폐지된 게 아니라고? 부작용까지?', '뉴스분석 - 금융권 협업 부재에 지체되는 혁신금융', '신용평가사 검증위, 당신의 신용점수를 알아보자', '금융 샌드박스, 혁신금융서비스를 알아보자',
  '키코(K.I.K.O.) 중소기업은 손해만 볼 뿐.. 아무런 힘도.. 없네요', '2019 여신금융협회 회장후보.. 벌써 치열하네요.', '하나카드, 마일리지 소송 대법원 패소', '카드 수수료 인하 여파... 고용 질 악화, 피해는 또 고스라니',
  "KB손해보험 노조, '찍퇴' 인사발령 관련 인권위 진정 제기", '금리인하요구권 강화에 대책 마련 나선 은행권', '은행권 비대면 강화...지점은 줄었지만 성적표는 제각각', '갈 길 급한 혁신금융...뭉그적 금융사에 "속 탄다"',
  '혁신금융 선정 6개 기업...빅데이터 다수 포함', "오픈뱅킹 이용기관 보안점검...비용 걸림돌은 '추경'", '경실련, 금융 빅테이터 플랫폼 개인정보 유출 우려', '카드업계, VAN 수수료...일방적 인하 여전',
  '금융권에 불어닥친 수평관계, 의외로 반응이?!', '농협 하나로마트 최초 일제 불매운동 동참...이례적', '농협, 대학생 농촌봉사단 통해 농업가치 제고', '농협중앙회 장애인고용 솔선수범'];
const tvNorm = s => String(s).replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[^0-9A-Za-z가-힣]/g, '');
const tvMeta = name => { const k = tvNorm(name), i = TV_ORDER.findIndex(t => tvNorm(t) === k); return { title: i > -1 ? TV_ORDER[i] : String(name).replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_+/g, ' ').trim(), rank: i > -1 ? i : 999 }; };
const tvDur = s => { s = Math.round(s || 0); const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
function tvFrame(v) {
  const w = Math.min(960, v.videoWidth || 960), h = Math.round(w * (v.videoHeight || 540) / (v.videoWidth || 960)), c = document.createElement('canvas');
  c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h);
  return new Promise((res, rej) => { try { c.toBlob(b => b ? res(b) : rej(new Error('장면을 저장하지 못했어요.')), 'image/jpeg', .86); } catch (e) { rej(new Error('장면을 저장하지 못했어요.')); } });
}
/* 내 컴퓨터의 영상에서 길이와 기본 썸네일(20% 지점)을 미리 뽑아요 */
function tvLocal(file) {
  return new Promise(res => {
    const v = document.createElement('video'); let end = false; const done = r => { if (end) return; end = true; URL.revokeObjectURL(v.src); res(r); };
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file);
    v.onloadedmetadata = () => { v.currentTime = Math.min(v.duration * .2, 20); };
    v.onseeked = () => tvFrame(v).then(b => done({ blob: b, dur: v.duration })).catch(() => done({ blob: null, dur: v.duration }));
    v.onerror = () => done({ blob: null, dur: 0 }); setTimeout(() => done({ blob: null, dur: v.duration || 0 }), 20000);
  });
}
function upXHR(blob, name, onp) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest(); x.open('POST', CFG.api.replace(/\/$/, '') + '/up');
    x.setRequestHeader('x-token', S.token || ''); x.setRequestHeader('x-name', encodeURIComponent(name)); x.setRequestHeader('content-type', blob.type || 'application/octet-stream');
    if (onp) x.upload.onprogress = e => e.lengthComputable && onp(e.loaded / e.total);
    x.onload = () => { try { const j = JSON.parse(x.responseText); j.ok ? res(j.fid) : rej(new Error(j.error || '올리지 못했어요.')); } catch (e) { rej(new Error('올리지 못했어요.')); } };
    x.onerror = () => rej(new Error('인터넷 연결을 확인해 주세요.')); x.send(blob);
  });
}
function vAbout() {
  const own = cache.get('c_tv');
  $('#view').innerHTML = `<section class="ab-hero"><span class="ab-face"><img src="face-dark.png" alt=""></span><div><p class="hey">대표 소개</p><h1>최진영 <small>대표</small></h1></div>${S.role === 'admin' ? '<button class="btn sm sec" id="tvm" style="margin-left:auto">영상 관리</button>' : ''}</section>
    <div class="ab-intro"><p>반갑습니다. 최진영입니다.</p><p>기자로 일하며 매일 글을 읽고 쓰고 고쳤습니다. 현재는 강사로서 학생들의 가장 빛나는 시기를 함께합니다.</p><p>그래서 약속드립니다. 한순간도 허투루 보내지 않고, 성심껏 가르치겠습니다.</p></div>
    <div id="tvbox"></div>
    <h2 class="hd">약력</h2>
    <div class="ab-cv">${CAREER.map(([g, L]) => `<div class="cv-g"><p class="cv-h">${g}</p>${L.map(([t, s]) => `<div class="cv-i"><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</div>`).join('')}</div>`).join('')}</div>`;
  tvDraw(own && own.videos && own.videos.length ? own.videos : null);
  if (S.role === 'admin') $('#tvm').onclick = () => tvManage();
  window.scrollTo(0, 0);
  api('tv').then(d => { cache.set('c_tv', d); if (location.hash.startsWith('#about') && JSON.stringify(d) !== JSON.stringify(own) && !$('#tv video, #tv iframe')) tvDraw(d.videos.length ? d.videos : null); }).catch(() => {});
}
/* 영상이 올라가 있으면 그걸로, 아니면 유튜브 링크로 */
function tvDraw(vs) {
  const L = vs ? vs.map(v => ({ k: v.vid, t: v.title, img: v.poster, big: v.poster, dur: v.dur, src: v.url }))
    : TV.map(([id, t]) => ({ k: id, t, img: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, big: tvThumb(id), yt: id }));
  const box = $('#tvbox'); if (!box || !L.length) return;
  const cover = x => `<button class="tv-play" data-tv="${esc(x.k)}" aria-label="영상 재생">${x.big ? `<img src="${esc(x.big)}" alt="">` : ''}<i></i></button>`;
  box.innerHTML = `<div class="tv" id="tv">${cover(L[0])}</div><p class="tv-t" id="tvt">${esc(L[0].t)}</p>
    ${L.length > 1 ? `<div class="tv-more"><b>다른 리포트 ${L.length - 1}편</b><span>옆으로 넘겨 보세요 <i>›</i></span></div>
    <div class="tv-wrap"><div class="tv-rail" id="tvr">${L.map((x, i) => `<button class="tv-th${i ? '' : ' on'}" data-tvs="${esc(x.k)}" aria-label="${esc(x.t)}">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : `<em>${esc(x.t)}</em>`}<span>${String(i + 1).padStart(2, '0')}</span>${x.dur ? `<u>${tvDur(x.dur)}</u>` : ''}</button>`).join('')}</div><button class="tv-next" id="tvn" aria-label="다음 영상 보기">›</button></div>` : ''}`;
  const get = k => L.find(x => x.k === k);
  const play = x => { $('#tv').innerHTML = x.yt ? `<iframe src="https://www.youtube-nocookie.com/embed/${x.yt}?autoplay=1&rel=0&playsinline=1" title="${esc(x.t)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`
    : `<video src="${esc(x.src)}" ${x.big ? `poster="${esc(x.big)}"` : ''} controls autoplay playsinline preload="auto" controlslist="nodownload"></video>`; };
  const rail = $('#tvr', box), nx = $('#tvn', box);
  if (rail) {
    const edge = () => nx.classList.toggle('end', rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 8); rail.onscroll = edge; edge();
    nx.onclick = () => rail.scrollBy({ left: rail.clientWidth * .8, behavior: 'smooth' });
    if (!store.get('saem_tvhint')) { store.set('saem_tvhint', 1); setTimeout(() => { rail.scrollTo({ left: 90, behavior: 'smooth' }); setTimeout(() => rail.scrollTo({ left: 0, behavior: 'smooth' }), 700); }, 900); }
  }
  box.onclick = e => {
    const p = e.target.closest('[data-tv]'); if (p) { play(get(p.dataset.tv)); return; }
    const t = e.target.closest('[data-tvs]'); if (t) { const x = get(t.dataset.tvs); $$('[data-tvs]', box).forEach(b => b.classList.toggle('on', b === t)); $('#tvt').textContent = x.t; play(x); $('#tv').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  };
}
/* ── 관리자: 영상 올리기 · 순서 · 썸네일 · 제목 · 삭제 ── */
async function tvManage() {
  let L = (cache.get('c_tv') || {}).videos || [];
  const s = sheet('방송 영상 관리', `<p class="sub" style="margin:0 0 12px">컴퓨터에 있는 영상을 여러 개 한 번에 골라 올리세요. 제목과 순서는 파일 이름을 보고 자동으로 맞춰요.</p>
    <label class="btn" style="display:flex;justify-content:center"><input type="file" id="tvf" accept="video/mp4,video/*" multiple hidden>영상 올리기 (여러 개 선택)</label>
    <div id="tvq"></div><p class="cap" id="tvc"></p><div class="g" id="tvl"></div>
    <p class="foot">▲▼로 순서를 바꾸면 바로 저장돼요. ‘썸네일’에서 영상을 원하는 장면에 멈추고 ‘이 장면으로’를 누르세요. 영상은 하나에 99MB까지 올릴 수 있어요.</p>`);
  const v = s.el, sync = d => { L = d.videos; cache.set('c_tv', d); draw(); if ($('#tvbox')) tvDraw(L.length ? L : null); };
  const draw = () => {
    $('#tvc', v).textContent = L.length ? `올린 영상 ${L.length}개 · ${(L.reduce((a, x) => a + (x.size || 0), 0) / 1048576).toFixed(0)}MB` : '';
    $('#tvl', v).innerHTML = L.length ? L.map((x, i) => `<div class="r tvrow"><span class="tvp">${x.poster ? `<img src="${esc(x.poster)}" alt="">` : ''}<b>${i + 1}</b></span><span class="l">${esc(x.title)}<small>${tvDur(x.dur)}</small>
      <span class="tvb"><button class="btn sm sec" data-up="${i}" ${i ? '' : 'disabled'} aria-label="위로">▲</button><button class="btn sm sec" data-dn="${i}" ${i < L.length - 1 ? '' : 'disabled'} aria-label="아래로">▼</button><button class="btn sm sec" data-th="${i}">썸네일</button><button class="btn sm sec" data-ti="${i}">제목</button><button class="btn sm danger" data-rm="${i}">삭제</button></span></span></div>`).join('')
      : '<div class="empty">아직 올린 영상이 없어요. 지금은 유튜브 링크가 보여요.</div>';
  };
  draw();
  const order = async (i, j) => { const ids = L.map(x => x.vid); [ids[i], ids[j]] = [ids[j], ids[i]]; try { sync(await api('tvOrder', { ids })); } catch (e) { toast(e.message); } };
  $('#tvl', v).onclick = async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.up) order(+d.up, +d.up - 1); else if (d.dn) order(+d.dn, +d.dn + 1);
    else if (d.th) tvPoster(L[+d.th], sync);
    else if (d.ti) { const x = L[+d.ti]; const t = prompt('영상 제목', x.title); if (t && t.trim() && t !== x.title) try { sync(await api('tvSave', { vid: x.vid, title: t.trim() })); } catch (er) { toast(er.message); } }
    else if (d.rm) { const x = L[+d.rm]; if (!await ask(`‘${esc(x.title)}’ 영상을 지울까요?<br><small>저장 공간에서도 지워져요.</small>`, '삭제', true)) return; try { sync(await api('tvDelete', { vid: x.vid })); } catch (er) { toast(er.message); } }
  };
  $('#tvf', v).onchange = async e => {
    const fs = [...e.target.files].map(f => ({ f, ...tvMeta(f.name) })).sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'ko')); e.target.value = '';
    if (!fs.length) return;
    const q = $('#tvq', v), have = new Set(L.map(x => tvNorm(x.title)));
    q.innerHTML = `<div class="notice" style="margin-top:12px">올리는 동안 이 창을 닫지 말아 주세요.</div><div class="g" style="margin-top:8px">${fs.map((x, i) => `<div class="r"><span class="l">${esc(x.title)}<small id="tvs${i}">기다리는 중 · ${(x.f.size / 1048576).toFixed(0)}MB</small><span class="tvbar"><i id="tvbar${i}"></i></span></span></div>`).join('')}</div>`;
    let ok = 0;
    for (let i = 0; i < fs.length; i++) {
      const x = fs[i], st = $('#tvs' + i, v), bar = $('#tvbar' + i, v), say = t => { if (st) st.textContent = t; };
      if (have.has(tvNorm(x.title)) && !await ask(`‘${esc(x.title)}’은 이미 올라가 있어요.<br>한 번 더 올릴까요?`, '또 올리기')) { say('건너뜀 · 이미 있어요'); continue; }
      if (x.f.size > 99 * 1048576) { say('건너뜀 · 99MB보다 커요'); continue; }
      try {
        say('준비 중…'); const loc = await tvLocal(x.f);
        const fid = await upXHR(x.f.type ? x.f : new Blob([x.f], { type: 'video/mp4' }), x.f.name, p => { bar.style.width = (p * 100).toFixed(0) + '%'; say(`올리는 중 ${(p * 100).toFixed(0)}%`); });
        const poster = loc.blob ? await upXHR(loc.blob, 'poster.jpg') : '';
        await api('tvAdd', { fid, poster, title: x.title, dur: loc.dur, size: x.f.size }); ok++; have.add(tvNorm(x.title));
        say('완료'); bar.style.width = '100%';
      } catch (er) { say('실패 · ' + er.message); }
    }
    try { sync(await api('tv')); } catch (er) {}
    toast(`${ok}개를 올렸어요`);
  };
}
function tvPoster(x, sync) {
  const s = sheet('썸네일 고르기', `<p class="sub" style="margin:0 0 10px">영상을 재생하다가 원하는 장면에서 멈추세요. ±버튼으로 한 장면씩 맞출 수 있어요.</p>
    <div class="tv" style="aspect-ratio:16/9"><video id="tpv" src="${esc(x.url)}" crossorigin="anonymous" controls playsinline preload="auto" style="position:absolute;inset:0;width:100%;height:100%;background:#000"></video></div>
    <div class="tpb"><button class="btn sm sec" data-sk="-5">-5초</button><button class="btn sm sec" data-sk="-1">-1초</button><button class="btn sm sec" data-sk="-0.2">-한 장면</button><button class="btn sm sec" data-sk="0.2">+한 장면</button><button class="btn sm sec" data-sk="1">+1초</button><button class="btn sm sec" data-sk="5">+5초</button></div>
    <p class="cap">지금 썸네일</p><div class="tpn">${x.poster ? `<img src="${esc(x.poster)}" alt="">` : '<span>없음</span>'}</div>`,
    { saveText: '이 장면으로', save: async v => {
      const vd = $('#tpv', v); vd.pause(); if (!vd.videoWidth) throw new Error('영상이 아직 안 열렸어요. 잠시 뒤 다시 눌러 주세요.');
      const b = await tvFrame(vd), fid = await upXHR(b, 'poster.jpg');
      sync(await api('tvSave', { vid: x.vid, poster: fid })); toast('썸네일을 바꿨어요');
    } });
  const vd = $('#tpv', s.el); vd.addEventListener('loadedmetadata', () => { if (!vd.currentTime) vd.currentTime = Math.min(5, vd.duration / 3); }, { once: true });
  $('.tpb', s.el).onclick = e => { const b = e.target.closest('[data-sk]'); if (!b) return; vd.pause(); vd.currentTime = Math.max(0, Math.min(vd.duration || 0, vd.currentTime + +b.dataset.sk)); };
}

/* ── 관리: 신청함 (결석 · 보강 · 수업 제안 한 곳에서) ── */
function aInbox(el) {
  const A = S.adm, n = { absences: (A.absences || []).filter(x => x.status === '접수').length, makeups: (A.makeups || []).filter(x => x.status === '검토 중').length, proposals: A.proposals.filter(p => p.status === '검토 중').length };
  const sub = S.inSub || (n.absences ? 'absences' : n.makeups ? 'makeups' : n.proposals ? 'proposals' : 'absences');
  el.onclick = null;
  el.innerHTML = `<div class="chips" id="inseg">${[['absences', '결석'], ['makeups', '보강'], ['proposals', '수업 제안']].map(([k, l]) => `<button class="chip" data-in="${k}" aria-pressed="${k === sub}">${l}${n[k] ? ` <span class="cnt">${n[k]}</span>` : ''}</button>`).join('')}</div><div id="inpane" style="margin-top:14px"></div>`;
  $('#inseg', el).onclick = e => { const b = e.target.closest('[data-in]'); if (!b) return; S.inSub = b.dataset.in; aInbox(el); };
  ({ absences: aAbsences, makeups: aMakeups, proposals: aProposals })[sub]($('#inpane', el));
}
function aAbsences(el) {
  let f = '다가오는';
  const draw = () => {
    const t = today(), all = S.adm.absences || [];
    const L = f === '다가오는' ? all.filter(x => x.date >= t).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : min(a.start) - min(b.start)) : all.filter(x => x.date < t).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 80);
    const by = {}; L.forEach(x => (by[x.date] = by[x.date] || []).push(x));
    $('#ablist', el).innerHTML = Object.keys(by).length ? Object.entries(by).map(([d, xs]) => `<p class="cap">${sl(d)} (${dayOf(d)})${d === t ? ' · 오늘' : ''} · ${xs.length}명</p><div class="g">${xs.map(x => {
      const m = S.adm.members.find(y => y.id === x.id), mk = x.mid && (S.adm.makeups || []).find(k => k.mid === x.mid);
      return `<div class="r"><span class="l"><b>${esc(m ? m.name : x.id)}</b> <small style="display:inline">${esc(m ? m.label : '')}</small><small>${esc(x.start)}–${esc(x.end)} ${esc(x.title)}${x.reason ? ' · “' + esc(x.reason) + '”' : ''}${mk ? ` · 보강 ${sl(mk.date)} ${esc(mk.start)} ${mk.status === '승인' ? '확정' : esc(mk.status)}` : ''}</small></span>
      <span style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">${x.status === '접수' ? `<button class="btn sm" data-ak="${esc(x.aid)}">확인</button>` : '<span class="pill ok">확인</span>'}<button class="btn sm sec" data-ax="${esc(x.aid)}">삭제</button></span></div>`; }).join('')}</div>`).join('') : `<div class="g"><div class="empty">${f === '다가오는' ? '다가오는 결석이 없어요.' : '지난 결석이 없어요.'}</div></div>`;
  };
  el.innerHTML = `<div class="hd">결석<span class="sp"></span><button class="btn sm" id="ab-new">+ 결석 추가</button></div><div id="abf"></div><div id="ablist"></div><p class="foot">학부모가 미리 알린 결석이 들어와요. ‘확인’을 누르면 학부모 화면에 ‘선생님 확인’으로 보여요. 전화로 들은 결석은 ‘+ 결석 추가’로 넣어 두면 수업 준비에도 보여요.</p>`;
  seg($('#abf', el), [['다가오는', '다가오는'], ['지난', '지난']], f, v => { f = v; draw(); });
  if (S.adm.absences === undefined) { $('#ablist', el).innerHTML = '<div class="g"><div class="empty">서버를 새 버전으로 바꾸면 결석 신청이 여기에 보여요.</div></div>'; return; }
  draw();
  const reload = async () => { S.adm = await api('adminData'); cache.set('c_adm', S.adm); draw(); };
  $('#ab-new', el).onclick = () => sheet('결석 추가', `<div class="g"><div class="r"><label for="ab-id">학생</label><select id="ab-id">${memberOpts()}</select></div>
      <div class="r"><label for="ab-date">날짜</label><input id="ab-date" type="date" value="${today()}"></div>
      <div class="r col"><label for="ab-why">사유</label><textarea id="ab-why" placeholder="예: 어머님 전화 · 감기"></textarea></div></div><p class="foot">그 날 그 학생의 수업을 찾아서 결석으로 넣어요.</p>`,
    { save: async v => { await api('absenceSave', { id: $('#ab-id', v).value, date: $('#ab-date', v).value, reason: $('#ab-why', v).value }); toast('넣었어요'); await reload(); } });
  el.onclick = async e => {
    const k = e.target.closest('[data-ak]'), x = e.target.closest('[data-ax]');
    if (k) { k.disabled = true; try { await api('absenceDecide', { aid: k.dataset.ak, status: '확인' }); await reload(); } catch (er) { toast(er.message); k.disabled = false; } }
    if (x) { if (!await ask('이 결석을 지울까요?', '삭제', true)) return; try { await api('absenceDelete', { aid: x.dataset.ax }); await reload(); } catch (er) { toast(er.message); } }
  };
}

/* ── EBS 올패스 대조 (관리자만) ── */
async function readXlsx(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), td = new TextDecoder();
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('엑셀(.xlsx) 파일이 아니에요.');
  const n = dv.getUint16(e + 10, true), F = {}; let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) { const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true); F[td.decode(buf.subarray(p + 46, p + 46 + nl))] = { m: dv.getUint16(p + 10, true), cs: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) }; p += 46 + nl + xl + cl; }
  const get = async k => { const f = F[k]; if (!f) return ''; const o = f.off, st = o + 30 + dv.getUint16(o + 26, true) + dv.getUint16(o + 28, true), d = buf.subarray(st, st + f.cs);
    return f.m ? new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : td.decode(d); };
  const X = s => new DOMParser().parseFromString(s, 'application/xml'), tx = el => [...el.getElementsByTagName('t')].map(t => t.textContent).join('');
  const ss = [...X(await get('xl/sharedStrings.xml') || '<a/>').getElementsByTagName('si')].map(tx);
  const sh = Object.keys(F).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0]; if (!sh) throw new Error('시트를 찾지 못했어요.');
  return [...X(await get(sh)).getElementsByTagName('row')].map(r => { const out = [];
    [...r.getElementsByTagName('c')].forEach(c => { const col = (c.getAttribute('r') || 'A').replace(/\d/g, '').split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
      out[col] = t === 's' ? ss[+(v && v.textContent)] || '' : t === 'inlineStr' ? tx(c) : v ? v.textContent : ''; });
    return out; });
}
function passParse(rows, file) {
  const hi = rows.findIndex(r => r && r.some(x => String(x || '').trim() === '교재명')); if (hi < 0) throw new Error('‘교재명’ 칸이 있는 올패스 목록이 아니에요.');
  const h = rows[hi].map(x => String(x || '').trim()), ix = k => h.indexOf(k), cols = ['학교급', '과목', '학년', '시리즈', '교재명'].map(ix);
  const top = rows.slice(0, hi).flat().join(' '), m = /(20\d\d)[_.\-\s년]+(\d{1,2})[_.\-\s월]+(\d{1,2})/.exec(top) || /(20\d\d)(\d\d)(\d\d)/.exec(file.name);
  return { date: m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : today(), file: file.name, items: rows.slice(hi + 1).map(r => cols.map(i => i < 0 ? '' : String(r[i] || '').trim())).filter(r => r[4]) };
}
const pNorm = s => String(s).toLowerCase().replace(/\(?\d{4}\s*개정\)?/g, '').replace(/ebs/g, '').replace(/[^0-9a-z가-힣]/g, '');
const pTok = s => String(s).replace(/[!—\-·()]/g, ' ').split(/\s+/).map(pNorm).filter(Boolean);
/* 커리큘럼 교재 하나를 올패스 목록과 맞춰 봐요 */
function passMatch(b, items, mk) {
  mk = mk || {};
  if (mk.st === 'skip') return { st: 'skip' };
  if (mk.link) { const it = items.find(x => x[4] === mk.link); return it ? { st: 'yes', how: '직접 연결', it } : { st: 'gone', link: mk.link }; }
  if (mk.st === 'none') return { st: 'no', how: '없음 확정' };
  const tk = pTok(b.n), yrOk = x => !b.py || x[4].includes(b.py), N = pNorm(b.n);
  const c = items.filter(x => { const k = pNorm(x[4]); return yrOk(x) && tk.every(t => k.includes(t)); });
  const ex = c.filter(x => pNorm(x[4].replace(/\(.*?\)/g, '').replace(/20\d\d(학년도)?/g, '')) === N);
  if (ex.length === 1 || (c.length === 1 && ex.length === 0 && pNorm(c[0][4]).length - N.length < 12)) return { st: 'yes', how: '자동', it: ex[0] || c[0] };
  if (c.length) return { st: 'check', cands: c };
  return { st: /예정/.test(b.st || '') ? 'soon' : 'no', how: '자동' };
}
const PST = { yes: ['올패스 있음', 'ok'], no: ['구입 필요', 'no'], check: ['확인 필요', 'hold'], soon: ['출간 전', 'hold'], gone: ['목록에서 빠짐', 'no'], skip: ['대조 제외', ''] };
const PBUY = ['', '구입함', '스캔 완료'];
function passBooks() {
  const C = window.SAEM_CUR; if (!C) return [];
  const use = {}, add = (id, t) => (use[id] = use[id] || []).push(t);
  Object.entries(C.PLAN).forEach(([y, L]) => L.forEach(([id, o]) => add(id, `${y} ${String(o).split(' ')[0]}`)));
  C.SP.forEach(s => s.ids.forEach(id => add(id, s.n)));
  return C.B.filter(b => use[b.id]).map(b => ({ ...b, use: use[b.id] }));
}
async function vPass() {
  if (S.role !== 'admin') { location.hash = '#login'; return; }
  const my = SEQ; loading();
  try {
    if (!window.SAEM_CUR) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'curriculum.js?v=' + Date.now(); s.onload = ok; s.onerror = () => no(new Error('커리큘럼을 불러오지 못했어요.')); document.head.appendChild(s); });
    S.pass = await api('passGet');
    if (!S.pass.cur) S.pass.base = await fetch('allpass.json?v=20261220').then(r => r.json());
  } catch (e) { return fail(e); }
  if (my !== SEQ) return;
  const F = S.pf = S.pf || { st: '', q: '' };
  const render = () => {
    const P = S.pass, cur = P.cur || P.base, items = cur.items, marks = P.marks || {}, books = passBooks();
    const R = books.map(b => ({ b, m: passMatch(b, items, marks[b.id]), mk: marks[b.id] || {} }));
    const cnt = k => R.filter(r => k === 'no' ? ['no', 'gone'].includes(r.m.st) : r.m.st === k).length;
    /* 지난 목록과 비교: 상태가 바뀐 교재 */
    const ch = P.prev ? R.map(r => ({ ...r, was: passMatch(r.b, P.prev.items, r.mk).st })).filter(r => (r.was === 'yes') !== (r.m.st === 'yes') && r.m.st !== 'skip') : [];
    const q = pNorm(F.q), qok = s => !q || pNorm(s).includes(q);
    const show = R.filter(r => (!F.st || (F.st === 'no' ? ['no', 'gone'].includes(r.m.st) : r.m.st === F.st)) && (qok(r.b.n) || qok(r.b.sn || '') || r.b.use.some(qok) || (r.m.it && qok(r.m.it[4]))));
    const hits = q && q.length >= 2 ? items.filter(x => qok(x[4]) || qok(x[3])).slice(0, 40) : [];
    $('#view').innerHTML = `<h1 class="lt">올패스 대조</h1><p class="sub">커리큘럼 교재 ${books.length}권을 EBS 올패스 목록(${esc(cur.date)} 기준 · ${items.length}권)과 맞춰 봐요. 관리자만 보여요.</p>
      <div class="pst">${[['yes', '올패스로 해결'], ['no', '구입 필요'], ['check', '확인 필요'], ['soon', '출간 전']].map(([k, l]) => `<button data-pf="${k}" class="${F.st === k ? 'on' : ''}"><b>${cnt(k)}</b><span>${l}</span></button>`).join('')}</div>
      ${ch.length ? `<div class="notice" style="margin-top:12px"><b>지난 목록(${esc(P.prev.date)})과 달라진 교재 ${ch.length}권</b><br>${ch.map(r => `${esc(r.b.sn || r.b.n)} — ${r.m.st === 'yes' ? '올패스에 새로 들어옴 · 살 필요 없어요' : '올패스에서 빠짐 · 구입 필요'}`).join('<br>')}</div>` : ''}
      <div class="mflt" style="margin-top:14px"><input type="search" id="pq" placeholder="교재 이름, 학년(중1), 시리즈로 찾기" value="${esc(F.q)}">${F.st || F.q ? '<button class="btn sm sec" id="pclr">전체 보기</button>' : ''}</div>
      <div class="g">${show.length ? show.map(r => { const [l, c] = PST[r.m.st], buy = r.mk.buy;
        return `<button class="r" data-pb="${esc(r.b.id)}"><span class="l"><b>${esc(r.b.n)}</b><small>${esc(r.b.use.join(' · '))}${r.m.it ? ` · <span style="color:var(--tint)">${esc(r.m.it[4])}</span>` : ''}${r.m.st === 'check' ? ` · 후보 ${r.m.cands.length}권` : ''}${r.m.st === 'gone' ? ` · 연결했던 ‘${esc(r.m.link)}’이 목록에 없어요` : ''}${r.b.py ? ` · ${esc(r.b.py)}년판 기준` : ''}</small></span>
          <span style="display:flex;flex-direction:column;gap:4px;align-items:flex-end"><span class="pill ${c}">${l}</span>${buy ? `<span class="pill ok">${esc(buy)}</span>` : ''}</span></button>`; }).join('') : '<div class="empty">맞는 교재가 없어요.</div>'}</div>
      ${hits.length ? `<p class="cap">올패스 전체 목록에서 찾은 책 ${hits.length}${hits.length === 40 ? '+' : ''}권</p><div class="g">${hits.map(x => { const lk = R.find(r => r.m.it === x); return `<div class="r"><span class="l">${esc(x[4])}<small>${esc([x[0], x[1], x[2], x[3]].filter(Boolean).join(' · '))}</small></span>${lk ? `<span class="pill ok">${esc(lk.b.use[0])}</span>` : ''}</div>`; }).join('')}</div>` : ''}
      <h2 class="hd">목록 갱신</h2>
      <div class="g"><div class="r"><span class="l">올패스 목록<small>${esc(cur.date)} 기준 · ${items.length}권 · ${P.cur ? esc(cur.file || '') : '처음 받은 목록 (아직 서버에 올리지 않음)'}${P.prev ? ` · 이전 목록 ${esc(P.prev.date)}` : ''}</small></span><label class="btn sm"><input type="file" id="pfile" accept=".xlsx" hidden>새 목록 올리기</label></div>
      <div class="r"><span class="l">커리큘럼<small>교재를 바꾸면 이 화면에 바로 반영돼요. 새로 들어온 교재는 자동으로 다시 맞춰 봐요.</small></span></div></div>
      <p class="foot">EBS에서 ‘구독 이용 가능 교재’ 엑셀을 새로 받아 올리면, 지난 목록과 비교해 달라진 교재를 맨 위에 알려 드려요. 이름이 조금 달라 자동으로 못 맞춘 책은 눌러서 직접 연결하면, 목록이 바뀌어도 그 연결을 기억해요.</p>`;
    $$('[data-pf]').forEach(b => b.onclick = () => { F.st = F.st === b.dataset.pf ? '' : b.dataset.pf; render(); });
    const qi = $('#pq'); let qt; qi.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { F.q = qi.value.trim(); render(); const n = $('#pq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    const c = $('#pclr'); if (c) c.onclick = () => { F.st = ''; F.q = ''; render(); };
    $$('[data-pb]').forEach(b => b.onclick = () => { const r = R.find(x => x.b.id === b.dataset.pb); passSheet(r, items, render); });
    $('#pfile').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { const d = passParse(await readXlsx(f), f); if (!await ask(`${esc(d.date)} 기준 ${d.items.length}권 목록으로 바꿀까요?<br><small>지금 목록은 ‘이전 목록’으로 남겨서 비교해 드려요.</small>`, '바꾸기')) return;
        if (!P.cur && P.base) await api('passSave', P.base);
        S.pass = await api('passSave', d); toast('목록을 바꿨어요'); render(); } catch (er) { toast(er.message); }
    };
  };
  render();
}
function passSheet(r, items, done) {
  const b = r.b, m = r.m, mk = r.mk;
  const s = sheet(b.sn || b.n, `<div class="g"><div class="r"><span class="l"><b>${esc(b.n)}</b><small>${esc(b.use.join(' · '))}${b.st ? ' · ' + esc(b.st) : ''}${b.py ? ` · ${esc(b.py)}년판이어야 해요` : ''}</small></span><span class="pill ${PST[m.st][1]}">${PST[m.st][0]}</span></div>
      ${m.it ? `<div class="r"><span class="l">올패스 교재<small>${esc(m.it[4])} · ${esc(m.how)}</small></span></div>` : ''}</div>
    ${['no', 'gone'].includes(m.st) ? `<p class="cap">구입 · 스캔</p><div class="chips">${PBUY.map(k => `<button class="chip" data-buy="${k}" aria-pressed="${(mk.buy || '') === k}">${k || '아직'}</button>`).join('')}</div>` : ''}
    <p class="cap">${m.st === 'check' ? '이 중에 맞는 책을 눌러 연결하세요' : '올패스 목록에서 찾아 직접 연결'}</p>
    <input type="search" id="psq" placeholder="책 이름 일부" value="${esc(m.st === 'check' ? '' : (b.sn || '').split(' ')[0])}" style="width:100%;height:40px;border-radius:12px;border:1px solid var(--sep);padding:0 12px;font:inherit">
    <div class="g" id="psl" style="margin-top:8px"></div>
    <div class="stack" style="margin-top:14px">${m.st !== 'no' || mk.st !== 'none' ? '<button class="btn sec" data-ps="none">올패스에 없음으로 확정</button>' : ''}${mk.link || mk.st ? '<button class="btn sec" data-ps="auto">자동 대조로 되돌리기</button>' : ''}${mk.st !== 'skip' ? '<button class="btn sec" data-ps="skip">대조에서 빼기 (참고용 책 등)</button>' : ''}</div>`);
  const v = s.el, save = async o => { try { const r2 = await api('passMark', { id: b.id, ...o }); S.pass.marks = r2.marks; s.close(); toast('저장했어요'); done(); } catch (e) { toast(e.message); } };
  const list = () => { const q = pNorm($('#psq', v).value), L = m.st === 'check' && !q ? m.cands : q.length >= 2 ? items.filter(x => pNorm(x[4]).includes(q)).slice(0, 30) : [];
    $('#psl', v).innerHTML = L.length ? L.map((x, i) => `<button class="r" data-pl="${i}"><span class="l">${esc(x[4])}<small>${esc([x[0], x[1], x[3]].filter(Boolean).join(' · '))}</small></span><span class="v" style="color:var(--tint)">연결</span></button>`).join('') : `<div class="empty">${q.length >= 2 ? '찾는 책이 없어요.' : '두 글자 이상 적어 주세요.'}</div>`;
    $$('[data-pl]', v).forEach(x => x.onclick = () => save({ link: L[+x.dataset.pl][4], st: '' })); };
  let t; $('#psq', v).oninput = () => { clearTimeout(t); t = setTimeout(list, 250); }; list();
  $$('[data-ps]', v).forEach(x => x.onclick = () => { const k = x.dataset.ps; save(k === 'auto' ? { link: '', st: '' } : { link: '', st: k }); });
  $$('[data-buy]', v).forEach(x => x.onclick = () => save({ buy: x.dataset.buy }));
}

/* ── router ── */
async function route() {
  const my = ++SEQ;
  const h = location.hash.slice(1) || 'home', [r0, sub] = h.split('/'), r = r0.split('?')[0];
  $('#view').className = 'wrap'; $('#view').onclick = null; document.body.classList.remove('solo');
  $$('body > .veil').forEach(v => v.remove());
  if (S.role === 'member' && !S.me) { const c = cache.get('c_home'); if (c && !S.tt) S.tt = c.tt; }
  if (S.role === 'member' && !S.me) { const c = cache.get('c_home'); if (c) S.me = c.me; }
  if (my !== SEQ) return;
  chrome(r);
  window.scrollTo(0, 0);
  if (!S.pa && S.token && (S.role === 'admin' || S.me)) { S.pa = 1; setTimeout(pushAuto, 2500); }
  ({ home: vHome, consult: vConsult, progress: vProgress, plan: vPlan, notes: vNotes, rules: vRules, login: vLogin, propose: vPropose, apply: vApply, about: vAbout, allpass: vPass, my: vMy, board: vBoard, admin: () => vAdmin(sub), install: vInstall, n: () => vNotice(sub), msg: vMsg }[r] || vHome)();
}
document.addEventListener('click', e => { if (e.target.closest('[data-goto-books]')) S.goBooks = true; });
document.addEventListener('click', e => { const b = e.target.closest('button.btn, .chip'); if (!b) return; setTimeout(() => { if (NET.n > 0 && document.contains(b) && b.disabled) { b.classList.add('busy'); const off = () => { if (NET.n === 0) b.classList.remove('busy'); else setTimeout(off, 150); }; setTimeout(off, 150); } }, 0); }, true);
/* ── 크리스마스 시즌: 11월 15일 ~ 2월 1일만 자동으로 (12월 26일부터는 새해 인사) ── */
const XMAS = (() => { const t = new Date(), m = t.getMonth(), d = t.getDate(); return (m === 10 && d >= 15) || m === 11 || m === 0 || (m === 1 && d <= 1); })();
const NEWYEAR = (() => { const t = new Date(); return (t.getMonth() === 11 && t.getDate() >= 26) || t.getMonth() < 2; })();
const HAT = '<svg class="hat" viewBox="0 0 64 48" aria-hidden="true"><path d="M6 38 C14 14 34 2 52 10 C46 14 44 22 46 32 Z" fill="#c8102e"/><path d="M52 10 C46 14 44 22 46 32 L40 33 C39 22 43 13 52 10Z" fill="#9b0f24"/><rect x="2" y="32" width="50" height="11" rx="5.5" fill="#fbf7f0"/><circle cx="55" cy="10" r="6" fill="#fbf7f0"/></svg>';
/* 홈 맨 위 띠: 평소엔 짙은 초록 + 나무 띠, 시즌엔 빨강 + 금색 오너먼트 */
function heroBand(isM) {
  const p = isM && S.me ? S.me.profile : null;
  const ey = XMAS ? (NEWYEAR ? 'HAPPY NEW YEAR' : 'SEASON’S GREETINGS') : '안양 · 초4 – 고3 국어';
  const tt = XMAS ? (NEWYEAR ? 'Happy New Year' : 'Merry Christmas') : p ? `${esc(p.name)} 학생, 반가워요!` : '샘이 깊은 국어';
  const sb = XMAS ? (p ? `${esc(p.name)} 학생, ` : '') + (NEWYEAR ? '새해 복 많이 받으세요. 올해도 함께 즐겁게 공부해요.' : '포근하고 따뜻한 연말 보내세요.')
    : p ? `${esc(p.label)} · 이번 주 시간표와 교재를 한눈에 봐요.` : '읽는 힘부터 수능까지, 한 줄로 이어지는 국어.';
  const orn = XMAS ? [[6, 12], [14, 24], [24, 8], [62, 16], [71, 6], [96, 22]].map(([x, h]) => `<i class="orn" style="left:${x}%;height:${h}px"></i>`).join('') : '';
  return `<section class="hband">${XMAS ? '<canvas id="hsnow" aria-hidden="true"></canvas>' + orn : ''}<div class="hin"><div class="htx"><p class="hey">${ey}</p><h1 class="htt">${tt}</h1><p class="hsb">${sb}</p>${!S.role ? '<a class="hcta" href="#consult">상담 신청하기 ›</a>' : ''}</div>
    <span class="hface"><img src="face-dark.png" alt="최진영 소장 캐릭터">${XMAS ? HAT : ''}</span></div></section>`;
}
function flakes(c, col, dens) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const g = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1); let W, H, F = [], on = true;
  const flake = any => ({ x: Math.random() * W, y: any ? Math.random() * H : -10, r: (Math.random() * 1.6 + .8) * dpr, v: (Math.random() * .35 + .25) * dpr, s: Math.random() * 6.28, a: Math.random() * .45 + .4 });
  const size = () => { const r = c.getBoundingClientRect(); W = c.width = Math.max(1, r.width * dpr); H = c.height = Math.max(1, r.height * dpr); const n = Math.round(Math.min(70, r.width * r.height / dens)); while (F.length < n) F.push(flake(true)); F.length = n; };
  let last = 0;
  const tick = t => {
    if (!on || !document.contains(c)) return;
    requestAnimationFrame(tick); if (document.hidden || t - last < 33) return; last = t;
    g.clearRect(0, 0, W, H);
    F.forEach((f, i) => { f.y += f.v; f.s += .012; f.x += Math.sin(f.s) * .3 * dpr; if (f.y > H + 6) F[i] = flake(false); g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.283); g.fillStyle = `rgba(${col},${f.a})`; g.fill(); });
  };
  size(); addEventListener('resize', size); requestAnimationFrame(tick);
  return () => { on = false; removeEventListener('resize', size); };
}
function heroSnow() { const c = $('#hsnow'); if (c) flakes(c, '255,255,255', 5000); }
function snow() {
  if (!XMAS) return;
  const c = document.createElement('canvas'); c.id = 'snow'; c.setAttribute('aria-hidden', 'true'); document.body.prepend(c);
  flakes(c, '160,150,140', 16000);
}
/* 홈 ‘교재’ 탭: 화면 이동 없이 가운데에서 넘겨 보기 */
const SHELF = [['e', '초등'], ['m', '중등'], ['h', '고등'], ['x', '비문학 특강']];
function shelfItems(k) {
  if (!CUR) return [];
  const BK = Object.fromEntries(CUR.B.map(b => [b.id, b])), seen = new Set(), out = [];
  if (k === 'x') CUR.SP.forEach(sp => sp.ids.forEach(id => { if (BK[id] && !seen.has(id)) { seen.add(id); out.push({ b: BK[id], tag: sp.n }); } }));
  else (CUR.T.find(t => t.k === k) || { ys: [] }).ys.forEach(y => (CUR.PLAN[y] || []).forEach(([id, w]) => { if (BK[id] && !seen.has(id)) { seen.add(id); out.push({ b: BK[id], tag: `${y} ${w}` }); } }));
  return out;
}
function bookCover(b, cls = '') { const src = window.SAEM_COV && window.SAEM_COV[b.id]; return src ? `<img src="${src}" alt="" class="${cls}" loading="lazy">` : `<div class="ph ${cls}">${esc(b.sn || b.n)}</div>`; }
function bookShelf(box) {
  if (!S.shelf) { const k = S.role === 'member' && S.me ? (curKey(S.me.profile) || '')[0] : ''; S.shelf = { 초: 'e', 중: 'm', 고: 'h' }[k] || 'm'; }
  const L = shelfItems(S.shelf);
  box.innerHTML = `<div class="bk-top"><div class="chips">${SHELF.map(([k, n]) => `<button class="chip" data-sh="${k}" aria-pressed="${k === S.shelf}">${n}</button>`).join('')}</div>
    <div class="bk-nav"><button data-mv="-1" aria-label="이전 교재">‹</button><button data-mv="1" aria-label="다음 교재">›</button></div></div>
    <div class="bk-rail" id="rail">${L.map(({ b, tag }) => `<button class="bk" data-bk="${esc(b.id)}"><div class="cv">${bookCover(b)}</div><span class="wh">${esc(tag)}</span><b>${esc(b.sn || b.n)}</b><small>${esc(b.d || '')}</small></button>`).join('')}</div>
    <a class="bk-more" href="books.html">전체 커리큘럼 보기 ›</a>`;
  const rail = $('#rail', box), nav = $$('[data-mv]', box);
  const upd = () => { nav[0].disabled = rail.scrollLeft < 8; nav[1].disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 8; };
  rail.addEventListener('scroll', upd, { passive: true }); upd();
  nav.forEach(b => b.onclick = () => rail.scrollBy({ left: +b.dataset.mv * Math.max(164, rail.clientWidth - 164), behavior: 'smooth' }));
  $$('[data-sh]', box).forEach(b => b.onclick = () => { S.shelf = b.dataset.sh; bookShelf(box); });
  $$('[data-bk]', box).forEach(b => b.onclick = () => bookSheet(CUR.B.find(x => x.id === b.dataset.bk), L.find(x => x.b.id === b.dataset.bk).tag));
  if (!window.SAEM_COV) addEventListener('saem-cov', () => { if (document.contains(box) && !box.hidden) bookShelf(box); }, { once: true });
}
function bookSheet(b, tag) {
  const toc = (b.toc || []).map(t => t[0] === '#' ? `<li class="part">${esc(t.slice(1))}</li>` : `<li>${esc(t)}</li>`).join('');
  sheet(b.sn || b.n, `<div class="bkd">${bookCover(b)}<span><span class="pill hold" style="margin-bottom:6px;display:inline-block">${esc(tag)}</span><b>${esc(b.n)}</b><p>${esc(b.d || '')}${b.r ? '<br>대상 ' + esc(b.r) : ''}${b.pg ? ' · ' + b.pg + '쪽' : ''}</p></span></div>
    ${b.u ? `<a class="btn" style="margin-top:16px" href="${buyUrl(b)}" target="_blank" rel="noopener">네이버 최저가로 찾기 ›</a>` : b.st ? `<p class="foot">${esc(b.st)}</p>` : ''}
    ${toc ? `<p class="cap">목차</p><div class="g"><ul class="toc">${toc}</ul></div>` : ''}`);
}
/* ═════ 학생 화면으로 보기 (관리자 · 보기 전용) ═════ */
function clearMemberCache() { Object.keys(localStorage).filter(k => /^c_(home|me_)/.test(k)).forEach(k => store.set(k, null)); }
function resetMemberState() { S.me = null; S.tt = null; S.notes = null; S.month = null; S.rcm = null; S.as = null; store.set('saem_as', null); S.bm = 1; clearMemberCache(); }
function viewAs(m) {
  S.view = m.id; S.viewName = m.name; store.set('saem_view', JSON.stringify({ id: m.id, name: m.name }));
  S.role = 'member'; resetMemberState(); $$('.veil').forEach(v => v.remove());
  if (location.hash === '#home') route(); else location.hash = '#home';
  toast(`${m.name} 학생 화면이에요. 저장은 안 돼요`);
}
function viewExit() {
  S.view = null; S.viewName = null; store.set('saem_view', null);
  S.role = 'admin'; resetMemberState(); $$('.veil').forEach(v => v.remove());
  location.hash = '#admin/members';
}
function viewBar() {
  let vb = $('#viewbar');
  if (!S.view) { if (vb) vb.remove(); document.body.classList.remove('viewing'); return; }
  if (!vb) { vb = document.createElement('div'); vb.id = 'viewbar'; vb.setAttribute('role', 'status'); document.body.append(vb); }
  vb.innerHTML = `<span>👀 <b>${esc(S.viewName || S.view)}</b> 학생 화면 <small>보기만 · 저장 안 됨</small></span><button type="button">관리자로 돌아가기</button>`;
  $('button', vb).onclick = viewExit; document.body.classList.add('viewing');
}

/* ═════ 앱 알림 (웹 푸시) — 카카오톡·문자 비용 없이 ═════ */
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const u8key = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const devName = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? '아이폰' : /iPad|Macintosh/.test(u) && navigator.maxTouchPoints > 1 ? '아이패드' : /SamsungBrowser/.test(u) ? '갤럭시 · 삼성 인터넷' : /Android/.test(u) ? '안드로이드' : /Windows/.test(u) ? 'PC' : /Mac/.test(u) ? '맥' : '기기'; };
async function pushSubNow() { if (!pushOK()) return null; try { const reg = await navigator.serviceWorker.getRegistration(); return reg ? await reg.pushManager.getSubscription() : null; } catch (e) { return null; } }
/* on · off · denied · install(아이폰은 홈 화면 추가 필요) · no(지원 안 함) */
async function pushState() {
  if (isIOS() && !isApp()) return 'install';
  if (!pushOK()) return 'no';
  if (Notification.permission === 'denied') return 'denied';
  const sub = await pushSubNow();
  if (!sub || Notification.permission !== 'granted' || !S.token) return 'off';
  try { return (await api('pushStatus', { endpoint: sub.endpoint })).on ? 'on' : 'off'; } catch (e) { return 'off'; }   // 이 아이디가 이 기기에 붙어 있는지 서버에 물어요
}
/* 이미 알림을 허용한 기기에서 로그인하면 그 아이디도 자동으로 이 기기에 붙여요 (직접 끈 아이디는 빼고) */
/* 휴대폰에 예전 서비스 워커가 남아 있으면 알림을 받아도 못 띄워요. 열 때마다 새 버전을 확인해요 */
let swChecked = 0;
function swUpdate() { if (swChecked || !('serviceWorker' in navigator)) return; swChecked = 1; navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {}); }
async function pushAuto() {
  swUpdate();
  if (S.view || !S.token || !pushOK() || (isIOS() && !isApp()) || Notification.permission !== 'granted') return;
  const id = S.role === 'admin' ? '@admin' : S.me && S.me.profile.id; if (!id) return;
  let off = []; try { off = JSON.parse(store.get('saem_pushoff') || '[]'); } catch (e) {} if (off.includes(id)) return;
  const k = 'pa_' + id; if (sessionStorage.getItem(k)) return;
  try { const sub = await pushSubNow(); if (!sub) return; await api('pushSub', { sub: sub.toJSON(), ua: devName(), auto: true }); sessionStorage.setItem(k, '1'); } catch (e) {}
}
const pushOffMark = (id, on) => { if (!id) return; let L = []; try { L = JSON.parse(store.get('saem_pushoff') || '[]'); } catch (e) {} L = L.filter(x => x !== id); if (on) L.push(id); store.set('saem_pushoff', JSON.stringify(L)); };
async function pushEnable() {
  if (S.view) { toast('학생 화면으로 보는 중에는 켤 수 없어요'); return false; }
  if (!S.token) { toast('먼저 로그인해 주세요'); location.hash = '#login'; return false; }
  if (isIOS() && !isApp()) { location.hash = '#install'; toast('아이폰은 홈 화면에 앱을 추가해야 알림을 받을 수 있어요'); return false; }
  if (!pushOK()) { toast('이 브라우저는 알림을 지원하지 않아요. 크롬·삼성 인터넷·사파리로 열어 주세요'); return false; }
  const perm = await Notification.requestPermission();   // 누른 바로 그 순간에 물어야 아이폰에서 떠요
  if (perm !== 'granted') { toast(perm === 'denied' ? '알림이 차단돼 있어요. 아래 ‘알림이 안 와요’를 봐 주세요' : '‘허용’을 눌러야 알림을 받을 수 있어요'); return false; }
  try {
    const reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
    const { key } = await api('pushKey');
    let sub = await reg.pushManager.getSubscription();
    try { if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8key(key) }); }
    catch (e) { if (sub) await sub.unsubscribe(); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8key(key) }); }
    await api('pushSub', { sub: sub.toJSON(), ua: devName() });
    pushOffMark(S.role === 'admin' ? '@admin' : S.me && S.me.profile.id, false); toast('알림을 켰어요 🔔'); return true;
  } catch (e) { toast(e.message || '알림을 켜지 못했어요. 잠시 뒤 다시 해 주세요'); return false; }
}
async function pushDisable() {
  const sub = await pushSubNow();   // 이 아이디만 끊어요. 같은 기기의 다른 아이디 알림은 그대로
  try { if (sub) await api('pushOff', { endpoint: sub.endpoint }); } catch (e) { toast(e.message); return; }
  pushOffMark(S.role === 'admin' ? '@admin' : S.me && S.me.profile.id, true); toast('이 아이디 알림을 껐어요');
}
/* 알림 켜기 상자: 상태에 맞게 버튼을 바꿔요 */
async function pushBox(el, opt = {}) {
  if (!el) return;
  swUpdate();
  const st = await pushState(), who = S.role === 'admin' ? '모든 학생 등·하원, 공지·테스트' : '등·하원, 공지, 리포트';
  const T = {
    on: ['🔔', '앱 알림이 켜져 있어요', who + ' 알림이 이 기기로 와요. 끄면 이 아이디 알림만 꺼져요.', '<span class="pbb"><button class="btn sm" data-pt>이 기기로 테스트</button><button class="btn sm sec" data-pb="off">끄기</button></span>'],
    off: ['🔔', '앱 알림 받기', who + '을 바로 알려 드려요. 문자·카톡 비용 없이 무료예요.', '<button class="btn sm" data-pb="on">알림 켜기</button>'],
    install: ['📲', '아이폰은 앱으로 추가해야 알림이 와요', '홈 화면에 추가한 뒤, 그 아이콘으로 열어서 알림을 켜 주세요.', '<a class="btn sm" href="#install">설치 방법</a>'],
    denied: ['🚫', '알림이 차단돼 있어요', '휴대폰 설정에서 이 앱의 알림을 허용해 주세요.', '<a class="btn sm sec" href="#install" data-deny>방법 보기</a>'],
    no: ['ℹ️', '이 브라우저는 알림이 안 돼요', '크롬·삼성 인터넷(안드로이드)이나 사파리(아이폰)로 열어 주세요.', '<a class="btn sm sec" href="#install">안내 보기</a>']
  }[st];
  if (opt.hideOn && st === 'on') { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="pushbox ${st}"><span class="pbi">${T[0]}</span><span class="l"><b>${T[1]}</b><small>${T[2]}</small></span>${T[3]}${opt.dismiss ? '<button class="pbx" data-pbx aria-label="닫기">×</button>' : ''}</div>`;
  const b = $('[data-pb]', el); if (b) b.onclick = async () => { b.disabled = true; if (b.dataset.pb === 'on') await pushEnable(); else await pushDisable(); pushBox(el, opt); opt.after && opt.after(); };
  const t = $('[data-pt]', el); if (t) t.onclick = async () => { t.disabled = true; try { const sub = await pushSubNow(); await api('pushTestMe', { endpoint: sub.endpoint }); toast('보냈어요. 몇 초 안에 알림이 떠야 해요'); } catch (e) { toast(e.message); } t.disabled = false; };
  const x = $('[data-pbx]', el); if (x) x.onclick = () => { store.set('saem_pnx', today()); el.innerHTML = ''; };
}
function homePushNudge(el) {
  if (!el || S.role !== 'member' || S.view) return;
  if (store.get('saem_pnx') && store.get('saem_pnx') > shiftDay(today(), -14)) return;   // 닫으면 2주 동안 안 보여요
  pushBox(el, { hideOn: true, dismiss: true });
}

/* ═════ 알림을 누르면 열리는 화면: 로그인 없이 딱 그 내용만 ═════ */
const whenTxt = s => { if (!s) return ''; const [d, t] = String(s).split(' '); return `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일${t ? ' ' + t : ''}`; };
async function vNotice(nid) {
  document.body.classList.add('solo');
  $('#view').innerHTML = SKEL;
  let n; try { n = (await api('notice', { nid })).notice; } catch (e) { $('#view').innerHTML = `<article class="one"><p class="one-k">📢 공지</p><h1>공지를 찾을 수 없어요</h1><p class="one-b">${esc(e.message)}</p></article>`; return; }
  $('#view').innerHTML = `<article class="one"><p class="one-k">📢 샘이 깊은 국어 교습소 공지</p><h1>${esc(n.title)}</h1><p class="one-d">${esc(whenTxt(n.sent || n.created))}</p>${n.body ? `<div class="one-b">${linkify(n.body)}</div>` : ''}</article>
    <p class="one-f"><a class="lnk" href="#home">시간표 보기 ›</a></p>`;
}
function vMsg() {
  document.body.classList.add('solo');
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), t = q.get('t') || '알림', b = q.get('b') || '', go = q.get('go'), gt = q.get('gt') || '열기';
  $('#view').innerHTML = `<article class="one"><p class="one-k">🔔 샘이 깊은 국어 교습소 알림</p><h1>${esc(t)}</h1>${b ? `<div class="one-b">${esc(b)}</div>` : ''}${go && /^#[a-z]/.test(go) ? `<a class="btn" href="${esc(go)}" style="margin-top:18px">${esc(gt)} ›</a>` : ''}</article>
    <p class="one-f"><a class="lnk" href="#home">시간표 보기 ›</a></p>`;
}

/* ═════ 앱 설치 안내 (아이폰 · 안드로이드, 그림으로) ═════ */
const tapC = (x, y) => `<circle cx="${x}" cy="${y}" r="13" fill="rgba(255,77,46,.18)" stroke="#ff4d2e" stroke-width="2.5"><animate attributeName="r" values="11;17;11" dur="1.4s" repeatCount="indefinite"/></circle><circle cx="${x}" cy="${y}" r="4.5" fill="#ff4d2e"/>`;
const PHN = (inner, label) => `<figure class="ill"><svg viewBox="0 0 160 300" role="img" aria-label="${esc(label || '')}"><rect x="3" y="3" width="154" height="294" rx="26" fill="#22262f"/><rect x="10" y="10" width="140" height="280" rx="20" fill="#fff"/><rect x="60" y="16" width="40" height="11" rx="5.5" fill="#22262f"/>${inner}</svg>${label ? `<figcaption>${label}</figcaption>` : ''}</figure>`;
const PG = `<rect x="20" y="40" width="120" height="44" rx="8" fill="#1e3932"/><text x="80" y="66" font-size="11" font-weight="700" fill="#fff" text-anchor="middle">샘이 깊은 국어</text><rect x="20" y="94" width="96" height="7" rx="3.5" fill="#e6e3ec"/><rect x="20" y="108" width="120" height="44" rx="8" fill="#f4f1fa"/><rect x="20" y="160" width="120" height="44" rx="8" fill="#f4f1fa"/><rect x="20" y="212" width="80" height="7" rx="3.5" fill="#e6e3ec"/>`;
const SHARE = (x, y, c = '#0a84ff') => `<g fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M${x - 6} ${y - 2}h-2v10h16v-10h-2"/><path d="M${x} ${y + 3}v-12m-4 4 4-4 4 4"/></g>`;
const HOME = `<rect x="10" y="10" width="140" height="280" rx="20" fill="#c9d8ef"/>${[0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => (r === 2 && c === 1) ? '' : `<rect x="${22 + c * 31}" y="${44 + r * 44}" width="24" height="24" rx="6" fill="${['#f7b955', '#6cc070', '#5aa0f0', '#ef6f6f', '#a77de0', '#53c4c9'][(r * 4 + c) % 6]}"/>`).join('')).join('')}<image href="icon-192.png" x="53" y="132" width="24" height="24" clip-path="inset(0 round 6px)"/><text x="65" y="166" font-size="5.6" text-anchor="middle" fill="#123">샘이 깊은 국어</text>`;
const INSTEPS = {
  ios: [
    ['사파리로 열고 <b>공유 버튼</b>을 눌러요', '화면 아래 가운데의 네모 위 화살표예요. 버튼이 안 보이면 오른쪽 아래 <b>···</b>을 먼저 누르세요. (카카오톡 안에서 열었다면 먼저 <b>‘다른 브라우저로 열기’</b>)',
      PHN(PG + `<rect x="10" y="250" width="140" height="40" rx="0" fill="#f2f2f7"/><path d="M10 250h140" stroke="#ddd"/><text x="30" y="275" font-size="14" fill="#0a84ff">‹</text><text x="52" y="275" font-size="14" fill="#c7c7cc">›</text>${SHARE(80, 270)}<rect x="100" y="263" width="12" height="12" rx="2" fill="none" stroke="#0a84ff" stroke-width="1.6"/><text x="128" y="275" font-size="12" fill="#0a84ff">···</text>${tapC(80, 268)}`, '사파리 아래쪽')],
    ['<b>‘홈 화면에 추가’</b>를 눌러요', '목록을 위로 올리면 보여요.',
      PHN(PG + `<rect x="10" y="10" width="140" height="280" rx="20" fill="rgba(0,0,0,.35)"/><rect x="10" y="118" width="140" height="172" rx="16" fill="#f2f2f7"/><rect x="20" y="132" width="120" height="26" rx="7" fill="#fff"/><text x="28" y="149" font-size="8.5" fill="#111">복사</text><rect x="20" y="164" width="120" height="26" rx="7" fill="#fff"/><text x="28" y="181" font-size="8.5" fill="#111">즐겨찾기 추가</text><rect x="20" y="196" width="120" height="26" rx="7" fill="#fff4ef" stroke="#ff4d2e" stroke-width="1.5"/><text x="28" y="213" font-size="8.5" font-weight="700" fill="#111">홈 화면에 추가</text><rect x="120" y="203" width="12" height="12" rx="3" fill="none" stroke="#111" stroke-width="1.3"/><path d="M126 206v6m-3-3h6" stroke="#111" stroke-width="1.3"/><rect x="20" y="228" width="120" height="26" rx="7" fill="#fff"/><text x="28" y="245" font-size="8.5" fill="#111">페이지 내에서 찾기</text>${tapC(104, 209)}`, '공유 메뉴')],
    ['오른쪽 위 <b>‘추가’</b>를 눌러요', '‘웹 앱으로 열기’가 보이면 켜진 그대로 두세요.',
      PHN(`<rect x="10" y="10" width="140" height="280" rx="20" fill="#f2f2f7"/><text x="22" y="46" font-size="8.5" fill="#0a84ff">취소</text><text x="80" y="46" font-size="8.5" font-weight="700" text-anchor="middle" fill="#111">홈 화면에 추가</text><text x="138" y="46" font-size="9" font-weight="700" text-anchor="end" fill="#0a84ff">추가</text><rect x="20" y="62" width="120" height="52" rx="10" fill="#fff"/><image href="icon-192.png" x="28" y="70" width="36" height="36"/><text x="72" y="86" font-size="8.5" fill="#111">샘이 깊은 국어</text><text x="72" y="100" font-size="6.5" fill="#888">daedoo.github.io</text><rect x="20" y="124" width="120" height="26" rx="8" fill="#fff"/><text x="28" y="141" font-size="7.5" fill="#111">웹 앱으로 열기</text><rect x="112" y="131" width="20" height="12" rx="6" fill="#34c759"/><circle cx="126" cy="137" r="5" fill="#fff"/>${tapC(128, 43)}`, '추가 화면')],
    ['홈 화면의 <b>샘이 깊은 국어</b> 아이콘으로 열어요', '앞으로는 이 아이콘으로 열면 돼요. 처음 한 번 로그인해 주세요.', PHN(HOME + tapC(65, 144), '홈 화면')],
    ['<b>알림 켜기</b>를 누르고 <b>‘허용’</b>', '앱 안의 이 페이지 맨 아래나 마이 › 내 정보에서 ‘알림 켜기’를 누르면 물어봐요.',
      PHN(PG + `<rect x="10" y="10" width="140" height="280" rx="20" fill="rgba(0,0,0,.4)"/><rect x="24" y="104" width="112" height="92" rx="14" fill="#f2f2f7"/><text x="80" y="126" font-size="7.6" font-weight="700" text-anchor="middle" fill="#111">‘샘이 깊은 국어’에서</text><text x="80" y="138" font-size="7.6" font-weight="700" text-anchor="middle" fill="#111">알림을 보내고자 합니다</text><text x="80" y="154" font-size="6" text-anchor="middle" fill="#555">알림에는 텍스트, 사운드, 아이콘 배지가</text><path d="M24 168h112M80 168v28" stroke="#ccc"/><text x="52" y="186" font-size="8" text-anchor="middle" fill="#0a84ff">허용 안 함</text><text x="108" y="186" font-size="8" font-weight="700" text-anchor="middle" fill="#0a84ff">허용</text>${tapC(108, 183)}`, '알림 허용')]
  ],
  and: [
    ['크롬은 <b>⋮ → ‘앱 설치’</b>, 삼성 인터넷은 <b>≡ → ‘현재 페이지 추가’ → ‘웹 앱으로 설치’</b>', '꼭 <b>‘앱 설치’·‘웹 앱으로 설치’</b>를 고르세요. 삼성 인터넷의 <b>‘홈 화면’</b>은 바로가기만 생겨서 브라우저 안에서 열려요. 크롬에 ‘앱 설치’가 없으면 ‘홈 화면에 추가’ → ‘설치’를 누르세요. (카카오톡 안에서 열었다면 먼저 오른쪽 위 ⋮ → <b>‘다른 브라우저로 열기’</b>)',
      `<div class="ill2">${PHN(`<rect x="10" y="30" width="140" height="26" fill="#f1f3f4"/><rect x="18" y="36" width="104" height="14" rx="7" fill="#fff"/><text x="24" y="46" font-size="6.5" fill="#555">daedoo.github.io</text><text x="138" y="48" font-size="13" font-weight="700" text-anchor="middle" fill="#333">⋮</text>` + PG.replace(/y="40"/, 'y="64"').replace(/y="66"/, 'y="90"') + `<rect x="62" y="56" width="84" height="108" rx="6" fill="#fff" stroke="#ddd"/><text x="70" y="74" font-size="7" fill="#333">새 탭</text><text x="70" y="94" font-size="7" fill="#333">방문 기록</text><text x="70" y="117" font-size="7" fill="#333">홈 화면에 추가</text><rect x="64" y="130" width="80" height="20" rx="4" fill="#fff4ef" stroke="#ff4d2e" stroke-width="1.2"/><text x="70" y="143" font-size="7" font-weight="700" fill="#111">앱 설치</text>${tapC(110, 140)}`, '크롬')}${PHN(PG + `<rect x="10" y="252" width="140" height="38" fill="#f6f6f6"/><text x="134" y="276" font-size="13" font-weight="700" text-anchor="middle" fill="#333">≡</text><rect x="18" y="150" width="124" height="96" rx="12" fill="#fff" stroke="#ddd"/><text x="80" y="166" font-size="6.5" font-weight="700" text-anchor="middle" fill="#111">현재 페이지 추가</text><rect x="26" y="174" width="108" height="18" rx="5" fill="#f4f4f4"/><text x="34" y="186" font-size="6.5" fill="#555">북마크</text><rect x="26" y="196" width="108" height="18" rx="5" fill="#f4f4f4"/><text x="34" y="208" font-size="6.5" fill="#555">홈 화면 (바로가기만)</text><rect x="26" y="218" width="108" height="20" rx="5" fill="#fff4ef" stroke="#ff4d2e" stroke-width="1.2"/><text x="34" y="231" font-size="6.8" font-weight="700" fill="#111">웹 앱으로 설치</text>${tapC(112, 228)}`, '삼성 인터넷')}</div>`],
    ['<b>‘설치’</b> 또는 <b>‘추가’</b>를 눌러요', '홈 화면에 아이콘이 생겨요.',
      PHN(PG + `<rect x="10" y="10" width="140" height="280" rx="20" fill="rgba(0,0,0,.4)"/><rect x="22" y="100" width="116" height="100" rx="16" fill="#fff"/><text x="80" y="122" font-size="9" font-weight="700" text-anchor="middle" fill="#111">앱 설치</text><image href="icon-192.png" x="36" y="132" width="26" height="26"/><text x="68" y="143" font-size="7.5" fill="#111">샘이 깊은 국어</text><text x="68" y="154" font-size="6" fill="#777">daedoo.github.io</text><text x="80" y="186" font-size="8" text-anchor="middle" fill="#555">취소</text><rect x="100" y="176" width="32" height="16" rx="8" fill="#1a73e8"/><text x="116" y="187" font-size="7.5" font-weight="700" text-anchor="middle" fill="#fff">설치</text>${tapC(116, 184)}`, '설치 확인')],
    ['홈 화면의 <b>샘이 깊은 국어</b> 아이콘으로 열어요', '처음 한 번 로그인해 주세요. (크롬에서는 설치하지 않아도 알림을 켤 수 있지만, 앱으로 쓰면 더 편해요)', PHN(HOME + tapC(65, 144), '홈 화면')],
    ['<b>알림 켜기</b>를 누르고 <b>‘허용’</b>', '이 페이지 맨 아래나 마이 › 내 정보에서 ‘알림 켜기’를 누르면 물어봐요.',
      PHN(PG + `<rect x="10" y="10" width="140" height="280" rx="20" fill="rgba(0,0,0,.4)"/><rect x="20" y="110" width="120" height="96" rx="18" fill="#fff"/><text x="80" y="132" font-size="12" text-anchor="middle">🔔</text><text x="80" y="148" font-size="7.2" font-weight="700" text-anchor="middle" fill="#111">샘이 깊은 국어에서 알림을</text><text x="80" y="159" font-size="7.2" font-weight="700" text-anchor="middle" fill="#111">보내도록 허용할까요?</text><rect x="30" y="170" width="100" height="14" rx="7" fill="#d3e3fd"/><text x="80" y="180" font-size="7.5" font-weight="700" text-anchor="middle" fill="#0b57d0">허용</text><text x="80" y="198" font-size="7" text-anchor="middle" fill="#0b57d0">허용 안함</text>${tapC(80, 177)}`, '알림 허용')]
  ]
};
function vInstall() {
  const k = S.inst = S.inst || (isIOS() ? 'ios' : 'and');
  const app = isApp();
  $('#view').innerHTML = `<h1 class="lt">앱 설치하고<br>알림 받기</h1>
    <p class="sub">설치는 1분이면 돼요. 앱스토어 없이 홈 화면에 아이콘으로 추가하는 방식이라 용량도 거의 안 써요.</p>
    ${app ? '<div class="notice" style="margin-top:12px">✅ 지금 앱으로 열려 있어요. 맨 아래에서 <b>알림 켜기</b>만 누르면 끝이에요.</div>' : ''}
    <div class="g instwhy"><div class="r"><span class="pbi">🔔</span><span class="l"><b>이런 알림이 와요</b><small>아이 등원·하원 · 휴강과 일정 공지 · 월별 리포트 (수강료 안내는 곧)</small></span></div><div class="r"><span class="pbi">👆</span><span class="l"><b>누르면 그 내용만 바로</b><small>로그인이 풀려 있어도 공지와 알림 내용은 바로 보여요.</small></span></div></div>
    <div class="seg2" role="tablist">${[['ios', '아이폰'], ['and', '갤럭시 · 안드로이드']].map(([v, l]) => `<button role="tab" data-os="${v}" aria-selected="${k === v}">${l}</button>`).join('')}</div>
    ${k === 'ios' ? '<p class="foot" style="margin-top:8px">아이폰은 <b>iOS 16.4 이상</b>, <b>사파리</b>에서 추가해야 알림을 받을 수 있어요. (설정 › 일반 › 정보 › iOS 버전)</p>' : ''}
    <ol class="insteps">${INSTEPS[k].map(([h, p, svg], i) => `<li><div class="ist-t"><span class="ist-n">${i + 1}</span><span><b class="ist-h">${h}</b><small>${p}</small></span></div>${svg}</li>`).join('')}</ol>
    <h2 class="hd" id="pushnow">이 기기에서 알림 켜기</h2>
    ${S.token ? '<div id="instpush"></div>' : `<div class="g"><div class="r"><span class="l"><b>먼저 로그인해 주세요</b><small>우리 아이 아이디로 로그인한 뒤 알림을 켜면, 그 아이(형제 포함) 알림이 와요.</small></span><a class="btn sm" href="#login">로그인</a></div></div>`}
    <h2 class="hd" id="deny">알림이 안 와요</h2>
    <div class="g faq"><details><summary>‘알림이 차단돼 있어요’라고 나와요</summary><p>${k === 'ios' ? '아이폰 <b>설정 › 알림 › 샘이 깊은 국어</b>에서 ‘알림 허용’을 켜 주세요.' : '휴대폰 <b>설정 › 애플리케이션 › 샘이 깊은 국어(또는 크롬·삼성 인터넷) › 알림</b>을 켜 주세요. 크롬이라면 주소창 왼쪽 자물쇠 › 권한 › 알림 ‘허용’도 돼요.'}</p></details>
    <details><summary>예전엔 오다가 안 와요</summary><p>휴대폰을 바꿨거나 앱을 지웠다가 다시 깔면 알림을 한 번 더 켜야 해요. 위의 ‘알림 켜기’를 다시 눌러 주세요.</p></details>
    <details><summary>절전 모드·방해 금지</summary><p>절전 모드나 집중 모드(방해 금지)에서는 알림이 늦거나 안 보일 수 있어요. ${k === 'and' ? '갤럭시는 <b>설정 › 배터리 › 백그라운드 사용 제한</b>에서 이 앱이 ‘절전’ 목록에 있으면 빼 주세요.' : ''}</p></details>
    ${k === 'ios' ? '<details><summary>공유 메뉴에 ‘홈 화면에 추가’가 없어요</summary><p>카카오톡·네이버 앱 안에서 열린 화면이에요. 오른쪽 아래·위 메뉴에서 <b>‘Safari로 열기’</b>를 눌러 사파리에서 다시 해 주세요.</p></details>' : ''}</div>
    <p class="foot">설치 안내 주소: <b>daedoo.github.io/TimeTable/#install</b> — 다른 가족 휴대폰에도 이 주소를 보내 주세요.</p>`;
  $$('[data-os]').forEach(b => b.onclick = () => { S.inst = b.dataset.os; vInstall(); });
  pushBox($('#instpush'));
  if (S.instGo) { const t = $('#' + S.instGo); S.instGo = null; if (t) setTimeout(() => t.scrollIntoView({ behavior: 'smooth' }), 60); }
}
document.addEventListener('click', e => { if (e.target.closest('[data-deny]')) S.instGo = 'deny'; });

/* ═════ 관리: 공지·알림 ═════ */
async function aNotice(el) {
  el.innerHTML = '<div class="spin"></div>';
  let D; try { D = await api('notices'); } catch (e) { el.innerHTML = `<div class="g"><div class="empty">${esc(e.message)}</div></div>`; return; }
  const st = S.adm.settings, link = 'https://daedoo.github.io/TimeTable/#install';
  const kids = [...new Set(D.who.flatMap(w => w.names).filter(n => n !== '선생님(관리자)'))];
  el.innerHTML = `<div class="hd">공지·알림<span class="sp"></span><button class="btn sm" id="nadd">+ 새 공지</button></div>
    <div class="g"><div class="r"><span class="l"><b>알림 켠 기기 ${D.subs}대</b><small>${kids.length ? esc(kids.join(', ')) : '아직 없어요. 학부모님께 설치 안내 주소를 보내 주세요.'}</small></span><button class="btn sm sec" id="ncopy">설치 안내 주소 복사</button></div>
    ${D.who.length ? `<details class="r" style="display:block"><summary style="cursor:pointer;color:var(--mut);font-size:14px">기기 목록 · 마지막 알림 결과</summary>${D.who.map((w, i) => { const sentAt = (w.last || '').slice(0, 11), ok = /성공/.test(w.last || ''), got = w.seen && w.seen >= sentAt;
      return `<div style="font-size:14px;padding:10px 0;border-top:1px solid var(--line);display:flex;gap:10px;align-items:flex-start"><span style="flex:1;min-width:0"><b>${esc(w.ua || '기기')}</b> · ${esc(w.names.join(', '))}<br><small style="color:var(--mut)">켠 날 ${esc((w.created || '').slice(0, 10))}</small><br>
        <small>${w.last ? `보냄 <span style="color:${ok ? 'var(--green)' : 'var(--red)'}">${esc(w.last)}</span> · ${got ? `<span style="color:var(--green)">받음 ${esc(w.seen)}</span>` : ok ? '<span style="color:var(--red)">받음 확인 안 됨</span>' : ''}` : '<span style="color:var(--mut)">아직 보낸 알림 없음</span>'}</small></span>
        <button class="btn sm danger" data-pd="${i}">지우기</button></div>`; }).join('')}
      <p class="foot" style="margin:8px 0 0">‘보냄 성공’은 서버가 알림 서버(구글·애플)에 넘겼다는 뜻이고, ‘받음’은 그 휴대폰이 실제로 받아서 띄웠다는 뜻이에요. ‘받음 확인 안 됨’이면 그 휴대폰의 알림·절전 설정을 봐 주세요. 지운 기기는 그 휴대폰에서 앱을 열면 다시 붙어요.</p></details>` : ''}</div>
    <p class="foot">공지 알림을 누르면 로그인 없이 그 공지만 보여요. 등·하원 알림은 형제·자매 계정으로 켠 기기에도 같이 가요.</p>
    <p class="cap">보낸 공지</p>
    <div class="g">${D.notices.map((n, i) => `<div class="r"><span class="l"><b>${esc(n.title)}</b><small>${esc(whenTxt(n.created))}${n.sent ? ` · <span style="color:var(--green)">알림 보냄 ${esc(whenTxt(n.sent))}${n.count ? ' · ' + esc(n.count) + '대' : ''}</span>` : ' · 저장만'}</small></span>
      <a class="btn sm sec" href="#n/${esc(n.nid)}" target="_blank" rel="noopener">보기</a><button class="btn sm sec" data-ne="${i}">수정</button><button class="btn sm danger" data-nx="${i}">삭제</button></div>`).join('') || '<div class="empty">아직 공지가 없어요.</div>'}</div>
    <h2 class="hd">자동 알림</h2>
    <div class="g"><label class="r"><span class="l"><b>등·하원 알림</b><small>태블릿에서 등원·하원을 누르면 바로</small></span><input type="checkbox" class="sw" id="pa" ${st.push_att !== '0' ? 'checked' : ''}></label>
    <label class="r"><span class="l"><b>리포트 알림</b><small>월별 리포트를 처음 올릴 때</small></span><input type="checkbox" class="sw" id="pr" ${st.push_rep !== '0' ? 'checked' : ''}></label>
    <label class="r" style="opacity:.55"><span class="l"><b>수강료 안내</b><small>결제 단말기가 오면 연결해서 켤 수 있어요 (준비 중)</small></span><input type="checkbox" class="sw" disabled></label></div>
    <h2 class="hd">이 기기 (선생님 휴대폰)</h2><div id="admpush"></div>
    <div class="stack" style="margin-top:8px"><button class="btn sec" id="ntest">나에게 테스트 알림 보내기</button></div>
    <p class="foot">선생님 기기는 모든 학생 등·하원, 공지, 테스트 알림을 받아요. 한 기기에서 학생 아이디로도 알림을 켜 두면 둘 다 받고, 같은 알림이 두 번 오지는 않아요. 학부모님이 받는 화면을 확인하려면 테스트 알림을 눌러 보세요.</p>`;
  const form = n => {
    n = n || {};
    sheet(n.nid ? '공지 수정' : '새 공지', `<div class="g"><div class="r"><label for="n-t">제목</label><input id="n-t" maxlength="60" value="${esc(n.title || '')}" placeholder="예: 1월 2일(금) 휴강 안내"></div>
      <div class="r" style="display:block"><label for="n-b" style="display:block;margin-bottom:6px">내용</label><textarea id="n-b" rows="8" style="width:100%" placeholder="예: 신정 연휴로 1월 2일 수업은 쉬어요. 보강은 따로 안내드릴게요.">${esc(n.body || '')}</textarea></div>
      <label class="r"><span class="l"><b>${n.sent ? '다시 알림 보내기' : '지금 알림 보내기'}</b><small>알림 켠 기기 ${D.subs}대에 바로 가요</small></span><input type="checkbox" class="sw" id="n-s" ${n.sent ? '' : 'checked'}></label></div>
      <p class="foot">알림에는 제목과 내용 앞부분이 보이고, 누르면 이 공지 전체가 로그인 없이 열려요.</p>`,
      { saveText: '저장', save: async v => { const send = $('#n-s', v).checked; await api('noticeSave', { nid: n.nid, title: $('#n-t', v).value, body: $('#n-b', v).value, send }); toast(send ? '저장하고 알림을 보냈어요' : '저장했어요'); aNotice(el); } });
  };
  $('#nadd', el).onclick = () => form();
  $('#ncopy', el).onclick = async () => { try { await navigator.clipboard.writeText(link); toast('복사했어요. 카톡으로 붙여 넣어 보내세요'); } catch (e) { sheet('설치 안내 주소', `<p style="word-break:break-all;user-select:all">${link}</p>`); } };
  $$('[data-pd]', el).forEach(b => b.onclick = async () => { const w = D.who[+b.dataset.pd]; if (!await ask(`${esc(w.ua || '기기')} (${esc(w.names.join(', '))}) 기기를 목록에서 지울까요? 그 휴대폰에서 앱을 다시 열면 자동으로 다시 붙어요.`, '지우기', true)) return; try { await api('pushDel', { sid: w.sid }); toast('지웠어요'); aNotice(el); } catch (e) { toast(e.message); } });
  $$('[data-ne]', el).forEach(b => b.onclick = () => form(D.notices[+b.dataset.ne]));
  $$('[data-nx]', el).forEach(b => b.onclick = async () => { if (!await ask('이 공지를 지울까요? 알림을 눌러도 열리지 않게 돼요.', '삭제', true)) return; try { await api('noticeDelete', { nid: D.notices[+b.dataset.nx].nid }); aNotice(el); } catch (e) { toast(e.message); } });
  ['pa', 'pr'].forEach(id => $('#' + id, el).onchange = async () => { const k = id === 'pa' ? 'push_att' : 'push_rep', v = $('#' + id, el).checked ? '1' : '0'; try { await api('settingsSave', { [k]: v }); S.adm.settings[k] = v; cache.set('c_adm', S.adm); toast('바꿨어요'); } catch (e) { toast(e.message); } });
  pushBox($('#admpush', el));
  $('#ntest', el).onclick = async () => { try { const r = await api('pushTest'); toast(`테스트 알림을 보냈어요 (${r.n}대)`); } catch (e) { toast(e.message); } };
}

/* ═════ 관리: 내신 관리 (시험 일정·범위 + 학교·학년별 교과서) ═════ */
const NS = () => window.SAEM_NS || { T: [], toc: {} };
const semOf = d => { const m = +String(d || today()).slice(5, 7); return m >= 3 && m <= 8 ? 1 : 2; };
const nsText = k => NS().T.find(t => t.k === k);
/* 학생이 적은 출판사(예: '비상', '천재(노)')로 교과서를 짐작 (저장해야 학생에게 보여요) */
function nsGuess(pub, lv, g) {
  const p = String(pub || '').replace(/\s/g, ''); if (!p) return '';
  const L = NS().T.filter(t => t.lv === lv && t.g.includes(+g) && (p.includes(t.s) || p.includes(t.pub.slice(0, 2))));
  if (L.length === 1) return L[0].k;
  return (L.find(t => p.includes(t.au) || p.includes(t.au[0] + ')') || p.includes('(' + t.au[0])) || {}).k || '';
}
/* 교과서 + 학년 + 학기 → 기본 교재 목록 (교과서·자습서·평가문제집) */
function nsSeed(k, g, sem) {
  const t = nsText(k); if (!t) return [];
  const nm = t.lv === '고' ? `공통국어 ${sem}` : `국어 ${g}-${sem}`, sch = t.lv === '고' ? '고등학교' : '중학교';
  const toc = NS().toc[`${k}|${g}-${sem}`] || [];
  return [['교과서', `${sch} ${nm} 교과서 (${t.s} ${t.au})`, false], ['자습서', `${t.s} ${sch} ${nm} 자습서 (${t.au})`, true], ['평가문제집', `${t.s} ${sch} ${nm} 평가문제집 (${t.au})`, true]]
    .map(([kind, title, buy]) => ({ id: `${k}|${g}-${sem}|${kind}`, kind, title, link: buy ? 'https://search.shopping.naver.com/book/search?query=' + encodeURIComponent(title.replace(/[()]/g, ' ')) : '', toc: kind === '교과서' ? toc.join('\n') : '', seed: true }));
}
/* 학생 화면용: 내 학교·학년의 내신 교재 (숨긴 것 빼고) */
function nsBooksFor(ns, g, sem) {
  if (!ns) return [];
  const hide = new Set(ns.hide || []);
  return nsSeed(ns.text, g, sem).concat((ns.books || []).filter(b => !b.sem || +b.sem === sem)).filter(b => !hide.has(b.id));
}
function nsBookRow(b, p, buyable) {
  const has = p && bought.has('ns:' + b.id, p);
  return `<div class="r" style="gap:12px;align-items:flex-start">${b.cover ? `<img src="${esc(b.cover)}" alt="" style="width:34px;height:46px;object-fit:cover;border-radius:4px;flex:none">` : `<span class="nsk">${esc(b.kind || '교재')}</span>`}<span class="l"><b>${esc(b.title)}</b>${b.toc ? `<details><summary style="cursor:pointer;color:var(--mut);font-size:13px">단원 보기</summary><small style="white-space:pre-wrap">${esc(b.toc)}</small></details>` : ''}
    ${b.link ? `<a href="${esc(b.link)}" target="_blank" rel="noopener" class="lnk" style="font-size:13px">네이버 최저가 ›</a>` : ''}${buyable && b.link ? `<button class="buybtn${has ? ' on' : ''}" data-bt="ns:${esc(b.id)}"><span class="bx">${has ? '✓' : ''}</span>${has ? '샀어요 · 다시 누르면 취소' : '샀으면 눌러서 체크하세요'}</button>` : ''}</span></div>`;
}
/* 학생: 시험 4주 전부터 범위·교재 카드 */
function dday(d) { const a = new Date(today() + 'T00:00:00Z'), b = new Date(d + 'T00:00:00Z'); return Math.round((b - a) / 864e5); }
function naesinCards(p, ns, withBooks) {
  if (!ns || !ns.exams || !ns.exams.length) return '';
  return ns.exams.map(x => {
    const d = x.exam ? dday(x.exam) : null, sem = semOf(x.exam || x.start), bs = withBooks ? nsBooksFor(ns, p.grade, sem) : [];
    return `<div class="g pc nsc" style="--lc:var(--tint)"><div class="pch"><span class="l"><span class="pgk">내신 · ${esc(p.school)} ${esc(p.grade)}학년</span><b>${esc(x.title)}</b><small>${x.exam ? `시험 ${esc(whenTxt(x.exam))}` : `${esc(whenTxt(x.start))} ~ ${esc(whenTxt(x.end))}`}</small></span>${d != null ? `<span class="dday">${d > 0 ? 'D-' + d : d === 0 ? 'D-DAY' : '시험 중'}</span>` : ''}</div>
      <p class="cap" style="margin:10px 0 4px">시험 범위</p><div class="nsr">${x.range ? linkify(x.range) : '<span style="color:var(--mut)">선생님이 곧 올려 드려요.</span>'}</div>
      ${bs.length ? `<p class="cap" style="margin:12px 0 4px">시험 교재</p><div class="g" style="margin:0">${bs.map(b => nsBookRow(b, p, true)).join('')}</div>` : ''}</div>`;
  }).join('');
}
async function aNaesin(el) {
  el.innerHTML = '<div class="spin"></div>';
  let C; try { C = await api('nsGet'); } catch (e) { el.innerHTML = `<div class="g"><div class="empty">${esc(e.message)}</div></div>`; return; }
  const t = today(), sem = semOf(t);
  const xs = S.adm.exams.slice().sort((a, b) => (a.exam || a.start) < (b.exam || b.start) ? 1 : -1);
  const live = m => m.status === '재원' && (m.level === '중' || m.level === '고') && m.school;
  const G = {}; S.adm.members.filter(live).forEach(m => { const k = `${m.school}|${m.level}|${m.grade || ''}`; (G[k] = G[k] || { school: m.school, lv: m.level, g: m.grade || '', ms: [] }).ms.push(m); });
  const combos = Object.entries(G).sort((a, b) => a[0].localeCompare(b[0], 'ko'));
  const S2 = S.nsSem = S.nsSem || sem;
  el.innerHTML = `<div class="hd">시험 일정·범위<span class="sp"></span><button class="btn sm" id="xadd">+ 시험 추가</button></div>
    <div class="g">${xs.map(x => { const vis = x.end >= t && (x.exam || x.start) <= shiftDay(t, 28); return `<div class="r"><span class="l"><b>${esc(x.school)}${x.grade ? ' ' + esc(x.grade) + '학년' : ''} · ${esc(x.title || x.memo || '시험')}</b><small>${x.exam ? '시험 ' + esc(whenTxt(x.exam)) + ' · ' : ''}클리닉 ${esc(whenTxt(x.start))}~${esc(whenTxt(x.end))}${x.range ? ' · 범위 입력됨' : ' · <span style="color:var(--amber)">범위 없음</span>'}</small></span>${vis ? '<span class="pill ok">학생에게 보이는 중</span>' : x.end < t ? '<span class="pill">지남</span>' : ''}<button class="btn sm sec" data-xe="${x.idx}">수정</button><button class="btn sm danger" data-xx="${x.idx}">삭제</button></div>`; }).join('') || '<div class="empty">등록된 시험이 없어요.</div>'}</div>
    <p class="foot">시험 첫날 <b>4주 전</b>부터 그 학교·학년 학생에게 범위와 교재가 보여요 (이번 주 › 내신, 마이 › 교재). 클리닉 기간 동안은 그 학교 중·고등 학생의 EBS 수업이 ‘내신 클리닉’으로 표시돼요.</p>
    <div class="hd">학교·학년별 교과서<span class="sp"></span><span class="seg2 sm" role="tablist">${[1, 2].map(s => `<button data-sem="${s}" aria-selected="${S2 === s}">${s}학기</button>`).join('')}</span></div>
    ${combos.length ? combos.map(([k, c]) => {
      const cur = C.map[k] || '', guess = cur ? '' : nsGuess(c.ms.map(m => m.publisher).find(Boolean), c.lv, c.g), use = cur || guess;
      const opts = NS().T.filter(x => x.lv === c.lv && x.g.includes(+c.g));
      const hide = new Set(C.hide || []), seed = nsSeed(use, c.g, S2), mine = (C.books || []).filter(b => (b.key === k || (use && b.key === use)) && (!b.sem || +b.sem === S2));
      const pubs = [...new Set(c.ms.map(m => m.publisher).filter(Boolean))];
      return `<div class="g nsg" data-k="${esc(k)}"><div class="r"><span class="l"><b>${esc(c.school)} ${esc(c.lv)}${esc(c.g)}</b><small>${esc(c.ms.map(m => m.name).join(', '))}${pubs.length ? ' · 학생이 적은 출판사: ' + esc(pubs.join(', ')) : ' · 출판사 미입력'}</small></span></div>
        <div class="r"><label>교과서</label><select data-map="${esc(k)}"><option value="">${opts.length ? '고르세요' : '기본 목록 없음 · 직접 추가'}</option>${opts.map(o => `<option value="${o.k}" ${use === o.k ? 'selected' : ''}>${esc(o.pub)} (${esc(o.au)})</option>`).join('')}</select>${guess && !cur ? `<button class="btn sm" data-gs="${esc(k)}" data-gv="${guess}">짐작 맞아요 · 저장</button>` : ''}</div>
        ${seed.map(b => `<div class="r nsb${hide.has(b.id) ? ' off' : ''}"><span class="nsk">${esc(b.kind)}</span><span class="l">${esc(b.title)}${b.toc ? '<small>단원 ' + b.toc.split('\n').length + '개</small>' : ''}</span><button class="btn sm sec" data-hide="${esc(b.id)}" data-on="${hide.has(b.id) ? '0' : '1'}">${hide.has(b.id) ? '다시 보이기' : '숨기기'}</button></div>`).join('')}
        ${mine.map(b => `<div class="r nsb"><span class="nsk">${esc(b.kind || '교재')}</span><span class="l">${esc(b.title)}<small>${b.key === k ? '이 학교만' : '같은 교과서 모든 학교'}${b.sem ? ' · ' + b.sem + '학기' : ''}</small></span><button class="btn sm sec" data-be="${esc(b.id)}">수정</button><button class="btn sm danger" data-bx="${esc(b.id)}">삭제</button></div>`).join('')}
        <div class="r"><button class="btn sm sec" data-badd="${esc(k)}" data-use="${esc(use)}">+ 교재 직접 추가 (기출·프린트·부교재)</button></div></div>`;
    }).join('') : '<div class="g"><div class="empty">재원 중인 중·고등 학생이 없어요.</div></div>'}
    <p class="foot">기본 목록은 2022 개정 국어 교과서예요 (중학 8종, 고1 공통국어 5종). 고2·고3 선택과목(문학, 독서와 작문 등)이나 목록에 없는 교과서는 ‘직접 추가’로 넣어 주세요. 표지는 이미지 주소를 넣으면 보여요.</p>`;
  const save = async (d, msg) => { try { await api('nsSave', d); if (msg) toast(msg); aNaesin(el); } catch (e) { toast(e.message); } };
  $$('[data-sem]', el).forEach(b => b.onclick = () => { S.nsSem = +b.dataset.sem; aNaesin(el); });
  $$('[data-map]', el).forEach(s => s.onchange = () => save({ map: { [s.dataset.map]: s.value } }, '교과서를 정했어요'));
  $$('[data-gs]', el).forEach(b => b.onclick = () => save({ map: { [b.dataset.gs]: b.dataset.gv } }, '교과서를 정했어요'));
  $$('[data-hide]', el).forEach(b => b.onclick = () => save({ hide: b.dataset.hide, on: b.dataset.on === '1' }));
  $$('[data-bx]', el).forEach(b => b.onclick = async () => { if (await ask('이 교재를 지울까요?', '삭제', true)) save({ del: b.dataset.bx }, '지웠어요'); });
  const bookForm = (k, use, b) => {
    b = b || {};
    sheet(b.id ? '교재 수정' : '교재 추가', `<div class="g"><div class="r"><label for="nb-k">종류</label><input id="nb-k" list="nbkl" value="${esc(b.kind || '')}" placeholder="예: 기출, 프린트, 부교재"><datalist id="nbkl"><option value="교과서"><option value="자습서"><option value="평가문제집"><option value="기출"><option value="부교재"><option value="프린트"></datalist></div>
      <div class="r"><label for="nb-t">이름</label><input id="nb-t" value="${esc(b.title || '')}" placeholder="필수"></div>
      <div class="r"><label for="nb-w">누구에게</label><select id="nb-w"><option value="k">이 학교·학년만</option>${use ? `<option value="u" ${b.key && b.key === use ? 'selected' : ''}>같은 교과서 쓰는 모든 학교</option>` : ''}</select></div>
      <div class="r"><label for="nb-s">학기</label><select id="nb-s">${opt([['', '두 학기 모두'], ['1', '1학기'], ['2', '2학기']], b.sem || '')}</select></div>
      <div class="r"><label for="nb-l">구매 링크</label><input id="nb-l" value="${esc(b.link || '')}" placeholder="비우면 이름으로 네이버 검색"></div>
      <div class="r"><label for="nb-c">표지 이미지</label><input id="nb-c" value="${esc(b.cover || '')}" placeholder="https://… (선택)"></div>
      <div class="r" style="display:block"><label for="nb-o" style="display:block;margin-bottom:6px">목차·메모</label><textarea id="nb-o" rows="5" style="width:100%" placeholder="한 줄에 하나씩">${esc(b.toc || '')}</textarea></div></div>`,
      { save: async v => { const title = $('#nb-t', v).value.trim(); await api('nsSave', { book: { id: b.id, key: $('#nb-w', v).value === 'u' ? use : k, sem: $('#nb-s', v).value, kind: $('#nb-k', v).value, title, link: $('#nb-l', v).value.trim() || (title ? 'https://search.shopping.naver.com/book/search?query=' + encodeURIComponent(title) : ''), cover: $('#nb-c', v).value.trim(), toc: $('#nb-o', v).value } }); toast('저장했어요'); aNaesin(el); } });
  };
  $$('[data-badd]', el).forEach(b => b.onclick = () => bookForm(b.dataset.badd, b.dataset.use));
  $$('[data-be]', el).forEach(b => b.onclick = () => { const bk = C.books.find(x => x.id === b.dataset.be), g = b.closest('[data-k]').dataset.k; bookForm(g, C.map[g] || '', bk); });
  const examForm = x => {
    x = x || {};
    const schools = [...new Set(S.adm.members.filter(m => m.level !== '초').map(m => m.school).filter(Boolean))];
    sheet(x.idx ? '시험 수정' : '시험 추가', `<div class="g"><div class="r"><label for="e-s">학교</label><input id="e-s" list="esl" value="${esc(x.school || '')}" placeholder="예: 귀인중"><datalist id="esl">${schools.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
      <div class="r"><label for="e-g">학년</label><select id="e-g">${opt([['', '전 학년'], ['1', '1학년'], ['2', '2학년'], ['3', '3학년']], x.grade || '')}</select></div>
      <div class="r"><label for="e-t">시험 이름</label><input id="e-t" value="${esc(x.title || x.memo || '')}" placeholder="예: 1학기 중간고사"></div>
      <div class="r"><label for="e-x">시험 첫날</label><input id="e-x" type="date" value="${esc(x.exam || '')}"></div>
      <div class="r"><label for="e-a">클리닉 시작</label><input id="e-a" type="date" value="${esc(x.start || '')}"></div>
      <div class="r"><label for="e-b">클리닉 끝</label><input id="e-b" type="date" value="${esc(x.end || '')}"></div>
      <div class="r" style="display:block"><label for="e-r" style="display:block;margin-bottom:6px">시험 범위</label><textarea id="e-r" rows="6" style="width:100%" placeholder="예: 교과서 1단원 ~ 3단원(1)&#10;프린트 1~4&#10;서술형: 2단원 비유 표현">${esc(x.range || '')}</textarea></div></div>
      <p class="foot">클리닉은 보통 시험 2~3주 전부터 시험 마지막 날까지예요. 시험 첫날을 넣으면 시험 4주 전부터 학생에게 범위가 보여요.</p>`,
      { onOpen: v => { $('#e-x', v).onchange = () => { const d = $('#e-x', v).value; if (d && !$('#e-a', v).value) $('#e-a', v).value = shiftDay(d, -21); if (d && !$('#e-b', v).value) $('#e-b', v).value = shiftDay(d, 4); }; },
        save: async v => { await api('examSave', { idx: x.idx, school: $('#e-s', v).value, grade: $('#e-g', v).value, title: $('#e-t', v).value, exam: $('#e-x', v).value, start: $('#e-a', v).value, end: $('#e-b', v).value, range: $('#e-r', v).value, memo: x.memo || '' }); toast('저장했어요'); reloadAdm(); } });
  };
  $('#xadd', el).onclick = () => examForm();
  $$('[data-xe]', el).forEach(b => b.onclick = () => examForm(S.adm.exams.find(x => String(x.idx) === b.dataset.xe)));
  $$('[data-xx]', el).forEach(b => b.onclick = async () => { if (!await ask('이 시험을 지울까요?', '삭제', true)) return; try { await api('examDelete', { idx: b.dataset.xx }); reloadAdm(); } catch (e) { toast(e.message); } });
}

if (XMAS) { document.body.classList.add('xmas'); snow(); }
document.querySelector('meta[name=theme-color]')?.setAttribute('content', XMAS ? '#b3122e' : '#faf8f3');
addEventListener('hashchange', route);
route();
/* 새 버전 자동 반영: 서버의 index.html에 적힌 app.js 버전이 지금 것과 다르면 새로고침 (입력 중인 창이 열려 있으면 닫힌 뒤에) */
(() => {
  const mine = ((document.querySelector('script[src*="app.js"]') || {}).src || '').match(/[?&]v=([^&]+)/);
  if (!mine) return;
  let latest = null, busy = false;
  const apply = () => { if (latest && latest !== mine[1] && !document.querySelector('.veil') && sessionStorage.getItem('saem_rl') !== latest) { sessionStorage.setItem('saem_rl', latest); location.reload(); } };
  const check = async () => {
    if (busy) return; busy = true;
    try { const t = await (await fetch('index.html?_=' + Date.now(), { cache: 'no-store' })).text(); const m = t.match(/app\.js\?v=([^"&]+)/); if (m) latest = m[1]; apply(); } catch (e) {}
    busy = false;
  };
  setTimeout(check, 4000); setInterval(check, 20 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  addEventListener('hashchange', apply);
})();
})();
