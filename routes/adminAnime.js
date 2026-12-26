const express = require('express');
const bcrypt = require('bcrypt');
const anime = require('../models/anime');
const router = express.Router();

// Login wajib, dan form POST hanya diterima dari domain sendiri (anti-CSRF)
function guard(req, res, next) {
  if (!req.session.adminUser) return res.redirect('/admin/login');
  if (req.method === 'POST') {
    try {
      if (new URL(req.get('origin') || req.get('referer')).host !== req.get('host')) throw new Error();
    } catch {
      return res.status(403).send('Permintaan ditolak');
    }
  }
  next();
}

const wrap = fn => (req, res, next) => fn(req, res).catch(next);
const view = (req, res, name, data) => res.render(name, { user: req.session.adminUser, req, ...data });

router.get('/anime', guard, wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const item = req.query.edit ? await anime.get(String(req.query.edit)) : null;
  view(req, res, 'admin/anime', { title: 'Kelola Anime', items: await anime.list(q), item: item || {}, q });
}));

router.post('/anime', guard, wrap(async (req, res) => {
  const data = {};
  for (const key of ['slug', 'title', 'poster', 'synopsis', 'genres', 'status', 'rating', 'release_year']) {
    data[key] = String(req.body[key] || '').trim();
  }
  data.is_hidden = req.body.is_hidden === 'on';
  if (!/^[a-z0-9-]+$/.test(data.slug) || (data.poster && !/^https?:\/\//i.test(data.poster))) {
    return res.redirect('/admin/anime?error=invalid');
  }
  await anime.save(data);
  res.redirect('/admin/anime?success=updated');
}));

router.post('/anime/:slug/delete', guard, wrap(async (req, res) => {
  await anime.remove(req.params.slug);
  res.redirect('/admin/anime?success=deleted');
}));

router.get('/account', guard, (req, res) => view(req, res, 'admin/account', { title: 'Ganti Password' }));

router.post('/account', guard, wrap(async (req, res) => {
  const { current_password = '', new_password = '', confirm_password = '' } = req.body;
  const user = await anime.getUser(req.session.adminUser.id);
  if (new_password.length < 8 || new_password !== confirm_password ||
      !user || !(await bcrypt.compare(current_password, user.password_hash))) {
    return res.redirect('/admin/account?error=update_failed');
  }
  await anime.setPassword(user.id, await bcrypt.hash(new_password, 10));
  res.redirect('/admin/account?success=updated');
}));

module.exports = router;
