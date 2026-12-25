// characters/reiya/data.js
export const characterData = {
    name: "reiya",
    // 基準サイズ
    width: 64,
    height: 64,
    scale: 6,
    // 動作のタイミング（ミリ秒・キャラごとに個別調整）
    timing: {
        walkStart: 200,    // 初動 -> 走りループ
        jump: 500,         // ジャンプ滞空
        attackStart: 400,  // 攻撃の溜め
        attackLoop: 300,   // 攻撃ループ1回分（A押しっぱなしで繰り返す）
        attackEnd: 300,    // 攻撃の終わり
        jumpAttack: 400,   // 空中攻撃
        hitHold: 300       // 攻撃を受け続けてる間 hit を繰り返し、止まってから end へ
    },
    // 移動性能（キャラごとに個別調整）
    move: {
        accel: 1.5,        // 加速
        decay: 0.7,        // 入力が無い時の減速
        friction: 0.9,     // 全体の摩擦
        attackStep: 0,     // 攻撃で踏み込む距離（霊也は前に出ない）
        stopStep: 20,      // 移動を止めた時に半歩前に進む距離
        retreat: 70        // 攻撃後に後ろへ下がる距離（0で下がらない）
    },
    // 当たり判定（キャラごとに個別調整）
    hitbox: {
        bodyWidth: 120,   // 体の幅（押し合いで使う）
        push: 1.5,        // 敵を押す力
        attacks: {
            // range: 中心同士の距離がこれ以下で当たる / damage: ダメージ量
            // knockback: 当たった時の吹き飛ぶ速さ（だんだん減速する）
            attackLoop: { range: 300, damage: 17, knockback: 22 },
            jumpattack: { range: 300, damage: 17, knockback: 22 }
        }
    },
    // アニメーション設定
    // jump / jump_atk はまだ無いので idle / attack で代用
    // srcLeft: 左向きの時に左右反転して使う _2 画像（無い間は通常画像を反転）
    animations: {
        idle:        { src: 'characters/reiya/idle.png', srcLeft: 'characters/reiya/idle_2.png',           frames: 6, duration: '0.6s', loop: true },
        walkStart:   { src: 'characters/reiya/run_start.png?v=20261226-1', srcLeft: 'characters/reiya/run_start_2.png?v=20261226-1', frames: 2, duration: '0.2s' },
        walkLoop:    { src: 'characters/reiya/run.png?v=20261226-1', srcLeft: 'characters/reiya/run_2.png?v=20261226-1',           frames: 7, duration: '0.7s', loop: true },
        jump:        { src: 'characters/reiya/idle.png', srcLeft: 'characters/reiya/idle_2.png',           frames: 6, duration: '0.6s', loop: true },
        jumpattack:  { src: 'characters/reiya/attack.png', srcLeft: 'characters/reiya/attack_2.png',     frames: 5, duration: '0.5s', loop: true },
        attackStart: { src: 'characters/reiya/attack_start.png', srcLeft: 'characters/reiya/attack_start_2.png',    frames: 4, duration: '0.4s' },
        attackLoop:  { src: 'characters/reiya/attack.png', srcLeft: 'characters/reiya/attack_2.png',     frames: 5, duration: '0.5s', loop: true },
        attackEnd:   { src: 'characters/reiya/end.png', srcLeft: 'characters/reiya/end_2.png',      frames: 3, duration: '0.3s' },
        hit:         { src: 'characters/reiya/hit.png', srcLeft: 'characters/reiya/hit_2.png',      frames: 3, duration: '0.3s' },
        dead:        { src: 'characters/reiya/dead.png', srcLeft: 'characters/reiya/dead_2.png', frames: 8, duration: '0.8s', holdLast: true, autoFrames: true }
    }
};
