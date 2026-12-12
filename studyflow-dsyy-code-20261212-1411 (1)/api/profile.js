import { db } from 'hatchable';

export const access = 'user';
export const methods = ['GET', 'PUT'];

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const { rows } = await db.query(
      'SELECT data, updated_at FROM studyflow_profiles WHERE user_id = $1',
      [req.user.id]
    );
    return res.json({ profile: rows[0]?.data || null, updatedAt: rows[0]?.updated_at || null });
  }

  const profile = req.body?.profile;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return res.status(400).json({ error: 'A valid profile object is required.' });
  }
  const serialized = JSON.stringify(profile);
  if (serialized.length > 200000) {
    return res.status(413).json({ error: 'Profile is too large.' });
  }

  await db.query(
    `INSERT INTO studyflow_profiles (user_id, data, updated_at)
     VALUES ($1, $2::jsonb, now())
     ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [req.user.id, serialized]
  );
  return res.json({ ok: true, updatedAt: new Date().toISOString() });
}
