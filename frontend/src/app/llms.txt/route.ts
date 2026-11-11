import { buildLlmsTxt, plainTextHeaders } from '@/lib/llms'

/** /llms.txt — prerendered at build time (no request or uncached data is read). */
export function GET() {
  return new Response(buildLlmsTxt(), { headers: plainTextHeaders })
}
