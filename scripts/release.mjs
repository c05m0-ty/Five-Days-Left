import { copyFile, readFile, writeFile } from 'node:fs/promises'

if (process.argv[2] === 'review') {
  const review = await readFile('dist/review/index.html', 'utf8')
  await writeFile(
    '末日前五天-快速验收.html',
    review.replace(/<title>.*?<\/title>/, '<title>末日前五天 · 独立快速验收</title>')
  )
  console.log('已生成独立的「末日前五天-快速验收.html」。')
} else {
  await copyFile('dist/index.html', '末日前五天.html')
  console.log('离线游戏已生成，双击「末日前五天.html」即可游玩。')
}
