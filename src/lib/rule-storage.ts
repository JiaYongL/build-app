import { RuleSet } from '../types/index.js';
import fs from 'fs/promises';
import path from 'path';

const RULES_PATH = path.join(process.cwd(), 'data', 'rules.json');
const HISTORY_PATH = path.join(process.cwd(), 'data', 'rules-history');

/**
 * Load current rules from file
 */
export async function loadRules(): Promise<RuleSet | null> {
  try {
    const content = await fs.readFile(RULES_PATH, 'utf-8');
    return JSON.parse(content);
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/**
 * Save rules and create version snapshot
 */
export async function saveRules(ruleSet: RuleSet): Promise<void> {
  // Ensure directories exist
  await fs.mkdir(path.dirname(RULES_PATH), { recursive: true });
  await fs.mkdir(HISTORY_PATH, { recursive: true });

  // Save current rules
  await fs.writeFile(RULES_PATH, JSON.stringify(ruleSet, null, 2), 'utf-8');

  // Save to history
  const historyFile = path.join(HISTORY_PATH, `rules-${ruleSet.version}-${Date.now()}.json`);
  await fs.writeFile(historyFile, JSON.stringify(ruleSet, null, 2), 'utf-8');

  console.log(`\n✓ Rules saved to: ${RULES_PATH}`);
  console.log(`✓ History saved to: ${historyFile}`);
}

/**
 * Get next version number
 */
export function getNextVersion(current: string | null): string {
  if (!current) {
    return '1.0.0';
  }

  const parts = current.split('.');
  const patch = parseInt(parts[2] || '0', 10) + 1;
  return `${parts[0]}.${parts[1]}.${patch}`;
}

/**
 * Format rules for system prompt injection
 */
export function formatRulesForPrompt(ruleSet: RuleSet): string {
  const lines: string[] = [];

  lines.push('# Log Analysis Rules');
  lines.push('');
  lines.push(`Version: ${ruleSet.version}`);
  lines.push(`Generated: ${ruleSet.generatedAt}`);
  lines.push(`Total Rules: ${ruleSet.rules.length}`);
  lines.push('');
  lines.push('---');
  lines.push('');

  // Group rules by category
  const grouped = new Map<string, typeof ruleSet.rules>();
  for (const rule of ruleSet.rules) {
    if (!grouped.has(rule.category)) {
      grouped.set(rule.category, []);
    }
    grouped.get(rule.category)!.push(rule);
  }

  // Output rules by category
  for (const [category, rules] of grouped.entries()) {
    lines.push(`## ${category}`);
    lines.push('');

    for (const rule of rules) {
      lines.push(`- **Pattern**: \`${rule.pattern}\``);
      lines.push(`  **Summary**: ${rule.summary}`);
      lines.push(`  **Category**: ${rule.errorCategory}`);
      lines.push('');
    }
  }

  return lines.join('\n');
}
