// 源自第十一周小游戏练习 28-贪吃泡泡龙.html
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

const rows = 10;
const columns = 15;
const radius = 20;
const leftWall = 35;
const rightWall = 685;
const launcher = { x: 360, y: 374 };
const colors = { A: '#ffc478', B: '#79ddd1', C: '#a8b7ff', D: '#f59ab5' };
const levels = [
  [
    '...AABBBCCAA...',
    '..AAABBCCCAA...',
    '...BBBAAACCC...',
    '....BBAACC.....'
  ],
  [
    '.DDAAABBCCAAAD.',
    '..DDAABBCCDAA..',
    '..CCCDDDABBBC..',
    '...CCAAADDBB...',
    '....CAADDAB....',
    '......DD.......'
  ]
];
const levelLabel = document.getElementById('level');
const scoreLabel = document.getElementById('score');
const nextButton = document.getElementById('next');
let grid, shot, currentColor, nextColor;
let level = 0;
let points = 0;
let angle = 0;
let state = 'playing';

function startLevel() {
  grid = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, col) => colors[levels[level][row]?.[col]] || null)
  );
  shot = null;
  angle = 0;
  state = 'playing';
  currentColor = chooseColor();
  nextColor = chooseColor();
  levelLabel.textContent = level + 1;
  scoreLabel.textContent = points;
  nextButton.hidden = true;
}

function chooseColor() {
  // 从场上还有的颜色里选择，保证每颗泡泡都能找到同色目标。
  const available = [...new Set(grid.flat().filter(Boolean))];
  return available[Math.floor(Math.random() * available.length)];
}

function center(row, col) {
  return { x: 55 + col * 42 + (row % 2) * 21, y: 32 + row * 36 };
}

function neighbors(row, col) {
  const offset = row % 2 === 0 ? -1 : 1;
  return [
    [row, col - 1], [row, col + 1],
    [row - 1, col], [row - 1, col + offset],
    [row + 1, col], [row + 1, col + offset]
  ].filter(([y, x]) => y >= 0 && y < rows && x >= 0 && x < columns);
}

function findConnected(starts, accepts) {
  const found = new Set();
  const queue = [...starts];
  for (let i = 0; i < queue.length; i++) {
    const [row, col] = queue[i];
    const key = row * columns + col;
    if (found.has(key) || !accepts(grid[row][col])) continue;
    found.add(key);
    queue.push(...neighbors(row, col));
  }
  return found;
}

function clearMatches(row, col, color) {
  const group = findConnected([[row, col]], value => value === color);
  if (group.size < 3) return;
  for (const key of group) {
    grid[Math.floor(key / columns)][key % columns] = null;
    points += 10;
  }

  // 消除后仍能连到顶边的泡泡会留下，其余泡泡一同掉落。
  const top = Array.from({ length: columns }, (_, x) => [0, x]);
  const held = findConnected(top, Boolean);
  grid.forEach((line, y) => line.forEach((value, x) => {
    if (value && !held.has(y * columns + x)) {
      grid[y][x] = null;
      points += 10;
    }
  }));
  scoreLabel.textContent = points;
}

function land(options) {
  let nearest = null;
  let bestDistance = Infinity;
  for (const [row, col] of options) {
    if (grid[row][col]) continue;
    const spot = center(row, col);
    const distance = Math.hypot(shot.x - spot.x, shot.y - spot.y);
    if (distance < bestDistance) {
      nearest = [row, col];
      bestDistance = distance;
    }
  }

  if (nearest === null) {
    state = 'lost';
  } else {
    const [row, col] = nearest;
    grid[row][col] = shot.color;
    clearMatches(row, col, shot.color);
    const available = grid.flat().filter(Boolean);
    if (available.length === 0) {
      state = 'won';
      nextButton.hidden = level === levels.length - 1;
    } else if (grid[8].some(Boolean) || grid[9].some(Boolean)) {
      state = 'lost';
    } else {
      currentColor = available.includes(nextColor) ? nextColor : chooseColor();
      nextColor = chooseColor();
    }
  }
  shot = null;
}

function fire() {
  if (shot || state !== 'playing') return;
  shot = {
    x: launcher.x,
    y: launcher.y,
    vx: Math.sin(angle) * 470,
    vy: -Math.cos(angle) * 470,
    color: currentColor
  };
}

function aim(value) {
  angle = Math.max(-1.16, Math.min(1.16, value));
}

function aimAt(event) {
  if (!event.isPrimary) return;
  const point = canvasPoint(canvas, event);
  aim(Math.atan2(point.x - launcher.x, Math.max(1, launcher.y - point.y)));
}

canvas.addEventListener('pointermove', aimAt);
canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  aimAt(event);
  fire();
});

document.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    aim(angle + (event.key === 'ArrowLeft' ? -0.09 : 0.09));
  } else if (event.code === 'Space' && !event.target.closest?.('button')) {
    event.preventDefault();
    if (!event.repeat) fire();
  }
});

nextButton.addEventListener('click', () => {
  if (state === 'won' && level < levels.length - 1) {
    level++;
    startLevel();
  }
});
document.getElementById('reset').addEventListener('click', () => {
  level = 0;
  points = 0;
  startLevel();
});

function update(dt) {
  if (!shot) return;
  const steps = Math.max(1, Math.ceil(dt / 0.006));
  const step = dt / steps;
  for (let i = 0; i < steps && shot; i++) {
    shot.x += shot.vx * step;
    shot.y += shot.vy * step;
    if (shot.x < leftWall + radius || shot.x > rightWall - radius) {
      shot.x = Math.max(leftWall + radius, Math.min(rightWall - radius, shot.x));
      shot.vx = -shot.vx;
    }

    const options = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        if (!grid[row][col]) continue;
        const spot = center(row, col);
        if (Math.hypot(shot.x - spot.x, shot.y - spot.y) <= radius * 2) {
          options.push(...neighbors(row, col));
        }
      }
    }

    if (shot.y <= 32) {
      options.push(...Array.from({ length: columns }, (_, col) => [0, col]));
    }
    if (options.length) land(options);
  }
}

function drawBubble(x, y, color, size = radius) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, size - 1, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#fffcf5a0';
  ctx.beginPath();
  ctx.arc(x - size * 0.28, y - size * 0.28, size * 0.19, 0, 2 * Math.PI);
  ctx.fill();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#a5cfdf50';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(leftWall, 0);
  ctx.lineTo(leftWall, 329);
  ctx.lineTo(rightWall, 329);
  ctx.lineTo(rightWall, 0);
  ctx.stroke();

  grid.forEach((line, row) => line.forEach((color, col) => {
    if (color) {
      const spot = center(row, col);
      drawBubble(spot.x, spot.y, color);
    }
  }));

  if (state === 'playing') {
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = '#e0edf5a0';
    ctx.beginPath();
    ctx.moveTo(launcher.x, launcher.y);
    ctx.lineTo(launcher.x + Math.sin(angle) * 88, launcher.y - Math.cos(angle) * 88);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#bcd4de';
    ctx.font = '16px "Microsoft YaHei", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('下一颗', 466, 374);
    drawBubble(538, 374, nextColor, 13);
    if (shot) drawBubble(shot.x, shot.y, shot.color);
    else drawBubble(launcher.x, launcher.y, currentColor);
  } else {
    ctx.fillStyle = '#071822e6';
    ctx.fillRect(0, 156, canvas.width, 104);
    ctx.fillStyle = '#f4f4e9';
    ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let message = '泡泡越过警戒线';
    if (state === 'won') message = level + 1 < levels.length ? '本关完成' : '全部通关';
    ctx.fillText(message, canvas.width / 2, 207);
  }
}

startLevel();

runCanvasGame(update, draw);
