const express = require('express');
const catalog = require('../models/catalog');
const animeApi = require('../services/animeApi');
const { getSetting } = require('../models/database');
const router = express.Router();

router.get('/', async (req, res) => {
  const [layout, all] = await Promise.all([catalog.home(), catalog.all()]);
  const active = layout.filter(s => s.on);
  const api = active.some(s => s.key.startsWith('api_')) ? await animeApi.getHomeData().catch(() => null) : null;
  const source = {
    slider: all.filter(a => a.in_slider),
    ongoing: all.filter(a => a.status === 'Ongoing'),
    complete: all.filter(a => a.status === 'Complete'),
    latest: all,
    api_ongoing: api?.ongoing_anime || [],
    api_complete: api?.complete_anime || []
  };
  res.render('home', {
    title: await getSetting('site_title') || 'KitaNime',
    description: await getSetting('site_description') || '',
    sections: active.map(s => ({ ...s, items: source[s.key].slice(0, s.limit) })),
    currentPage: 'home'
  });
});

router.get('/search', async (req, res, next) => {
  const keyword = String(req.query.q || '').trim();
  const local = keyword ? await catalog.all(keyword) : [];
  if (!local.length) return next();
  const [found, genres] = await Promise.all([
    animeApi.searchAnime(keyword).catch(() => null),
    animeApi.getGenres().catch(() => [])
  ]);
  const others = (found?.data || []).filter(a => !local.some(l => l.slug === a.slug));
  res.render('search', {
    title: `Pencarian: ${keyword} - KitaNime`, keyword, genres: genres || [],
    searchResults: [...local, ...others], pagination: { current_page: 1, total_pages: 1 }, currentPage: 'search'
  });
});

router.get(['/anime/:slug', '/anime/:slug/episodes', '/anime/:slug/episode/:number'], async (req, res, next) => {
  const anime = await catalog.get(req.params.slug);
  if (!anime) return next();
  const episodes = await catalog.episodes(anime.slug);
  let episode = null;
  if (req.params.number) {
    episode = episodes.find(e => String(e.number) === req.params.number);
    if (!episode) return next();
  }
  const sources = episode ? [360, 480, 720, 1080].filter(r => episode[`v${r}`]).map(r => ({ res: r, url: episode[`v${r}`] })) : [];
  res.render('catalog-anime', {
    title: `${anime.title}${episode ? ` Episode ${episode.number}` : ''} - KitaNime`,
    description: (anime.synopsis || '').slice(0, 160),
    anime, episodes, episode, sources, currentPage: 'anime'
  });
});

module.exports = router;
