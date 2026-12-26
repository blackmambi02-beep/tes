const express = require('express');
const catalog = require('../models/catalog');
const router = express.Router();

const slugify = s => s.toLowerCase().trim().replace(/\s+/g, '-');
const shape = a => ({ ...a, genres: (a.genres || '').split(',').map(g => g.trim()).filter(Boolean).map(name => ({ name, slug: slugify(name) })) });
const all = async s => (await catalog.all(s)).map(shape);
const PER_PAGE = 24;

function paged(req, list) {
  const last = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(Math.max(parseInt(req.query.page) || 1, 1), last);
  return {
    animeList: list.slice((page - 1) * PER_PAGE, page * PER_PAGE),
    pagination: { current_page: page, last_visible_page: last, total_pages: last, has_next_page: page < last,
      has_previous_page: page > 1, next_page: page + 1, previous_page: page - 1 }
  };
}

async function homeSections() {
  const [layout, list] = await Promise.all([catalog.home(), all()]);
  const of = (key, value) => list.filter(a => a[key] === value);
  const source = { slider: list.filter(a => a.in_slider), ongoing: of('status', 'Ongoing'), complete: of('status', 'Complete'),
    latest: list, film: of('type', 'Film'), series: of('type', 'Series') };
  const link = { ongoing: '/ongoing', complete: '/complete', film: '/movies' };
  return layout.filter(s => s.on).map(s => ({ ...s, link: link[s.key] || '/search', items: source[s.key].slice(0, s.limit) }));
}

router.get('/', async (req, res) => {
  res.render('index', { title: res.locals.site.site_title || 'KitaNime', description: res.locals.site.site_description || '',
    sections: await homeSections(), currentPage: 'home' });
});
router.post('/', async (req, res, next) => {
  res.locals.sections = await homeSections();
  next();
});

router.get('/search', async (req, res) => {
  const keyword = String(req.query.q || '').trim();
  const searchResults = keyword ? await all(keyword) : [];
  res.render('search', { title: keyword ? `Pencarian: ${keyword}` : 'Pencarian', keyword, searchResults, genres: [],
    pagination: { current_page: 1, total_pages: 1 }, currentPage: 'search' });
});
router.get('/api/search/suggestions', async (req, res) => {
  const keyword = String(req.query.q || '').trim();
  const found = keyword.length < 2 ? [] : await all(keyword);
  res.json({ suggestions: found.slice(0, 5).map(({ title, slug, poster }) => ({ title, slug, poster })) });
});

for (const [path, view, key, value] of [['/ongoing', 'ongoing', 'status', 'Ongoing'], ['/complete', 'complete', 'status', 'Complete'], ['/movies', 'movie-list', 'type', 'Film']]) {
  router.get(path, async (req, res) => {
    const list = (await all()).filter(a => a[key] === value);
    res.render(view, { title: value, genreName: value, ...paged(req, list), currentPage: path.slice(1) });
  });
}
router.get('/genres', async (req, res) => {
  const count = {};
  for (const a of await all()) for (const g of a.genres) count[g.slug] = { ...g, count: (count[g.slug]?.count || 0) + 1 };
  res.render('genres', { title: 'Genre', genres: Object.values(count), currentPage: 'genres' });
});
router.get('/genres/:slug', async (req, res) => {
  const list = (await all()).filter(a => a.genres.some(g => g.slug === req.params.slug));
  const genreName = list[0]?.genres.find(g => g.slug === req.params.slug).name || req.params.slug;
  res.render('genre-detail', { title: genreName, genre: req.params.slug, genreName, genres: [], ...paged(req, list), currentPage: 'genres' });
});

router.get('/sitemap.xml', async (req, res, next) => {
  if (res.locals.site.sitemap_enabled === '0') return res.sendStatus(404);
  const base = `${req.protocol}://${req.get('host')}`;
  const urls = ['/', ...(await catalog.all()).map(a => `/nonton/${a.slug}`)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${base}${u}</loc></url>`).join('')}</urlset>`);
});

// Alamat lama dialihkan
router.use('/anime', (req, res) => res.redirect('/nonton' + req.url));

router.get(['/nonton/:slug', '/nonton/:slug/episodes', '/nonton/:slug/episode/:number'], async (req, res, next) => {
  const row = await catalog.get(req.params.slug);
  if (!row) return next();
  const episodes = await catalog.episodes(row.slug);
  const anime = { ...shape(row), episodes: episodes.map(e => ({ episode: e.number })) };
  const base = { description: (row.synopsis || '').slice(0, 160), anime, currentPage: 'anime' };
  if (!req.params.number) {
    const view = req.path.endsWith('/episodes') ? 'anime-episodes' : 'anime-detail';
    return res.render(view, { ...base, title: row.title, episodes: anime.episodes });
  }
  const i = episodes.findIndex(e => String(e.number) === req.params.number);
  if (i < 0) return next();
  const episode = episodes[i];
  const quality = {};
  for (const r of [360, 480, 720, 1080]) if (episode[`v${r}`]) quality[r] = episode[`v${r}`];
  const qlist = Object.keys(quality).map(Number);
  res.render('episode-player', { ...base, title: `${row.title} Episode ${episode.number}`,
    episode: { number: episode.number, video_sources: quality[qlist[0]], qlist, quality, download_links: {}, fromCatalog: true },
    navigation: { isPrev: i > 0, prev: episodes[i - 1]?.number, isNext: i < episodes.length - 1,
      next: episodes[i + 1]?.number, all_episodes: anime.episodes } });
});

module.exports = router;
