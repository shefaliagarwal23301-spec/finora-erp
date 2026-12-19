import type { NextRequest } from 'next/server';
import app from '../../../../../backend/src/index';
import { invokeExpress } from '@/lib/express-bridge';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: NextRequest) {
  return invokeExpress(app as unknown as (req: unknown, res: unknown) => void, request);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
export const OPTIONS = handle;
