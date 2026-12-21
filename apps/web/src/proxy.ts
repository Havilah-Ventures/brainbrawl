import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { canonicalOrigin, clientEnv } from '@/env';
import { canonicalRedirect } from '@/lib/canonical';

/**
 * Sends production requests on any other address to the public one (ADR-0029), then keeps the
 * Supabase session cookie fresh (docs/tech/01). Requests without a session cookie pass
 * straight through: most visitors haven't signed in yet, and nothing here needs one.
 */
export async function proxy(request: NextRequest) {
  const moved = canonicalRedirect(request.nextUrl, canonicalOrigin());
  if (moved) return NextResponse.redirect(moved, 308);

  if (!request.cookies.getAll().some(({ name }) => name.startsWith('sb-')))
    return NextResponse.next();

  let response = NextResponse.next({ request });
  const env = clientEnv();
  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    },
  );
  // Verifies the token and refreshes it when it is close to expiring.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  // Pages and server actions; not static files, images or the manifest.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|opengraph-image|og/|manifest.webmanifest|avatars/|brand/|fonts/).*)',
  ],
};
