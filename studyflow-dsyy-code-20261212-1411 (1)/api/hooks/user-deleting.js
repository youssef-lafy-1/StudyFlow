import { db } from 'hatchable';

export const access = 'scheduler';
export const methods = ['POST'];

export default async function handler(req, res) {
  if (req.headers['x-hatchable-trigger'] !== 'user-deleting') {
    return res.status(403).json({ error: 'Platform-invoked only.' });
  }

  const user = req.body?.user;
  if (!user || typeof user.id !== 'string' || !user.id) {
    return res.status(400).json({ error: 'A valid platform user is required.' });
  }

  await db.query('DELETE FROM studyflow_profiles WHERE user_id = $1', [user.id]);
  return res.json({ ok: true });
}
