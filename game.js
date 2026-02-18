const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

// UI elements
const scoreEl = document.getElementById('score');
const highscoreEl = document.getElementById('highscore');
const overlayEl = document.getElementById('overlay');
const gameoverEl = document.getElementById('gameovertext');
const finalscoreEl = document.getElementById('finalscore');
const restarttextEl = document.getElementById('restarttext');
const menuEl = document.getElementById('menu');
const levelButtonsEl = document.getElementById('level-buttons');

let running = true;
let gameOver = false;
let inMenu = true;
let score = 0;
let highScore = parseInt(localStorage.getItem('gdHighScore') || '0');
let startTime = performance.now();
let selectedLevel = 1;

const groundY = H - 80;

const player = {
  x: 100,
  size: 40,
  y: groundY - 40,
  vy: 0,
  gravity: 0.6,
  jumpVel: -12.5,
  jumping: false,
  color: '#00e5ff',
  accentColor: '#0099cc',
  rotation: 0,
  onGround() { return this.y + this.size >= groundY - 1; }
};

const obstacles = [];
const particles = [];
const parallaxLayers = [
  { speed: 0.2, color: 'rgba(135, 206, 235, 0.3)' },
  { speed: 0.5, color: 'rgba(150, 200, 255, 0.2)' }
];
let spawnTimer = 0;
let speed = 6;
let difficulty = 0;
let bgScroll = 0;

// Audio context for sound effects
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(freq, duration, type = 'sine', volume = 0.3) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
  
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  
  osc.start(audioCtx.currentTime);
  osc.stop(audioCtx.currentTime + duration);
}

function jumpSound() { playSound(400, 0.1, 'sine', 0.2); }
function hitSound() { playSound(100, 0.2, 'triangle', 0.3); }
function scoreSound() { playSound(600, 0.05, 'sine', 0.15); }

function spawnObstacle() {
  const rand = Math.random();
  const difficultyMult = 1 + (selectedLevel - 1) * 0.3;
  const isRotating = Math.random() > 0.7;
  
  if (rand < 0.25) {
    // Spikes - black/red
    const spikeCount = 2 + Math.floor(Math.random() * (3 + selectedLevel));
    obstacles.push({
      x: W + 50,
      y: groundY - 50,
      w: 30 * spikeCount,
      h: 50,
      color: '#1a1a1a',
      accentColor: '#ff3333',
      type: 'spike',
      spikeCount: spikeCount,
      rotation: 0,
      rotSpeed: 0
    });
  } else if (rand < 0.65) {
    // Geometric blocks - dark with bright accents
    const blockTypes = [
      { w: 30 * difficultyMult, h: 60, color: '#1f1f1f', accent: '#ff006e' },
      { w: 60 * difficultyMult, h: 30, color: '#2a2a2a', accent: '#00d9ff' },
      { w: 25 * difficultyMult, h: 100, color: '#1f1f1f', accent: '#ffbe0b' },
      { w: 80 * difficultyMult, h: 25, color: '#252525', accent: '#00f5ff' },
      { w: 40 * difficultyMult, h: 45, color: '#1a1a1a', accent: '#ff006e' },
    ];
    const type = blockTypes[Math.floor(Math.random() * blockTypes.length)];
    obstacles.push({
      x: W + 50,
      y: groundY - type.h,
      w: type.w,
      h: type.h,
      color: type.color,
      accentColor: type.accent,
      type: 'block',
      rotation: 0,
      rotSpeed: isRotating ? (Math.random() - 0.5) * 4 : 0
    });
  } else {
    // Double cube obstacle
    const size = 30 + selectedLevel * 5;
    obstacles.push({
      x: W + 50,
      y: groundY - size,
      w: size,
      h: size,
      color: '#1f1f1f',
      accentColor: '#ff006e',
      type: 'block',
      rotation: 0,
      rotSpeed: isRotating ? (Math.random() - 0.5) * 3 : 0
    });
    obstacles.push({
      x: W + 50 + size + 15,
      y: groundY - size,
      w: size,
      h: size,
      color: '#252525',
      accentColor: '#00d9ff',
      type: 'block',
      rotation: 0,
      rotSpeed: isRotating ? (Math.random() - 0.5) * 3 : 0
    });
  }
}

function createParticle(x, y, vx, vy, color, life = 0.5) {
  particles.push({
    x, y, vx, vy, color,
    life, maxLife: life,
    size: 6 + Math.random() * 8
  });
}

function reset() {
  obstacles.length = 0;
  particles.length = 0;
  player.y = groundY - player.size;
  player.vy = 0;
  running = true;
  gameOver = false;
  score = 0;
  startTime = performance.now();
  speed = 5 + selectedLevel * 0.5; // Speed based on level
  difficulty = 0;
  spawnTimer = 0;
  overlayEl.classList.add('hidden');
  bgScroll = 0;
}

function showMenu() {
  menuEl.classList.remove('hidden');
  running = false;
  inMenu = true;
}

function update(dt) {
  if (!running) return;

  // Player physics with smoother jump
  player.vy += player.gravity;
  player.y += player.vy;
  
  // Rotation
  if (!player.onGround()) {
    player.rotation += player.vy * 0.02;
  } else {
    player.rotation = 0;
  }

  if (player.onGround()) {
    player.y = groundY - player.size;
    player.vy = 0;
    player.jumping = false;
  }

  // Spawn obstacles
  spawnTimer -= dt;
  const spawnRate = 1000 - Math.min(500, score * 5);
  if (spawnTimer <= 0) {
    spawnTimer = Math.max(400 - selectedLevel * 50, spawnRate);
    spawnObstacle();
  }

  // Update obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const ob = obstacles[i];
    ob.x -= speed;
    
    // Update rotation
    if (ob.rotSpeed) {
      ob.rotation += ob.rotSpeed;
    }

    // Remove off-screen
    if (ob.x + ob.w < 0) {
      obstacles.splice(i, 1);
      score += 2;
      difficulty = score;
      scoreSound();
      continue;
    }

    // Collision detection with better accuracy
    const playerLeft = player.x + 5;
    const playerRight = player.x + player.size - 5;
    const playerTop = player.y + 5;
    const playerBottom = player.y + player.size - 5;

    const obstacleLeft = ob.x;
    const obstacleRight = ob.x + ob.w;
    const obstacleTop = ob.y;
    const obstacleBottom = ob.y + ob.h;

    if (playerLeft < obstacleRight && playerRight > obstacleLeft && 
        playerTop < obstacleBottom && playerBottom > obstacleTop) {
      running = false;
      gameOver = true;
      hitSound();
      
      if (score > highScore) {
        highScore = score;
        localStorage.setItem('gdHighScore', highScore);
      }
      
      // Explosion particles
      for (let j = 0; j < 25; j++) {
        const angle = (j / 25) * Math.PI * 2;
        const v = 4 + Math.random() * 6;
        createParticle(
          player.x + player.size / 2,
          player.y + player.size / 2,
          Math.cos(angle) * v,
          Math.sin(angle) * v,
          j % 2 === 0 ? '#00e5ff' : '#ff006e',
          1.0
        );
      }
    }
  }

  // Update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.25;
    p.life -= dt / 1000;

    if (p.life <= 0) particles.splice(i, 1);
  }

  // Increase speed slightly with score
  speed = (5 + selectedLevel * 0.5) + Math.min(2.5, score * 0.015);
}

function rectsOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
  return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
}

function drawBackground() {
  // Dark gradient background with purple/blue tint
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#1a0033');
  bgGrad.addColorStop(0.3, '#2d0052');
  bgGrad.addColorStop(0.6, '#1a0033');
  bgGrad.addColorStop(1, '#0d001a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);
  
  // Animated grid pattern
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.15)';
  ctx.lineWidth = 1;
  for (let i = 0; i < W; i += 50) {
    ctx.beginPath();
    ctx.moveTo(i - (bgScroll % 50), 0);
    ctx.lineTo(i - (bgScroll % 50), groundY);
    ctx.stroke();
  }
  for (let j = 0; j < groundY; j += 50) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(W, j);
    ctx.stroke();
  }
  
  // Horizon line with glow - brighter
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 15;
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.6)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, groundY - 2);
  ctx.lineTo(W, groundY - 2);
  ctx.stroke();
  ctx.shadowColor = 'transparent';

  // Ground - gradient darker
  const groundGrad = ctx.createLinearGradient(0, groundY, 0, H);
  groundGrad.addColorStop(0, '#1a0033');
  groundGrad.addColorStop(0.5, '#2d0052');
  groundGrad.addColorStop(1, '#0d001a');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, groundY, W, H - groundY);
  
  // Ground line details - magenta
  ctx.strokeStyle = 'rgba(255, 0, 127, 0.2)';
  ctx.lineWidth = 1;
  for (let i = 0; i < W; i += 25) {
    ctx.beginPath();
    ctx.moveTo(i - (bgScroll % 25), groundY);
    ctx.lineTo(i - (bgScroll % 25), groundY + 10);
    ctx.stroke();
  }
  
  // Decorative corners - neon purple
  ctx.strokeStyle = 'rgba(100, 0, 200, 0.3)';
  ctx.lineWidth = 2;
  ctx.strokeRect(5, 5, W - 10, groundY - 10);

  bgScroll += speed * 0.3;
}

function drawCloud(x, y, size) {
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.arc(x + size * 0.6, y - size * 0.2, size * 0.7, 0, Math.PI * 2);
  ctx.arc(x + size * 1.2, y, size * 0.6, 0, Math.PI * 2);
  ctx.fill();
}

function draw() {
  // Background
  drawBackground();

  // Obstacles with better rendering
  obstacles.forEach(ob => {
    ctx.save();
    
    if (ob.rotSpeed) {
      ctx.translate(ob.x + ob.w / 2, ob.y + ob.h / 2);
      ctx.rotate(ob.rotation);
      ctx.translate(-(ob.x + ob.w / 2), -(ob.y + ob.h / 2));
    }
    
    if (ob.type === 'spike') {
      // Draw spikes with dark style
      for (let i = 0; i < ob.spikeCount; i++) {
        const sx = ob.x + (i * 30) + 15;
        const sy = ob.y;
        
        // Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.beginPath();
        ctx.moveTo(sx - 12, sy + 50);
        ctx.lineTo(sx + 12, sy + 50);
        ctx.lineTo(sx + 2, sy + 5);
        ctx.closePath();
        ctx.fill();
        
        // Spike body
        ctx.fillStyle = ob.color;
        ctx.beginPath();
        ctx.moveTo(sx - 12, sy + 50);
        ctx.lineTo(sx + 12, sy + 50);
        ctx.lineTo(sx, sy);
        ctx.closePath();
        ctx.fill();
        
        // Accent highlight
        ctx.fillStyle = ob.accentColor;
        ctx.beginPath();
        ctx.moveTo(sx - 3, sy + 45);
        ctx.lineTo(sx, sy + 15);
        ctx.lineTo(sx + 2, sy + 40);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Geometric blocks - dark with neon accents
      const blockGrad = ctx.createLinearGradient(ob.x, ob.y, ob.x + ob.w, ob.y);
      blockGrad.addColorStop(0, ob.color);
      blockGrad.addColorStop(1, '#0a0a0a');
      
      ctx.fillStyle = blockGrad;
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
      
      // 3D Shadow effect
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(ob.x, ob.y + ob.h, ob.w, 12);
      
      // Neon accent border
      ctx.strokeStyle = ob.accentColor;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.7;
      ctx.strokeRect(ob.x + 1, ob.y + 1, ob.w - 2, ob.h - 2);
      ctx.globalAlpha = 1;
    }
    
    ctx.restore();
  });

  // Player - cyan cube with neon effect
  ctx.save();
  ctx.translate(player.x + player.size / 2, player.y + player.size / 2);
  ctx.rotate(player.rotation);
  
  // Main cube
  const playerGrad = ctx.createLinearGradient(-player.size / 2, -player.size / 2, player.size / 2, player.size / 2);
  playerGrad.addColorStop(0, player.color);
  playerGrad.addColorStop(0.5, player.accentColor);
  playerGrad.addColorStop(1, '#00668f');
  
  ctx.fillStyle = playerGrad;
  ctx.fillRect(-player.size / 2, -player.size / 2, player.size, player.size);
  
  // Neon glow border
  ctx.shadowColor = player.color;
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = player.color;
  ctx.lineWidth = 2;
  ctx.strokeRect(-player.size / 2, -player.size / 2, player.size, player.size);
  
  // Inner highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.fillRect(-player.size / 2 + 4, -player.size / 2 + 4, player.size - 8, 8);
  
  // Eyes - neon
  ctx.fillStyle = player.accentColor;
  ctx.shadowColor = player.color;
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.arc(-8, -5, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(8, -5, 4, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.shadowColor = 'transparent';
  ctx.restore();

  // Player shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.beginPath();
  ctx.ellipse(player.x + player.size / 2, groundY + 5, player.size * 0.6, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Particles with different colors
  particles.forEach(p => {
    ctx.globalAlpha = p.life / p.maxLife;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 5;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  });
  ctx.globalAlpha = 1;
  ctx.shadowColor = 'transparent';

  // Update UI
  scoreEl.textContent = `Skor: ${score}`;
  highscoreEl.textContent = `Parim: ${highScore}`;

  // Level indicator
  ctx.fillStyle = '#00e5ff';
  ctx.font = 'bold 18px Arial';
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 10;
  ctx.fillText(`📊 LEVEL ${selectedLevel}`, 12, 55);
  ctx.shadowColor = 'transparent';

  if (gameOver) {
    overlayEl.classList.remove('hidden');
    gameoverEl.textContent = '💥 MÄNG LÄBI 💥';
    finalscoreEl.textContent = `Sinu skor: ${score}`;
    restarttextEl.textContent = `Parim skor: ${highScore} | Vajuta SPACE uuesti alustamiseks`;
  }
}

let lastTime = performance.now();
function loop(t) {
  const dt = Math.min(t - lastTime, 33); // Cap at 30ms
  lastTime = t;

  update(dt);
  draw();
  requestAnimationFrame(loop);
}

// Controls
function jump() {
  if (player.onGround() && running) {
    player.vy = player.jumpVel;
    player.jumping = true;
    jumpSound();
  }
}

window.addEventListener('keydown', e => {
  if (e.code === 'Space') {
    e.preventDefault();
    if (gameOver) {
      showMenu();
    } else if (inMenu) {
      // Space doesn't start in menu
    } else {
      jump();
    }
  }
  if (e.key.toLowerCase() === 'r' && gameOver) {
    showMenu();
  }
  if (e.code === 'Escape') {
    showMenu();
  }
});

canvas.addEventListener('mousedown', () => {
  if (gameOver) showMenu();
  else if (!inMenu) jump();
});

canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  if (gameOver) showMenu();
  else if (!inMenu) jump();
}, { passive: false });

overlayEl.addEventListener('click', showMenu);

// Level select buttons
document.querySelectorAll('.level-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    selectedLevel = parseInt(btn.dataset.level);
    menuEl.classList.add('hidden');
    running = true;
    inMenu = false;
    reset();
  });
});

// Start with menu
highscoreEl.textContent = `Parim: ${highScore}`;
requestAnimationFrame(loop);
