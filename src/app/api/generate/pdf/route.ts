import { NextRequest, NextResponse } from 'next/server';
import { getDemoResponse } from '@/lib/gemini-engine';
import { generateInsightsWithSelectedModel } from '@/lib/selected-map-engine';
import { applyModelCreditSurcharge, checkAndDeductCredits, calculatePdfCost } from '@/lib/credits';
import { createServerSupabase } from '@/lib/supabase-server';
import { checkRateLimit } from '@/lib/rate-limit';
import { parseGeminiMapModelPreference } from '@/lib/gemini-models';
import { canUseGeminiModelPreference } from '@/lib/experimental-access';
import type { OutputLanguage } from '@/lib/output-language';

const MAX_PDF_BYTES = 20 * 1024 * 1024;

/**
 * POST /api/generate/pdf
 *
 * Accepts multipart/form-data with:
 *   - file: The PDF file
 * 1. Extracts text from the PDF via pdf-parse
 * 2. Sends extracted text to Gemini to generate mind map
 * 3. Returns structured JSON (title, summary, actionItems, reactFlowData)
 */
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
      key: `generate-pdf:${user.id}`,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many PDF requests. Please wait a moment and try again.' }, { status: 429 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const rawOutputLanguage = formData.get('outputLanguage');
    const outputLanguage: OutputLanguage =
      typeof rawOutputLanguage === 'string' && ['auto', 'en', 'pt', 'es', 'fr', 'de'].includes(rawOutputLanguage)
        ? rawOutputLanguage as OutputLanguage
        : 'auto';
    const modelPreference = parseGeminiMapModelPreference(formData.get('modelPreference'));

    if (!canUseGeminiModelPreference(user.email, modelPreference)) {
      return NextResponse.json({ error: 'This Gemini model is not available for your account.' }, { status: 403 });
    }

    if (!file) {
      return NextResponse.json({ error: 'Missing file' }, { status: 400 });
    }

    if (file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'File must be a PDF' }, { status: 400 });
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: 'PDF file is too large. Maximum size is 20 MB.' }, { status: 413 });
    }

    // --- Extract text from PDF ---
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let extractedText: string;
    let pdfPageCount = 0;
    try {
      // Import the internal parser directly to skip the test/debug code in index.js
      // that tries to read './test/data/05-versions-space.pdf'
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const pdfParse = require('pdf-parse/lib/pdf-parse.js');
      const data = await pdfParse(buffer);
      extractedText = (data.text || '').trim();
      pdfPageCount = data.numpages || 0;
    } catch (parseErr) {
      console.error('PDF parse error:', parseErr);
      return NextResponse.json(
        { error: 'Failed to read PDF. The file may be corrupted, password-protected, or contain only images.' },
        { status: 422 }
      );
    }

    if (!extractedText) {
      return NextResponse.json(
        { error: 'No text could be extracted from this PDF. It may contain only images or scanned pages.' },
        { status: 422 }
      );
    }

    // --- Dynamic credit cost based on page/word count ---
    const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
    const creditsRequired = applyModelCreditSurcharge(calculatePdfCost(pdfPageCount, wordCount), modelPreference);

    // --- Credit check & deduction ---
    const creditResult = await checkAndDeductCredits(user.id, creditsRequired, 'generate_from_pdf', {
      pageCount: pdfPageCount,
      wordCount,
      modelPreference,
    });
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }

    // --- Generate mind map with the selected AI profile ---
    const title = file.name.replace(/\.pdf$/i, '') || 'PDF Document';

    const insights = await generateInsightsWithSelectedModel(extractedText, title, {
      outputLanguage,
      modelPreference,
      telemetry: {
        userId: user.id,
        sourceType: 'pdf',
        route: '/api/generate/pdf',
        metadata: {
          pageCount: pdfPageCount,
          wordCount,
          fileSize: file.size,
        },
      },
    });

    if (!insights) {
      return NextResponse.json(getDemoResponse(title, extractedText));
    }
    return NextResponse.json({
      title: insights.title,
      duration: '00:00',
      pageCount: pdfPageCount,
      transcript: extractedText,
      summary: insights.summary,
      detailedInsights: insights.detailedInsights,
      actionItems: insights.actionItems,
      actionItemsData: insights.actionItemsData,
      reactFlowData: insights.reactFlowData,
    });
  } catch (error) {
    console.error('generate/pdf error:', error);
    return NextResponse.json({ error: 'PDF processing failed' }, { status: 500 });
  }
}
