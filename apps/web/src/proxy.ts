import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { canonicalOrigin, clientEnv, runtimeMode } from '@/env';
import { canonicalRedirect } from '@/lib/canonical';
import { contentSecurityPolicy, newNonce, usesNonce } from '@/lib/security-headers';

/**
 * Sends production requests on any other address to the public one (ADR-0029), sets the content
 * security policy (ADR-0034), then keeps the Supabase session cookie fresh (docs/tech/01).
 * Requests without a session cookie skip the refresh: most visitors haven't signed in yet.
 */
export async function proxy(request: NextRequest) {
  const moved = canonicalRedirect(request.nextUrl, canonicalOrigin());
  if (moved) return NextResponse.redirect(moved, 308);

  const env = clientEnv();
  const policy = contentSecurityPolicy({
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
    nonce: usesNonce(request.nextUrl.pathname) ? newNonce() : null,
    ...runtimeMode(),
  });
  // Next.js reads the nonce from the request's policy and puts it on its own scripts.
  const headers = new Headers(request.headers);
  headers.set('content-security-policy', policy);
  const pass = () => {
    const response = NextResponse.next({ request: { headers } });
    response.headers.set('content-security-policy', policy);
    return response;
  };

  if (!request.cookies.getAll().some(({ name }) => name.startsWith('sb-'))) return pass();

  let response = pass();
  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) {
            request.cookies.set(name, value);
            headers.set('cookie', request.cookies.toString());
          }
          response = pass();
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
  // Pages and server actions; not static files, images, the manifest, sitemap or robots rules.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|opengraph-image|og/|manifest.webmanifest|sitemap.xml|robots.txt|avatars/|brand/|fonts/).*)',
  ],
};
