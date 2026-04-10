import { NextRequest, NextResponse } from 'next/server';
import { generateInsightsWithGemini, getDemoResponse } from '@/lib/gemini-engine';
import { checkAndDeductCredits, calculatePdfCost } from '@/lib/credits';

/**
 * POST /api/generate/pdf
 *
 * Accepts multipart/form-data with:
 *   - file: The PDF file
 *   - userId: The user's ID
 *
 * 1. Extracts text from the PDF via pdf-parse
 * 2. Sends extracted text to Gemini to generate mind map
 * 3. Returns structured JSON (title, summary, actionItems, reactFlowData)
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const userId = formData.get('userId') as string | null;

    if (!file || !userId) {
      return NextResponse.json({ error: 'Missing file or userId' }, { status: 400 });
    }

    if (file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'File must be a PDF' }, { status: 400 });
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
    const creditsRequired = calculatePdfCost(pdfPageCount, wordCount);

    // --- Credit check & deduction ---
    const creditResult = await checkAndDeductCredits(userId, creditsRequired);
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }

    // --- Generate mind map with Gemini ---
    const geminiKey = process.env.GEMINI_API_KEY;
    const title = file.name.replace(/\.pdf$/i, '') || 'PDF Document';

    if (!geminiKey) {
      return NextResponse.json(getDemoResponse(title, extractedText));
    }

    const insights = await generateInsightsWithGemini(extractedText, title, geminiKey);
    return NextResponse.json({
      title: insights.title,
      duration: '00:00',
      transcript: extractedText,
      summary: insights.summary,
      actionItems: insights.actionItems,
      reactFlowData: insights.reactFlowData,
    });
  } catch (error) {
    console.error('generate/pdf error:', error);
    return NextResponse.json({ error: 'PDF processing failed' }, { status: 500 });
  }
}
