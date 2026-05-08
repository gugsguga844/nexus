import type { OutputLanguage } from '@/lib/output-language';
import { getOutputLanguageInstruction } from '@/lib/output-language';

export type MindMapSourceType = 'general' | 'audio' | 'prompt';

export interface MindMapNodeData {
  label?: string;
  subtitle?: string;
  icon?: string;
  iconColor?: string;
  branchColor?: string;
  [key: string]: unknown;
}

export interface MindMapNode {
  id: string;
  type?: string;
  position?: { x: number; y: number };
  data?: MindMapNodeData;
}

export interface MindMapEdge {
  id: string;
  source: string;
  target: string;
  type?: string;
  style?: { stroke?: string; strokeWidth?: number; [key: string]: unknown };
  sourceHandle?: string;
  targetHandle?: string;
}

export interface ReactFlowMapData {
  nodes: MindMapNode[];
  edges: MindMapEdge[];
}

type RichnessLevel = 'short' | 'medium' | 'dense' | 'very_dense';
type PromptScope = 'broad_knowledge' | 'narrow_task' | 'creative' | 'structured_brief' | 'general';
type PromptIntent =
  | 'general'
  | 'technical_comparison'
  | 'strategic_business'
  | 'worldbuilding'
  | 'religion_scripture'
  | 'historical_explanatory';

interface RichnessTargets {
  minSubTopics: number;
  minLeafNodes: number;
  minTotalNodes: number;
  targetSubTopics: number;
  targetLeafNodes: number;
  targetTotalNodes: number;
}

export interface RichnessProfile {
  level: RichnessLevel;
  wordCount: number;
  sentenceCount: number;
  paragraphCount: number;
  targets: RichnessTargets;
}

export interface MindMapValidationResult {
  ok: boolean;
  reasons: string[];
  counts: {
    totalNodes: number;
    coreNodes: number;
    subNodes: number;
    leafNodes: number;
  };
  richness: RichnessProfile;
}

interface PromptScopeProfile {
  scope: PromptScope;
  intent: PromptIntent;
  suggestedLevel?: RichnessLevel;
}

const NORMALIZED_NODE_TYPES = new Set(['core', 'sub', 'leaf']);

function normalizeNodeTypeLabel(type?: string) {
  return typeof type === 'string' ? type.trim().toLowerCase() : '';
}

function getCanonicalNodeType(
  node: MindMapNode,
  inDegree: number,
  outDegree: number
): 'core' | 'sub' | 'leaf' {
  const normalized = normalizeNodeTypeLabel(node.type);

  if (NORMALIZED_NODE_TYPES.has(normalized)) {
    return normalized as 'core' | 'sub' | 'leaf';
  }

  if (inDegree === 0 && outDegree > 0) return 'core';
  if (outDegree > 0) return 'sub';
  return 'leaf';
}

function getRichnessTargets(level: RichnessLevel): RichnessTargets {
  switch (level) {
    case 'very_dense':
      return {
        minSubTopics: 6,
        minLeafNodes: 16,
        minTotalNodes: 23,
        targetSubTopics: 8,
        targetLeafNodes: 24,
        targetTotalNodes: 33,
      };
    case 'dense':
      return {
        minSubTopics: 5,
        minLeafNodes: 12,
        minTotalNodes: 18,
        targetSubTopics: 6,
        targetLeafNodes: 16,
        targetTotalNodes: 23,
      };
    case 'medium':
      return {
        minSubTopics: 4,
        minLeafNodes: 8,
        minTotalNodes: 13,
        targetSubTopics: 5,
        targetLeafNodes: 11,
        targetTotalNodes: 17,
      };
    case 'short':
    default:
      return {
        minSubTopics: 2,
        minLeafNodes: 3,
        minTotalNodes: 6,
        targetSubTopics: 3,
        targetLeafNodes: 5,
        targetTotalNodes: 9,
      };
  }
}

function analyzePromptScope(text: string): PromptScopeProfile {
  const normalized = text.trim().toLowerCase();
  const searchable = normalized.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!normalized) return { scope: 'general', intent: 'general' };

  const broadKnowledgeOpeners = [
    'tell me about',
    'tell me',
    'explain',
    'overview of',
    'what is',
    'teach me about',
    'summarize',
    'describe',
    'walk me through',
    'generate a mind map about',
    'create a mind map about',
    'make a mind map about',
    'gere para mim um mapa mental sobre',
    'gere um mapa mental sobre',
    'crie um mapa mental sobre',
    'cria um mapa mental sobre',
    'faca um mapa mental sobre',
    'faça um mapa mental sobre',
    'me fale sobre',
    'fale-me sobre',
    'fale sobre',
    'explique',
    'o que e',
    'o que é',
    'visao geral de',
    'visão geral de',
    'resuma',
    'descreva',
  ];

  const narrowTaskOpeners = [
    'create a plan for',
    'make a plan for',
    'help me',
    'give me steps',
    'how do i',
    'how to',
    'build a',
    'write a',
    'draft a',
    'crie um plano para',
    'criar um plano para',
    'monte um plano para',
    'me ajude',
    'me de passos',
    'me dê passos',
    'como eu',
    'como fazer',
    'construa um',
    'escreva um',
    'rascunhe um',
  ];

  const creativeOpeners = [
    'create a story',
    'write a story',
    'invent a',
    'design a world',
    'build a world',
    'create a character',
    'brainstorm a',
    'crie uma historia',
    'crie uma história',
    'escreva uma historia',
    'escreva uma história',
    'invente um',
    'desenhe um mundo',
    'construa um mundo',
    'crie um personagem',
    'brainstorm de',
  ];

  const strategicBusinessKeywords = [
    'saas',
    'launch',
    'lancamento',
    'lançamento',
    'go to market',
    'gtm',
    'mercado',
    'pricing',
    'preco',
    'preço',
    'onboarding',
    'acquisition',
    'aquisicao',
    'aquisição',
    'marketing',
    'sales',
    'vendas',
    'retention',
    'retencao',
    'retenção',
    'analytics',
    'metricas',
    'métricas',
    'product hunt',
    'mvp',
  ];

  const technicalComparisonKeywords = [
    'compare',
    'comparison',
    'versus',
    ' vs ',
    ' vs.',
    'architecture',
    'arquitetura',
    'microservices',
    'microsservicos',
    'microsserviços',
    'monolith',
    'monolithic',
    'monolitica',
    'monolítica',
    'deploy',
    'deployment',
    'escalabilidade',
    'scalability',
    'infraestrutura',
    'infrastructure',
    'kubernetes',
    'docker',
  ];

  const worldbuildingKeywords = [
    'fantasy',
    'fantasia',
    'world',
    'mundo',
    'kingdom',
    'reino',
    'lore',
    'magic',
    'magia',
    'faction',
    'faccao',
    'facção',
    'race',
    'raca',
    'raça',
    'species',
    'especie',
    'espécie',
    'geography',
    'geografia',
    'realm',
    'empire',
    'imperio',
    'império',
    'myth',
    'mito',
  ];

  const religionKeywords = [
    'bible',
    'biblia',
    'bíblia',
    'scripture',
    'escritura',
    'theology',
    'teologia',
    'testament',
    'testamento',
    'gospel',
    'evangelho',
    'christianity',
    'cristianismo',
    'god',
    'deus',
    'church',
    'igreja',
    'hebrew',
    'hebraico',
    'biblical',
    'biblico',
    'bíblico',
  ];

  const historicalKeywords = [
    'history of',
    'historia de',
    'história de',
    'overview of',
    'civilization',
    'civilizacao',
    'civilização',
    'war',
    'guerra',
    'empire',
    'imperio',
    'império',
    'revolution',
    'revolucao',
    'revolução',
    'historical',
    'historico',
    'histórico',
    'ancient',
    'antigo',
    'medieval',
  ];

  const inferIntent = (): PromptIntent => {
    if (technicalComparisonKeywords.some((keyword) => searchable.includes(keyword.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) return 'technical_comparison';
    if (strategicBusinessKeywords.some((keyword) => searchable.includes(keyword.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) return 'strategic_business';
    if (worldbuildingKeywords.some((keyword) => searchable.includes(keyword.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) return 'worldbuilding';
    if (religionKeywords.some((keyword) => searchable.includes(keyword.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) return 'religion_scripture';
    if (historicalKeywords.some((keyword) => searchable.includes(keyword.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) return 'historical_explanatory';
    return 'general';
  };

  const intent = inferIntent();
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;

  if (broadKnowledgeOpeners.some((opener) => searchable.startsWith(opener.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) {
    return { scope: 'broad_knowledge', intent, suggestedLevel: intent === 'religion_scripture' ? 'very_dense' : 'dense' };
  }

  if (narrowTaskOpeners.some((opener) => searchable.startsWith(opener.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) {
    return {
      scope: 'narrow_task',
      intent: intent === 'general' ? 'strategic_business' : intent,
      suggestedLevel: 'medium',
    };
  }

  if (creativeOpeners.some((opener) => searchable.startsWith(opener.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) {
    return {
      scope: 'creative',
      intent: intent === 'general' ? 'worldbuilding' : intent,
      suggestedLevel: 'medium',
    };
  }

  if (normalized.includes('\n') || normalized.includes(':') || normalized.includes('- ')) {
    return { scope: 'structured_brief', intent, suggestedLevel: 'medium' };
  }

  if (intent !== 'general' && wordCount <= 14 && !normalized.includes('\n')) {
    return { scope: 'broad_knowledge', intent, suggestedLevel: intent === 'religion_scripture' ? 'very_dense' : 'dense' };
  }

  if (wordCount <= 10 && !normalized.includes('\n')) {
    return { scope: 'broad_knowledge', intent, suggestedLevel: 'dense' };
  }

  return { scope: 'general', intent };
}

function getPromptScopeProfile(text: string, sourceType: MindMapSourceType): PromptScopeProfile {
  if (sourceType !== 'prompt') return { scope: 'general', intent: 'general' };
  return analyzePromptScope(text);
}

interface PromptDimensionRule {
  label: string;
  keywords: string[];
}

function getIntentDimensionRules(intent: PromptIntent): PromptDimensionRule[] {
  switch (intent) {
    case 'technical_comparison':
      return [
        { label: 'deployment speed', keywords: ['deploy', 'deployment', 'release', 'ci/cd', 'velocidade', 'implantacao', 'implantação'] },
        { label: 'scalability', keywords: ['scale', 'scalability', 'scalable', 'escalabilidade', 'horizontal', 'vertical'] },
        { label: 'maintenance complexity', keywords: ['maintenance', 'complexity', 'coupling', 'debug', 'observability', 'manutencao', 'manutenção', 'complexidade'] },
        { label: 'infrastructure cost', keywords: ['cost', 'infra', 'infrastructure', 'cloud', 'custos', 'infraestrutura'] },
        { label: 'ideal scenarios', keywords: ['ideal', 'scenario', 'use case', 'fit', 'quando usar', 'cenario', 'cenário'] },
        { label: 'tools and technologies', keywords: ['docker', 'kubernetes', 'aws', 'ec2', 'container', 'database', 'ferramenta', 'tecnologia'] },
      ];
    case 'strategic_business':
      return [
        { label: 'market and audience', keywords: ['market', 'audience', 'customer', 'icp', 'position', 'research'] },
        { label: 'offer and pricing', keywords: ['pricing', 'offer', 'package', 'plan', 'tier', 'monetization'] },
        { label: 'channels and acquisition', keywords: ['channel', 'acquisition', 'campaign', 'marketing', 'sales', 'outreach', 'distribution'] },
        { label: 'launch execution', keywords: ['launch', 'execution', 'timeline', 'rollout', 'phase', 'sequence'] },
        { label: 'product and onboarding', keywords: ['product', 'feature', 'onboarding', 'activation', 'setup', 'experience'] },
        { label: 'metrics and operations', keywords: ['metric', 'analytics', 'retention', 'support', 'operations', 'kpi', 'monitoring'] },
      ];
    case 'worldbuilding':
      return [
        { label: 'geography and setting', keywords: ['geography', 'environment', 'biome', 'landmark', 'region', 'setting'] },
        { label: 'history and lore', keywords: ['history', 'lore', 'myth', 'timeline', 'cataclysm', 'origin'] },
        { label: 'factions and power', keywords: ['faction', 'politic', 'guild', 'kingdom', 'empire', 'alliance'] },
        { label: 'magic or technology', keywords: ['magic', 'supernatural', 'technology', 'system', 'power', 'artifact'] },
        { label: 'culture and society', keywords: ['culture', 'society', 'religion', 'norm', 'language', 'economy'] },
        { label: 'conflict and story hooks', keywords: ['conflict', 'war', 'threat', 'hook', 'quest', 'tension'] },
      ];
    case 'religion_scripture':
      return [
        { label: 'structure and canon', keywords: ['old testament', 'new testament', 'canon', 'book', 'structure', 'gospel'] },
        { label: 'themes and theology', keywords: ['theme', 'theology', 'covenant', 'redemption', 'law', 'faith'] },
        { label: 'history and context', keywords: ['history', 'context', 'language', 'manuscript', 'timeline', 'origin'] },
        { label: 'genres and composition', keywords: ['literary', 'poetry', 'wisdom', 'epistle', 'prophetic', 'genre'] },
        { label: 'interpretation and transmission', keywords: ['translation', 'version', 'criticism', 'interpretation', 'manuscript'] },
        { label: 'impact and influence', keywords: ['impact', 'influence', 'culture', 'church', 'law', 'civilization'] },
      ];
    case 'historical_explanatory':
      return [
        { label: 'origins and causes', keywords: ['origin', 'cause', 'background', 'trigger'] },
        { label: 'timeline and phases', keywords: ['timeline', 'phase', 'period', 'stage', 'chronology'] },
        { label: 'actors and groups', keywords: ['leader', 'group', 'faction', 'empire', 'nation', 'people'] },
        { label: 'ideas and themes', keywords: ['theme', 'idea', 'belief', 'doctrine', 'principle'] },
        { label: 'consequences and impact', keywords: ['impact', 'effect', 'legacy', 'result', 'outcome'] },
        { label: 'variants and debates', keywords: ['debate', 'interpretation', 'variant', 'school', 'controversy'] },
      ];
    case 'general':
    default:
      return [
        { label: 'origins or context', keywords: ['origin', 'context', 'history', 'background'] },
        { label: 'structure or components', keywords: ['structure', 'component', 'part', 'system', 'category'] },
        { label: 'core themes or ideas', keywords: ['theme', 'idea', 'principle', 'concept', 'belief'] },
        { label: 'examples or applications', keywords: ['example', 'application', 'use', 'practice', 'case'] },
        { label: 'impact or significance', keywords: ['impact', 'importance', 'effect', 'influence', 'value'] },
        { label: 'variants or debates', keywords: ['variant', 'debate', 'difference', 'controversy', 'interpretation'] },
      ];
  }
}

function extractExplicitPromptCategories(text: string) {
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[“”"'`]/g, '')
    .toLowerCase();

  const matches = Array.from(
    normalized.matchAll(/(?:^|[\s;:,])(?:\d+[\).]|[-*•])\s*([^.;\n]+?)(?=(?:\s+\d+[\).])|[.;\n]|$)/g)
  );

  return matches
    .map((match) => match[1]?.trim() ?? '')
    .map((item) => item.replace(/\s+/g, ' '))
    .filter((item) => item.length >= 4 && item.length <= 80)
    .slice(0, 12);
}

function normalizeForMatching(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countMatchedExplicitCategories(nodes: MindMapNode[], categories: string[]) {
  if (!categories.length) return 0;
  const haystack = normalizeForMatching(
    nodes
      .map((node) => `${node.data?.label ?? ''} ${node.data?.subtitle ?? ''}`)
      .join(' ')
  );

  return categories.filter((category) => {
    const normalizedCategory = normalizeForMatching(category);
    const terms = normalizedCategory.split(' ').filter((term) => term.length > 2);
    if (!terms.length) return false;

    const exactMatch = normalizedCategory.length > 4 && haystack.includes(normalizedCategory);
    const termCoverage = terms.filter((term) => haystack.includes(term)).length / terms.length;
    return exactMatch || termCoverage >= 0.7;
  }).length;
}

function formatIntentDimensionInstructions(intent: PromptIntent) {
  const rules = getIntentDimensionRules(intent);
  if (!rules.length) return '';

  return `Relevant dimension families for this prompt type:
${rules.map((rule) => `- ${rule.label}`).join('\n')}
- Cover at least 5 relevant dimension families when the topic is broad enough.
- Do not use these labels verbatim unless they genuinely fit the topic.`;
}

export function analyzeSourceRichness(text: string, sourceType: MindMapSourceType = 'general'): RichnessProfile {
  const normalized = text.trim();
  const wordCount = normalized ? normalized.split(/\s+/).filter(Boolean).length : 0;
  const sentenceCount = normalized
    ? normalized
        .split(/(?<=[.!?])\s+/)
        .map((sentence) => sentence.trim())
        .filter(Boolean).length
    : 0;
  const paragraphCount = normalized
    ? normalized
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean).length
    : 0;

  let level: RichnessLevel = 'short';
  if (wordCount >= 2200 || sentenceCount >= 45 || paragraphCount >= 14) {
    level = 'very_dense';
  } else if (wordCount >= 1000 || sentenceCount >= 24 || paragraphCount >= 8) {
    level = 'dense';
  } else if (wordCount >= 260 || sentenceCount >= 10 || paragraphCount >= 4) {
    level = 'medium';
  }

  if (sourceType === 'prompt') {
    const promptScope = getPromptScopeProfile(normalized, sourceType);

    if (promptScope.suggestedLevel) {
      const order: RichnessLevel[] = ['short', 'medium', 'dense', 'very_dense'];
      const currentIndex = order.indexOf(level);
      const suggestedIndex = order.indexOf(promptScope.suggestedLevel);
      level = order[Math.max(currentIndex, suggestedIndex)];
    }
  }

  return {
    level,
    wordCount,
    sentenceCount,
    paragraphCount,
    targets: getRichnessTargets(level),
  };
}

function audioActionRules() {
  return `=== ACTION ITEMS ===
Extract actionable tasks based on the audio context:
1. FOR MEETINGS: If explicit tasks are discussed, extract them using the format: "Task description — @Owner — Due/Timeline" (omit owner/date if not mentioned).
2. FOR EDUCATIONAL OR SOLO CONTENT: If no explicit tasks are assigned, infer 3 to 5 practical application steps the listener can take to apply the knowledge.
3. CRITICAL SPONSOR FILTER: Strictly ignore sponsor ads, promotional segments, affiliate pitches, or calls to action for advertised products or services. Never create action items from ads.
4. Each action item must include:
   - "text": the actionable task
   - "timestamp": the most relevant timestamp in [MM:SS] format when available, otherwise an empty string`;
}

function generalActionRules() {
  return `=== ACTION ITEMS ===
Extract 3 to 6 practical, actionable tasks.
Each action item must include:
- "text": the actionable task
- "timestamp": the most relevant timestamp in [MM:SS] format when the transcript includes timestamps`;
}

function promptExpansionInstructions(text: string, richness: RichnessProfile) {
  const promptScope = analyzePromptScope(text);
  const intentDimensions = formatIntentDimensionInstructions(promptScope.intent);

  if (promptScope.scope === 'broad_knowledge') {
    return `=== PROMPT-SPECIFIC EXPANSION RULE ===
This prompt is short in wording but broad in conceptual scope.
- Do not confuse short prompt length with narrow topic scope.
- Expand across the major dimensions of the subject.
- For broad knowledge prompts, it is better to cover more major categories than to return a tiny map.
- Aim for at least ${richness.targets.targetSubTopics} meaningful sub-topics unless the request explicitly narrows the scope.
- Avoid generic overview templates that always return the same 4 to 5 branches.
- Let some branches be denser than others when the topic naturally demands it.
${intentDimensions}`;
  }

  if (promptScope.scope === 'narrow_task') {
    return `=== PROMPT-SPECIFIC EXPANSION RULE ===
This prompt is task-oriented.
- Organize the map around phases, requirements, constraints, tools, outputs, and execution steps.
- Keep the map focused, but still complete enough to guide action.
- Avoid inflating the map with unrelated theory just to add nodes.
${intentDimensions}`;
  }

  if (promptScope.scope === 'creative') {
    return `=== PROMPT-SPECIFIC EXPANSION RULE ===
This prompt is creative or generative.
- Expand the map across the major creative dimensions of the request, such as concept, tone, structure, characters, world, themes, constraints, or variations when relevant.
- The map should feel inspiring and generative, not skeletal.
- Avoid reducing the response to a generic balanced template if the creative topic clearly supports richer worldbuilding or concept exploration.
${intentDimensions}`;
  }

  if (promptScope.scope === 'structured_brief') {
    const explicitCategories = extractExplicitPromptCategories(text);
    const explicitCategoryInstruction = explicitCategories.length >= 2
      ? `\nDetected explicit required categories:\n${explicitCategories.map((category) => `- ${category}`).join('\n')}\n- Preserve these categories as visible sub-topics or clearly visible child branches.`
      : '';

    return `=== PROMPT-SPECIFIC EXPANSION RULE ===
This prompt already contains a structured brief.
- Preserve the user's structure where possible.
- Expand each major branch with concrete supporting leaves so the map becomes useful, not just a restatement of the brief.
${explicitCategoryInstruction}
${intentDimensions}`;
  }

  return `=== PROMPT-SPECIFIC EXPANSION RULE ===
This source is a user-authored prompt.
- Infer whether the request is broad, task-oriented, creative, or already structured.
- Build a map that is complete for that kind of prompt rather than relying only on raw word count.
${intentDimensions}`;
}

function modelAdapterInstructions(model: string, richness: RichnessProfile) {
  if (!model.includes('gemini-3')) return '';

  return `=== MODEL ADAPTER (${model}) ===
- Be expansive rather than conservative when outlining the map.
- Do not stop at a skeletal outline if the source contains multiple distinct themes.
- For ${richness.level.replace('_', ' ')} content, prefer breadth first and then depth.
- Do not merge adjacent but distinct themes into one sub-topic just to keep the map small.
- Rich sources should usually hit or exceed the first-pass target counts instead of barely meeting the minimum floor.
- When in doubt, add another valid sub-topic with concrete leaves rather than compressing the structure.`;
}

function retryExpansionInstructions(validation: MindMapValidationResult) {
  return `=== RETRY INSTRUCTION ===
Your previous map was too sparse for this source.
Problems detected:
${validation.reasons.map((reason) => `- ${reason}`).join('\n')}

Regenerate the entire JSON from scratch with a fuller structure.
Non-negotiable floor for this retry:
- at least ${validation.richness.targets.minSubTopics} sub-topics
- at least ${validation.richness.targets.minLeafNodes} leaf nodes
- at least ${validation.richness.targets.minTotalNodes} total nodes
- every sub-topic must have at least 1 leaf node

If the source is richer than this minimum, exceed it.`;
}

function firstPassTargetInstructions(richness: RichnessProfile) {
  return `=== FIRST-PASS NUMERIC TARGETS ===
These targets apply on the initial generation pass. Do not wait for a retry to make the map complete.
- Minimum acceptable structure:
  - at least ${richness.targets.minSubTopics} sub-topics
  - at least ${richness.targets.minLeafNodes} leaf nodes
  - at least ${richness.targets.minTotalNodes} total nodes
- Preferred first-pass target for this source:
  - about ${richness.targets.targetSubTopics} sub-topics
  - about ${richness.targets.targetLeafNodes} leaf nodes
  - about ${richness.targets.targetTotalNodes} total nodes
- Every sub-topic should usually have 2 to 4 leaf nodes for medium, dense, and very dense sources.
- Only go materially below these counts if the source is genuinely narrow, repetitive, or extremely short.`;
}

export function buildMindMapPrompt(params: {
  text: string;
  title: string;
  sourceType: MindMapSourceType;
  model: string;
  outputLanguage?: OutputLanguage;
  validationFeedback?: MindMapValidationResult;
  compactOutput?: boolean;
}) {
  const { text, title, sourceType, model, outputLanguage = 'auto', validationFeedback, compactOutput = false } = params;
  const richness = analyzeSourceRichness(text, sourceType);
  const actionRules = sourceType === 'audio' ? audioActionRules() : generalActionRules();

  return `You are an expert information architect. Analyze the content and produce structured JSON.

=== OUTPUT LANGUAGE ===
${getOutputLanguageInstruction(outputLanguage)}
- This language rule applies to the summary, detailed insights, action items, and node labels.
- Never mix source language and output language unless the user explicitly selected auto-detect and the source itself is mixed.

=== SUMMARY ===
Write a concise 2-sentence executive summary.
${compactOutput ? '- Be especially concise. Prefer short, information-dense sentences.' : ''}

=== DETAILED INSIGHTS ===
Create 3 to 5 specific detailed insights that highlight notable concepts, entities, metrics, decisions, or themes from the source.
Each detailed insight must include:
- "title": short label
- "description": one concise explanatory sentence
- "timestamp": the most relevant timestamp in [MM:SS] format when the transcript includes timestamps
${compactOutput ? '- Keep each description extremely concise and avoid unnecessary wording.' : ''}

${actionRules}

=== TIMESTAMP RULE ===
- The provided text may include timestamps in [MM:SS] format.
- When timestamps are present, you must use the closest relevant timestamp for every detailed insight and every action item.
- When timestamps are not present, use an empty string for "timestamp".

=== MIND MAP (reactFlowData) ===
Build a rich, two-sided hierarchical mind map that radiates from a central root.

Source richness profile:
- level: ${richness.level}
- approximate words: ${richness.wordCount}
- preferred minimum sub-topics: ${richness.targets.minSubTopics}
- preferred minimum leaf nodes: ${richness.targets.minLeafNodes}
- preferred minimum total nodes: ${richness.targets.minTotalNodes}
- first-pass target sub-topics: ${richness.targets.targetSubTopics}
- first-pass target leaf nodes: ${richness.targets.targetLeafNodes}
- first-pass target total nodes: ${richness.targets.targetTotalNodes}

${firstPassTargetInstructions(richness)}

${sourceType === 'prompt' ? promptExpansionInstructions(text, richness) : ''}

Interpretation rules:
- Let the AI decide the exact number of nodes based on the source.
- On the first pass, aim for the first-pass target counts above, not just the minimum floor.
- Do not go below the minimum unless the input is genuinely short or narrowly scoped.
- If the source contains multiple distinct themes, represent them as separate sub-topics instead of collapsing them into one.
- If the source is rich, the output should feel like a complete map, not a skeletal outline.

Node types:
- "core": The single central topic node. Exactly one.
- "sub": Major theme or section nodes. Every major theme deserves its own sub-topic.
- "leaf": Supporting details, examples, evidence, metrics, or takeaways under a sub-topic.

Layout rules:
- Core node: position { x: 0, y: 0 }.
- Split sub nodes into two groups:
  - Even-index subs (0, 2, 4...): RIGHT side, x = 500, y spaced vertically by ~120px.
  - Odd-index subs (1, 3, 5...): LEFT side, x = -500, y spaced vertically by ~120px.
- Leaf nodes continue outward from their parent sub node:
  - Right-side leaves: x = 900, y near their parent.
  - Left-side leaves: x = -900, y near their parent.

Quality rules:
- Labels must be concise, usually 2 to 6 words.
- Do not generate subtitles in the initial mind map. Keep nodes keyword-focused and compact.
- Every sub-topic must have at least 1 leaf node. Do not create orphan sub-nodes.
- Do not repeat the same label or concept across nodes.
- Create an incoming edge for every node except "core".
- Cover all major themes so a reader can understand the full content from the map alone.
- Do not include bullet points in any label.
${compactOutput ? '- Be maximally concise across summary, detailed insights, action items, and node labels to fit within a structured JSON response.' : ''}

Edge rules:
- All edges: type "default", style: {"stroke": "#94a3b8", "strokeWidth": 2}
- Right-side edges: sourceHandle "source-right", targetHandle "target-left"
- Left-side edges: sourceHandle "source-left", targetHandle "target-right"

Icon styling:
- Sub node icons: use Google Material Symbol names (lightbulb, analytics, groups, security, code, psychology, trending_up, rocket_launch, school, engineering, science, design_services, build, payments, campaign, category).
- iconColor: pick from "text-purple-500", "text-emerald-500", "text-blue-500", "text-orange-500", "text-rose-500", "text-amber-500".

Core node label: "${title}"

${modelAdapterInstructions(model, richness)}

${validationFeedback ? retryExpansionInstructions(validationFeedback) : ''}

Content:
${text.slice(0, 12000)}`;
}

export function buildMindMapResponseSchema() {
  return {
    type: 'OBJECT',
    properties: {
      summary: { type: 'STRING' },
      detailedInsights: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            description: { type: 'STRING' },
            timestamp: { type: 'STRING' },
          },
          required: ['title', 'description', 'timestamp'],
        },
      },
      actionItemsData: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            text: { type: 'STRING' },
            timestamp: { type: 'STRING' },
          },
          required: ['text', 'timestamp'],
        },
      },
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
                  properties: {
                    x: { type: 'NUMBER' },
                    y: { type: 'NUMBER' },
                  },
                  required: ['x', 'y'],
                },
                data: {
                  type: 'OBJECT',
                  properties: {
                    label: { type: 'STRING' },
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
                  properties: {
                    stroke: { type: 'STRING' },
                    strokeWidth: { type: 'NUMBER' },
                  },
                },
              },
              required: ['id', 'source', 'target'],
            },
          },
        },
        required: ['nodes', 'edges'],
      },
    },
    required: ['summary', 'detailedInsights', 'actionItemsData', 'reactFlowData'],
  };
}

export function normalizeMindMapData(data: ReactFlowMapData): ReactFlowMapData {
  const nodes = Array.isArray(data.nodes) ? data.nodes : [];
  const edges = Array.isArray(data.edges) ? data.edges : [];
  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();

  for (const edge of edges) {
    outDegree.set(edge.source, (outDegree.get(edge.source) ?? 0) + 1);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  for (const node of nodes) {
    const canonicalType = getCanonicalNodeType(
      node,
      inDegree.get(node.id) ?? 0,
      outDegree.get(node.id) ?? 0
    );
    node.type = canonicalType;
  }

  return { nodes, edges };
}

function countMatchedDimensionFamilies(
  subNodes: MindMapNode[],
  rules: PromptDimensionRule[]
) {
  let matchedFamilies = 0;

  for (const rule of rules) {
    const matched = subNodes.some((node) => {
      const haystack = `${node.data?.label || ''} ${node.data?.subtitle || ''}`.toLowerCase();
      return rule.keywords.some((keyword) => haystack.includes(keyword));
    });

    if (matched) matchedFamilies += 1;
  }

  return matchedFamilies;
}

export function validateMindMapOutput(
  data: ReactFlowMapData,
  text: string,
  sourceType: MindMapSourceType = 'general'
): MindMapValidationResult {
  normalizeMindMapData(data);
  const richness = analyzeSourceRichness(text, sourceType);
  const promptScope = getPromptScopeProfile(text, sourceType);
  const nodes = Array.isArray(data.nodes) ? data.nodes : [];
  const edges = Array.isArray(data.edges) ? data.edges : [];
  const coreNodes = nodes.filter((node) => node.type === 'core').length;
  const subNodes = nodes.filter((node) => node.type === 'sub').length;
  const leafNodes = nodes.filter((node) => node.type === 'leaf').length;
  const totalNodes = nodes.length;
  const reasons: string[] = [];

  if (coreNodes !== 1) {
    reasons.push(`Expected exactly 1 core node, received ${coreNodes}.`);
  }

  if (subNodes < richness.targets.minSubTopics) {
    reasons.push(`Only ${subNodes} sub-topics were generated, but this source should have at least ${richness.targets.minSubTopics}.`);
  }

  if (leafNodes < richness.targets.minLeafNodes) {
    reasons.push(`Only ${leafNodes} leaf nodes were generated, but this source should have at least ${richness.targets.minLeafNodes}.`);
  }

  if (totalNodes < richness.targets.minTotalNodes) {
    reasons.push(`Only ${totalNodes} total nodes were generated, but this source should have at least ${richness.targets.minTotalNodes}.`);
  }

  const childCounts = new Map<string, number>();
  for (const edge of edges) {
    childCounts.set(edge.source, (childCounts.get(edge.source) ?? 0) + 1);
  }

  const orphanSubNodes = nodes.filter((node) => node.type === 'sub' && (childCounts.get(node.id) ?? 0) === 0).length;
  if (orphanSubNodes > 0) {
    reasons.push(`${orphanSubNodes} sub-topics do not have any child leaf nodes.`);
  }

  if (sourceType === 'prompt') {
    const promptIntentRules = getIntentDimensionRules(promptScope.intent);
    const targetSubTopicsFloor = Math.max(
      richness.targets.minSubTopics,
      richness.targets.targetSubTopics - 1
    );
    const targetTotalNodesFloor = Math.max(
      richness.targets.minTotalNodes,
      richness.targets.targetTotalNodes - 1
    );
    const subTopicLeafCounts = nodes
      .filter((node) => node.type === 'sub')
      .map((node) => childCounts.get(node.id) ?? 0);

    const allSameLeafCount =
      subTopicLeafCounts.length > 2 &&
      subTopicLeafCounts.every((count) => count === subTopicLeafCounts[0]);
    const subTopicNodes = nodes.filter((node) => node.type === 'sub');
    const matchedDimensionFamilies = countMatchedDimensionFamilies(subTopicNodes, promptIntentRules);
    const explicitCategories = promptScope.scope === 'structured_brief' ? extractExplicitPromptCategories(text) : [];
    const matchedExplicitCategories = countMatchedExplicitCategories(nodes, explicitCategories);

    if (promptScope.scope === 'broad_knowledge') {
      if (subNodes < targetSubTopicsFloor) {
        reasons.push(
          `Broad knowledge prompts should usually cover about ${richness.targets.targetSubTopics} major dimensions, but only ${subNodes} sub-topics were generated.`
        );
      }

      if (totalNodes < targetTotalNodesFloor) {
        reasons.push(
          `Broad knowledge prompts should usually reach about ${richness.targets.targetTotalNodes} total nodes, but only ${totalNodes} were generated.`
        );
      }

      if (allSameLeafCount && subNodes <= richness.targets.targetSubTopics) {
        reasons.push('The map looks overly templated: every sub-topic has the same number of leaves for a broad prompt.');
      }

      if (matchedDimensionFamilies < Math.min(4, promptIntentRules.length)) {
        reasons.push(
          `The map does not cover enough distinct dimension families for this broad prompt type (matched ${matchedDimensionFamilies}/${promptIntentRules.length}).`
        );
      }
    }

    if (promptScope.scope === 'creative') {
      if (subNodes < targetSubTopicsFloor) {
        reasons.push(
          `Creative prompts should usually explore about ${richness.targets.targetSubTopics} creative dimensions, but only ${subNodes} sub-topics were generated.`
        );
      }

      if (allSameLeafCount && subNodes <= richness.targets.targetSubTopics) {
        reasons.push('The creative map looks too symmetrical and templated for an open-ended prompt.');
      }

      if (matchedDimensionFamilies < Math.min(4, promptIntentRules.length)) {
        reasons.push(
          `The creative map is missing several expected worldbuilding dimensions for this prompt type (matched ${matchedDimensionFamilies}/${promptIntentRules.length}).`
        );
      }
    }

    if (promptScope.scope === 'structured_brief') {
      if (explicitCategories.length >= 2) {
        const requiredCategoryMatches = Math.max(2, Math.ceil(explicitCategories.length * 0.75));
        if (matchedExplicitCategories < requiredCategoryMatches) {
          reasons.push(
            `The map does not preserve enough explicit categories from the user's brief (matched ${matchedExplicitCategories}/${explicitCategories.length}).`
          );
        }
      }
    }
  }

  return {
    ok: reasons.length === 0,
    reasons,
    counts: {
      totalNodes,
      coreNodes,
      subNodes,
      leafNodes,
    },
    richness,
  };
}

/** Premium color palette for branch coloring */
export const BRANCH_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#f97316',
  '#ec4899',
];

export function applyBranchColors(data: ReactFlowMapData, palette?: string[]) {
  if (!data.nodes.length || !data.edges.length) return;

  const colors = palette || BRANCH_COLORS;
  const childrenOf = new Map<string, string[]>();
  const edgeMap = new Map<string, MindMapEdge[]>();

  for (const edge of data.edges) {
    if (!childrenOf.has(edge.source)) childrenOf.set(edge.source, []);
    childrenOf.get(edge.source)?.push(edge.target);
    if (!edgeMap.has(edge.source)) edgeMap.set(edge.source, []);
    edgeMap.get(edge.source)?.push(edge);
  }

  const targetsSet = new Set(data.edges.map((edge) => edge.target));
  const rootNode = data.nodes.find((node) => !targetsSet.has(node.id));
  if (!rootNode) return;

  const depth1Ids = childrenOf.get(rootNode.id) || [];
  if (!depth1Ids.length) return;

  const nodeMap = new Map<string, MindMapNode>();
  for (const node of data.nodes) nodeMap.set(node.id, node);

  depth1Ids.forEach((depthId, index) => {
    const color = colors[index % colors.length];
    const queue = [depthId];

    while (queue.length > 0) {
      const currentId = queue.shift();
      if (!currentId) continue;

      const node = nodeMap.get(currentId);
      if (node) {
        node.data = node.data || {};
        node.data.branchColor = color;
      }

      const outEdges = edgeMap.get(currentId) || [];
      for (const edge of outEdges) {
        edge.style = { ...(edge.style || {}), stroke: color, strokeWidth: 2 };
        queue.push(edge.target);
      }
    }

    const rootEdges = edgeMap.get(rootNode.id) || [];
    for (const edge of rootEdges) {
      if (edge.target === depthId) {
        edge.style = { ...(edge.style || {}), stroke: color, strokeWidth: 2 };
      }
    }
  });
}

export function fixEdgeHandles(data: ReactFlowMapData) {
  const positionMap = new Map<string, { x: number; y: number }>();

  for (const node of data.nodes) {
    if (node.id && node.position) {
      positionMap.set(node.id, node.position);
    }
  }

  for (const edge of data.edges) {
    const sourcePosition = positionMap.get(edge.source);
    const targetPosition = positionMap.get(edge.target);
    if (!sourcePosition || !targetPosition) continue;

    if (targetPosition.x < sourcePosition.x) {
      edge.sourceHandle = 'source-left';
      edge.targetHandle = 'target-right';
    } else {
      edge.sourceHandle = 'source-right';
      edge.targetHandle = 'target-left';
    }
  }
}
