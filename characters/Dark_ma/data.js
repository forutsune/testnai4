// characters/Dark_ma/data.js
export const characterData = {
    name: "Dark_ma",
    // 基準サイズ
    width: 64,
    height: 64,
    scale: 6,

    // アニメーション設定
    animations: {
        idle:        { src: 'characters/Dark_ma/Idle.png',           frames: 6, duration: '0.6s', loop: true },
        walkStart:   { src: 'characters/Dark_ma/run_start.png',      frames: 2, duration: '0.2s' },
        walkLoop:    { src: 'characters/Dark_ma/run.png',            frames: 7, duration: '0.7s', loop: true },
        jump:        { src: 'characters/Dark_ma/jump.png',           frames: 5, duration: '0.5s' },
		  jumpattack:  { src: 'characters/Dark_ma/jump_atk.png',       frames: 4, duration: '0.4s' },
        attackStart: { src: 'characters/Dark_ma/attack_start.png',   frames: 4, duration: '0.4s' },
        attackLoop:  { src: 'characters/Dark_ma/attack_loop.png',    frames: 5, duration: '0.5s', loop: true },
        attackEnd:   { src: 'characters/Dark_ma/end.png',            frames: 3, duration: '0.3s' }
    }
};
