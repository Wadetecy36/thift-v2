import fs from 'node:fs';
import path from 'node:path';
import { parseListingTransferManifest, renderListingTransferSql } from './listingTransfer';

function printUsage(): void {
  console.error(
    [
      'Usage: tsx scripts/buildListingTransferSql.ts --manifest <manifest.json> --out <directory> [--preflight-only]',
      '',
      'Generates reviewable listing-transfer SQL without connecting to any database:',
      '  preflight.sql  - read-only hash capture for the approved manifest',
      '  forward.sql    - guarded ownership/image-path transfer',
      '  rollback.sql   - guarded restoration to source owners/paths',
      '  verify.sql     - post-transfer verification and public stock-zero visibility check',
      '',
      'Never run generated SQL against production without the approved runbook and explicit authorization.',
    ].join('\n')
  );
}

function readArg(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing value for ${name}`);
  }
  return value;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printUsage();
    return;
  }

  const manifestPath = readArg(args, '--manifest');
  const outDir = readArg(args, '--out');
  if (!manifestPath || !outDir) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  const preflightOnly = args.includes('--preflight-only');
  const rawManifest = fs.readFileSync(path.resolve(manifestPath), 'utf8');
  const manifest = parseListingTransferManifest(rawManifest, {
    requireProductionEvidence: false,
  });
  const sql = renderListingTransferSql(manifest, {
    requireProductionEvidence: preflightOnly ? false : manifest.environment === 'production',
  });

  const resolvedOut = path.resolve(outDir);
  fs.mkdirSync(resolvedOut, { recursive: true });

  if (preflightOnly) {
    fs.writeFileSync(path.join(resolvedOut, 'preflight.sql'), sql.preflight, 'utf8');
    console.log(`Wrote ${path.join(resolvedOut, 'preflight.sql')}`);
    return;
  }

  const files: Array<[string, string]> = [
    ['preflight.sql', sql.preflight],
    ['forward.sql', sql.forward],
    ['rollback.sql', sql.rollback],
    ['verify.sql', sql.verify],
  ];
  for (const [name, content] of files) {
    fs.writeFileSync(path.join(resolvedOut, name), content, 'utf8');
    console.log(`Wrote ${path.join(resolvedOut, name)}`);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
