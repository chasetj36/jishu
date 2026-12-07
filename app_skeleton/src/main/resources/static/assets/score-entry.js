const entry = document.querySelector('#score-entry-form');
const controls = document.querySelector('#entry-controls');
const semester = document.querySelector('#entry-semester');
const course = document.querySelector('#entry-course');
const student = document.querySelector('#entry-student');
const score = document.querySelector('#entry-score');
const remark = document.querySelector('#entry-remark');
const save = document.querySelector('#save-score');
const publish = document.querySelector('#publish-score');
const entryError = document.querySelector('#entry-error');
const retryEntry = document.querySelector('#entry-retry');
const result = document.querySelector('#entry-result');
const publishNote = document.querySelector('#entry-publish-note');

let offerings = [];
let busy = false;

function selectedOffering() {
  return offerings.find(item => item.semester === semester.value && item.courseId === course.value);
}

function selectedStudent() {
  return selectedOffering()?.students.find(item => item.studentId === student.value);
}

function drawReceipt(record, message = '') {
  result.hidden = !record?.scoreId;
  publish.hidden = record?.status !== 'auditing';
  publishNote.hidden = publish.hidden;
  if (result.hidden) return;

  const offering = selectedOffering();
  document.querySelector('#entry-result-title').textContent = message || '已保存的成绩';
  const badge = document.querySelector('#entry-status');
  badge.textContent = record.status === 'auditing' ? '待发布' : scoreStatusLabel[record.status];
  badge.dataset.status = record.status;
  document.querySelector('#entry-result-context').textContent =
    offering.courseName + ' · ' + offering.semester + ' · ' + record.name + '（' + record.studentId + '）';
  document.querySelector('#entry-score-id').textContent = record.scoreId;
  document.querySelector('#entry-result-score').textContent = textNumber(record.score) + ' 分';
}

function updateStudent() {
  showText(entryError, '');
  score.value = '';
  score.removeAttribute('aria-invalid');
  remark.value = '';
  save.disabled = !selectedStudent();
  drawReceipt(selectedStudent());
}

function updateCourse() {
  replaceOptions(student, selectedOffering()?.students || [], item => item.name + '（' + item.studentId + '）',
    item => item.studentId, '暂无选课学生');
  updateStudent();
}

function updateSemester() {
  replaceOptions(course, offerings.filter(item => item.semester === semester.value),
    item => item.courseName + '（' + item.courseId + '）', item => item.courseId, '暂无授课课程');
  updateCourse();
}

async function loadEntry() {
  controls.disabled = true;
  retryEntry.hidden = true;
  showText(entryError, '');
  try {
    offerings = await scoreRequest('/api/teacher/score-entry/options');
    const terms = [...new Set(offerings.map(item => item.semester))].sort().reverse();
    replaceOptions(semester, terms, value => value, value => value, '暂无可录入学期');
    const query = new URLSearchParams(location.search);
    const requestedSemester = query.get('semester');
    const requestedCourse = query.get('courseId');
    if (terms.includes(requestedSemester)) semester.value = requestedSemester;
    updateSemester();
    if (requestedCourse && offerings.some(item => item.semester === semester.value && item.courseId === requestedCourse)) {
      course.value = requestedCourse;
      updateCourse();
    }
    const status = { input: 'unpublished', publish: 'auditing' }[query.get('todo')];
    const firstMatch = selectedOffering()?.students.find(item => item.status === status);
    if (firstMatch) {
      student.value = firstMatch.studentId;
      updateStudent();
    }
    controls.disabled = !terms.length;
    if (!terms.length) showText(entryError, '当前账号暂无可录入的授课课程。');
  } catch (error) {
    showText(entryError, '无法加载录入选项。' + error.message);
    retryEntry.hidden = false;
  }
}

function setBusy(value) {
  busy = value;
  controls.disabled = value;
  publish.disabled = value;
}

entry.addEventListener('submit', async event => {
  event.preventDefault();
  const record = selectedStudent();
  if (busy || !record) return;
  const entered = score.value.trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(entered) || Number(entered) > 100) {
    score.setAttribute('aria-invalid', 'true');
    showText(entryError, '请输入 0–100 的分数，最多两位小数。');
    score.focus();
    return;
  }
  score.removeAttribute('aria-invalid');
  if (record.scoreId) {
    showText(entryError, '该学生在本学期已有这门课程的成绩。');
    return;
  }
  showText(entryError, '');
  setBusy(true);
  try {
    const saved = await scoreRequest('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId: course.value, semester: semester.value, studentId: student.value,
        score: Number(entered), remark: remark.value.trim() })
    });
    Object.assign(record, saved);
    drawReceipt(record, '成绩保存成功');
  } catch (error) {
    showText(entryError, error.message);
  } finally {
    setBusy(false);
  }
});

publish.addEventListener('click', async () => {
  const record = selectedStudent();
  if (busy || !record?.scoreId || record.status !== 'auditing') return;
  showText(entryError, '');
  setBusy(true);
  try {
    const published = await scoreRequest('/api/scores/' + encodeURIComponent(record.scoreId) + '/publish', {
      method: 'POST'
    });
    Object.assign(record, published);
    drawReceipt(record, '成绩发布成功');
  } catch (error) {
    showText(entryError, error.message);
  } finally {
    setBusy(false);
  }
});

score.addEventListener('input', () => {
  score.removeAttribute('aria-invalid');
  showText(entryError, '');
});
semester.addEventListener('change', updateSemester);
course.addEventListener('change', updateCourse);
student.addEventListener('change', updateStudent);
retryEntry.addEventListener('click', loadEntry);
loadEntry();
