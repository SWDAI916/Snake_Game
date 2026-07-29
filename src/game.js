// ============================================================
//  贪吃蛇大冒险 - 游戏核心逻辑
//  无限关卡 · 卡通风格 · Canvas 渲染
// ============================================================

// ---- 游戏配置 ----
const CONFIG = {
  GRID_SIZE: 18,           // 网格数量 (18x18)
  CELL_SIZE: 38,           // 每格像素大小
  CANVAS_SIZE: 684,        // 画布总尺寸 = 18 * 38
  INITIAL_SPEED: 220,      // 初始移动间隔(ms) — 调慢起步
  MIN_SPEED: 55,           // 最快移动间隔
  SPEED_DECREASE: 7,       // 每关减少的间隔
  FOODS_PER_LEVEL: 5,      // 每关需要吃的食物数
  OBSTACLE_LEVEL_INTERVAL: 2, // 每隔几关加障碍物
  OBSTACLES_PER_INTERVAL: 2,  // 每次加几个障碍物
  SPECIAL_FOOD_LEVEL: 3,   // 从第几关开始出现金星
  SPECIAL_FOOD_CHANCE: 0.35, // 吃普通食物后金星出现概率
  SPECIAL_FOOD_DURATION: 7000, // 金星存在时间(ms)
  SPECIAL_FOOD_POINTS: 50, // 金星分数
  NORMAL_FOOD_POINTS: 10,  // 普通食物分数
};

// ---- 画布 ----
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// ---- 游戏状态 ----
let gameState = 'MENU'; // MENU | PLAYING | PAUSED | GAME_OVER
let snake = [];
let direction = 'right';
let nextDirection = 'right';
let food = null;
let specialFood = null;
let obstacles = [];
let score = 0;
let highScore = parseInt(localStorage.getItem('snakeHighScore') || '0', 10);
let level = 1;
let foodsEaten = 0;
let speed = CONFIG.INITIAL_SPEED;
let lastMoveTime = 0;
let specialFoodSpawnTime = 0;
let particles = [];
let clouds = [];
let grassDecorations = [];
let screenShake = 0;
let foodPulse = 0;
let animationId = null;

// ---- UI 元素 ----
const ui = {
  highScore: document.getElementById('high-score'),
  level: document.getElementById('level'),
  score: document.getElementById('score'),
  menuScreen: document.getElementById('menu-screen'),
  pauseScreen: document.getElementById('pause-screen'),
  gameoverScreen: document.getElementById('gameover-screen'),
  startBtn: document.getElementById('start-btn'),
  resumeBtn: document.getElementById('resume-btn'),
  restartBtn: document.getElementById('restart-btn'),
  finalScore: document.getElementById('final-score'),
  finalLevel: document.getElementById('final-level'),
  finalHighScore: document.getElementById('final-high-score'),
  newRecord: document.getElementById('new-record-badge'),
  levelUpToast: document.getElementById('level-up-toast'),
  levelUpNum: document.getElementById('level-up-num'),
  errorOverlay: document.getElementById('error-overlay'),
  errorMessage: document.getElementById('error-message'),
  errorRestartBtn: document.getElementById('error-restart-btn'),
};

// ============================================================
//  音频系统 (Web Audio API - 无需外部文件)
// ============================================================
let audioCtx = null;

function initAudio() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(err => console.warn('Audio resume failed:', err));
    }
  } catch (err) {
    console.warn('initAudio failed:', err);
    audioCtx = null;
  }
}

function playTone(freq, duration, type = 'sine', volume = 0.15) {
  try {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (err) {
    console.warn('playTone failed:', err);
  }
}

function soundEat() {
  playTone(523, 0.1, 'square', 0.12);
  setTimeout(() => playTone(659, 0.1, 'square', 0.12), 60);
}

function soundSpecial() {
  playTone(659, 0.08, 'square', 0.12);
  setTimeout(() => playTone(784, 0.08, 'square', 0.12), 50);
  setTimeout(() => playTone(988, 0.12, 'square', 0.12), 100);
}

function soundLevelUp() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((n, i) => setTimeout(() => playTone(n, 0.15, 'triangle', 0.15), i * 80));
}

function soundGameOver() {
  const notes = [400, 350, 300, 200];
  notes.forEach((n, i) => setTimeout(() => playTone(n, 0.2, 'sawtooth', 0.12), i * 120));
}

// ============================================================
//  初始化装饰元素
// ============================================================

// 离屏背景 canvas — 预渲染静态背景，避免每帧重复绘制 300+ 个矩形
let bgCanvas = null;

function initBackgroundCache() {
  bgCanvas = document.createElement('canvas');
  bgCanvas.width = CONFIG.CANVAS_SIZE;
  bgCanvas.height = CONFIG.CANVAS_SIZE;
  const bgCtx = bgCanvas.getContext('2d');

  // 草地渐变
  const grad = bgCtx.createLinearGradient(0, 0, 0, CONFIG.CANVAS_SIZE);
  grad.addColorStop(0, '#7ec850');
  grad.addColorStop(0.5, '#6ab842');
  grad.addColorStop(1, '#5aa838');
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, CONFIG.CANVAS_SIZE, CONFIG.CANVAS_SIZE);

  // 草地纹理 - 深色小点
  bgCtx.fillStyle = 'rgba(74, 138, 56, 0.25)';
  for (let i = 0; i < CONFIG.GRID_SIZE; i++) {
    for (let j = 0; j < CONFIG.GRID_SIZE; j++) {
      if ((i + j) % 2 === 0) {
        bgCtx.fillRect(i * CONFIG.CELL_SIZE, j * CONFIG.CELL_SIZE,
          CONFIG.CELL_SIZE, CONFIG.CELL_SIZE);
      }
    }
  }

  // 草地装饰 (小花和小草) — 预渲染
  grassDecorations.forEach(d => {
    if (d.type === 'flower') {
      bgCtx.fillStyle = d.color;
      for (let a = 0; a < 5; a++) {
        const angle = (a / 5) * Math.PI * 2;
        bgCtx.beginPath();
        bgCtx.arc(
          d.x + Math.cos(angle) * d.size,
          d.y + Math.sin(angle) * d.size,
          d.size * 0.7, 0, Math.PI * 2
        );
        bgCtx.fill();
      }
      bgCtx.fillStyle = '#ffd93d';
      bgCtx.beginPath();
      bgCtx.arc(d.x, d.y, d.size * 0.6, 0, Math.PI * 2);
      bgCtx.fill();
    } else {
      bgCtx.strokeStyle = 'rgba(60, 120, 40, 0.4)';
      bgCtx.lineWidth = 2;
      bgCtx.beginPath();
      bgCtx.moveTo(d.x, d.y);
      bgCtx.lineTo(d.x - d.size, d.y - d.size * 1.5);
      bgCtx.moveTo(d.x, d.y);
      bgCtx.lineTo(d.x, d.y - d.size * 2);
      bgCtx.moveTo(d.x, d.y);
      bgCtx.lineTo(d.x + d.size, d.y - d.size * 1.5);
      bgCtx.stroke();
    }
  });
}

function initDecorations() {
  // 云朵
  clouds = [];
  for (let i = 0; i < 4; i++) {
    clouds.push({
      x: Math.random() * CONFIG.CANVAS_SIZE,
      y: 20 + Math.random() * 80,
      size: 30 + Math.random() * 30,
      speed: 0.15 + Math.random() * 0.2,
      opacity: 0.3 + Math.random() * 0.2,
    });
  }
  // 草地装饰 (小花和小草)
  grassDecorations = [];
  for (let i = 0; i < 20; i++) {
    grassDecorations.push({
      x: Math.random() * CONFIG.CANVAS_SIZE,
      y: Math.random() * CONFIG.CANVAS_SIZE,
      type: Math.random() > 0.5 ? 'flower' : 'grass',
      color: ['#ff6b9d', '#ffd93d', '#ff8c42', '#a78bfa'][Math.floor(Math.random() * 4)],
      size: 3 + Math.random() * 3,
    });
  }
  // 预渲染静态背景
  initBackgroundCache();
}

// ============================================================
//  绘制函数
// ============================================================

// 圆角矩形辅助
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// 绘制背景（使用离屏 canvas 预渲染，每帧只需 1 次 drawImage + 4 朵云）
function drawBackground() {
  // 绘制预渲染的静态背景
  if (bgCanvas) {
    ctx.drawImage(bgCanvas, 0, 0);
  } else {
    // 兜底：如果离屏 canvas 未初始化
    ctx.fillStyle = '#6ab842';
    ctx.fillRect(0, 0, CONFIG.CANVAS_SIZE, CONFIG.CANVAS_SIZE);
  }

  // 云朵（动态部分）
  clouds.forEach(c => {
    ctx.fillStyle = `rgba(255, 255, 255, ${c.opacity})`;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.size, 0, Math.PI * 2);
    ctx.arc(c.x + c.size * 0.7, c.y, c.size * 0.8, 0, Math.PI * 2);
    ctx.arc(c.x - c.size * 0.6, c.y + c.size * 0.1, c.size * 0.7, 0, Math.PI * 2);
    ctx.arc(c.x + c.size * 0.3, c.y - c.size * 0.4, c.size * 0.6, 0, Math.PI * 2);
    ctx.fill();

    c.x += c.speed;
    if (c.x > CONFIG.CANVAS_SIZE + c.size * 2) {
      c.x = -c.size * 2;
      c.y = 20 + Math.random() * 80;
    }
  });
}

// 绘制蛇
function drawSnake() {
  if (!snake || snake.length === 0) return;
  for (let i = snake.length - 1; i >= 0; i--) {
    const seg = snake[i];
    const x = seg.x * CONFIG.CELL_SIZE;
    const y = seg.y * CONFIG.CELL_SIZE;
    const cs = CONFIG.CELL_SIZE;
    const isHead = i === 0;
    const pad = 2;

    // 蛇身阴影
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    roundRect(x + pad + 2, y + pad + 2, cs - pad * 2, cs - pad * 2, 10);
    ctx.fill();

    if (isHead) {
      drawSnakeHead(x, y, cs);
    } else {
      // 蛇身 - 渐变橙色
      const bodyGrad = ctx.createLinearGradient(x, y, x, y + cs);
      const shade = Math.max(0.7, 1 - i * 0.015);
      bodyGrad.addColorStop(0, `rgb(${Math.round(255 * shade)}, ${Math.round(170 * shade)}, ${Math.round(60 * shade)})`);
      bodyGrad.addColorStop(1, `rgb(${Math.round(230 * shade)}, ${Math.round(130 * shade)}, ${Math.round(35 * shade)})`);
      ctx.fillStyle = bodyGrad;
      roundRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2, 10);
      ctx.fill();

      // 高光
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      roundRect(x + pad + 3, y + pad + 3, cs - pad * 2 - 8, 5, 3);
      ctx.fill();

      // 鳞片小点
      ctx.fillStyle = 'rgba(180, 90, 20, 0.3)';
      ctx.beginPath();
      ctx.arc(x + cs / 2, y + cs / 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// 绘制蛇头 (带眼睛和舌头)
function drawSnakeHead(x, y, cs) {
  const pad = 2;

  // 头部主体
  const headGrad = ctx.createLinearGradient(x, y, x, y + cs);
  headGrad.addColorStop(0, '#ffb84d');
  headGrad.addColorStop(1, '#e07b1f');
  ctx.fillStyle = headGrad;
  roundRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2, 12);
  ctx.fill();

  // 高光
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(x + pad + 3, y + pad + 3, cs - pad * 2 - 8, 6, 4);
  ctx.fill();

  // 根据方向绘制眼睛
  const cx = x + cs / 2;
  const cy = y + cs / 2;
  let eyeOffsetX1, eyeOffsetY1, eyeOffsetX2, eyeOffsetY2;
  let tongueX, tongueY;

  // 防御：direction 可能未初始化
  const dir = direction || 'right';

  switch (dir) {
    case 'right':
      eyeOffsetX1 = cs * 0.22; eyeOffsetY1 = -cs * 0.18;
      eyeOffsetX2 = cs * 0.22; eyeOffsetY2 = cs * 0.18;
      tongueX = cx + cs * 0.45; tongueY = cy;
      break;
    case 'left':
      eyeOffsetX1 = -cs * 0.22; eyeOffsetY1 = -cs * 0.18;
      eyeOffsetX2 = -cs * 0.22; eyeOffsetY2 = cs * 0.18;
      tongueX = cx - cs * 0.45; tongueY = cy;
      break;
    case 'up':
      eyeOffsetX1 = -cs * 0.18; eyeOffsetY1 = -cs * 0.22;
      eyeOffsetX2 = cs * 0.18; eyeOffsetY2 = -cs * 0.22;
      tongueX = cx; tongueY = cy - cs * 0.45;
      break;
    case 'down':
      eyeOffsetX1 = -cs * 0.18; eyeOffsetY1 = cs * 0.22;
      eyeOffsetX2 = cs * 0.18; eyeOffsetY2 = cs * 0.22;
      tongueX = cx; tongueY = cy + cs * 0.45;
      break;
    default:
      eyeOffsetX1 = cs * 0.22; eyeOffsetY1 = -cs * 0.18;
      eyeOffsetX2 = cs * 0.22; eyeOffsetY2 = cs * 0.18;
      tongueX = cx + cs * 0.45; tongueY = cy;
      break;
  }

  // 瞳孔偏移基于 dir
  const pupilOffX = dir === 'right' ? 1.5 : dir === 'left' ? -1.5 : 0;
  const pupilOffY = dir === 'down' ? 1.5 : dir === 'up' ? -1.5 : 0;

  // 眼白
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx + eyeOffsetX1, cy + eyeOffsetY1, 5, 0, Math.PI * 2);
  ctx.arc(cx + eyeOffsetX2, cy + eyeOffsetY2, 5, 0, Math.PI * 2);
  ctx.fill();

  // 瞳孔
  ctx.fillStyle = '#1a1a2e';
  ctx.beginPath();
  ctx.arc(cx + eyeOffsetX1 + pupilOffX, cy + eyeOffsetY1 + pupilOffY, 2.5, 0, Math.PI * 2);
  ctx.arc(cx + eyeOffsetX2 + pupilOffX, cy + eyeOffsetY2 + pupilOffY, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // 眼睛高光
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx + eyeOffsetX1 + pupilOffX + 1, cy + eyeOffsetY1 + pupilOffY - 1, 0.8, 0, Math.PI * 2);
  ctx.arc(cx + eyeOffsetX2 + pupilOffX + 1, cy + eyeOffsetY2 + pupilOffY - 1, 0.8, 0, Math.PI * 2);
  ctx.fill();

  // 舌头 (偶尔吐出)
  if (Math.floor(Date.now() / 300) % 3 === 0) {
    ctx.strokeStyle = '#ff4757';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tongueX - pupilOffX * 8, tongueY - pupilOffY * 8);
    ctx.lineTo(tongueX, tongueY);
    // 分叉
    const forkLen = 4;
    const perpX = pupilOffY * 3;
    const perpY = pupilOffX * 3;
    ctx.moveTo(tongueX, tongueY);
    ctx.lineTo(tongueX + perpX, tongueY + perpY);
    ctx.moveTo(tongueX, tongueY);
    ctx.lineTo(tongueX - perpX, tongueY - perpY);
    ctx.stroke();
  }
}

// 绘制普通食物 (卡通苹果)
function drawFood() {
  if (!food) return;
  const x = food.x * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
  const y = food.y * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
  const pulse = 1 + Math.sin(foodPulse) * 0.08;
  const r = CONFIG.CELL_SIZE * 0.38 * pulse;

  // 阴影
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.9, r * 0.9, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // 苹果主体
  const appleGrad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  appleGrad.addColorStop(0, '#ff6b6b');
  appleGrad.addColorStop(0.6, '#e83838');
  appleGrad.addColorStop(1, '#c0252a');
  ctx.fillStyle = appleGrad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // 苹果高光
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.35, r * 0.25, r * 0.15, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // 叶子
  ctx.fillStyle = '#4caf50';
  ctx.save();
  ctx.translate(x + r * 0.2, y - r * 0.85);
  ctx.rotate(-0.3);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.4, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 叶脉
  ctx.strokeStyle = 'rgba(30,100,30,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.2, y - r * 0.85);
  ctx.lineTo(x + r * 0.5, y - r * 0.95);
  ctx.stroke();

  // 茎
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.8);
  ctx.lineTo(x + r * 0.1, y - r * 1.05);
  ctx.stroke();
}

// 绘制金星食物
function drawSpecialFood() {
  if (!specialFood) return;
  const x = specialFood.x * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
  const y = specialFood.y * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
  const elapsed = Date.now() - specialFoodSpawnTime;
  const remaining = CONFIG.SPECIAL_FOOD_DURATION - elapsed;
  const blink = remaining < 2000 ? (Math.floor(Date.now() / 200) % 2 === 0) : true;
  if (!blink) return;

  const pulse = 1 + Math.sin(foodPulse * 2) * 0.15;
  const r = CONFIG.CELL_SIZE * 0.4 * pulse;

  // 光环
  ctx.fillStyle = 'rgba(255, 215, 0, 0.2)';
  ctx.beginPath();
  ctx.arc(x, y, r * 1.6, 0, Math.PI * 2);
  ctx.fill();

  // 星星
  ctx.fillStyle = '#ffd700';
  ctx.strokeStyle = '#e6a817';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 中心高光
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(x - r * 0.2, y - r * 0.2, r * 0.15, 0, Math.PI * 2);
  ctx.fill();

  // 闪烁粒子
  if (Math.random() > 0.5) {
    particles.push({
      x: x + (Math.random() - 0.5) * r * 3,
      y: y + (Math.random() - 0.5) * r * 3,
      vx: 0,
      vy: 0,
      life: 0.5,
      maxLife: 0.5,
      color: '#ffd700',
      size: 2,
      isSparkle: true,
    });
  }
}

// 绘制障碍物 (卡通石头)
function drawObstacles() {
  obstacles.forEach(obs => {
    const x = obs.x * CONFIG.CELL_SIZE;
    const y = obs.y * CONFIG.CELL_SIZE;
    const cs = CONFIG.CELL_SIZE;
    const pad = 3;

    // 阴影
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    roundRect(x + pad + 2, y + pad + 2, cs - pad * 2, cs - pad * 2, 8);
    ctx.fill();

    // 石头主体
    const rockGrad = ctx.createLinearGradient(x, y, x, y + cs);
    rockGrad.addColorStop(0, '#a0a0a8');
    rockGrad.addColorStop(0.5, '#888890');
    rockGrad.addColorStop(1, '#666670');
    ctx.fillStyle = rockGrad;
    roundRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2, 8);
    ctx.fill();

    // 石头纹理斑点
    ctx.fillStyle = 'rgba(60,60,70,0.3)';
    ctx.beginPath();
    ctx.arc(x + cs * 0.3, y + cs * 0.35, 2, 0, Math.PI * 2);
    ctx.arc(x + cs * 0.7, y + cs * 0.6, 1.5, 0, Math.PI * 2);
    ctx.arc(x + cs * 0.5, y + cs * 0.7, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(x + pad + 3, y + pad + 3, cs - pad * 2 - 8, 4, 2);
    ctx.fill();
  });
}

// 绘制粒子
function drawParticles() {
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 0.016;
    if (p.life <= 0) return; // 防御：递减后可能为负，跳过已死亡粒子
    if (!p.isSparkle) {
      p.vy += 0.3; // 重力
      p.vx *= 0.98;
    }
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.5, p.size * alpha), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

// 创建吃食物粒子效果
function spawnEatParticles(x, y, color) {
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const speed = 2 + Math.random() * 3;
    particles.push({
      x: x,
      y: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      life: 0.8,
      maxLife: 0.8,
      color: color,
      size: 3 + Math.random() * 2,
      isSparkle: false,
    });
  }
}

// ============================================================
//  游戏逻辑
// ============================================================

function isCellOccupied(x, y, excludeFood = false) {
  // 检查蛇身
  if (snake.some(s => s.x === x && s.y === y)) return true;
  // 检查障碍物
  if (obstacles.some(o => o.x === x && o.y === y)) return true;
  // 检查食物
  if (!excludeFood) {
    if (food && food.x === x && food.y === y) return true;
    if (specialFood && specialFood.x === x && specialFood.y === y) return true;
  }
  return false;
}

function getRandomEmptyCell() {
  let attempts = 0;
  while (attempts < 500) {
    const x = Math.floor(Math.random() * CONFIG.GRID_SIZE);
    const y = Math.floor(Math.random() * CONFIG.GRID_SIZE);
    if (!isCellOccupied(x, y)) {
      return { x, y };
    }
    attempts++;
  }
  return null;
}

function spawnFood() {
  // 临时清空食物引用，避免 getRandomEmptyCell 把当前食物位置当作占用
  const oldFood = food;
  food = null;
  const cell = getRandomEmptyCell();
  if (cell) {
    food = cell;
  } else {
    // 兜底：如果找不到空位，把食物放回原来的位置（理论上不会发生）
    food = oldFood;
    console.warn('spawnFood: no empty cell found, reusing old position');
  }
}

function spawnSpecialFood() {
  const cell = getRandomEmptyCell();
  if (cell) {
    specialFood = cell;
    specialFoodSpawnTime = Date.now();
  }
}

function addObstacles(count) {
  for (let i = 0; i < count; i++) {
    const cell = getRandomEmptyCell();
    if (cell) {
      // 确保障碍物不在蛇头正前方太近的位置
      const head = snake[0];
      const dist = Math.abs(cell.x - head.x) + Math.abs(cell.y - head.y);
      if (dist >= 3) {
        obstacles.push(cell);
      }
    }
  }
}

function updateScore() {
  ui.score.textContent = score;
  ui.level.textContent = level;
  ui.highScore.textContent = highScore;
}

function checkLevelUp() {
  const newLevel = Math.floor(foodsEaten / CONFIG.FOODS_PER_LEVEL) + 1;
  if (newLevel > level) {
    level = newLevel;
    speed = Math.max(CONFIG.MIN_SPEED, CONFIG.INITIAL_SPEED - (level - 1) * CONFIG.SPEED_DECREASE);

    // 添加障碍物
    if (level % CONFIG.OBSTACLE_LEVEL_INTERVAL === 0) {
      addObstacles(CONFIG.OBSTACLES_PER_INTERVAL);
    }

    soundLevelUp();
    showLevelUpToast(level);
    updateScore();
  }
}

function showLevelUpToast(lvl) {
  ui.levelUpNum.textContent = lvl;
  ui.levelUpToast.classList.remove('hidden');
  // 重置动画
  ui.levelUpToast.style.animation = 'none';
  void ui.levelUpToast.offsetWidth;
  ui.levelUpToast.style.animation = '';
  setTimeout(() => {
    ui.levelUpToast.classList.add('hidden');
  }, 1500);
}

function moveSnake() {
  // 防御：蛇数组为空时直接退出
  if (!snake || snake.length === 0) {
    console.warn('moveSnake: snake is empty, skipping');
    return;
  }

  direction = nextDirection;
  const head = { ...snake[0] };

  switch (direction) {
    case 'right': head.x++; break;
    case 'left': head.x--; break;
    case 'up': head.y--; break;
    case 'down': head.y++; break;
    default:
      console.warn('moveSnake: invalid direction', direction);
      return;
  }

  // 撞墙检测
  if (head.x < 0 || head.x >= CONFIG.GRID_SIZE ||
      head.y < 0 || head.y >= CONFIG.GRID_SIZE) {
    gameOver();
    return;
  }

  // 撞自己检测
  if (snake.some(s => s.x === head.x && s.y === head.y)) {
    gameOver();
    return;
  }

  // 撞障碍物检测
  if (obstacles.some(o => o.x === head.x && o.y === head.y)) {
    gameOver();
    return;
  }

  snake.unshift(head);

  // 吃普通食物
  if (food && head.x === food.x && head.y === food.y) {
    score += CONFIG.NORMAL_FOOD_POINTS;
    foodsEaten++;
    soundEat();
    const px = food.x * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
    const py = food.y * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
    spawnEatParticles(px, py, '#ff6b6b');
    spawnFood();
    checkLevelUp();

    // 随机生成金星
    if (level >= CONFIG.SPECIAL_FOOD_LEVEL && !specialFood &&
        Math.random() < CONFIG.SPECIAL_FOOD_CHANCE) {
      spawnSpecialFood();
    }
  }
  // 吃金星
  else if (specialFood && head.x === specialFood.x && head.y === specialFood.y) {
    score += CONFIG.SPECIAL_FOOD_POINTS;
    soundSpecial();
    const px = specialFood.x * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
    const py = specialFood.y * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
    spawnEatParticles(px, py, '#ffd700');
    specialFood = null;
    screenShake = 5;
  }
  // 没吃到食物 - 移除尾部
  else {
    snake.pop();
  }

  // 金星超时消失
  if (specialFood && Date.now() - specialFoodSpawnTime > CONFIG.SPECIAL_FOOD_DURATION) {
    specialFood = null;
  }

  updateScore();
}

function gameOver() {
  gameState = 'GAME_OVER';
  soundGameOver();
  screenShake = 12;

  // 更新最高分
  const isNewRecord = score > highScore;
  if (isNewRecord) {
    highScore = score;
    localStorage.setItem('snakeHighScore', String(highScore));
  }

  // 爆炸粒子效果
  const head = snake[0];
  const px = head.x * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
  const py = head.y * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE / 2;
  for (let i = 0; i < 30; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 5;
    particles.push({
      x: px, y: py,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3,
      life: 1.2,
      maxLife: 1.2,
      color: ['#ff6b6b', '#ffd93d', '#ff8c42'][Math.floor(Math.random() * 3)],
      size: 3 + Math.random() * 4,
      isSparkle: false,
    });
  }

  // 显示游戏结束界面
  setTimeout(() => {
    ui.finalScore.textContent = score;
    ui.finalLevel.textContent = level;
    ui.finalHighScore.textContent = highScore;
    if (isNewRecord) {
      ui.newRecord.classList.remove('hidden');
    } else {
      ui.newRecord.classList.add('hidden');
    }
    ui.gameoverScreen.classList.remove('hidden');
  }, 800);
}

// ============================================================
//  游戏循环 — 永不停摆
//  渲染和逻辑分离：一方出错不影响另一方
//  使用 setTimeout 而非 requestAnimationFrame，确保在所有环境下稳定运行
//  任何异常都只记录日志，绝不中断游戏循环
// ============================================================
let frameCount = 0;
let fpsTimer = 0;
let currentFPS = 0;

function gameLoop(timestamp) {
  // ---- 渲染阶段 ----
  try {
    ctx.save();

    // 屏幕震动
    if (screenShake > 0) {
      const sx = (Math.random() - 0.5) * screenShake;
      const sy = (Math.random() - 0.5) * screenShake;
      ctx.translate(sx, sy);
      screenShake *= 0.9;
      if (screenShake < 0.5) screenShake = 0;
    }

    // 清空画布
    ctx.clearRect(-20, -20, CONFIG.CANVAS_SIZE + 40, CONFIG.CANVAS_SIZE + 40);

    // 绘制背景
    drawBackground();

    // 绘制障碍物
    drawObstacles();

    // 绘制食物
    drawFood();
    drawSpecialFood();

    // 绘制蛇
    drawSnake();

    // 绘制粒子
    drawParticles();

    ctx.restore();
  } catch (renderErr) {
    console.error('[Snake Render Error]', renderErr && renderErr.message ? renderErr.message : String(renderErr));
    // 确保 canvas 状态恢复平衡
    try { ctx.restore(); } catch (e) { /* 忽略 */ }
  }

  // ---- 逻辑阶段（独立 try-catch）----
  try {
    // 更新脉冲
    foodPulse += 0.08;

    // 游戏逻辑更新
    if (gameState === 'PLAYING') {
      if (timestamp - lastMoveTime >= speed) {
        moveSnake();
        lastMoveTime = timestamp;
      }
    }
  } catch (logicErr) {
    console.error('[Snake Logic Error]', logicErr);
    // 逻辑出错时暂停游戏，但渲染继续
    gameState = 'PAUSED';
  }

  // ---- FPS 统计（调试用）----
  frameCount++;
  if (timestamp - fpsTimer >= 1000) {
    currentFPS = frameCount;
    frameCount = 0;
    fpsTimer = timestamp;
  }

  // ---- 永远调度下一帧（setTimeout 比 requestAnimationFrame 更可靠）----
  animationId = setTimeout(() => gameLoop(performance.now()), 1000 / 60);
}

// ============================================================
//  游戏控制
// ============================================================
function startGame() {
  initAudio();
  gameState = 'PLAYING';
  snake = [
    { x: 12, y: 12 },
    { x: 11, y: 12 },
    { x: 10, y: 12 },
    { x: 9, y: 12 },
  ];
  direction = 'right';
  nextDirection = 'right';
  food = null;
  specialFood = null;
  obstacles = [];
  score = 0;
  level = 1;
  foodsEaten = 0;
  speed = CONFIG.INITIAL_SPEED;
  lastMoveTime = 0;
  particles = [];
  screenShake = 0;

  spawnFood();
  updateScore();

  ui.menuScreen.classList.add('hidden');
  ui.pauseScreen.classList.add('hidden');
  ui.gameoverScreen.classList.add('hidden');
}

function pauseGame() {
  if (gameState === 'PLAYING') {
    gameState = 'PAUSED';
    ui.pauseScreen.classList.remove('hidden');
  }
}

function resumeGame() {
  if (gameState === 'PAUSED') {
    gameState = 'PLAYING';
    ui.pauseScreen.classList.add('hidden');
    lastMoveTime = performance.now();
  }
}

// ============================================================
//  输入处理
// ============================================================
const keyMap = {
  'ArrowUp': 'up', 'KeyW': 'up',
  'ArrowDown': 'down', 'KeyS': 'down',
  'ArrowLeft': 'left', 'KeyA': 'left',
  'ArrowRight': 'right', 'KeyD': 'right',
};

const oppositeDir = {
  'up': 'down', 'down': 'up', 'left': 'right', 'right': 'left'
};

document.addEventListener('keydown', (e) => {
  // 防止方向键滚动页面
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }

  // 菜单/游戏结束时按回车开始
  if ((gameState === 'MENU' || gameState === 'GAME_OVER') && e.code === 'Enter') {
    startGame();
    return;
  }

  // 空格暂停/继续
  if (e.code === 'Space') {
    if (gameState === 'PLAYING') pauseGame();
    else if (gameState === 'PAUSED') resumeGame();
    return;
  }

  // 方向控制
  if (gameState === 'PLAYING' && keyMap[e.code]) {
    const newDir = keyMap[e.code];
    // 不能直接反向（基于 nextDirection 判断，避免快速按键时反向穿身）
    if (newDir !== oppositeDir[nextDirection]) {
      nextDirection = newDir;
    }
  }
});

// ============================================================
//  触屏滑动控制（手机端）
// ============================================================
// 判断是否为触屏设备，是则给 body 加标记 class（用于 CSS 显示触屏专属 UI）
const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
if (isTouchDevice) {
  document.body.classList.add('touch-device');
}

const canvasWrapper = document.getElementById('canvas-wrapper');
let touchStartX = 0;
let touchStartY = 0;
let touchActive = false;
const SWIPE_THRESHOLD = 24; // 滑动判定阈值(px)，超过才算一次有效转向

canvasWrapper.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
  touchActive = true;
}, { passive: true });

canvasWrapper.addEventListener('touchmove', (e) => {
  if (!touchActive) return;
  e.preventDefault(); // 阻止页面跟着手指滚动
  if (gameState !== 'PLAYING') return;

  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;

  // 滑动距离不足，不判定
  if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;

  // 取滑动的主轴方向
  const newDir = Math.abs(dx) > Math.abs(dy)
    ? (dx > 0 ? 'right' : 'left')
    : (dy > 0 ? 'down' : 'up');

  // 与键盘一致的防反向逻辑
  if (newDir !== oppositeDir[nextDirection]) {
    nextDirection = newDir;
  }

  // 重置起点，让连续滑动能连续转向
  touchStartX = t.clientX;
  touchStartY = t.clientY;
}, { passive: false });

canvasWrapper.addEventListener('touchend', () => { touchActive = false; });
canvasWrapper.addEventListener('touchcancel', () => { touchActive = false; });

// 触屏暂停按钮：点击在 暂停/继续 间切换
const pauseBtn = document.getElementById('pause-btn');
if (pauseBtn) {
  pauseBtn.addEventListener('click', () => {
    if (gameState === 'PLAYING') pauseGame();
    else if (gameState === 'PAUSED') resumeGame();
  });
}

// 触屏设备：把操作提示文案换成触屏版
if (isTouchDevice) {
  const instructions = document.querySelector('.instructions');
  if (instructions) {
    instructions.innerHTML =
      '<p>👆 滑动屏幕控制方向</p>' +
      '<p>⏸️ 右上角按钮 暂停游戏</p>' +
      '<p>🍎 吃苹果得分 · ⭐ 金星加分</p>' +
      '<p>🪨 小心障碍物！</p>';
  }
  const bottomBar = document.getElementById('bottom-bar');
  if (bottomBar) {
    bottomBar.innerHTML = '<span>滑动屏幕移动 · 右上角按钮暂停</span>';
  }
}

// 按钮事件
ui.startBtn.addEventListener('click', startGame);
ui.resumeBtn.addEventListener('click', resumeGame);
ui.restartBtn.addEventListener('click', startGame);
if (ui.errorRestartBtn) {
  ui.errorRestartBtn.addEventListener('click', () => {
    if (ui.errorOverlay) ui.errorOverlay.classList.add('hidden');
    startGame();
  });
}

// ============================================================
//  启动
// ============================================================
initDecorations();
updateScore();
gameLoop(performance.now());

// ============================================================
//  临时自动测试机器人（仅 ?bot=1 时启用）
//  简化版：贪心寻路 + bot 模式食物直接生成在蛇前方
// ============================================================
const BOT_TEST = new URLSearchParams(window.location.search).has('bot');

let botMaxLevel = 0;
let botLogTimer = Date.now();
let botDeathCount = 0;

if (BOT_TEST) {
  // bot 模式：覆盖 spawnFood，把食物放在蛇头前方 1-3 格
  const _origSpawnFood = spawnFood;
  spawnFood = function() {
    if (snake.length === 0) { _origSpawnFood(); return; }
    const head = snake[0];
    const dirVec = { right: [1,0], left: [-1,0], up: [0,-1], down: [0,1] };
    const v = dirVec[direction] || [1,0];
    // 尝试在前方 1-5 格放食物
    for (let dist = 1; dist <= 5; dist++) {
      const fx = head.x + v[0] * dist;
      const fy = head.y + v[1] * dist;
      if (fx < 0 || fx >= CONFIG.GRID_SIZE || fy < 0 || fy >= CONFIG.GRID_SIZE) break;
      const occupied = snake.some(s => s.x === fx && s.y === fy) ||
                        obstacles.some(o => o.x === fx && o.y === fy);
      if (!occupied) {
        food = { x: fx, y: fy };
        return;
      }
    }
    // 兜底：随机
    _origSpawnFood();
  };

  setInterval(() => {
    if (gameState === 'MENU' || gameState === 'GAME_OVER') {
      if (gameState === 'GAME_OVER') botDeathCount++;
      startGame();
      return;
    }
    if (gameState !== 'PLAYING') return;
    if (snake.length === 0 || !food) return;

    // 简单贪心：朝食物方向走，不能反向
    const head = snake[0];
    const dirs = [
      { name: 'up', dx: 0, dy: -1 },
      { name: 'down', dx: 0, dy: 1 },
      { name: 'left', dx: -1, dy: 0 },
      { name: 'right', dx: 1, dy: 0 },
    ];
    const safe = [];
    for (const d of dirs) {
      if (d.name === oppositeDir[nextDirection]) continue;
      const nx = head.x + d.dx, ny = head.y + d.dy;
      if (nx < 0 || nx >= CONFIG.GRID_SIZE || ny < 0 || ny >= CONFIG.GRID_SIZE) continue;
      if (snake.some(s => s.x === nx && s.y === ny)) continue;
      if (obstacles.some(o => o.x === nx && o.y === ny)) continue;
      safe.push({ name: d.name, dist: Math.abs(nx - food.x) + Math.abs(ny - food.y) });
    }
    if (safe.length > 0) {
      nextDirection = safe.reduce((a, b) => a.dist <= b.dist ? a : b).name;
    }

    if (Date.now() - botLogTimer >= 5000) {
      botLogTimer = Date.now();
      if (level > botMaxLevel) botMaxLevel = level;
      console.log(`[Bot] FPS=${currentFPS} state=${gameState} score=${score} level=${level} maxLevel=${botMaxLevel} deaths=${botDeathCount} snakeLen=${snake.length} obstacles=${obstacles.length} food=${food ? '('+food.x+','+food.y+')' : 'null'}`);
    }
  }, 100);
  console.log('[Bot] Test bot started (greedy + front-spawn)');
}
