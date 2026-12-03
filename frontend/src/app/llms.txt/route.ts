import { buildLlmsTxt, plainTextHeaders } from '@/lib/llms'

/** /llms.txt — prerendered; the version comes from the cached latest-release lookup. */
export async function GET() {
  return new Response(await buildLlmsTxt(), { headers: plainTextHeaders })
}
