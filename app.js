'use strict';
const $ = s => document.querySelector(s);
const view = $('#view'), world = $('#world'), cards = $('#cards'), wires = $('#wires');
const panel = $('aside'), dialog = $('#dialog'), roster = $('#roster');
const paths = {
  horizontal:'M3 4h18v16H3zM12 4v16',
  vertical:'M3 4h18v16H3zM3 12h18',
  search:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0',
  help:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3h.01',
  folder:'M3 19V5q0-1 1-1h6l3 3h7q1 0 1 1v11q0 1-1 1H4q-1 0-1-1z M3 10h18',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18 18 6',
  undo:'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v3',
  redo:'M15 5l5 5-5 5M20 10H10a6 6 0 0 0-6 6v3',
  cursor:'M4 3l6 18 3-8 8-3z',
  link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l2-2',
  hand:'M7 12V5a1.6 1.6 0 0 1 3.2 0v6-8a1.6 1.6 0 0 1 3.2 0v8-6a1.6 1.6 0 0 1 3.2 0v7-4a1.6 1.6 0 0 1 3.2 0v7a7 7 0 0 1-7 7h-1c-4 0-6-4-9-9a1.8 1.8 0 0 1 3-2L7 13',
  fold:'M4 4l5 5m-5 0h5V4m11 16-5-5m0 5v-5h5M20 4l-5 5m0-5v5h5M4 20l5-5m-5 0h5v5',
  expand:'M9 9 4 4m0 5V4h5m6 11 5 5m0-5v5h-5M15 9l5-5m-5 0h5v5M9 15l-5 5m5 0H4v-5',
  fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 9h6v6H9z',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6 2V5',
  crown:'M3 6l5 5 4-8 4 8 5-5-2 11H5zM6 21h12',
  briefcase:'M3 7h18v13H3zM8 7V4h8v3M3 12l9 2 9-2M12 12v4',
  team:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 20a7 6 0 0 1 14 0M17 5q6 3 0 7m1 3q4 1 4 5',
  person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 4l9 5'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
for (const b of document.querySelectorAll('[data-icon]')) {
  if (!b.textContent) b.setAttribute('aria-label',b.title);
  b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon));
}
function esc(text) {
  return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
function nodeLabel(name,vertical) {
  if (!vertical) return esc(name);
  // Keep letters and digits upright. Let the browser use vertical forms for
  // punctuation, including rotated ASCII hyphens and paired brackets.
  return name.split(/([\p{P}\p{Sm}]+)/u).map((part,i)=>
    i%2 ? `<span class="punct">${esc(part)}</span>` : esc(part)
  ).join('');
}
const key = document.documentElement.dataset.storageKey || 'team-map.v1';
const directionKey = key+'.direction';
let direction = 'horizontal';
try {
  if (localStorage.getItem(directionKey)==='vertical') direction='vertical';
} catch { /* A blocked preference store should not prevent editing. */ }
let doc = TeamMap.create(true), storageOK = true;
try {
  const saved = localStorage.getItem(key);
  if (saved) doc = TeamMap.validate(JSON.parse(saved));
} catch { storageOK = false; }
let tree, layout, active = null, edge = null, bundle = null, mode = 'select', source = null;
let lines;
let scale = 1, tx = 0, ty = 0, autoFit = true, toastTimer, clickTimer, drag, space = false;
const past = [], future = [];
function message(s) {
  clearTimeout(toastTimer);
  $('#toast').textContent = s;
  $('#toast').hidden = false;
  toastTimer = setTimeout(()=>$('#toast').hidden=true,2500);
}
function save() {
  try {
    if (!storageOK) throw Error();
    localStorage.setItem(key, JSON.stringify(doc));
    $('#saved').textContent = '已保存到本机';
    $('#saved').classList.remove('warn');
  } catch {
    $('#saved').textContent = '未保存，请导出';
    $('#saved').classList.add('warn');
    message('无法写入本地存储，请导出 JSON 备份');
  }
}
function remember(before = JSON.stringify(doc)) {
  past.push(before);
  if (past.length > 80) past.shift();
  future.length = 0;
  $('[data-action=undo]').disabled=false;
  $('[data-action=redo]').disabled=true;
}
function change(fn, refit = true) {
  const before = JSON.stringify(doc);
  fn();
  if (before !== JSON.stringify(doc)) {
    remember(before);
    save();
  }
  render(refit && autoFit);
}
function historyStep(from,to) {
  if (!from.length) return;
  to.push(JSON.stringify(doc));
  doc = JSON.parse(from.pop());
  clearSelection();
  save();
  render(true);
}
function transform() {
  world.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`;
  $('#percent').textContent = Math.round(scale*100)+'%';
  view.style.backgroundPosition = tx+'px '+ty+'px';
}
function fit() {
  autoFit = true;
  const w = view.clientWidth, h = view.clientHeight;
  const hintSpace = mode==='link' && direction==='vertical' ? $('#hint').offsetHeight+12 : 0;
  scale = Math.max(.04,Math.min((w-58)/layout.width,(h-174-hintSpace)/layout.height,1.22));
  tx = (w-layout.width*scale)/2;
  ty = (h+hintSpace-layout.height*scale)/2;
  transform();
}
function zoom(z,x=view.clientWidth/2,y=view.clientHeight/2) {
  autoFit = false;
  z = Math.max(.04,Math.min(3,z));
  tx = x-(x-tx)*z/scale;
  ty = y-(y-ty)*z/scale;
  scale = z;
  transform();
}
function reveal(id, minScale = .8) {
  const p = layout.positions.get(id);
  if (!p) return;
  if (scale < minScale) zoom(minScale);
  const x = tx+p.x*scale, y = ty+p.y*scale;
  const dx = Math.min(view.clientWidth/2,scale*Math.max(90,p.width/2)+12), dy = Math.min(view.clientHeight/2,scale*p.height/2+80);
  tx += Math.min(view.clientWidth-dx,Math.max(dx,x))-x;
  ty += Math.min(view.clientHeight-dy,Math.max(dy,y))-y;
  transform();
}
function clearSelection() {
  active = edge = bundle = source = null;
  mode = 'select';
}
function setMode(next, id=null) {
  clearSelection();
  mode = next;
  source = id;
  render(autoFit);
}
function setDirection(next) {
  if (next===direction) return;
  direction=next;
  try { localStorage.setItem(directionKey,direction); }
  catch { message('布局已切换，仅本次打开有效'); }
  render(true);
}
function nodeClass(n,count) {
  return 'node '+n.side+(!n.parent?' root':count?' group':'');
}
const attributeIcons = {
  总监:'crown',经理:'briefcase',主管:'team',专员:'person',
  领域:'layers',产线:'grid',模块:'box'
};
function attribute(n) {
  return n.side==='L'?n.rank:n.category;
}
function face(n) {
  const vertical=direction==='vertical', value=attribute(n);
  const mark=`<span class="mark" role="img" aria-label="${value}" title="${value}">${icon(attributeIcons[value])}</span>`;
  const count=lines.get(n.id)?.people.size;
  const badge=count===undefined?'':`<button class="people-count" data-line="${n.id}" title="查看${esc(n.name)}的参与名单，含下级业务，按员工去重">${count} 人</button>`;
  return `<div class="face">${mark}<div class="label"><b>${nodeLabel(n.name,vertical)}</b>${n.note?'<small>'+nodeLabel(n.note,vertical)+'</small>':''}</div>${badge}</div>`;
}

// Batch intrinsic measurements at 100% zoom. Selection, panning and folding
// can reuse the measurements until the text, node type or direction changes.
const measurements=new Map();
function measureLayout() {
  view.dataset.direction=direction;
  const pending=[];
  function visit(n) {
    const children=tree.kids.get(n.id);
    const cls=nodeClass(n,children.length);
    const old=measurements.get(n.id);
    if (!old || old.name!==n.name || old.note!==n.note || old.cls!==cls || old.direction!==direction ||
        old.people!==lines.get(n.id)?.people.size) {
      pending.push({n,cls});
    }
    if (!n.folded) children.forEach(visit);
  }
  for (const id of measurements.keys()) if (!tree.nodes.has(id)) measurements.delete(id);
  Object.values(tree.roots).forEach(visit);
  if (pending.length) {
    const probe=document.createElement('div');
    probe.className='measure';
    probe.setAttribute('aria-hidden','true');
    probe.innerHTML=pending.map(({n,cls})=>`<div class="${cls}">${face(n)}</div>`).join('');
    view.append(probe);
    pending.forEach(({n,cls},i)=>{
      const rect=probe.children[i].getBoundingClientRect();
      measurements.set(n.id,{name:n.name,note:n.note,cls,direction,people:lines.get(n.id)?.people.size,
        width:Math.ceil(rect.width)+1,height:Math.ceil(rect.height)+1});
    });
    probe.remove();
  }
  return TeamMap.layout(doc,direction,measurements);
}
function render(refit=false) {
  clearTimeout(clickTimer);
  tree = TeamMap.tree(doc);
  lines = TeamMap.lineReport(doc,tree);
  layout = measureLayout();
  for (const b of document.querySelectorAll('button[data-direction]')) {
    b.setAttribute('aria-pressed',b.dataset.direction===direction);
  }
  $('#title').textContent = doc.title;
  document.title = doc.title+' · 织图';
  $('[data-action=undo]').disabled = !past.length;
  $('[data-action=redo]').disabled = !future.length;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',b.dataset.mode===mode);
  view.dataset.mode = mode;
  $('#hint').hidden = mode !== 'link';
  $('#hint').textContent = source ? '已选「'+tree.nodes.get(source).name+'」 · 点击对侧节点，Esc 取消' : '依次点击两侧节点建立关联 · Esc 退出';
  inspector();
  draw();
  if (refit) fit();
}
function redrawText() {
  layout=measureLayout();
  if (autoFit) fit();
  draw();
}
function draw() {
  clearTrace();
  const {positions,pairs,width,height,start,end} = layout;
  const vertical = direction==='vertical';
  const along = vertical?'y':'x', across = vertical?'x':'y', size = vertical?'height':'width';
  const xy = (u,v) => vertical ? v+' '+u : u+' '+v;
  const tip = (p,sign) => p[along]+sign*p[size]/2;
  const focus = active || source;
  const branch = focus ? tree.branch(focus) : null;
  const highlights = new Set(branch);
  const focusMode = focus || edge !== null || bundle;
  function mark(id) {
    for (let n=tree.nodes.get(id); n; n=tree.nodes.get(n.parent)) highlights.add(n.id);
  }
  if (focus) mark(focus);
  const mid = (start+end)/2, bend = (end-start)*24/260;
  const counts = [];
  function countPosition(a,b) {
    // Try the center first. At crossings keep each count on its own Bézier curve.
    let best, bestGap=-1;
    for (const u of [.5,.32,.68,.2,.8,.12,.88]) {
      const v=1-u, fraction=u*u*(3-2*u);
      const distance=v**3*start+3*v*v*u*(mid+bend)+3*v*u*u*(mid-bend)+u**3*end;
      const offset=a[across]+(b[across]-a[across])*fraction;
      const [x,y]=vertical?[offset,distance]:[distance,offset];
      let gap=1;
      for (const {left,right} of pairs) {
        if (left===a.n.id && right===b.n.id) continue;
        const v1=positions.get(left)[across], v2=positions.get(right)[across];
        gap=Math.min(gap,Math.abs(v1+(v2-v1)*fraction-offset)/(vertical?28:20));
      }
      for (const point of counts) {
        gap=Math.min(gap,Math.max(Math.abs(point.x-x)/42,Math.abs(point.y-y)/26));
      }
      if (gap>bestGap) {bestGap=gap;best={x,y};}
      if (gap===1) break;
    }
    counts.push(best);
    return best.x+' '+best.y;
  }
  const cables = pairs.map(({left,right,indices},i) => {
    const a = positions.get(left), b = positions.get(right);
    const hot = branch?.has(left) || branch?.has(right) || indices.includes(edge) || bundle === i;
    if (hot) {mark(left);mark(right);}
    const v1=a[across], v2=b[across];
    const d = `M${xy(tip(a,1),v1)} L${xy(start,v1)} C${xy(mid+bend,v1)} ${xy(mid-bend,v2)} ${xy(end,v2)} L${xy(tip(b,-1),v2)}`;
    const dash = indices.every(j=>doc.links[j].role==='协作');
    const label = indices.length>1 ? `<g class="count" transform="translate(${countPosition(a,b)})"><rect x="-17" y="-10" width="34" height="20" rx="10"/><text y="4">${indices.length}</text></g>` : '';
    return `<g class="cross ${hot?'hot':focusMode?'muted':''}" data-pair="${i}"><title>${esc(a.n.name)} ↔ ${esc(b.n.name)} · ${indices.length>1?indices.length+' 条关联':doc.links[indices[0]].role}</title><path class="cable" d="${d}" ${dash?'stroke-dasharray="6 6"':''}/><path class="hit" d="${d}"/>${label}</g>`;
  });
  const branches = [], html = [];
  for (const [id,p] of positions) {
    const {n,count,x,y,width:w} = p;
    const root = !n.parent, left = n.side==='L', dim = focusMode && !highlights.has(id);
    if (!root) {
      const parent = positions.get(n.parent), sign = left?1:-1;
      const u1=tip(parent,sign), u2=tip(p,-sign), half=(u1+u2)/2;
      const v1=parent[across], v2=p[across];
      branches.push(`<path data-child="${id}" class="tree ${n.side} ${dim?'dim':''}" d="M${xy(u1,v1)} C${xy(half,v1)} ${xy(half,v2)} ${xy(u2,v2)}"/>`);
    }
    const fold = count ? `<button class="toggle" title="${n.folded?'展开':'收起'}分支（${count}）">${n.folded?'+':'−'}</button>` : '<span class="port"></span>';
    html.push(`<div class="${nodeClass(n,count)} ${dim?'dim':''} ${focus===id?'chosen':''}" data-id="${id}" style="left:${x}px;top:${y}px;width:${w}px;height:${p.height}px" title="${esc(n.name+' · '+attribute(n)+(n.note?' · '+n.note:''))}">
      ${face(n)}
      ${fold}<button class="add" title="添加子节点 (Tab)">+</button></div>`);
  }
  wires.setAttribute('width',width);
  wires.setAttribute('height',height);
  wires.innerHTML = branches.join('')+cables.join('');
  cards.innerHTML = html.join('');
}

function head(text,action='close') {
  return `<div class="panel-head"><h2>${text}</h2><button title="关闭" data-action="${action}">${icon('close')}</button></div>`;
}
function listLinks(indices) {
  return indices.map(i=>{
    const e = doc.links[i];
    const target = e.left===active?e.right:e.left;
    const caption = active ? tree.nodes.get(target).name : tree.nodes.get(e.left).name+' ↔ '+tree.nodes.get(e.right).name;
    const desc = active ? tree.path(target) : tree.path(e.left)+' ↔ '+tree.path(e.right);
    return `<button class="rel" data-edge="${i}" title="${esc(desc)}"><span><b>${esc(caption)}</b><small>${esc(e.note||desc)}</small></span><em>${e.role}</em></button>`;
  }).join('');
}
function movableSiblings(n) {
  return (tree.kids.get(n.parent) || []).filter(x=>!layout.positions.get(x.id)?.alignedTo);
}
function inspector() {
  panel.hidden = !active && edge===null && bundle===null;
  panel.innerHTML = '';
  if (panel.hidden) return;
  if (bundle!==null) {
    const indices = layout.pairs[bundle].indices;
    panel.innerHTML = head('汇总关联 · '+indices.length)+listLinks(indices);
    return;
  }
  if (edge!==null) {
    const e = doc.links[edge];
    panel.innerHTML = head('编辑关联')+`
      <div class="pair"><div>${esc(tree.path(e.left))}</div><div>${esc(tree.path(e.right))}</div></div>
      <label for="role">分工</label><select id="role"><option>负责</option><option>协作</option></select>
      <label for="note">关联备注</label><textarea id="note" maxlength="160" placeholder="如：投入 30%，负责接口联调" rows="3"></textarea>
      <div class="row"><button data-jump="${e.left}">定位组织节点</button><button data-jump="${e.right}">定位业务节点</button></div>
      <hr><button class="danger" data-action="unlink">移除关联</button>`;
    $('#role').value = e.role;
    $('#role').onchange = () => change(()=>e.role=$('#role').value,false);
    bindText($('#note'),e,'note');
    return;
  }
  const n = tree.nodes.get(active);
  const alignedTo = layout.positions.get(n.id)?.alignedTo;
  const siblings = movableSiblings(n);
  const index = siblings.indexOf(n);
  const order = alignedTo
    ? `<p class="desc">已与「${esc(tree.nodes.get(alignedTo).name)}」对齐，随组织侧排序。</p><button class="subtle" data-jump="${alignedTo}">定位对应团队</button>`
    : `<div class="row"><button data-action="up" ${index===0?'disabled':''}>${direction==='vertical'?'← 左移':'↑ 上移'}</button><button data-action="down" ${index===siblings.length-1?'disabled':''}>${direction==='vertical'?'→ 右移':'↓ 下移'}</button></div>`;
  const ids = tree.branch(n.id);
  const related = doc.links.flatMap((e,i)=>[e.left,e.right].includes(active)?[i]:[]);
  const options = doc.nodes.filter(x=>x.side===n.side && !ids.has(x.id))
    .map(x=>`<option value="${x.id}" ${x.id===n.parent?'selected':''}>${esc(tree.path(x.id))}</option>`).join('');
  const employee=n.side==='L';
  const field=employee?'rank':'category';
  const choices=employee?TeamMap.ranks:TeamMap.categories;
  panel.innerHTML = head(employee?'员工':'业务节点')+`
    <label for="name">${employee?'姓名':'名称'}</label><input id="name" maxlength="60">
    <label for="${field}">${employee?'职级':'分类'}</label>
    <div class="attribute ${n.side}">${icon(attributeIcons[n[field]])}
      <select id="${field}">${choices.map(value=>`<option ${value===n[field]?'selected':''}>${value}</option>`).join('')}</select>
    </div>
    <label for="note">副标题</label><input id="note" maxlength="160" placeholder="职位、团队或业务说明">
    ${n.parent?`<label for="parent">${employee?'直属上级':'上级节点'}</label><select id="parent">${options}</select>`:''}
    <div class="row"><button data-action="child">＋ 子节点</button>${n.parent?'<button data-action="sibling">＋ 同级节点</button>':''}<button data-action="batch">批量添加</button></div>
    ${n.parent?order:''}
    <hr><div class="row"><h3>直接关联 · ${related.length}</h3><span class="spacer"></span><button data-action="connect">${icon('link')}添加关联</button></div>
    ${listLinks(related)}
    ${n.parent?'<hr><button data-action="remove" class="danger">删除节点</button>':''}`;
  bindText($('#name'),n,'name');
  bindText($('#note'),n,'note');
  $('#'+field).onchange = e => change(()=>n[field]=e.target.value);
  if (n.parent) $('#parent').onchange = () => reparent(n.id,$('#parent').value);
}
// One undo step for an entire field edit, including IME composition.
function bindText(input,item,field) {
  input.value = item[field];
  let started = false;
  input.oninput = () => {
    const s = input.value.trim();
    if ((field==='name' && !s) || item[field]===s) return;
    if (!started) {
      remember();
      started = true;
    }
    item[field] = s;
    save();
    if (active) redrawText();
  };
  input.onblur = () => {input.value=item[field];started=false;};
  input.onkeydown = e => {if (e.key==='Enter' && !e.isComposing && input.tagName==='INPUT') input.blur();};
}
function selectNode(id) {
  clearSelection();
  active = id;
  render(autoFit);
}
function selectEdge(index) {
  clearSelection();
  edge = index;
  render(autoFit);
}
function connect(a,b) {
  const first = tree.nodes.get(a);
  if (first.side===tree.nodes.get(b).side) return;
  const [left,right] = first.side==='L'?[a,b]:[b,a];
  const index = doc.links.findIndex(e=>e.left===left && e.right===right);
  if (index>=0) {
    selectEdge(index);
    message('已有关联，可直接修改分工');
    return;
  }
  clearSelection();
  edge = doc.links.length;
  change(()=>doc.links.push({left,right,role:'负责',note:''}));
  message('已建立关联');
}
function choose(id) {
  if (mode==='link') {
    if (!source || tree.nodes.get(source).side===tree.nodes.get(id).side) setMode('link',id);
    else connect(source,id);
  } else selectNode(id);
}
function toggle(id) {
  const n = tree.nodes.get(id);
  if (!tree.kids.get(id).length) return;
  clearSelection();
  change(()=>n.folded=!n.folded);
}
function reparent(id,parent,offset) {
  const n = tree.nodes.get(id);
  if (!n.parent || tree.branch(id).has(parent)) return message('不能将根节点或上级移入自己的分支');
  if (parent===n.parent && offset===undefined) return;
  clearSelection();
  active=id;
  change(()=>{
    TeamMap.move(doc,id,parent,offset);
    expandParents(id);
  });
  reveal(id,.04);
}
function expandParents(id) {
  for (let p=tree.nodes.get(id).parent; p; p=tree.nodes.get(p).parent) tree.nodes.get(p).folded=false;
}
function inlineName(id,adding=false) {
  selectNode(id);
  if (matchMedia('(max-width:850px)').matches) {
    panel.scrollTop=0;
    $('#name').focus({preventScroll:true});
    $('#name').select();
    return;
  }
  reveal(id);
  const n = tree.nodes.get(id), label = cards.querySelector(`[data-id="${id}"] .label`);
  const input = document.createElement('input');
  input.maxLength=60;
  input.value=n.name;
  input.setAttribute('aria-label','节点名称');
  label.replaceChildren(input);
  let finished=false;
  function done(cancel=false) {
    if (finished) return;
    finished=true;
    const value=input.value.trim();
    if (cancel && adding) {
      doc=JSON.parse(past.pop());
      active=n.parent;
      save();render(autoFit);
    } else {
      // Keep the inspector mounted when focus moves from the canvas to a field.
      if (!cancel && value && value!==n.name) {
        if (!adding) remember();
        n.name=value;
        save();
      }
      if ($('#name')) $('#name').value=n.name;
      redrawText();
    }
  }
  input.onblur=()=>done();
  input.onkeydown = e=>{
    if (e.isComposing) return;
    if (['Enter','Escape','Tab'].includes(e.key)) {
      e.preventDefault();
      done(e.key==='Escape');
      if (e.key==='Tab') add(id,false);
    }
  };
  input.focus({preventScroll:true});
  input.select();
}
function add(id,sibling) {
  const n = tree.nodes.get(id), parent = sibling?n.parent:id;
  if (!parent) return message('根节点只能添加子节点');
  const item=TeamMap.createNode(crypto.randomUUID(),n.side,tree.nodes.get(parent),n.side==='L'?'新员工':'新业务');
  clearSelection();
  active=item.id;
  change(()=>{
    tree.nodes.get(parent).folded=false;
    if (sibling) doc.nodes.splice(doc.nodes.indexOf(n)+1,0,item);
    else doc.nodes.push(item);
  });
  inlineName(item.id,true);
}
function batch() {
  const n=tree.nodes.get(active);
  modal('批量添加到「'+esc(n.name)+'」',`
    <p>每行一个节点，行首用空格或 Tab 缩进表示下一级。已有节点会保留。</p>
    <label for="outline">粘贴名单或层级大纲</label>
    <textarea id="outline" rows="9"></textarea>
    <p id="summary" class="desc" aria-live="polite"></p>`,()=>{
      const items=TeamMap.outline($('#outline').value,n,()=>crypto.randomUUID());
      autoFit=true;
      change(()=>{n.folded=false;doc.nodes.push(...items);});
      message('已添加 '+items.length+' 个节点');
    },'添加节点');
  const input=$('#outline'), submit=dialog.querySelector('[type=submit]');
  input.placeholder=n.side==='L'?'杨帆\n  许乐\n  周远\n苏悦\n  陈宇':'交易产线\n  订单管理\n  支付结算\n履约产线\n  仓储管理';
  input.oninput=()=>{
    try {
      let i=0;
      const items=TeamMap.outline(input.value,n,()=>'preview:'+ ++i);
      $('#summary').textContent='将添加 '+items.length+' 个节点，其中直属下级 '+items.filter(x=>x.parent===n.id).length+' 个';
      submit.disabled=false;
    } catch(err) {
      $('#summary').textContent=err.message;
      submit.disabled=true;
    }
  };
  input.oninput();
  input.focus();
}
function modal(title,body,handler,ok='确定') {
  dialog.innerHTML = `<form>${head(title,'dismiss')}${body}${handler?`<footer><button type="button" data-action="dismiss">取消</button><button class="primary" type="submit">${ok}</button></footer>`:''}</form>`;
  dialog.querySelector('.panel-head button').type='button';
  dialog.querySelector('form').onsubmit = e=>{
    e.preventDefault();
    if (handler) {dialog.close();handler();}
  };
  dialog.showModal();
}
function removeNode() {
  const n = tree.nodes.get(active);
  if (!n.parent) return message('不能删除根节点');
  const ids=tree.branch(active);
  const links=doc.links.filter(e=>!ids.has(e.left)&&!ids.has(e.right));
  modal('删除节点',`<p>删除「${esc(n.name)}」及其 ${ids.size-1} 个下级节点？同时会移除 ${doc.links.length-links.length} 条关联。可撤销。</p>`,()=>{
    clearSelection();
    change(()=>{
      doc.nodes=doc.nodes.filter(x=>!ids.has(x.id));
      doc.links=links;
    });
  },'确认删除');
  dialog.querySelector('button[type="submit"]').focus();
}
function replaceDoc(next,title) {
  modal(title,'<p>这会替换当前画布。可在本次打开期间撤销，建议先导出当前图。</p>',()=>{
    clearSelection();
    autoFit=true;
    change(()=>doc=next);
  },'替换画布');
}
function exportDoc() {
  const url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=doc.title+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
$('#file').onchange = async e=>{
  const file = e.target.files[0];
  e.target.value='';
  if (!file) return;
  try {
    const next=TeamMap.validate(JSON.parse(await file.text()));
    replaceDoc(next,'导入「'+esc(next.title)+'」');
  } catch(err) {message('导入失败 · '+(err instanceof SyntaxError?'JSON 格式错误':err.message));}
};
function locate(id) {
  clearSelection();
  active=id;
  change(()=>expandParents(id));
  reveal(id,1);
}
function search() {
  modal('查找节点','<input id="query" placeholder="搜索名称、职级、分类或副标题" autocomplete="off"><div id="results"></div>');
  const query=$('#query');
  query.oninput=()=>{
    const s=query.value.trim().toLowerCase();
    $('#results').innerHTML=doc.nodes.filter(n=>(n.name+' '+n.note+' '+attribute(n)).toLowerCase().includes(s)).map(n=>
      `<button type="button" class="rel" data-jump="${n.id}"><span><b>${esc(n.name)}</b><small>${esc(tree.path(n.id))}</small></span><em>${attribute(n)}</em></button>`
    ).join('')||'<p>没有匹配项</p>';
  };
  query.oninput();
  query.onkeydown = e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('#results button')?.click();}};
  query.focus();
}
function help() {
  const rows=[
    ['双击节点 / F2','就地改名'],['Tab / Enter','添加子节点 / 同级节点'],['点击分支的 − 或 +','收起或展开，汇总关联'],
    ['拖到同侧节点','移动整条分支作为下级'],['拖到对侧节点','建立关联'],['点击关联线','编辑分工与备注'],
    ['V / C / H','选择 / 关联 / 平移'],['拖动空白处 / 滚轮','平移 / 缩放'],['0 / Esc','适应画布 / 取消选择'],
    ['⌘ 或 Ctrl + Z / ⇧ Z','撤销 / 重做'],['Delete / Backspace','移除所选节点或关联']
  ];
  const version = $('meta[name="zhitu-version"]')?.content;
  const title = version ? '操作帮助 · 织图 v' + esc(version) : '操作帮助';
  modal(title,rows.map(([a,b])=>`<div class="help-row">${a}<span>${b}</span></div>`).join('')+'<br><p class="desc">自动保存仅限当前浏览器与打开地址。导出 JSON 可备份，或在其他设备导入继续编辑。</p>');
}

function openRoster(id=active) {
  clearTimeout(clickTimer);
  const list=[...lines.values()].sort((a,b)=>b.people.size-a.people.size);
  while (id && !lines.has(id)) id=tree.nodes.get(id)?.parent;
  const selected=lines.get(id) || list[0];
  roster.innerHTML=`<div class="panel-head"><h2 id="rosterTitle">产线总览</h2>
    <button data-action="closeRoster" title="关闭产线总览" aria-label="关闭产线总览">${icon('close')}</button></div>`;
  if (!selected) {
    roster.insertAdjacentHTML('beforeend','<p>暂无产线。选中业务节点，将分类设为「产线」即可查看参与人员。</p>');
    roster.showModal();
    return;
  }
  roster.insertAdjacentHTML('beforeend',`
    <select id="linePicker" aria-label="选择产线">${list.map(line=>
      `<option value="${line.node.id}">${esc(tree.path(line.node.id))} · ${line.people.size} 人</option>`
    ).join('')}</select>
    <div id="lineStats"></div>
    <div id="lineBoard"></div>
    <div id="memberDetail" aria-live="polite"></div>`);
  const picker=$('#linePicker');
  picker.value=selected.node.id;
  picker.onchange=()=>showLine(lines.get(picker.value));
  roster.showModal();
  showLine(selected);
}
const boardObserver=new ResizeObserver(drawTeamLinks);
roster.addEventListener('close',()=>boardObserver.disconnect());
function showLine(line) {
  const total=line.people.size;
  $('#lineStats').innerHTML=`<strong>${total} 人</strong><span>${line.teams.length} 组</span>
    <span class="lead-key">负责 ${line.responsible}</span><span class="assist-key">仅协作 ${total-line.responsible}</span>
    <span class="desc">含下级业务，按员工去重</span>`;
  const board=$('#lineBoard');
  const teams=line.teams.map(group=>`
    <section class="roster-team">
      <h3>${esc(group.node.name)}${group.node.parent?' 团队':' · 直属'}<span>${group.people.length} 人</span></h3>
      <div class="members">${group.people.map(p=>
        `<button class="member ${p.responsible?'lead':'assist'}" data-member="${p.node.id}" aria-pressed="false"
          title="${esc(tree.path(p.node.id))} · ${p.responsible?'负责':'仅协作'}">${esc(p.node.name)}</button>`
      ).join('')}</div>
    </section>`).join('');
  board.innerHTML=total?`<div class="team-stack">${teams}</div>
    <svg class="team-links" aria-hidden="true"></svg>
    <div class="line-end">${icon('grid')}<b>${esc(line.node.name)}</b><span>${total} 人</span></div>`
    :'<p>该产线及下级业务暂未关联员工。</p>';
  $('#memberDetail').textContent=total?'点选姓名查看分工。线越粗，参与人数越多。虚线表示全组仅协作。':'';
  boardObserver.disconnect();
  if (total) {
    boardObserver.observe(board);
    board.querySelectorAll('.roster-team').forEach(el=>boardObserver.observe(el));
    drawTeamLinks();
  }
  roster.scrollTop=0;
}
function drawTeamLinks() {
  if (!roster.open) return;
  const svg=$('#lineBoard .team-links');
  if (!svg || !svg.clientWidth) return;
  const line=lines.get($('#linePicker').value);
  const box=svg.getBoundingClientRect(), w=box.width, end=box.height/2;
  const max=line.teams[0].people.length;
  svg.innerHTML=[...roster.querySelectorAll('.roster-team')].map((el,i)=>{
    const group=line.teams[i], rect=el.getBoundingClientRect();
    const start=rect.top-box.top+rect.height/2;
    const thickness=2+6*group.people.length/max;
    return `<path d="M0 ${start} C${w*.5} ${start} ${w*.5} ${end} ${w} ${end}" stroke-width="${thickness}"
      ${group.responsible?'':'stroke-dasharray="7 6"'}/>`;
  }).join('');
}
function showMember(id) {
  const line=lines.get($('#linePicker').value);
  const person=line.people.get(id);
  for (const button of roster.querySelectorAll('.member')) button.setAttribute('aria-pressed',button.dataset.member===id);
  $('#memberDetail').innerHTML=`<button class="subtle" data-jump="${id}" title="在图中定位员工">${icon('person')}${esc(person.node.name)} · ${person.node.rank}</button>`+
    person.indices.map(i=>{
      const e=doc.links[i];
      const path=tree.path(e.right);
      return `<button class="job" data-edge="${i}" title="${esc(path)} · 编辑关联">${e.role} · ${esc(tree.nodes.get(e.right).name)}${e.note?'（'+esc(e.note)+'）':''}</button>`;
    }).join('');
}
function menu(open) {
  $('#menu').hidden=!open;
  $('[data-action=menu]').setAttribute('aria-expanded',open);
}
const actions = {
  roster:()=>openRoster(),closeRoster:()=>roster.close(),
  close:()=>setMode('select'), dismiss:()=>dialog.close(),
  undo:()=>historyStep(past,future),redo:()=>historyStep(future,past),
  fit, plus:()=>zoom(scale*1.18),minus:()=>zoom(scale/1.18),actual:()=>zoom(1),
  connect:()=>setMode('link',active),
  child:()=>add(active,false),sibling:()=>add(active,true),
  up:()=>shift(-1),down:()=>shift(1),
  unlink:()=>{
    const index=edge;
    clearSelection();
    change(()=>doc.links.splice(index,1));
    message('已移除关联，可撤销');
  },
  remove:removeNode,
  fold:()=>foldAll(true),expand:()=>foldAll(false),
  search,help,batch,export:exportDoc,import:()=>$('#file').click(),
  new:()=>replaceDoc(TeamMap.create(),'新建空白图'),
  demo:()=>replaceDoc(TeamMap.create(true),'载入示例'),
  menu:()=>menu($('#menu').hidden)
};
function shift(dir) {
  const n=tree.nodes.get(active), kids=movableSiblings(n);
  const next=kids[kids.indexOf(n)+dir];
  if (next) reparent(active,n.parent,tree.kids.get(n.parent).indexOf(next));
}
function foldAll(fold) {
  clearSelection();
  autoFit=true;
  change(()=>{
    for (const n of doc.nodes) n.folded=!!(fold && n.parent && tree.kids.get(n.id).length);
  });
}
$('#title').onclick=()=>{
  modal('修改图名','<input id="newTitle" maxlength="60" required pattern=".*\\S.*">',()=>change(()=>doc.title=$('#newTitle').value.trim(),false));
  $('#newTitle').value=doc.title;
  $('#newTitle').select();
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if (b?.dataset.action!=='menu') menu(false);
  if (!b) return;
  const d=b.dataset;
  if (roster.open && (d.jump || d.edge!==undefined)) roster.close();
  if (d.action) actions[d.action]();
  else if (d.line) openRoster(d.line);
  else if (d.member) showMember(d.member);
  else if (d.direction) setDirection(d.direction);
  else if (d.mode) setMode(d.mode);
  else if (d.jump) {dialog.close();locate(d.jump);}
  else if (d.edge!==undefined) selectEdge(Number(d.edge));
  else if (b.closest('.node')) {
    const id=b.closest('.node').dataset.id;
    if (b.classList.contains('toggle')) toggle(id);
    else add(id,false);
  }
});
function nodeAt(e) {
  return document.elementFromPoint(e.clientX,e.clientY)?.closest('.node');
}
// Trace existing elements in place, so hovering a crowded junction never moves
// the canvas or opens the editor. A click still pins the usual selection.
let traced=null;
function clearTrace() {
  if (!traced) return;
  traced=null;
  view.classList.remove('tracing');
  view.querySelectorAll('.trace').forEach(el=>el.classList.remove('trace'));
}
function traceAt(e) {
  if (e.pointerType!=='mouse' || mode!=='select' || !panel.hidden || space) return;
  const target=e.target.closest('.node,.cross');
  if (target===traced) return;
  clearTrace();
  if (!target) return;
  const id=target.dataset.id, branch=id && tree.branch(id);
  const marked=new Set(branch);
  function mark(nodeId) {
    for (let n=tree.nodes.get(nodeId); n; n=tree.nodes.get(n.parent)) marked.add(n.id);
  }
  if (id) mark(id);
  let matches=0;
  for (const group of wires.querySelectorAll('.cross')) {
    const {left,right}=layout.pairs[group.dataset.pair];
    if (group!==target && !branch?.has(left) && !branch?.has(right)) continue;
    matches++;
    mark(left);mark(right);
    group.classList.add('trace');
  }
  traced=target;
  if (!matches) return;
  view.classList.add('tracing');
  for (const el of view.querySelectorAll('.node,.tree')) {
    if (marked.has(el.dataset.id || el.dataset.child)) el.classList.add('trace');
  }
}
view.addEventListener('pointerleave',clearTrace);
function point(e) {
  const rect=view.getBoundingClientRect();
  return [(e.clientX-rect.left-tx)/scale,(e.clientY-rect.top-ty)/scale];
}
function stopDrag() {
  drag=null;
  view.classList.remove('dragging');
  $('.target')?.classList.remove('target');
  $('.ghost')?.remove();
}
view.addEventListener('pointerdown',e=>{
  clearTrace();
  if (e.target.closest('button,input') || e.button>1 || drag) return;
  clearTimeout(clickTimer);
  const id=e.target.closest('.node')?.dataset.id;
  const pair=e.target.closest('.cross')?.dataset.pair;
  const pan=space || e.button===1 || mode==='pan' || (!id && pair===undefined);
  drag={id,pair,pan,x:e.clientX,y:e.clientY,tx,ty,pointer:e.pointerId};
  view.setPointerCapture(e.pointerId);
});
view.addEventListener('pointermove',e=>{
  if (!drag) return traceAt(e);
  if (drag.pointer!==e.pointerId) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if (!drag.moving && Math.hypot(dx,dy)<5) return;
  drag.moving=true;
  if (drag.pan) {
    autoFit=false;
    tx=drag.tx+dx;ty=drag.ty+dy;
    view.classList.add('dragging');
    transform();
  } else if (drag.id) {
    const p=layout.positions.get(drag.id);
    const [x,y]=point(e);
    if (!$('.ghost')) wires.insertAdjacentHTML('beforeend','<path class="ghost"/>');
    $('.ghost').setAttribute('d',`M${p.x} ${p.y} L${x} ${y}`);
    $('.target')?.classList.remove('target');
    const target=nodeAt(e);
    if (target && target.dataset.id!==drag.id) target.classList.add('target');
  }
});
view.addEventListener('pointerup',e=>{
  if (!drag || drag.pointer!==e.pointerId) return;
  const {id,pair,pan,moving}=drag;
  const target=nodeAt(e)?.dataset.id;
  stopDrag();
  if (moving) {
    if (!pan && id && target && target!==id) {
      if (tree.nodes.get(id).side!==tree.nodes.get(target).side) connect(id,target);
      else if (mode!=='link') reparent(id,target);
      else message('请选择对侧节点');
    }
    return;
  }
  if (mode==='pan' || space) return;
  if (id) {
    if (mode==='link') choose(id);
    else if (e.detail>=2) inlineName(id);
    else clickTimer=setTimeout(()=>choose(id),210);
  } else if (pair!==undefined) {
    const indices=layout.pairs[pair].indices;
    if (indices.length===1) selectEdge(indices[0]);
    else {clearSelection();bundle=Number(pair);render(autoFit);}
  } else setMode('select');
});
view.addEventListener('dblclick',e=>{
  if (mode!=='select' || e.target.closest('button,input')) return;
  // Pointer capture moves the native double-click target to the viewport.
  const id=nodeAt(e)?.dataset.id;
  if (id) {clearTimeout(clickTimer);inlineName(id);}
});
view.addEventListener('pointercancel',stopDrag);
window.addEventListener('blur',()=>{stopDrag();space=false;});
view.addEventListener('wheel',e=>{
  e.preventDefault();
  const rect=view.getBoundingClientRect();
  zoom(scale*Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*(e.ctrlKey ? .009 : .002)),e.clientX-rect.left,e.clientY-rect.top);
},{passive:false});
document.addEventListener('keydown',e=>{
  if (dialog.open || roster.open || e.isComposing || e.target.matches('input,textarea,select')) return;
  const k=e.key.toLowerCase();
  if (e.metaKey||e.ctrlKey) {
    if (k==='z'||k==='y') {e.preventDefault();actions[k==='y'||e.shiftKey?'redo':'undo']();}
    if (k==='f') {e.preventDefault();search();}
    return;
  }
  if (k==='escape') {clearTimeout(clickTimer);menu(false);stopDrag();setMode('select');}
  else if (k===' ' && !e.target.closest('button')) {space=true;e.preventDefault();}
  else if (k==='0') fit();
  else if (k==='?') help();
  else if (['v','c','h'].includes(k)) setMode({v:'select',c:'link',h:'pan'}[k],k==='c'?active:null);
  else if (k==='delete'||k==='backspace') {
    e.preventDefault();
    if (active) removeNode();
    else if (edge!==null) actions.unlink();
  } else if (active) {
    if (k==='f2') {e.preventDefault();inlineName(active);}
    else if (k==='tab' || (k==='enter' && !e.target.closest('button'))) {
      e.preventDefault();add(active,k==='enter');
    }
  }
});
document.addEventListener('keyup',e=>{if(e.key===' ') space=false;});
new ResizeObserver(()=>{if(autoFit) fit();}).observe(view);
render(true);
if (!storageOK) save();
else if (past.length===0) $('#saved').textContent='本地自动保存';
