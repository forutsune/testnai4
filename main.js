const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// --- 【重要】ここを自分の環境に書き換えてください ---
const GITHUB_USER = 'forutsune';
const GITHUB_REPO = 'testnai4';
// ----------------------------------------------

const API_URL = `https://api.github.com/repos/${GITHUB_USER}/${GITHUB_REPO}/contents/characters`;

window.characterDb = {};
let characterNames = [];
let charIndex = 0;
let frameIndex = 0;
let lastUpdateTime = 0;
const fps = 10;

// デバッグログ用
let debugLogs = [];
const MAX_LOGS = 5;

const bgImage = new Image();
bgImage.src = 'background.png';

const buttons = {
    left:  { x: 20,  y: 200, w: 60, h: 80, text: "＜" },
    right: { x: 560, y: 200, w: 60, h: 80, text: "＞" }
};

// ログを画面右下に追加する関数
function addLog(msg) {
    console.log(msg);
    debugLogs.push(msg);
    if (debugLogs.length > MAX_LOGS) debugLogs.shift();
}

// GitHubからフォルダ一覧を取得
async function fetchCharacterNames() {
    addLog("API: フォルダ確認中...");
    try {
        const response = await fetch(API_URL);
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("API取得失敗");
        const names = data.filter(item => item.type === 'dir').map(item => item.name);
        addLog(`API: ${names.length}人発見`);
        return names;
    } catch (e) {
        addLog("API: エラー発生");
        return ['shinji', 'reiya', 'makoto']; // 失敗時のバックアップ
    }
}

// 初期化と一括ロード
async function initGame() {
    characterNames = await fetchCharacterNames();
    
    for (const name of characterNames) {
        addLog(`LOAD: ${name}...`);
        await new Promise((resolve) => {
            const script = document.createElement('script');
            script.src = `characters/${name}/data.js`;
            script.onload = () => {
                const data = window.characterDb[name];
                if (data && data.animations.idle) {
                    const img = new Image();
                    img.onload = () => {
                        data.animations.idle.image = img;
                        addLog(`${name} OK`);
                        resolve();
                    };
                    img.onerror = () => {
                        addLog(`${name} IMG-ERR`);
                        resolve();
                    };
                    img.src = data.animations.idle.imagePath;
                } else {
                    addLog(`${name} DATA-ERR`);
                    resolve();
                }
            };
            script.onerror = () => {
                addLog(`${name} JS-ERR`);
                resolve();
            };
            document.head.appendChild(script);
        });
    }
    addLog("READY!");
    requestAnimationFrame(gameLoop);
}

// 操作
function handlePress(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * (640 / rect.width);
    const y = (clientY - rect.top) * (480 / rect.height);

    if (x >= buttons.left.x && x <= buttons.left.x + buttons.left.w &&
        y >= buttons.left.y && y <= buttons.left.y + buttons.left.h) {
        charIndex = (charIndex - 1 + characterNames.length) % characterNames.length;
    }
    if (x >= buttons.right.x && x <= buttons.right.x + buttons.right.w &&
        y >= buttons.right.y && y <= buttons.right.y + buttons.right.h) {
        charIndex = (charIndex + 1) % characterNames.length;
    }
}

canvas.addEventListener('mousedown', e => handlePress(e.clientX, e.clientY));
canvas.addEventListener('touchstart', e => {
    handlePress(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: true });

// ループ
function gameLoop(timestamp) {
    if (timestamp - lastUpdateTime > 1000 / fps) {
        frameIndex++;
        lastUpdateTime = timestamp;
    }

    ctx.clearRect(0, 0, 640, 480);
    if (bgImage.complete) ctx.drawImage(bgImage, 0, 0, 640, 480);

    const currentId = characterNames[charIndex];
    const data = window.characterDb[currentId];

    if (data && data.animations.idle.image) {
        const anim = data.animations.idle;
        const currentFrame = frameIndex % anim.frameCount;
        
        ctx.fillStyle = "white";
        ctx.font = "bold 32px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(data.name, 320, 80);
        
        ctx.drawImage(anim.image, currentFrame * 64, 0, 64, 64, 192, 120, 256, 256);
    }

    // ボタン描画
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    [buttons.left, buttons.right].forEach(btn => {
        ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
        ctx.fillStyle = "white";
        ctx.font = "bold 40px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(btn.text, btn.x + btn.w/2, btn.y + btn.h/2 + 15);
    });

    // --- デバッグログ描画（右下・赤文字） ---
    ctx.fillStyle = "red";
    ctx.font = "14px monospace";
    ctx.textAlign = "right";
    debugLogs.forEach((log, index) => {
        const y = 460 - (debugLogs.length - 1 - index) * 20;
        ctx.fillText(log, 620, y);
    });

    requestAnimationFrame(gameLoop);
}

initGame();