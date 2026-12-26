const { db } = require('./database');

db.run(`CREATE TABLE IF NOT EXISTS anime_overrides (
  slug TEXT PRIMARY KEY, title TEXT, poster TEXT, synopsis TEXT, genres TEXT,
  status TEXT, rating REAL, release_year INTEGER, is_hidden INTEGER DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

const query = (method, sql, params = []) => new Promise((resolve, reject) => {
  db[method](sql, params, function (err, result) {
    if (err) reject(err);
    else resolve(method === 'run' ? this.changes : result);
  });
});

module.exports = {
  list: (q = '') => query('all', 'SELECT * FROM anime_overrides WHERE slug LIKE ? OR title LIKE ? ORDER BY updated_at DESC', [`%${q}%`, `%${q}%`]),
  get: slug => query('get', 'SELECT * FROM anime_overrides WHERE slug = ?', [slug]),
  save: a => query('run', `INSERT OR REPLACE INTO anime_overrides
    (slug, title, poster, synopsis, genres, status, rating, release_year, is_hidden)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [a.slug, a.title, a.poster, a.synopsis, a.genres, a.status, a.rating || null, a.release_year || null, a.is_hidden ? 1 : 0]),
  remove: slug => query('run', 'DELETE FROM anime_overrides WHERE slug = ?', [slug]),
  setPassword: (id, hash) => query('run', 'UPDATE admin_users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [hash, id]),
  getUser: id => query('get', 'SELECT * FROM admin_users WHERE id = ?', [id])
};
