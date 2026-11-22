import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const PREFIX = 'v1'

function getKey(): Buffer {
  const raw = process.env.PLAID_TOKEN_ENCRYPTION_KEY
  if (!raw) {
    throw new Error('PLAID_TOKEN_ENCRYPTION_KEY is not configured')
  }
  const key = Buffer.from(raw, 'base64')
  if (key.length !== 32) {
    throw new Error('PLAID_TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded')
  }
  return key
}

/** AES-256-GCM encryption for Plaid access tokens at rest. */
export function encryptToken(plainText: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', getKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])
  return [
    PREFIX,
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    encrypted.toString('base64'),
  ].join(':')
}

export function decryptToken(payload: string): string {
  const [version, iv, tag, encrypted] = payload.split(':')
  if (version !== PREFIX || !iv || !tag || !encrypted) {
    throw new Error('Invalid encrypted Plaid token')
  }
  const decipher = createDecipheriv('aes-256-gcm', getKey(), Buffer.from(iv, 'base64'))
  decipher.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64')),
    decipher.final(),
  ]).toString('utf8')
}
