const { createClient } = require('@libsql/client');

// Meniru db.run/get/all milik sqlite3 agar kode lain tidak perlu diubah
module.exports = (url, authToken) => {
  const client = createClient({ url, authToken });
  let queue = Promise.resolve();

  const exec = (sql, args, done) => {
    if (typeof args === 'function') { done = args; args = []; }
    const result = queue.then(() => client.execute({ sql, args: (args || []).map(v => v === undefined ? null : v) }));
    queue = result.catch(() => {});
    result.then(
      r => setImmediate(() => done && done(null, r)),
      e => setImmediate(() => done ? done(e) : console.error('Database error:', e.message))
    );
  };

  return {
    serialize: fn => fn(),
    run: (sql, args, cb) => {
      if (typeof args === 'function') { cb = args; args = []; }
      exec(sql, args, cb && ((err, r) => cb.call(r ? { changes: r.rowsAffected, lastID: Number(r.lastInsertRowid || 0) } : {}, err)));
    },
    get: (sql, args, cb) => {
      if (typeof args === 'function') { cb = args; args = []; }
      exec(sql, args, (err, r) => cb(err, r && r.rows[0]));
    },
    all: (sql, args, cb) => {
      if (typeof args === 'function') { cb = args; args = []; }
      exec(sql, args, (err, r) => cb(err, r && r.rows));
    }
  };
};
