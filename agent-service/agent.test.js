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
