const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path');

// Fake upstream uses an isolated local port. No real model or key is used.
async function fixture(key) {
  let reply = { status: 200, payload: {} };
  const upstream = http.createServer((req,res) => {
    req.resume();
    req.on('end', () => { res.writeHead(reply.status, {'content-type':'application/json'}); res.end(JSON.stringify(reply.payload)); });
  });
  await new Promise(resolve => upstream.listen(0,'127.0.0.1',resolve));
  const probe = http.createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const child = spawn(process.execPath,['server.mjs'],{
    cwd:path.join(__dirname,'..'),
    env:{...process.env,PORT:String(port),HOST:'127.0.0.1',OPENAI_API_KEY:key ? 'test-only-placeholder' : '',OPENAI_BASE_URL:'http://127.0.0.1:'+upstream.address().port},
    stdio:['ignore','pipe','pipe']
  });
  await new Promise((resolve,reject) => {
    const timer=setTimeout(()=>reject(new Error('Server startup timed out')),5000);
    child.stdout.once('data',()=>{clearTimeout(timer);resolve();});
    child.once('error',reject);
  });
  return {
    url:'http://127.0.0.1:'+port,
    set(value){reply=value;},
    async close(){child.kill();await new Promise(resolve=>child.once('exit',resolve));await new Promise(resolve=>upstream.close(resolve));}
  };
}
const input={title:'虚构测试：与辉同行股权更正',body:'本次与辉同行股权出售披露进行更正。',disclosureDate:'2026-12-10'};
function validAnalysis(){return {same_event:true,event_match_reason:'测试',match_confidence:'high',classification:'fact',relation:'corrects',summary:input.body,evidence_excerpt:input.body,event_date:'',disclosure_date:'2026-12-10',status_change:'correction',status_summary:'待核验',claims:[{kind:'fact',text:input.body,evidence_excerpt:input.body}]};}
function payload(analysis){return {output:[{content:[{type:'output_text',text:JSON.stringify(analysis)}]}]};}
async function post(f, body=JSON.stringify(input)){return fetch(f.url+'/api/analyze',{method:'POST',headers:{'content-type':'application/json'},body});}

test('未配置模型：健康检查透明、分析返回503、密钥不下发',async()=>{
  const f=await fixture(false);
  try {
    const health=await (await fetch(f.url+'/api/health')).json();
    assert.deepEqual(health,{modelConfigured:false,model:null});
    assert.equal((await post(f)).status,503);
    assert.equal((await fetch(f.url+'/.env')).status,404);
  } finally {await f.close();}
});
test('可选模型适配器：输入异常、上游异常和引文验证',async(t)=>{
  const f=await fixture(true);
  try {
    await t.test('无效JSON与缺正文返回400',async()=>{
      assert.equal((await post(f,'{')).status,400);
      assert.equal((await post(f,JSON.stringify({title:'标题'}))).status,400);
    });
    await t.test('超长请求返回413',async()=>{assert.equal((await post(f,JSON.stringify({...input,body:'a'.repeat(41000)}))).status,413);});
    await t.test('限流与上游故障返回可恢复错误',async()=>{
      f.set({status:429,payload:{}});assert.equal((await post(f)).status,503);
      f.set({status:500,payload:{}});assert.equal((await post(f)).status,502);
    });
    await t.test('缺结构结果与非法枚举返回502',async()=>{
      f.set({status:200,payload:{}});assert.equal((await post(f)).status,502);
      f.set({status:200,payload:payload({...validAnalysis(),classification:'certain'})});assert.equal((await post(f)).status,502);
    });
    await t.test('合法结构保留输入证据、缺失日期不补造',async()=>{
      f.set({status:200,payload:payload({...validAnalysis(),event_date:'2020-01-01'})});
      const r=await post(f);assert.equal(r.status,200);
      const {analysis}=await r.json();assert.equal(analysis.event_date,'');assert.equal(analysis.evidence_excerpt,input.body);
    });
    await t.test('编造的引文被清除且禁止状态变化',async()=>{
      f.set({status:200,payload:payload({...validAnalysis(),evidence_excerpt:'这句话没有出现在原文中'})});
      const {analysis}=await (await post(f)).json();assert.equal(analysis.evidence_excerpt,'');assert.equal(analysis.status_change,'none');
    });
    await t.test('PDF类型、HEAD、404和不支持的方法',async()=>{
      const r=await fetch(f.url+'/sources/2024072501073_c.pdf',{method:'HEAD'});
      assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal((await r.text()).length,0);
      assert.equal((await fetch(f.url+'/does-not-exist')).status,404);
      assert.equal((await fetch(f.url+'/',{method:'DELETE'})).status,405);
    });
  } finally {await f.close();}
});
