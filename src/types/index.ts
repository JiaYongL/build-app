/**
 * Labeled log sample from knowledge base
 */
export interface LabeledSample {
  /** The raw log/error message */
  logEntry: string;
  /** Human-provided root cause/analysis */
  rootCause: string;
  /** Unique identifier */
  id?: string;
}

/**
 * Extracted rule from labeled samples
 */
export interface Rule {
  /** Unique rule identifier */
  id: string;
  /** Category name (e.g., "Memory Issues", "JBR Graphics") */
  category: string;
  /** Pattern to match (regex or keyword) */
  pattern: string;
  /** Brief summary of what this rule detects */
  summary: string;
  /** The error category/root cause */
  errorCategory: string;
  /** Confidence score (0-1) */
  confidence?: number;
  /** Number of samples that support this rule */
  sampleCount?: number;
}

/**
 * Complete set of rules with metadata
 */
export interface RuleSet {
  /** Version number (semantic) */
  version: string;
  /** When these rules were generated */
  generatedAt: string;
  /** Total number of samples analyzed */
  sampleCount: number;
  /** Extracted rules */
  rules: Rule[];
}

/**
 * Ollama API response
 */
export interface OllamaResponse {
  model: string;
  response: string;
  done: boolean;
}
