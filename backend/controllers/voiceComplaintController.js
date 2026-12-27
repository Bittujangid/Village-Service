const { GoogleGenerativeAI } = require('@google/generative-ai');

// Validation constants (kept aligned with GrievanceForm.jsx)
const MAX_TRANSCRIPT_LENGTH = 1000;
const ALLOWED_WARDS = ['1', '2', '3', '4', '5', '6', '7'];
const ALLOWED_CATEGORIES = [
  'पानी / हैंडपंप',
  'बिजली / स्ट्रीट लाइट',
  'सड़क / नाली',
  'सफाई व्यवस्था',
  'अन्य',
];
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1000;
const GEMINI_MODEL = 'gemini-2.5-flash';

// Build the strict extraction prompt matching the exact frontend ward & category values
const buildVoiceExtractionPrompt = (transcript, language) => {
  const outputLang = language === 'en' ? 'English' : 'Hindi (Devanagari script)';

  return [
    'You are an assistant for Gram Panchayat Sahari (Rajasthan) civic grievance portal.',
    'Extract structured complaint fields from the citizen voice transcript below.',
    'The speaker may use Hindi, Hinglish (Hindi in Latin letters), or English.',
    '',
    'Return ONLY a single valid JSON object with EXACTLY these 4 string keys (no extra text, no markdown):',
    '{',
    '  "name": "",',
    '  "ward": "",',
    '  "category": "",',
    '  "description": ""',
    '}',
    '',
    'Strict field rules:',
    '- "name": Citizen full name ONLY if explicitly spoken (e.g. "mera naam Ramesh hai"). Otherwise "".',
    `- "ward": ONLY one of ${JSON.stringify(ALLOWED_WARDS)} if a ward number 1 to 7 is spoken (including Hindi words like एक=1, दो=2, तीन=3, चार=4, पांच/पाँच=5, छह=6, सात=7). Otherwise "".`,
    `- "category": ONLY an exact match from ${JSON.stringify(ALLOWED_CATEGORIES)} based on the issue:`,
    '  • Water / handpump / tap / tank / pipeline / पानी / हैंडपंप / नल -> "पानी / हैंडपंप"',
    '  • Electricity / power / pole / wire / streetlight / बिजली / लाइट / खंभा -> "बिजली / स्ट्रीट लाइट"',
    '  • Road / pothole / drain / nali / waterlogging / सड़क / रास्ता / गड्ढा / नाली -> "सड़क / नाली"',
    '  • Garbage / waste / cleanliness / sweeping / सफाई / कचरा / गंदगी -> "सफाई व्यवस्था"',
    '  • Any other clear civic issue -> "अन्य"',
    '  • If no issue/category is identifiable -> ""',
    `- "description": A clean, polite, concise 1-3 sentence complaint summary in ${outputLang} based ONLY on what the citizen described. Do not invent facts or ward numbers. If the transcript contains no actual complaint, return "".`,
    '',
    `Citizen transcript: """${transcript}"""`,
  ].join('\n');
};

// Strip optional markdown code fences (```json ... ```) before parsing JSON
const extractJsonString = (rawText) => {
  if (!rawText || typeof rawText !== 'string') {
    return '';
  }

  let cleaned = rawText.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // If the model wrapped JSON with stray text, grab the outermost {...} block
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  return cleaned;
};

// Sanitize AI output strictly against allowed values so bad model output never corrupts the form
const sanitizeParsedFields = (rawObject) => {
  const safeObj = rawObject && typeof rawObject === 'object' ? rawObject : {};

  // Name: trim and cap length
  const name =
    typeof safeObj.name === 'string'
      ? safeObj.name.trim().slice(0, MAX_NAME_LENGTH)
      : '';

  // Ward: accept only "1" through "7"
  let ward = '';
  if (safeObj.ward !== undefined && safeObj.ward !== null) {
    const normalizedWard = String(safeObj.ward).replace(/\D/g, '');
    if (ALLOWED_WARDS.includes(normalizedWard)) {
      ward = normalizedWard;
    }
  }

  // Category: accept only exact matches from GrievanceForm.jsx
  const rawCategory = typeof safeObj.category === 'string' ? safeObj.category.trim() : '';
  const category = ALLOWED_CATEGORIES.includes(rawCategory) ? rawCategory : '';

  // Description: trim and cap length
  const description =
    typeof safeObj.description === 'string'
      ? safeObj.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
      : '';

  return { name, ward, category, description };
};

/**
 * @desc    Parse spoken Hindi/Hinglish complaint transcript into structured form fields
 * @route   POST /api/complaints/parse-voice
 * @access  Public (protected by aiLimiter)
 */
const parseVoiceComplaint = async (req, res) => {
  try {
    const { transcript, language = 'hi' } = req.body || {};

    // 1. Validate transcript input
    if (typeof transcript !== 'string' || !transcript.trim()) {
      return res.status(400).json({
        success: false,
        message:
          'आवाज़ का टेक्स्ट खाली है। कृपया स्पष्ट बोलकर पुनः प्रयास करें। / Speech transcript is empty. Please speak clearly and try again.',
      });
    }

    const cleanTranscript = transcript.trim();
    if (cleanTranscript.length > MAX_TRANSCRIPT_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `बोला गया विवरण अधिकतम ${MAX_TRANSCRIPT_LENGTH} अक्षरों तक ही होना चाहिए। / Spoken text must not exceed ${MAX_TRANSCRIPT_LENGTH} characters.`,
      });
    }

    // 2. Ensure Gemini API key is configured (reuses existing backend GEMINI_API_KEY)
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        message:
          'AI वॉयस सेवा अभी उपलब्ध नहीं है। कृपया फॉर्म मैन्युअल रूप से भरें। / AI voice service is currently unavailable. Please fill the form manually.',
      });
    }

    // 3. Call Gemini with low temperature and JSON response format
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: GEMINI_MODEL,
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    });

    const prompt = buildVoiceExtractionPrompt(cleanTranscript, language);
    const result = await model.generateContent(prompt);
    const rawResponseText = result?.response?.text?.() || '';

    // 4. Safely parse AI JSON output
    const jsonString = extractJsonString(rawResponseText);
    let parsedJson;
    try {
      parsedJson = JSON.parse(jsonString);
    } catch (parseError) {
      console.warn('[parseVoiceComplaint] Invalid JSON from Gemini:', parseError.message);
      return res.status(500).json({
        success: false,
        message:
          'आवाज़ को समझने में समस्या आई। कृपया पुनः प्रयास करें या फॉर्म मैन्युअल भरें। / Could not understand the voice input. Please retry or fill the form manually.',
      });
    }

    // 5. Sanitize fields strictly against allowed wards & categories
    const data = sanitizeParsedFields(parsedJson);
    const hasAnyField = Boolean(data.name || data.ward || data.category || data.description);

    if (!hasAnyField) {
      return res.status(400).json({
        success: false,
        message:
          'शिकायत की जानकारी स्पष्ट नहीं मिली। कृपया नाम, वार्ड और समस्या बताकर पुनः प्रयास करें। / Could not extract complaint details. Please mention your name, ward, and issue.',
      });
    }

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('[parseVoiceComplaint] Error:', error.message);
    return res.status(500).json({
      success: false,
      message:
        'वॉयस ऑटो-फिल सेवा में तकनीकी समस्या आई। कृपया पुनः प्रयास करें या मैन्युअल भरें। / Voice auto-fill encountered an error. Please retry or fill manually.',
    });
  }
};

module.exports = {
  parseVoiceComplaint,
};
