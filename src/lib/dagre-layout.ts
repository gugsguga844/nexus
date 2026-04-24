import Dagre from '@dagrejs/dagre';
import { Position, type Node, type Edge } from '@xyflow/react';

/**
 * Node dimension constants for dagre layout calculations.
 * These match the actual rendered sizes of our custom nodes.
 */
const NODE_DIMENSIONS: Record<string, { width: number; height: number }> = {
  core: { width: 288, height: 80 },   // w-72 = 288px
  sub: { width: 240, height: 72 },    // w-60 = 240px
  leaf: { width: 200, height: 44 },   // compact card
};

const DEFAULT_DIMENSIONS = { width: 220, height: 60 };

export interface LayoutOptions {
  direction?: 'radial' | 'LR' | 'TB';
  nodeSpacing?: number;      // Vertical spacing between nodes
  rankSpacing?: number;      // Horizontal spacing between levels
}

/* ─── Helper: collect all descendants of a node ─── */

function getDescendants(nodeId: string, edges: Edge[]): Set<string> {
  const descendants = new Set<string>();
  const queue = [nodeId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    edges.forEach((e) => {
      if (e.source === current && !descendants.has(e.target)) {
        descendants.add(e.target);
        queue.push(e.target);
      }
    });
  }
  return descendants;
}

/* ─── Single-side dagre layout (always LR) ─── */

function layoutSubgraph(
  nodes: Node[],
  edges: Edge[],
  nodeSpacing: number,
  rankSpacing: number,
  rankdir: 'LR' | 'TB' = 'LR'
): Map<string, { x: number; y: number }> {
  const g = new Dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir,
    nodesep: nodeSpacing,
    ranksep: rankSpacing,
    marginx: 0,
    marginy: 0,
  });

  const nodeIds = new Set(nodes.map((n) => n.id));

  nodes.forEach((node) => {
    const dims = NODE_DIMENSIONS[node.type || 'sub'] || DEFAULT_DIMENSIONS;
    g.setNode(node.id, { width: dims.width, height: dims.height });
  });

  edges.forEach((edge) => {
    if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) {
      g.setEdge(edge.source, edge.target);
    }
  });

  Dagre.layout(g);

  const positions = new Map<string, { x: number; y: number }>();
  nodes.forEach((node) => {
    const dagreNode = g.node(node.id);
    if (dagreNode) {
      const dims = NODE_DIMENSIONS[node.type || 'sub'] || DEFAULT_DIMENSIONS;
      positions.set(node.id, {
        x: dagreNode.x - dims.width / 2,
        y: dagreNode.y - dims.height / 2,
      });
    }
  });

  return positions;
}

function assignHandlesByPosition(
  nodes: Node[],
  edges: Edge[],
  direction: 'radial' | 'LR' | 'TB'
) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node] as const));

  return edges.map((edge) => {
    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);
    if (!sourceNode || !targetNode) return edge;

    if (direction === 'TB') {
      return { ...edge, sourceHandle: 'source-bottom', targetHandle: 'target-top' };
    }

    if (direction === 'LR') {
      return { ...edge, sourceHandle: 'source-right', targetHandle: 'target-left' };
    }

    if ((targetNode.position?.x ?? 0) < (sourceNode.position?.x ?? 0)) {
      return { ...edge, sourceHandle: 'source-left', targetHandle: 'target-right' };
    }

    return { ...edge, sourceHandle: 'source-right', targetHandle: 'target-left' };
  });
}

function getSingleDirectionLayout(
  nodes: Node[],
  edges: Edge[],
  rankdir: 'LR' | 'TB',
  nodeSpacing: number,
  rankSpacing: number
): { nodes: Node[]; edges: Edge[] } {
  const visibleNodes = nodes.filter((n) => !n.hidden);
  const visibleNodeIds = new Set(visibleNodes.map((n) => n.id));
  const visibleEdges = edges.filter(
    (e) => !e.hidden && visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)
  );

  const positions = layoutSubgraph(visibleNodes, visibleEdges, nodeSpacing, rankSpacing, rankdir);
  const layoutedNodes = nodes.map((node) => {
    if (node.hidden) return node;
    const pos = positions.get(node.id);
    if (!pos) return node;
    return {
      ...node,
      position: pos,
      sourcePosition: rankdir === 'TB' ? Position.Bottom : Position.Right,
      targetPosition: rankdir === 'TB' ? Position.Top : Position.Left,
      data: { ...node.data, _side: rankdir === 'TB' ? 'down' : 'right' },
    };
  });

  return {
    nodes: layoutedNodes,
    edges: assignHandlesByPosition(layoutedNodes, edges, rankdir),
  };
}

/**
 * Two-sided "Mind Map" layout.
 *
 * 1. Root node is centered at (0, 0).
 * 2. Immediate children of root are split: even-index → RIGHT, odd-index → LEFT.
 * 3. Both sides are laid out with dagre in LR mode.
 * 4. The left side is MIRRORED (X positions negated relative to root) to create correct left layout.
 * 5. Left-side edges get `sourceHandle` / `targetHandle` swapped for correct routing.
 * 6. Returns which side each node is on via `data._side` ('left' | 'right').
 */
export function getLayoutedElements(
  nodes: Node[],
  edges: Edge[],
  options: LayoutOptions = {}
): { nodes: Node[]; edges: Edge[] } {
  const { direction = 'radial', nodeSpacing = 50, rankSpacing = 200 } = options;

  if (direction === 'LR' || direction === 'TB') {
    return getSingleDirectionLayout(nodes, edges, direction, nodeSpacing, rankSpacing);
  }

  // Filter to visible only
  const visibleNodes = nodes.filter((n) => !n.hidden);
  const visibleNodeIds = new Set(visibleNodes.map((n) => n.id));
  const visibleEdges = edges.filter(
    (e) => !e.hidden && visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)
  );

  // Find root (core) node
  const rootNode = visibleNodes.find((n) => n.type === 'core');
  if (!rootNode || visibleNodes.length <= 1) {
    // Nothing to lay out, or no root
    return { nodes, edges };
  }

  // Get L1 children (direct children of root)
  const l1Edges = visibleEdges.filter((e) => e.source === rootNode.id);
  const l1ChildIds = l1Edges.map((e) => e.target);

  // Split L1 children: even-index → right, odd-index → left
  const rightL1Ids = new Set<string>();
  const leftL1Ids = new Set<string>();
  l1ChildIds.forEach((id, index) => {
    if (index % 2 === 0) {
      rightL1Ids.add(id);
    } else {
      leftL1Ids.add(id);
    }
  });

  // Collect all descendants for each side
  const rightNodeIds = new Set<string>();
  rightL1Ids.forEach((id) => {
    rightNodeIds.add(id);
    getDescendants(id, visibleEdges).forEach((d) => rightNodeIds.add(d));
  });

  const leftNodeIds = new Set<string>();
  leftL1Ids.forEach((id) => {
    leftNodeIds.add(id);
    getDescendants(id, visibleEdges).forEach((d) => leftNodeIds.add(d));
  });

  // Build subgraph node lists (each side includes root for dagre connectivity)
  const rightNodes = visibleNodes.filter((n) => n.id === rootNode.id || rightNodeIds.has(n.id));
  const rightEdges = visibleEdges.filter(
    (e) =>
      (e.source === rootNode.id && rightNodeIds.has(e.target)) ||
      (rightNodeIds.has(e.source) && rightNodeIds.has(e.target))
  );

  const leftNodes = visibleNodes.filter((n) => n.id === rootNode.id || leftNodeIds.has(n.id));
  const leftEdges = visibleEdges.filter(
    (e) =>
      (e.source === rootNode.id && leftNodeIds.has(e.target)) ||
      (leftNodeIds.has(e.source) && leftNodeIds.has(e.target))
  );

  // Root dimensions
  const rootDims = NODE_DIMENSIONS['core'] || DEFAULT_DIMENSIONS;

  // --- Layout RIGHT side (LR) ---
  const rightPositions = rightNodes.length > 1
    ? layoutSubgraph(rightNodes, rightEdges, nodeSpacing, rankSpacing, 'LR')
    : new Map<string, { x: number; y: number }>();

  // --- Layout LEFT side (also LR, will be mirrored) ---
  const leftPositionsRaw = leftNodes.length > 1
    ? layoutSubgraph(leftNodes, leftEdges, nodeSpacing, rankSpacing, 'LR')
    : new Map<string, { x: number; y: number }>();

  // Center root position: pick (0, 0) as the root center
  const rootCenterX = 0;
  const rootCenterY = 0;
  const rootPos = {
    x: rootCenterX - rootDims.width / 2,
    y: rootCenterY - rootDims.height / 2,
  };

  // Compute offsets to anchor root to center for right side
  const rightRootPos = rightPositions.get(rootNode.id);
  const rightOffsetX = rightRootPos ? rootPos.x - rightRootPos.x : 0;
  const rightOffsetY = rightRootPos ? rootPos.y - rightRootPos.y : 0;

  // For the left side: mirror using CENTER coordinates for symmetry
  const leftRootPos = leftPositionsRaw.get(rootNode.id);
  // Root center in the LR layout
  const leftRootCenterX = leftRootPos ? leftRootPos.x + rootDims.width / 2 : 0;
  const leftRootCenterY = leftRootPos ? leftRootPos.y + rootDims.height / 2 : 0;

  // Build final positions
  const finalPositions = new Map<string, { x: number; y: number }>();
  finalPositions.set(rootNode.id, rootPos);

  // Apply right-side offsets
  rightPositions.forEach((pos, id) => {
    if (id !== rootNode.id) {
      finalPositions.set(id, {
        x: pos.x + rightOffsetX,
        y: pos.y + rightOffsetY,
      });
    }
  });

  // Apply left-side: mirror CENTER-X relative to root center, keep Y aligned
  leftPositionsRaw.forEach((pos, id) => {
    if (id !== rootNode.id) {
      const nodeObj = leftNodes.find((n) => n.id === id);
      const dims = NODE_DIMENSIONS[nodeObj?.type || 'sub'] || DEFAULT_DIMENSIONS;

      // Compute this node's center in the LR layout
      const nodeCenterX = pos.x + dims.width / 2;
      const nodeCenterY = pos.y + dims.height / 2;

      // Center-to-center distance from root (in LR layout)
      const dxCenter = nodeCenterX - leftRootCenterX;
      const dyCenter = nodeCenterY - leftRootCenterY;

      // Mirror: negate the X center distance, then convert back to top-left
      const mirroredCenterX = rootCenterX - dxCenter;
      finalPositions.set(id, {
        x: mirroredCenterX - dims.width / 2,
        y: rootPos.y + dyCenter,
      });
    }
  });

  // Map nodes with final positions and side marker
  const layoutedNodes = nodes.map((node) => {
    if (node.hidden) return node;
    const pos = finalPositions.get(node.id);
    if (!pos) return node;

    const side = leftNodeIds.has(node.id) ? 'left' : 'right';

    return {
      ...node,
      position: pos,
      sourcePosition:
        node.id === rootNode.id
          ? Position.Right
          : side === 'left'
            ? Position.Left
            : Position.Right,
      targetPosition:
        node.id === rootNode.id
          ? Position.Left
          : side === 'left'
            ? Position.Right
            : Position.Left,
      data: { ...node.data, _side: node.id === rootNode.id ? 'center' : side },
    };
  });

  return { nodes: layoutedNodes, edges: assignHandlesByPosition(layoutedNodes, edges, 'radial') };
}
