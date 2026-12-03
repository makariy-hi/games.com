// =========================================================
// PIXEL PLAYGROUND - GAMES & PLAYER ENGINE (games.js)
// =========================================================

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const frm = document.getElementById('frm');
const scr = document.getElementById('scr');
const titleEl = document.getElementById('g-title');
const scoreEl = document.getElementById('g-score');
const bestEl = document.getElementById('g-best');
const hintEl = document.getElementById('hint');
const menuEl = document.getElementById('menu');

let currentIndex = 0;
let gameLoop = null;
let score = 0;
let keys = {};
let currentUser = null;

// =========================================================
// 1. PLAYER SIGN-IN & SAVE FILE (.JSON) SYSTEM
// =========================================================
function getUsersDB() {
  return JSON.parse(localStorage.getItem('pixelPlaygroundUsers') || '{}');
}

function saveUsersDB(db) {
  localStorage.setItem('pixelPlaygroundUsers', JSON.stringify(db));
}

function signIn() {
  const rawName = document.getElementById('u-in').value.trim();
  const pin = document.getElementById('p-in').value.trim();
  const errEl = document.getElementById('err');

  if (!rawName) {
    errEl.textContent = 'Please enter a username.';
    return;
  }

  const key = rawName.toLowerCase();
  const db = getUsersDB();

  if (db[key]) {
    if (db[key].pin && db[key].pin !== pin) {
      errEl.textContent = 'Incorrect PIN.';
      return;
    }
  } else {
    db[key] = { displayName: rawName, pin: pin, scores: {} };
    saveUsersDB(db);
  }

  currentUser = key;
  localStorage.setItem('pixelPlaygroundActiveUser', key);
  errEl.textContent = '';
  document.getElementById('modal').style.display = 'none';
  refreshPlayerUI();
}

function signOut() {
  currentUser = null;
  localStorage.removeItem('pixelPlaygroundActiveUser');
  refreshPlayerUI();
}

function exportSave() {
  if (!currentUser) return;
  const db = getUsersDB();
  const userData = db[currentUser];
  if (!userData) return;

  const payload = { app: 'PixelPlaygroundSave', key: currentUser, profile: userData };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pixel-playground-${currentUser}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importSave(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = JSON.parse(e.target.result);
      if (data.app !== 'PixelPlaygroundSave' || !data.key || !data.profile) {
        alert('Invalid Pixel Playground save file.');
        return;
      }
      const db = getUsersDB();
      db[data.key] = data.profile;
      saveUsersDB(db);
      currentUser = data.key;
      localStorage.setItem('pixelPlaygroundActiveUser', currentUser);
      refreshPlayerUI();
    } catch {
      alert('Could not read save file.');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function getBestScore(idx) {
  if (!currentUser) return 0;
  const db = getUsersDB();
  return (db[currentUser] && db[currentUser].scores[idx]) || 0;
}

function saveHighScore(idx, val) {
  if (!currentUser) return;
  const db = getUsersDB();
  if (!db[currentUser]) return;
  if (val > (db[currentUser].scores[idx] || 0)) {
    db[currentUser].scores[idx] = val;
    saveUsersDB(db);
    refreshPlayerUI();
  }
}

function refreshPlayerUI() {
  const infoEl = document.getElementById('p-info');
  const ptsEl = document.getElementById('p-pts');
  const inBtn = document.getElementById('in-btn');
  const outBtn = document.getElementById('out-btn');
  const expBtn = document.getElementById('exp-btn');

  if (currentUser) {
    const db = getUsersDB();
    const userData = db[currentUser];
    const total = Object.values(userData.scores).reduce((a, b) => a + b, 0);
    infoEl.textContent = `PLAYER: ${userData.displayName.toUpperCase()}`;
    ptsEl.textContent = `• TOTAL: ${total}`;
    inBtn.style.display = 'none';
    outBtn.style.display = 'inline-block';
    expBtn.style.display = 'inline-block';
  } else {
    infoEl.textContent = 'GUEST MODE';
    ptsEl.textContent = '';
    inBtn.style.display = 'inline-block';
    outBtn.style.display = 'none';
    expBtn.style.display = 'none';
  }

  bestEl.textContent = `BEST: ${getBestScore(currentIndex)}`;
  renderMenu();
}

// =========================================================
// 2. LOAD & CLEAR CUSTOM GAME FILES INTO ANY SLOT
// =========================================================
function getCustomSlots() {
  return JSON.parse(localStorage.getItem('pixelPlaygroundCustomSlots') || '{}');
}

function saveCustomSlots(slots) {
  localStorage.setItem('pixelPlaygroundCustomSlots', JSON.stringify(slots));
}

function loadGameFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const content = e.target.result;
    const cleanName = file.name.replace(/\.(html|htm|js)$/i, '').replace(/[-_]/g, ' ');
    const isJS = /\.js$/i.test(file.name);

    const htmlWrapper = isJS
      ? `<!DOCTYPE html><html><head><style>body{margin:0;background:#05070c;color:#f1f5f9;display:flex;justify-content:center;align-items:center;height:100vh;overflow:hidden;font-family:sans-serif;}canvas{max-width:100%;max-height:100%;}</style></head><body><canvas id="gameCanvas" width="400" height="400"></canvas><script>${content}<\/script></body></html>`
      : content;

    const slots = getCustomSlots();
    slots[currentIndex] = {
      title: cleanName.toUpperCase(),
      html: htmlWrapper
    };

    try {
      saveCustomSlots(slots);
    } catch {
      alert('Game loaded into Slot ' + (currentIndex + 1) + ' for this session (file too large to permanently cache in browser).');
      GAMES[currentIndex].customHtml = htmlWrapper;
      GAMES[currentIndex].title = cleanName;
      GAMES[currentIndex].ready = true;
    }

    renderMenu();
    restart();
  };
  reader.readAsText(file);
  event.target.value = '';
}

function clearSlot() {
  const slots = getCustomSlots();
  delete slots[currentIndex];
  saveCustomSlots(slots);
  delete GAMES[currentIndex].customHtml;
  if (currentIndex >= 4) {
    GAMES[currentIndex].title = `Empty Slot ${currentIndex + 1}`;
    GAMES[currentIndex].ready = false;
  }
  renderMenu();
  restart();
}

// =========================================================
// 3. SELF CHECK DIAGNOSTIC
// =========================================================
function runSelfCheck() {
  const checks = [];
  checks.push(menuEl && menuEl.children.length === 20 ? '✔ 20 Game Slots: OK' : '✖ 20 Game Slots: Error');
  checks.push(cv && ctx ? '✔ Arcade Canvas: OK' : '✖ Arcade Canvas: Error');
  checks.push(frm ? '✔ Custom Game Loader Frame: OK' : '✖ Loader Frame: Error');
  try {
    localStorage.setItem('_pp_test', '1');
    localStorage.removeItem('_pp_test');
    checks.push('✔ Save Storage (localStorage): OK');
  } catch {
    checks.push('✖ Save Storage: Blocked by browser');
  }
  checks.push('✔ games.js Engine: Connected');
  alert('PIXEL PLAYGROUND SELF CHECK:\n\n' + checks.join('\n'));
}

// =========================================================
// 4. CORE ARCADE ENGINE & CONTROLS
// =========================================================
window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keys[e.code] = true;
});
window.addEventListener('keyup', e => keys[e.code] = false);

function updateScore(val) {
  score = val;
  scoreEl.textContent = `SCORE: ${score}`;
  if (score > getBestScore(currentIndex)) {
    saveHighScore(currentIndex, score);
    bestEl.textContent = `BEST: ${score}`;
  }
}

function stopLoop() {
  if (gameLoop) clearInterval(gameLoop);
  cancelAnimationFrame(gameLoop);
  cv.onmousedown = null;
  cv.onmousemove = null;
}

function fullScreen() {
  if (!document.fullscreenElement) {
    scr.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen();
  }
}

function showEmptySlot(slotNum, title) {
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#3b82f6';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SLOT #${slotNum}`, 200, 155);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(title, 200, 185);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px sans-serif';
  ctx.fillText('Click "+ Load Game File" above to load a game', 200, 222);
}

// =========================================================
// 5. 20 GAME SLOTS
// =========================================================
const GAMES = [
  // --- SLOT 1: PIXEL SNAKE ---
  {
    title: "Pixel Snake",
    hint: "Arrow Keys or WASD to move",
    ready: true,
    url: "",
    start: function() {
      const grid = 20;
      let snake = [{ x: 160, y: 200 }, { x: 140, y: 200 }, { x: 120, y: 200 }];
      let dx = grid, dy = 0;
      let food = { x: 280, y: 200 };
      let dead = false;

      function placeFood() {
        food.x = Math.floor(Math.random() * (cv.width / grid)) * grid;
        food.y = Math.floor(Math.random() * (cv.height / grid)) * grid;
      }

      gameLoop = setInterval(() => {
        if (dead) return;
        if ((keys['ArrowUp'] || keys['KeyW']) && dy === 0) { dx = 0; dy = -grid; }
        else if ((keys['ArrowDown'] || keys['KeyS']) && dy === 0) { dx = 0; dy = grid; }
        else if ((keys['ArrowLeft'] || keys['KeyA']) && dx === 0) { dx = -grid; dy = 0; }
        else if ((keys['ArrowRight'] || keys['KeyD']) && dx === 0) { dx = grid; dy = 0; }

        const head = { x: snake[0].x + dx, y: snake[0].y + dy };
        if (head.x < 0 || head.x >= cv.width || head.y < 0 || head.y >= cv.height ||
            snake.some(s => s.x === head.x && s.y === head.y)) {
          dead = true;
          ctx.fillStyle = 'rgba(5,7,12,0.8)';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.fillStyle = '#3b82f6';
          ctx.font = 'bold 26px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('GAME OVER', 200, 200);
          return;
        }

        snake.unshift(head);
        if (head.x === food.x && head.y === food.y) {
          updateScore(score + 10);
          placeFood();
        } else {
          snake.pop();
        }

        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(food.x + 2, food.y + 2, grid - 4, grid - 4);
        snake.forEach((part, i) => {
          ctx.fillStyle = i === 0 ? '#f1f5f9' : '#2563eb';
          ctx.fillRect(part.x + 1, part.y + 1, grid - 2, grid - 2);
        });
      }, 110);
    }
  },

  // --- SLOT 2: BRICK BREAKER ---
  {
    title: "Brick Breaker",
    hint: "Left/Right Arrows or Mouse to move paddle",
    ready: true,
    url: "",
    start: function() {
      let paddleX = 160, paddleW = 80, paddleH = 12;
      let ballX = 200, ballY = 300, ballDX = 3, ballDY = -3, r = 7;
      let bricks = [];
      const rows = 5, cols = 7, bw = 48, bh = 16, pad = 6, offTop = 35, offLeft = 14;
      const colors = ['#1d4ed8', '#2563eb', '#3b82f6', '#60a5fa', '#93c5fd'];

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          bricks.push({ x: offLeft + col * (bw + pad), y: offTop + row * (bh + pad), alive: true, color: colors[row] });
        }
      }

      cv.onmousemove = e => {
        const rect = cv.getBoundingClientRect();
        paddleX = Math.max(0, Math.min(cv.width - paddleW, (e.clientX - rect.left) * (cv.width / rect.width) - paddleW / 2));
      };

      function draw() {
        if (keys['ArrowLeft'] || keys['KeyA']) paddleX = Math.max(0, paddleX - 6);
        if (keys['ArrowRight'] || keys['KeyD']) paddleX = Math.min(cv.width - paddleW, paddleX + 6);

        ballX += ballDX;
        ballY += ballDY;

        if (ballX - r < 0 || ballX + r > cv.width) ballDX = -ballDX;
        if (ballY - r < 0) ballDY = -ballDY;
        if (ballY + r > cv.height - 20 && ballX > paddleX && ballX < paddleX + paddleW) {
          ballDY = -Math.abs(ballDY);
        }

        bricks.forEach(b => {
          if (b.alive && ballX > b.x && ballX < b.x + bw && ballY > b.y && ballY < b.y + bh) {
            b.alive = false;
            ballDY = -ballDY;
            updateScore(score + 10);
          }
        });

        ctx.clearRect(0, 0, cv.width, cv.height);
        bricks.forEach(b => {
          if (b.alive) {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, bw, bh);
          }
        });
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(paddleX, cv.height - 20, paddleW, paddleH);
        ctx.beginPath();
        ctx.arc(ballX, ballY, r, 0, Math.PI * 2);
        ctx.fillStyle = '#f1f5f9';
        ctx.fill();

        if (ballY - r > cv.height) {
          ctx.fillStyle = '#3b82f6';
          ctx.font = 'bold 26px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('GAME OVER', 200, 220);
          return;
        }
        if (bricks.every(b => !b.alive)) {
          ctx.fillStyle = '#93c5fd';
          ctx.font = 'bold 26px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('YOU WIN!', 200, 220);
          return;
        }
        gameLoop = requestAnimationFrame(draw);
      }
      draw();
    }
  },

  // --- SLOT 3: METEOR DODGE ---
  {
    title: "Meteor Dodge",
    hint: "Left/Right Arrows or A/D to dodge",
    ready: true,
    url: "",
    start: function() {
      let ship = { x: 185, y: 350, w: 30, h: 30 };
      let meteors = [];
      let frames = 0;

      function draw() {
        frames++;
        if (keys['ArrowLeft'] || keys['KeyA']) ship.x = Math.max(0, ship.x - 5);
        if (keys['ArrowRight'] || keys['KeyD']) ship.x = Math.min(cv.width - ship.w, ship.x + 5);

        if (frames % 22 === 0) {
          meteors.push({ x: Math.random() * 370, y: -25, size: 22 + Math.random() * 14, speed: 3 + Math.min(5, score / 100) });
        }

        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(ship.x, ship.y, ship.w, ship.h);

        for (let i = meteors.length - 1; i >= 0; i--) {
          let m = meteors[i];
          m.y += m.speed;
          ctx.fillStyle = '#2563eb';
          ctx.fillRect(m.x, m.y, m.size, m.size);

          if (ship.x < m.x + m.size && ship.x + ship.w > m.x && ship.y < m.y + m.size && ship.y + ship.h > m.y) {
            ctx.fillStyle = '#3b82f6';
            ctx.font = 'bold 26px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('CRASHED!', 200, 200);
            return;
          }
          if (m.y > cv.height) {
            meteors.splice(i, 1);
            updateScore(score + 5);
          }
        }
        gameLoop = requestAnimationFrame(draw);
      }
      draw();
    }
  },

  // --- SLOT 4: WHACK-A-PIXEL ---
  {
    title: "Whack-a-Pixel",
    hint: "Click the lit blue squares quickly!",
    ready: true,
    url: "",
    start: function() {
      let activeHole = -1;
      let timeLeft = 30;
      const holes = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          holes.push({ x: 55 + c * 110, y: 65 + r * 105, size: 70 });
        }
      }

      function render() {
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = '#93c5fd';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`TIME LEFT: ${timeLeft}s`, 200, 30);

        holes.forEach((h, idx) => {
          ctx.fillStyle = idx === activeHole ? '#3b82f6' : '#0f1933';
          ctx.fillRect(h.x, h.y, h.size, h.size);
          ctx.strokeStyle = '#1e315c';
          ctx.strokeRect(h.x, h.y, h.size, h.size);
        });
      }

      cv.onmousedown = e => {
        if (timeLeft <= 0) return;
        const rect = cv.getBoundingClientRect();
        const mx = (e.clientX - rect.left) * (cv.width / rect.width);
        const my = (e.clientY - rect.top) * (cv.height / rect.height);
        if (activeHole !== -1) {
          const h = holes[activeHole];
          if (mx >= h.x && mx <= h.x + h.size && my >= h.y && my <= h.y + h.size) {
            updateScore(score + 10);
            activeHole = -1;
            render();
          }
        }
      };

      activeHole = Math.floor(Math.random() * 9);
      render();

      gameLoop = setInterval(() => {
        timeLeft--;
        if (timeLeft <= 0) {
          stopLoop();
          activeHole = -1;
          render();
          ctx.fillStyle = '#3b82f6';
          ctx.font = 'bold 26px sans-serif';
          ctx.fillText('TIME UP!', 200, 210);
          return;
        }
        activeHole = Math.floor(Math.random() * 9);
        render();
      }, 850);
    }
  },

  // --- SLOTS 5 TO 20 ---
  { title: "Empty Slot 5", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(5, this.title); } },
  { title: "Empty Slot 6", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(6, this.title); } },
  { title: "Empty Slot 7", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(7, this.title); } },
  { title: "Empty Slot 8", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(8, this.title); } },
  { title: "Empty Slot 9", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(9, this.title); } },
  { title: "Empty Slot 10", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(10, this.title); } },
  { title: "Empty Slot 11", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(11, this.title); } },
  { title: "Empty Slot 12", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(12, this.title); } },
  { title: "Empty Slot 13", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(13, this.title); } },
  { title: "Empty Slot 14", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(14, this.title); } },
  { title: "Empty Slot 15", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(15, this.title); } },
  { title: "Empty Slot 16", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(16, this.title); } },
  { title: "Empty Slot 17", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(17, this.title); } },
  { title: "Empty Slot 18", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(18, this.title); } },
  { title: "Empty Slot 19", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(19, this.title); } },
  { title: "Empty Slot 20", hint: "Click + Load Game File above to add a game", ready: false, url: "", start: function() { showEmptySlot(20, this.title); } }
];

function renderMenu() {
  if (!menuEl) return;
  const customSlots = getCustomSlots();
  menuEl.innerHTML = '';

  GAMES.forEach((game, idx) => {
    const custom = customSlots[idx];
    const displayTitle = custom ? custom.title : game.title;
    const isReady = Boolean(custom || game.customHtml || game.ready || (game.url && game.url.trim() !== ""));

    const btn = document.createElement('button');
    btn.className = `gbtn ${isReady ? 'ready' : 'empty'} ${idx === currentIndex ? 'active' : ''}`;
    const best = getBestScore(idx);
    btn.innerHTML = `<span>${idx + 1}. ${displayTitle}</span>` +
      (currentUser && best > 0 ? `<span class="btn-best">BEST: ${best}</span>` : '');
    btn.onclick = () => loadGame(idx);
    menuEl.appendChild(btn);
  });
}

function loadGame(idx) {
  currentIndex = idx;
  renderMenu();
  restart();
}

function restart() {
  stopLoop();
  updateScore(0);
  bestEl.textContent = `BEST: ${getBestScore(currentIndex)}`;

  const customSlots = getCustomSlots();
  const custom = customSlots[currentIndex];
  const game = GAMES[currentIndex];
  const displayTitle = custom ? custom.title : game.title;

  titleEl.textContent = `${currentIndex + 1}. ${displayTitle.toUpperCase()}`;
  hintEl.textContent = custom ? 'Custom loaded game file' : game.hint;

  if (custom && custom.html) {
    cv.style.display = 'none';
    frm.style.display = 'block';
    frm.removeAttribute('src');
    frm.srcdoc = custom.html;
  } else if (game.customHtml) {
    cv.style.display = 'none';
    frm.style.display = 'block';
    frm.removeAttribute('src');
    frm.srcdoc = game.customHtml;
  } else if (game.url && game.url.trim() !== "") {
    cv.style.display = 'none';
    frm.style.display = 'block';
    frm.removeAttribute('srcdoc');
    frm.src = game.url;
  } else {
    frm.style.display = 'none';
    frm.removeAttribute('srcdoc');
    frm.src = 'about:blank';
    cv.style.display = 'block';
    game.start();
  }
}

// =========================================================
// 6. INITIALIZE ON PAGE LOAD
// =========================================================
const savedUser = localStorage.getItem('pixelPlaygroundActiveUser');
if (savedUser && getUsersDB()[savedUser]) {
  currentUser = savedUser;
}
refreshPlayerUI();
loadGame(0);
