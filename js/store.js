'use strict';
/* ডেটা মডেল, সংরক্ষণ, যাচাই ও হিসাব-নিকাশ */
const KEY = 'myHisab.v1';
const TYPES = ['income','expense','transfer','save','withdraw'];
let loadFailed = false;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);
const pad = n => String(n).padStart(2,'0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;   // স্থানীয় সময়
const parseDate = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d||1); };
const todayStr = () => iso(new Date());
const monthOf = s => s.slice(0,7);
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseDate(s)) === s;
const round = n => Math.round(n*100)/100;
const sum = (list, f = x => x.amount) => list.reduce((a,x) => a + Math.round(f(x)*100), 0) / 100;

function freshState(){
  return {
    version:1, tx:[], goals:[], budgets:{}, cats:{income:[], expense:[]},
    accounts:Object.keys(ACCOUNT_NAMES).map(id => ({id, kind:id, name:'', opening:0})),
    settings:{lang:'bn', theme:'light', pin:null}
  };
}

/* বাইরের (ব্যাকআপ) ডেটা বিশ্বাস না করে প্রতিটি ফিল্ড যাচাই করা হয় */
function sanitize(raw){
  const fail = () => { throw new Error('invalid backup'); };
  const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : fail();
  const arr = a => Array.isArray(a) ? a : fail();
  const id = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v) && !(v in Object.prototype) ? v : fail();
  const num = (v, min) => typeof v === 'number' && Number.isFinite(v) && v >= min && Math.abs(v) <= 1e12 ? round(v) : fail();
  const str = (v, max) => typeof v === 'string' ? v.slice(0,max) : '';
  obj(raw); if (raw.version !== 1) fail();
  const s = freshState();
  s.accounts = arr(raw.accounts).map(a => ({id:id(obj(a).id), kind:Object.hasOwn(ACCOUNT_ICONS, a.kind) ? a.kind : 'custom', name:str(a.name,40), opening:num(a.opening,-1e12)}));
  if (!s.accounts.length) fail();
  for (const type of ['income','expense'])
    s.cats[type] = arr(obj(raw.cats)[type]).map(c => ({id:id(obj(c).id), name:str(c.name,30)}));
  s.goals = arr(raw.goals).map(g => ({id:id(obj(g).id), name:str(g.name,60), target:num(g.target,0.01), deadline:isDate(g.deadline) ? g.deadline : ''}));
  const accIds = new Set(s.accounts.map(a => a.id)), goalIds = new Set(s.goals.map(g => g.id)), seen = new Set();
  s.tx = arr(raw.tx).map(t => {
    obj(t); if (!TYPES.includes(t.type) || !isDate(t.date) || !accIds.has(t.account) || seen.has(t.id)) fail();
    seen.add(t.id);
    const x = {id:id(t.id), type:t.type, amount:num(t.amount,0.01), date:t.date, account:t.account, desc:str(t.desc,300), created:Number.isFinite(t.created) && t.created >= 0 ? t.created : 0};
    if (t.type === 'income' || t.type === 'expense') x.cat = id(t.cat);
    if (t.type === 'transfer') x.to = accIds.has(t.to) && t.to !== t.account ? t.to : fail();
    if (t.type === 'save' || t.type === 'withdraw') x.goal = goalIds.has(t.goal) ? t.goal : fail();
    return x;
  });
  for (const [m, b] of Object.entries(obj(raw.budgets))) {
    if (!/^\d{4}-\d{2}$/.test(m)) fail();
    const cats = {};
    for (const [c, v] of Object.entries(obj(obj(b).cats))) cats[id(c)] = num(v,0.01);
    s.budgets[m] = {total:num(b.total || 0,0), cats};
  }
  const st = raw.settings || {};
  s.settings.lang = st.lang === 'en' ? 'en' : 'bn';
  s.settings.theme = st.theme === 'dark' ? 'dark' : 'light';
  if (st.pin && typeof st.pin.hash === 'string' && typeof st.pin.salt === 'string') s.settings.pin = {hash:st.pin.hash, salt:st.pin.salt};
  return s;
}

function loadState(){
  let text = null;
  try { text = localStorage.getItem(KEY); } catch { return freshState(); }
  if (!text) return freshState();
  try { return sanitize(JSON.parse(text)); }
  catch {
    loadFailed = true;
    try { localStorage.setItem(KEY + '.corrupt.' + Date.now(), text); } catch {}
    return freshState();
  }
}
let S = loadState();
function persist(){
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { return false; }
}

/* ---------- হিসাব ---------- */
const ofType = (type, list = S.tx) => list.filter(t => t.type === type);
const between = (a, b, list = S.tx) => list.filter(t => t.date >= a && t.date <= b);
const inMonth = (m, list = S.tx) => list.filter(t => monthOf(t.date) === m);
function accountBalance(id, list = S.tx){
  const acc = S.accounts.find(a => a.id === id);
  let paisa = Math.round((acc ? acc.opening : 0) * 100);
  for (const t of list) {
    const v = Math.round(t.amount * 100);
    if (t.account === id) paisa += (t.type === 'income' || t.type === 'withdraw') ? v : -v;
    if (t.type === 'transfer' && t.to === id) paisa += v;
  }
  return paisa / 100;
}
const totalBalance = () => sum(S.accounts, a => accountBalance(a.id));
const goalSaved = (id, list = S.tx) => sum(list.filter(t => t.goal === id), t => t.type === 'save' ? t.amount : -t.amount);
const totalSaved = () => sum(S.goals, g => goalSaved(g.id));
function groupByCat(list){
  const map = {};
  for (const t of list) map[t.cat] = round((map[t.cat] || 0) + t.amount);
  return Object.entries(map).sort((a,b) => b[1] - a[1]);
}
/* বাজেটের অবস্থা: {key, limit, spent, pct, level} */
function budgetStatus(month){
  const b = S.budgets[month];
  if (!b) return [];
  const exp = ofType('expense', inMonth(month));
  const row = (key, limit, spent) => ({key, limit, spent, pct:spent / limit * 100, level:spent > limit ? 'over' : spent >= limit * .8 ? 'near' : 'ok'});
  const rows = [];
  if (b.total > 0) rows.push(row('total', b.total, sum(exp)));
  for (const [c, limit] of Object.entries(b.cats)) rows.push(row(c, limit, sum(exp.filter(t => t.cat === c))));
  return rows;
}
