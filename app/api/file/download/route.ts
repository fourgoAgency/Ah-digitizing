import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'change-me';

// Only proxy files stored in Firebase / Google Cloud Storage (prevents the route being used as an open proxy).
const ALLOWED_HOSTS = new Set(['firebasestorage.googleapis.com', 'storage.googleapis.com']);

function verifySessionToken(token?: string | null) {
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET) as { role?: string; admin?: boolean };
  } catch {
    return null;
  }
}

function isAuthorized(req: NextRequest) {
  const admin = verifySessionToken(req.cookies.get('admin_session')?.value);
  if (admin) return true;
  const session = verifySessionToken(req.cookies.get('session')?.value);
  return Boolean(session && (session.admin || session.role === 'admin' || session.role === 'designer'));
}

function safeFileName(name: string) {
  return name.replace(/[\\/:*?"<>|\r\n]+/g, '-').trim() || 'download';
}

/**
 * Streams a Firebase Storage file back with `Content-Disposition: attachment`, so the browser
 * downloads it with its original name. Fetching the storage URL directly from the browser is
 * blocked by CORS, which is why the old client-side blob download failed.
 */
export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawUrl = req.nextUrl.searchParams.get('url') || '';
  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: 'Invalid file URL.' }, { status: 400 });
  }

  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) {
    return NextResponse.json({ error: 'File host not allowed.' }, { status: 400 });
  }

  const fallbackName = decodeURIComponent(target.pathname.split('/').pop() || '').split('/').pop() || 'download';
  const fileName = safeFileName(req.nextUrl.searchParams.get('name') || fallbackName);

  const upstream = await fetch(target.toString());
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: `Unable to fetch file (${upstream.status}).` }, { status: 502 });
  }

  const headers = new Headers();
  headers.set('Content-Type', upstream.headers.get('content-type') || 'application/octet-stream');
  const length = upstream.headers.get('content-length');
  if (length) headers.set('Content-Length', length);
  headers.set(
    'Content-Disposition',
    `attachment; filename="${fileName.replace(/[^\x20-\x7E]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
  );
  headers.set('Cache-Control', 'private, no-store');

  return new Response(upstream.body, { status: 200, headers });
}
