// Sesi disimpan di cookie bertanda tangan, jadi tetap terbaca oleh semua server Vercel
function createSessionConfig() {
  const isProduction = process.env.NODE_ENV === 'production';
  const secret = process.env.SESSION_SECRET;
  if (isProduction && !secret) {
    throw new Error('SESSION_SECRET belum diisi di Environment Variables');
  }
  return {
    name: 'kitanime.sid',
    keys: [secret || 'dev-only-secret'],
    secure: isProduction,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000
  };
}

module.exports = createSessionConfig;
