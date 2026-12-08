
import 'dotenv/config';
import { pool } from './db.js';
import {
  randomBytes,
  scrypt as scryptCallback
} from 'node:crypto';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline';
import { emitKeypressEvents } from 'node:readline';

const scrypt = promisify(scryptCallback);

const ask = (rl, question) =>
  new Promise(resolve => rl.question(question, resolve));

function hiddenInput(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Run this script directly in Terminal.'));
      return;
    }

    process.stdout.write(question);
    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();

    let value = '';

    const cleanup = () => {
      process.stdin.removeListener('keypress', onKeypress);
      process.stdin.setRawMode(false);
      process.stdout.write('\n');
    };

    const onKeypress = (character, key) => {
      if (key?.ctrl && key.name === 'c') {
        cleanup();
        reject(new Error('Admin setup cancelled.'));
        return;
      }

      if (key?.name === 'return') {
        cleanup();
        resolve(value);
        return;
      }

      if (key?.name === 'backspace') {
        value = value.slice(0, -1);
        return;
      }

      if (character && !key?.ctrl && !key?.meta) {
        value += character;
      }
    };

    process.stdin.on('keypress', onKeypress);
  });
}

async function createAdmin() {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout
  });

  try {
    console.log('\n=== GigNova First Admin Setup ===\n');

    const name = (await ask(rl, 'Admin name: ')).trim();
    const email = (await ask(rl, 'Admin email: '))
      .trim()
      .toLowerCase();

    rl.close();

    if (!name || !email) {
      throw new Error('Name and email are required.');
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid email address.');
    }

    const [existing] = await pool.execute(
      'SELECT id FROM admin_users WHERE email = ? LIMIT 1',
      [email]
    );

    if (existing.length > 0) {
      throw new Error('An admin with this email already exists. No changes made.');
    }

    const password = await hiddenInput('Create password (minimum 12 characters): ');
    const confirmPassword = await hiddenInput('Confirm password: ');

    if (password.length < 12) {
      throw new Error('Password must contain at least 12 characters.');
    }

    if (password !== confirmPassword) {
      throw new Error('Passwords do not match.');
    }

    const salt = randomBytes(16);
    const hash = await scrypt(password, salt, 64);

    const passwordHash =
      `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;

    await pool.execute(
      `INSERT INTO admin_users (name, email, password_hash)
       VALUES (?, ?, ?)`,
      [name, email, passwordHash]
    );

    console.log('\nAdmin account created successfully!');
    console.log(`Admin email: ${email}`);
    console.log('Password saved as a secure scrypt hash.');
  } finally {
    if (!rl.closed) rl.close();
    await pool.end();
  }
}

createAdmin().catch(error => {
  console.error('\nAdmin setup failed:', error.message);
  process.exitCode = 1;
});
