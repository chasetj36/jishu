const gradeSemester = document.querySelector('#grade-semester');
const gradeSort = document.querySelector('#grade-sort');
const gradeOrder = document.querySelector('#grade-order');
const gradeRefresh = document.querySelector('#grade-refresh');
const gradeMessage = document.querySelector('#grade-message');
const gradeSummary = document.querySelector('#grade-summary');
const gradeList = document.querySelector('#grade-list');
const gradeDetail = document.querySelector('#grade-detail');
const gradeDetailBody = document.querySelector('#grade-detail-body');
const gradeDetailPlaceholder = document.querySelector('#grade-detail-placeholder');
const detailTitle = document.querySelector('#detail-course');
const detailStatus = document.querySelector('#grade-detail-status');
const wideGradeLayout = window.matchMedia('(min-width: 992px)');

const gradeSearch = document.querySelector('#grade-search');
const gradeStatuses = [...document.querySelectorAll('[data-grade-status]')];
const gradeWorkspace = document.querySelector('#grade-workspace');
const gradeEmpty = document.querySelector('#grade-empty');
const gradeClear = document.querySelector('#grade-clear');
const gradeFilters = {
  all: () => true,
  published: item => item.status === 'published',
  pending: item => item.status === 'unpublished' || item.status === 'auditing',
  failed: item => item.status === 'published' && Number.isFinite(item.score) && item.score < 60
};

const initial = new URLSearchParams(location.search);
let activeStatus = Object.hasOwn(gradeFilters, initial.get('status')) ? initial.get('status') : 'all';
let termGrades = null;
let selectedDetail = initial.get('courseId') && initial.get('detailSemester')
  ? { courseId: initial.get('courseId'), semester: initial.get('detailSemester') } : null;
let listRequest = 0;
let detailRequest = 0;
let ready = false;

function query(params) {
  return '/api/scores?' + new URLSearchParams(params);
}

function saveView() {
  const params = new URLSearchParams({
    semester: gradeSemester.value, sort: gradeSort.value, order: gradeOrder.value
  });
  const search = gradeSearch.value.trim();
  if (search) params.set('q', search);
  if (activeStatus !== 'all') params.set('status', activeStatus);
  if (selectedDetail) {
    params.set('courseId', selectedDetail.courseId);
    params.set('detailSemester', selectedDetail.semester);
  }
  const anchor = selectedDetail ? '#grade-detail' : '';
  history.replaceState(null, '', '/student/scores?' + params + anchor);
}

function itemNode(tag, className, value) {
  const item = document.createElement(tag);
  item.className = className;
  item.textContent = value;
  return item;
}

function drawSummary(data) {
  gradeSummary.hidden = false;
  document.querySelector('#grade-count').textContent = data.list.length;
  document.querySelector('#grade-average').textContent = textNumber(data.weightedAvgScore);
  document.querySelector('#grade-gpa').textContent = textNumber(data.gpa);

  for (const button of gradeStatuses) {
    const count = data.list.filter(gradeFilters[button.dataset.gradeStatus]).length;
    button.querySelector('.grade-status-count').textContent = count;
  }
  const isUnpublished = data.list.length > 0 && !data.list.some(gradeFilters.published);
  showText(document.querySelector('#grade-summary-note'),
    isUnpublished ? '所选范围暂无已发布成绩，均分和绩点将在成绩发布后显示。' : '');
}

function searchText(value) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function drawList() {
  const search = searchText(gradeSearch.value);
  const matches = termGrades.list.filter(item => gradeFilters[activeStatus](item) &&
    (searchText(item.courseName).includes(search) || searchText(item.teacherName).includes(search)));
  for (const button of gradeStatuses) {
    button.setAttribute('aria-pressed', String(button.dataset.gradeStatus === activeStatus));
  }

  if (selectedDetail && !matches.some(item => gradeFilters.published(item) && isSelectedCourse(item))) {
    clearDetail();
  }

  const cards = matches.map(item => {
    const row = itemNode('button', 'grade-row', '');
    row.type = 'button';
    row.dataset.courseId = item.courseId;
    row.dataset.semester = item.semester;
    row.dataset.failed = gradeFilters.failed(item);
    row.disabled = !gradeFilters.published(item);
    if (!row.disabled) row.setAttribute('aria-controls', 'grade-detail');
    markSelectedRow(row);
    const heading = itemNode('span', 'grade-heading', item.courseName);
    const metadata = itemNode('span', 'grade-meta',
      item.semester + ' · ' + item.teacherName + ' · ' + textNumber(item.credit) + ' 学分');
    const state = itemNode('span', 'score-status', scoreStatusLabel[item.status]);
    state.dataset.status = item.status;
    const labels = itemNode('span', 'grade-labels', '');
    labels.append(heading, metadata, state);
    row.append(labels);
    if (item.score !== null) {
      row.append(itemNode('strong', 'grade-score', textNumber(item.score) + ' 分'),
        itemNode('span', 'grade-meta', item.grade));
      row.addEventListener('click', () => openCourse(item));
    }
    return row;
  });
  gradeList.replaceChildren(...cards);
  document.querySelector('#grade-result-count').textContent = '显示 ' + matches.length + ' 门';

  const noMatches = matches.length === 0;
  const noEnrollments = termGrades.list.length === 0;
  gradeEmpty.hidden = !noMatches;
  gradeClear.hidden = !noMatches || noEnrollments;
  if (noMatches) {
    document.querySelector('#grade-empty-text').textContent =
      noEnrollments ? '所选范围暂无选课记录。' : '没有符合当前筛选条件的课程。';
  }
}

function applyQuickFilters() {
  if (!termGrades) return;
  drawList();
  saveView();
}

function isSelectedCourse(item) {
  return selectedDetail !== null && selectedDetail.courseId === item.courseId && selectedDetail.semester === item.semester;
}

function markSelectedRow(row) {
  if (isSelectedCourse(row.dataset)) row.setAttribute('aria-current', 'true');
  else row.removeAttribute('aria-current');
}

function clearDetail() {
  selectedDetail = null;
  ++detailRequest;
  gradeDetail.hidden = true;
  gradeDetailPlaceholder.hidden = false;
  gradeList.querySelectorAll('.grade-row[aria-current]').forEach(markSelectedRow);
}

function drawDetail(detail, semester) {
  document.querySelector('#detail-score').textContent = textNumber(detail.score);
  document.querySelector('#detail-ring').style.setProperty('--score-stop', detail.score + '%');
  document.querySelector('#detail-grade').textContent = detail.grade;
  document.querySelector('#detail-gpa').textContent = textNumber(detail.gpaPoint);
  document.querySelector('#detail-credit').textContent = textNumber(detail.credit) + ' 学分 / ' + detail.assessment;

  const hasClassStats = detail.classPublishedCount != null && detail.classTotal != null;
  const canCompare = hasClassStats && detail.classPublishedCount > 1 && detail.classAvgScore != null;
  document.querySelector('#detail-class-stats').hidden = !hasClassStats;
  document.querySelector('#detail-class-empty').hidden = hasClassStats;
  if (hasClassStats) {
    document.querySelector('#detail-ranking').textContent = detail.classRank == null ? '—' :
      detail.classRank + '/' + detail.classPublishedCount;
    document.querySelector('#detail-class-count').textContent =
      '已发布 ' + detail.classPublishedCount + '/' + detail.classTotal + ' 人';
    document.querySelector('#detail-class-average').textContent = canCompare ? textNumber(detail.classAvgScore) : '—';
  }

  const classSummary = document.querySelector('#detail-class-summary');
  classSummary.hidden = !hasClassStats;
  const comparison = document.querySelector('#detail-comparison');
  comparison.hidden = !canCompare;
  if (canCompare) {
    const track = document.querySelector('#detail-track');
    track.style.setProperty('--score-stop', detail.score + '%');
    track.style.setProperty('--average-stop', detail.classAvgScore + '%');
    const delta = Math.round((detail.score - detail.classAvgScore) * 100) / 100;
    const comparisonText = delta === 0 ? '与班均相同' :
      (delta > 0 ? '高于班均 ' : '低于班均 ') + textNumber(Math.abs(delta)) + ' 分';
    document.querySelector('#detail-difference').textContent = comparisonText;
    classSummary.textContent = comparisonText + '，班级已发布 ' + detail.classPublishedCount + ' 人。';
  } else if (hasClassStats) {
    classSummary.textContent = detail.classPublishedCount === 1 ?
      '班级仅有本人 1 条已发布成绩，暂无可比较的班级样本。' :
      '班级已发布 ' + detail.classPublishedCount + ' 人，暂无可比较的班均数据。';
  }

  const failed = detail.score < 60;
  const passingSummary = document.querySelector('#detail-passing-summary');
  passingSummary.textContent = failed ? '距及格差 ' + textNumber(60 - detail.score) + ' 分' : '已及格';
  passingSummary.classList.toggle('is-failing', failed);

  const warningLink = document.querySelector('#detail-warning-link');
  warningLink.hidden = !failed;
  if (failed) {
    warningLink.href = '/student/warning?' + new URLSearchParams({ semester });
  } else {
    warningLink.removeAttribute('href');
  }
  gradeDetailBody.hidden = false;
}

async function openCourse(item, reveal = true) {
  const version = ++detailRequest;
  selectedDetail = { courseId: item.courseId, semester: item.semester };
  gradeList.querySelectorAll('.grade-row:enabled').forEach(markSelectedRow);
  saveView();

  detailTitle.textContent = item.courseName;
  document.querySelector('#detail-semester').textContent = item.semester + ' 学期';
  gradeDetailPlaceholder.hidden = true;
  gradeDetailBody.hidden = true;
  gradeDetail.hidden = false;
  showText(detailStatus, '正在加载单科详情…');
  if (reveal && !wideGradeLayout.matches) {
    detailTitle.focus({ preventScroll: true });
    gradeDetail.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  try {
    const data = await scoreRequest(query({ semester: item.semester, courseId: item.courseId }));
    if (version !== detailRequest) return;
    if (data.detail) {
      showText(detailStatus, '');
      drawDetail(data.detail, item.semester);
    } else {
      showText(detailStatus, '该课程暂无已发布详情。');
    }
  } catch (error) {
    if (version === detailRequest) showText(detailStatus, error.message);
  } finally {
    if (version === detailRequest && reveal && !wideGradeLayout.matches) {
      gradeDetail.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
}

async function loadGrades(revealDetail = false) {
  const version = ++listRequest;
  ++detailRequest;
  termGrades = null;
  gradeDetail.hidden = true;
  gradeSummary.hidden = true;
  gradeDetailPlaceholder.hidden = false;
  gradeWorkspace.hidden = true;
  gradeSearch.disabled = true;
  gradeStatuses.forEach(button => {
    button.disabled = true;
    button.querySelector('.grade-status-count').textContent = '—';
  });
  showText(gradeMessage, '正在加载成绩…');
  try {
    const data = await scoreRequest(query({
      semester: gradeSemester.value, sort: gradeSort.value, order: gradeOrder.value
    }));
    if (version !== listRequest) return;
    termGrades = data;
    drawSummary(data);
    showText(gradeMessage, '');
    drawList();
    saveView();
    gradeWorkspace.hidden = false;
    gradeSearch.disabled = false;
    gradeStatuses.forEach(button => { button.disabled = false; });
    const selectedItem = selectedDetail && data.list.find(isSelectedCourse);
    if (selectedItem) await openCourse(selectedItem, revealDetail);
  } catch (error) {
    if (version !== listRequest) return;
    showText(gradeMessage, error.message);
  }
}

async function startGrades() {
  gradeRefresh.disabled = true;
  showText(gradeMessage, '正在加载学期…');
  try {
    const [current, all] = await Promise.all([
      scoreRequest('/api/scores'), scoreRequest(query({ semester: 'all' }))
    ]);
    const requestedSemester = initial.get('semester');
    const semesters = new Set([current.semester, ...all.list.map(item => item.semester)]);
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(requestedSemester)) semesters.add(requestedSemester);
    const terms = [...semesters].sort().reverse();
    replaceOptions(gradeSemester, [...terms, 'all'], key => key === 'all' ? '全部学期' : key,
      key => key, '');
    gradeSemester.value = [...terms, 'all'].includes(requestedSemester) ? requestedSemester : current.semester;
    if (initial.get('sort') === 'credit') gradeSort.value = 'credit';
    if (initial.get('order') === 'asc') gradeOrder.value = 'asc';
    gradeSearch.value = initial.get('q') ?? '';
    ready = true;
    saveView();
    await loadGrades(Boolean(selectedDetail));
  } catch (error) {
    showText(gradeMessage, error.message);
  } finally {
    gradeRefresh.disabled = false;
  }
}

function changeFilter() {
  if (!ready) return;
  saveView();
  loadGrades();
}

document.querySelector('#grade-return').addEventListener('click', () => {
  const row = gradeList.querySelector('.grade-row[aria-current="true"]');
  clearDetail();
  saveView();
  if (row) {
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
});

gradeSearch.addEventListener('input', applyQuickFilters);
for (const button of gradeStatuses) {
  button.addEventListener('click', () => {
    activeStatus = button.dataset.gradeStatus;
    applyQuickFilters();
  });
}
gradeClear.addEventListener('click', () => {
  gradeSearch.value = '';
  activeStatus = 'all';
  applyQuickFilters();
  gradeSearch.focus({ preventScroll: true });
});
gradeSemester.addEventListener('change', changeFilter);
gradeSort.addEventListener('change', changeFilter);
gradeOrder.addEventListener('change', changeFilter);
gradeRefresh.addEventListener('click', () => ready ? loadGrades() : startGrades());
let touchStart = null;
window.addEventListener('touchstart', event => {
  touchStart = window.scrollY <= 1 && event.touches.length === 1 ? event.touches[0].clientY : null;
}, { passive: true });
window.addEventListener('touchend', event => {
  if (touchStart !== null && event.changedTouches[0].clientY - touchStart > 85) {
    if (ready) loadGrades();
  }
  touchStart = null;
}, { passive: true });
startGrades();
