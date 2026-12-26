const express = require('express');
const catalog = require('../models/catalog');
const router = express.Router();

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

const view = (req, res, name, data) => res.render(name, { user: req.session.adminUser, req, ...data });
const text = v => String(v || '').trim();
const okUrl = v => !v || /^https?:\/\//i.test(v);

router.get('/anime', guard, async (req, res) => {
  const s = text(req.query.q);
  const item = req.query.edit ? await catalog.get(text(req.query.edit)) : null;
  view(req, res, 'admin/catalog', { title: 'Kelola Anime', items: await catalog.all(s), item: item || {}, s });
});

router.post('/anime', guard, async (req, res) => {
  const a = {};
  for (const k of ['slug', 'title', 'poster', 'synopsis', 'genres', 'status', 'rating', 'release_year']) a[k] = text(req.body[k]);
  a.in_slider = req.body.in_slider ? 1 : 0;
  if (!/^[a-z0-9-]+$/.test(a.slug) || !a.title || !okUrl(a.poster)) return res.redirect('/admin/anime?error=invalid');
  if (a.in_slider && (await catalog.sliderCount(a.slug)).n >= 5) return res.redirect('/admin/anime?error=slider_full');
  await catalog.save(a);
  res.redirect(`/admin/anime/${a.slug}/episodes?success=updated`);
});

router.post('/anime/:slug/delete', guard, async (req, res) => {
  await catalog.remove(req.params.slug);
  res.redirect('/admin/anime?success=deleted');
});

router.get('/anime/:slug/episodes', guard, async (req, res) => {
  const anime = await catalog.get(req.params.slug);
  if (!anime) return res.redirect('/admin/anime');
  const episodes = await catalog.episodes(anime.slug);
  const item = episodes.find(e => String(e.number) === req.query.edit) || {};
  view(req, res, 'admin/episodes', { title: `Episode ${anime.title}`, anime, episodes, item });
});

router.post('/anime/:slug/episodes', guard, async (req, res) => {
  const e = { slug: req.params.slug, number: parseInt(req.body.number, 10) };
  for (const k of ['v360', 'v480', 'v720', 'v1080']) e[k] = text(req.body[k]);
  const urls = [e.v360, e.v480, e.v720, e.v1080];
  const base = `/admin/anime/${encodeURIComponent(e.slug)}/episodes`;
  if (!(e.number > 0) || !urls.some(Boolean) || !urls.every(okUrl) || !(await catalog.get(e.slug))) return res.redirect(`${base}?error=invalid`);
  await catalog.saveEpisode(e);
  res.redirect(`${base}?success=updated`);
});

router.post('/anime/:slug/episodes/:number/delete', guard, async (req, res) => {
  await catalog.removeEpisode(req.params.slug, req.params.number);
  res.redirect(`/admin/anime/${encodeURIComponent(req.params.slug)}/episodes?success=deleted`);
});

router.get('/beranda', guard, async (req, res) => {
  view(req, res, 'admin/home', { title: 'Kelola Beranda', sections: await catalog.home() });
});

router.post('/beranda', guard, async (req, res) => {
  await catalog.saveHome(catalog.DEFAULT_HOME.map(d => ({
    key: d.key,
    title: text(req.body[`${d.key}_title`]) || d.title,
    on: !!req.body[`${d.key}_on`],
    order: parseInt(req.body[`${d.key}_order`], 10) || d.order,
    limit: Math.min(parseInt(req.body[`${d.key}_limit`], 10) || d.limit, d.key === 'slider' ? 5 : 48)
  })));
  res.redirect('/admin/beranda?success=updated');
});

module.exports = router;
