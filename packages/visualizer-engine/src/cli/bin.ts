import { main } from './demo.js';

// The only file that touches the host: the engine has no Node typings (pure TypeScript),
// so the two process members used here are declared locally.
declare const process: {
  argv: string[];
  exitCode?: number;
  stdout: { write(text: string): boolean };
};

process.exitCode = main(process.argv.slice(2), (text) => void process.stdout.write(text));
