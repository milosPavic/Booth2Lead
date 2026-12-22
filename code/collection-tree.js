'use strict';
// Saved collections remain a flat list with direct memberships and one optional parent ID.
const collectionDepth = Number(globalThis.document?.documentElement?.dataset?.collectionDepth || 3);
function collectionTree(groups) {
  const children = new Map(), paths = new Map(), branches = new Map(), ordered = [];
  for (const g of groups) {
    const parent = g.parentId || '';
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(g);
  }
  const below = (id) => children.get(id) || [];
  function visit(g, above) {
    if (paths.has(g.id)) return [];
    const path = [...above, g];
    paths.set(g.id, path);
    ordered.push(g);
    const branch = [g, ...below(g.id).flatMap((child) => visit(child, path))];
    branches.set(g.id, branch);
    return branch;
  }
  below('').forEach((root) => visit(root, []));
  const path = (id) => paths.get(id) || [];
  const branch = (id) => branches.get(id) || [];
  const label = (id) => path(id).map((g) => g.title).join(' › ');
  const visible = (id) => paths.has(id) && path(id).every((g) => g.visible);
  function parents(id) {
    const family = new Set(branch(id).map((g) => g.id));
    const height = Math.max(1, ...branch(id).map((g) => path(g.id).length - path(id).length + 1));
    return ordered.filter((p) => !family.has(p.id) && path(p.id).length + height <= collectionDepth);
  }
  return { below, branch, path, ordered, label, visible, parents };
}
function collectionContents(groups) {
  return {
    items: [...new Set(groups.flatMap((g) => g.items))],
    products: [...new Set(groups.flatMap((g) => g.products || []))],
  };
}
function visibleCollections(groups, includeModules = false) {
  const tree = collectionTree(includeModules ? groups : groups.filter(g => !g.moduleOnly));
  return groups.filter((g) => tree.visible(g.id)).map((g) => ({
    ...g, ...collectionContents(tree.branch(g.id).filter((child) => tree.visible(child.id))),
  }));
}
