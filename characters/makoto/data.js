// characters/makoto/data.js
export const characterData = {
    name: "makoto",
    // 基準サイズ
    width: 64,
    height: 64,
    scale: 6,
    // 動作のタイミング（ミリ秒・キャラごとに個別調整）
    timing: {
        walkStart: 200,    // 初動 -> 走りループ
        jump: 500,         // ジャンプ滞空
        attackStart: 400,  // 攻撃の溜め
        attackLoop: 500,   // 攻撃ループ1回分（A押しっぱなしで繰り返す）
        attackEnd: 300,    // 攻撃の終わり
        jumpAttack: 400,   // 空中攻撃
        hitHold: 400       // 攻撃を受け続けてる間 hit を繰り返し、止まってから end へ
    },
    // 移動性能（キャラごとに個別調整）
    move: {
        accel: 1.75,        // 加速
        decay: 0.7,        // 入力が無い時の減速
        friction: 0.9,     // 全体の摩擦
        attackStep: 40,    // 攻撃で踏み込む距離
        retreat: 0        // 攻撃後に後ろへ下がる距離（0で下がらない）
    },
    // 当たり判定（キャラごとに個別調整）
    hitbox: {
        bodyWidth: 120,   // 体の幅（押し合いで使う）
        push: 1.5,        // 敵を押す力
        attacks: {
            // range: 中心同士の距離がこれ以下で当たる / damage: ダメージ量
            // knockback: 当たった時の吹き飛ぶ速さ（だんだん減速する）
            attackLoop: { range: 300, damage: 10, knockback: 12, repeatDamage: 5, repeatKnockback: 3, hitInterval: 250 },   // 長押し連続攻撃は250msごとに当たり、2発目以降は威力半分
            jumpattack: { range: 300, damage: 10, knockback: 12 }
        }
    },
    // アニメーション設定
    animations: {
        idle:        { src: 'characters/makoto/idle.png',           frames: 6, duration: '0.6s', loop: true },
        walkStart:   { src: 'characters/makoto/run_start.png',      frames: 2, duration: '0.2s' },
        walkLoop:    { src: 'characters/makoto/run.png',            frames: 7, duration: '0.7s', loop: true },
        jump:        { src: 'characters/makoto/jump.png',           frames: 5, duration: '0.5s' },
		  jumpattack:  { src: 'characters/makoto/jump_atk.png',       frames: 4, duration: '0.4s' },
        attackStart: { src: 'characters/makoto/attack_start.png',   frames: 4, duration: '0.4s' },
        attackLoop:  { src: 'characters/makoto/attack_loop.png',    frames: 5, duration: '0.5s', loop: true },
        attackEnd:   { src: 'characters/makoto/end.png',            frames: 3, duration: '0.3s' },
        dead:        { src: 'characters/makoto/dead.png',           frames: 6, duration: '0.6s', holdLast: true }
    }
};
