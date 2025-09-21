import { projectId, vertexLocation, vertexModel } from './config';
import { ensureGoogleCredentials } from '@/lib/googleCredentials';
import type { Analysis, AnalysisReport, AnalysisReportSection, Risk } from '@/types/analysis';
import { SchemaType, VertexAI } from '@google-cloud/vertexai';

interface AiGeneratedAnalysis {
  investmentScore?: number;
  dealNote?: string;
  report?: AnalysisReport;
  risks?: Risk[];
  competitors?: Analysis['competitors'];
  marketMetrics?: {
    growthRate?: number;
    marketPosition?: number;
    tam?: number;
    sam?: number;
    som?: number;
  };
  teamMetrics?: {
    teamStrength?: number;
  };
  groundingMetadata?: unknown; // Grounding information from web search
}

ensureGoogleCredentials();

const vertexClient = new VertexAI({
  project: projectId,
  location: vertexLocation,
});

// Use preview client for grounding features
const generativeModel = vertexClient.preview.getGenerativeModel({
  model: vertexModel,
  generationConfig: {
    temperature: 0.3,
    topK: 32,
    topP: 0.95,
    maxOutputTokens: 4096,
    responseMimeType: 'application/json',
    responseSchema: {
      type: SchemaType.OBJECT,
      properties: {
        investmentScore: { type: SchemaType.NUMBER },
        dealNote: { type: SchemaType.STRING },
        report: {
          type: SchemaType.OBJECT,
          required: ['headline', 'narrative', 'sections'],
          properties: {
            headline: { type: SchemaType.STRING },
            narrative: { type: SchemaType.STRING },
            sections: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                required: ['id', 'title', 'summary', 'insights'],
                properties: {
                  id: { type: SchemaType.STRING },
                  title: { type: SchemaType.STRING },
                  summary: { type: SchemaType.STRING },
                  insights: {
                    type: SchemaType.ARRAY,
                    items: { type: SchemaType.STRING },
                  },
                },
              },
            },
          },
        },
        risks: {
          type: SchemaType.ARRAY,
          items: {
            type: SchemaType.OBJECT,
            required: ['title', 'category', 'severity', 'impact', 'probability', 'mitigation'],
            properties: {
              id: { type: SchemaType.STRING },
              title: { type: SchemaType.STRING },
              category: {
                type: SchemaType.STRING,
                enum: ['financial', 'market', 'team', 'product'],
              },
              severity: {
                type: SchemaType.STRING,
                enum: ['critical', 'high', 'medium', 'low'],
              },
              impact: { type: SchemaType.NUMBER },
              probability: { type: SchemaType.NUMBER },
              mitigation: { type: SchemaType.STRING },
            },
          },
        },
        marketMetrics: {
          type: SchemaType.OBJECT,
          properties: {
            growthRate: { type: SchemaType.NUMBER },
            marketPosition: { type: SchemaType.NUMBER },
            tam: { type: SchemaType.NUMBER },
            sam: { type: SchemaType.NUMBER },
            som: { type: SchemaType.NUMBER },
          },
        },
        teamMetrics: {
          type: SchemaType.OBJECT,
          properties: {
            teamStrength: { type: SchemaType.NUMBER },
          },
        },
        competitors: {
          type: SchemaType.ARRAY,
          items: {
            type: SchemaType.OBJECT,
            required: ['name'],
            properties: {
              id: { type: SchemaType.STRING },
              name: { type: SchemaType.STRING },
              description: { type: SchemaType.STRING },
              fundingStage: { type: SchemaType.STRING },
              fundingAmount: { type: SchemaType.STRING },
              competitiveAdvantages: {
                type: SchemaType.ARRAY,
                items: { type: SchemaType.STRING },
              },
              weaknesses: {
                type: SchemaType.ARRAY,
                items: { type: SchemaType.STRING },
              },
              metrics: {
                type: SchemaType.OBJECT,
                properties: {
                  marketSize: { type: SchemaType.NUMBER },
                  growthRate: { type: SchemaType.NUMBER },
                  teamStrength: { type: SchemaType.NUMBER },
                  productMaturity: { type: SchemaType.NUMBER },
                  funding: { type: SchemaType.NUMBER },
                  traction: { type: SchemaType.NUMBER },
                },
              },
            },
          },
        },
      },
    },
  },
});

const summarizeRisks = (risks: Risk[]) =>
  risks
    .map(
      (risk) =>
        `• ${risk.title} (category: ${risk.category}, severity: ${risk.severity}, impact: ${risk.impact}/10, probability: ${risk.probability}/10) Mitigation: ${risk.mitigation}`,
    )
    .join('\n');

const summarizeReport = (report?: AnalysisReport) => {
  if (!report) return 'No previous investment report was recorded.';
  const sectionSummaries = report.sections
    .map((section) => `- ${section.title}: ${section.summary}`)
    .join('\n');
  return `Previous headline: ${report.headline}\nNarrative: ${report.narrative}\nSections:\n${sectionSummaries}`;
};

const buildPrompt = (analysis: Analysis, manualContext?: string, runContext?: string) =>
  `You are PitchLens, an AI investment analyst. Analyze ${analysis.companyName} and output JSON matching the schema exactly.

Company: ${analysis.companyName}
Investment Score: ${analysis.investmentScore}/100
Market TAM: $${analysis.marketData.tam.toLocaleString()}
Growth Rate: ${analysis.marketData.growthRate}%
Team Strength: ${analysis.teamData.teamStrength}/10

Context: ${manualContext || 'None'}
Instructions: ${runContext || 'Standard analysis'}

Requirements:
1. Search for ${analysis.companyName} competitors and market intelligence
2. Update investment score (0-100) based on current market data
3. Generate analysis report with headline, narrative, and 3-5 sections
4. Identify 3-5 competitors with descriptions, funding info, advantages/weaknesses
5. Score competitor metrics (0-10): marketSize, growthRate, teamStrength, productMaturity, funding, traction
6. Update risks with impact/probability (0-10)
7. Provide deal note with next steps
8. Calculate realistic market sizing: TAM (total addressable market), SAM (serviceable available market), SOM (serviceable obtainable market) in USD

Output valid JSON only.`;

const parseReportSections = (sections: AnalysisReportSection[]): AnalysisReportSection[] =>
  sections.map((section, index) => ({
    id: section.id || `generated-${index + 1}`,
    title: section.title,
    summary: section.summary,
    insights: section.insights ?? [],
  }));

const parseRisks = (risks: Risk[] | undefined): Risk[] | undefined =>
  risks?.map((risk, index) => ({
    id: risk.id || `risk-${index + 1}`,
    title: risk.title,
    category: risk.category,
    severity: risk.severity,
    impact: Number.isFinite(risk.impact) ? risk.impact : 5,
    probability: Number.isFinite(risk.probability) ? risk.probability : 5,
    mitigation: risk.mitigation,
  }));

const parseCompetitors = (
  competitors: Analysis['competitors'] | undefined,
): Analysis['competitors'] | undefined =>
  competitors?.map((competitor, index) => ({
    id: competitor.id || `competitor-${index + 1}`,
    name: competitor.name,
    description: competitor.description,
    fundingStage: competitor.fundingStage,
    fundingAmount: competitor.fundingAmount,
    keyDifferentiators: competitor.keyDifferentiators ?? [],
    competitiveAdvantages: competitor.competitiveAdvantages ?? [],
    weaknesses: competitor.weaknesses ?? [],
    recentDevelopments: competitor.recentDevelopments,
    metrics: competitor.metrics
      ? {
          marketSize: Number.isFinite(competitor.metrics.marketSize)
            ? competitor.metrics.marketSize
            : 5,
          growthRate: Number.isFinite(competitor.metrics.growthRate)
            ? competitor.metrics.growthRate
            : 5,
          teamStrength: Number.isFinite(competitor.metrics.teamStrength)
            ? competitor.metrics.teamStrength
            : 5,
          productMaturity: Number.isFinite(competitor.metrics.productMaturity)
            ? competitor.metrics.productMaturity
            : 5,
          funding: Number.isFinite(competitor.metrics.funding) ? competitor.metrics.funding : 5,
          traction: Number.isFinite(competitor.metrics.traction) ? competitor.metrics.traction : 5,
        }
      : {
          marketSize: 5,
          growthRate: 5,
          teamStrength: 5,
          productMaturity: 5,
          funding: 5,
          traction: 5,
        },
  }));

export async function generateVertexAnalysis(
  analysis: Analysis,
  options: {
    manualContext?: string;
    runContext?: string;
    enableWebSearch?: boolean;
  } = {},
): Promise<AiGeneratedAnalysis | null> {
  try {
    const prompt = buildPrompt(analysis, options.manualContext, options.runContext);

    // Configure the request object
    const requestConfig: {
      contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      tools?: Array<Record<string, unknown>>;
    } = {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
    };

    // Add Google Search grounding tool if enabled
    if (options.enableWebSearch !== false) {
      // Default to enabled unless explicitly disabled
      requestConfig.tools = [
        {
          googleSearch: {},
        },
      ];
    }

    const response = await generativeModel.generateContent(requestConfig);

    const candidate = response.response?.candidates?.[0];
    const text = candidate?.content?.parts?.find((part: { text?: string }) => 'text' in part)?.text;

    if (!text) {
      console.warn('Vertex AI response did not include text content');
      return null;
    }

    let parsed: AiGeneratedAnalysis;
    try {
      // Clean the response text - remove any non-JSON content
      let cleanText = text.trim();

      // If response starts with non-JSON content, try to extract JSON
      if (!cleanText.startsWith('{')) {
        const jsonStart = cleanText.indexOf('{');
        const jsonEnd = cleanText.lastIndexOf('}');
        if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
          cleanText = cleanText.substring(jsonStart, jsonEnd + 1);
        }
      }

      parsed = JSON.parse(cleanText) as AiGeneratedAnalysis;
    } catch (parseError) {
      console.warn('Vertex AI response was not valid JSON', {
        error: parseError instanceof Error ? parseError.message : parseError,
        preview: `${text.slice(0, 240)}${text.length > 240 ? '…' : ''}`,
        fullResponse: text.length < 500 ? text : undefined,
      });
      return null;
    }

    if (parsed.report) {
      parsed.report = {
        headline: parsed.report.headline,
        narrative: parsed.report.narrative,
        sections: parseReportSections(parsed.report.sections ?? []),
      };
    }

    parsed.risks = parseRisks(parsed.risks);
    parsed.competitors = parseCompetitors(parsed.competitors);

    // Capture grounding metadata if available
    const groundingMetadata = candidate?.groundingMetadata;
    if (groundingMetadata) {
      parsed.groundingMetadata = groundingMetadata;
      console.log(
        'Web search grounding metadata captured:',
        JSON.stringify(groundingMetadata, null, 2),
      );
    }

    return parsed;
  } catch (error) {
    console.error('Failed to generate analysis with Vertex AI', error);
    return null;
  }
}
