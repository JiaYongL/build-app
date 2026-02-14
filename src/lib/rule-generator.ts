import { LabeledSample, Rule, RuleSet } from '../types/index.js';
import { Ollama } from 'ollama';
import { groupByCategory } from './sample-parser.js';

export interface RuleGenerationOptions {
  /** Minimum number of samples needed to extract a rule */
  minSampleCount?: number;
  /** Ollama model to use */
  model?: string;
  /** Ollama base URL */
  baseUrl?: string;
}

/**
 * Generate rules from labeled samples using LLM
 */
export async function generateRules(
  samples: LabeledSample[],
  options: RuleGenerationOptions = {}
): Promise<RuleSet> {
  const {
    minSampleCount = 2,
    model = 'qwen3:4b',
    baseUrl = 'http://localhost:11434',
  } = options;

  // Group samples by category
  const groups = groupByCategory(samples);
  const ollama = new Ollama({ host: baseUrl });

  const rules: Rule[] = [];
  let ruleId = 1;

  // Generate rules for each category
  for (const [category, categorySamples] of groups.entries()) {
    if (categorySamples.length < minSampleCount) {
      console.log(`Skipping category "${category}" - only ${categorySamples.length} samples (minimum: ${minSampleCount})`);
      continue;
    }

    console.log(`\nGenerating rules for category: "${category}" (${categorySamples.length} samples)`);

    try {
      const categoryRules = await extractRulesForCategory(category, categorySamples, ollama, model);

      for (const rule of categoryRules) {
        rules.push({
          id: `rule-${String(ruleId++).padStart(3, '0')}`,
          ...rule,
          sampleCount: categorySamples.length,
        });
      }

      console.log(`  ✓ Generated ${categoryRules.length} rule(s)`);
    } catch (error) {
      console.error(`  ✗ Failed to generate rules for "${category}":`, error);
      // Continue with other categories
    }
  }

  return {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    sampleCount: samples.length,
    rules,
  };
}

/**
 * Extract rules for a specific category using LLM
 */
async function extractRulesForCategory(
  category: string,
  samples: LabeledSample[],
  ollama: Ollama,
  model: string
): Promise<Omit<Rule, 'id' | 'sampleCount'>[]> {
  // Extract common patterns from samples (keywords, error messages)
  const commonPatterns = extractCommonPatterns(samples);

  // Prepare a simpler prompt with just the patterns
  const prompt = `Extract analysis rules from these error patterns.

Category: ${category}
Total samples: ${samples.length}

Common patterns found:
${commonPatterns.map((p, i) => `${i + 1}. ${p}`).join('\n')}

Task: Create 1-3 detection rules.

Output JSON array:
[
  {
    "category": "${category}",
    "pattern": "regex or keyword",
    "summary": "brief description (5-10 words)",
    "errorCategory": "${category}"
  }
]

Output only JSON.`;

  try {
    const response = await ollama.chat({
      model,
      messages: [{ role: 'user', content: prompt }],
      format: 'json',
      stream: false,
      options: {
        num_ctx: 2048, // Reduce context size
        temperature: 0.3, // Lower temperature for more focused output
      },
    });

    const content = response.message?.content || '[]';
    const parsedRules = JSON.parse(content);

    if (!Array.isArray(parsedRules)) {
      throw new Error('Response is not an array');
    }

    return parsedRules.map((rule: any) => ({
      category: rule.category || category,
      pattern: rule.pattern,
      summary: rule.summary,
      errorCategory: rule.errorCategory || category,
      confidence: rule.confidence || 0.8,
    }));
  } catch (error) {
    console.error('  ! LLM error, using fallback');
    // Fallback: create basic rule from first sample
    const firstSample = samples[0].logEntry;
    const pattern = extractKeyPhrase(firstSample);
    return [{
      category,
      pattern,
      summary: `${category} - see pattern`,
      errorCategory: category,
      confidence: 0.6,
    }];
  }
}

/**
 * Extract common patterns/keywords from samples
 */
function extractCommonPatterns(samples: LabeledSample[]): string[] {
  const patterns = new Set<string>();

  for (const sample of samples.slice(0, 5)) {
    const log = sample.logEntry;

    // Extract key error phrases
    if (log.includes('EXCEPTION_')) {
      const match = log.match(/EXCEPTION_[A-Z_]+/);
      if (match) patterns.add(match[0]);
    }
    if (log.includes('Native memory allocation')) {
      patterns.add('Native memory allocation');
    }
    if (log.includes('Cannot load metal library')) {
      patterns.add('Cannot load metal library');
    }
    if (log.includes('NullPointerException')) {
      patterns.add('NullPointerException');
    }
    if (log.includes('IllegalStateException')) {
      patterns.add('IllegalStateException');
    }
  }

  return Array.from(patterns).slice(0, 5);
}

/**
 * Extract a key phrase from a log entry
 */
function extractKeyPhrase(log: string): string {
  // Try to extract a unique key phrase
  if (log.includes('EXCEPTION_')) {
    const match = log.match(/EXCEPTION_[A-Z_]+/);
    if (match) return match[0];
  }
  if (log.includes('Cannot load metal library')) {
    return 'Cannot load metal library';
  }
  if (log.includes('Native memory allocation')) {
    const match = log.match(/Native memory allocation \([^)]+\)/);
    if (match) return match[0];
  }

  // Fallback: first 50 chars
  return log.substring(0, 50).replace(/\s+/g, ' ');
}
