import { NextRequest, NextResponse } from 'next/server';
import { getDemoResponse } from '@/lib/gemini-engine';
import { generateInsightsWithSelectedModel } from '@/lib/selected-map-engine';
import { applyModelCreditSurcharge, calculateWebCost, checkAndDeductCredits } from '@/lib/credits';
import { createServerSupabase } from '@/lib/supabase-server';
import { checkRateLimit } from '@/lib/rate-limit';
import { parseGeminiMapModelPreference } from '@/lib/gemini-models';
import { canUseGeminiModelPreference } from '@/lib/experimental-access';
import type { OutputLanguage } from '@/lib/output-language';

const MAX_WEB_TEXT_CHARS = 45_000;
const MIN_WEB_TEXT_CHARS = 300;

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rateLimit = checkRateLimit({
      key: `generate-web:${user.id}`,
      limit: 12,
      windowMs: 10 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many web page requests. Please wait a moment and try again.' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const url = typeof body?.url === 'string' ? body.url.trim() : '';
    const outputLanguage: OutputLanguage = ['auto', 'en', 'pt', 'es', 'fr', 'de'].includes(body?.outputLanguage)
      ? body.outputLanguage
      : 'auto';
    const modelPreference = parseGeminiMapModelPreference(body?.modelPreference);

    if (!canUseGeminiModelPreference(user.email, modelPreference)) {
      return NextResponse.json({ error: 'This Gemini model is not available for your account.' }, { status: 403 });
    }

    const safeUrl = parseSafeHttpUrl(url);
    if (!safeUrl) {
      return NextResponse.json({ error: 'Please paste a valid public web page URL.' }, { status: 400 });
    }

    if (isYouTubeUrl(safeUrl)) {
      return NextResponse.json({ error: 'Use the YouTube flow for YouTube links.' }, { status: 400 });
    }

    const page = await fetchReadableWebPage(safeUrl);
    if (!page.text || page.text.length < MIN_WEB_TEXT_CHARS) {
      return NextResponse.json(
        { error: 'We could not extract enough readable text from this page. It may require login, block bots, or render content with JavaScript.' },
        { status: 422 }
      );
    }

    const wordCount = page.text.split(/\s+/).filter(Boolean).length;
    const creditsRequired = applyModelCreditSurcharge(calculateWebCost(wordCount), modelPreference);
    const creditResult = await checkAndDeductCredits(user.id, creditsRequired, 'generate_from_web', {
      url: safeUrl.toString(),
      wordCount,
      modelPreference,
    });
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }

    const title = page.title || safeUrl.hostname.replace(/^www\./, '');
    const sourceText = page.description
      ? `Page: ${title}\nURL: ${safeUrl.toString()}\nDescription: ${page.description}\n\n${page.text}`
      : `Page: ${title}\nURL: ${safeUrl.toString()}\n\n${page.text}`;

    const insights = await generateInsightsWithSelectedModel(sourceText, title, {
      outputLanguage,
      modelPreference,
      telemetry: {
        userId: user.id,
        sourceType: 'web',
        route: '/api/generate/web',
        metadata: {
          url: safeUrl.toString(),
          wordCount,
          textLength: page.text.length,
        },
      },
    });

    if (!insights) {
      return NextResponse.json(getDemoResponse(title, sourceText));
    }

    return NextResponse.json({
      title: insights.title || title,
      duration: '00:00',
      transcript: sourceText,
      summary: insights.summary,
      detailedInsights: insights.detailedInsights,
      actionItems: insights.actionItems,
      actionItemsData: insights.actionItemsData,
      reactFlowData: insights.reactFlowData,
    });
  } catch (error) {
    console.error('generate/web error:', error);
    return NextResponse.json({ error: 'Web page processing failed' }, { status: 500 });
  }
}

function parseSafeHttpUrl(value: string) {
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (isBlockedHost(parsed.hostname)) return null;
    parsed.hash = '';
    return parsed;
  } catch {
    return null;
  }
}

function isBlockedHost(hostname: string) {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const [first, second] = host.split('.').map(Number);
    return (
      first === 10 ||
      first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168)
    );
  }

  return false;
}

function isYouTubeUrl(url: URL) {
  return /(^|\.)youtube\.com$/i.test(url.hostname) || /^youtu\.be$/i.test(url.hostname);
}

async function fetchReadableWebPage(url: URL) {
  let currentUrl = url;
  let response: Response | null = null;

  for (let redirectCount = 0; redirectCount <= 3; redirectCount++) {
    response = await fetch(currentUrl, {
      headers: {
        accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        'user-agent': 'NexusMapBot/1.0 (+https://nexusmap.app)',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(12_000),
    });

    if (![301, 302, 303, 307, 308].includes(response.status)) {
      break;
    }

    const location = response.headers.get('location');
    if (!location) break;

    const nextUrl = parseSafeHttpUrl(new URL(location, currentUrl).toString());
    if (!nextUrl) {
      throw new Error('Blocked unsafe web redirect');
    }
    currentUrl = nextUrl;
  }

  if (!response) {
    throw new Error('Web fetch failed before receiving a response');
  }

  if (!response.ok) {
    throw new Error(`Web fetch failed with HTTP ${response.status}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
    throw new Error(`Unsupported web content type: ${contentType}`);
  }

  const html = await response.text();
  return extractReadableText(html);
}

function extractReadableText(html: string) {
  const title = decodeHtmlEntity(stripTags(firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i))).slice(0, 140);
  const description = decodeHtmlEntity(
    stripTags(
      firstMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i) ||
      firstMatch(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i)
    )
  ).slice(0, 240);

  const text = decodeHtmlEntity(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<(nav|footer|header|aside|form|button|iframe)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(h[1-6]|p|li|blockquote|article|section|main|div|br)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+\n/g, '\n')
      .replace(/\n\s+/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );

  return {
    title,
    description,
    text: text.slice(0, MAX_WEB_TEXT_CHARS),
  };
}

function firstMatch(value: string, pattern: RegExp) {
  return value.match(pattern)?.[1]?.trim() ?? '';
}

function stripTags(value: string) {
  return value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function decodeHtmlEntity(value: string) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}
