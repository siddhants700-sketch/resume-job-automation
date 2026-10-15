// Call from the application SERVER after a provider returns usage.
// No raw keys, prompts, resumes, or model responses are transmitted.
import { createHmac } from 'node:crypto';
export function maskedKeyMetadata(apiKey, ownerUserId, fingerprintSecret) {
  if (!fingerprintSecret || fingerprintSecret.length < 32) throw new Error('Use a dedicated fingerprint secret of at least 32 characters.');
  return { fingerprint: createHmac('sha256', fingerprintSecret).update(`${ownerUserId}\0${apiKey}`).digest('hex'), lastFour: apiKey.slice(-4) };
}
export async function recordUsage(event, { origin, secret }) {
  const url = new URL('/api/ingest', origin);
  if (url.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(url.hostname)) throw new Error('Remote telemetry requires HTTPS.');
  const { eventId, userId, provider, model, inputTokens, outputTokens, costUsd, occurredAt, key } = event;
  const response = await fetch(url, { method:'POST', redirect:'error', signal:AbortSignal.timeout(5000), headers:{'Content-Type':'application/json', Authorization:`Bearer ${secret}`}, body:JSON.stringify({eventId,userId,provider,model,inputTokens,outputTokens,costUsd,occurredAt,key:key ? {fingerprint:key.fingerprint,lastFour:key.lastFour}:undefined}) });
  if (!response.ok) throw new Error(`Usage recording failed (${response.status}).`);
}
