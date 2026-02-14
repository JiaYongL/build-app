#!/usr/bin/env node

import { parseTSV } from './lib/sample-parser.js';
import { generateRules } from './lib/rule-generator.js';
import { saveRules, loadRules, getNextVersion } from './lib/rule-storage.js';
import path from 'path';

async function main() {
  const knowledgePath = path.join(process.cwd(), 'data', 'knowledge.tsv');

  console.log('========================================');
  console.log('Log Analysis Rule Generator');
  console.log('========================================\n');

  // Load samples
  console.log(`Loading samples from: ${knowledgePath}`);
  const samples = await parseTSV(knowledgePath);
  console.log(`✓ Loaded ${samples.length} labeled samples\n`);

  // Load current rules to determine version
  const currentRules = await loadRules();
  const nextVersion = getNextVersion(currentRules?.version || null);

  // Generate rules
  console.log('Generating rules using Ollama LLM...');
  const ruleSet = await generateRules(samples, {
    minSampleCount: 2,
    model: 'qwen3:4b',
    baseUrl: 'http://localhost:11434',
  });

  // Update version
  ruleSet.version = nextVersion;

  console.log('\n========================================');
  console.log('Generation Complete');
  console.log('========================================');
  console.log(`Version: ${ruleSet.version}`);
  console.log(`Rules Generated: ${ruleSet.rules.length}`);
  console.log(`Samples Analyzed: ${ruleSet.sampleCount}`);
  console.log('');

  // Display summary by category
  const byCategory = new Map<string, number>();
  for (const rule of ruleSet.rules) {
    byCategory.set(rule.category, (byCategory.get(rule.category) || 0) + 1);
  }

  console.log('Rules by Category:');
  for (const [category, count] of byCategory.entries()) {
    console.log(`  ${category}: ${count}`);
  }

  // Save rules
  await saveRules(ruleSet);
  console.log('\n✓ Done!');
}

main().catch(console.error);
