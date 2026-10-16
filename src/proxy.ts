import { type NextRequest } from 'next/server'
import { updateSession } from '@/utils/supabase/middleware'

export async function proxy(request: NextRequest) {
  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - Static asset files: images, fonts, audio/video, manifests, etc.
     */
    '/((?!_next/static|_next/image|favicon\\.ico|brand/|illustrations/|images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff|woff2|ttf|eot|otf|mp4|webm|mp3|ico|json|txt|csv)$).*)',
  ],
}
