import test from 'node:test';
import assert from 'node:assert/strict';
import { evidence, generatePlan, publicRepositories } from './agent.js';

test('el agente usa dos intereses distintos y no inventa una coincidencia', () => {
  const result = evidence({ interests:'IA, música, finanzas' }, { interests:'diseño, música, robótica' });
  assert.deepEqual(result.shared,['música']);
  assert.deepEqual(result.myTopics,['IA','música']);
  assert.deepEqual(result.theirTopics,['diseño','música']);
});
test('sin modelo hay un plan editable y no se ejecuta ninguna acción', async () => {
  const mine={name:'Lía',interests:'IA'}, theirs={name:'Sol',interests:'diseño'};
  const result=await generatePlan({mine,theirs,memory:'Su prototipo accesible',details:evidence(mine,theirs),key:''});
  assert.equal(result.source,'local'); assert.match(result.message,/Su prototipo accesible/);
});
test('GitHub solo consulta un usuario válido y descarta repos privados y forks', async () => {
  let calls=0;
  assert.deepEqual(await publicRepositories('https://example.com',async()=>{calls++;}),[]); assert.equal(calls,0);
  const repos=await publicRepositories('jeanethS',async()=>({ok:true,json:async()=>[
    {name:'visible',description:'Demo',language:'JS',private:false,fork:false},
    {name:'privado',private:true,fork:false}, {name:'copia',private:false,fork:true}
  ]}));
  assert.deepEqual(repos.map(item=>item.name),['visible']);
});
test('Gemini solo puede invocar GitHub tras consentimiento y como máximo una ronda', async () => {
  const mine={name:'Lía',interests:'IA',github:'lia'}, theirs={name:'Sol',interests:'diseño',github:'sol'};
  const requests=[]; const lookups=[];
  const request=async (_url, options) => {
    requests.push(JSON.parse(options.body));
    const data=requests.length === 1
      ? { candidates:[{content:{role:'model',parts:[{functionCall:{name:'lookup_public_repos',args:{person:'B'}}}]}}] }
      : { candidates:[{content:{parts:[{text:JSON.stringify({question:'¿Qué explorarían?',nextStep:'Compartir un repo',message:'Hola Sol, soy Lía. ¿Compartimos el repo?',why:'Dos intereses compartidos'})}]}}] };
    return {ok:true,json:async()=>data};
  };
  const result=await generatePlan({mine,theirs,memory:'Hablamos de interfaces',details:evidence(mine,theirs),key:'test',allowGithub:true,lookupGithub:async handle=>{lookups.push(handle);return [{name:'demo'}];},request});
  assert.equal(result.source,'gemini'); assert.deepEqual(lookups,['sol']);
  assert.equal(requests.length,2);
  assert.equal(requests[0].toolConfig.functionCallingConfig.mode,'AUTO');
  assert.equal(requests[1].toolConfig.functionCallingConfig.mode,'NONE');
  assert.equal(requests[1].contents[2].parts[0].functionResponse.response.repos[0].name,'demo');
});
test('sin consentimiento no se exponen herramientas al modelo', async () => {
  const mine={name:'Lía',interests:'IA',github:'lia'}, theirs={name:'Sol',interests:'diseño',github:'sol'};
  let payload;
  await generatePlan({mine,theirs,memory:'',details:evidence(mine,theirs),key:'test',allowGithub:false,request:async (_url,options)=>{
    payload=JSON.parse(options.body);return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({question:'¿Qué intentaste?',nextStep:'Compartir idea',message:'Hola Sol, soy Lía.',why:'Intereses aportados'})}]}}]})};
  }});
  assert.equal(payload.tools,undefined);
});
test('Cloud Run usa su identidad y el proyecto con créditos sin API key', async () => {
  const mine={name:'Lía',interests:'IA'}, theirs={name:'Sol',interests:'diseño'};
  let endpoint, headers;
  const result=await generatePlan({mine,theirs,memory:'',details:evidence(mine,theirs),cloudProject:'gdp-event-vx6lce',accessToken:async()=> 'test-token',request:async (url,options)=>{
    endpoint=url; headers=options.headers;
    return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({question:'¿Qué intentaste?',nextStep:'Compartir idea',message:'Hola Sol, soy Lía.',why:'Intereses aportados'})}]}}]})};
  }});
  assert.equal(result.source,'gemini');
  assert.match(endpoint,/\/projects\/gdp-event-vx6lce\/locations\/global\/publishers\/google\/models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(headers.Authorization,'Bearer test-token');
  assert.equal(headers['x-goog-api-key'],undefined);
});
