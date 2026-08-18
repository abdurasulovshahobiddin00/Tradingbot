import { GET as checkSignalsGET, POST as checkSignalsPOST } from './check-signals/route';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return checkSignalsGET(request);
}

export async function POST(request: Request) {
  return checkSignalsPOST(request);
}
