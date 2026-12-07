const TOKEN_KEY = 'jishu.token';
const dialog = document.querySelector('#logout-dialog');
const logout = document.querySelector('#logout');
const notice = document.querySelector('#page-notice');

function showNotice(text) {
  if (!notice) return;
  notice.textContent = text;
  notice.hidden = false;
}

if (new URLSearchParams(location.search).get('reason') === 'forbidden') {
  showNotice('当前身份无法访问该页面，已返回你的首页。');
}

if (logout && dialog) {
  logout.addEventListener('click', () => dialog.showModal());
  dialog.querySelector('form').addEventListener('submit', async (event) => {
    if (event.submitter?.value !== 'confirm') return;
    event.preventDefault();
    dialog.close();

    const token = localStorage.getItem(TOKEN_KEY);
    logout.disabled = true;
    try {
      const response = await fetch('/api/logout', {
        method: 'POST',
        headers: token ? { Authorization: 'Bearer ' + token } : {}
      });
      const result = await response.json();
      if (!(response.ok && result.code === 200) && response.status !== 401) {
        showNotice(result.message || '退出失败，请重试。');
        return;
      }
      localStorage.removeItem(TOKEN_KEY);
      location.replace('/login');
    } catch (error) {
      showNotice('暂时无法退出，请检查网络后重试。');
    } finally {
      logout.disabled = false;
    }
  });
}

window.addEventListener('storage', (event) => {
  if (event.key === TOKEN_KEY || event.key === null) location.reload();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});

function setupGpaSimulation(selectedSemester, gpaFormat) {
  const toggle = document.querySelector('#overview-simulation-toggle');
  const panel = document.querySelector('#overview-simulation');
  const form = document.querySelector('#overview-simulation-form');
  const creditInput = document.querySelector('#overview-simulation-credit');
  const scoreInput = document.querySelector('#overview-simulation-score');
  const creditError = document.querySelector('#overview-simulation-credit-error');
  const scoreError = document.querySelector('#overview-simulation-score-error');
  const submit = document.querySelector('#overview-simulation-submit');
  const status = document.querySelector('#overview-simulation-status');
  const retry = document.querySelector('#overview-simulation-retry');
  const result = document.querySelector('#overview-simulation-result');
  let baseline;
  let loadController;

  async function loadBaseline() {
    const controller = new AbortController();
    loadController = controller;
    baseline = null;
    submit.disabled = true;
    retry.hidden = true;
    showText(status, '正在读取本学期已发布成绩…');
    const semester = selectedSemester ?? document.querySelector('#overview-semester').textContent.trim();
    const query = new URLSearchParams({ semester });
    try {
      const data = await scoreRequest('/api/scores?' + query, { signal: controller.signal });
      if (controller.signal.aborted) return;

      const published = data.list.filter(item => item.status === 'published');
      let credits = 0n;
      let points = 0n;
      // MySQL 成绩关联的课程学分精确到十分位，API-02 单科绩点精确到百分位。
      for (const item of published) {
        const credit = BigInt(Math.round(item.credit * 10));
        credits += credit;
        points += credit * BigInt(Math.round(item.gpaPoint * 100));
      }
      baseline = { credits, points };
      const count = published.length;
      showText(status, data.semester + ' 学期 · ' + (count ? count + ' 门已发布成绩' : '暂无已发布成绩'));
      submit.disabled = false;
    } catch {
      if (controller.signal.aborted) return;
      showText(status, '已发布成绩读取失败，请重试。');
      retry.hidden = false;
    }
  }

  function togglePanel() {
    if (panel.hidden) {
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      loadBaseline();
    } else {
      loadController?.abort();
      form.reset();
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    }
  }

  function showFieldError(input, error, message) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    showText(error, message);
  }

  function decimalParts(value) {
    const [mantissa, exponent = '0'] = String(value).split('e');
    const [whole, fraction = ''] = mantissa.split('.');
    const scale = fraction.length - Number(exponent);
    const integer = BigInt(whole + fraction);
    return scale < 0 ? [integer * 10n ** BigInt(-scale), 1n] : [integer, 10n ** BigInt(scale)];
  }

  function roundHalfUp(total, weight) {
    return (2n * total + weight) / (2n * weight);
  }

  function simulatedGpa(score) {
    if (score < 60) return 0n;
    if (score >= 90) return 400n;
    const [points, scale] = decimalParts(score);
    return roundHalfUp((points - 50n * scale) * 10n, scale);
  }

  function calculate(event) {
    event.preventDefault();
    if (!baseline) return;

    const credit = creditInput.valueAsNumber;
    const score = scoreInput.valueAsNumber;
    const validCredit = Number.isFinite(credit) && credit > 0;
    const validScore = Number.isFinite(score) && score >= 0 && score <= 100;
    showFieldError(creditInput, creditError, validCredit ? '' : '请输入大于 0 的课程学分。');
    showFieldError(scoreInput, scoreError, validScore ? '' : '请输入 0–100 之间的预计成绩。');
    if (!validCredit || !validScore) {
      result.hidden = true;
      (validCredit ? scoreInput : creditInput).focus();
      return;
    }

    const [creditValue, scale] = decimalParts(credit);
    const extraCredit = creditValue * 10n;
    const projected = roundHalfUp(baseline.points * scale + simulatedGpa(score) * extraCredit,
      baseline.credits * scale + extraCredit);
    const current = baseline.credits === 0n ? null : roundHalfUp(baseline.points, baseline.credits);
    const change = current === null ? null : projected - current;
    document.querySelector('#overview-simulation-current').textContent =
      current === null ? '暂无' : gpaFormat.format(Number(current) / 100);
    document.querySelector('#overview-simulation-expected').textContent = gpaFormat.format(Number(projected) / 100);
    document.querySelector('#overview-simulation-delta').textContent =
      change === null ? '—' : (change > 0n ? '+' : '') + gpaFormat.format(Number(change) / 100);
    document.querySelector('#overview-simulation-note').hidden = current !== null;
    result.hidden = false;
  }

  for (const [input, error] of [[creditInput, creditError], [scoreInput, scoreError]]) {
    input.addEventListener('input', () => {
      showFieldError(input, error, '');
      result.hidden = true;
    });
  }
  form.addEventListener('reset', () => {
    showFieldError(creditInput, creditError, '');
    showFieldError(scoreInput, scoreError, '');
    result.hidden = true;
  });
  form.addEventListener('submit', calculate);
  toggle.addEventListener('click', togglePanel);
  document.querySelector('#overview-simulation-cancel').addEventListener('click', togglePanel);
  retry.addEventListener('click', loadBaseline);
}

const overview = document.querySelector('#student-overview');

if (overview) {
  const status = document.querySelector('#overview-status');
  const retry = document.querySelector('#overview-retry');
  const list = document.querySelector('#overview-list');
  const publication = document.querySelector('#overview-publication');
  const publicationBar = document.querySelector('#overview-publication-bar');
  const scoreTemplate = document.querySelector('#overview-score-template');
  const warningText = document.querySelector('#overview-warning-text');
  const selectedSemester = new URLSearchParams(location.search).get('semester');
  const trendContent = document.querySelector('#overview-trend-content');
  const trendChart = document.querySelector('#overview-trend-chart');
  const trendStatus = document.querySelector('#overview-trend-status');
  const trendRetry = document.querySelector('#overview-trend-retry');
  const trendContext = document.querySelector('#overview-trend-context');
  const trendFallback = document.querySelector('#overview-trend-fallback');
  const gpaFormat = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function scoreLink(item, semester) {
    const link = scoreTemplate.content.firstElementChild.cloneNode(true);
    const query = new URLSearchParams({ semester, courseId: item.courseId, detailSemester: semester });
    link.href = '/student/scores?' + query + '#grade-detail';
    link.dataset.courseId = item.courseId;
    link.querySelector('.overview-score-icon').textContent = [...item.courseName].slice(0, 2).join('');
    link.querySelector('.overview-score-name').textContent = item.courseName;
    link.querySelector('.overview-score-info').textContent = ' · ' + item.teacherName + ' · ' + textNumber(item.credit) + ' 学分';
    const time = link.querySelector('time');
    time.dateTime = item.publishedAt.replace(' ', 'T');
    time.textContent = item.publishedAt.slice(5, 16);
    link.querySelector('.overview-score-value').textContent = textNumber(item.score);
    const grade = link.querySelector('.overview-grade');
    grade.textContent = item.grade;
    grade.classList.toggle('overview-grade-failed', item.grade === '不及格');
    return link;
  }

  function showPublicationProgress({ courseCount, publishedCount, pendingCount }) {
    let state = '部分发布';
    let note = '均分和绩点仅按已发布成绩计算。';
    if (courseCount === 0) {
      state = '暂无选课';
      note = '本学期没有选课，暂时无法计算均分和绩点。';
    } else if (publishedCount === 0) {
      state = '尚未发布';
      note = '成绩发布后才会显示均分和绩点。';
    } else if (pendingCount === 0) {
      state = '全部发布';
      note = '本学期所选课程的成绩已全部发布。';
    }

    document.querySelector('#overview-publication-ratio').textContent = publishedCount + '/' + courseCount;
    document.querySelector('#overview-pending-count').textContent = pendingCount;
    document.querySelector('#overview-publication-state').textContent = state;
    document.querySelector('#overview-publication-note').textContent = note;
    publicationBar.max = Math.max(1, courseCount);
    publicationBar.value = publishedCount;
    publicationBar.hidden = courseCount === 0;
    publication.hidden = false;
  }

  function showOverview(data) {
    document.querySelector('#overview-semester').textContent = data.semester;
    document.querySelector('#overview-course-count').textContent = textNumber(data.courseCount);
    document.querySelector('#overview-average').textContent = textNumber(data.weightedAvgScore);
    document.querySelector('#overview-gpa').textContent = textNumber(data.gpa);
    showPublicationProgress(data);

    const query = '?' + new URLSearchParams({ semester: data.semester });
    document.querySelectorAll('[data-scores-link]').forEach(link => { link.href = '/student/scores' + query; });
    document.querySelectorAll('[data-warning-link]').forEach(link => { link.href = '/student/warning' + query; });
    list.replaceChildren(...data.latestScores.map(item => scoreLink(item, data.semester)));
    showText(status, data.latestScores.length ? '' : '本学期暂无已发布成绩。');

    const { riskCount, creditPercent } = data.reminder;
    let risk = '本学期暂无高风险课程';
    if (data.publishedCount === 0) {
      risk = '尚无已发布成绩，暂不能判断风险';
    } else if (riskCount) {
      risk = '本学期有 ' + riskCount + ' 门已发布成绩不及格';
    }
    const credit = creditPercent == null ? '暂无培养方案' : '学分进度 ' + textNumber(creditPercent) + '%';
    warningText.textContent = risk + ' · ' + credit;
    document.querySelector('#overview-alert-dot').hidden = !riskCount;
  }

  async function loadOverview() {
    retry.hidden = true;
    showText(status, '正在加载学期概览…');
    warningText.textContent = '正在加载学业提醒…';
    const query = selectedSemester == null ? '' : '?' + new URLSearchParams({ semester: selectedSemester });
    try {
      showOverview(await scoreRequest('/api/student/overview' + query));
    } catch (error) {
      showText(status, '学期概览加载失败。' + error.message);
      warningText.textContent = '学业提醒暂不可用。';
      retry.hidden = false;
    }
  }

  function drawGpaTrend(points) {
    const terms = points.map(point => point.semester);
    const values = points.map(point => point.gpa);
    const description = points.map(point => point.semester + ' 学期 ' + gpaFormat.format(point.gpa)).join('，');

    try {
      trendChart.hidden = false;
      trendChart.setAttribute('aria-label', description);
      const chart = window.echarts.getInstanceByDom(trendChart) || window.echarts.init(trendChart);
      chart.setOption({
        animation: false,
        textStyle: { fontFamily: getComputedStyle(document.body).fontFamily },
        grid: { left: 0, right: 0, top: 17, bottom: 23 },
        xAxis: {
          type: 'category', data: terms, axisLabel: { interval: 0, margin: 5, color: '#59667e', fontSize: 11 },
          axisLine: { show: false }, axisTick: { show: false }
        },
        yAxis: { type: 'value', min: 0, max: 4, show: false },
        series: [{
          type: 'line', data: values, silent: true, symbol: 'circle', symbolSize: 7,
          lineStyle: { width: 2, color: '#315cde' }, itemStyle: { color: '#315cde' },
          label: { show: true, position: 'top', color: '#315cde', fontSize: 11,
            formatter: point => gpaFormat.format(point.value) }
        }]
      });
    } catch {
      trendChart.hidden = true;
      showText(trendFallback, description);
    }
  }

  function showGpaTrend({ currentSemester, gpaTrend }) {
    const cutoff = selectedSemester ?? currentSemester;
    const points = gpaTrend.filter(point => point.semester <= cutoff && Number.isFinite(point.gpa)).slice(-2);
    const latest = points.at(-1);
    if (!latest) {
      showText(trendStatus, '截至 ' + cutoff + ' 学期暂无已发布成绩。');
      return;
    }

    const previous = points.at(-2);
    const delta = previous ? Math.round((latest.gpa - previous.gpa) * 100) / 100 : 0;
    document.querySelector('#overview-trend-semester').textContent = latest.semester + ' 学期';
    document.querySelector('#overview-trend-gpa').textContent = gpaFormat.format(latest.gpa);
    showText(document.querySelector('#overview-trend-change'),
      previous ? '较 ' + previous.semester + ' ' + (delta > 0 ? '+' : '') + gpaFormat.format(delta) : '');
    showText(trendContext, latest.semester === cutoff ? '' : cutoff + ' 学期暂无已发布成绩，显示历史 GPA。');
    showText(trendStatus, '');
    trendContent.hidden = false;
    if (previous) drawGpaTrend(points);
  }

  async function loadGpaTrend() {
    trendRetry.hidden = true;
    trendContent.hidden = true;
    trendChart.hidden = true;
    showText(trendFallback, '');
    showText(trendContext, '');
    showText(trendStatus, '正在加载 GPA 趋势…');
    try {
      showGpaTrend(await scoreRequest('/api/scores/statistics?dimension=semester'));
    } catch {
      showText(trendStatus, 'GPA 趋势加载失败，请重试。');
      trendRetry.hidden = false;
    }
  }

  new ResizeObserver(() => {
    if (!trendChart.hidden) window.echarts?.getInstanceByDom(trendChart)?.resize();
  }).observe(trendChart);
  trendRetry.addEventListener('click', loadGpaTrend);
  setupGpaSimulation(selectedSemester, gpaFormat);

  retry.addEventListener('click', loadOverview);
  loadOverview();
  loadGpaTrend();
}

const workbench = document.querySelector('#teacher-workbench');

if (workbench) {
  const status = document.querySelector('#workbench-status');
  const retry = document.querySelector('#workbench-retry');
  const todos = document.querySelector('#workbench-todo-list');
  const courses = document.querySelector('#workbench-course-list');
  const courseEmpty = document.querySelector('#workbench-courses-empty');
  const publishCount = document.querySelector('#workbench-publish-count');
  const todoTemplate = document.querySelector('#workbench-todo-template');
  const courseTemplate = document.querySelector('#workbench-course-template');
  const requestedSemester = new URLSearchParams(location.search).get('semester');

  function entryLink(params) {
    return '/teacher/score-entry?' + new URLSearchParams(params);
  }

  function todoRow(todo) {
    const row = todoTemplate.content.firstElementChild.cloneNode(true);
    const toPublish = todo.type === 'publish';
    row.dataset.courseId = todo.courseId;
    row.dataset.type = todo.type;
    row.querySelector('h3').textContent = toPublish ? '待发布成绩' : todo.courseName;
    row.querySelector('p').textContent = toPublish ? todo.courseName + ' · ' + todo.count + ' 条成绩待发布'
      : '还有 ' + todo.count + ' 人未录入（' + (todo.enrolledCount - todo.count) + '/' + todo.enrolledCount + '）';
    if (toPublish) {
      const icon = row.querySelector('.workbench-icon');
      icon.classList.replace('overview-mint', 'overview-amber');
    } else {
      const progress = row.querySelector('progress');
      progress.max = todo.enrolledCount;
      progress.value = todo.enrolledCount - todo.count;
      progress.hidden = false;
    }
    const link = row.querySelector('a');
    link.href = entryLink({ semester: todo.semester, courseId: todo.courseId, todo: todo.type });
    link.textContent = toPublish ? '查看录入' : '去录入';
    return row;
  }

  function courseRow(course, semester) {
    const row = courseTemplate.content.firstElementChild.cloneNode(true);
    row.href = entryLink({ semester, courseId: course.courseId });
    row.dataset.courseId = course.courseId;
    row.querySelector('h3').textContent = course.courseName;
    row.querySelector('p').textContent = (course.classes.length ? course.classes.join(' / ') + ' · ' : '') + course.enrolledCount + ' 人';
    const badge = row.querySelector('.workbench-course-status');
    badge.textContent = course.pendingInputCount ? course.pendingInputCount + ' 人未录'
      : course.pendingPublishCount ? course.pendingPublishCount + ' 条待发布'
      : course.enrolledCount ? '已录完' : '暂无选课';
    return row;
  }

  function showWorkbench(data) {
    document.querySelector('#workbench-semester').textContent = data.semester;
    document.querySelector('#workbench-course-count').textContent = data.courseCount;
    document.querySelector('#workbench-class-count').textContent = data.classCount;
    document.querySelector('#workbench-input-count').textContent = data.pendingInputCount;
    document.querySelector('#workbench-todo-count').textContent = '共 ' + data.todos.length + ' 项';
    document.querySelector('#workbench-course-caption').textContent = '共 ' + data.courseCount + ' 门';
    publishCount.textContent = data.pendingPublishCount ? '有 ' + data.pendingPublishCount + ' 条成绩待发布' : '暂无待发布成绩';
    document.querySelector('#workbench-alert-dot').hidden = !data.todos.length;
    for (const link of document.querySelectorAll('#dashboard-primary-action, [data-workbench-entry]')) {
      link.href = entryLink({ semester: data.semester });
    }
    todos.replaceChildren(...data.todos.map(todoRow));
    courses.replaceChildren(...data.courses.map(course => courseRow(course, data.semester)));
    showText(status, data.todos.length ? '' : '本学期暂无待办。');
    showText(courseEmpty, data.courses.length ? '' : '本学期暂无授课。');
  }

  async function loadWorkbench() {
    retry.hidden = true;
    showText(status, '正在加载工作台…');
    publishCount.textContent = '正在加载待发布成绩…';
    const query = requestedSemester == null ? '' : '?' + new URLSearchParams({ semester: requestedSemester });
    try {
      showWorkbench(await scoreRequest('/api/teacher/workbench' + query));
    } catch (error) {
      showText(status, '工作台加载失败。' + error.message);
      publishCount.textContent = '待发布成绩暂不可用';
      retry.hidden = false;
    }
  }

  retry.addEventListener('click', loadWorkbench);
  loadWorkbench();
}
