const anime = require('../models/anime');

// Terapkan data dari admin di atas data API pada halaman /anime/:slug
module.exports = async (req, res, next) => {
  try {
    const data = await anime.get(req.path.split('/')[1]);
    if (!data) return next();
    const render = res.render.bind(res);
    res.render = (name, locals, cb) => {
      if (data.is_hidden) {
        res.status(404);
        return render('error', { title: 'Anime Tidak Ditemukan - KitaNime', error: { status: 404, message: 'Anime tidak tersedia' } }, cb);
      }
      if (locals && locals.anime) {
        for (const key of ['title', 'poster', 'synopsis', 'status', 'rating', 'release_year']) {
          if (!data[key]) continue;
          if (key === 'title' && locals.title) locals.title = locals.title.replace(locals.anime.title, () => data.title);
          locals.anime[key] = data[key];
        }
        if (data.genres) {
          locals.anime.genres = data.genres.split(',').map(g => g.trim()).filter(Boolean)
            .map(name => ({ name, slug: name.toLowerCase().replace(/\s+/g, '-') }));
        }
      }
      return render(name, locals, cb);
    };
    next();
  } catch (error) {
    next(error);
  }
};
