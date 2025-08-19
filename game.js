(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const livesEl = document.getElementById('lives');
  const levelEl = document.getElementById('level');
  const startScreen = document.getElementById('startScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');
  const finalScoreEl = document.getElementById('finalScore');
  const finalLevelEl = document.getElementById('finalLevel');
  const leftBtn = document.getElementById('leftBtn');
  const rightBtn = document.getElementById('rightBtn');

  const state = {
    running: false,
    score: 0,
    lives: 3,
    level: 1,
    basket: { x: 0, y: 0, w: 80, h: 20, speed: 320 },
    items: [],
    spawnTimer: 0,
    spawnInterval: 900,
    lastTs: 0,
    rafId: 0,
  };

  const itemTypes = [
    { type: 'apple', points: 10, color: '#ff5252', emoji: '🍎' },
    { type: 'banana', points: 15, color: '#ffd740', emoji: '🍌' },
    { type: 'grapes', points: 20, color: '#7b1fa2', emoji: '🍇' },
    { type: 'bomb', points: 0,  color: '#424242', emoji: '💣' },
  ];

  const input = { left: false, right: false };
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') input.left = true;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') input.right = true;
  });
  document.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') input.left = false;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') input.right = false;
  });
  function hold(btn, dir) {
    const down = () => { input[dir] = true; };
    const up = () => { input[dir] = false; };
    ['pointerdown','mousedown','touchstart'].forEach(ev => btn.addEventListener(ev, down));
    ['pointerup','pointercancel','mouseleave','mouseup','touchend','touchcancel'].forEach(ev => btn.addEventListener(ev, up));
  }
  hold(leftBtn, 'left'); hold(rightBtn, 'right');

  function resize() {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.basket.w = Math.max(72, Math.min(120, rect.width * 0.18));
    state.basket.h = 22;
    state.basket.y = rect.height - state.basket.h - 18;
    if (state.basket.x + state.basket.w > rect.width) state.basket.x = rect.width - state.basket.w;
  }
  window.addEventListener('resize', resize);

  function init() {
    state.score = 0; state.lives = 3; state.level = 1; state.items = []; state.spawnTimer = 0; state.lastTs = 0;
    const rect = canvas.getBoundingClientRect();
    state.basket.x = rect.width/2 - state.basket.w/2;
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = state.score;
    livesEl.textContent = state.lives;
    levelEl.textContent = state.level;
  }

  function drawBackground() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const g = ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#0a192f'); g.addColorStop(1,'#1d2b64');
    ctx.fillStyle = g; ctx.fillRect(0,0,w,h);
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (let i=0;i<40;i++) {
      const x = (i*89)%w; const y = (i*53)% (h*0.5); const r = (i%3)*0.5+0.4;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
    }
  }

  function drawBasket() {
    const b = state.basket;
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.beginPath();
    ctx.moveTo(b.x + 15, b.y);
    ctx.lineTo(b.x + b.w - 15, b.y);
    ctx.lineTo(b.x + b.w - 25, b.y - 15);
    ctx.lineTo(b.x + 25, b.y - 15);
    ctx.closePath();
    ctx.fillStyle = '#ff9e6d';
    ctx.fill();
  }

  function spawnItem() {
    const fruitOrBomb = Math.random() < 0.8 ? itemTypes[Math.floor(Math.random()*3)] : itemTypes[3];
    const w = 30, h = 30; const cx = Math.random() * (canvas.clientWidth - w);
    state.items.push({ x: cx, y: -h, w, h, ...fruitOrBomb, speed: 110 + Math.random()*60 + state.level*20 });
  }

  function drawItems() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    state.items.forEach(it => {
      ctx.fillStyle = it.color; ctx.beginPath(); ctx.arc(it.x + it.w/2, it.y + it.h/2, it.w/2, 0, Math.PI*2); ctx.fill();
      ctx.font = '20px Arial'; ctx.fillStyle = '#fff'; ctx.fillText(it.emoji, it.x + it.w/2, it.y + it.h/2);
    });
  }

  function updateItems(dt) {
    const b = state.basket; const w = canvas.clientWidth; const h = canvas.clientHeight;
    for (let i = state.items.length - 1; i >= 0; i--) {
      const it = state.items[i];
      it.y += it.speed * dt;
      const hit = it.y + it.h > b.y && it.x + it.w > b.x && it.x < b.x + b.w;
      if (hit) {
        if (it.type === 'bomb') {
          state.lives -= 1; if (state.lives <= 0) return end();
        } else {
          state.score += it.points; state.level = Math.floor(state.score/100) + 1;
        }
        state.items.splice(i,1); updateHud();
      } else if (it.y > h + 40) {
        state.items.splice(i,1);
      }
    }
    state.spawnInterval = Math.max(250, 900 - (state.level-1)*70);
  }

  function moveBasket(dt) {
    const w = canvas.clientWidth;
    let dx = 0; if (input.left) dx -= 1; if (input.right) dx += 1;
    if (dx !== 0) {
      state.basket.x += dx * state.basket.speed * dt;
      state.basket.x = Math.max(0, Math.min(w - state.basket.w, state.basket.x));
    }
  }

  function frame(ts) {
    if (!state.running) return;
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.033, (ts - state.lastTs) / 1000);
    state.lastTs = ts;

    state.spawnTimer += dt * 1000;
    if (state.spawnTimer >= state.spawnInterval) {
      state.spawnTimer = 0; spawnItem();
    }

    moveBasket(dt);
    updateItems(dt);

    drawBackground();
    drawItems();
    drawBasket();

    state.rafId = requestAnimationFrame(frame);
  }

  function start() {
    startScreen.hidden = true; gameOverScreen.hidden = true;
    state.running = true; state.lastTs = 0; init();
    state.rafId && cancelAnimationFrame(state.rafId); state.rafId = requestAnimationFrame(frame);
  }

  function end() {
    state.running = false; state.rafId && cancelAnimationFrame(state.rafId);
    finalScoreEl.textContent = state.score; finalLevelEl.textContent = state.level;
    gameOverScreen.hidden = false;
  }

  startBtn.addEventListener('click', start);
  restartBtn.addEventListener('click', start);

  resize(); init();
  (function splash(){
    const w = canvas.clientWidth, h = canvas.clientHeight;
    drawBackground(); ctx.fillStyle = '#fff'; ctx.textAlign='center';
    ctx.font = '24px Arial'; ctx.fillText('Fruit Basket Challenge', w/2, h/2 - 40);
    ctx.font = '16px Arial'; ctx.fillText('Press "Start Game" to begin', w/2, h/2 + 16);
  })();
})();