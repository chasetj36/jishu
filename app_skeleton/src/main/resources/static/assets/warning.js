const warningSemester = document.querySelector('#warning-semester');
const warningRefresh = document.querySelector('#warning-refresh');
const warningContent = document.querySelector('#warning-content');
const warningState = document.querySelector('#warning-state');
const warningTitle = document.querySelector('#warning-state-title');
const warningCopy = document.querySelector('#warning-state-copy');
const creditCanvas = document.querySelector('#credit-canvas');
const warningRisks = document.querySelector('#warning-risks');
const initialSemester = new URLSearchParams(location.search).get('semester') || '';
let ringPercent = null;

function showWarningState(title, detail = '') {
  warningContent.hidden = true;
  warningTitle.textContent = title;
  showText(warningCopy, detail);
  warningState.hidden = false;
}

function paintCreditRing() {
  const size = creditCanvas.getBoundingClientRect().width;
  if (!size) return;
  const context = creditCanvas.getContext('2d');
  if (!context) return;
  const pixels = Math.round(size * (window.devicePixelRatio || 1));
  if (creditCanvas.width !== pixels || creditCanvas.height !== pixels) {
    creditCanvas.width = pixels;
    creditCanvas.height = pixels;
  }
  const ratio = pixels / size;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, size, size);
  const center = size / 2;
  const stroke = Math.max(8, Math.round(size * 0.1));
  const radius = center - stroke / 2 - 2;
  const start = -Math.PI / 2;

  context.lineWidth = stroke;
  context.lineCap = 'round';
  context.strokeStyle = '#e0e8f8';
  context.beginPath();
  context.arc(center, center, radius, start, start + Math.PI * 2);
  context.stroke();

  if (ringPercent > 0) {
    context.strokeStyle = '#315cde';
    context.beginPath();
    context.arc(center, center, radius, start, start + Math.PI * 2 * (ringPercent / 100));
    context.stroke();
  }
}

function renderCredit(data) {
  const progress = data.creditProgress;
  ringPercent = data.dataComplete ? Math.max(0, Math.min(100, progress.percent)) : null;
  document.querySelector('#credit-semester').textContent = '截至 ' + data.semester + ' 学期';
  document.querySelector('#credit-earned').textContent = textNumber(progress.earned);
  document.querySelector('#credit-required').textContent = textNumber(progress.required);
  document.querySelector('#credit-percent').textContent = ringPercent == null ? '—' : textNumber(progress.percent) + '%';
  showText(document.querySelector('#credit-plan-note'), data.dataComplete
    ? '' : '暂无培养方案，应修学分和完成比例暂不可用。');
  paintCreditRing();
}

function warningNode(tag, className, value) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

function renderRisks(data) {
  document.querySelector('#warning-risk-count').textContent = '共 ' + data.riskCourses.length + ' 门';
  warningRisks.replaceChildren(...data.riskCourses.map(course => {
    const card = warningNode('article', 'warning-risk-card', '');
    card.dataset.courseId = course.courseId;
    const heading = warningNode('div', 'warning-risk-heading', '');
    heading.append(warningNode('h3', '', course.courseName),
      warningNode('span', 'warning-high-badge', '高风险'),
      warningNode('p', 'warning-risk-term', data.semester + ' 学期 · 低于及格线'));
    card.append(heading, warningNode('strong', 'warning-risk-score', textNumber(course.score) + ' 分'));
    return card;
  }));
  showText(document.querySelector('#warning-empty-risks'), data.riskCourses.length ? ''
    : data.publishedCourseCount ? '本学期已发布的课程均已及格。' : '本学期暂无已发布成绩。');

  document.querySelector('#warning-suggestion-list').replaceChildren(
    ...data.suggestions.map(text => warningNode('li', '', text)));
  document.querySelector('#warning-suggestions').hidden = !data.suggestions.length;
}

async function loadWarning(semester = '') {
  if (warningRefresh.disabled) return;
  warningRefresh.disabled = true;
  warningSemester.disabled = true;
  showWarningState('正在加载学业预警…');
  try {
    const query = semester ? '?' + new URLSearchParams({ semester }) : '';
    const data = await scoreRequest('/api/warning' + query);
    replaceOptions(warningSemester, data.availableSemesters, term => term, term => term, '暂无学期');
    warningSemester.value = data.semester;
    history.replaceState(null, '', '/student/warning?' + new URLSearchParams({ semester: data.semester }));
    warningState.hidden = true;
    warningContent.hidden = false;
    renderCredit(data);
    renderRisks(data);
  } catch (error) {
    showWarningState('学业预警未能加载', error.message + ' 请点击「刷新」重试。');
    warningSemester.disabled = !warningSemester.options.length;
  } finally {
    warningRefresh.disabled = false;
  }
}

new ResizeObserver(paintCreditRing).observe(creditCanvas);
window.addEventListener('resize', paintCreditRing);
warningRefresh.addEventListener('click', () => loadWarning(warningSemester.value));
warningSemester.addEventListener('change', () => loadWarning(warningSemester.value));
loadWarning(/^\d{4}-(0[1-9]|1[0-2])$/.test(initialSemester) ? initialSemester : '');
