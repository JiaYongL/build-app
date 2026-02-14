#!/usr/bin/env node

import { loadRules, formatRulesForPrompt } from './lib/rule-storage.js';
import { analyzeBatch } from './lib/log-analyzer.js';
import fs from 'fs/promises';
import path from 'path';

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log('Usage: node dist/analyze.js <log-file> [output-file]');
    console.log('');
    console.log('Examples:');
    console.log('  node dist/analyze.js logs/errors.txt');
    console.log('  node dist/analyze.js logs/errors.txt output/results.csv');
    process.exit(1);
  }

  const logFilePath = args[0];
  const outputPath = args[1] || null;

  console.log('========================================');
  console.log('Log Analyzer');
  console.log('========================================\n');

  // Load rules
  console.log('Loading rules...');
  const ruleSet = await loadRules();
  if (!ruleSet) {
    console.error('✗ No rules found. Run "npm run generate-rules" first.');
    process.exit(1);
  }
  console.log(`✓ Loaded ${ruleSet.rules.length} rules (v${ruleSet.version})\n`);

  // Load log file
  console.log(`Loading log file: ${logFilePath}`);
  const logContent = await fs.readFile(logFilePath, 'utf-8');
  const logEntries = logContent.split('\n').filter(line => line.trim());
  console.log(`✓ Loaded ${logEntries.length} log entries\n`);

  // Analyze
  console.log('Analyzing logs...');
  const results = await analyzeBatch(
    logEntries,
    ruleSet,
    {
      model: 'qwen3:4b',
      baseUrl: 'http://localhost:11434',
    },
    (current, total) => {
      const percent = Math.round((current / total) * 100);
      process.stdout.write(`\r  Progress: ${current}/${total} (${percent}%)`);
    }
  );
  console.log('\n✓ Analysis complete\n');

  // Print summary
  const byCategory = new Map<string, number>();
  const byMatchType = new Map<string, number>();

  for (const result of results) {
    byCategory.set(result.errorCategory, (byCategory.get(result.errorCategory) || 0) + 1);
    byMatchType.set(result.matchedBy, (byMatchType.get(result.matchedBy) || 0) + 1);
  }

  console.log('========================================');
  console.log('Analysis Summary');
  console.log('========================================');
  console.log(`Total Logs: ${results.length}`);
  console.log('');
  console.log('By Match Type:');
  for (const [type, count] of byMatchType.entries()) {
    const percent = Math.round((count / results.length) * 100);
    console.log(`  ${type}: ${count} (${percent}%)`);
  }
  console.log('');
  console.log('By Error Category:');
  for (const [category, count] of byCategory.entries()) {
    const percent = Math.round((count / results.length) * 100);
    console.log(`  ${category}: ${count} (${percent}%)`);
  }

  // Export to CSV if requested
  if (outputPath) {
    await exportToCSV(results, outputPath);
    console.log(`\n✓ Results exported to: ${outputPath}`);
  }

  console.log('\n✓ Done!');
}

async function exportToCSV(results: Awaited<ReturnType<typeof analyzeBatch>>, outputPath: string): Promise<void> {
  const header = 'log_entry,summary,error_category,confidence,matched_by';
  const rows = results.map(r =>
    `"${escapeCSV(r.logEntry)}","${escapeCSV(r.summary)}","${escapeCSV(r.errorCategory)}",${r.confidence},${r.matchedBy}`
  );

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, [header, ...rows].join('\n'), 'utf-8');
}

function escapeCSV(value: string): string {
  return value.replace(/"/g, '""').replace(/\n/g, '\\n');
}

main().catch(console.error);
