const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static('public'));
const USER_ID         = 'bhumi_26052006';
const EMAIL_ID        = 'bhumi.asati.btech2023@sitpune.edu.in';
const ENROLLMENT_NUM  = '23070122072';  

app.post('/api/graph', (req, res) => {
  const { edges = [] } = req.body;

  const invalid_entries = [];
  const duplicate_edges = [];
  const seenEdges = new Set();
  const validEdges = [];

  const validPattern = /^[A-Z]->[A-Z]$/;

  for (let raw of edges) {
    if (typeof raw !== 'string') { invalid_entries.push(String(raw)); continue; }
    const entry = raw.trim();

    if (!validPattern.test(entry)) {
      invalid_entries.push(raw);  
      continue;
    }
    const [parent, child] = entry.split('->');
    if (parent === child) { invalid_entries.push(raw); continue; } 

    if (seenEdges.has(entry)) {
      if (!duplicate_edges.includes(entry)) duplicate_edges.push(entry);
    } else {
      seenEdges.add(entry);
      validEdges.push({ parent, child });
    }
  }

  const children = {};   // parent -> [children]
  const parentOf = {};   // child -> first parent

  for (const { parent, child } of validEdges) {
    if (!children[parent]) children[parent] = [];
    // diamond rule: first-encountered parent wins
    if (parentOf[child] !== undefined) continue;
    parentOf[child] = parent;
    children[parent].push(child);
  }

  // collect all nodes
  const allNodes = new Set([
    ...Object.keys(children),
    ...Object.keys(parentOf)
  ]);

  const roots = [...allNodes].filter(n => parentOf[n] === undefined);

  // BFS to collect each root's group
  const visited = new Set();
  const groups = [];

  for (const root of roots.sort()) {
    if (visited.has(root)) continue;
    const group = new Set();
    const queue = [root];
    while (queue.length) {
      const n = queue.shift();
      if (group.has(n)) continue;
      group.add(n);
      visited.add(n);
      (children[n] || []).forEach(c => queue.push(c));
    }
    groups.push({ root, nodes: group });
  }

  // handle nodes never visited (pure cycles — no external root)
  const unvisited = [...allNodes].filter(n => !visited.has(n));
  if (unvisited.length) {
    // group them by connectivity
    const tempVisited = new Set();
    for (const start of unvisited.sort()) {
      if (tempVisited.has(start)) continue;
      const group = new Set();
      const queue = [start];
      while (queue.length) {
        const n = queue.shift();
        if (group.has(n)) continue;
        group.add(n);
        tempVisited.add(n);
        (children[n] || []).forEach(c => queue.push(c));
      }
      // lexicographically smallest as root
      const cycleRoot = [...group].sort()[0];
      groups.push({ root: cycleRoot, nodes: group, forcedCycle: true });
    }
  }

  function hasCycle(nodes) {
    const color = {};   // 0=white,1=gray,2=black
    nodes.forEach(n => color[n] = 0);
    function dfs(u) {
      color[u] = 1;
      for (const v of (children[u] || [])) {
        if (!nodes.has(v)) continue;
        if (color[v] === 1) return true;
        if (color[v] === 0 && dfs(v)) return true;
      }
      color[u] = 2;
      return false;
    }
    for (const n of nodes) {
      if (color[n] === 0 && dfs(n)) return true;
    }
    return false;
  }

  function buildTree(node, visited = new Set()) {
    if (visited.has(node)) return {};
    visited.add(node);
    const obj = {};
    for (const child of (children[node] || [])) {
      obj[child] = buildTree(child, new Set(visited));
    }
    return obj;
  }

  function calcDepth(node, visited = new Set()) {
    if (visited.has(node)) return 0;
    visited.add(node);
    const kids = (children[node] || []);
    if (!kids.length) return 1;
    return 1 + Math.max(...kids.map(c => calcDepth(c, new Set(visited))));
  }

  const hierarchies = [];
  let total_trees = 0, total_cycles = 0;
  let largest_tree_root = null, largest_depth = -1;

  for (const { root, nodes, forcedCycle } of groups) {
    const cycle = forcedCycle || hasCycle(nodes);
    if (cycle) {
      total_cycles++;
      hierarchies.push({ root, tree: {}, has_cycle: true });
    } else {
      total_trees++;
      const tree = { [root]: buildTree(root) };
      const depth = calcDepth(root);
      hierarchies.push({ root, tree, depth });
      if (
        depth > largest_depth ||
        (depth === largest_depth && root < largest_tree_root)
      ) {
        largest_depth = depth;
        largest_tree_root = root;
      }
    }
  }

  res.json({
    user_id: USER_ID,
    email_id: EMAIL_ID,
    enrollment_number: ENROLLMENT_NUM,
    hierarchies,
    invalid_entries,
    duplicate_edges,
    summary: {
      total_trees,
      total_cycles,
      largest_tree_root: largest_tree_root || ''
    }
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));