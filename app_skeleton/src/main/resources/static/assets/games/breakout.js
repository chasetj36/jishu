// 源自第十一周小游戏练习 06-打砖块.html
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

function showMessage(title, detail) {
  ctx.fillStyle = '#081820e6';
  ctx.fillRect(0, 153, canvas.width, 114);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f7f8ef';
  ctx.font = 'bold 32px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, canvas.width / 2, 198);
  ctx.fillStyle = '#b8d0d8';
  ctx.font = '17px "Microsoft YaHei", sans-serif';
  ctx.fillText(detail, canvas.width / 2, 235);
}

const score = document.getElementById('score');
const lives = document.getElementById('lives');
const startButton = document.getElementById('start');
const paddle = { x: 304, y: 384, width: 112, height: 13 };
const ball = { x: 360, y: 351, radius: 8, vx: 156, vy: -235 };
const keys = new Set();
const colors = ['#f48f87', '#ffc46b', '#9dda99', '#7edbd7'];
let bricks = [];
let points = 0;
let remaining = 3;
let state = 'ready';

function resetBall() {
  ball.x = paddle.x + paddle.width / 2;
  ball.y = paddle.y - 32;
  ball.vx = 156;
  ball.vy = -235;
}

function reset() {
  bricks = [];
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 7; column++) {
      bricks.push({ x: 21 + column * 98, y: 38 + row * 31, width: 90, height: 23, color: colors[row] });
    }
  }
  paddle.x = (canvas.width - paddle.width) / 2;
  points = 0;
  remaining = 3;
  score.textContent = points;
  lives.textContent = remaining;
  resetBall();
}

function movePaddle(x) {
  paddle.x = Math.max(0, Math.min(canvas.width - paddle.width, x));
}

startButton.addEventListener('click', () => {
  reset();
  state = 'playing';
  startButton.textContent = '重新开始';
});

canvas.addEventListener('pointermove', event => {
  if (!event.isPrimary) return;
  movePaddle(canvasPoint(canvas, event).x - paddle.width / 2);
});
canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  movePaddle(canvasPoint(canvas, event).x - paddle.width / 2);
});
document.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    keys.add(event.key);
  }
});
document.addEventListener('keyup', event => keys.delete(event.key));
window.addEventListener('blur', () => keys.clear());

function touchesBrick(brick) {
  const closestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.width));
  const closestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.height));
  return Math.hypot(ball.x - closestX, ball.y - closestY) <= ball.radius;
}

function moveBall(dt) {
  const r = ball.radius;
  const oldY = ball.y;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  if (ball.x <= r) {
    ball.x = r;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x >= canvas.width - r) {
    ball.x = canvas.width - r;
    ball.vx = -Math.abs(ball.vx);
  }
  if (ball.y <= r) {
    ball.y = r;
    ball.vy = Math.abs(ball.vy);
  }

  if (ball.vy > 0 && oldY + r <= paddle.y && ball.y + r >= paddle.y &&
      ball.x >= paddle.x - r && ball.x <= paddle.x + paddle.width + r) {
    const offset = (ball.x - paddle.x) / paddle.width - 0.5;
    ball.x = Math.max(r, Math.min(canvas.width - r, ball.x));
    ball.y = paddle.y - r;
    ball.vx = offset * 405;
    ball.vy = -245;
  }

  const hit = bricks.findIndex(touchesBrick);
  if (hit !== -1) {
    const brick = bricks[hit];
    // 用上一小步的位置判断是碰到砖的上下边，还是从侧面撞上。
    if (oldY + r <= brick.y) {
      ball.y = brick.y - r;
      ball.vy = -Math.abs(ball.vy);
    } else if (oldY - r >= brick.y + brick.height) {
      ball.y = brick.y + brick.height + r;
      ball.vy = Math.abs(ball.vy);
    } else {
      ball.vx = -ball.vx;
    }
    bricks.splice(hit, 1);
    points += 10;
    score.textContent = points;
    if (bricks.length === 0) state = 'won';
  }

  if (state === 'playing' && ball.y - r > canvas.height) {
    remaining--;
    lives.textContent = remaining;
    if (remaining === 0) state = 'lost';
    else resetBall();
  }
}

function update(dt) {
  if (keys.has('ArrowLeft')) movePaddle(paddle.x - 430 * dt);
  if (keys.has('ArrowRight')) movePaddle(paddle.x + 430 * dt);

  // 把一帧分成小步，避免球在掉帧时直接跨过挡板或砖块。
  const steps = Math.max(1, Math.ceil(dt * 250));
  for (let i = 0; i < steps && state === 'playing'; i++) moveBall(dt / steps);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const brick of bricks) {
    ctx.fillStyle = brick.color;
    ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
    ctx.fillStyle = '#ffffff3b';
    ctx.fillRect(brick.x, brick.y, brick.width, 3);
  }

  ctx.fillStyle = '#c4e9ed';
  ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, 2 * Math.PI);
  ctx.fillStyle = '#fff4cc';
  ctx.fill();

  if (state === 'ready') showMessage('准备开始', '移动挡板接球，消除全部 28 块砖');
  if (state === 'lost') showMessage('游戏结束', '得分 ' + points + ' · 点击重新开始');
  if (state === 'won') showMessage('成功通关', '得分 ' + points + ' · 点击重新开始');
}

reset();

runCanvasGame(update, draw);
