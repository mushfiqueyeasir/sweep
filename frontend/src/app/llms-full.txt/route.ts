import { buildLlmsFullTxt, plainTextHeaders } from '@/lib/llms'

/** /llms-full.txt — prerendered at build time (no request or uncached data is read). */
export function GET() {
  return new Response(buildLlmsFullTxt(), { headers: plainTextHeaders })
}
