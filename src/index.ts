#!/usr/bin/env node

import * as readline from 'readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('\n=== Careaxiom Coding Test - Title Fetcher ===\n');
console.log('Available implementations:');
console.log('1. Callback-based (Plain Node.js) - Port 3001');
console.log('2. Async.js flow library - Port 3002');
console.log('3. Promise-based - Port 3003');
console.log('4. RxJS Streams (BONUS) - Port 3004');
console.log('\nYou can run each implementation separately:');
console.log('  npm run callback');
console.log('  npm run async');
console.log('  npm run promise');
console.log('  npm run streams');
console.log('\nOr choose one to run now:');

rl.question('\nEnter choice (1-4) or press Enter to exit: ', (answer) => {
  const choice = answer.trim();
  
  if (!choice) {
    console.log('Exiting...');
    rl.close();
    process.exit(0);
  }
  
  let script: string;
  switch(choice) {
    case '1':
      script = 'callback';
      break;
    case '2':
      script = 'async';
      break;
    case '3':
      script = 'promise';
      break;
    case '4':
      script = 'streams';
      break;
    default:
      console.log('Invalid choice. Exiting...');
      rl.close();
      process.exit(1);
  }
  
  rl.close();
  
  console.log(`\nStarting ${script} implementation...`);
  const { spawn } = require('child_process');
  const child = spawn('npm', ['run', script], { stdio: 'inherit' });
  
  child.on('error', (error: Error) => {
    console.error('Failed to start:', error);
    process.exit(1);
  });
});