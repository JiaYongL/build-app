import { LabeledSample } from '../types/index.js';
import fs from 'fs/promises';
import path from 'path';

/**
 * Parse TSV file containing labeled samples
 * Format: log_entry<TAB>root_cause
 */
export async function parseTSV(filePath: string): Promise<LabeledSample[]> {
  const content = await fs.readFile(filePath, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim());

  const samples: LabeledSample[] = [];
  let sampleId = 1;

  // Skip header row (line 1)
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Split by tab - each line has multiple log/cause pairs
    const parts = line.split('\t');

    // Process as pairs: (log, cause, log, cause, ...)
    for (let j = 0; j < parts.length - 1; j += 2) {
      const logEntry = parts[j]?.trim();
      const rootCause = parts[j + 1]?.trim();

      if (logEntry && rootCause && logEntry !== '' && rootCause !== '') {
        // Skip if it looks like a duplicate (same log repeated)
        const isDuplicate = samples.some(s => s.logEntry === logEntry);
        if (!isDuplicate) {
          samples.push({
            id: `sample-${sampleId++}`,
            logEntry,
            rootCause,
          });
        }
      }
    }
  }

  return samples;
}

/**
 * Group samples by error category
 */
export function groupByCategory(samples: LabeledSample[]): Map<string, LabeledSample[]> {
  const groups = new Map<string, LabeledSample[]>();

  for (const sample of samples) {
    // Extract category from root cause (first part before comma)
    const categoryMatch = sample.rootCause.match(/^([^，,]+)/);
    const category = categoryMatch ? categoryMatch[1].trim() : sample.rootCause;

    if (!groups.has(category)) {
      groups.set(category, []);
    }
    groups.get(category)!.push(sample);
  }

  return groups;
}
