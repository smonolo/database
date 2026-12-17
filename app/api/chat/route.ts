import { NextResponse } from 'next/server'
import { stepCountIs, streamText } from 'ai'
import { z } from 'zod'
import {
  AI_MODEL,
  buildSystemPrompt,
  createReadOnlyDatabaseTools,
} from '@/lib/ai-tools'
import { getBaseUrl } from '@/lib/auth'
import { getDatabaseUrl } from '@/lib/db'
import { getSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(4000),
      })
    )
    .min(1)
    .max(20),
  context: z
    .object({
      schema: z.string().max(128).optional(),
      table: z.string().max(128).optional(),
    })
    .optional(),
})

function extractGatewayCost(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== 'object') return null
  const gateway = (metadata as Record<string, unknown>).gateway
  if (!gateway || typeof gateway !== 'object') return null
  const raw = (gateway as Record<string, unknown>).cost
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string') {
    const parsed = Number(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const baseUrl = getBaseUrl(request)
  const origin = request.headers.get('origin')
  if (origin && origin !== baseUrl) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  if (!getDatabaseUrl()) {
    return NextResponse.json(
      { error: 'DATABASE_URL is not configured.' },
      { status: 503 }
    )
  }

  const hasGatewayAuth = Boolean(
    process.env.AI_GATEWAY_API_KEY?.trim() ||
    process.env.VERCEL_OIDC_TOKEN?.trim() ||
    process.env.VERCEL
  )
  if (!hasGatewayAuth) {
    return NextResponse.json(
      {
        error:
          'AI_GATEWAY_API_KEY is not configured. Add it to .env.local and restart the server.',
      },
      { status: 503 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = chatRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid chat request payload.' },
      { status: 400 }
    )
  }

  const startedAt = performance.now()

  try {
    const result = streamText({
      model: AI_MODEL,
      system: buildSystemPrompt(parsed.data.context),
      messages: parsed.data.messages.slice(-10),
      tools: createReadOnlyDatabaseTools(),
      stopWhen: stepCountIs(6),
      maxOutputTokens: 1024,
      providerOptions: {
        openai: {
          reasoningEffort: 'medium',
        },
      },
    })

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        const send = (obj: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`))
        }

        try {
          for await (const delta of result.textStream) {
            if (delta) {
              send({ t: 'd', v: delta })
            }
          }

          const [usage, providerMetadata] = await Promise.all([
            Promise.resolve(result.totalUsage).catch(() => null),
            Promise.resolve(result.providerMetadata).catch(() => null),
          ])

          const durationMs = Math.max(
            1,
            Math.round(performance.now() - startedAt)
          )
          const inputTokens = usage?.inputTokens ?? null
          const outputTokens = usage?.outputTokens ?? null
          const totalTokens =
            usage?.totalTokens ??
            (inputTokens !== null && outputTokens !== null
              ? inputTokens + outputTokens
              : null)
          const costUsd = extractGatewayCost(providerMetadata)

          send({
            t: 'm',
            model: AI_MODEL,
            durationMs,
            inputTokens,
            outputTokens,
            totalTokens,
            costUsd,
          })
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Stream interrupted.'
          send({ t: 'e', error: message })
        } finally {
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
      },
    })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to reach AI Gateway.'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
