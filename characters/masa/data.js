// characters/makoto/data.js の例
if (!window.characterDb) window.characterDb = {};

window.characterDb['masa'] = { // ここをフォルダ名と同じIDにする
    name: "マサ",
    hp: 100,
    speed: 5,
    animations: {
        idle: {
            frameCount: 6, // 誠は6コマ
            imagePath: "characters/makoto/idle.png"
        }
    }
};
