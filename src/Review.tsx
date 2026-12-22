import { useState } from 'react'
import {
  BriefcaseBusiness,
  ChevronRight,
  FlaskConical,
  House,
  RadioTower,
  ShieldCheck,
  Trees,
  Building2,
  Construction,
  Siren,
  Utensils,
  Swords,
  Bandage,
  DoorClosed,
} from 'lucide-react'
import { App } from './App'
import type { Game } from './game/state'
import { runId } from './game/growth'
import { dayText } from './game/rules'
import { regions } from './game/world'
import { Mark } from './ui/icons'
import { regionImage } from './ui/Setup'
import './styles/review.css'

declare const __CHAPTERS__: Game[]
const chapters = __CHAPTERS__
const sections = ['住宅样板', '生存与经营', '结局验证']
const cards = [
  {
    title: '乡村小院',
    icon: Trees,
    detail: '周六早上。去厨房查看存粮，在后院比较四畦菜的生长状态，或出门去山洞和小学踩点。',
  },
  {
    title: '郊区住宅',
    icon: House,
    detail: '灾前午后。点防盗门和卧室工作台，升级房屋并查看外观变化。五金店的仓库可以接班。',
  },
  {
    title: '城区公寓',
    icon: Building2,
    detail: '灾后雨天。16 项工程均已建成。透过窗户看街上的动静，在露台检查受损的太阳能设施。',
  },
  {
    title: '再接一班',
    icon: BriefcaseBusiness,
    detail: '昨天在综合市场做过一次理货。去市场卸货仓，比较熟悉度、薪资和赠品机会。',
  },
  {
    title: '窗外的黑影',
    icon: Siren,
    detail: '先继续在屋里走动。点右下角红色提醒查看选项，观察时钟暂停，再决定如何应对。',
  },
  {
    title: '今晚吃什么',
    icon: Utensils,
    detail: '已到晚上十点。按 0.1 份挑选晚餐，查看饮水需求、次日加成和体力、精神上限。',
  },
  {
    title: '医院遭遇',
    icon: Swords,
    detail: '病区游尸挡住了去路。观察攻击预告、护甲和球棒耐久，击退后从地面拾取掉落物。',
  },
  { title: '伤口处置', icon: Bandage, detail: '已有两次受伤记录。点感染提醒打开随身装备，用两件游戏道具解除感染。' },
  {
    title: '守住屋门',
    icon: DoorClosed,
    detail: '夜里防线被突破。防守恢复体力，寻找反击机会。战斗结束后继续当晚结算。',
  },
  {
    title: '自给自足',
    icon: Construction,
    detail: '守满 50 夜，连续 7 夜有结余。打开「生存目标」，检查条件后完成地区结局。',
  },
  {
    title: '黎明计划',
    icon: FlaskConical,
    detail: '手稿和三件封存物资已经入库。打开「生存目标」，核对人物状态，完成城区结局。',
  },
  { title: '百日生还', icon: RadioTower, detail: '只剩最后一夜。结束今天，分配晚餐，守到救援抵达。' },
]
export function Review() {
  const [chapter, start] = useState<Game | null>(null)
  const [tab, select] = useState(0)
  if (chapter) return <App checkpoint={chapter} leave={() => start(null)} />
  return (
    <div className="app review">
      <header className="topbar">
        <div className="brand">
          <Mark />
          <div>
            <h1>
              末日前<span>五天</span>
            </h1>
            <small>FIVE DAYS LEFT</small>
          </div>
        </div>
        <span>
          <ShieldCheck size={18} />
          独立试玩
        </span>
      </header>
      <main className="review-choices">
        <div className="review-heading">
          <small>第三轮　/　功能验收</small>
          <h2>{tab === 0 ? '先去家里看看' : tab === 1 ? '选择一个场景' : '选择一条生存路线'}</h2>
          <p>
            {tab === 0
              ? '点击地面行走，切换房间探索。用右上角的眼睛图标隐藏标记，查看场景原貌。'
              : '可随时点左上角「快速验收」返回，重新进入会从片段起点开始。'}
          </p>
        </div>
        <nav className="review-tabs" aria-label="验收分类">
          {sections.map((s, i) => (
            <button key={s} aria-pressed={i === tab} onClick={() => select(i)}>
              {s}
            </button>
          ))}
        </nav>
        <section className={tab === 0 ? 'homes' : 'episodes'}>
          {cards.map(({ title, icon: Icon, detail }, i) => {
            if ((i < 3 ? 0 : i < 9 ? 1 : 2) !== tab) return null
            const game = chapters[i],
              region = game.config.region
            return (
              <button key={title} aria-label={title} onClick={() => start({ ...game, runId: runId() })}>
                <span
                  className={'review-picture' + (tab === 0 ? ' sheet-' + region : '')}
                  style={tab === 0 ? undefined : regionImage(region)}
                >
                  <b>{String(i + 1).padStart(2, '0')}</b>
                </span>
                <span className="review-intro">
                  <small>
                    {regions[region].place}　/　{dayText(game.day)}
                  </small>
                  <strong>
                    <Icon size={22} />
                    {title}
                    <ChevronRight size={20} />
                  </strong>
                  <span>{detail}</span>
                </span>
              </button>
            )
          })}
        </section>
        <footer>
          <ShieldCheck size={19} />
          <span>
            这些片段预置了测试物资和进度。点左上角「快速验收」可返回选段，刷新后清空试玩记录。正式存档和局外奖励独立保存。
            {tab === 0 ? '房间和物品陈列是待验收样板，位置尚未定稿。' : ''}
          </span>
        </footer>
      </main>
    </div>
  )
}
