// キャラクターデータの読み込み（パスに注意してください）
import { characterData as initialPlayer } from './characters/makoto/data.js';

let player = initialPlayer;
let currentCharacterId = 'makoto';
let loadToken = 0;

// main.js の最初の方
async function initSelector() {
    try {
        // GitHub Pages上にあるJSONを取得
        const response = await fetch('./characters/list.json');
        const characterList = await response.json();

        const optionsContainer = document.getElementById('char-options');
        if (!optionsContainer) return; // 選択UIがまだ無いので、まずはキャラ表示だけ

        characterList.forEach(char => {
            const btn = document.createElement('button');
            btn.className = 'select-btn';
            btn.dataset.characterId = char.id;
            if (char.id === currentCharacterId) btn.classList.add('selected');
            btn.innerHTML = `
                <div class="char-icon" style="background-image: url('${char.icon || `characters/${char.id}/idle.png`}')"></div>
                <span>${char.name || char.id}</span>
            `;
            btn.onclick = () => loadCharacter(char.id);
            optionsContainer.appendChild(btn);
        });
    } catch (e) {
        console.error("リストの取得に失敗…", e);
    }
}

initSelector();

// --- 要素の取得 ---
const viewport = document.getElementById('game-viewport');
const container = document.getElementById('char-container');
const char = document.getElementById('character');
const enemy = document.getElementById('enemy');

// --- 変数管理 ---
let posX = 200;
let enemyPosX = 1000;
let velocityX = 0;
let inputDir = 0;
let lastInputDir = 0;
let isActing = false;
let isAttackPressed = false;
let wasMoving = false;
let assetsLoaded = false;
let walkTimer = null;
let stopTimer = null;

// --- 画像のプリロード ---
function preloadCharacter(data) {
    const srcs = Object.values(data.animations).map(anim => anim.src);
    return Promise.all(srcs.map(src => new Promise(resolve => {
        const img = new Image();
        img.src = src;
        img.onload = resolve;
        img.onerror = resolve;
    })));
}

preloadCharacter(player).then(() => {
    assetsLoaded = true;
    console.log("全素材の読み込みが完了しました！");
    updateState('idle'); // 最初の状態をセット
    update(); // メインループ開始
});

// --- キャラ切り替え ---
async function loadCharacter(id) {
    if (id === currentCharacterId && assetsLoaded) return;
    const token = ++loadToken;
    try {
        const mod = await import(`./characters/${id}/data.js`);
        await preloadCharacter(mod.characterData);
        if (token !== loadToken) return; // 途中で別のキャラが選ばれた
        player = mod.characterData;
        currentCharacterId = id;
        isActing = false;
        isAttackPressed = false;
        velocityX = 0;
        document.querySelectorAll('.select-btn').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.characterId === id);
        });
        updateState('idle');
    } catch (e) {
        console.error("キャラの読み込みに失敗…", e);
    }
}

// --- 画面サイズ調整 ---
function setScale() {
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 960);
    viewport.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', setScale);
setScale();

// --- 状態更新（アニメーション切り替え） ---
function updateState(stateKey) {
    if (walkTimer) { clearTimeout(walkTimer); walkTimer = null; }
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }

    const config = player.animations[stateKey];
    if (!config || !char) return;

    // 画像とアニメーションを適用
    char.style.backgroundImage = `url("${config.src}")`;
    const fillMode = config.loop ? 'infinite' : 'forwards';
    char.style.animation = `play-${config.frames} ${config.duration} steps(${config.frames}) ${fillMode}`;
    
    // 現在の状態をデータ属性に保存
    char.dataset.state = stateKey;
}

// --- メインループ ---
function update() {
    if (!assetsLoaded) { requestAnimationFrame(update); return; }

    const currentState = char.dataset.state;

    // 攻撃終了時の移動割り込み
    if (isActing && currentState === 'attackEnd' && inputDir !== 0) {
        isActing = false;
        if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
        updateState('walkStart');
    }

    // 移動可能かチェック（アクション中じゃない、またはジャンプ中ならOK）
    const canMove = !isActing || currentState === 'jump';

    if (canMove) {
        if (inputDir !== 0) {
            // 切り返し時のアニメーション
            if (inputDir !== lastInputDir && currentState !== 'jump') {
                updateState('walkStart');
                walkTimer = setTimeout(() => {
                    if (!isActing && inputDir !== 0) updateState('walkLoop');
                }, 200);
            }
            velocityX += inputDir * 1.5;
            char.classList.toggle('flip', inputDir === -1);
        } else {
            velocityX *= 0.7; // 入力なしで減速
        }
    }
    
    lastInputDir = inputDir;
    velocityX *= 0.9; // 摩擦
    posX += velocityX;

    // 画面端の制限
    const margin = 100;
    if (posX < margin) posX = margin;
    if (posX > 1280 - margin) posX = 1280 - margin;

    // 位置を画面に反映
    container.style.left = posX + "px";
    enemy.style.left = enemyPosX + "px";

    // アニメーションの自動切り替え（待機・走り）
    if (!isActing) {
        const speed = Math.abs(velocityX);
        if (currentState !== 'jump') {
            if (speed > 1) {
                if (currentState !== 'walkStart' && currentState !== 'walkLoop') {
                    updateState('walkStart');
                    walkTimer = setTimeout(() => {
                        if (!isActing && inputDir !== 0) updateState('walkLoop');
                    }, 200);
                }
            } else {
                if (currentState !== 'idle') updateState('idle');
            }
        }
    }

    requestAnimationFrame(update);
}

// --- アクション処理 ---
async function runAttack() {
    const currentState = char.dataset.state;
    if (isActing && currentState !== 'jump') return; 

    const isInAir = currentState === 'jump';
    isActing = true;
    const isFlipped = char.classList.contains('flip');

    if (isInAir) {
        // 空中攻撃
        updateState('jumpattack');
        await new Promise(r => setTimeout(r, 400));
    } else {
        // 地上攻撃（溜め）
        if (Math.abs(velocityX) <= 1) {
            updateState('attackStart');
            await new Promise(r => setTimeout(r, 400));
        }
        posX += isFlipped ? -40 : 40;
        updateState('attackLoop');

        let loopCount = 0;
        while (isAttackPressed || loopCount < 1) {
            await new Promise(r => setTimeout(r, 300));
            loopCount++;
        }
        updateState('attackEnd');
        await new Promise(r => setTimeout(r, 300));
    }

    isActing = false;
    updateState(inputDir !== 0 ? 'walkLoop' : 'idle');
}

function runStopAction() {
    if (isActing) return;
    isActing = true;
    updateState('attackEnd');
    stopTimer = setTimeout(() => {
        isActing = false;
        stopTimer = null;
        updateState(inputDir !== 0 ? 'walkStart' : 'idle');
    }, 300);
}

async function runJump() {
    if (isActing) return;
    isActing = true;
    updateState('jump');
    await new Promise(r => setTimeout(r, 500));
    isActing = false;
    // 着地後は初動(walkStart)を挟まず、そのまま走りループへ
    updateState(inputDir !== 0 ? 'walkLoop' : 'idle');
}

// --- ボタンイベント登録 ---
// main.js の setupBtn 関数を以下に書き換え

const setupBtn = (id, downAction, upAction) => {
    const el = document.getElementById(id);
    if (!el) return;

    const start = (e) => {
        e.preventDefault();
        el.classList.add('active'); // 凹ませる
        downAction();
    };
    
    const stop = (e) => {
        e.preventDefault();
        el.classList.remove('active'); // 戻す
        if (upAction) upAction();
    };

    // マウス操作
    el.addEventListener('mousedown', start);
    window.addEventListener('mouseup', stop); // 画面外で離しても戻るようにwindowに登録

    // タッチ操作
    el.addEventListener('touchstart', start, {passive: false});
    el.addEventListener('touchend', stop);
    el.addEventListener('touchcancel', stop); // 電話がかかってきた時などの対策
};

// 左右ボタン
setupBtn('btnLeft',  () => inputDir = -1, () => inputDir = 0);
setupBtn('btnRight', () => inputDir = 1,  () => inputDir = 0);

// 攻撃ボタン
setupBtn('btnA', () => { 
    isAttackPressed = true; 
    runAttack(); 
}, () => isAttackPressed = false);

// ジャンプボタン
setupBtn('btnB', () => {
    runJump();
});

// 右クリックメニュー禁止
window.addEventListener('contextmenu', (e) => e.preventDefault());
