// キャラ動作（作り直し版）
// 左右: 移動 / A: 攻撃 / B: ジャンプ
// キャラ固有の数値（タイミング・移動性能・当たり判定）は各キャラの data.js に置く。
import { characterData as initialPlayer } from './characters/makoto/data.js?v=20261226-10';
import { characterData as initialEnemy } from './characters/reiya/data.js?v=20261226-10';


const DEFAULT_TIMING = { walkStart: 200, jump: 500, attackStart: 400, attackLoop: 300, attackEnd: 300, jumpAttack: 400 };
const timing = () => ({ ...DEFAULT_TIMING, ...(player.timing || {}) });

// ダブルタップ拡大・ピンチ拡大を禁止（iOS Safari対策。操作はPointer Eventsなので影響なし）
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
let lastTouchEndAt = 0;
document.addEventListener('touchend', (e) => {
    const now = performance.now();
    if (now - lastTouchEndAt < 350) e.preventDefault();   // 2回目のタップで拡大させない
    lastTouchEndAt = now;
}, { passive: false });

const viewport = document.getElementById('game-viewport');
const container = document.getElementById('char-container');
const char = document.getElementById('character');
const enemy = document.getElementById('enemy');

// --- 状態 ---
let player = initialPlayer;
let enemyData = initialEnemy;
let currentCharacterId = 'makoto';
let currentEnemyId = 'reiya';
const koCounts = { makoto: 0, reiya: 0 };   // キャラごとの倒された回数
let assetsLoaded = false;
let state = 'idle';        // idle / walkStart / walkLoop / jump / jumpattack / attackStart / attackLoop / attackEnd
let airborne = false;
let airEndsAt = 0;
let facing = 1;            // 1: 右向き, -1: 左向き
let posX = 710;
let enemyPosX = 1210;
// ステージは画面(1280)より少し広い1920。カメラが左右にスクロールする
const WORLD_W = 1920;
const MIN_X = 400;   // 左右の端の余白を揃える              // 端でも倒れるモーションが画面内に収まる余白
const MAX_X = WORLD_W - 400;
const clampX = (x) => Math.max(MIN_X, Math.min(MAX_X, x));
let cameraX = 170;
let enemyFacing = -1;      // 最初は左向き。常には振り向かず、ダメージを受けた方向へだけ振り向く
let enemyState = 'idle';   // idle / damage / ko（棒立ち）
let enemyHp = 100;
let enemyKoCount = 0;      // 倒された回数。2回目以降は近付くと攻撃してくる
let enemyNextAttackAt = 0;
let enemyWalkStartedAt = 0;   // 敵の誠が歩き始めた時刻
let enemyHitLog = [];
let lastPlayerHitAt = 0;   // 最後に攻撃を受けた時刻（hit->end繰り返し用）
let lastEnemyHitAt = 0;
let lastEnemyPushAt = 0;   // 押されて走っている間      // 3回目以降の霊也が短時間に受けたダメージ履歴（3秒で40削られたら反撃）
let enemyCounter = false;  // dead->end->2倍攻撃の反撃中（この間はダメージを受けない）
let enemyBlink = null;     // dead中の半透明点滅
let playerHp = 100;
let enemyTimer = null;
let enemyVelocityX = 0;    // ノックバック用
let swingHitDone = false;  // 空中攻撃は1回だけ当てる
let comboHitCount = 0;     // 長押し連続攻撃で当たった回数（最初の一撃だけ通常威力）
let nextComboHitAt = 0;    // 次の当たり判定の時刻
let lastFacing = 1;
let lastEnemyFacing = -1;
let velocityX = 0;
let timer = null;
let timerToken = 0;
let loadToken = 0;

// --- 入力（アナログスティック。同時押し・マルチタッチ対応） ---
let analogX = 0;           // -1（左いっぱい）〜 1（右いっぱい）
let attackHeld = false;
const STICK_DEADZONE = 0.18;
const moveKeys = new Set();   // キーボード移動（←→ / A・D）
const keyX = () => ((moveKeys.has('right') ? 1 : 0) - (moveKeys.has('left') ? 1 : 0));
const effectiveX = () => Math.abs(analogX) > STICK_DEADZONE ? analogX : keyX();
const inputDir = () => Math.abs(effectiveX()) > STICK_DEADZONE ? Math.sign(effectiveX()) : 0;
const inputStrength = () => Math.min(1, Math.abs(effectiveX()));   // 倒し具合で速さが変わる

// --- アニメーション表示 ---
function spriteSrc(config, dir) {
    // 左向きで _2 画像があるキャラは、_2 を左右反転して使う
    return (dir === -1 && config.srcLeft && config._leftOk) ? config.srcLeft : config.src;
}

function setState(next) {
    const sameState = state === next;
    state = next;
    let config = player.animations[next] || ((next === 'stop' || next === 'airAttackEnd') ? player.animations.attackEnd : null);
    if (config && config._ok === false) config = next === 'jumpattack' ? player.animations.attackLoop : player.animations.idle;   // 画像が無い動きは代用
    if (!config) return;
    char.style.backgroundImage = `url("${spriteSrc(config, facing)}")`;
    // forwardsだと最終コマの先（空白）で止まって消えるので使わない
    const fillMode = (config.loop || next === 'hit') ? 'infinite' : 'backwards';   // hitは敵の時と同じく受けてる間繰り返す
    if (!sameState) {
        char.style.animation = 'none';
        void char.offsetWidth;   // 状態が変わったら最初から再生（攻撃ループの繰り返しでは止めない）
    }
    char.style.animation = config.holdLast
        ? `play-${config.frames - 1} ${config.duration} steps(${config.frames - 1}) forwards`   // 最後のコマで止める
        : `play-${config.frames} ${config.duration} steps(${config.frames}) ${fillMode}`;
    char.dataset.state = next;
}

// 状態遷移の予約は1つだけ。新しい予約・キャラ切替で前の予約は無効になる。
function schedule(ms, fn) {
    const token = ++timerToken;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
        if (token === timerToken) fn();
    }, ms);
}
function cancelSchedule() {
    timerToken++;
    if (timer) { clearTimeout(timer); timer = null; }
}

const isAttacking = () =>
    state === 'attackStart' || state === 'attackLoop' ||
    state === 'attackEnd' || state === 'jumpattack' || state === 'airAttackEnd' || state === 'dead' || state === 'hit';   // hit中も移動で上書きしない   // dead中は移動・復帰で上書きしない

// 初動を挟んで走りループへ（移動し始め・切り返しの時だけ）
function enterWalkStart() {
    setState('walkStart');
    schedule(timing().walkStart, () => {
        if (!airborne && !isAttacking() && inputDir() !== 0) setState('walkLoop');
        else if (!airborne && !isAttacking()) setState('idle');
    });
}

// 走ったあと止まる動き（end）-> 待機
function enterStop() {
    if (player.move?.stopStep) posX = clampX(posX + facing * player.move.stopStep);   // 霊也は止まる時に半歩前に進む
    setState('stop');
    schedule(timing().attackEnd, () => {
        if (!airborne && !isAttacking()) returnToLocomotion();
    });
}

// 地上での通常移動の状態決め（毎フレーム）
function updateLocomotion() {
    const dir = inputDir();
    if (dir !== 0) {
        const reversing = dir !== facing && (state === 'walkStart' || state === 'walkLoop' || state === 'stop');
        const starting = state === 'idle';
        facing = dir;
        if (reversing || starting) enterWalkStart();   // 切り返し・移動し始めは初動を挟む
        else if (state !== 'walkStart' && state !== 'walkLoop') { cancelSchedule(); setState('walkLoop'); }
    } else if (state === 'walkStart' || state === 'walkLoop') {
        enterStop();   // 走ったあと止まる動きに end を挟む
    } else if (state === 'stop') {
        // end再生中。そのまま待つ
    } else if (Math.abs(velocityX) <= 1 && state !== 'idle') {
        cancelSchedule();
        setState('idle');
    }
}

// アクション終了後、入力に合わせて戻る先を決める
function returnToLocomotion() {
    const dir = inputDir();
    if (dir === 0) { setState('idle'); return; }
    if (dir !== facing) { facing = dir; enterWalkStart(); }  // 反対向きなら初動を挟む
    else setState('walkLoop');
}

// --- ジャンプ（B） ---
function startJump() {
    if (!assetsLoaded || airborne || isAttacking()) return;
    airborne = true;
    airEndsAt = performance.now() + timing().jump;
    setState('jump');
    schedule(timing().jump, land);
}

function land() {
    airborne = false;
    const dir = inputDir();
    if (dir === 0) { setState('idle'); return; }
    facing = dir;
    setState('walkLoop');  // 着地では初動を挟まない
}

// --- 攻撃（A） ---
function startAttack() {
    if (!assetsLoaded || isAttacking()) return;
    comboHitCount = 0;
    nextComboHitAt = 0;
    if (airborne) {
        startAirAttack();
        return;
    }
    if (Math.abs(velocityX) <= 1) {     // 止まってる時は溜めから
        setState('attackStart');
        schedule(timing().attackStart, () => enterAttackLoop(true));
    } else {
        enterAttackLoop(true);
    }
}

// 空中攻撃 -> (Aが押されてたらendに行かず通常攻撃の連続へ / 離してたらend -> 着地)
function startAirAttack() {
    swingHitDone = false;
    setState('jumpattack');
    schedule(timing().jumpAttack, () => {
        if (attackHeld) {
            airborne = false;
            enterAttackLoop(true);
        } else {
            posX = clampX(posX - facing * (player.move?.retreat ?? 0));
            setState('airAttackEnd');
            schedule(timing().attackEnd, land);
        }
    });
}

function enterAttackLoop(first = false) {
    swingHitDone = false;
    if (first) posX += facing * (player.move?.attackStep ?? 40);    // 攻撃で一歩踏み込む（初回だけ）
    setState('attackLoop');
    schedule(timing().attackLoop, () => {
        if (attackHeld) enterAttackLoop();   // A押しっぱなしで繰り返す
        else {
            posX = clampX(posX - facing * (player.move?.retreat ?? 0));   // 攻撃後に急に下がる
            setState('attackEnd');
            schedule(timing().attackEnd, returnToLocomotion);
        }
    });
}

// --- 敵（霊也・棒立ち） ---
function setEnemyState(next) {
    const sameState = enemyState === next;
    enemyState = next;
    const useDead = next === 'ko' && enemyData.animations.dead?._ok;
    const config = next === 'idle' ? enemyData.animations.idle
        : next === 'damage' ? (enemyData.animations.hit || enemyData.animations.attackEnd)
        : useDead ? enemyData.animations.dead
        : enemyData.animations[next] || enemyData.animations.attackEnd;   // attackStart / attackLoop / damageEnd / ko
    enemy.style.backgroundImage = `url("${spriteSrc(config, enemyFacing)}")`;
    const fillMode = (config.loop || next === 'damage') ? 'infinite' : 'backwards';   // 受けてる間 hit を繰り返す
    if (!sameState) {
        enemy.style.animation = 'none';
        void enemy.offsetWidth;   // hit -> end のように同じコマ数でも最初から再生する
    }
    enemy.style.animation = config.holdLast
        ? `play-${config.frames - 1} ${config.duration} steps(${config.frames - 1}) forwards`
        : `play-${config.frames} ${config.duration} steps(${config.frames}) ${fillMode}`;
    enemy.dataset.state = next;
    enemy.classList.toggle('ko', next === 'ko' && !useDead);
    enemy.classList.toggle('dead', !!useDead);
}

function updateEnemyHp() {
    const fill = document.getElementById('enemy-hp-fill');
    if (fill) fill.style.width = Math.max(0, enemyHp) + '%';
    const label = document.getElementById('enemy-hp-label');
    if (label) label.textContent = enemyData.name + '  ' + Math.max(0, enemyHp);
}

function damageEnemy(hit = {}) {
    if (enemyHp <= 0 || enemyCounter) return;
    enemyHp = Math.max(0, enemyHp - (hit.damage ?? 10));
    updateEnemyHp();
    // ダメージを受けた方向へ振り向く（それ以外では向きは変わらない）
    enemyFacing = posX < enemyPosX ? -1 : 1;
    enemyPosX = clampX(enemyPosX + facing * 10);
    enemyVelocityX = facing * (hit.knockback ?? 22);   // ノックバック（減速しながら滑る）
    enemy.classList.add('hit');
    setTimeout(() => enemy.classList.remove('hit'), 100);
    // 3回目以降の霊也が短時間（3秒）でHPを40削られたら、dead -> end -> 威力2倍の攻撃（attackStartなし）で反撃
    let recentDamage = 0;
    if (enemyKoCount >= 2 && enemyHp > 0) {
        const now = performance.now();
        enemyHitLog.push({ at: now, damage: hit.damage ?? 10 });
        enemyHitLog = enemyHitLog.filter(h => now - h.at <= 3000);
        recentDamage = enemyHitLog.reduce((sum, h) => sum + h.damage, 0);
    }
    if (enemyKoCount >= 2 && enemyHp > 0 && recentDamage >= 40) {
        enemyHitLog = [];
        enemyCounter = true;
        enemyVelocityX = 0;
        if (enemyTimer) clearTimeout(enemyTimer);
        setEnemyState('ko');   // deadモーション（半透明に点滅して無敵）
        enemyBlink = enemy.animate([{ opacity: 0.35 }, { opacity: 0.8 }], { duration: 150, iterations: Infinity, direction: 'alternate' });
        const deadMs = parseFloat(enemyData.animations.dead?.duration || '0.8s') * 1000 + 700;   // 倒れてる時間は少し長め
        enemyTimer = setTimeout(() => {
            if (enemyBlink) { enemyBlink.cancel(); enemyBlink = null; }
            setEnemyState('damageEnd');   // end
            enemyTimer = setTimeout(() => startEnemyAttack(2, true), enemyData.timing?.attackEnd ?? DEFAULT_TIMING.attackEnd);
        }, deadMs);
        return;
    }
    lastEnemyHitAt = performance.now();
    if (enemyData.animations.hit?._ok && enemyHp > 0 && (enemyState === 'damage' || enemyState === 'damageEnd')) return;   // hit->end繰り返し中
    const enemyCycle = () => {
    setEnemyState('damage');   // hit
    if (enemyTimer) clearTimeout(enemyTimer);
    enemyTimer = setTimeout(() => {
        setEnemyState('damageEnd');   // end
        enemyTimer = setTimeout(() => {
        if (enemyHp > 0 && enemyData.animations.hit?._ok
            && performance.now() - lastEnemyHitAt < (enemyData.timing?.hitHold ?? 400) + (enemyData.timing?.attackEnd ?? DEFAULT_TIMING.attackEnd)) {
            enemyCycle();   // 受けている間 hit -> end を繰り返す
            return;
        }
        if (enemyHp <= 0) {
            enemyKoCount++; koCounts[currentEnemyId] = enemyKoCount;
            setEnemyState('ko');
            const ko = document.getElementById('ko-text');
            if (ko) ko.style.display = 'block';
            enemyTimer = setTimeout(() => {   // 復活
                enemyHp = 100;
                enemyHitLog = [];
                enemyPosX = 1210;
                enemyFacing = -1;
                updateEnemyHp();
                if (ko) ko.style.display = 'none';
                setEnemyState('idle');
            }, 2500);
        } else {
            setEnemyState('idle');
        }
        }, enemyData.timing?.attackEnd ?? DEFAULT_TIMING.attackEnd);
    }, enemyData.timing?.hitHold ?? 400);
    };
    enemyCycle();
}

function updatePlayerHp() {
    const fill = document.getElementById('player-hp-fill');
    if (fill) fill.style.width = Math.max(0, playerHp) + '%';
    const label = document.getElementById('player-hp-label');
    if (label) label.textContent = player.name + '  ' + Math.max(0, playerHp);
}

function damagePlayer(hit = {}) {
    if (playerHp <= 0) return;
    enemyHitLog = [];   // 攻撃を受けたら連続は途切れる
    playerHp = Math.max(0, playerHp - (hit.damage ?? 10));
    updatePlayerHp();
    facing = enemyPosX < posX ? -1 : 1;   // ダメージを受けた方向へ振り向く
    velocityX = enemyFacing * (hit.knockback ?? 22);   // 吹き飛ぶ
    char.classList.add('hit');
    setTimeout(() => char.classList.remove('hit'), 100);
    if (playerHp <= 0) {
        cancelSchedule();
        airborne = false;
        setState('dead');
        char.classList.add('dead');
        const ko = document.getElementById('ko-text');
        if (ko) ko.style.display = 'block';
        setTimeout(() => {   // 復活
            playerHp = 100;
            posX = 710;
            velocityX = 0;
            char.classList.remove('dead');
            if (ko) ko.style.display = 'none';
            updatePlayerHp();
            setState('idle');
        }, 2500);
    } else if (!airborne) {
        lastPlayerHitAt = performance.now();
        if (player.animations.hit?._ok) {
            if (state === 'hit' || state === 'stop') return;   // hit->endの繰り返し中は割り込まない
            cancelSchedule();
            const cycle = () => {
                setState('hit');   // 受けている間 hit -> end を繰り返す
                schedule(timing().hitHold ?? 300, () => {
                    setState('stop');   // end
                    schedule(timing().attackEnd, () => {
                        if (performance.now() - lastPlayerHitAt < (timing().hitHold ?? 300) + timing().attackEnd) cycle();
                        else returnToLocomotion();   // -> 待機
                    });
                });
            };
            cycle();
        } else {
            cancelSchedule();
            setState('stop');   // のけぞり（end）-> 復帰
            schedule(timing().attackEnd, returnToLocomotion);
        }
    }
}

// 2回倒されたあとの霊也: 近付くと攻撃してくる
function startEnemyAttack(multiplier = 1, skipStart = false) {
    const base = enemyData.hitbox?.attacks?.attackLoop || {};
    const hit = { ...base, damage: (base.damage ?? 10) * multiplier };
    enemyFacing = posX < enemyPosX ? -1 : 1;
    if (!skipStart) setEnemyState('attackStart');
    if (enemyTimer) clearTimeout(enemyTimer);
    const loopMs = Math.max(enemyData.timing?.attackLoop ?? 300,
        parseFloat(enemyData.animations.attackLoop.duration) * 1000);
    const inRange = () => {
        const dx = posX - enemyPosX;
        return playerHp > 0 && Math.sign(dx) === enemyFacing && Math.abs(dx) <= (hit.range ?? 300);
    };
    const doLoop = (first) => {
        if (enemyHp <= 0) return;
        setEnemyState('attackLoop');
        // 誠の連続攻撃: 当たる範囲にいる間、hitIntervalごとに当たり続ける（最初は通常威力、以降は少し弱い）
        const hitNow = (isFirst) => {
            if (enemyState !== 'attackLoop' || !inRange()) return;
            damagePlayer(isFirst ? hit : {
                ...hit,
                damage: (base.repeatDamage ?? base.damage ?? 10) * multiplier,
                knockback: base.repeatKnockback ?? base.knockback
            });
        };
        hitNow(first);
        if (base.repeatDamage) setTimeout(() => hitNow(false), base.hitInterval ?? 250);
        enemyCounter = false;   // 反撃の攻撃が終わったら通常に戻る
        enemyTimer = setTimeout(() => {
            if (enemyHp <= 0) return;
            if (base.repeatDamage && inRange()) { doLoop(false); return; }   // 範囲内にいる間は連続攻撃
            enemyPosX = clampX(enemyPosX - enemyFacing * (enemyData.move?.retreat ?? 0));
            setEnemyState('attackEnd');
            enemyTimer = setTimeout(() => {
                if (enemyHp > 0) setEnemyState('idle');
                enemyNextAttackAt = performance.now() + 700;   // 次の攻撃まで少し間を置く
            }, enemyData.timing?.attackEnd ?? DEFAULT_TIMING.attackEnd);
        }, loopMs);
    };
    enemyTimer = setTimeout(() => doLoop(true),
        skipStart ? 0 : (enemyData.timing?.attackStart ?? DEFAULT_TIMING.attackStart));
}

// 攻撃が当たったか（攻撃ループ・空中攻撃の間、1回だけ）
function checkHit() {
    if (enemyHp <= 0) return;
    if (state !== 'attackLoop' && state !== 'jumpattack') return;
    const hit = player.hitbox?.attacks?.[state];
    const dx = enemyPosX - posX;
    if (Math.sign(dx) !== facing || Math.abs(dx) > (hit?.range ?? 300)) return;
    if (state === 'jumpattack') {
        if (swingHitDone) return;
        swingHitDone = true;
        damageEnemy(hit);
        return;
    }
    // 長押し連続攻撃: hitInterval ごとに当たり、最初の一撃は通常威力、以降は少し弱い
    // 単押し（Aを離した後）は2回目以降を当てない
    if (comboHitCount > 0 && !attackHeld) return;
    const now = performance.now();
    if (now < nextComboHitAt) return;
    nextComboHitAt = now + (hit?.hitInterval ?? 500);
    const first = comboHitCount === 0;
    comboHitCount++;
    damageEnemy(first ? hit : {
        ...hit,
        damage: hit?.repeatDamage ?? hit?.damage,
        knockback: hit?.repeatKnockback ?? hit?.knockback,
    });
}

// --- メインループ ---
function update() {
    requestAnimationFrame(update);
    if (!assetsLoaded) return;

    const dir = inputDir();
    const canMove = airborne || !isAttacking();

    if (canMove && dir !== 0) {
        velocityX += dir * (player.move?.accel ?? 1.5) * inputStrength();   // スティックの倒し具合で速さが変わる
        if (airborne) facing = dir;    // 空中では向きだけ変える（初動は挟まない）
    } else {
        velocityX *= player.move?.decay ?? 0.7;
    }
    velocityX *= player.move?.friction ?? 0.9;
    posX += velocityX;
    posX = clampX(posX);

    // 敵にぶつかると移動が遅くなりながら、少しずつ押し込む（ジャンプ中は飛び越えられる）
    const contact = ((player.hitbox?.bodyWidth ?? 150) + (enemyData.hitbox?.bodyWidth ?? 150)) / 2;
    if (!airborne && enemyHp > 0 && Math.abs(enemyPosX - posX) < contact + 30) {
        const side = enemyPosX >= posX ? 1 : -1;   // 敵がいる側
        if (dir === side) {
            velocityX *= 0.35;                     // 押してる間は遅くなる
            enemyPosX = clampX(enemyPosX + side * (player.hitbox?.push ?? 1.5) * inputStrength());
        }
        if (Math.abs(enemyPosX - posX) < contact) {
            posX = enemyPosX - side * contact;     // すり抜けはしない
        }
    }

    // 画面端でジャンプで飛び越える時、相手を少し内側へ押しのけて着地場所を作る
    if (airborne && enemyHp > 0 && Math.abs(enemyPosX - posX) < contact + 40) {
        // 飛び越えようと端の方向へ移動している時だけ（隣で跳ぶだけでは動かさない）
        if (enemyPosX > MAX_X - 120 && dir === 1 && posX < enemyPosX + contact) enemyPosX = clampX(enemyPosX - 2);
        else if (enemyPosX < MIN_X + 120 && dir === -1 && posX > enemyPosX - contact) enemyPosX = clampX(enemyPosX + 2);
    }

    if (!airborne && !isAttacking()) updateLocomotion();

    // 敵のノックバック（減速しながら滑る）
    if (enemyVelocityX !== 0) {
        enemyPosX = clampX(enemyPosX + enemyVelocityX);
        enemyVelocityX *= 0.85;
        if (Math.abs(enemyVelocityX) < 0.1) enemyVelocityX = 0;
    }

    // 敵の時の誠は3回目から、こっちに向かって移動してきて攻撃する
    if (currentEnemyId === 'makoto' && enemyKoCount >= 2 && enemyHp > 0 && playerHp > 0 && !enemyCounter
        && (enemyState === 'idle' || enemyState === 'walkStart' || enemyState === 'walkLoop')) {
        const dx = posX - enemyPosX;
        enemyFacing = dx < 0 ? -1 : 1;
        if (Math.abs(dx) > 260) {
            enemyPosX = clampX(enemyPosX + enemyFacing * 3.2);
            if (enemyState === 'idle') { setEnemyState('walkStart'); enemyWalkStartedAt = performance.now(); }
            else if (enemyState === 'walkStart' && performance.now() - enemyWalkStartedAt >= (enemyData.timing?.walkStart ?? DEFAULT_TIMING.walkStart)) {
                setEnemyState('walkLoop');
            }
        } else if (performance.now() >= enemyNextAttackAt) {
            startEnemyAttack();
        } else if (enemyState !== 'idle') {
            setEnemyState('idle');
        }
    }
    // 2回倒されたあとは、近付くと霊也が攻撃してくる
    if (currentEnemyId !== 'makoto' && enemyKoCount >= 2 && enemyState === 'idle' && enemyHp > 0 && playerHp > 0
        && performance.now() >= enemyNextAttackAt
        && Math.abs(posX - enemyPosX) <= (enemyData.hitbox?.attacks?.attackLoop?.range ?? 300)) {
        startEnemyAttack();
    }

    checkHit();

    if (facing !== lastFacing) {   // 向きが変わったら _2 画像に切り替える
        lastFacing = facing;
        const config = player.animations[state] || player.animations.attackEnd;
        if (config) char.style.backgroundImage = `url("${spriteSrc(config, facing)}")`;
    }
    if (enemyFacing !== lastEnemyFacing) {
        lastEnemyFacing = enemyFacing;
        const config = enemyState === 'idle' ? enemyData.animations.idle
            : enemyState === 'damage' ? (enemyData.animations.hit || enemyData.animations.attackEnd)
            : enemyState === 'ko' ? enemyData.animations.dead
            : enemyData.animations[enemyState] || enemyData.animations.attackEnd;
        if (config) enemy.style.backgroundImage = `url("${spriteSrc(config, enemyFacing)}")`;
    }
    // カメラは誠を追って左右にスクロール。左右の端では画面端からの距離が同じになる
    const camTarget = Math.max(0, Math.min(WORLD_W - 1280, posX - 540));
    cameraX += (camTarget - cameraX) * 0.08;
    if (Math.abs(camTarget - cameraX) < 0.5) cameraX = camTarget;
    viewport.style.backgroundPosition = `${-cameraX}px 0`;
    char.classList.toggle('flip', facing === -1);
    container.style.left = (posX - cameraX) + 'px';
    enemy.classList.toggle('flip', enemyFacing === -1);
    enemy.style.left = (enemyPosX - cameraX) + 'px';
}

// --- 画面サイズ調整 ---
function setScale() {
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 960);
    viewport.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', setScale);
setScale();

// --- ボタン（Pointer Events: 指ごとに追うので同時押しできる） ---
function setupBtn(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;
    const pointers = new Set();
    el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        if (pointers.size === 0) { el.classList.add('active'); onDown(); }
        pointers.add(e.pointerId);
    });
    const release = (e) => {
        pointers.delete(e.pointerId);
        if (pointers.size === 0) { el.classList.remove('active'); if (onUp) onUp(); }
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
}

// アナログスティック: 触れた指を追い、倒した方向・量で移動する
(function setupStick() {
    const stick = document.getElementById('stick');
    const knob = document.getElementById('stick-knob');
    if (!stick || !knob) return;
    let pointerId = null;
    const moveKnob = (dx, dy) => {
        knob.style.transform = `translate(-50%, -50%) translate(${dx * 62}px, ${dy * 62}px)`;
    };
    const updateStick = (e) => {
        const rect = stick.getBoundingClientRect();
        let dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        let dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        const len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        analogX = dx;
        moveKnob(dx, dy);
    };
    stick.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (pointerId !== null) return;
        pointerId = e.pointerId;
        stick.setPointerCapture(e.pointerId);
        stick.classList.add('active');
        updateStick(e);
    });
    stick.addEventListener('pointermove', (e) => {
        if (e.pointerId === pointerId) updateStick(e);
    });
    const release = (e) => {
        if (e.pointerId !== pointerId) return;
        pointerId = null;
        analogX = 0;
        moveKnob(0, 0);
        stick.classList.remove('active');
    };
    stick.addEventListener('pointerup', release);
    stick.addEventListener('pointercancel', release);
    stick.addEventListener('contextmenu', (e) => e.preventDefault());
})();
// 攻撃入力（Aボタン / Zキー / マウス左）をまとめて追う。どれか押されてる間は長押し扱い
const attackSources = new Set();
function setAttackSource(source, on) {
    if (on) {
        if (attackSources.has(source)) return;
        attackSources.add(source);
        attackHeld = true;
        startAttack();
    } else {
        attackSources.delete(source);
        attackHeld = attackSources.size > 0;
    }
}
setupBtn('btnA', () => setAttackSource('btnA', true), () => setAttackSource('btnA', false));
setupBtn('btnB', () => startJump());

// キーボード: ←→・A/Dで移動、Zで攻撃、Shift・スペース（と↑・W）でジャンプ
const MOVE_KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const JUMP_KEYS = new Set(['ShiftLeft', 'ShiftRight', 'Space', 'ArrowUp', 'KeyW']);
window.addEventListener('keydown', (e) => {
    if (MOVE_KEYMAP[e.code]) { e.preventDefault(); moveKeys.add(MOVE_KEYMAP[e.code]); }
    else if (e.code === 'KeyZ') { e.preventDefault(); if (!e.repeat) setAttackSource('keyZ', true); }
    else if (JUMP_KEYS.has(e.code)) { e.preventDefault(); if (!e.repeat) startJump(); }
});
window.addEventListener('keyup', (e) => {
    if (MOVE_KEYMAP[e.code]) moveKeys.delete(MOVE_KEYMAP[e.code]);
    else if (e.code === 'KeyZ') setAttackSource('keyZ', false);
});
window.addEventListener('blur', () => {
    moveKeys.clear();
    attackSources.clear();
    attackHeld = false;
});

// マウス左クリックでも攻撃（スティック・ボタン上は除く）
document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.target.closest('#stick, .btn, #char-options, #character, #enemy')) return;   // キャラ上はダブルタップ切替用
    setAttackSource('mouse', true);
});
const releaseMouseAttack = (e) => { if (e.pointerType === 'mouse') setAttackSource('mouse', false); };
window.addEventListener('pointerup', releaseMouseAttack);
window.addEventListener('pointercancel', releaseMouseAttack);
window.addEventListener('contextmenu', (e) => e.preventDefault());
// 長押しの文字選択（青いハンドル）をJS側でも止める
document.addEventListener('selectstart', (e) => e.preventDefault());
document.addEventListener('dragstart', (e) => e.preventDefault());
document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) sel.removeAllRanges();
});

// 隠し機能: キャラをダブルタップ（ダブルクリック）で操作キャラを入れ替える。スクロール基準も操作キャラに移る
function swapCharacters() {
    if (playerHp <= 0 || enemyHp <= 0 || enemyCounter) return;
    cancelSchedule();
    if (enemyTimer) clearTimeout(enemyTimer);
    if (enemyBlink) { enemyBlink.cancel(); enemyBlink = null; }
    airborne = false;
    velocityX = 0; enemyVelocityX = 0;
    [player, enemyData] = [enemyData, player];
    [currentCharacterId, currentEnemyId] = [currentEnemyId, currentCharacterId];
    [posX, enemyPosX] = [enemyPosX, posX];
    [facing, enemyFacing] = [enemyFacing, facing];
    [playerHp, enemyHp] = [enemyHp, playerHp];
    enemyKoCount = koCounts[currentEnemyId] || 0;
    enemyHitLog = [];
    enemyNextAttackAt = 0;
    char.classList.remove('dead'); enemy.classList.remove('dead');
    state = '__swap'; enemyState = '__swap';
    setState('idle'); setEnemyState('idle');
    lastFacing = facing; lastEnemyFacing = enemyFacing;
    updatePlayerHp(); updateEnemyHp();
    cameraX = Math.max(0, Math.min(WORLD_W - 1280, posX - 540));   // スクロール基準を新しい操作キャラへ
}
let lastCharTap = { el: null, at: 0 };
for (const el of [char, enemy]) {
    el.addEventListener('pointerup', () => {
        const now = performance.now();
        if (lastCharTap.el === el && now - lastCharTap.at < 400) {
            lastCharTap = { el: null, at: 0 };
            swapCharacters();
        } else {
            lastCharTap = { el, at: now };
        }
    });
}

// --- 画像プリロードとキャラ切替 ---
function preloadCharacter(data) {
    const load = (src) => new Promise(resolve => {
        const img = new Image();
        img.src = src;
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
    });
    return Promise.all(Object.values(data.animations).map(async anim => {
        const img = await load(anim.src);
        anim._ok = !!img;
        if (img && anim.autoFrames) anim.frames = Math.max(1, Math.round(img.naturalWidth / 64));
        if (anim.srcLeft) anim._leftOk = !!(await load(anim.srcLeft));
    }));
}

async function loadCharacter(id) {
    if (id === currentCharacterId && assetsLoaded) return;
    const token = ++loadToken;
    try {
        const mod = await import(`./characters/${id}/data.js?v=20261226-10`);
        await preloadCharacter(mod.characterData);
        if (token !== loadToken) return;
        player = mod.characterData;
        currentCharacterId = id;
        cancelSchedule();
        airborne = false;
        velocityX = 0;
        document.querySelectorAll('.select-btn').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.characterId === id);
        });
        setState('idle');
    } catch (e) {
        console.error('キャラの読み込みに失敗…', e);
    }
}

async function initSelector() {
    try {
        const response = await fetch('./characters/list.json?v=20261226-10');
        const characterList = await response.json();
        const optionsContainer = document.getElementById('char-options');
        if (!optionsContainer) return;
        characterList.forEach(charInfo => {
            const btn = document.createElement('button');
            btn.className = 'select-btn';
            btn.dataset.characterId = charInfo.id;
            if (charInfo.id === currentCharacterId) btn.classList.add('selected');
            btn.innerHTML = `
                <div class="char-icon" style="background-image: url('${charInfo.icon || `characters/${charInfo.id}/idle.png`}')"></div>
                <span>${charInfo.name || charInfo.id}</span>
            `;
            btn.onclick = () => loadCharacter(charInfo.id);
            optionsContainer.appendChild(btn);
        });
    } catch (e) {
        console.error('リストの取得に失敗…', e);
    }
}
initSelector();

Promise.all([preloadCharacter(player), preloadCharacter(enemyData)]).then(() => {
    assetsLoaded = true;
    setState('idle');
    setEnemyState('idle');
    updateEnemyHp();
    updatePlayerHp();
    update();
});
