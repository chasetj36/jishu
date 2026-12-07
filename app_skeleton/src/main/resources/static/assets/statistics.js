const statisticsState = document.querySelector('#statistics-state');
const statisticsStateTitle = document.querySelector('#statistics-state-title');
const statisticsStateCopy = document.querySelector('#statistics-state-copy');
const statisticsContent = document.querySelector('#statistics-content');
const statisticsRefresh = document.querySelector('#statistics-refresh');
const chartNodes = [document.querySelector('#gpa-chart'), document.querySelector('#distribution-chart')];
const chartFallbacks = [document.querySelector('#gpa-fallback'), document.querySelector('#distribution-fallback')];
const gpaFormatter = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const chartBlue = '#315cde';

function showStatisticsState(title, detail = '') {
  statisticsContent.hidden = true;
  statisticsStateTitle.textContent = title;
  showText(statisticsStateCopy, detail);
  statisticsState.hidden = false;
}

function listValues(list, entries) {
  list.replaceChildren(...entries.map(value => {
    const row = document.createElement('li');
    row.textContent = value;
    return row;
  }));
}

function chartOption(labels) {
  const dense = labels.length > 6;
  return {
    animation: false,
    textStyle: { fontFamily: getComputedStyle(document.body).fontFamily },
    grid: { left: 34, right: 13, top: 29, bottom: dense ? 47 : 29 },
    tooltip: { trigger: 'axis', confine: true, renderMode: 'richText' },
    xAxis: {
      type: 'category', data: labels,
      axisLabel: { color: '#52627e', interval: 0, hideOverlap: true, rotate: dense ? 35 : 0 },
      axisLine: { lineStyle: { color: '#dbe3f2' } },
      axisTick: { show: false }
    },
    yAxis: {
      type: 'value', min: 0, minInterval: 1,
      axisLabel: { color: '#52627e' },
      splitLine: { lineStyle: { color: '#e9eef7', type: 'dashed' } }
    }
  };
}

function drawChart(container, option) {
  const chart = echarts.getInstanceByDom(container) || echarts.init(container, null, { renderer: 'canvas' });
  chart.resize();
  chart.setOption(option, { notMerge: true });
}

function drawStatistics(data) {
  statisticsState.hidden = true;
  statisticsContent.hidden = false;

  const trend = data.gpaTrend;
  const distribution = data.distribution;
  const latest = trend.at(-1);
  const previous = trend.at(-2);
  const total = distribution.reduce((sum, bucket) => sum + bucket.count, 0);

  document.querySelector('#gpa-latest').textContent = gpaFormatter.format(latest.gpa);
  document.querySelector('#gpa-summary').textContent = previous
    ? previous.semester + ' 学期为 ' + gpaFormatter.format(previous.gpa) + '，' +
      latest.semester + ' 学期为 ' + gpaFormatter.format(latest.gpa) + '。'
    : latest.semester + ' 学期为 ' + gpaFormatter.format(latest.gpa) + '。';
  document.querySelector('#distribution-semester').textContent = '当前学期 ' + data.currentSemester;
  document.querySelector('#distribution-total').textContent = total;
  const maxCount = Math.max(...distribution.map(bucket => bucket.count));
  const mostCommon = distribution.filter(bucket => bucket.count === maxCount).map(bucket => bucket.range);
  document.querySelector('#distribution-summary').textContent = !total ? '本学期暂无已发布成绩。'
    : mostCommon.length === 1 ? mostCommon[0] + ' 分段最多，共 ' + maxCount + ' 门。'
    : mostCommon.join('、') + ' 分段并列最多，各 ' + maxCount + ' 门。';

  const accessibleValues = [
    trend.map(item => item.semester + ' · GPA ' + gpaFormatter.format(item.gpa)),
    distribution.map(bucket => bucket.range + ' 分 · ' + bucket.count + ' 门')
  ];
  chartNodes.forEach((node, index) => { node.setAttribute('aria-label', accessibleValues[index].join('，')); });

  try {
    chartNodes.forEach(node => { node.hidden = false; });
    const gpa = chartOption(trend.map(item => item.semester));
    Object.assign(gpa.yAxis, { max: 4, interval: 1 });
    Object.assign(gpa.tooltip, { valueFormatter: value => gpaFormatter.format(value) });
    gpa.series = [{
      name: 'GPA', type: 'line', data: trend.map(item => item.gpa), smooth: 0.25,
      symbol: 'circle', symbolSize: 9, itemStyle: { color: chartBlue }, lineStyle: { width: 3 },
      areaStyle: { color: '#eaf0ff', opacity: 0.85 },
      label: { show: trend.length <= 6, position: 'top', distance: 6, color: chartBlue,
        formatter: point => gpaFormatter.format(point.value) }
    }];
    const bars = chartOption(distribution.map(item => item.range));
    bars.yAxis.minInterval = 1;
    if (!total) bars.yAxis.max = 1;
    Object.assign(bars.tooltip, { valueFormatter: value => value + ' 门' });
    bars.series = [{
      name: '课程数', type: 'bar', data: distribution.map(item => item.count), barMaxWidth: 34,
      itemStyle: { color: chartBlue, borderRadius: [6, 6, 0, 0] },
      label: { show: true, position: 'top', color: chartBlue }
    }];
    drawChart(chartNodes[0], gpa);
    drawChart(chartNodes[1], bars);
    document.querySelector('#statistics-fallback-message').hidden = true;
    chartFallbacks.forEach(list => { list.hidden = true; });
  } catch {
    document.querySelector('#statistics-fallback-message').hidden = false;
    chartNodes.forEach(node => { node.hidden = true; });
    chartFallbacks.forEach((list, index) => { listValues(list, accessibleValues[index]); list.hidden = false; });
  }
}

async function loadStatistics() {
  if (statisticsRefresh.disabled) return;
  statisticsRefresh.disabled = true;
  showStatisticsState('正在加载统计…');
  try {
    const data = await scoreRequest('/api/scores/statistics?dimension=semester');
    if (!data.gpaTrend.length) {
      showStatisticsState('暂无已发布成绩', '成绩发布后，这里会显示 GPA 趋势与分数段分布。');
      return;
    }
    drawStatistics(data);
  } catch (error) {
    showStatisticsState('成绩统计未能加载', error.message + ' 请点击「刷新」重试。');
  } finally {
    statisticsRefresh.disabled = false;
  }
}

const chartSizes = new ResizeObserver(entries => {
  if (!window.echarts) return;
  for (const entry of entries) {
    if (entry.contentRect.width > 0) echarts.getInstanceByDom(entry.target)?.resize();
  }
});
chartNodes.forEach(node => chartSizes.observe(node));
statisticsRefresh.addEventListener('click', loadStatistics);
loadStatistics();
