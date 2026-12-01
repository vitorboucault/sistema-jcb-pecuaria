// Executar na raiz. Requer jar Spring Boot executável, frontend/dist, Chrome e Docker.
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {once} from 'node:events';
import {join, extname} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';

const out = await mkdtemp(join(tmpdir(),'fin63-evidencias-'));
console.log(out);
const docker = (...args) => execFileSync('docker', args, {encoding:'utf8'}).trim();
const password = randomUUID(), secret = randomUUID();
const db = docker('run','--rm','-d','-p','127.0.0.1::5432','-e','POSTGRES_PASSWORD='+password,'-e','POSTGRES_DB=fin63','postgres:17-alpine');
const sql = query => docker('exec',db,'psql','-XAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','fin63','-c',query);
const sleep = ms => new Promise(r=>setTimeout(r,ms));
async function wait(fn, label) {
    for(let i=0;i<300;i++){const value=await fn(); if(value)return value; await sleep(100);}
    throw Error('Tempo esgotado: '+label);
}
let app, backend, server, chrome, ws, drop;
const profile=await mkdtemp(join(tmpdir(),'fin63-chrome-'));
const trace=[];
async function start(){
    app=spawn('java',['-jar','infra/target/infra-0.0.1-SNAPSHOT.jar','--server.port=0','--server.address=127.0.0.1','--spring.config.import=optional:classpath:/fin63-empty.properties'],{env:{...process.env,JCB_DB_URL:'jdbc:postgresql://'+docker('port',db,'5432/tcp')+'/fin63',JCB_DB_USERNAME:'postgres',JCB_DB_PASSWORD:password,JCB_JWT_SECRET:secret},stdio:['ignore','pipe','pipe']});
    let log=''; app.stdout.on('data',b=>{log=(log+b).slice(-20000)}); app.stderr.on('data',()=>{});
    const port=await wait(()=>{if(app.exitCode!==null)throw Error('Spring saiu: '+app.exitCode);return log.match(/Tomcat started on port (\d+)/)?.[1]},'Spring Boot');
    backend='http://127.0.0.1:'+port;
}
async function stop(proc){if(proc && proc.exitCode===null && proc.signalCode===null){const end=once(proc,'exit');proc.kill();await end;}}
try{
    await wait(()=>{try{return sql('select 1')==='1'}catch{return false}},'PostgreSQL');
    assert.equal(sql("select count(*) from information_schema.tables where table_schema='public'"),'0');
    await start();
    server=createServer(async(req,res)=>{
        try{
            const path=new URL(req.url,'http://localhost').pathname;
            if(path.startsWith('/api/')){
                const chunks=[];for await(const b of req)chunks.push(b);
                const body=Buffer.concat(chunks);
                const response=await fetch(backend+req.url,{method:req.method,headers:{'Content-Type':'application/json',...(req.headers.authorization?{Authorization:req.headers.authorization}:{})},body:body.length?body:undefined});
                const bytes=Buffer.from(await response.arrayBuffer());
                const financial=path.startsWith('/api/v1/financeiro/');
                const lost=financial && drop===req.method && response.ok;
                trace.push({method:req.method,url:req.url,status:response.status,lost,...(financial?{request:body.toString(),response:bytes.toString()}:{})});
                
                res.writeHead(response.status,{'Content-Type':response.headers.get('content-type')||'application/json'});res.end(bytes);return;
            }
            const file=path.startsWith('/assets/')?path.slice(1):'index.html';
            const bytes=await readFile(join('frontend/dist',file));
            res.setHeader('Content-Type',({'.js':'application/javascript','.html':'text/html','.css':'text/css'})[extname(file)]||'application/octet-stream');res.end(bytes);
        }catch{res.destroy();}
    });
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','about:blank'],{stdio:'ignore'});
    const port = await wait(async () => {
        try { return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; }
        catch { return null; }
    });
    const pages = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    ws = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
    const pending = new Map();
    let seq = 0;
    ws.addEventListener('message', event => {
        const message = JSON.parse(event.data);
        if (message.method === 'Fetch.requestPaused') {
            const p=message.params;
            const lost=p.request.method===drop && p.responseStatusCode>=200 && p.responseStatusCode<300;
            if(lost)drop=null;
            void call(lost?'Fetch.failRequest':'Fetch.continueRequest', {requestId:p.requestId,...(lost?{errorReason:'Failed'}:{})});
            return;
        }
        if (!message.id) return;
        const { resolve, reject } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
    });
    async function call(method, params = {}) {
        const id = ++seq;
        return new Promise((resolve, reject) => {
            pending.set(id, { resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
        });
    }
    async function evaluate(expression) {
        const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
        return result.result.value;
    }
    await call('Page.enable');
    await call('Fetch.enable',{patterns:[{urlPattern:'*/api/v1/financeiro/*',requestStage:'Response'}]});
    const interact=async(fn,...args)=>wait(()=>evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')'),String(args[0]));
    const click=(name,row)=>interact((name,row)=>{
        const el=[...document.querySelectorAll('button,a')].find(e=>e.offsetWidth && !e.disabled && e.textContent.trim()===name && (!row||e.closest('tr')?.innerText.includes(row)));
        if(el){el.click();return true;}
    },name,row);
    const input=(selector,value)=>interact((s,v)=>{
        const e=s.startsWith('label:')?[...document.querySelectorAll('[role=dialog] label')].find(l=>l.textContent.startsWith(s.slice(6)))?.control:[...document.querySelectorAll(s)].find(el=>el.offsetWidth);
        if(!e||!e.offsetWidth||e.disabled)return false;
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);
        e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));return true;
    },selector,value);
    const visible=str=>interact(s=>document.body.innerText.toLowerCase().includes(s.toLowerCase()),str);
    const go=path=>call('Page.navigate',{url:origin+path});
    const shot=async(name)=>writeFile(join(out,name+'.png'),Buffer.from((await call('Page.captureScreenshot')).data,'base64'));
    const rows=()=>JSON.parse(sql("select coalesce(json_agg(t order by descricao),'[]') from (select id,tipo,descricao,valor,situacao,data_transacao,data_efetivacao,data_vencimento,versao,excluido_em,historico_alteracoes from transacao_financeira)t"));
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bahia'}).format(new Date());
    async function check(stage, expected){
        const begin=trace.length;
        await go('/financeiro/visao-geral');
        const actual=await wait(()=>evaluate("(()=>{const a=[...document.querySelectorAll('section[aria-label=\"Resumo financeiro\"] dd')];return a.length===7 && a.map(e=>Number(e.firstChild.textContent.replace(/[^0-9,-]/g,'').replace(',','.')))})()"),stage);
        assert.deepEqual(actual,expected);
        const response=trace.slice(begin).find(t=>t.url.includes('/financeiro/resumo?')&&t.status===200);
        const data=JSON.parse(response.response);
        assert.deepEqual(['receitasRecebidas','despesasPagas','resultado','receitasPendentes','despesasPendentes','receitasVencidas','despesasVencidas'].map(k=>data[k]),expected);
        const persisted=rows(), totals=[0,0,0,0,0,0,0];
        for(const r of persisted.filter(r=>!r.excluido_em)){
            const receita=r.tipo==='RECEITA';
            if(r.situacao==='EFETIVADO'&&r.data_efetivacao.startsWith(today.slice(0,7)))totals[receita?0:1]+=r.valor;
            if(r.situacao==='PENDENTE'&&r.data_transacao.startsWith(today.slice(0,7)))totals[receita?3:4]+=r.valor;
        }
        totals[2]=totals[0]-totals[1];assert.deepEqual(totals,expected);
        await writeFile(join(out,stage+'.json'),JSON.stringify({expected,actual,data,persisted},null,2));await shot(stage); console.log(stage,actual);
        await go('/financeiro');
    }
    await go('/financeiro');
    await input('input[type=text]','dono');await input('input[type=password]','123456');await click('Acessar Fazenda');
    await visible('Financeiro do mês');await go('/financeiro');
    async function create(tipo,desc,valor,loss=false){
        await click('Novo lançamento');await input('#cadastro-tipo',tipo);await input('#cadastro-descricao',desc);
        await input('#cadastro-valor',String(valor));await input('#cadastro-categoria',tipo==='RECEITA'?'VENDA_LEITE':'ENERGIA');
        await input('#cadastro-referencia-data',today);
        if(loss)drop='POST';
        await click('Salvar lançamento');
        if(loss)await click('Tentar novamente a mesma operação');
        await visible(desc);
        await wait(()=>evaluate("!document.querySelector('[role=dialog]')"),'cadastro fechado');
    }
    await create('RECEITA','Receita FIN63',1500,true);await create('DESPESA','Despesa FIN63',500);
    await click('Contas a pagar');await visible('Despesa FIN63');await click('Contas a receber');await visible('Receita FIN63');
    await check('cadastro',[0,0,0,1500,500,0,0]);
    await click('Registrar recebimento','Receita FIN63');drop='POST';await click('Confirmar');await click('Reenviar mesma confirmação');await visible('Recebimento confirmado');
    await check('recebimento',[1500,0,1500,0,500,0,0]);
    await click('Registrar pagamento','Despesa FIN63');await click('Confirmar');await visible('Pagamento confirmado');
    await check('pagamento',[1500,500,1000,0,0,0,0]);
    await click('Editar','Despesa FIN63');await input('label:Valor (R$)','600');await input('label:Motivo da correção','Ajuste FIN63');await click('Salvar correção');
    await click('Ver histórico do lançamento corrigido');await visible('Ajuste FIN63');await shot('historico-correcao');await click('Fechar');
    await check('correcao',[1500,600,900,0,0,0,0]);
    await click('Excluir','Despesa FIN63');await input('label:Motivo da exclusão','Exclusão FIN63');
    await interact(()=>{const e=document.querySelector('[role=dialog] input[type=checkbox]');if(e){e.click();return true;}},'confirmação');
    drop='DELETE';await click('Confirmar exclusão');await click('Reenviar exclusão original');
    await click('Ver histórico do lançamento excluído');await visible('Exclusão FIN63');await shot('historico-exclusao');await click('Fechar');
    await check('exclusao',[1500,0,1500,0,0,0,0]);
    const before=rows();assert.equal(before.length,2);
    assert.deepEqual(before.map(r=>r.historico_alteracoes.length),[4,2]);
    await stop(app);await start();await check('reinicio',[1500,0,1500,0,0,0,0]);assert.deepEqual(rows(),before);
    const token=await evaluate("JSON.parse(localStorage.getItem('@jcb:user')).token");
    const lanc='/api/v1/financeiro/lancamentos';
    async function api(method,path,data){
        const r=await fetch(origin+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
        assert.ok(r.ok,method+' '+path+' '+r.status);return r.json();
    }
    const shifted=(date,days)=>new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
    const previa=shifted(today.slice(0,7)+'-01',-1);
    const base={tipo:'DESPESA',categoria:'ENERGIA',tipoDeCusto:'GERAL',situacao:'PENDENTE',valor:1,dataReferencia:today};
    const seed=data=>api('POST',lanc,{...base,chaveOperacao:randomUUID(),...data});
    const cruzado=await seed({descricao:'Competência anterior',dataReferencia:previa,situacao:'EFETIVADO',dataEfetivacao:today,valor:10});
    for(const [baseData,date,expected] of [['REFERENCIA',previa,true],['REFERENCIA',today,false],['EFETIVACAO',previa,false],['EFETIVACAO',today,true]]){
        const page=await api('GET',lanc+'?'+new URLSearchParams({ano:date.slice(0,4),mes:date.slice(5,7),baseData}));
        assert.equal(page.conteudo.some(row=>row.id===cruzado.id),expected);
    }
    await go('/financeiro/visao-geral');await visible('Receitas recebidas');
    const cards=()=>evaluate("[...document.querySelectorAll('section dd')].map(e=>Number(e.firstChild.textContent.replace(/[^0-9,-]/g,'').replace(',','.')))");
    assert.deepEqual(await cards(),[1500,10,1490,0,0,0,0]);
    await input('select','');await wait(()=>trace.some(t=>t.url==='/api/v1/financeiro/resumo?ano='+today.slice(0,4)),'resumo anual');await visible('Receitas recebidas');assert.deepEqual(await cards(),[1500,10,1490,0,0,0,0]);await shot('ano');
    await go('/dashboard');await visible('Faturamento recebido');
    assert.deepEqual((await cards()).slice(0,3),[1500,10,1490]);await shot('executivo');
    const vencimentos=[shifted(today,-1),today,shifted(today,1),null];
    for(const [i,dataVencimento] of vencimentos.entries())await seed({descricao:'Vencimento '+i,dataVencimento});
    await go('/financeiro');await click('Contas a pagar');
    for(const [i,label] of ['Vencida','Vence hoje','A vencer','Sem vencimento'].entries()){
        await interact((desc,label)=>[...document.querySelectorAll('tr')].some(r=>r.innerText.includes(desc)&&r.innerText.toLowerCase().includes(label.toLowerCase())), 'Vencimento '+i,label);
    }
    await shot('vencimentos');
    for(let i=0;i<17;i++)await seed({descricao:'Paginação '+i});
    await go('/financeiro');await interact(()=>{const e=[...document.querySelectorAll('button[aria-expanded]')].find(e=>e.offsetWidth&&e.textContent.trim().startsWith('Filtros'));if(e){e.click();return true;}},'Filtros');
    const filtro=(nome,val)=>interact((nome,val)=>{
        const e=[...document.querySelectorAll('label')].find(l=>l.offsetWidth&&l.firstChild.textContent.trim()===nome)?.control;
        if(!e)return false;e.value=val;e.dispatchEvent(new Event('change',{bubbles:true}));return true;
    },nome,val);
    await filtro('Tipo','DESPESA');await filtro('Categoria','ENERGIA');await filtro('Situação','PENDENTE');await click('Aplicar filtros');await visible('21 lançamentos');
    const pageIds=()=>JSON.parse(trace.filter(t=>t.url.includes('categoria=ENERGIA')&&t.method==='GET').at(-1).response).conteudo.map(r=>r.id);
    const first=pageIds();assert.equal(first.length,20);
    await click('Próxima');await visible('Página 2 de 2');const second=pageIds();assert.equal(second.length,1);assert.equal(new Set([...first,...second]).size,21);await shot('pagina2');
    const alvo=await api('GET',lanc+'/'+second[0]);
    await click('Editar',alvo.descricao);await input('label:Motivo da correção','Tentativa obsoleta');await input('label:Valor (R$)','3');
    await api('PATCH',lanc+'/'+alvo.id,{versao:alvo.versao,valor:2,motivo:'Transação concorrente'});
    await click('Salvar correção');await visible('Os dados podem ter sido alterados');
    assert.equal(trace.filter(t=>t.method==='PATCH').at(-1).status,409);
    const depois=rows().find(r=>r.id===alvo.id);assert.equal(depois.valor,2);assert.equal(depois.versao,alvo.versao+1);assert.equal(depois.historico_alteracoes.length,2);
    await shot('conflito');await writeFile(join(out,'persistencia-final.json'),JSON.stringify(rows(),null,2));
}finally{
    await writeFile(join(out,'http.json'),JSON.stringify(trace,null,2));ws?.close();
    await stop(chrome);server?.close();await stop(app);docker('stop',db);await rm(profile,{recursive:true,force:true});
}
