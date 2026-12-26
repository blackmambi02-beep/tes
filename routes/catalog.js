const express = require('express');
const catalog = require('../models/catalog');
const animeApi = require('../services/animeApi');
const { getSetting } = require('../models/database');
const router = express.Router();

async function homeSections() {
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
  return active.map(s => ({ ...s, items: source[s.key].slice(0, s.limit) }));
}

router.get('/', async (req, res) => {
  res.render('index', {
    title: await getSetting('site_title') || 'KitaNime',
    description: await getSetting('site_description') || '',
    sections: await homeSections(),
    currentPage: 'home'
  });
});

// Form donasi (POST /) juga merender beranda, jadi butuh data yang sama
router.post('/', async (req, res, next) => {
  res.locals.sections = await homeSections();
  next();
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
  const data = {
    ...anime,
    genres: (anime.genres || '').split(',').map(g => g.trim()).filter(Boolean)
      .map(name => ({ name, slug: name.toLowerCase().replace(/\s+/g, '-') })),
    episodes: episodes.map(e => ({ episode: e.number }))
  };
  const base = { description: (anime.synopsis || '').slice(0, 160), anime: data, currentPage: 'anime' };
  if (!episode) {
    const list = req.path.endsWith('/episodes');
    return res.render(list ? 'anime-episodes' : 'anime-detail', { ...base, title: `${anime.title} - KitaNime`, episodes: data.episodes });
  }
  const quality = {};
  for (const r of [360, 480, 720, 1080]) if (episode[`v${r}`]) quality[r] = episode[`v${r}`];
  const qlist = Object.keys(quality).map(Number);
  const i = episodes.indexOf(episode);
  res.render('episode-player', {
    ...base,
    title: `${anime.title} Episode ${episode.number} - KitaNime`,
    episode: { number: episode.number, video_sources: quality[qlist[0]], qlist, quality, download_links: {}, fromCatalog: true },
    navigation: {
      isPrev: i > 0, prev: episodes[i - 1]?.number,
      isNext: i < episodes.length - 1, next: episodes[i + 1]?.number,
      all_episodes: data.episodes
    }
  });
});

module.exports = router;
