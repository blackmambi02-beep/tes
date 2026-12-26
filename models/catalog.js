const { db } = require('./database');

const q = (method, sql, p = []) => new Promise((ok, no) => db[method](sql, p, (e, r) => (e ? no(e) : ok(r))));

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS catalog_anime (slug TEXT PRIMARY KEY, title TEXT NOT NULL, poster TEXT, synopsis TEXT,
    genres TEXT, status TEXT, rating REAL, release_year INTEGER, in_slider INTEGER DEFAULT 0, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  db.run(`CREATE TABLE IF NOT EXISTS catalog_episodes (slug TEXT, number INTEGER, v360 TEXT, v480 TEXT, v720 TEXT, v1080 TEXT, PRIMARY KEY (slug, number))`);
  db.run('ALTER TABLE catalog_anime ADD COLUMN type TEXT', [], () => {});
  db.run('ALTER TABLE catalog_anime ADD COLUMN backdrop TEXT', [], () => {});
  // Pindahkan data lama dari "Kelola Anime" versi pertama
  db.run(`INSERT OR IGNORE INTO catalog_anime (slug, title, poster, synopsis, genres, status, rating, release_year)
    SELECT slug, title, poster, synopsis, genres, status, rating, release_year FROM anime_overrides WHERE title <> ''`);
});

const DEFAULT_HOME = [
  { key: 'slider', title: 'Slider', on: true, order: 1, limit: 5 },
  { key: 'ongoing', title: 'Anime Ongoing', on: true, order: 2, limit: 12 },
  { key: 'complete', title: 'Anime Complete', on: true, order: 3, limit: 12 },
  { key: 'latest', title: 'Baru Diperbarui', on: false, order: 4, limit: 12 },
  { key: 'film', title: 'Film', on: false, order: 5, limit: 12 },
  { key: 'series', title: 'Series', on: false, order: 6, limit: 12 }
];

module.exports = {
  DEFAULT_HOME,
  all: (s = '') => q('all', 'SELECT * FROM catalog_anime WHERE title LIKE ? OR slug LIKE ? ORDER BY updated_at DESC', [`%${s}%`, `%${s}%`]),
  get: slug => q('get', 'SELECT * FROM catalog_anime WHERE slug = ?', [slug]),
  sliderCount: except => q('get', 'SELECT COUNT(*) AS n FROM catalog_anime WHERE in_slider = 1 AND slug <> ?', [except]),
  save: a => q('run', `INSERT OR REPLACE INTO catalog_anime (slug, title, poster, synopsis, genres, status, rating, release_year, in_slider, type, backdrop)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [a.slug, a.title, a.poster, a.synopsis, a.genres, a.status, a.rating || null, a.release_year || null, a.in_slider, a.type, a.backdrop]),
  remove: async slug => {
    await q('run', 'DELETE FROM catalog_episodes WHERE slug = ?', [slug]);
    await q('run', 'DELETE FROM catalog_anime WHERE slug = ?', [slug]);
  },
  rename: async (from, to) => {
    await q('run', 'UPDATE catalog_episodes SET slug = ? WHERE slug = ?', [to, from]);
    await q('run', 'DELETE FROM catalog_anime WHERE slug = ?', [from]);
  },
  settings: async () => Object.fromEntries((await q('all', 'SELECT key, value FROM settings')).map(r => [r.key, r.value])),
  setSetting: (k, v) => q('run', 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [k, v]),
  episodes: slug => q('all', 'SELECT * FROM catalog_episodes WHERE slug = ? ORDER BY number', [slug]),
  saveEpisode: e => q('run', 'INSERT OR REPLACE INTO catalog_episodes VALUES (?,?,?,?,?,?)', [e.slug, e.number, e.v360, e.v480, e.v720, e.v1080]),
  removeEpisode: (slug, n) => q('run', 'DELETE FROM catalog_episodes WHERE slug = ? AND number = ?', [slug, n]),
  home: async () => {
    const row = await q('get', "SELECT value FROM settings WHERE key = 'home_layout'");
    const saved = row ? JSON.parse(row.value) : [];
    return DEFAULT_HOME.map(d => saved.find(x => x.key === d.key) || d).sort((a, b) => a.order - b.order);
  },
  saveHome: list => q('run', "INSERT OR REPLACE INTO settings (key, value) VALUES ('home_layout', ?)", [JSON.stringify(list)])
};
