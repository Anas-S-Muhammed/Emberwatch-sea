import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: {params: Promise<{path: string[]}>}) {
  const {path} = await context.params;
  const endpoint = path.join('/');
  if (!['v1/meta', 'v1/explore', 'health'].includes(endpoint)) {
    return Response.json({detail: 'Not found'}, {status: 404});
  }
  const base = process.env.API_INTERNAL_URL || 'http://127.0.0.1:8000';
  try {
    const upstream = await fetch(`${base}/${endpoint}${request.nextUrl.search}`, {
      cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    const headers = new Headers({'Cache-Control': 'no-store'});
    for (const key of ['Content-Type', 'Content-Disposition']) {
      const value = upstream.headers.get(key);
      if (value) headers.set(key, value);
    }
    return new Response(upstream.body, {status: upstream.status, headers});
  } catch {
    return Response.json({detail: 'Cannot reach the data service. Check that the backend is running.'}, {status: 503});
  }
}
