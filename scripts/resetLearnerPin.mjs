// Sets a new sign-in PIN for an existing learner account (no recovery email exists for username accounts).
// Usage (PowerShell):
//   npm i --no-save firebase-admin
//   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\service-account.json"   # keep the key OUTSIDE the repo
//   $env:FIREBASE_TARGET = "staging"   # optional: act on the staging project (with its own key)
//   $env:NEW_PIN = "<new PIN>"
//   node scripts/resetLearnerPin.mjs <uid>
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { resolveProjectId } from './lib/firebaseTarget.mjs';
import { getAuth } from 'firebase-admin/auth';

const PROJECT_ID = resolveProjectId();
// Same rule as pinToPassword in src/utils/username.ts: a new PIN is exactly 4 digits, and Firebase (6
// characters minimum) stores it with this fixed suffix. Never change it: four-digit accounts would be locked out.
const PIN_PASSWORD_SUFFIX = '#ev';

const uid = process.argv[2];
const pin = process.env.NEW_PIN;

if (!uid || !pin) {
  console.error('Usage: set NEW_PIN, then run: node scripts/resetLearnerPin.mjs <uid>');
  process.exit(1);
}
if (!/^[0-9]{4}$/.test(pin.trim())) {
  console.error('PIN must be exactly 4 digits.');
  process.exit(1);
}
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Set GOOGLE_APPLICATION_CREDENTIALS to the service-account key path.');
  process.exit(1);
}

initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });

try {
  const before = await getAuth().getUser(uid);
  console.log(`Account: ${before.email}`);
  await getAuth().updateUser(uid, { password: `${pin.trim()}${PIN_PASSWORD_SUFFIX}` });
  console.log('PIN updated. The learner can sign in with the new PIN; her progress is unchanged.');
} catch (err) {
  console.error('Failed:', err.message);
  process.exit(1);
}
