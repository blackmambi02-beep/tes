const catalog = require('../models/catalog');

module.exports = async (req, res, next) => {
  const site = await catalog.settings();
  res.locals.site = site;
  res.locals.compress = site.compression_enabled !== '0';
  if (site.maintenance_mode === '1' && !req.path.startsWith('/admin') && !req.session.adminUser) {
    return res.status(503).render('error', { title: 'Maintenance',
      error: { status: 503, message: site.maintenance_message || 'Website sedang dalam maintenance.' } });
  }
  next();
};
