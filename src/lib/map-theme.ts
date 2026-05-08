/**
 * Map Theme — scoped styling model for NexusMap mind maps.
 *
 * Scopes (from broadest to narrowest):
 *   1. Map theme (global) — canvas bg, default node/edge styles
 *   2. Branch style (subtree) — branch color, optional edge overrides
 *   3. Node override (per-node) — rare manual overrides via node.data
 *
 * Stored in `react_flow_data._theme` inside the nexus row.
 */

/* ─── Types ─── */

export type FontFamily = 'sans' | 'serif' | 'creative' | 'mono';
export type EdgeRouting = 'bezier' | 'smoothstep' | 'straight';
export type LayoutDirection = 'radial' | 'right' | 'down';
export type NodeShape = 'rounded' | 'square' | 'underline';

export interface MapTheme {
  id: string;                // preset ID or 'custom'
  name: string;

  // ── Canvas ──
  canvasBg: string;          // hex color for canvas background
  dotColor: string;          // hex color for background dots

  // ── Global node defaults ──
  nodeFill: string;          // Tailwind bg class (e.g. 'bg-white')
  nodeBorder: string;        // hex color for node borders
  nodeText: string;          // Tailwind text class (e.g. 'text-slate-800')
  coreNodeFill: string;      // Tailwind bg class for core node
  coreNodeText: string;      // Tailwind text class for core node
  coreNodeBorder: string;    // hex color for core node border

  // ── Global edge defaults ──
  edgeColor: string;         // hex
  edgeWidth: number;         // 1 | 2 | 3
  edgeStyle: 'solid' | 'dashed';
  edgeRouting: EdgeRouting;  // path shape: bezier, smoothstep, or straight
  layoutDirection: LayoutDirection;

  // ── Branch coloring ──
  colorfulBranches: boolean;
  branchPalette: string[];   // hex[] — colors assigned to depth-1 branches

  // ── Display options ──
  showNodeIcons: boolean;
  filledNodes: boolean;      // whether nodes get a tinted fill (uses branchColor or nodeBorder)
  nodeShape: NodeShape;
  showLeafDots: boolean;     // small branch-colored dot before leaf labels

  // ── Typography ──
  fontFamily: FontFamily;
}

/* ─── Font stacks ─── */

export const FONT_STACKS: Record<FontFamily, string> = {
  sans: "'Inter', system-ui, -apple-system, sans-serif",
  serif: "'Merriweather', 'Georgia', serif",
  creative: "'Indie Flower', 'Comic Sans MS', cursive",
  mono: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
};

export const FONT_LABELS: Record<FontFamily, string> = {
  sans: 'Modern',
  serif: 'Academic',
  creative: 'Creative',
  mono: 'Code',
};

/* ─── Edge routing → React Flow type mapping ─── */

export const EDGE_ROUTING_TO_RF_TYPE: Record<EdgeRouting, string> = {
  bezier: 'default',       // 'default' in React Flow = bezier
  smoothstep: 'smoothstep',
  straight: 'straight',
};

/* ─── Branch Color Palettes ─── */

export const DEFAULT_BRANCH_PALETTE = [
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ef4444', // Red
  '#8b5cf6', // Purple
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#ec4899', // Pink
];

const DARK_BRANCH_PALETTE = [
  '#60a5fa', // Blue 400
  '#34d399', // Emerald 400
  '#fbbf24', // Amber 400
  '#f87171', // Red 400
  '#a78bfa', // Purple 400
  '#22d3ee', // Cyan 400
  '#fb923c', // Orange 400
  '#f472b6', // Pink 400
];

const PASTEL_BRANCH_PALETTE = [
  '#93c5fd', // Blue 300
  '#6ee7b7', // Emerald 300
  '#fcd34d', // Amber 300
  '#fca5a5', // Red 300
  '#c4b5fd', // Purple 300
  '#67e8f9', // Cyan 300
  '#fdba74', // Orange 300
  '#f9a8d4', // Pink 300
];

const OCEAN_BRANCH_PALETTE = [
  '#22d3ee', // Cyan 400
  '#38bdf8', // Sky 400
  '#60a5fa', // Blue 400
  '#818cf8', // Indigo 400
  '#06b6d4', // Cyan 500
  '#0ea5e9', // Sky 500
  '#3b82f6', // Blue 500
  '#6366f1', // Indigo 500
];

const SUNSET_BRANCH_PALETTE = [
  '#fb923c', // Orange 400
  '#f97316', // Orange 500
  '#f472b6', // Pink 400
  '#ec4899', // Pink 500
  '#fbbf24', // Amber 400
  '#f59e0b', // Amber 500
  '#f87171', // Red 400
  '#ef4444', // Red 500
];

const ACADEMIC_BRANCH_PALETTE = [
  '#78716c', // Stone 500
  '#92400e', // Amber 800
  '#065f46', // Emerald 800
  '#1e40af', // Blue 800
  '#7c2d12', // Orange 800
  '#6b21a8', // Purple 800
  '#991b1b', // Red 800
  '#3f3f46', // Zinc 700
];

/* ─── Presets ─── */

const MINIMAL: MapTheme = {
  id: 'minimal',
  name: 'Minimal',
  canvasBg: '#f8fafc',
  dotColor: '#e2e8f0',
  nodeFill: 'bg-white',
  nodeBorder: '#e2e8f0',
  nodeText: 'text-slate-800',
  coreNodeFill: 'bg-white',
  coreNodeText: 'text-slate-900',
  coreNodeBorder: '#94a3b8',
  edgeColor: '#94a3b8',
  edgeWidth: 2,
  edgeStyle: 'solid',
  edgeRouting: 'bezier',
  layoutDirection: 'radial',
  colorfulBranches: false,
  branchPalette: DEFAULT_BRANCH_PALETTE,
  showNodeIcons: false,
  filledNodes: false,
  nodeShape: 'rounded',
  showLeafDots: true,
  fontFamily: 'sans',
};

const COLORFUL: MapTheme = {
  id: 'colorful',
  name: 'Colorful',
  canvasBg: '#f8fafc',
  dotColor: '#e2e8f0',
  nodeFill: 'bg-white',
  nodeBorder: '#e2e8f0',
  nodeText: 'text-slate-800',
  coreNodeFill: 'bg-gradient-to-br from-white to-slate-50',
  coreNodeText: 'text-slate-900',
  coreNodeBorder: '#6366f1',
  edgeColor: '#94a3b8',
  edgeWidth: 2,
  edgeStyle: 'solid',
  edgeRouting: 'bezier',
  layoutDirection: 'radial',
  colorfulBranches: true,
  branchPalette: DEFAULT_BRANCH_PALETTE,
  showNodeIcons: false,
  filledNodes: false,
  nodeShape: 'rounded',
  showLeafDots: true,
  fontFamily: 'sans',
};

const DARK_MODE: MapTheme = {
  id: 'dark',
  name: 'Dark Mode',
  canvasBg: '#0f172a',
  dotColor: '#1e293b',
  nodeFill: 'bg-slate-800',
  nodeBorder: '#334155',
  nodeText: 'text-slate-100',
  coreNodeFill: 'bg-slate-800',
  coreNodeText: 'text-white',
  coreNodeBorder: '#6366f1',
  edgeColor: '#475569',
  edgeWidth: 2,
  edgeStyle: 'solid',
  edgeRouting: 'bezier',
  layoutDirection: 'radial',
  colorfulBranches: true,
  branchPalette: DARK_BRANCH_PALETTE,
  showNodeIcons: false,
  filledNodes: false,
  nodeShape: 'rounded',
  showLeafDots: true,
  fontFamily: 'sans',
};

const PASTEL: MapTheme = {
  id: 'pastel',
  name: 'Pastel',
  canvasBg: '#faf5ff',
  dotColor: '#ede9fe',
  nodeFill: 'bg-white',
  nodeBorder: '#e9d5ff',
  nodeText: 'text-slate-700',
  coreNodeFill: 'bg-gradient-to-br from-purple-50 to-pink-50',
  coreNodeText: 'text-slate-800',
  coreNodeBorder: '#c4b5fd',
  edgeColor: '#c4b5fd',
  edgeWidth: 2,
  edgeStyle: 'solid',
  edgeRouting: 'bezier',
  layoutDirection: 'radial',
  colorfulBranches: true,
  branchPalette: PASTEL_BRANCH_PALETTE,
  showNodeIcons: false,
  filledNodes: true,
  nodeShape: 'rounded',
  showLeafDots: true,
  fontFamily: 'sans',
};

const HIGH_CONTRAST: MapTheme = {
  id: 'high-contrast',
  name: 'High Contrast',
  canvasBg: '#ffffff',
  dotColor: '#d1d5db',
  nodeFill: 'bg-white',
  nodeBorder: '#000000',
  nodeText: 'text-black',
  coreNodeFill: 'bg-black',
  coreNodeText: 'text-white',
  coreNodeBorder: '#000000',
  edgeColor: '#000000',
  edgeWidth: 3,
  edgeStyle: 'solid',
  edgeRouting: 'bezier',
  layoutDirection: 'radial',
  colorfulBranches: false,
  branchPalette: DEFAULT_BRANCH_PALETTE,
  showNodeIcons: false,
  filledNodes: false,
  nodeShape: 'rounded',
  showLeafDots: true,
  fontFamily: 'sans',
};

const OCEAN: MapTheme = {
  id: 'ocean',
  name: 'Ocean',
  canvasBg: '#0c1222',
  dotColor: '#1a2744',
  nodeFill: 'bg-slate-900/80',
  nodeBorder: '#1e3a5f',
  nodeText: 'text-cyan-50',
  coreNodeFill: 'bg-gradient-to-br from-cyan-900/60 to-blue-900/60',
  coreNodeText: 'text-white',
  coreNodeBorder: '#06b6d4',
  edgeColor: '#0e7490',
  edgeWidth: 2,
  edgeStyle: 'solid',
  edgeRouting: 'bezier',
  layoutDirection: 'radial',
  colorfulBranches: true,
  branchPalette: OCEAN_BRANCH_PALETTE,
  showNodeIcons: false,
  filledNodes: false,
  nodeShape: 'rounded',
  showLeafDots: true,
  fontFamily: 'sans',
};

const SUNSET: MapTheme = {
  id: 'sunset',
  name: 'Sunset',
  canvasBg: '#fef3e2',
  dotColor: '#fde7c5',
  nodeFill: 'bg-white',
  nodeBorder: '#fdba74',
  nodeText: 'text-orange-950',
  coreNodeFill: 'bg-gradient-to-br from-orange-50 to-rose-50',
  coreNodeText: 'text-orange-950',
  coreNodeBorder: '#f97316',
  edgeColor: '#f97316',
  edgeWidth: 2,
  edgeStyle: 'solid',
  edgeRouting: 'bezier',
  layoutDirection: 'radial',
  colorfulBranches: true,
  branchPalette: SUNSET_BRANCH_PALETTE,
  showNodeIcons: false,
  filledNodes: true,
  nodeShape: 'rounded',
  showLeafDots: true,
  fontFamily: 'sans',
};

const ACADEMIC: MapTheme = {
  id: 'academic',
  name: 'Academic',
  canvasBg: '#fdf6e3',
  dotColor: '#e8dcc8',
  nodeFill: 'bg-amber-50/60',
  nodeBorder: '#a89984',
  nodeText: 'text-stone-800',
  coreNodeFill: 'bg-amber-50',
  coreNodeText: 'text-stone-900',
  coreNodeBorder: '#78716c',
  edgeColor: '#78716c',
  edgeWidth: 2,
  edgeStyle: 'solid',
  edgeRouting: 'bezier',
  layoutDirection: 'radial',
  colorfulBranches: false,
  branchPalette: ACADEMIC_BRANCH_PALETTE,
  showNodeIcons: false,
  filledNodes: false,
  nodeShape: 'rounded',
  showLeafDots: true,
  fontFamily: 'serif',
};

/* ─── Preset Registry ─── */

export const PRESETS: Record<string, MapTheme> = {
  minimal: MINIMAL,
  colorful: COLORFUL,
  dark: DARK_MODE,
  pastel: PASTEL,
  'high-contrast': HIGH_CONTRAST,
  ocean: OCEAN,
  sunset: SUNSET,
  academic: ACADEMIC,
};

export const PRESET_ORDER = [
  'minimal', 'colorful', 'dark', 'pastel',
  'high-contrast', 'ocean', 'sunset', 'academic',
] as const;

export const DEFAULT_THEME = COLORFUL;

/* ─── Helpers ─── */

/** Get a preset by ID, falling back to the default. */
export function getPreset(id: string): MapTheme {
  return PRESETS[id] ?? DEFAULT_THEME;
}

/** Merge a partial override into an existing theme, marking it as 'custom'. */
export function customizeTheme(base: MapTheme, overrides: Partial<MapTheme>): MapTheme {
  return { ...base, ...overrides, id: 'custom', name: 'Custom' };
}

/** Check if two themes are the same preset. */
export function isPreset(theme: MapTheme): boolean {
  return theme.id !== 'custom' && theme.id in PRESETS;
}

/** Serialize theme for storage (strip name since it's derived from id). */
export function serializeTheme(theme: MapTheme): Record<string, unknown> {
  return { ...theme };
}

/** Deserialize theme from storage, with full fallback to default. */
export function deserializeTheme(raw: unknown): MapTheme {
  if (!raw || typeof raw !== 'object') return DEFAULT_THEME;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id : 'colorful';

  // If it's a known preset with no customizations, return the preset directly
  if (id in PRESETS) {
    // Merge stored overrides on top of the preset base
    const base = PRESETS[id];
    return {
      ...base,
      ...(typeof obj.canvasBg === 'string' ? { canvasBg: obj.canvasBg } : {}),
      ...(typeof obj.dotColor === 'string' ? { dotColor: obj.dotColor } : {}),
      ...(typeof obj.edgeColor === 'string' ? { edgeColor: obj.edgeColor } : {}),
      ...(typeof obj.edgeWidth === 'number' ? { edgeWidth: obj.edgeWidth } : {}),
      ...(typeof obj.edgeStyle === 'string' ? { edgeStyle: obj.edgeStyle as 'solid' | 'dashed' } : {}),
      ...(typeof obj.edgeRouting === 'string' ? { edgeRouting: obj.edgeRouting as EdgeRouting } : {}),
      ...(typeof obj.layoutDirection === 'string' ? { layoutDirection: obj.layoutDirection as LayoutDirection } : {}),
      ...(typeof obj.colorfulBranches === 'boolean' ? { colorfulBranches: obj.colorfulBranches } : {}),
      ...(typeof obj.showNodeIcons === 'boolean' ? { showNodeIcons: obj.showNodeIcons } : {}),
      ...(typeof obj.filledNodes === 'boolean' ? { filledNodes: obj.filledNodes } : {}),
      ...(typeof obj.nodeShape === 'string' ? { nodeShape: obj.nodeShape as NodeShape } : {}),
      ...(typeof obj.showLeafDots === 'boolean' ? { showLeafDots: obj.showLeafDots } : {}),
      ...(Array.isArray(obj.branchPalette) ? { branchPalette: obj.branchPalette as string[] } : {}),
      ...(typeof obj.nodeFill === 'string' ? { nodeFill: obj.nodeFill } : {}),
      ...(typeof obj.nodeBorder === 'string' ? { nodeBorder: obj.nodeBorder } : {}),
      ...(typeof obj.nodeText === 'string' ? { nodeText: obj.nodeText } : {}),
      ...(typeof obj.coreNodeFill === 'string' ? { coreNodeFill: obj.coreNodeFill } : {}),
      ...(typeof obj.coreNodeText === 'string' ? { coreNodeText: obj.coreNodeText } : {}),
      ...(typeof obj.coreNodeBorder === 'string' ? { coreNodeBorder: obj.coreNodeBorder } : {}),
      ...(typeof obj.fontFamily === 'string' ? { fontFamily: obj.fontFamily as FontFamily } : {}),
    };
  }

  // Custom theme — merge on top of default
  return {
    ...DEFAULT_THEME,
    ...obj,
    id: 'custom',
    name: 'Custom',
  } as MapTheme;
}

/* ─── Edge style helper ─── */

/** Build an edge style object from theme + optional branch color. */
export function buildEdgeStyle(
  theme: MapTheme,
  branchColor?: string
): Record<string, unknown> {
  const color = (theme.colorfulBranches && branchColor) ? branchColor : theme.edgeColor;
  return {
    stroke: color,
    strokeWidth: theme.edgeWidth,
    // Always explicitly set strokeDasharray so switching from dashed→solid clears it
    strokeDasharray: theme.edgeStyle === 'dashed' ? '8 4' : undefined,
  };
}

/* ─── Preset preview colors (for the preset picker UI) ─── */

export interface PresetPreview {
  id: string;
  name: string;
  canvasBg: string;
  nodeColor: string;
  edgeColor: string;
  accentColors: string[];
}

export function getPresetPreviews(): PresetPreview[] {
  return PRESET_ORDER.map((id) => {
    const p = PRESETS[id];
    return {
      id: p.id,
      name: p.name,
      canvasBg: p.canvasBg,
      nodeColor: p.nodeBorder,
      edgeColor: p.edgeColor,
      accentColors: p.branchPalette.slice(0, 4),
    };
  });
}
