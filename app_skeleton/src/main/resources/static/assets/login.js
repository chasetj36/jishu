const TOKEN_KEY = 'jishu.token';
const REMEMBER_KEY = 'jishu.rememberedAccount';
const form = document.querySelector('#login-form');
const account = form.elements.account;
const password = form.elements.password;
const remember = form.elements.remember;
const submit = form.querySelector('button[type="submit"]');
const toast = document.querySelector('#login-toast');
let toastTimer;

const reason = new URLSearchParams(location.search).get('reason');
if (reason === 'required') {
  localStorage.removeItem(TOKEN_KEY);
  const notice = document.querySelector('#session-message');
  notice.textContent = '请先登录后访问该页面。';
  notice.hidden = false;
}
account.value = localStorage.getItem(REMEMBER_KEY) || '';
remember.checked = Boolean(account.value);
remember.addEventListener('change', () => {
  if (!remember.checked) localStorage.removeItem(REMEMBER_KEY);
});

document.querySelector('#password-toggle').addEventListener('click', (event) => {
  const showing = password.type === 'password';
  password.type = showing ? 'text' : 'password';
  event.currentTarget.setAttribute('aria-pressed', String(showing));
});

function message(id, text) {
  const target = document.getElementById(id);
  if (!target) return;
  target.textContent = text;
  target.hidden = !text;
}

function showLoginError(text) {
  message('login-error', text);
  message('login-toast', text);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
}

form.addEventListener('input', (event) => {
  message(event.target.name + '-error', '');
  if (event.target === account || event.target === password) {
    event.target.removeAttribute('aria-invalid');
  }
  message('login-error', '');
  toast.hidden = true;
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  message('login-error', '');
  toast.hidden = true;

  const accountValue = account.value.trim();
  const passwordValue = password.value;
  const role = form.elements.role.value;
  const roleError = ['student', 'teacher'].includes(role) ? '' : '请选择登录身份。';
  const accountError = !accountValue ? '请输入学号或工号。'
    : /^[A-Za-z0-9]{1,32}$/.test(accountValue) ? '' : '账号应为 1 至 32 位字母或数字。';
  const passwordError = !passwordValue.trim() ? '请输入密码。'
    : passwordValue.length > 128 ? '密码最多 128 个字符。' : '';

  message('role-error', roleError);
  message('account-error', accountError);
  message('password-error', passwordError);
  account.setAttribute('aria-invalid', Boolean(accountError));
  password.setAttribute('aria-invalid', Boolean(passwordError));
  if (roleError || accountError || passwordError) {
    (roleError ? document.querySelector('#student') : accountError ? account : password).focus();
    return;
  }

  submit.disabled = true;
  submit.textContent = '登录中…';
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: accountValue, password: passwordValue, role, remember: remember.checked })
    });
    const result = await response.json();
    if (!response.ok || result.code !== 200) {
      showLoginError(result.message || '登录失败，请重试。');
      return;
    }

    localStorage.setItem(TOKEN_KEY, result.data.token);
    if (remember.checked) localStorage.setItem(REMEMBER_KEY, accountValue);
    else localStorage.removeItem(REMEMBER_KEY);
    password.value = '';
    location.replace(result.data.role === 'student' ? '/student' : '/teacher');
  } catch (error) {
    showLoginError('暂时无法完成登录，请检查网络后重试。');
  } finally {
    submit.disabled = false;
    submit.textContent = '登录';
  }
});
