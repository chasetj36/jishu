function canvasPoint(canvas, event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - bounds.left) * canvas.width / bounds.width,
    y: (event.clientY - bounds.top) * canvas.height / bounds.height
  };
}

function runCanvasGame(update, draw) {
  let frame = null;
  let previousTime;

  function animate(now) {
    if (previousTime !== undefined) {
      update(Math.min((now - previousTime) / 1000, 0.05));
    }
    previousTime = now;
    draw();
    frame = requestAnimationFrame(animate);
  }

  function start() {
    if (frame === null && !document.hidden) {
      draw();
      frame = requestAnimationFrame(animate);
    }
  }

  function stop() {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
    previousTime = undefined;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
  window.addEventListener('storage', event => {
    if (event.key === 'jishu.token' || event.key === null) location.reload();
  });
  start();
}
