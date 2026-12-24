const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function setup(mode='paper'){
  const nodes=new Map();let now=0,interval=null;
  const node=()=>({textContent:'',className:'',classList:{remove(){},add(){},toggle(){}}});
  const ctx=vm.createContext({console,structuredClone,performance:{now:()=>now},
    document:{querySelector:s=>s.includes('goalMode')?{value:mode}:(nodes.has(s)?nodes.get(s):(nodes.set(s,node()),nodes.get(s)))},
    setInterval:f=>(interval=f,1),clearInterval:()=>{interval=null;},setTimeout:()=>1,clearTimeout(){},
    YardModel:require('../yard-model.js')});
  const source=fs.readFileSync(require.resolve('../app.js'),'utf8');
  vm.runInContext(source.slice(0,source.indexOf('function labelStatus')),ctx);
  vm.runInContext(`
    cars=['A','B','C','D','E'].map(id=>({id,destination:'1',length:15}));destinationOptions=['1'];
    tracks=[{name:'I',capacity:120,initialText:'E,D,C',goalText:'E,A,D,B,C'},
      {name:'II',capacity:140,initialText:'B,A',goalText:''}];
    renderEditors=renderDestinationOrder=renderDestinationManager=renderInitialPreview=invalidate=clearError=()=>{};
    let failure='';
  `,ctx);
  return {run:s=>vm.runInContext(s,ctx),nodes,tick:ms=>{now=ms;interval?.();},hasTimer:()=>interval!==null};
}
test('paper mode ignores hidden custom goal when editing vehicle',()=>{
  const c=setup();assert.equal(c.run(`updateVehicle('E',{id:'E',destination:'1',length:70},m=>failure=m)`),true);
  assert.equal(c.run(`cars.find(c=>c.id==='E').length`),70);
});
test('custom goal overcapacity is rejected and identified',()=>{
  const c=setup('custom');assert.equal(c.run(`updateVehicle('E',{id:'E',destination:'1',length:70},m=>failure=m)`),false);
  assert.match(c.run('failure'),/自定义终态：I/);assert.equal(c.run(`cars[4].length`),15);
});
test('initial overcapacity is still rejected; exact capacity decimal accepted',()=>{
  const c=setup();assert.equal(c.run(`updateVehicle('E',{id:'E',destination:'1',length:91},m=>failure=m)`),false);
  assert.match(c.run('failure'),/初始状态：I/);
  c.run('cars[2].length=14.6');
  assert.equal(c.run(`updateVehicle('E',{id:'F',destination:'1',length:90.4},m=>failure=m)`),true);
  assert.equal(c.run('tracks[0].initialText'),'F,D,C');assert.match(c.run('tracks[0].goalText'),/^F,/);
});
test('track edits check only active states',()=>{
  const c=setup();assert.equal(c.run('updateTrack(0,50,m=>failure=m)'),true);
  const d=setup('custom');assert.equal(d.run('updateTrack(0,50,m=>failure=m)'),false);assert.match(d.run('failure'),/自定义终态/);
});
test('quick add respects active state capacity',()=>{
  const c=setup();c.run("tracks[0].goalText='A,B,C,D,E';tracks[0].capacity=50");
  assert.equal(c.run("addVehicle({id:'F',destination:'1',length:15},m=>failure=m)"),true);
  assert.equal(c.run("tracks[1].initialText"),'F,B,A');
});
test('search toast retains original progress text without elapsed timer',()=>{
  const c=setup();c.run("status('正在求解','working')");
  assert.equal(c.nodes.get('#solveStatus').textContent,'正在求解');
  c.run("status('已扩展 50 个节点','working')");
  c.tick(11000);assert.equal(c.nodes.get('#solveStatus').textContent,'已扩展 50 个节点');
  assert.equal(c.hasTimer(),false);
  c.run("status('求解完成','success')");assert.equal(c.nodes.get('#solveStatus').textContent,'求解完成');
});
