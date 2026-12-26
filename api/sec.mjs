// Filing Flip SEC gateway. Vercel Node.js function.
const HOSTS = new Set(['www.sec.gov','data.sec.gov','efts.sec.gov']);
let lastRequest = 0;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function validate(input) {
  let u;
  try { u = new URL(input); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !HOSTS.has(u.hostname)) return null;
  if (u.hostname === 'data.sec.gov' && !/^\/submissions\/CIK\d{10}(?:-submissions-\d+)?\.json$/.test(u.pathname)) return null;
  if (u.hostname === 'www.sec.gov' && !(/^\/files\/company_tickers\.json$/.test(u.pathname) || /^\/Archives\/edgar\/data\/\d+\/[\d-]+\/[a-zA-Z0-9._-]+$/.test(u.pathname))) return null;
  if (u.hostname === 'efts.sec.gov' && u.pathname !== '/LATEST/search-index') return null;
  if (u.searchParams.size > 8) return null;
  return u;
}
const plain = (text,status=200) => new Response(text,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
export async function GET(request) {
  const endpoint = new URL(request.url);
  const target = validate(endpoint.searchParams.get('url') || '');
  if (!target) return plain('invalid or unsupported SEC URL',400);
  const email = process.env.SEC_CONTACT;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return plain('SEC_CONTACT must be set to a real email in Vercel environment variables',503);
  // Instance-level spacing only. Public deployments need a centralized limiter.
  const delay = Math.max(0,1000-(Date.now()-lastRequest));
  if(delay) await sleep(delay);
  lastRequest=Date.now();
  let response;
  try {
    response = await fetch(target.href, {
      headers:{'User-Agent':`FilingFlip Research ${email}`,'Accept':'application/json,text/html,text/plain,*/*'},
      redirect:'manual',signal:AbortSignal.timeout(25000)
    });
  } catch { return plain('SEC connection failed or timed out; retry later',502); }
  if(response.status>=300 && response.status<400) return plain('SEC redirected the request; check the original SEC URL',502);
  if(Number(response.headers.get('content-length')||0)>8_000_000) return plain('SEC document exceeds the 8 MB download limit',413);
  const body=await response.arrayBuffer();
  if(body.byteLength>8_000_000) return plain('SEC document exceeds the 8 MB download limit',413);
  return new Response(body,{status:response.status,headers:{
    'Content-Type':response.headers.get('content-type')||'text/plain; charset=utf-8',
    'Cache-Control':response.ok?'public, s-maxage=300, max-age=60':'no-store',
    'X-Content-Type-Options':'nosniff'
  }});
}
