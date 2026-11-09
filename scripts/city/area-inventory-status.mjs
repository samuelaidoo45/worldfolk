import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';

// A readable report alone is insufficient after an interrupted multi-file write.
export async function readAreaInventoryStatus(root) {
  const directory = path.join(root, 'docs/realism/areas');
  const report = JSON.parse(await fs.readFile(path.join(directory, 'osu-inventory.json')));
  const checks = [
    ['docs/realism/areas/osu-native-candidates.json.gz', report.ledgerSha256],
    ['docs/realism/areas/osu-block-queue.csv', report.queueSha256],
    ['docs/realism/areas/osu-civic-candidate-batch.json', report.nextCivicPacketSha256],
    ['docs/realism/areas/osu.scope.json', report.configSha256],
    ['scripts/city/area_inventory.py', report.builderSha256],
  ];
  for (const [file, expected] of checks) {
    const actual = createHash('sha256').update(await fs.readFile(path.join(root, file))).digest('hex');
    if (actual !== expected) throw Error('Area inventory is incomplete or stale: ' + file);
  }
  return {
    scope: report.scope, counts: report.candidateFeatureCounts,
    candidateCells: report.candidateCells, boundaryAccepted: report.boundaryAccepted,
    completionPercent: report.completionPercent,
    integrity: 'Output/configuration/builder integrity only; use verify for a full pinned-source rebuild.',
  };
}
