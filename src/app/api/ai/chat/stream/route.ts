import { getApiToken } from '@/lib/api/server'

const API_URL = (
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:8000'
).replace(/\/$/, '')

export async function POST(request: Request) {
  const token = await getApiToken()
  if (!token) {
    return Response.json({ detail: 'Unauthorized' }, { status: 401 })
  }

  let body: { sessionId?: string | null; content?: string; currentPath?: string | null }
  try {
    body = await request.json()
  } catch {
    return Response.json({ detail: 'Invalid JSON payload' }, { status: 400 })
  }

  const upstream = await fetch(`${API_URL}/api/v1/ai/chat/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(process.env.API_INTERNAL_KEY ? { 'X-Internal-Key': process.env.API_INTERNAL_KEY } : {}),
    },
    body: JSON.stringify({
      sessionId: body.sessionId || undefined,
      content: body.content,
      currentPath: body.currentPath || undefined,
    }),
    cache: 'no-store',
  })

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text().catch(() => 'Stream unavailable')
    return new Response(errText, {
      status: upstream.status,
      headers: { 'Content-Type': upstream.headers.get('Content-Type') || 'application/json' },
    })
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}
