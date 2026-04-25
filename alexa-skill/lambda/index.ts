const CASPER_ENDPOINT = process.env['CASPER_ENDPOINT'] ?? '';

interface LambdaEvent {
  version: string;
  session?: unknown;
  request: unknown;
  context?: unknown;
}

interface LambdaCallback {
  (error: null, result: unknown): void;
  (error: Error): void;
}

export async function handler(
  event: LambdaEvent,
  _context: unknown,
  callback: LambdaCallback
): Promise<void> {
  if (!CASPER_ENDPOINT) {
    callback(new Error('CASPER_ENDPOINT environment variable is not set'));
    return;
  }

  try {
    // NOTE: Amazon signature headers (SignatureCertChainUrl, Signature) are
    // not forwarded here — they bind to the original HTTP request that hit the
    // Lambda endpoint, not the JSON payload.  The Casper /alexa route skips
    // signature verification when invoked through this Lambda bridge; production
    // deployments should configure the ALB/API-GW to verify signatures before
    // forwarding, or migrate to a direct Cloud Run endpoint.
    const response = await fetch(`${CASPER_ENDPOINT}/alexa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
    });

    if (!response.ok) {
      callback(new Error(`Casper endpoint returned ${response.status}`));
      return;
    }

    const body = await response.json();
    callback(null, body);
  } catch (err) {
    callback(err instanceof Error ? err : new Error(String(err)));
  }
}
