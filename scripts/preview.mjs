// UI-only fixture preview for restricted Node environments. Docker uses the real API.
// Run `npm run dev` at the repository root. Unsupported fixture queries return 422.
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
await import('../frontend/scripts/copy-map-worker.mjs');
const args = process.argv.slice(2);
const port = args.includes('--port') ? args[args.indexOf('--port') + 1] : '4173';
const server = createServer((req,res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('Content-Type','application/json');
  if (url.pathname === '/health') return res.end(JSON.stringify({status:'ok',mode:'demo',adapter:'ui-test-fixtures'}));
  let name = 'all';
  if (url.pathname === '/v1/meta') name = 'meta';
  else {
    const p = url.searchParams;
    const active = ['country','confidence','satellite','start_date','end_date'].filter(k => p.get(k) && p.get(k) !== 'all');
    const days = p.get('days') || '7';
    if (active.length === 0 && days === '3') name = 'three-days';
    else if (days === '7' && active.length === 1 && p.get('country') === 'Malaysia') name = 'malaysia';
    else if (days === '7' && active.length === 1 && p.get('country') === 'Singapore') name = 'singapore';
    else if (days === '7' && active.length === 1 && p.get('confidence') === 'high') name = 'high';
    else if (active.length || days !== '7') {res.statusCode=422;return res.end(JSON.stringify({detail:'UI fixture preview supports default, Malaysia, Singapore, high confidence, or 3-day filters separately. Use Docker for the complete API.'}));}
  }
  try {
    const data = JSON.parse(readFileSync(root + `frontend/tests/fixtures/${name}.json`,'utf8'));
    if(url.searchParams.get('output')==='csv') {
      const keys=['id','country','count','max_frp','activity','priority','population'];
      res.setHeader('Content-Type','text/csv');
      return res.end(['data_mode,'+keys.join(','),...data.zones.map(z=>'demo,'+keys.map(k=>z[k]??'').join(','))].join('\n'));
    }
    res.end(JSON.stringify(data));
  } catch {res.statusCode=503;res.end(JSON.stringify({detail:'Generate UI fixtures first; see scripts/preview-fixtures.py'}));}
});
server.listen(8000,'127.0.0.1',()=>{
  const child=spawn(process.execPath,[root+'frontend/node_modules/next/dist/bin/next','dev','--webpack','--hostname','0.0.0.0','--port',port],{
    cwd:root+'frontend',env:{...process.env,API_INTERNAL_URL:'http://127.0.0.1:8000',NEXT_TELEMETRY_DISABLED:'1'},stdio:'inherit'});
  child.on('exit',code=>{server.close();process.exit(code??1);});
  for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{child.kill(signal);server.close();});
});
