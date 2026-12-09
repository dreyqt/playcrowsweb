// Keep the archived data accessible to authorized admins. Every admin action
// explicitly validates the Supabase user and checks the existing admin_users table.
import { PublicError, text, uuid, readLimitedBody } from './validation.mjs'

const allowedOrigins = new Set(['https://playcrowsweb.vercel.app', 'http://localhost:4176', 'http://127.0.0.1:4176', 'http://localhost:8443', 'http://127.0.0.1:8443'])
const base = Deno.env.get('SUPABASE_URL')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const bucket = 'research-evidence'

async function api(path: string, init: RequestInit = {}) {
  const response = await fetch(`${base}${path}`, { ...init, headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', ...init.headers }, signal: AbortSignal.timeout(20000) })
  if (!response.ok) {
    const failure = await response.json().catch(() => ({}))
    // SQL exception text is mapped to bounded public errors; never return raw DB errors.
    if (failure.message === 'Invite unavailable') throw new PublicError('Invitation code is invalid, expired, already used, or revoked.', 403)
    if (failure.message === 'Request conflict') throw new PublicError('This request reference was already used for different information. Start a new submission.', 409)
    if (failure.message === 'Review conflict') throw new PublicError('Another administrator changed this submission. Refresh before reviewing.', 409)
    if (failure.message === 'Submission not found') throw new PublicError('Submission not found.', 404)
    throw new Error(`Research service request failed (${response.status}).`)
  }
  if (response.status === 204) return null
  return response.json()
}
function query(table: string, parameters: Record<string, string>) {
  return api(`/rest/v1/${table}?${new URLSearchParams(parameters)}`)
}
function rpc(name: string, body: unknown) { return api(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(body) }) }
async function takeLimit(bucketName: string, limit: number, seconds: number) {
  if (await rpc('research_take_rate_limit', { p_bucket: bucketName, p_limit: limit, p_seconds: seconds }) !== true) throw new PublicError('Too many attempts. Please wait before trying again.', 429)
}
async function requireAdmin(request: Request) {
  const authorization = request.headers.get('Authorization') || ''
  if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization) || authorization.length > 8000) throw new PublicError('Administrator sign-in is required.', 401)
  const response = await fetch(`${base}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: authorization }, signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw new PublicError('Your sign-in has expired. Sign in again.', 401)
  const user = await response.json()
  if (!user.id || user.is_anonymous) throw new PublicError('Administrator access is required.', 403)
  const admins = await query('admin_users', { select: 'user_id', user_id: `eq.${uuid(user.id)}`, limit: '1' })
  if (admins.length !== 1) throw new PublicError('This account is not authorized to review research.', 403)
  return user.id as string
}
async function adminAction(request: Request, bytes: Uint8Array) {
  const actor = await requireAdmin(request)
  await takeLimit(`admin:${actor}`, 180, 60)
  let body
  try { body = JSON.parse(new TextDecoder().decode(bytes)) } catch { throw new PublicError('Invalid request.') }
  if (!body || typeof body !== 'object') throw new PublicError('Invalid request.')
  if (body.action === 'list') {
    const parameters: Record<string, string> = { select: 'id,reference,status,created_at,reviewed_at,payload', order: 'created_at.desc,id.desc', limit: '101' }
    if (body.before) {
      const [createdAt, id] = text(body.before, 'Page cursor', 100, 1).split('|')
      if (!/^\d{4}-\d{2}-\d{2}T[0-9:.+-]+Z?$/.test(createdAt) || !Number.isFinite(Date.parse(createdAt))) throw new PublicError('Invalid page cursor.')
      parameters.or = `(created_at.lt.${createdAt},and(created_at.eq.${createdAt},id.lt.${uuid(id)}))`
    }
    const rows = await query('research_submissions', parameters)
    const visible = rows.slice(0, 100)
    const tail = visible[visible.length - 1]
    const invites = await query('research_invites', { select: 'id,label,created_at,expires_at,used_at,revoked_at', order: 'created_at.desc,id.desc', limit: '101' })
    return {
      submissions: visible.map((row: Record<string, any>) => ({ id: row.id, reference: row.reference, status: row.status, created_at: row.created_at, reviewed_at: row.reviewed_at, profile: row.payload.profile, entry_count: row.payload.entries.length })),
      invites: invites.slice(0, 100), invitesTruncated: invites.length > 100,
      nextBefore: rows.length > 100 ? `${tail.created_at}|${tail.id}` : null,
    }
  }
  if (body.action === 'createInvite') throw new PublicError('Research submissions are closed.', 410)
  if (body.action === 'revokeInvite') {
    const id = uuid(body.id)
    await api(`/rest/v1/research_invites?id=eq.${id}&revoked_at=is.null`, { method: 'PATCH', body: JSON.stringify({ revoked_at: new Date().toISOString() }) })
    return { success: true }
  }
  if (body.action === 'detail') {
    const id = uuid(body.id)
    const rows = await query('research_submissions', { select: '*', id: `eq.${id}`, limit: '1' })
    const submission = rows[0]
    if (!submission) throw new PublicError('Submission not found.', 404)
    const signed = await api(`/storage/v1/object/sign/${bucket}/${submission.proof_path}`, { method: 'POST', body: JSON.stringify({ expiresIn: 300 }) })
    const signedPath = signed.signedURL || signed.signedUrl
    const proofUrl = signedPath.startsWith('http') ? signedPath : `${base}/storage/v1${signedPath}`
    const reviews = await query('research_reviews', { select: 'id,submission_id,actor_id,previous_status,status,notes,created_at', submission_id: `eq.${id}`, order: 'created_at.desc', limit: '100' })
    const duplicates = await query('research_submissions', { select: 'id,reference', proof_sha256: `eq.${submission.proof_sha256}`, id: `neq.${id}`, limit: '10' })
    return { submission, proofUrl, reviews, duplicateEvidence: duplicates }
  }
  if (body.action === 'review') {
    if (!['pending', 'approved', 'rejected'].includes(body.status) || !['pending', 'approved', 'rejected'].includes(body.expectedStatus)) throw new PublicError('Invalid review status.')
    if (body.status === 'approved' && body.evidenceChecked !== true) throw new PublicError('Confirm that you checked the official-server evidence and source citations.')
    if (body.expectedReviewedAt !== null && (typeof body.expectedReviewedAt !== 'string' || body.expectedReviewedAt.length > 50 || !Number.isFinite(Date.parse(body.expectedReviewedAt)))) throw new PublicError('Refresh this submission before reviewing it.')
    const submission = await rpc('research_review_submission', { p_id: uuid(body.id), p_actor: actor, p_status: body.status, p_expected_status: body.expectedStatus, p_notes: text(body.notes, 'Review notes', 4000, 10), p_expected_reviewed_at: body.expectedReviewedAt })
    return { submission }
  }
  throw new PublicError('Unknown research action.')
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('origin') || ''
  const headers: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' }
  if (allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  headers['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type, x-client-info'
  headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
  const respond = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers })
  try {
    if (origin && !allowedOrigins.has(origin)) throw new PublicError('This website is not allowed to send research requests.', 403)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') throw new PublicError('Use POST for research requests.', 405)
    const type = request.headers.get('content-type') || ''
    if (type.startsWith('multipart/form-data')) throw new PublicError('Research submissions are closed.', 410)
    if (!type.startsWith('application/json')) throw new PublicError('Unsupported request type.', 415)
    const bytes = await readLimitedBody(request, 16384)
    return respond(await adminAction(request, bytes))
  } catch (error) {
    if (error instanceof PublicError) return respond({ error: error.message }, error.status)
    console.error('Research request failed; details omitted to protect player information.')
    return respond({ error: 'Research service is temporarily unavailable. Your draft is safe; please retry.' }, 503)
  }
})
