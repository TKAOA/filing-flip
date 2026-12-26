const allowed=new Set(['www.sec.gov','data.sec.gov','efts.sec.gov']);
function error(msg,status){return new Response(msg,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})}
function valid(raw){let u;try{u=new URL(raw)}catch{return null}if(u.protocol!=='https:'||u.username||u.password||u.port||!allowed.has(u.hostname))return null;if(u.hostname==='data.sec.gov'&&!/^\/submissions\/CIK\d{10}(?:-submissions-\d+)?\.json$/.test(u.pathname))return null;if(u.hostname==='www.sec.gov'&&!(/^\/files\/company_tickers\.json$/.test(u.pathname)||/^\/Archives\/edgar\/data\/\d+\/[\d-]+\/[a-zA-Z0-9._-]+$/.test(u.pathname)))return null;if(u.hostname==='efts.sec.gov'&&u.pathname!=='/LATEST/search-index')return null;return u}
export async function GET(request){
 const target=valid(new URL(request.url).searchParams.get('url')||'');if(!target)return error('invalid or unsupported SEC URL',400);
 const contact=process.env.SEC_CONTACT;if(!contact||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))return error('configure SEC_CONTACT with a genuine contact email',503);
 let upstream;try{upstream=await fetch(target.href,{headers:{'User-Agent':`FilingFlip Research ${contact}`,'Accept':'application/json,text/html,text/plain,*/*'},redirect:'manual',signal:AbortSignal.timeout(30000)})}catch{return error('SEC download failed or timed out',502)}
 if(upstream.status>=300&&upstream.status<400)return error('SEC redirected request',502);
 const cap=32_000_000;if(Number(upstream.headers.get('content-length')||0)>cap)return error('SEC document exceeds 32 MB',413);
 if(!upstream.body)return error('empty SEC response',502);
 let total=0;const stream=upstream.body.pipeThrough(new TransformStream({transform(chunk,controller){total+=chunk.byteLength;if(total>cap){controller.error(new Error('document exceeds 32 MB'));return}controller.enqueue(chunk)}}));
 return new Response(stream,{status:upstream.status,headers:{'Content-Type':upstream.headers.get('content-type')||'text/plain; charset=utf-8','Cache-Control':upstream.ok?'public, s-maxage=300, max-age=60':'no-store','X-Content-Type-Options':'nosniff'}})
}
