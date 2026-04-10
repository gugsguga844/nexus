/**
 * Shared Gemini mind map generation engine.
 *
 * Used by both /api/process-text and /api/generate/youtube
 * to produce a structured JSON with summary, action items,
 * and two-sided React Flow mind map data.
 */

export interface GeneratedInsights {
  title: string;
  summary: string;
  actionItems: string[];
  reactFlowData: { nodes: object[]; edges: object[] };
}

/**
 * Generate a two-sided mind map from text using Gemini.
 *
 * @param text - The input text (transcript, prompt, etc.)
 * @param title - The title for the core node
 * @param apiKey - Gemini API key
 */
export async function generateInsightsWithGemini(
  text: string,
  title: string,
  apiKey: string
): Promise<GeneratedInsights> {
  const systemPrompt = `You are an expert information architect. Analyze the text and produce structured JSON in the SAME LANGUAGE as the input.

=== SUMMARY ===
Write a concise 2-sentence executive summary.

=== ACTION ITEMS ===
Extract 3-6 practical, actionable tasks.

=== MIND MAP (reactFlowData) ===
Build a rich, TWO-SIDED hierarchical mind map that radiates out from a central root.

Node types:
- "core": The single central topic node. Exactly ONE.
- "sub": Major theme/category nodes. Create as many as the content justifies — use fewer (2-3) for simple topics, more (6-10) for rich, detailed content. Each MUST have an icon and iconColor.
- "leaf": Supporting detail nodes branching from sub nodes. Add as many as needed to capture key points — some subs may have 1 leaf, others may have 4-5. Let the content guide you.

Prioritize a comprehensive, well-structured map. Cover all major themes rather than forcing a fixed structure.

TWO-SIDED LAYOUT rules (Critical):
- Core node: position { x: 0, y: 0 }.
- Split sub nodes into two groups:
  - Even-index subs (0, 2, 4...): position to the RIGHT, x = 500, y spaced vertically by ~120px.
  - Odd-index subs (1, 3, 5...): position to the LEFT, x = -500, y spaced vertically by ~120px.
- Leaf nodes: continue outward from their parent sub node.
  - Right-side leaves: x = 900, y near their parent.
  - Left-side leaves: x = -900, y near their parent.

Do NOT include bullet points (•, -, *) in any label or subtitle. Use plain text only.

Edge rules:
- All edges: type "default", style: {"stroke": "#94a3b8", "strokeWidth": 2}
- RIGHT-side edges: sourceHandle "source-right", targetHandle "target-left"
- LEFT-side edges: sourceHandle "source-left", targetHandle "target-right"

Icon styling:
- Sub node icons: use Google Material Symbol names (lightbulb, analytics, groups, security, code, psychology, trending_up, rocket_launch, school, engineering, science, design_services, build, payments, campaign, category).
- iconColor: pick from "text-purple-500", "text-emerald-500", "text-blue-500", "text-orange-500", "text-rose-500", "text-amber-500".

Title for core node label: "${title}"`;

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [{ text: systemPrompt + '\n\nText:\n' + text.slice(0, 12000) }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      thinkingConfig: { thinkingBudget: 0 },
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          summary: { type: 'STRING' },
          actionItems: { type: 'ARRAY', items: { type: 'STRING' } },
          reactFlowData: {
            type: 'OBJECT',
            properties: {
              nodes: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    id: { type: 'STRING' },
                    type: { type: 'STRING' },
                    position: {
                      type: 'OBJECT',
                      properties: { x: { type: 'NUMBER' }, y: { type: 'NUMBER' } },
                      required: ['x', 'y'],
                    },
                    data: {
                      type: 'OBJECT',
                      properties: {
                        label: { type: 'STRING' },
                        subtitle: { type: 'STRING' },
                        icon: { type: 'STRING' },
                        iconColor: { type: 'STRING' },
                      },
                      required: ['label'],
                    },
                  },
                  required: ['id', 'type', 'position', 'data'],
                },
              },
              edges: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    id: { type: 'STRING' },
                    source: { type: 'STRING' },
                    target: { type: 'STRING' },
                    type: { type: 'STRING' },
                    sourceHandle: { type: 'STRING' },
                    targetHandle: { type: 'STRING' },
                    style: {
                      type: 'OBJECT',
                      properties: { stroke: { type: 'STRING' }, strokeWidth: { type: 'NUMBER' } },
                    },
                  },
                  required: ['id', 'source', 'target'],
                },
              },
            },
            required: ['nodes', 'edges'],
          },
        },
        required: ['summary', 'actionItems', 'reactFlowData'],
      },
    },
  };

  const MAX_RETRIES = 1;
  const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

  for (const model of GEMINI_MODELS) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` +
        encodeURIComponent(apiKey),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (response.status === 503) {
        console.warn(`Gemini model ${model} returned 503 (high demand), trying next model...`);
        break; // Break inner retry loop, try next model
      }

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Gemini API error: ${response.status} — ${errBody}`);
      }

      const data = await response.json();
      const candidate = data?.candidates?.[0];
      const rawText: string | undefined = candidate?.content?.parts?.[0]?.text;

      if (!rawText) throw new Error('Gemini response missing text content');

      // Check if response was truncated
      const finishReason = candidate?.finishReason;
      if (finishReason === 'MAX_TOKENS' && attempt < MAX_RETRIES) {
        console.warn(`Gemini response truncated (MAX_TOKENS), retrying... (attempt ${attempt + 1})`);
        continue;
      }

      try {
        const parsed = JSON.parse(rawText);
        const reactFlowData = parsed.reactFlowData || { nodes: [], edges: [] };

        // Deterministically fix edge handles based on node positions
        fixEdgeHandles(reactFlowData);

        // Apply branch colors for visual grouping
        applyBranchColors(reactFlowData);

        return {
          title,
          summary: parsed.summary || '',
          actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
          reactFlowData,
        };
      } catch (parseErr) {
        if (attempt < MAX_RETRIES) {
          console.warn(`Gemini JSON parse failed, retrying... (attempt ${attempt + 1}):`, parseErr);
          continue;
        }
        throw new Error(`Failed to parse Gemini response after ${MAX_RETRIES + 1} attempts: ${parseErr}`);
      }
    }
  }

  throw new Error('Gemini generation failed — all models returned 503 or failed after retries');
}

/**
 * Deterministically assign sourceHandle/targetHandle based on node positions.
 * If the target node is to the LEFT of the source node, use left-side handles.
 * Otherwise, use right-side handles.
 * This avoids relying on Gemini to output the correct handles.
 */
function fixEdgeHandles(data: { nodes: any[]; edges: any[] }) {
  const posMap = new Map<string, { x: number; y: number }>();
  for (const node of data.nodes) {
    if (node.id && node.position) {
      posMap.set(node.id, node.position);
    }
  }

  for (const edge of data.edges) {
    const sourcePos = posMap.get(edge.source);
    const targetPos = posMap.get(edge.target);
    if (!sourcePos || !targetPos) continue;

    if (targetPos.x < sourcePos.x) {
      // Target is to the LEFT of source → use left-side handles
      edge.sourceHandle = 'source-left';
      edge.targetHandle = 'target-right';
    } else {
      // Target is to the RIGHT of source → use right-side handles
      edge.sourceHandle = 'source-right';
      edge.targetHandle = 'target-left';
    }
  }
}

/** Demo fallback when no API key is set */
export function getDemoResponse(title: string, text: string) {
  const data = {
    title,
    duration: '00:00',
    transcript: text,
    summary: 'Demo summary (set GEMINI_API_KEY to enable AI).',
    actionItems: ['Demo action item 1', 'Demo action item 2'],
    reactFlowData: {
      nodes: [
        {
          id: 'core',
          type: 'core',
          position: { x: 0, y: 0 },
          data: { label: title, subtitle: 'Core Topic', icon: 'rocket_launch' },
        },
        {
          id: 'sub-1',
          type: 'sub',
          position: { x: 500, y: -60 },
          data: { label: 'Key Points', subtitle: 'Overview', icon: 'lightbulb', iconColor: 'text-purple-500' },
        },
        {
          id: 'sub-2',
          type: 'sub',
          position: { x: -500, y: -60 },
          data: { label: 'Details', subtitle: 'Deep dive', icon: 'analytics', iconColor: 'text-blue-500' },
        },
        {
          id: 'leaf-1',
          type: 'leaf',
          position: { x: 900, y: -80 },
          data: { label: 'First point' },
        },
        {
          id: 'leaf-2',
          type: 'leaf',
          position: { x: -900, y: -80 },
          data: { label: 'Second point' },
        },
      ],
      edges: [
        { id: 'e-core-sub-1', source: 'core', target: 'sub-1', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 }, sourceHandle: 'source-right', targetHandle: 'target-left' },
        { id: 'e-core-sub-2', source: 'core', target: 'sub-2', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 }, sourceHandle: 'source-left', targetHandle: 'target-right' },
        { id: 'e-sub-1-leaf-1', source: 'sub-1', target: 'leaf-1', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 }, sourceHandle: 'source-right', targetHandle: 'target-left' },
        { id: 'e-sub-2-leaf-2', source: 'sub-2', target: 'leaf-2', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 }, sourceHandle: 'source-left', targetHandle: 'target-right' },
      ],
    },
  };
  applyBranchColors(data.reactFlowData);
  return data;
}

/* ─── Branch Coloring ─── */

/** Premium color palette for branch coloring */
export const BRANCH_COLORS = [
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ef4444', // Red
  '#8b5cf6', // Purple
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#ec4899', // Pink
];

/**
 * Assign distinct branch colors to each depth-1 sub-tree.
 * Propagates the parent branch color down to all descendants.
 * Updates node.data.branchColor and edge.style.stroke.
 */
export function applyBranchColors(data: { nodes: any[]; edges: any[] }, palette?: string[]) {
  if (!data.nodes.length || !data.edges.length) return;

  const colors = palette || BRANCH_COLORS;

  // Build adjacency: source → [target, ...]
  const childrenOf = new Map<string, string[]>();
  const edgeMap = new Map<string, any[]>(); // source → edges from that source
  for (const edge of data.edges) {
    if (!childrenOf.has(edge.source)) childrenOf.set(edge.source, []);
    childrenOf.get(edge.source)!.push(edge.target);
    if (!edgeMap.has(edge.source)) edgeMap.set(edge.source, []);
    edgeMap.get(edge.source)!.push(edge);
  }

  // Find root: node with no incoming edges
  const targetsSet = new Set(data.edges.map((e: any) => e.target));
  const rootNode = data.nodes.find((n: any) => !targetsSet.has(n.id));
  if (!rootNode) return;

  // Get depth-1 children of root
  const depth1Ids = childrenOf.get(rootNode.id) || [];
  if (!depth1Ids.length) return;

  // Map nodeId → node for fast lookup
  const nodeMap = new Map<string, any>();
  for (const node of data.nodes) nodeMap.set(node.id, node);

  // Assign colors and propagate via BFS
  depth1Ids.forEach((d1Id, index) => {
    const color = colors[index % colors.length];

    // BFS from this depth-1 node
    const queue = [d1Id];
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const node = nodeMap.get(currentId);
      if (node) {
        node.data = node.data || {};
        node.data.branchColor = color;
      }

      // Color edges FROM root/parent to this node
      // Also color edges FROM this node downward
      const outEdges = edgeMap.get(currentId) || [];
      for (const edge of outEdges) {
        edge.style = { ...(edge.style || {}), stroke: color, strokeWidth: 2 };
        queue.push(edge.target);
      }
    }

    // Also color the edge FROM root TO this depth-1 node
    const rootEdges = edgeMap.get(rootNode.id) || [];
    for (const edge of rootEdges) {
      if (edge.target === d1Id) {
        edge.style = { ...(edge.style || {}), stroke: color, strokeWidth: 2 };
      }
    }
  });
}
