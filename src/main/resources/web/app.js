const $ = selector => document.querySelector(selector);
// 用户输入放进 HTML 前必须转义，防止脚本注入
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const ui = { queue: 'mine', module: '', keyword: '', caseId: null, logType: 'all', replyType: 'public' };
const closed = c => c.state === '已关闭';
const find = id => cases.find(c => c.id === id);

// ---------- SLA ----------
function sla(c) {
  if (closed(c)) return { cls: 'ok', text: '已结束', ratio: 0 };
  const total = MODULES[c.module].slaHours * 3600000;
  const used = Date.now() - c.created;
  const s = Math.floor(Math.abs(total - used) / 1000);
  const clock = [s / 3600, s / 60 % 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
  const ratio = used / total;
  return { ratio, cls: ratio >= 1 ? 'bad' : ratio >= 0.8 ? 'warn' : 'ok', text: (ratio >= 1 ? '超时 ' : '剩余 ') + clock };
}
const slaTag = c => `<span class="tag ${sla(c).cls}" data-sla="${esc(c.id)}">${sla(c).text}</span>`;

// ---------- 左侧导航 ----------
const QUEUES = {
  mine: ['我的待办', c => c.owner === ME && !closed(c)],
  created: ['我创建的', c => c.creator === ME],
  unassigned: ['团队未分配', c => !c.owner && !closed(c)],
  sla: ['SLA 即将超时', c => sla(c).ratio >= 0.8],
  error: ['接口调用异常', c => !!c.apiError],
  all: ['全部案件', () => true],
};
function renderNav() {
  $('#nav').innerHTML = Object.entries(QUEUES).map(([key, [name, test]]) =>
    `<button data-queue="${key}" class="${ui.queue === key ? 'active' : ''}">${name}<span>${cases.filter(test).length}</span></button>`).join('');
}

// ---------- 工作台列表 ----------
function rows() {
  const list = cases.filter(QUEUES[ui.queue][1])
    .filter(c => !ui.module || c.module === ui.module)
    .filter(c => (c.id + c.title).toLowerCase().includes(ui.keyword.toLowerCase()))
    .sort((a, b) => (sla(b).ratio >= 1) - (sla(a).ratio >= 1) || b.created - a.created);
  return list.map(c => `<tr data-open="${esc(c.id)}">
      <td><button class="link">${esc(c.id)}</button></td>
      <td>${esc(c.title)} ${c.apiError ? '<span class="tag bad">接口异常</span>' : ''}</td>
      <td>${MODULES[c.module].name}</td><td><span class="tag">${c.state}</span></td>
      <td>${c.priority}</td><td>${esc(c.owner || '未分配')}</td><td>${slaTag(c)}</td></tr>`).join('')
    || '<tr><td colspan="7" class="empty">没有符合条件的案件</td></tr>';
}
function renderList() {
  $('#main').innerHTML = `
    <div class="toolbar"><h1>${QUEUES[ui.queue][0]}</h1>
      <input id="keyword" placeholder="搜索编号或标题" aria-label="搜索编号或标题" value="${esc(ui.keyword)}">
      <select id="moduleFilter" aria-label="按模块筛选"><option value="">全部模块</option>${moduleOptions(ui.module)}</select>
      <button class="primary" data-action="create">新建案件</button></div>
    <div class="card table-wrap"><table><thead><tr><th>案件编号</th><th>标题</th><th>模块</th><th>状态</th><th>优先级</th><th>责任人</th><th>SLA</th></tr></thead>
      <tbody id="rows">${rows()}</tbody></table></div>`;
}
const moduleOptions = selected => Object.entries(MODULES)
  .map(([key, m]) => `<option value="${key}" ${key === selected ? 'selected' : ''}>${m.name}</option>`).join('');

// ---------- 三栏详情 ----------
const visible = (field, values) => !field.showIf || values[field.showIf.key] === field.showIf.value;
const LOG_NAMES = { public: '公开回复', internal: '内部备注', system: '流转记录', api: '接口调用' };

// 当前状态下可执行的流转按钮
function transitions(c) {
  if (c.module === 'IT') return { '待主管审批': ['审批通过'], '库管备货': ['确认发放'], '已发放确认': ['关闭案件'] }[c.state] || [];
  if (c.state !== '金额分流审批') return [];
  const need = Number(c.fields.amount) >= 2000 ? ['客服主管', '财务专员'] : ['组长'];
  return need.filter(role => !c.approvals.includes(role)).map(role => role + '审批通过');
}

function renderDetail() {
  const c = find(ui.caseId), m = MODULES[c.module], step = m.states.indexOf(c.state);
  const logs = c.logs.filter(l => ui.logType === 'all' || l.type === ui.logType).slice().reverse();
  const similar = cases.filter(x => x.module === c.module && x !== c);
  $('#main').innerHTML = `
    <div class="toolbar"><button data-action="back">返回列表</button><h1>${esc(c.title)}</h1></div>
    <ol class="steps">${m.states.map((s, i) => `<li class="${i < step || closed(c) ? 'done' : i === step ? 'now' : ''}">${s}</li>`).join('')}</ol>
    <div class="columns">
      <section class="card">
        <h2>属性与状态</h2>
        <dl>
          <dt>案件编号</dt><dd>${esc(c.id)}</dd><dt>所属模块</dt><dd>${m.name}</dd>
          <dt>当前状态</dt><dd><span class="tag">${c.state}</span></dd><dt>优先级</dt><dd>${c.priority}</dd>
          <dt>责任人</dt><dd>${c.owner ? esc(c.owner) : '<button data-action="claim">认领</button>'}</dd>
          <dt>SLA</dt><dd>${slaTag(c)}</dd>
        </dl>
        <div class="stack">${transitions(c).map(t => `<button class="primary" data-transition="${t}">${t}</button>`).join('')}</div>
        <h2>表单信息</h2>
        <dl>${m.fields.filter(f => visible(f, c.fields)).map(f => `<dt>${f.label}</dt><dd>${f.key === 'costCenter' && !closed(c)
          ? `<input id="costCenter" aria-label="${f.label}" value="${esc(c.fields.costCenter)}" placeholder="填写后按回车">`
          : esc(c.fields[f.key] || '未填写')}</dd>`).join('')}</dl>
      </section>

      <section class="card">
        <h2>沟通与审计时间轴</h2>
        <form id="replyForm">
          <div class="tabs">${['public', 'internal'].map(t => `<button type="button" data-reply="${t}" class="${ui.replyType === t ? 'active' : ''}">${LOG_NAMES[t]}</button>`).join('')}</div>
          <textarea name="text" required rows="3" class="${ui.replyType}" aria-label="回复内容" placeholder="${ui.replyType === 'public' ? '提交人可以看到这条回复' : '仅内部处理人可见，可输入 @同事'}"></textarea>
          <button class="primary">发送</button>
        </form>
        <div class="tabs">${[['all', '全部'], ...Object.entries(LOG_NAMES)].map(([t, n]) => `<button data-log="${t}" class="${ui.logType === t ? 'active' : ''}">${n}</button>`).join('')}</div>
        <ul class="timeline">${logs.map(l => `<li class="${l.type}"><div><b>${esc(l.author)}</b> <span class="tag">${LOG_NAMES[l.type]}</span>
          <time>${new Date(l.time).toLocaleString('zh-CN')}</time></div><p>${esc(l.text)}</p></li>`).join('') || '<li class="empty">暂无记录</li>'}</ul>
      </section>

      <section class="card">
        ${c.apiError ? `<div class="alert"><b>接口调用异常</b><p>${esc(c.apiError)}</p>
          <button class="primary" data-action="retry">手动重试</button><button data-action="manual">人工线下处理确认</button></div>` : ''}
        <h2>快捷动作</h2>
        <div class="stack">${m.apis.map((a, i) => `<button data-api="${i}">${a.name}</button>`).join('')}</div>
        <h2>同模块案件</h2>
        ${similar.map(x => `<button class="related" data-open="${esc(x.id)}">${esc(x.title)}<small>${esc(x.id)}，${x.state}</small></button>`).join('') || '<p class="empty">暂无</p>'}
      </section>
    </div>`;
}

// ---------- 业务动作（目前是前端模拟，接后端时把这里换成 fetch 请求） ----------
const addLog = (c, type, author, text) => c.logs.push({ time: Date.now(), type, author, text });
function moveTo(c, state, author = '系统') {
  c.state = state;
  addLog(c, 'system', author, `状态流转至“${state}”`);
}
function pay(c) {
  setTimeout(() => {
    addLog(c, 'api', '支付接口', '退款成功，流水号 PAY-' + Date.now());
    moveTo(c, '已关闭');
    refresh();
  }, 800);
}
function transition(c, name) {
  const states = MODULES[c.module].states;
  if (c.module === 'IT') {
    if (c.state === '待主管审批' && c.fields.device === '高配笔记本' && !c.fields.costCenter)
      return toast('申请高配笔记本时，必须先填写项目成本中心');
    moveTo(c, states[states.indexOf(c.state) + 1], ME);
    if (c.state === '已发放确认') addLog(c, 'api', '资产系统', '已生成员工领用单');
  } else {
    c.approvals.push(name.replace('审批通过', ''));
    addLog(c, 'system', name.replace('审批通过', ''), '审批通过');
    if (!transitions(c).length) { moveTo(c, '自动打款'); pay(c); }
  }
  refresh();
}

function refresh() {
  renderNav();
  // 异步结果返回时，保留正在输入的回复
  const draft = $('#replyForm textarea')?.value;
  ui.caseId ? renderDetail() : renderList();
  if (draft && $('#replyForm')) $('#replyForm textarea').value = draft;
}
function toast(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('#toast').classList.remove('show'), 3000);
}

// ---------- 新建案件：根据模块配置生成动态表单 ----------
function renderFields() {
  $('#dynamicFields').innerHTML = MODULES[$('#moduleSelect').value].fields.map(f => {
    const attrs = `name="${f.key}" ${f.required ? 'required' : ''}`;
    const input = f.type === 'select'
      ? `<select ${attrs}>${f.options.map(o => `<option>${o}</option>`).join('')}</select>`
      : `<input ${attrs} type="${f.type || 'text'}" ${f.type === 'number' ? 'min="0.01" step="0.01"' : ''} ${f.pattern ? `pattern="${f.pattern}" title="${f.hint}" placeholder="${f.hint}"` : ''}>`;
    return `<label data-field="${f.key}">${f.label}${input}</label>`;
  }).join('');
  updateVisibility();
}
function updateVisibility() {
  const form = $('#createForm');
  MODULES[$('#moduleSelect').value].fields.filter(f => f.showIf).forEach(f => {
    const show = form.elements[f.showIf.key].value === f.showIf.value;
    form.querySelector(`[data-field="${f.key}"]`).hidden = !show;
    form.elements[f.key].disabled = !show; // 隐藏字段不参与必填校验
  });
}
function createCase(form) {
  const data = Object.fromEntries(new FormData(form));
  const m = MODULES[data.module], d = new Date();
  const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const next = Math.max(0, ...cases.filter(c => c.module === data.module).map(c => Number(c.id.slice(-4)))) + 1;
  const fields = {};
  m.fields.forEach(f => { fields[f.key] = data[f.key] instanceof File ? data[f.key].name : data[f.key] || ''; });
  const c = { id: `${data.module}-${day}-${String(next).padStart(4, '0')}`, module: data.module, title: data.title, state: m.states[0],
    priority: data.priority, owner: ME, creator: ME, created: Date.now(), approvals: [], fields, logs: [] };
  addLog(c, 'system', '系统', '案件已创建');
  cases.push(c);
  ui.caseId = c.id;
  if (c.module === 'RF') setTimeout(() => {
    addLog(c, 'api', '订单接口', '核验通过：支付状态：已支付');
    moveTo(c, '金额分流审批');
    refresh();
  }, 800);
}

// ---------- 事件 ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-queue],[data-open],[data-action],[data-transition],[data-api],[data-log],[data-reply]');
  if (!el) return;
  const d = el.dataset, c = find(ui.caseId);
  if (d.queue) { ui.queue = d.queue; ui.caseId = null; }
  else if (d.open) { ui.caseId = d.open; ui.logType = 'all'; $('#replyForm')?.reset(); }
  else if (d.log) ui.logType = d.log;
  else if (d.reply) ui.replyType = d.reply;
  else if (d.transition) return transition(c, d.transition);
  else if (d.api) {
    const api = MODULES[c.module].apis[d.api];
    addLog(c, 'api', api.name, api.result);
    toast(api.result);
  }
  else if (d.action === 'create') { $('#createForm').reset(); renderFields(); return $('#createDialog').showModal(); }
  else if (d.action === 'back') ui.caseId = null;
  else if (d.action === 'claim') { c.owner = ME; addLog(c, 'system', ME, '认领了案件'); }
  else if (d.action === 'retry') { c.apiError = ''; addLog(c, 'api', ME, '手动重试支付接口'); pay(c); }
  else if (d.action === 'manual') { c.apiError = ''; addLog(c, 'system', ME, '已确认线下打款'); moveTo(c, '已关闭', ME); }
  refresh();
});
document.addEventListener('input', e => {
  if (e.target.id === 'keyword') { ui.keyword = e.target.value; $('#rows').innerHTML = rows(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'moduleFilter') { ui.module = e.target.value; $('#rows').innerHTML = rows(); }
  else if (e.target.id === 'moduleSelect') renderFields();
  else if (e.target.closest('#createForm')) updateVisibility();
  else if (e.target.id === 'costCenter') {
    const c = find(ui.caseId);
    c.fields.costCenter = e.target.value.trim();
    addLog(c, 'system', ME, `项目成本中心改为“${c.fields.costCenter}”`);
    toast('项目成本中心已保存');
  }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'createForm') { createCase(e.target); $('#createDialog').close(); }
  if (e.target.id === 'replyForm') {
    const text = e.target.elements.text.value.trim();
    if (!text) return;
    addLog(find(ui.caseId), ui.replyType, ME, text);
    e.target.reset();
  }
  refresh();
});
$('#cancelCreate').onclick = () => $('#createDialog').close();

setInterval(() => document.querySelectorAll('[data-sla]').forEach(el => {
  const s = sla(find(el.dataset.sla));
  el.textContent = s.text;
  el.className = 'tag ' + s.cls;
}), 1000);

$('#moduleSelect').innerHTML = moduleOptions('');
refresh();
