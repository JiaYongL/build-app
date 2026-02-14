import { RuleSet, Rule } from '../types/index.js';
import { Ollama } from 'ollama';

export interface AnalysisResult {
  /** Original log line */
  logEntry: string;
  /** Short summary of the issue */
  summary: string;
  /** Error category */
  errorCategory: string;
  /** Confidence score (0-1) */
  confidence: number;
  /** Whether this was matched by rules or LLM */
  matchedBy: 'rule' | 'llm';
}

export interface AnalysisOptions {
  /** Ollama model to use */
  model?: string;
  /** Ollama base URL */
  baseUrl?: string;
}

/**
 * Analyze a single log entry using rules and LLM
 */
export async function analyzeLog(
  logEntry: string,
  ruleSet: RuleSet,
  options: AnalysisOptions = {}
): Promise<AnalysisResult> {
  const { model = 'qwen2.5:7b', baseUrl = 'http://localhost:11434' } = options;

  // First, try to match against rules
  const ruleMatch = findRuleMatch(logEntry, ruleSet.rules);
  if (ruleMatch) {
    return {
      logEntry,
      summary: ruleMatch.summary,
      errorCategory: ruleMatch.errorCategory,
      confidence: ruleMatch.confidence || 0.8,
      matchedBy: 'rule',
    };
  }

  // Fall back to LLM analysis
  return await analyzeWithLLM(logEntry, ruleSet, model, baseUrl);
}

/**
 * Analyze multiple log entries
 */
export async function analyzeBatch(
  logEntries: string[],
  ruleSet: RuleSet,
  options: AnalysisOptions = {},
  onProgress?: (current: number, total: number) => void
): Promise<AnalysisResult[]> {
  const results: AnalysisResult[] = [];

  for (let i = 0; i < logEntries.length; i++) {
    const result = await analyzeLog(logEntries[i], ruleSet, options);
    results.push(result);

    if (onProgress) {
      onProgress(i + 1, logEntries.length);
    }
  }

  return results;
}

/**
 * Find matching rule for log entry
 */
function findRuleMatch(logEntry: string, rules: Rule[]): Rule | null {
  for (const rule of rules) {
    if (matchesRule(logEntry, rule)) {
      return rule;
    }
  }
  return null;
}

/**
 * Check if log entry matches a rule
 */
function matchesRule(logEntry: string, rule: Rule): boolean {
  try {
    // Try as regex
    const regex = new RegExp(rule.pattern, 'i');
    return regex.test(logEntry);
  } catch {
    // Not a valid regex, treat as keyword match
    return logEntry.toLowerCase().includes(rule.pattern.toLowerCase());
  }
}

/**
 * Analyze log using LLM with rules as context
 */
async function analyzeWithLLM(
  logEntry: string,
  ruleSet: RuleSet,
  model: string,
  baseUrl: string
): Promise<AnalysisResult> {
  const ollama = new Ollama({ host: baseUrl });

  // Build system prompt with rules
  const rulesSummary = ruleSet.rules
    .slice(0, 20) // Limit rules to avoid token limit
    .map(r => `- ${r.pattern} → ${r.errorCategory}`)
    .join('\n');

  const prompt = `你是一个日志分析专家。请分析以下日志，识别问题。

## 参考规则:
${rulesSummary}

## 待分析日志:
${logEntry}

## 任务:
请提供JSON格式的分析结果:
\`\`\`json
{
  "summary": "简短描述问题 (10-20字)",
  "errorCategory": "错误类别名称",
  "confidence": 0.8
}
\`\`\`

请只输出JSON，不要包含其他内容。`;

  try {
    const response = await ollama.chat({
      model,
      messages: [{ role: 'user', content: prompt }],
      format: 'json',
      stream: false,
    });

    const content = response.message?.content || '{}';
    const parsed = JSON.parse(content);

    return {
      logEntry,
      summary: parsed.summary || '未识别的日志',
      errorCategory: parsed.errorCategory || '未分类',
      confidence: parsed.confidence || 0.5,
      matchedBy: 'llm',
    };
  } catch (error) {
    return {
      logEntry,
      summary: '分析失败',
      errorCategory: '错误',
      confidence: 0,
      matchedBy: 'llm',
    };
  }
}
