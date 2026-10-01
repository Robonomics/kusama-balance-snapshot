#!/usr/bin/env node
// Usage: node summary.js <snapshot.json>
import { readFileSync } from 'node:fs';
import { printSummary } from './lib.js';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node summary.js <snapshot.json>');
  process.exit(1);
}
printSummary(JSON.parse(readFileSync(file, 'utf8')));
