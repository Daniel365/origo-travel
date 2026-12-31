import { createHash, createHmac, randomBytes } from 'crypto';

export interface SignedHeaders {
  'X-Timestamp': string;
  'X-Nonce': string;
  'X-Signature': string;
}

/** HMAC-SHA256 request signer; must match agent app/services/sign_service.py byte for byte. */
export class BackendSigner {
  static readonly windowSeconds = 300;

  constructor(private readonly secret: string) {}

  sign({
    method,
    path,
    timestamp,
    nonce,
    body,
  }: {
    method: string;
    path: string;
    timestamp: string;
    nonce: string;
    body: Buffer;
  }): string {
    const bodySha256 = createHash('sha256').update(body).digest('hex');
    const payload = [method.toUpperCase(), path, timestamp, nonce, bodySha256].join('\n');
    return createHmac('sha256', this.secret).update(payload, 'utf8').digest('hex');
  }

  headers({ method, path, body }: { method: string; path: string; body: Buffer }): SignedHeaders {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = randomBytes(8).toString('hex');
    const signature = this.sign({ method, path, timestamp, nonce, body });
    return { 'X-Timestamp': timestamp, 'X-Nonce': nonce, 'X-Signature': signature };
  }
}
