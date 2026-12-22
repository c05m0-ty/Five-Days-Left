// Optional manual comparison. Never part of a build or test command.
import { pathToFileURL } from 'node:url'
import { simulate, type Strategy } from './playthrough'
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = Number(process.argv[2] || 1)
  const policies: Strategy[] = process.argv[3] === 'compare' ? ['balanced', 'jobs', 'hoard'] : ['balanced']
  const rows = []
  for (const region of ['rural', 'suburb', 'city'] as const)
    for (const difficulty of ['easy', 'normal', 'hard'] as const)
      for (let i = 0; i < count; i++) {
        for (const policy of policies)
          for (const local of [true, false])
            rows.push(
              simulate({ region, difficulty, seed: 241770 + i * 6137, heroSeed: 100326 + i * 7921 }, local, false, {
                policy,
              })
            )
      }
  console.log(JSON.stringify(rows))
}
