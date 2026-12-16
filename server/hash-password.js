import crypto from 'node:crypto';

const password = process.argv[2];
if (!password) {
  console.error('Usage: node server/hash-password.js "<password>"');
  process.exit(1);
}

const salt = crypto.randomBytes(16);
const hash = crypto.scryptSync(password, salt, 64);
console.log(`ADMIN_PASSWORD_HASH=scrypt$${salt.toString('base64')}$${hash.toString('base64')}`);
