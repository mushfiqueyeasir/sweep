import { buildLlmsFullTxt, plainTextHeaders } from '@/lib/llms'

/** /llms-full.txt — prerendered; the version comes from the cached latest-release lookup. */
export async function GET() {
  return new Response(await buildLlmsFullTxt(), { headers: plainTextHeaders })
}
