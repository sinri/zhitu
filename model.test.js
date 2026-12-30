const test = require('node:test');
const assert = require('node:assert/strict');
const {create,validate,tree,move,layout,outline} = require('./model');

test('blank map and example can round-trip through JSON',()=>{
  for (const d of [create(),create(true)]) assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d);
});
test('reject invalid hierarchy and invalid or duplicate assignments',()=>{
  for (const mutate of [
    d=>d.nodes.push(d.nodes[0]),
    d=>tree(d).nodes.get('L1').parent='L11',
    d=>tree(d).nodes.get('R1').parent='L',
    d=>tree(d).nodes.get('R1').parent='unknown',
    d=>d.links.push(d.links[0]),
    d=>d.links[0].right='L1',
    d=>d.links[0].left='unknown'
  ]) {
    const d=create(true);
    mutate(d);
    assert.throws(()=>validate(d));
  }
});
test('move and reorder retain stable links, reject invalid targets',()=>{
  const d=create(true), original=structuredClone(d.links);
  assert.equal(move(d,'L1','L11'),false);
  assert.equal(move(d,'L','L2'),false);
  assert.equal(move(d,'L11','R1'),false);
  assert.equal(move(d,'L11','L2',1),true);
  assert.deepEqual(tree(d).kids.get('L2').map(n=>n.id),['L21','L11','L22','L23']);
  assert.equal(move(d,'L11','L2',0),true);
  assert.equal(tree(d).kids.get('L2')[0].id,'L11');
  assert.deepEqual(d.links,original);
  validate(d);
});
test('collapsing either side combines links without losing the original endpoints',()=>{
  const d=create(true), t=tree(d);
  t.nodes.get('L1').folded=true;
  t.nodes.get('R1').folded=true;
  const {pairs,positions}=layout(d);
  assert.equal(positions.has('L11'),false);
  assert.deepEqual(pairs.find(e=>e.left==='L1'&&e.right==='R1').indices,[0,1,2,3]);
  assert.equal(pairs.flatMap(e=>e.indices).length,d.links.length);
  t.roots.L.folded=t.roots.R.folded=true;
  assert.equal(layout(d).pairs[0].indices.length,d.links.length);
  d.nodes.forEach(n=>n.folded=false);
  assert.equal(layout(d).pairs.length,d.links.length);
});
test('direct links at arbitrary depth have a free lane above or below descendants',()=>{
  const d=create(true);
  d.links.push({left:'L1',right:'R',role:'协作',note:''});
  const t=tree(d), {positions}=layout(d);
  for (const id of ['L1','R']) {
    for (const child of t.branch(id)) {
      if (child!==id) assert.ok(Math.abs(positions.get(id).y-positions.get(child).y)>=60);
    }
  }
});
test('paste outline into either side, preserve repeated names and skip empty lines',()=>{
  const d=create();
  let i=0;
  for (const parent of [...d.nodes]) {
    const list=outline('A\r\n  B\n    C\n  D\n\nE\n\tB',parent,()=>parent.id+ ++i);
    assert.deepEqual(list.map(n=>n.parent),[parent.id,list[0].id,list[1].id,list[0].id,parent.id,list[4].id]);
    d.nodes.push(...list);
  }
  validate(d);
  assert.throws(()=>outline('  ',d.nodes[0]));
  assert.throws(()=>outline('x'.repeat(61),d.nodes[0]));
});
test('uneven teams align to their own lines despite reversed order and asymmetric folds',()=>{
  const d=create(true);
  for (let i=0;i<5;i++) {
    d.nodes.push({id:'extra'+i,name:'员工'+i,side:'L',parent:'L1',note:'',folded:false});
    d.links.push({left:'extra'+i,right:'R12',role:'负责',note:''});
  }
  move(d,'R1','R',2);
  const t=tree(d);
  for (const folded of [[],['L1'],['R2'],['L1','R1','L2','R2','L3','R3']]) {
    d.nodes.forEach(n=>n.folded=folded.includes(n.id));
    const snapshot=structuredClone(d);
    const {positions,height}=layout(d);
    const y=id=>positions.get(id).y;
    for(const i of [1,2,3]) assert.equal(y('L'+i),y('R'+i));
    assert.ok(y('R1')<y('R2') && y('R2')<y('R3'));
    assert.deepEqual(d,snapshot);
    for (const p of positions.values()) {
      assert.ok(p.y>=33 && p.y<=height-33);
      for (const q of positions.values()) {
        if (p!==q && p.x===q.x) assert.ok(Math.abs(p.y-q.y)>=65.99);
      }
    }
    if (!folded.length) {
      assert.ok(y('R11')>=y('L11') && y('R11')<=y('L12'));
      assert.ok(y('R12')<y('L21'));
    }
  }
  assert.equal(t.kids.get('R')[2].id,'R1');
});
test('direct manager ownership overrides inferred staff links and keeps a clear lane',()=>{
  const d=create(true);
  d.links.push({left:'L1',right:'R2',role:'负责',note:''});
  const {positions}=layout(d);
  assert.equal(positions.get('L1').y,positions.get('R2').y);
  assert.equal(positions.get('R2').alignedTo,'L1');
  for (const id of ['L11','L12','L13','R21','R22']) {
    assert.ok(Math.abs(positions.get('L1').y-positions.get(id).y)>=65.99);
  }
});
test('with no assignments align by order and keep unmatched branches visible',()=>{
  const d=create(true);
  d.links=[];
  move(d,'L3','L2');
  const {positions}=layout(d);
  assert.equal(positions.size,d.nodes.length);
  for (const i of [1,2]) assert.equal(positions.get('L'+i).y,positions.get('R'+i).y);
  assert.ok(positions.get('R3').y>positions.get('R2').y);
  tree(d).roots.R.folded=true;
  assert.equal(layout(d).positions.size,d.nodes.filter(n=>n.side==='L').length+1);
});
test('vertical layout uses narrow upright cards and preserves paired branches and data',()=>{
  const d=create(true);
  move(d,'L11','L2');
  move(d,'R1','R',2);
  d.links.push({left:'L1',right:'R1',role:'负责',note:''});
  for (const folded of [[],['L1'],['R1','L2'],['L','R']]) {
    d.nodes.forEach(n=>n.folded=folded.includes(n.id));
    const snapshot=structuredClone(d);
    const h=layout(d), v=layout(d,'vertical');
    assert.deepEqual(v.pairs,h.pairs);
    assert.deepEqual(d,snapshot);
    for (const [id,p] of v.positions) {
      const other=h.positions.get(id);
      assert.ok(p.width<p.height);
      assert.ok(other.width>other.height);
      assert.ok(p.x>=p.width/2 && p.x+p.width/2<=v.width);
      assert.ok(p.y>=p.height/2 && p.y+p.height/2<=v.height);
      if (p.alignedTo) assert.equal(p.x,v.positions.get(p.alignedTo).x);
      if (p.n.side==='L') assert.ok(p.y+p.height/2<=v.start);
      else assert.ok(p.y-p.height/2>=v.end);
      for (const q of v.positions.values()) {
        if (p!==q && p.y===q.y) assert.ok(Math.abs(p.x-q.x)>(p.width+q.width)/2);
      }
    }
    if (v.positions.has('L1')) assert.equal(v.positions.get('L1').x,v.positions.get('R1').x);
  }
});
test('vertical frame height follows the longest visible name at its level only',()=>{
  const d=create(true), t=tree(d);
  const before=layout(d,'vertical');
  t.nodes.get('R11').name='跨境电商订单中心';
  const after=layout(d,'vertical');
  const tall=after.positions.get('R11').height;
  assert.ok(tall>before.positions.get('R11').height);
  assert.equal(after.positions.get('R22').height,tall);
  assert.equal(after.positions.get('R1').height,before.positions.get('R1').height);
  assert.equal(after.start,before.start);
  t.nodes.get('R11').name='长'.repeat(60);
  assert.ok(layout(d,'vertical').height>after.height);
  t.nodes.get('R1').folded=true;
  assert.equal(layout(d,'vertical').height,before.height);
});
test('measured text expands levels and reserves enough space for every visible card',()=>{
  const d=create(true);
  d.links.push({left:'L1',right:'R1',role:'负责',note:''});
  const measured=new Map([
    ['L',{width:300,height:290}],['L1',{width:260,height:160}],
    ['L11',{width:320,height:190}],['L12',{width:210,height:260}],
    ['R2',{width:360,height:340}],['R11',{width:230,height:260}]
  ]);
  for (const direction of ['horizontal','vertical']) {
    for (const folded of [false,true]) {
      tree(d).nodes.get('L1').folded=folded;
      const {width,height,positions}=layout(d,direction,measured);
      for (const [id,p] of positions) {
        if (measured.has(id)) {
          assert.ok(p.width>=measured.get(id).width);
          assert.ok(p.height>=measured.get(id).height);
        }
        assert.ok(p.x>=p.width/2 && p.x+p.width/2<=width);
        assert.ok(p.y>=p.height/2 && p.y+p.height/2<=height);
        for (const q of positions.values()) {
          if (p===q) continue;
          assert.ok(Math.abs(p.x-q.x)>(p.width+q.width)/2 ||
            Math.abs(p.y-q.y)>(p.height+q.height)/2, id+' overlaps '+q.n.id);
        }
      }
      const axis=direction==='vertical'?'x':'y';
      assert.equal(positions.get('L1')[axis],positions.get('R1')[axis]);
    }
  }
});
test('unclassified employees default to 专员, including the root and batch additions',()=>{
  const d=create(), {L,R}=tree(d).roots;
  assert.equal(L.rank,'专员');
  assert.equal(R.category,'领域');
  let i=0;
  const employees=outline('田明\n  周平\n  钱青',L,()=>String(++i));
  const business=outline('业务一\n  子业务\n    三级业务\n业务二',R,()=>String(++i));
  assert.ok(employees.every(n=>n.rank==='专员' && !('category' in n)));
  assert.deepEqual(business.map(n=>n.category),['产线','模块','模块','产线']);
  d.nodes.push(...employees,...business);
  assert.deepEqual(validate(d),d);
});
test('legacy data receives defaults without relying on node order or changing names and assignments',()=>{
  const legacy=create(true);
  legacy.nodes.reverse();
  for (const n of legacy.nodes) {delete n.rank;delete n.category;}
  const snapshot=structuredClone(legacy);
  const migrated=validate(legacy),t=tree(migrated);
  assert.ok(migrated.nodes.filter(n=>n.side==='L').every(n=>n.rank==='专员'));
  assert.equal(t.roots.R.category,'领域');
  assert.equal(t.nodes.get('R1').category,'产线');
  assert.equal(t.nodes.get('R11').category,'模块');
  assert.deepEqual(legacy,snapshot);
  assert.deepEqual(migrated.links,legacy.links);
  assert.deepEqual(migrated.nodes.map(n=>n.name),legacy.nodes.map(n=>n.name));
});
test('manual ranks and categories survive reparenting and JSON export, invalid values are rejected',()=>{
  const d=create(true), t=tree(d);
  t.nodes.get('L11').rank='经理';
  t.nodes.get('R1').category='领域';
  move(d,'L11','L');
  move(d,'R1','R2');
  assert.equal(t.nodes.get('L11').rank,'经理');
  assert.equal(t.nodes.get('R1').category,'领域');
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d);
  t.nodes.get('R1').category='专员';
  assert.throws(()=>validate(d),/分类/);
  t.nodes.get('R1').category='模块';
  t.nodes.get('L11').rank='模块';
  assert.throws(()=>validate(d),/职级/);
});
test('line reports deduplicate direct and nested assignments and prioritize responsibility',()=>{
  const {lineReport}=require('./model');
  const d=create(true),t=tree(d);
  d.links.push({left:'L12',right:'R1',role:'协作',note:''});
  d.links.push({left:'L21',right:'R1',role:'协作',note:''});
  t.nodes.get('L21').name=t.nodes.get('L12').name;
  const before=structuredClone(d);
  const line=lineReport(d).get('R1');
  assert.equal(line.people.size,4);
  assert.equal(line.responsible,3);
  assert.equal(line.people.get('L12').indices.length,3);
  assert.equal(line.people.get('L12').responsible,true);
  assert.equal(line.people.get('L21').responsible,false);
  assert.deepEqual(line.teams.map(g=>[g.node.id,g.people.length,g.responsible]),[['L1',3,3],['L2',1,0]]);
  assert.deepEqual(d,before);
  d.nodes.forEach(n=>n.folded=true);
  assert.equal(lineReport(d).get('R1').people.size,4);
  move(d,'L21','L1');
  assert.equal(lineReport(d).get('R1').teams.length,1);
});
test('reports follow line categories, count only assigned staff, and support empty lines',()=>{
  const {lineReport}=require('./model');
  const d=create(true), t=tree(d);
  d.links=[];
  assert.equal(lineReport(d).get('R1').people.size,0);
  t.nodes.get('R11').category='产线';
  t.nodes.get('R1').category='领域';
  d.links.push({left:'L',right:'R11',role:'负责',note:''});
  d.links.push({left:'L11',right:'R11',role:'协作',note:''});
  const report=lineReport(d);
  assert.equal(report.has('R1'),false);
  assert.equal(report.get('R11').people.size,2);
  assert.deepEqual(report.get('R11').teams.map(g=>g.node.id),['L','L1']);
});
