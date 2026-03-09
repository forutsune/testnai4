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

const bgImage = new Image();
bgImage.src = 'background.png';

const buttons = {
    left:  { x: 20,  y: 200, w: 60, h: 80, text: "＜" },
    right: { x: 560, y: 200, w: 60, h: 80, text: "＞" }
};

// 1. GitHub APIからフォルダ名一覧を取得
async function fetchCharacterNames() {
    try {
        const response = await fetch(API_URL);
        const data = await response.json();
        // フォルダのみを抽出して名前を返す
        return data.filter(item => item.type === 'dir').map(item => item.name);
    } catch (e) {
        console.error("キャラ名簿の取得に失敗:", e);
        return []; 
    }
}

// 2. 名簿をもとに各フォルダのdata.jsを順次読み込む
async function initGame() {
    characterNames = await fetchCharacterNames();
    
    for (const name of characterNames) {
        await new Promise((resolve) => {
            const script = document.createElement('script');
            script.src = `characters/${name}/data.js`;
            script.onload = () => {
                // data.js実行後、画像オブジェクトを作成して読み込む
                const data = window.characterDb[name];
                if (data && data.animations.idle) {
                    const img = new Image();
                    img.onload = resolve;
                    img.onerror = resolve;
                    img.src = data.animations.idle.imagePath;
                    data.animations.idle.image = img;
                } else {
                    resolve();
                }
            };
            script.onerror = resolve;
            document.head.appendChild(script);
        });
    }
    requestAnimationFrame(gameLoop);
}

// 3. 操作イベント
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

// 4. ループ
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
        
        // 4倍サイズ（256px）で描画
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

    requestAnimationFrame(gameLoop);
}

initGame();