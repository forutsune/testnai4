// characters/makoto/data.js の例
if (!window.characterDb) window.characterDb = {};

window.characterDb['makoto'] = { // ここをフォルダ名と同じIDにする
    name: "誠",
    hp: 100,
    speed: 5,
    animations: {
        idle: {
            frameCount: 6, // 誠は6コマ
            imagePath: "characters/makoto/idle.png"
        }
    }
};