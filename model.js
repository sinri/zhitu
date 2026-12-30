// Flat node IDs keep assignments stable when either hierarchy changes.
const TeamMap = (() => {
  const ranks = ['总监','经理','主管','专员'];
  const categories = ['领域','产线','模块'];

  // These are initial values only. Moving a node never changes its attributes.
  function createNode(id,side,parent,name) {
    const node={id,side,parent:parent?.id??null,name,note:'',folded:false};
    if (side==='L') node.rank='专员';
    else node.category=!parent?'领域':parent.category==='领域'?'产线':'模块';
    return node;
  }

  function create(example = false) {
    const doc = {version: 1, title: example ? '研发团队分工图' : '未命名分工图', nodes: [], links: []};
    function add(id, parent, name, note = '', rank) {
      const node=createNode(id,id[0],parent,name);
      node.note=note;
      if (rank) node.rank=rank;
      doc.nodes.push(node);
      return node;
    }
    const employee=add('L',null,example?'陈望':'新员工',example?'研发负责人':'',example?'总监':undefined);
    const domain=add('R',null,'业务版图',example?'产品中心':'');
    if (example) {
      const groups = [
        ['L1','杨帆','交易组','经理','许乐','周远','林夏'],
        ['L2','苏悦','履约组','主管','陈宇','陆可','王晨'],
        ['L3','顾言','增长组','主管','沈宁','方晴'],
        ['R1','交易产线','',null,'订单管理','支付结算'],
        ['R2','履约产线','',null,'仓储管理','物流配送'],
        ['R3','增长产线','',null,'会员体系','营销活动']
      ];
      for (const [id,name,note,rank,...items] of groups) {
        const parent=add(id,id[0]==='L'?employee:domain,name,note,rank);
        items.forEach((s,i) => add(id+(i+1),parent,s));
      }
      for (const [a,b,role='负责'] of [
        [11,11],[12,11,'协作'],[12,12],[13,12],[13,21,'协作'],
        [21,21],[22,21,'协作'],[22,22],[23,22],[23,31,'协作'],
        [31,31],[32,32]
      ]) doc.links.push({left:'L'+a, right:'R'+b, role, note:''});
    }
    return doc;
  }

  function tree(doc) {
    const nodes = new Map(doc.nodes.map(n => [n.id,n]));
    const kids = new Map(doc.nodes.map(n => [n.id,[]]));
    const roots = {};
    for (const n of doc.nodes) {
      if (n.parent === null) roots[n.side] = n;
      else kids.get(n.parent).push(n);
    }
    function branch(id, set = new Set()) {
      set.add(id);
      for (const child of kids.get(id)) branch(child.id,set);
      return set;
    }
    function path(id) {
      const names = [];
      for (let n = nodes.get(id); n; n = nodes.get(n.parent)) names.unshift(n.name);
      return names.join(' / ');
    }
    return {nodes,kids,roots,branch,path};
  }

  function validate(value) {
    function check(ok, why) {
      if (!ok) throw Error(why);
    }
    function str(s, size, required = false) {
      check(typeof s === 'string' && s.length <= size && (!required || s.trim()), '名称或备注格式不正确');
      return s.trim();
    }
    check(value?.version === 1 && Array.isArray(value.nodes) && Array.isArray(value.links), '不支持的图谱文件格式');
    const ids = new Map(), roots = new Set();
    const nodes = value.nodes.map(n => {
      check(n && typeof n.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(n.id) && !ids.has(n.id), '节点编号缺失或重复');
      check(['L','R'].includes(n.side), '节点所属侧无效');
      if (n.parent === null) {
        check(!roots.has(n.side), '每侧仅允许一个根节点');
        roots.add(n.side);
      }
      const item = {id:n.id, parent:n.parent, side:n.side, name:str(n.name,60,true), note:str(n.note ?? '',160), folded:n.folded === true};
      if (item.side==='L') {
        item.rank=n.rank ?? '专员';
        check(ranks.includes(item.rank),'员工职级无效');
      } else if (n.category!=null) {
        check(categories.includes(n.category),'业务分类无效');
        item.category=n.category;
      }
      ids.set(n.id,item);
      return item;
    });
    check(roots.size === 2, '缺少组织或业务根节点');
    for (const n of nodes) {
      let p = n;
      const seen = new Set();
      while (p.parent !== null) {
        check(!seen.has(p.id), '层级中存在循环');
        seen.add(p.id);
        p = ids.get(p.parent);
        check(p?.side === n.side, '上级节点不存在或不在同一侧');
      }
      // Legacy version 1 files have no categories and may list children first.
      if (n.side==='R' && !n.category) n.category=categories[Math.min(seen.size,2)];
    }
    const pairs = new Set();
    const links = value.links.map(e => {
      check(e && ids.get(e.left)?.side === 'L' && ids.get(e.right)?.side === 'R','关联两端必须分属组织与业务');
      check(['负责','协作'].includes(e.role), '关联类型无效');
      const key = e.left+':'+e.right;
      check(!pairs.has(key), '存在重复关联');
      pairs.add(key);
      return {left:e.left, right:e.right, role:e.role, note:str(e.note ?? '',160)};
    });
    return {version:1, title:str(value.title,60,true), nodes,links};
  }

  function move(doc,id,parent,offset) {
    const t = tree(doc), n = t.nodes.get(id), target = t.nodes.get(parent);
    if (!n?.parent || n.side !== target?.side || t.branch(id).has(parent)) return false;
    n.parent = parent;
    target.folded = false;
    doc.nodes.splice(doc.nodes.indexOf(n),1);
    const before = doc.nodes.filter(x => x.parent === parent)[offset];
    if (before) doc.nodes.splice(doc.nodes.indexOf(before),0,n);
    else doc.nodes.push(n);
    return true;
  }

  // Parse pasted names before touching the active document. Indentation defines parentage.
  function outline(text,parent,newId) {
    const stack = [], items = [];
    text.split(/\r?\n/).forEach((line,i)=>{
      const name=line.trim();
      if (!name) return;
      if (name.length>60) throw Error('第 '+(i+1)+' 行超过 60 个字符');
      const indent=line.match(/^\s*/)[0].replaceAll('\t','    ').length;
      while (stack.length && stack.at(-1).indent>=indent) stack.pop();
      const item=createNode(newId(),parent.side,stack.at(-1)?.item??parent,name);
      items.push(item);
      stack.push({item,indent});
    });
    if (!items.length) throw Error('请先输入节点名称');
    return items;
  }

  // Match whole branches before folding. Sparse cross-team help should not displace
  // an explicit owner or a stronger concentration of primary assignments.
  function alignGroups(groups, owner, links) {
    const scores = new Map();
    for (const e of links) {
      const a = owner.get(e.left), b = owner.get(e.right);
      if (!a || !b) continue;
      const key = a.id+':'+b.id;
      if (!scores.has(key)) scores.set(key,{a,b,direct:0,primary:0,help:0,links:[]});
      const score = scores.get(key);
      score.links.push(e);
      if (e.role==='负责') {
        if (e.left===a.id && e.right===b.id) score.direct=1;
        score.primary++;
      } else score.help++;
    }
    const distance = s => Math.abs(s.a.index-s.b.index);
    const ranked = [...scores.values()].sort((x,y)=>
      y.direct-x.direct || y.primary-x.primary || y.help-x.help || distance(x)-distance(y)
    );
    const match = new Map(), used = new Set();
    for (const {a,b,links} of ranked) {
      if (match.has(a) || used.has(b)) continue;
      match.set(a,b);
      used.add(b);
      b.items[0].alignedTo=a.id;
      b.links=links;
    }
    const rest = groups.R.filter(b=>!used.has(b));
    let next=0;
    const bands = groups.L.map(a=>[a,match.get(a) ?? rest[next++]]);
    while (next<rest.length) bands.push([null,rest[next++]]);
    return bands;
  }

  // Count employees, not links. A folded branch still contributes its members.
  function lineReport(doc,t=tree(doc)) {
    const lines=new Map(), teamFor=new Map(), groupOrder=new Map();
    const root=t.roots.L.id;
    for (const n of doc.nodes) {
      if (n.category==='产线' && n.side==='R') {
        lines.set(n.id,{node:n,people:new Map(),teams:[],responsible:0});
      }
    }
    groupOrder.set(root,0);
    teamFor.set(root,root);
    for (const child of t.kids.get(root)) {
      // Follow the same top-level branches as the aligned map. Direct reports
      // with no team of their own share the root's group.
      const group=t.kids.get(child.id).length ? child.id : root;
      if (group!==root) groupOrder.set(group,groupOrder.size);
      for (const id of t.branch(child.id)) teamFor.set(id,group);
    }
    doc.links.forEach((e,i)=>{
      for (let n=t.nodes.get(e.right); n; n=t.nodes.get(n.parent)) {
        const line=lines.get(n.id);
        if (!line) continue;
        if (!line.people.has(e.left)) {
          line.people.set(e.left,{node:t.nodes.get(e.left),indices:[],responsible:false});
        }
        const member=line.people.get(e.left);
        member.indices.push(i);
        if (e.role==='负责') member.responsible=true;
      }
    });
    for (const line of lines.values()) {
      const groups=new Map();
      for (const person of line.people.values()) {
        const id=teamFor.get(person.node.id);
        if (!groups.has(id)) groups.set(id,{node:t.nodes.get(id),people:[],responsible:0});
        const group=groups.get(id);
        group.people.push(person);
        if (person.responsible) {group.responsible++;line.responsible++;}
      }
      line.teams=[...groups.values()].sort((a,b)=>b.people.length-a.people.length ||
        groupOrder.get(a.node.id)-groupOrder.get(b.node.id));
      for (const group of line.teams) {
        group.people.sort((a,b)=>Number(b.responsible)-Number(a.responsible) ||
          a.node.name.localeCompare(b.node.name,'zh-CN'));
      }
    }
    return lines;
  }

  function layout(doc, direction='horizontal', measured=new Map()) {
    const t = tree(doc);
    const attached = new Set(doc.links.flatMap(e => [e.left,e.right]));
    const positions = new Map(), visible = new Map(), pairs = new Map();
    // Measure in branch coordinates, then project to the chosen screen axes.
    const vertical = direction==='vertical';
    const {middle,row,gap} = vertical
      ? {middle:132,row:64,gap:20}
      : {middle:260,row:66,gap:24};
    const levels = {L:[],R:[]}, groups = {L:[],R:[]}, owner = new Map();

    function register(n,depth) {
      const count = t.kids.get(n.id).length;
      const p = {n,depth,count};
      const bounds=measured.get(n.id);
      const sizes=levels[n.side];
      if (vertical) {
        sizes[depth]=Math.max(sizes[depth]||0,68,bounds?.height ?? Array.from(n.name).length*19+30);
        p.width=Math.max(depth===0 ? 54 : count ? 50 : 46,bounds?.width||0);
      } else {
        p.width=Math.max(depth===0 ? 150 : count ? 142 : 132,bounds?.width||0);
        p.height=Math.max(depth===0 ? 64 : count ? 58 : 48,bounds?.height||0);
        sizes[depth]=Math.max(sizes[depth]||0,150,p.width);
      }
      p.slot=Math.max(row,(vertical?p.width:p.height)+12);
      positions.set(n.id,p);
      visible.set(n.id,n.id);
      if (n.folded) for (const id of t.branch(n.id)) visible.set(id,n.id);
      return p;
    }

    // Measure each top-level branch in its own coordinates, keeping a free
    // horizontal lane for any internal node with a direct assignment.
    function measure(n,index) {
      const group = {id:n.id,index,items:[],height:0};
      for (const id of t.branch(n.id)) owner.set(id,group);
      function place(node,depth) {
        const p=register(node,depth), top=group.height, firstChild=group.items.length+1;
        group.items.push(p);
        if (!p.count || node.folded) {
          p.y=top+p.slot/2;
          group.height+=p.slot;
          return;
        }
        const kids=t.kids.get(node.id);
        kids.forEach((child,i)=>{
          if (i && (t.kids.get(child.id).length || t.kids.get(kids[i-1].id).length)) group.height+=gap;
          if (i===Math.floor(kids.length/2) && attached.has(node.id)) {
            p.y=group.height+p.slot/2;
            group.height+=p.slot;
          }
          place(child,depth+1);
        });
        if (p.y===undefined) {
          // A multi-line parent may need more room than its entire subtree.
          const extra=Math.max(0,p.slot-(group.height-top));
          if (extra) {
            for (let i=firstChild;i<group.items.length;i++) group.items[i].y+=extra/2;
            group.height+=extra;
          }
          p.y=(top+group.height)/2;
        }
      }
      place(n,1);
      group.anchor=group.items[0].y;
      return group;
    }
    for (const side of ['L','R']) {
      const root=t.roots[side];
      register(root,0);
      if (!root.folded) groups[side]=t.kids.get(root.id).map(measure);
    }

    // Use spare space on the shorter side to reduce vertical travel. Keep
    // sibling order, card clearance, and any reserved horizontal lane intact.
    function straighten(a,b,top,bottom) {
      if (!b?.links || a.height===b.height) return;
      const left=a.height<b.height, group=left?a:b;
      if (group.items.some(p=>p.depth>2)) return;
      const targets=new Map();
      for (const e of b.links) {
        const id=visible.get(left?e.left:e.right);
        const other=positions.get(visible.get(left?e.right:e.left));
        if (!targets.has(id)) targets.set(id,{sum:0,weight:0});
        const target=targets.get(id), weight=e.role==='负责'?2:1;
        target.sum+=other.y*weight;
        target.weight+=weight;
      }
      const slots=group.items.filter(p=>p.depth===2 || attached.has(p.n.id)).sort((x,y)=>x.y-y.y);
      const ys=slots.map(p=>p.y);
      slots.forEach((p,i)=>{
        const target=targets.get(p.n.id);
        if (!target || p.depth!==2) return;
        const min=i ? (ys[i-1]+ys[i]+(slots[i-1].slot+p.slot)/2)/2 : top+p.slot/2;
        const max=i+1<ys.length ? (ys[i]+ys[i+1]-(slots[i+1].slot+p.slot)/2)/2 : bottom-p.slot/2;
        p.y=Math.max(min,Math.min(max,target.sum/target.weight));
      });
    }

    const bands=alignGroups(groups,owner,doc.links);
    const rootSlot=Math.max(...Object.values(t.roots).map(n=>positions.get(n.id).slot));
    let height=0, rootLane;
    const needsLane=['L','R'].some(s=>groups[s].length && attached.has(t.roots[s].id));
    bands.forEach((band,i)=>{
      if (i && [...bands[i-1],...band].some(g=>g?.items[0].count)) height+=gap;
      if (needsLane && i===Math.floor(bands.length/2)) {
        rootLane=height+rootSlot/2;
        height+=rootSlot;
      }
      const sides=band.filter(Boolean);
      // Share the baseline, allowing unequal space above and below a linked manager.
      const above=Math.max(...sides.map(g=>g.anchor));
      const below=Math.max(...sides.map(g=>g.height-g.anchor));
      const center=height+above;
      for (const g of sides) {
        const up=above/g.anchor, down=below/(g.height-g.anchor);
        for (const p of g.items) {
          const delta=p.y-g.anchor;
          p.y=center+delta*(delta<0?up:down);
        }
      }
      straighten(band[0],band[1],height,height+above+below);
      height+=above+below;
    });
    if (height<rootSlot) {
      for (const p of positions.values()) if (p.depth) p.y+=(rootSlot-height)/2;
      height=rootSlot;
    }
    for (const root of Object.values(t.roots)) positions.get(root.id).y=rootLane??height/2;
    // Equal frame heights within each level keep connectors on a common baseline.
    const centers={L:[],R:[]};
    function measureLevels(side) {
      let extent=0;
      levels[side].forEach((size,i)=>{
        if (i) extent+=vertical ? 36 : 42;
        centers[side].push(extent+size/2);
        extent+=size;
      });
      return extent;
    }
    const start=measureLevels('L'), end=start+middle;
    const length=end+measureLevels('R');
    for (const p of positions.values()) {
      const distance=centers[p.n.side][p.depth];
      const along=p.n.side==='L' ? distance : length-distance;
      if (vertical) {
        p.height=levels[p.n.side][p.depth];
        p.x=p.y;
        p.y=along;
      }
      else p.x=along;
    }
    doc.links.forEach((e,index) => {
      const left = visible.get(e.left), right = visible.get(e.right);
      const key = left+':'+right;
      if (!pairs.has(key)) pairs.set(key,{left,right,indices:[]});
      pairs.get(key).indices.push(index);
    });
    return {positions, pairs:[...pairs.values()], start,end,
      width:vertical ? height : length, height:vertical ? length : height};
  }
  return {create,createNode,ranks,categories,validate,tree,move,lineReport,layout,outline};
})();
if (typeof module !== 'undefined') module.exports = TeamMap;
