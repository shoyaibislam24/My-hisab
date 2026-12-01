'use strict';
/* ---------- সাধারণ সহায়ক ---------- */
const $ = (s, el = document) => el.querySelector(s);
const L = () => S.settings.lang === 'bn' ? 0 : 1;
const t = k => STR[k][L()];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BN = '০১২৩৪৫৬৭৮৯';
const num = v => L() === 0 ? String(v).replace(/\d/g, d => BN[d]) : String(v);
const toAscii = s => String(s).replace(/[০-৯]/g, d => BN.indexOf(d));
const money = n => (n < 0 ? '−' : '') + '৳' + num(Math.abs(n).toLocaleString('en-IN', {minimumFractionDigits:Number.isInteger(round(n)) ? 0 : 2, maximumFractionDigits:2}));
const compact = n => {
  const a = Math.abs(n), [d, u] = a >= 1e7 ? [1e7, ['কোটি','Cr']] : a >= 1e5 ? [1e5, ['লাখ','L']] : a >= 1e3 ? [1e3, ['হা','k']] : [1, ['','']];
  return num(+(n/d).toFixed(1)) + (u[L()] ? ' ' + u[L()] : '');
};
const locale = () => L() === 0 ? 'bn-BD' : 'en-GB';
const fmtDate = (s, opt = {day:'numeric', month:'short', year:'numeric'}) => s ? parseDate(s).toLocaleDateString(locale(), opt) : '—';
const fmtMonth = m => fmtDate(m + '-01', {month:'long', year:'numeric'});
/* বাংলা সংখ্যা ও কমা গ্রহণ করে; অবৈধ হলে NaN */
const readAmount = v => { const s = toAscii(v).replace(/[,\s৳]/g,''); return /^-?(\d+(\.\d*)?|\.\d+)$/.test(s) && Math.abs(+s) <= 1e11 ? round(+s) : NaN; };

/* ---------- নাম ---------- */
const typeName = type => ({income:t('income'), expense:t('expense'), transfer:t('transfer'), save:t('save_t'), withdraw:t('withdraw_t')}[type]);
const catList = type => [...Object.entries(CATS[type]).map(([id, c]) => ({id, name:c[L()], icon:c[2]})), ...S.cats[type].map(c => ({id:c.id, name:c.name, icon:'🏷️', custom:true}))];
const catInfo = id => [...catList('expense'), ...catList('income')].find(c => c.id === id) || {id, name:id, icon:'🏷️'};
const accName = id => { const a = S.accounts.find(x => x.id === id); return a ? a.name || ACCOUNT_NAMES[a.kind]?.[L()] || a.id : id; };
const goalName = id => S.goals.find(g => g.id === id)?.name || '';
const txTitle = x => x.cat ? catInfo(x.cat).name : x.type === 'transfer' ? `${accName(x.account)} → ${accName(x.to)}` : `${typeName(x.type)}: ${goalName(x.goal)}`;
const txIcon = x => x.cat ? catInfo(x.cat).icon : x.type === 'transfer' ? '🔁' : '🐷';
const txSign = x => x.type === 'income' || x.type === 'withdraw' ? '+' : x.type === 'transfer' ? '' : '−';
const txClass = x => x.type === 'income' ? 'inc' : x.type === 'expense' ? 'exp' : 'muted';
const byDate = dir => (a, b) => dir * (a.date.localeCompare(b.date) || a.created - b.created);

/* ---------- ভিউ অবস্থা ---------- */
const PAGES = [['dashboard','🏠'],['income','💰'],['expense','💸'],['history','🧾'],['budget','🎯'],['savings','🐷'],['reports','📊'],['accounts','🏦'],['calendar','📅'],['calculator','🧮'],['settings','⚙️']];
const ui = {
  page:'dashboard', budgetMonth:todayStr().slice(0,7), period:'monthly', reportDate:todayStr(),
  calMonth:todayStr().slice(0,7), calDay:todayStr(), calc:'', limit:50,
  filter:{q:'', type:'all', cat:'all', account:'all', from:'', to:'', sort:'newest'}
};

/* ---------- ছোট UI অংশ ---------- */
const stat = (label, value, cls = '') => `<div class="stat"><span>${label}</span><b class="${cls}">${value}</b></div>`;
const card = (title, body, extra = '') => `<section class="card"><div class="head"><h2>${title}</h2>${extra}</div>${body}</section>`;
const btn = (act, label, cls = '', data = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${data}>${label}</button>`;
const mini = (act, icon, label, id) => `<button type="button" class="mini" data-act="${act}" data-id="${esc(id)}" title="${label}" aria-label="${label}">${icon}</button>`;
function txList(list, actions = true){
  if (!list.length) return `<p class="empty">${t('empty')}</p>`;
  return `<ul class="list">${list.map(x => `<li data-tx="${x.id}"><span class="ico">${txIcon(x)}</span>
    <button class="info" data-act="details" data-id="${x.id}"><b>${esc(txTitle(x))}</b><small>${fmtDate(x.date)} · ${esc(accName(x.account))}${x.desc ? ' · ' + esc(x.desc) : ''}</small></button>
    <span class="amt ${txClass(x)}">${txSign(x)}${money(x.amount)}</span>
    ${actions ? `<span class="row">${mini('editTx','✏️',t('edit'),x.id)}${mini('delTx','🗑️',t('del'),x.id)}</span>` : ''}</li>`).join('')}</ul>`;
}
const progress = (pct, cls = '') => `<div class="progress" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i class="${cls}" style="width:${Math.min(100, Math.max(0,pct))}%"></i></div>`;
const options = (items, selected) => items.map(([v, label]) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(label)}</option>`).join('');
const monthsBack = n => Array.from({length:n}, (_, i) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth() - (n-1-i), 1)).slice(0,7); });
const flow = (list, type) => sum(ofType(type, list));

/* ---------- সতর্কতা ---------- */
function alerts(month = todayStr().slice(0,7)){
  return budgetStatus(month).filter(r => r.level !== 'ok').map(r => ({
    level:r.level, key:month + r.key + r.level,
    text:`${r.key === 'total' ? t('monthlyBudget') : catInfo(r.key).name}: ${r.level === 'over' ? `${t('exceeded')} — ${t('over')} ${money(r.spent - r.limit)}` : `${t('near')} (${num(Math.round(r.pct))}%)`}`
  }));
}
const alertBox = list => list.map(a => `<div class="alert ${a.level}">⚠️ ${esc(a.text)}</div>`).join('');

/* ---------- পাতাগুলো ---------- */
const VIEWS = {
  dashboard(){
    const month = todayStr().slice(0,7), mList = inMonth(month);
    const mi = flow(mList,'income'), me = flow(mList,'expense');
    const months = monthsBack(6);
    const days = Array.from({length:14}, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return iso(d); });
    return `${!S.tx.length ? `<div class="card"><p>👋 ${t('welcome')}</p><div class="row" style="margin-top:10px"><a class="btn" href="#accounts">${t('setBalances')}</a>${btn('addTx', t('addTx'), 'primary')}</div></div>` : ''}
    ${alertBox(alerts())}
    <div class="hero"><span>${t('totalBalance')}</span><b data-stat="balance">${money(totalBalance())}</b><small>${t('balanceHint')}</small></div>
    <div class="stats dash">
      ${stat(t('totalIncome'), money(flow(S.tx,'income')), 'inc')}${stat(t('totalExpense'), money(flow(S.tx,'expense')), 'exp')}
      ${stat(t('todayExpense'), money(flow(between(todayStr(), todayStr()),'expense')), 'exp')}${stat(t('totalSavings'), money(totalSaved()), 'good')}
      ${stat(t('monthIncome'), money(mi), 'inc')}${stat(t('monthExpense'), money(me), 'exp')}${stat(t('monthNet'), money(round(mi-me)), mi >= me ? 'good' : 'bad')}
    </div>
    <div class="grid">
      ${card(t('last6'), barChart(months.map(m => fmtDate(m+'-01', {month:'short'})), [
        {name:t('income'), cls:'s-inc', values:months.map(m => flow(inMonth(m),'income'))},
        {name:t('expense'), cls:'s-exp', values:months.map(m => flow(inMonth(m),'expense'))}]))}
      ${card(t('catChart'), donutChart(groupByCat(ofType('expense', mList)).map(([c, v]) => ({label:catInfo(c).name, value:v}))))}
      ${card(t('last14'), barChart(days.map(d => num(+d.slice(8))), [{name:t('expense'), cls:'s-exp', values:days.map(d => flow(between(d,d),'expense'))}]))}
      ${card(t('recent'), txList([...S.tx].sort(byDate(-1)).slice(0,6), false), `<a class="link" href="#history">${t('viewAll')}</a>`)}
    </div>`;
  },
  income(){ return typePage('income'); },
  expense(){ return typePage('expense'); },
  history(){
    const f = ui.filter;
    const field = (name, label, control) => `<label>${label}${control}</label>`;
    return `<section class="card"><div class="filters">
      <label class="wide">🔎 ${t('search')}<input type="search" data-filter="q" value="${esc(f.q)}"></label>
      ${field('type', t('type'), `<select data-filter="type">${options([['all',t('all')], ...TYPES.map(x => [x, typeName(x)])], f.type)}</select>`)}
      ${field('cat', t('category'), `<select data-filter="cat">${options([['all',t('allCats')], ...catList('income').map(c => [c.id, `${t('income')}: ${c.name}`]), ...catList('expense').map(c => [c.id, `${t('expense')}: ${c.name}`])], f.cat)}</select>`)}
      ${field('account', t('account'), `<select data-filter="account">${options([['all',t('allAcc')], ...S.accounts.map(a => [a.id, accName(a.id)])], f.account)}</select>`)}
      ${field('from', t('fromDate'), `<input type="date" data-filter="from" value="${f.from}">`)}
      ${field('to', t('toDate'), `<input type="date" data-filter="to" value="${f.to}">`)}
      ${field('sort', t('sort'), `<select data-filter="sort">${options([['newest',t('newest')],['oldest',t('oldest')]], f.sort)}</select>`)}
      ${btn('clearFilters', t('clear'))}${btn('csv', '⬇️ ' + t('csv'), '', 'data-filtered="1"')}
    </div></section><div id="results">${historyResults()}</div>`;
  },
  budget(){
    const m = ui.budgetMonth, rows = budgetStatus(m), total = rows.find(r => r.key === 'total');
    const line = r => `<div style="margin-bottom:16px" data-budget="${r.key}"><div class="head" style="margin:0"><b>${r.key === 'total' ? '🧮 ' + t('monthlyBudget') : catInfo(r.key).icon + ' ' + esc(catInfo(r.key).name)}</b>
      <span class="row">${mini('budgetForm','✏️',t('edit'),r.key)}${mini('delBudget','🗑️',t('del'),r.key)}</span></div>
      ${progress(r.pct, r.level)}<div class="head" style="margin:0"><span>${t('spent')} ${money(r.spent)} / ${money(r.limit)} (${num(Math.round(r.pct))}%)</span>
      <b class="${r.level === 'over' ? 'bad' : r.level === 'near' ? 'warn' : 'good'}">${r.level === 'over' ? `⚠️ ${t('over')} ${money(r.spent-r.limit)}` : `${t('remaining')} ${money(r.limit-r.spent)}`}</b></div></div>`;
    return `<section class="card"><div class="row"><label>${t('month')}<input type="month" data-set="budgetMonth" value="${m}"></label>
      ${btn('budgetForm', '+ ' + t('setBudget'), 'primary', 'data-id=""')}${btn('copyBudget', t('copyPrev'))}</div></section>
      ${alertBox(alerts(m))}
      <div class="stats">${stat(t('monthlyBudget'), total ? money(total.limit) : '—')}${stat(t('spent'), money(flow(inMonth(m),'expense')), 'exp')}${stat(t('remaining'), total ? money(round(total.limit-total.spent)) : '—', total && total.spent > total.limit ? 'bad' : 'good')}</div>
      ${card(fmtMonth(m), rows.length ? rows.map(line).join('') : `<p class="empty">${t('empty')}</p>`)}`;
  },
  savings(){
    const goals = S.goals.map(g => {
      const saved = goalSaved(g.id), pct = saved / g.target * 100, left = Math.max(0, round(g.target - saved));
      const days = g.deadline ? Math.round((parseDate(g.deadline) - parseDate(todayStr())) / 864e5) : null;
      const status = left === 0 ? `<b class="good">✅ ${t('achieved')}</b>` : days === null ? '' : days < 0 ? `<b class="bad">${t('overdue')}</b>` : `<span class="muted">${num(days)} ${t('daysLeft')}</span>`;
      const entries = S.tx.filter(x => x.goal === g.id).sort(byDate(-1));
      return card(`🎯 ${esc(g.name)}`, `<div class="head" style="margin:0"><b style="font-size:1.4rem">${num(Math.floor(pct))}%</b>${status}</div>${progress(pct, left === 0 ? 'full' : '')}
        <dl><dt>${t('saved')}</dt><dd><b>${money(saved)}</b> / ${money(g.target)}</dd><dt>${t('left')}</dt><dd>${money(left)}</dd><dt>${t('deadline')}</dt><dd>${fmtDate(g.deadline)}</dd>
        ${left && days > 0 ? `<dt>${t('perMonth')}</dt><dd>${money(Math.ceil(left / Math.max(1, days/30.44)))}</dd>` : ''}</dl>
        <div class="row">${btn('saveMoney', '+ ' + t('addMoney'), 'primary sm', `data-id="${g.id}"`)}${saved > 0 ? btn('takeMoney', t('takeMoney'), 'sm', `data-id="${g.id}"`) : ''}</div>
        ${entries.length ? `<details style="margin-top:10px"><summary>${t('history')} (${num(entries.length)})</summary>${txList(entries)}</details>` : ''}`,
        `<span class="row">${mini('goalForm','✏️',t('edit'),g.id)}${mini('delGoal','🗑️',t('del'),g.id)}</span>`);
    }).join('');
    return `<div class="hero"><span>${t('totalSavings')}</span><b>${money(totalSaved())}</b>${btn('goalForm', '+ ' + t('newGoal'), '', 'data-id=""')}</div>
      ${goals ? `<div class="grid">${goals}</div>` : `<p class="empty">${t('empty')}</p>`}`;
  },
  reports(){
    const r = reportData();
    return `<section class="card"><div class="head"><div class="seg">${['daily','weekly','monthly','yearly'].map(p => `<button data-act="period" data-id="${p}" class="${ui.period === p ? 'on' : ''}">${t(p)}</button>`).join('')}</div>
      <div class="row">${btn('pdf', '📄 ' + t('pdf'), 'primary')}${btn('excel', '📗 ' + t('excel'))}</div></div>
      <div class="row">${mini('shift','◀',t('prev'),'-1')}<input type="date" data-set="reportDate" value="${ui.reportDate}" style="width:auto" aria-label="${t('date')}">${mini('shift','▶',t('next'),'1')}<b>${r.label}</b></div></section>
      <div class="stats">${stat(t('income'), money(r.income), 'inc')}${stat(t('expense'), money(r.expense), 'exp')}${stat(t('net'), money(round(r.income-r.expense)), r.income >= r.expense ? 'good' : 'bad')}</div>
      <div class="grid">${card(t('incVsExp'), barChart(r.buckets.map(b => b.label), [
        {name:t('income'), cls:'s-inc', values:r.buckets.map(b => flow(b.list,'income'))},
        {name:t('expense'), cls:'s-exp', values:r.buckets.map(b => flow(b.list,'expense'))}]))}
      ${card(t('expByCat'), donutChart(groupByCat(ofType('expense', r.list)).map(([c, v]) => ({label:catInfo(c).name, value:v}))))}
      ${card(t('incByCat'), donutChart(groupByCat(ofType('income', r.list)).map(([c, v]) => ({label:catInfo(c).name, value:v}))))}</div>
      ${card(`${t('txList')} (${num(r.list.length)})`, txList(r.list.slice(0,200), false))}`;
  },
  accounts(){
    return `<div class="hero"><span>${t('totalBalance')}</span><b>${money(totalBalance())}</b><div class="row">${btn('transfer', '🔁 ' + t('transferMoney'))}${btn('accountForm', '+ ' + t('newAccount'), '', 'data-id=""')}</div></div>
      <div class="stats">${S.accounts.map(a => { const b = accountBalance(a.id); return `<div class="stat" data-account="${a.id}"><div class="head" style="margin:0"><span class="ico">${ACCOUNT_ICONS[a.kind]}</span><span class="row">${mini('accountForm','✏️',t('edit'),a.id)}${mini('delAccount','🗑️',t('del'),a.id)}</span></div><span>${esc(accName(a.id))}</span><b class="${b < 0 ? 'bad' : ''}">${money(b)}</b></div>`; }).join('')}</div>
      ${card(t('transfer'), txList(ofType('transfer').sort(byDate(-1))))}`;
  },
  calendar(){
    const first = parseDate(ui.calMonth + '-01'), count = new Date(first.getFullYear(), first.getMonth()+1, 0).getDate();
    const blanks = (first.getDay() + 1) % 7;                 // সপ্তাহ শনিবার থেকে
    const dows = Array.from({length:7}, (_, i) => new Date(2026,0,3+i).toLocaleDateString(locale(), {weekday:'short'}));
    let cells = dows.map(d => `<div class="dow">${d}</div>`).join('') + '<div></div>'.repeat(blanks);
    for (let d = 1; d <= count; d++) {
      const day = `${ui.calMonth}-${pad(d)}`, list = between(day, day), i = flow(list,'income'), e = flow(list,'expense');
      cells += `<button data-act="pickDay" data-id="${day}" class="${day === todayStr() ? 'today' : ''} ${day === ui.calDay ? 'sel' : ''}"><b>${num(d)}</b>${i ? `<small class="inc">+${compact(i)}</small>` : ''}${e ? `<small class="exp">−${compact(e)}</small>` : ''}</button>`;
    }
    const m = inMonth(ui.calMonth);
    return `<section class="card"><div class="head">${mini('calShift','◀',t('prev'),'-1')}<h2>${fmtMonth(ui.calMonth)}</h2>${mini('calShift','▶',t('next'),'1')}</div><div class="cal">${cells}</div></section>
      <div class="stats">${stat(t('income'), money(flow(m,'income')), 'inc')}${stat(t('expense'), money(flow(m,'expense')), 'exp')}</div>
      ${card(fmtDate(ui.calDay), txList(between(ui.calDay, ui.calDay).sort(byDate(-1))), `<span class="row">${btn('dayAdd', '+ ' + t('income'), 'sm', 'data-id="income"')}${btn('dayAdd', '+ ' + t('expense'), 'primary sm', 'data-id="expense"')}</span>`)}`;
  },
  calculator(){
    const keys = ['C','(',')','⌫','7','8','9','÷','4','5','6','×','1','2','3','−','0','.','%','+'];
    return `<section class="card calc"><input id="expr" inputmode="decimal" autocomplete="off" aria-label="${t('calculator')}" value="${esc(ui.calc)}" placeholder="0">
      <output id="calcOut">${calcPreview()}</output>
      <div class="keys">${keys.map(k => `<button data-act="key" data-id="${k}" class="${'÷×−+%()'.includes(k) ? 'op' : ''}">${/\d/.test(k) ? num(k) : k}</button>`).join('')}
      <button data-act="key" data-id="=" class="eq" style="grid-column:1/-1">=</button></div>
      ${btn('useCalc', '💸 ' + t('useExpense'), 'primary')}</section>`;
  },
  settings(){
    const seg = (act, cur, opts) => `<div class="seg">${opts.map(([v, label]) => `<button data-act="${act}" data-id="${v}" class="${cur === v ? 'on' : ''}">${label}</button>`).join('')}</div>`;
    const perm = 'Notification' in window ? Notification.permission : 'denied';
    return `<div class="grid">
      ${card(t('appearance'), `<p>${t('theme')}</p>${seg('setTheme', S.settings.theme, [['light','☀️ ' + t('light')],['dark','🌙 ' + t('dark')]])}<p style="margin-top:12px">${t('language')}</p>${seg('setLang', S.settings.lang, [['bn','বাংলা'],['en','English']])}`)}
      ${card('🔒 ' + t('security'), `<p class="muted">${t('pinHint')}</p><div class="row" style="margin-top:10px">${S.settings.pin ? btn('pinForm', t('changePin'), 'primary') + btn('removePin', t('removePin')) + btn('lockNow', t('lockNow')) : btn('pinForm', t('setPin'), 'primary')}</div>`)}
      ${card('🔔 ' + t('notifications'), perm === 'granted' ? `<p>✅ ${t('notifyOn')}</p>` : btn('askNotify', t('browserNotify')))}
      ${installCard()}
      ${card('👤 ' + t('developer'), `<div class="row"><span class="ico">👨‍💻</span><b style="font-size:1.15rem">${esc(DEVELOPER.name)}</b></div><a class="btn" style="margin-top:12px;text-decoration:none" href="${esc(DEVELOPER.facebook)}" target="_blank" rel="noopener noreferrer">🔗 Facebook</a>`)}
      ${card('💾 ' + t('data'), `<p class="muted">${t('dataHint')}</p><div class="row" style="margin-top:10px">${btn('backup', '⬇️ ' + t('backup'), 'primary')}${btn('restore', '⬆️ ' + t('restore'))}${btn('csv', '📄 ' + t('csv'))}${btn('reset', '🗑️ ' + t('reset'), 'danger')}</div>`)}
    </div>`;
  }
};

function typePage(type){
  const list = ofType(type).sort(byDate(-1)), month = inMonth(todayStr().slice(0,7), list);
  const cats = groupByCat(month), total = sum(month);
  return `<div class="stats">${stat(t('today'), money(sum(between(todayStr(), todayStr(), list))), type === 'income' ? 'inc' : 'exp')}${stat(t('thisMonth'), money(total), type === 'income' ? 'inc' : 'exp')}${stat(t('total'), money(sum(list)), type === 'income' ? 'inc' : 'exp')}</div>
    <div>${btn(type === 'income' ? 'addIncome' : 'addExpense', '+ ' + t(type === 'income' ? 'addIncome' : 'addExpense'), 'primary')}</div>
    <div class="grid">${card(t('byCategory'), cats.length ? cats.map(([c, v]) => `<div><div class="head" style="margin:0"><span>${catInfo(c).icon} ${esc(catInfo(c).name)}</span><b>${money(v)}</b></div>${progress(v/total*100)}</div>`).join('') : `<p class="empty">${t('empty')}</p>`)}
    ${card(t('categories'), `<ul class="list">${catList(type).map(c => `<li><span class="ico">${c.icon}</span><span class="info"><b>${esc(c.name)}</b></span>${c.custom ? mini('delCat','🗑️',t('del'),c.id) : ''}</li>`).join('')}</ul>
      <form id="catForm" data-type="${type}" class="row" style="margin-top:10px;flex-wrap:nowrap"><input name="name" maxlength="30" placeholder="${t('newCategory')}" aria-label="${t('newCategory')}" required><button class="btn" style="white-space:nowrap">${t('add')}</button></form>`)}</div>
    ${card(`${t(type)} (${num(list.length)})`, txList(list.slice(0, ui.limit)) + (list.length > ui.limit ? btn('more', t('more')) : ''))}`;
}

function filtered(){
  const f = ui.filter, q = toAscii(f.q.trim().toLowerCase());
  return S.tx.filter(x =>
    (f.type === 'all' || x.type === f.type) && (f.cat === 'all' || x.cat === f.cat) &&
    (f.account === 'all' || x.account === f.account || x.to === f.account) &&
    (!f.from || x.date >= f.from) && (!f.to || x.date <= f.to) &&
    (!q || toAscii([txTitle(x), x.desc, accName(x.account), x.amount, typeName(x.type)].join(' ').toLowerCase()).includes(q))
  ).sort(byDate(f.sort === 'newest' ? -1 : 1));
}
function historyResults(){
  const list = filtered();
  return `<div class="stats" style="margin-bottom:14px">${stat(t('history'), num(list.length))}${stat(t('income'), money(flow(list,'income')), 'inc')}${stat(t('expense'), money(flow(list,'expense')), 'exp')}</div>
    <section class="card">${list.length ? txList(list.slice(0, ui.limit)) + (list.length > ui.limit ? btn('more', t('more')) : '') : `<p class="empty">${S.tx.length ? t('noMatch') : t('empty')}</p>`}</section>`;
}

/* ---------- রিপোর্ট ---------- */
function reportData(){
  const d = parseDate(ui.reportDate), y = d.getFullYear(), m = d.getMonth();
  let a, b, label, keys;
  if (ui.period === 'daily') { a = b = ui.reportDate; label = fmtDate(a); keys = [[a, label]]; }
  else if (ui.period === 'weekly') {
    const start = new Date(y, m, d.getDate() - (d.getDay()+1) % 7);
    keys = Array.from({length:7}, (_, i) => { const x = iso(new Date(start.getFullYear(), start.getMonth(), start.getDate()+i)); return [x, fmtDate(x, {weekday:'short'})]; });
    a = keys[0][0]; b = keys[6][0]; label = `${fmtDate(a)} – ${fmtDate(b)}`;
  } else if (ui.period === 'monthly') {
    const n = new Date(y, m+1, 0).getDate();
    keys = Array.from({length:n}, (_, i) => [`${ui.reportDate.slice(0,7)}-${pad(i+1)}`, num(i+1)]);
    a = keys[0][0]; b = keys[n-1][0]; label = fmtMonth(ui.reportDate.slice(0,7));
  } else {
    keys = Array.from({length:12}, (_, i) => [`${y}-${pad(i+1)}`, fmtDate(`${y}-${pad(i+1)}-01`, {month:'short'})]);
    a = `${y}-01-01`; b = `${y}-12-31`; label = num(y);
  }
  const list = between(a, b).sort(byDate(1));
  return {a, b, label, list, income:flow(list,'income'), expense:flow(list,'expense'),
    buckets:keys.map(([k, l]) => ({label:l, list:list.filter(x => x.date.startsWith(k))}))};
}
function shiftReport(n){
  const d = parseDate(ui.reportDate), y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  ui.reportDate = iso(ui.period === 'daily' ? new Date(y,m,day+n) : ui.period === 'weekly' ? new Date(y,m,day+7*n) : ui.period === 'monthly' ? new Date(y,m+n,1) : new Date(y+n,0,1));
}
const txRows = list => list.map(x => [x.date, typeName(x.type), txTitle(x), accName(x.account), x.desc, x.amount]);
const txHead = () => [t('date'), t('type'), t('category'), t('account'), t('desc'), t('amount')];
function reportTables(){
  const r = reportData();
  const cats = type => groupByCat(ofType(type, r.list)).map(([c, v]) => [catInfo(c).name, v]);
  return {r, summary:[[t('income'), r.income], [t('expense'), r.expense], [t('net'), round(r.income - r.expense)]], exp:cats('expense'), inc:cats('income')};
}
async function exportPDF(){
  const {r, summary, exp, inc} = reportTables();
  const two = (title, rows) => ({title, head:[t('category'), t('amount')], widths:[.65,.35], right:[1], rows:rows.map(([a, v]) => [a, money(v)])});
  const blob = await toPDF('My Personal হিসাব', `${t(ui.period)} ${t('report')} · ${r.label}`, [
    two(t('summary'), summary), two(t('expByCat'), exp), two(t('incByCat'), inc),
    {title:t('txList'), head:txHead(), widths:[.14,.14,.2,.16,.2,.16], right:[5],
     rows:r.list.map(x => [fmtDate(x.date), typeName(x.type), txTitle(x), accName(x.account), x.desc, money(x.amount)])}
  ]);
  download(`hisab-${ui.period}-${r.a}.pdf`, blob, 'application/pdf');
}
function exportExcel(){
  const {r, summary, exp, inc} = reportTables(), head = [t('category'), t('amount')];
  download(`hisab-${ui.period}-${r.a}.xlsx`, toXLSX([
    {name:'Summary', rows:[[`${t(ui.period)} ${t('report')}`, r.label], ...summary]},
    {name:'Expense', rows:[head, ...exp]}, {name:'Income', rows:[head, ...inc]},
    {name:'Transactions', rows:[txHead(), ...txRows(r.list)]}
  ]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/* ---------- ক্যালকুলেটর (eval ছাড়া) ---------- */
function calculate(text){
  const s = toAscii(text).replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/[\s,]/g,'');
  let i = 0;
  const bad = () => { throw new Error('bad'); };
  const factor = () => {
    if (s[i] === '-') { i++; return -factor(); }
    if (s[i] === '+') { i++; return factor(); }
    let v;
    if (s[i] === '(') { i++; v = expr(); if (s[i++] !== ')') bad(); }
    else { const m = /^(\d+(\.\d*)?|\.\d+)/.exec(s.slice(i)); if (!m) bad(); i += m[0].length; v = +m[0]; }
    while (s[i] === '%') { i++; v /= 100; }
    return v;
  };
  const term = () => { let v = factor(); while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * factor() : v / factor(); return v; };
  const expr = () => { let v = term(); while (s[i] === '+' || s[i] === '-') v = s[i++] === '+' ? v + term() : v - term(); return v; };
  const v = expr();
  if (i !== s.length || !Number.isFinite(v)) bad();
  return +v.toFixed(8);
}
function calcPreview(){
  if (!ui.calc) return num(0);
  try { return num(calculate(ui.calc)); } catch { return '…'; }
}
function pressKey(k){
  if (k === 'C') ui.calc = '';
  else if (k === '⌫') ui.calc = ui.calc.slice(0,-1);
  else if (k === '=') { try { ui.calc = String(calculate(ui.calc)); } catch { toast(t('calcError'), 'bad'); } }
  else ui.calc += k;
  $('#expr').value = ui.calc;
  $('#calcOut').textContent = calcPreview();
}

/* ---------- রেন্ডার ---------- */
function render(animate = false){
  document.documentElement.dataset.theme = S.settings.theme;
  document.documentElement.lang = S.settings.lang;
  $('meta[name=theme-color]').content = S.settings.theme === 'dark' ? '#0b1022' : '#1e40af';
  const link = ([p, icon], label = t(p)) => `<a href="#${p}" class="${ui.page === p ? 'on' : ''}"><span>${icon}</span><span>${label}</span></a>`;
  $('#sidebar').innerHTML = `<div class="logo"><b>৳</b><div><strong>${t('app')}</strong><small>ব্যক্তিগত হিসাব</small></div></div>${PAGES.map(p => link(p)).join('')}`;
  $('#bottomnav').innerHTML = link(PAGES[0], t('home')) + link(PAGES[3]) + '<span></span>' + link(PAGES[6]) + `<button data-act="menu"><span>☰</span><span>${t('menu')}</span></button>`;
  const n = alerts().length;
  const icon = (act, ic, label, extra = '', id = '') => `<button class="icon" ${id} data-act="${act}" title="${label}" aria-label="${label}">${ic}${extra}</button>`;
  $('#topbar').innerHTML = icon('menu','☰',t('menu'),'','id="menuBtn"') + `<h1>${ui.page === 'dashboard' ? `<span class="wide-only">${t('app')}</span><span class="narrow-only">${t('tagline')}</span>` : t(ui.page)}</h1>` +
    icon('showAlerts','🔔',t('notifications'), n ? `<span class="badge">${num(n)}</span>` : '') +
    icon('toggleLang', L() === 0 ? 'EN' : 'বাং', t('language')) +
    icon('toggleTheme', S.settings.theme === 'dark' ? '☀️' : '🌙', t('theme')) +
    (S.settings.pin ? icon('lockNow','🔒',t('lockNow')) : '');
  $('#fab').setAttribute('aria-label', t('addTx'));
  $('#fab').title = t('addTx');
  const view = $('#view');
  view.classList.toggle('enter', animate);
  view.innerHTML = VIEWS[ui.page]();
}
function route(){
  const p = location.hash.slice(1);
  ui.page = PAGES.some(x => x[0] === p) ? p : 'dashboard';
  ui.limit = 50;
  document.body.classList.remove('menu');
  $('#tip').hidden = true;
  render(true);
  scrollTo(0,0);
}

/* ---------- টোস্ট, ডায়ালগ ---------- */
function toast(text, kind = ''){
  const el = Object.assign(document.createElement('div'), {className:'toast ' + kind, textContent:text});
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4000);
}
/* সংরক্ষণ + নতুন বাজেট সতর্কতা + রেন্ডার */
function commit(change, message){
  const month = todayStr().slice(0,7);
  const months = () => [...new Set([month, ...Object.keys(S.budgets)])];
  const before = new Set(months().flatMap(m => alerts(m).map(a => a.key)));
  change();
  const ok = persist();
  render();
  if (!ok) return toast(t('eStore'), 'bad');
  if (message) toast(message);
  for (const a of months().flatMap(m => alerts(m)).filter(a => !before.has(a.key))) {
    toast('⚠️ ' + a.text, a.level === 'over' ? 'bad' : 'warn');
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('My Personal হিসাব', {body:a.text}); } catch {}
  }
}
function openModal(title, body){
  const m = $('#modal');
  m.innerHTML = `<h2>${title}</h2>${body}`;
  if (!m.open) m.showModal();
}
const closeModal = () => $('#modal').close();
/* onSubmit(data) ত্রুটির বার্তা ফেরত দিলে ফর্ম খোলা থাকে */
function formModal(title, fields, onSubmit, submitLabel = t('save')){
  openModal(title, `<form class="fields" novalidate>${fields}<p class="error" role="alert"></p><div class="actions">${btn('closeModal', t('cancel'))}<button class="btn primary">${submitLabel}</button></div></form>`);
  const form = $('#modal form');
  form.onsubmit = e => {
    e.preventDefault();
    const error = onSubmit(Object.fromEntries(new FormData(form)));
    if (error) $('.error', form).textContent = error; else closeModal();
  };
  form.querySelector('input:not([type=hidden]),select')?.focus();
}
function ask(message, onYes, {word = '', label = t('del')} = {}){
  const d = $('#confirm');
  d.innerHTML = `<h2>${t('confirm')}</h2><p>${message}</p>${word ? `<input id="word" autocomplete="off" aria-label="${word}" placeholder="${word}" style="margin-top:12px">` : ''}
    <div class="actions" style="margin-top:16px"><button class="btn" id="no">${t('cancel')}</button><button class="btn danger" id="yes" ${word ? 'disabled' : ''}>${label}</button></div>`;
  d.showModal();
  if (word) $('#word').oninput = e => $('#yes').disabled = e.target.value.trim().toUpperCase() !== word;
  $('#no').onclick = () => d.close();
  $('#yes').onclick = () => { d.close(); onYes(); };
}

const input = (name, label, value = '', attrs = '') => `<label>${label}<input name="${name}" value="${esc(value)}" autocomplete="off" ${attrs}></label>`;
const amountInput = (value = '', label = t('amount'), name = 'amount') => input(name, label, value, 'inputmode="decimal"');
const select = (name, label, items, selected) => `<label>${label}<select name="${name}">${options(items, selected)}</select></label>`;
const accountOptions = () => S.accounts.map(a => [a.id, `${accName(a.id)} (${money(accountBalance(a.id))})`]);

/* ---------- লেনদেন ফর্ম ---------- */
function txForm(x, preset = {}){
  const type = x?.type || preset.type || 'expense';
  const v = {amount:'', date:todayStr(), desc:'', account:S.accounts[0].id, to:S.accounts[1]?.id, ...preset, ...x};
  const isFlow = type === 'income' || type === 'expense';
  const tabs = !x && type !== 'save' && type !== 'withdraw' ? `<div class="seg">${['expense','income','transfer'].map(k => `<button type="button" data-act="txTab" data-id="${k}" class="${k === type ? 'on' : ''}">${typeName(k)}</button>`).join('')}</div>` : '';
  const title = x ? t('editTx') : type === 'save' ? `${t('addMoney')}: ${esc(goalName(v.goal))}` : type === 'withdraw' ? `${t('takeMoney')}: ${esc(goalName(v.goal))}` : t('addTx');
  formModal(title, tabs + amountInput(v.amount) +
    (isFlow ? select('cat', t('category'), catList(type).map(c => [c.id, `${c.icon} ${c.name}`]), v.cat) : '') +
    select('account', type === 'transfer' || type === 'save' ? t('from') : type === 'withdraw' ? t('to') : t('method'), accountOptions(), v.account) +
    (type === 'transfer' ? select('to', t('to'), accountOptions(), v.to) : '') +
    input('date', t('date'), v.date, 'type="date"') +
    input('desc', `${t('desc')} (${t('optional')})`, v.desc, 'maxlength="300"'),
    data => {
      const amount = readAmount(data.amount);
      if (!(amount > 0)) return t('eAmount');
      if (!isDate(data.date)) return t('eDate');
      if (type === 'transfer' && data.account === data.to) return t('eSame');
      const rec = {id:x?.id || uid(), type, amount, date:data.date, account:data.account, desc:data.desc.trim(), created:x?.created || Date.now()};
      if (isFlow) rec.cat = data.cat;
      if (type === 'transfer') rec.to = data.to;
      if (v.goal && !isFlow && type !== 'transfer') rec.goal = v.goal;
      const others = S.tx.filter(o => o.id !== rec.id);
      if ((type === 'transfer' || type === 'save') && accountBalance(rec.account, others) < amount) return t('eFunds');
      if (rec.goal && goalSaved(rec.goal, [...others, rec]) < 0) return t('eGoalFunds');
      commit(() => { S.tx = [...others, rec]; }, t('done'));
    });
  /* ট্যাব বদলালে লেখা মান রেখে দেওয়া */
  $('#modal').onTab = next => {
    const data = Object.fromEntries(new FormData($('#modal form')));
    delete data.cat;
    txForm(null, {...preset, ...data, type:next});
  };
}
const findTx = id => S.tx.find(x => x.id === id);
function showDetails(id){
  const x = findTx(id); if (!x) return;
  const rows = [[t('type'), typeName(x.type)], [t('amount'), money(x.amount)], x.cat && [t('category'), catInfo(x.cat).name],
    [x.type === 'transfer' ? t('from') : t('account'), accName(x.account)], x.to && [t('to'), accName(x.to)], x.goal && [t('goalName'), goalName(x.goal)],
    [t('date'), fmtDate(x.date, {weekday:'long', day:'numeric', month:'long', year:'numeric'})], [t('desc'), x.desc || '—'],
    x.created && [t('created'), new Date(x.created).toLocaleString(locale())]].filter(Boolean);
  openModal(t('details'), `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><div class="actions">${btn('closeModal', t('close'))}${btn('editTx', t('edit'), 'primary', `data-id="${x.id}"`)}${btn('delTx', t('del'), 'danger', `data-id="${x.id}"`)}</div>`);
}

/* ---------- PIN ---------- */
function hashPin(pin, salt){
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let r = 0; r < 2000; r++) for (const c of salt + pin) { h1 = Math.imul(h1 ^ c.charCodeAt(0), 16777619); h2 = Math.imul(h2 ^ (h1 >>> 7), 2246822519); }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
}
const checkPin = p => hashPin(toAscii(p), S.settings.pin.salt) === S.settings.pin.hash;
let fails = 0, blockedUntil = 0;
function lock(){
  if (!S.settings.pin) return;
  $('#modal').close(); $('#confirm').close(); $('#tip').hidden = true;
  $('#app').inert = true; $('#app').style.visibility = 'hidden';
  const el = $('#lock');
  el.hidden = false;
  el.innerHTML = `<form class="fields"><div style="font-size:2.4rem">🔒</div><h2>${t('app')}</h2><input type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="${t('enterPin')}"><p class="muted">${t('enterPin')}</p><p class="error" role="alert"></p><button class="btn primary">${t('unlock')}</button><button type="button" class="btn" data-act="forgot">${t('forgot')}</button></form>`;
  const field = $('input', el), error = $('.error', el);
  field.focus();
  $('form', el).onsubmit = e => {
    e.preventDefault();
    const wait = Math.ceil((blockedUntil - Date.now()) / 1000);
    if (wait > 0) return error.textContent = `${num(wait)} ${t('wait')}`;
    if (checkPin(field.value)) { fails = 0; unlock(); }
    else { if (++fails >= 5) { blockedUntil = Date.now() + 30000; fails = 0; } error.textContent = t('wrongPin'); field.value = ''; field.focus(); }
  };
}
function unlock(){ $('#lock').hidden = true; $('#lock').innerHTML = ''; $('#app').inert = false; $('#app').style.visibility = ''; }
const pinField = (name, label) => input(name, label, '', 'type="password" inputmode="numeric" maxlength="6"');

/* ---------- ব্যাকআপ ---------- */
function backup(){
  const copy = structuredClone(S);
  copy.settings.pin = null;                       // PIN ব্যাকআপে যায় না
  download(`hisab-backup-${todayStr()}.json`, JSON.stringify(copy, null, 2), 'application/json');
}
async function restoreFrom(file){
  let next;
  try { next = sanitize(JSON.parse((await file.text()).replace(/^﻿/,''))); }
  catch { return toast(t('badFile'), 'bad'); }
  ask(t('restoreAsk'), () => commit(() => { next.settings.pin = S.settings.pin; S = next; }, t('restored')), {label:t('confirm')});
}
function resetAll(){
  S = Object.assign(freshState(), {settings:{...S.settings, pin:null}});
  Object.assign(ui.filter, {q:'', type:'all', cat:'all', account:'all', from:'', to:''});
  persist(); unlock(); render(); toast(t('resetDone'));
}

/* ---------- সব বাটনের কাজ ---------- */
const ACTIONS = {
  menu(){ document.body.classList.toggle('menu'); },
  closeMenu(){ document.body.classList.remove('menu'); },
  closeModal,
  addTx(){ txForm(null, {type:ui.page === 'income' ? 'income' : 'expense'}); },
  addIncome(){ txForm(null, {type:'income'}); },
  addExpense(){ txForm(null, {type:'expense'}); },
  transfer(){ txForm(null, {type:'transfer'}); },
  dayAdd(id){ txForm(null, {type:id, date:ui.calDay}); },
  txTab(id){ $('#modal').onTab(id); },
  details:showDetails,
  editTx(id){ const x = findTx(id); if (x) txForm(x); },
  delTx(id){
    const x = findTx(id); if (!x) return;
    if (x.goal && goalSaved(x.goal, S.tx.filter(o => o.id !== id)) < 0) return toast(t('eGoalFunds'), 'bad');
    ask(`${esc(txTitle(x))} — ${money(x.amount)}<br>${t('delAsk')}`, () => { closeModal(); commit(() => { S.tx = S.tx.filter(o => o.id !== id); }, t('deleted')); });
  },
  more(){ ui.limit += 100; render(); },
  clearFilters(){ Object.assign(ui.filter, {q:'', type:'all', cat:'all', account:'all', from:'', to:'', sort:'newest'}); render(); },
  delCat(id){
    if (S.tx.some(x => x.cat === id) || Object.values(S.budgets).some(b => id in b.cats)) return toast(t('eCatUsed'), 'bad');
    ask(t('delAsk'), () => commit(() => { for (const k of ['income','expense']) S.cats[k] = S.cats[k].filter(c => c.id !== id); ui.filter.cat = 'all'; }, t('deleted')));
  },
  budgetForm(id){
    const m = ui.budgetMonth, b = S.budgets[m] || {total:0, cats:{}};
    const items = [['total', t('monthlyBudget')], ...catList('expense').map(c => [c.id, `${c.icon} ${c.name}`])];
    const current = k => (k === 'total' ? b.total : b.cats[k]) || '';
    formModal(`${t('setBudget')} · ${fmtMonth(m)}`, select('key', t('category'), items, id || 'total') + amountInput(current(id || 'total')) + `<p class="muted">${t('budgetHint')}</p>`, data => {
      const v = data.amount.trim() === '' ? 0 : readAmount(data.amount);
      if (!(v >= 0)) return t('eAmount');
      commit(() => {
        const nb = S.budgets[m] ||= {total:0, cats:{}};
        if (data.key === 'total') nb.total = v; else if (v) nb.cats[data.key] = v; else delete nb.cats[data.key];
      }, t('done'));
    });
    $('#modal select').onchange = e => $('#modal [name=amount]').value = current(e.target.value);
  },
  delBudget(id){ ask(t('delAsk'), () => commit(() => { const b = S.budgets[ui.budgetMonth]; if (id === 'total') b.total = 0; else delete b.cats[id]; }, t('deleted'))); },
  copyBudget(){
    const d = parseDate(ui.budgetMonth + '-01'), prev = iso(new Date(d.getFullYear(), d.getMonth()-1, 1)).slice(0,7), src = S.budgets[prev];
    if (!src || (!src.total && !Object.keys(src.cats).length)) return toast(t('noPrev'), 'warn');
    commit(() => { const cur = S.budgets[ui.budgetMonth] || {total:0, cats:{}}; S.budgets[ui.budgetMonth] = {total:cur.total || src.total, cats:{...src.cats, ...cur.cats}}; }, t('done'));
  },
  goalForm(id){
    const g = S.goals.find(x => x.id === id);
    formModal(t(g ? 'editGoal' : 'newGoal'), input('name', t('goalName'), g?.name, 'maxlength="60"') + amountInput(g?.target || '', t('target'), 'target') + input('deadline', t('deadline'), g?.deadline, 'type="date"'), data => {
      const target = readAmount(data.target), name = data.name.trim();
      if (!name) return t('eName');
      if (!(target > 0)) return t('eAmount');
      if (!isDate(data.deadline)) return t('eDate');
      commit(() => { const rec = {id:g?.id || uid(), name, target, deadline:data.deadline}; if (g) Object.assign(g, rec); else S.goals.push(rec); }, t('done'));
    });
  },
  delGoal(id){ ask(t('delGoalAsk'), () => commit(() => { S.goals = S.goals.filter(g => g.id !== id); S.tx = S.tx.filter(x => x.goal !== id); }, t('deleted'))); },
  saveMoney(id){ txForm(null, {type:'save', goal:id}); },
  takeMoney(id){ txForm(null, {type:'withdraw', goal:id}); },
  accountForm(id){
    const a = S.accounts.find(x => x.id === id);
    formModal(t(a ? 'editAccount' : 'newAccount'), input('name', t('accName'), a ? accName(a.id) : '', 'maxlength="40"') + amountInput(a ? a.opening : '', t('opening'), 'opening'), data => {
      const name = data.name.trim(), opening = data.opening.trim() === '' ? 0 : readAmount(data.opening);
      if (!name) return t('eName');
      if (Number.isNaN(opening)) return t('eAmount');
      if (S.accounts.some(o => o !== a && accName(o.id).toLowerCase() === name.toLowerCase())) return t('eDup');
      const stored = a && ACCOUNT_NAMES[a.kind]?.includes(name) ? '' : name;   // ডিফল্ট নাম হলে ভাষার সাথে বদলাবে
      commit(() => { if (a) Object.assign(a, {name:stored, opening}); else S.accounts.push({id:uid(), kind:'custom', name, opening}); }, t('done'));
    });
  },
  delAccount(id){
    if (S.accounts.length < 2) return toast(t('eLastAcc'), 'bad');
    if (S.tx.some(x => x.account === id || x.to === id)) return toast(t('eAccUsed'), 'bad');
    ask(`${esc(accName(id))}<br>${t('delAsk')}`, () => commit(() => { S.accounts = S.accounts.filter(a => a.id !== id); ui.filter.account = 'all'; }, t('deleted')));
  },
  period(id){ ui.period = id; render(); },
  shift(id){ shiftReport(+id); render(); },
  pdf(){ exportPDF().catch(e => { console.error(e); toast('PDF: ' + e.message, 'bad'); }); },
  excel:exportExcel,
  calShift(id){
    const d = parseDate(ui.calMonth + '-01');
    ui.calMonth = iso(new Date(d.getFullYear(), d.getMonth() + +id, 1)).slice(0,7);
    ui.calDay = ui.calMonth === todayStr().slice(0,7) ? todayStr() : ui.calMonth + '-01';
    render();
  },
  pickDay(id){ ui.calDay = id; render(); },
  key:pressKey,
  useCalc(){
    let v; try { v = round(calculate(ui.calc)); } catch { v = 0; }
    if (!(v > 0)) return toast(t('eAmount'), 'bad');
    txForm(null, {type:'expense', amount:String(v)});
  },
  toggleTheme(){ commit(() => { S.settings.theme = S.settings.theme === 'dark' ? 'light' : 'dark'; }); },
  toggleLang(){ commit(() => { S.settings.lang = S.settings.lang === 'bn' ? 'en' : 'bn'; }); },
  setTheme(id){ commit(() => { S.settings.theme = id; }); },
  setLang(id){ commit(() => { S.settings.lang = id; }); },
  showAlerts(){ openModal('🔔 ' + t('notifications'), `<div class="fields" style="display:flex;flex-direction:column;gap:8px">${alertBox(alerts()) || `<p class="empty">${t('noAlerts')}</p>`}</div><div class="actions"><a class="btn" href="#budget" data-act="closeModal">${t('budget')}</a>${btn('closeModal', t('close'), 'primary')}</div>`); },
  async askNotify(){
    let p = 'denied';
    try { p = await Notification.requestPermission(); } catch {}
    if (p !== 'granted') toast(t('notifyNo'), 'warn');
    render();
  },
  pinForm(){
    const has = !!S.settings.pin;
    formModal(t(has ? 'changePin' : 'setPin'), (has ? pinField('cur', t('curPin')) : '') + pinField('pin', t('newPin')) + pinField('again', t('againPin')), data => {
      if (has && !checkPin(data.cur)) return t('wrongPin');
      const pin = toAscii(data.pin);
      if (!/^\d{4,6}$/.test(pin)) return t('ePin');
      if (pin !== toAscii(data.again)) return t('ePinMatch');
      const salt = uid();
      commit(() => { S.settings.pin = {salt, hash:hashPin(pin, salt)}; }, t('done'));
    });
  },
  removePin(){ formModal(t('removePin'), pinField('cur', t('curPin')), data => { if (!checkPin(data.cur)) return t('wrongPin'); commit(() => { S.settings.pin = null; }, t('done')); }, t('confirm')); },
  lockNow:lock,
  forgot(){ ask(`${t('forgotText')}<br><br>${t('resetAsk')}`, resetAll, {word:'RESET', label:t('reset')}); },
  backup, restore(){ $('#restoreFile').click(); },
  csv(_, el){
    const list = el.dataset.filtered ? filtered() : [...S.tx].sort(byDate(1));
    download(`hisab-transactions-${todayStr()}.csv`, toCSV([txHead(), ...txRows(list)]), 'text/csv;charset=utf-8');
  },
  reset(){ ask(t('resetAsk'), resetAll, {word:'RESET', label:t('reset')}); }
};

/* ---------- ইভেন্ট ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) ACTIONS[el.dataset.act]?.(el.dataset.id, el);
});
document.addEventListener('input', e => {
  const key = e.target.dataset.filter;
  if (key) { ui.filter[key] = e.target.value; ui.limit = 50; $('#results').innerHTML = historyResults(); }
  if (e.target.id === 'expr') { ui.calc = e.target.value; $('#calcOut').textContent = calcPreview(); }
});
document.addEventListener('change', e => {
  const key = e.target.dataset.set;
  if (key && e.target.value) { ui[key] = e.target.value; render(); }
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'expr' && e.key === 'Enter') pressKey('=');
  if (e.key === 'Escape') document.body.classList.remove('menu');
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'catForm') return;
  e.preventDefault();
  const type = e.target.dataset.type, name = e.target.elements.name.value.trim();
  if (!name) return toast(t('eName'), 'bad');
  if (catList(type).some(c => c.name.toLowerCase() === name.toLowerCase())) return toast(t('eDup'), 'bad');
  commit(() => S.cats[type].push({id:'c_' + uid(), name}), t('done'));
});
document.addEventListener('pointermove', e => {
  const tip = $('#tip'), el = e.target.closest?.('[data-tip]');
  tip.hidden = !el;
  if (!el) return;
  tip.textContent = el.dataset.tip;
  tip.style.left = Math.max(4, Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = Math.max(4, e.clientY - 38) + 'px';
});
document.addEventListener('pointerdown', e => { const el = e.target.closest?.('[data-tip]'); if (el) el.dispatchEvent(new PointerEvent('pointermove', {bubbles:true, clientX:e.clientX, clientY:e.clientY})); });
$('#restoreFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreFrom(f); });
addEventListener('hashchange', route);
/* অন্য ট্যাবে পরিবর্তন হলে এখানেও হালনাগাদ */
addEventListener('storage', e => { if (e.key === KEY || e.key === null) { S = loadState(); closeModal(); $('#confirm').close(); render(); } });
/* ২ মিনিটের বেশি আড়ালে থাকলে আবার লক */
let hiddenAt = 0, shownDay = todayStr();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 120000) lock();
  else if (shownDay !== todayStr()) { shownDay = todayStr(); render(); }   // নতুন দিন শুরু হলে
});

initPWA();
route();
lock();
if (loadFailed) toast(t('eCorrupt'), 'bad');
