// 🎮 SENARAI MINI GAME 🎮
// Nak tambah game baru? Salin satu blok { ... } di bawah, tampal di hujung senarai, dan tukar maklumatnya.
// Letak gambar game dalam folder public/games/ (saiz 16:9).
export type Game = {
  name: string;
  url: string; // alamat game
  image: string; // gambar dalam public/games/
  by: string; // artis
  tags: string[];
  text: string;
};

export const games: Game[] = [
  {
    name: "DARL Fighter",
    url: "https://darl.langkahsuka.art/fighter",
    image: "/games/darl-fighter.jpg",
    by: "DARL",
    tags: ["Fighting", "1 vs 1", "Online"],
    text: "Elma, Tiara, Mike, G, Nat and Raz in a chibi street-fighting showdown. Take on the CPU, or challenge a friend online with a room code.",
  },
];
