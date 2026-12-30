import { describe, expect, it } from 'vitest';
import { signRequest, sha256HexOf } from '@/lib/sigv4';

describe('signRequest', () => {
  it('matches the AWS SigV4 GET Object example vector', () => {
    const signed = signRequest({
      method: 'GET',
      url: 'https://examplebucket.s3.amazonaws.com/test.txt',
      headers: { range: 'bytes=0-9' },
      payloadHash: sha256HexOf(''),
      region: 'us-east-1',
      service: 's3',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      amzDate: '20130524T000000Z',
    });

    expect(signed.headers.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
        'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, ' +
        'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41'
    );
  });

  it('includes the session token in the signed headers when present', () => {
    const signed = signRequest({
      method: 'PUT',
      url: 'https://bucket.example.com/items/a/b-full.webp',
      payloadHash: sha256HexOf('hello'),
      region: 'auto',
      service: 's3',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      sessionToken: 'token-123',
      amzDate: '20260101T000000Z',
    });

    expect(signed.headers['x-amz-security-token']).toBe('token-123');
    expect(signed.headers.authorization).toContain('x-amz-security-token');
  });
});
