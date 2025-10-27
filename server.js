import express from 'express';
import multer from 'multer';
import pdf from 'pdf-parse';
import cors from 'cors';
import fetch from 'node-fetch';
import path from 'path';

// --- Configuration ---

// **IMPORTANT:** Using the key provided by the user.
const GEMINI_API_KEY = "AIzaSyAGc3KSvZUL02Qcer5hSo5-MNq8k1OXM6k";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${GEMINI_API_KEY}`;
const MAX_RETRIES = 5;
const INITIAL_BACKOFF_MS = 1000;

// Define the target skills for the AI evaluation
const TARGET_SKILLS = [
    "Python", "Node.js", "Express", "React", "TypeScript", "SQL",
    "NoSQL (MongoDB)", "Cloud (AWS/GCP/Azure)", "Machine Learning",
    "Containerization (Docker/Kubernetes)", "API Design (REST/GraphQL)"
];

// --- Express Setup ---
const app = express();
const port = 3000;

// Middleware setup
app.use(cors()); 
app.use(express.json());

// Serve static files from the 'public' directory
app.use(express.static('public')); 

// Set up Multer for file storage in memory
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// --- LLM API Call Helper with Exponential Backoff ---

/**
 * Calls the Gemini API with structured request and exponential backoff.
 */
async function callGeminiApi(payload) {
    for (let i = 0; i < MAX_RETRIES; i++) {
        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                return await response.json();
            } else if (response.status === 429 || response.status >= 500) {
                console.warn(`API request failed with status ${response.status}. Retrying in ${INITIAL_BACKOFF_MS * Math.pow(2, i)}ms...`);
                await new Promise(resolve => setTimeout(resolve, INITIAL_BACKOFF_MS * Math.pow(2, i)));
                continue; // Retry loop
            } else {
                throw new Error(`API failed: ${response.statusText}`);
            }

        } catch (error) {
            console.error('Fetch error:', error.message);
            if (i === MAX_RETRIES - 1) {
                throw new Error("Failed to connect to the Gemini API after multiple retries.");
            }
            await new Promise(resolve => setTimeout(resolve, INITIAL_BACKOFF_MS * Math.pow(2, i)));
        }
    }
}


// --- API Endpoint for Resume Analysis ---

app.post('/analyze-resume', upload.single('resume'), async (req, res) => {
    if (!req.file || req.file.mimetype !== 'application/pdf') {
        return res.status(400).json({ error: 'Please upload a valid PDF file.' });
    }

    try {
        const dataBuffer = req.file.buffer;
        const data = await pdf(dataBuffer);
        const resumeText = data.text;
        
        if (resumeText.length < 50) {
            return res.status(400).json({ error: 'Could not extract enough readable text from the PDF. Please check the file quality.' });
        }

        console.log('Successfully extracted resume text. Calling Gemini API...');

        // System instruction guides the AI's role
        const systemInstruction = `You are a professional Resume Analyzer. Your task is to evaluate a candidate's resume text against a set of target technical skills. Provide a score, a list of missing keywords, and a summary. Be fair, objective, and focus on verifiable skills mentioned in the resume. The target skills for this job are: ${TARGET_SKILLS.join(", ")}.`;
        
        const userQuery = `Analyze the following resume text based on the target skills provided in the system instruction:\n\n--- RESUME TEXT ---\n${resumeText}`;

        // Payload defines the structured JSON response we want back
        const payload = {
            contents: [{ parts: [{ text: userQuery }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "OBJECT",
                    properties: {
                        skillCoveragePercentage: {
                            type: "NUMBER",
                            description: "The percentage score of how well the resume matches the target skills, from 0 to 100."
                        },
                        missingKeywords: {
                            type: "ARRAY",
                            description: "A list of 3-5 high-priority technical skills from the target list that were missing or inadequately covered.",
                            items: { type: "STRING" }
                        },
                        summary: {
                            type: "STRING",
                            description: "A concise, single-paragraph AI-generated summary evaluating the candidate's strengths and weaknesses against the target skills. E.g., 'This candidate is strong in backend and moderate in AI/ML.'"
                        }
                    },
                    required: ["skillCoveragePercentage", "missingKeywords", "summary"]
                }
            }
        };

        const apiResult = await callGeminiApi(payload);
        const jsonText = apiResult.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!jsonText) {
             return res.status(500).json({ error: 'AI analysis failed to return structured data.' });
        }

        const analysisResult = JSON.parse(jsonText);

        res.json({
            success: true,
            analysis: analysisResult
        });

    } catch (error) {
        console.error('Server error during analysis:', error);
        res.status(500).json({ error: `An unexpected error occurred: ${error.message}` });
    }
});

// Serve index.html when accessing the root
app.get('/', (req, res) => {
    // __dirname is not available in Node.js module environment, so we use path.resolve
    const __dirname = path.resolve();
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


// --- Server Start ---
app.listen(port, () => {
    console.log(`AI Resume Analyzer backend running at http://localhost:${port}`);
});
