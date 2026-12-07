const scoreStatusLabel = { unpublished: '未录入', auditing: '审核中', published: '已发布' };
const numberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const textNumber = value => value == null ? '—' : numberFormat.format(value);

function showText(node, value) {
  node.textContent = value;
  node.hidden = !value;
}

async function scoreRequest(url, options = {}) {
  const token = localStorage.getItem('jishu.token');
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) {
    localStorage.removeItem('jishu.token');
    location.replace('/login?reason=required');
    throw new Error('会话已失效，请重新登录。');
  }
  const reply = await response.json();
  if (!response.ok || reply.code !== 200) throw new Error(reply.message || '请求失败，请重试。');
  return reply.data;
}

function replaceOptions(select, rows, label, value, empty) {
  select.replaceChildren(...rows.map(row => new Option(label(row), value(row))));
  if (!rows.length) select.add(new Option(empty, ''));
  select.disabled = !rows.length;
}
