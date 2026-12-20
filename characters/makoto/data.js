// characters/makoto/data.js
export const characterData = {
    name: "makoto",
    // 基準サイズ
    width: 64,
    height: 64,
    scale: 6,
    // 当たり判定（キャラごとに個別調整）
    hitbox: {
        bodyWidth: 120,   // 体の幅（押し合いで使う）
        push: 1.5,        // 敵を押す力
        attacks: {
            // range: 中心同士の距離がこれ以下で当たる / damage: ダメージ量
            // knockback: 当たった時の吹き飛ぶ速さ（だんだん減速する）
            attackLoop: { range: 300, damage: 10, knockback: 22 },
            jumpattack: { range: 300, damage: 10, knockback: 22 }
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
        attackEnd:   { src: 'characters/makoto/end.png',            frames: 3, duration: '0.3s' }
    }
};
