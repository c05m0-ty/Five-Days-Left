import { rationNeed, mealPlan } from '../game/rules'
import { Check, ChevronRight, Flag, FlaskConical, House, RadioTower } from 'lucide-react'
import {
  balanceTonight,
  cityStats,
  MIN_GUARD,
  MIN_MIND,
  readyToFinish,
  routeGoal,
  routeName,
  SPECIAL_NIGHTS,
  STREAK,
} from '../game/campaign'
import { areasFor } from '../game/areas'
import { clueRooms, storySources } from '../game/economy'
import { clueIds, items } from '../game/items'
import { inCrisis } from '../game/rules'
import { regions, RESCUE_NIGHTS } from '../game/world'
import { Modal, signed, type Actions } from './common'

function GoalCheck({ value, target, label }: { value: number; target: number; label: string }) {
  return (
    <div className={value >= target ? 'met' : ''}>
      <span>{label}</span>
      <b>
        {value} <small>/ {target}</small>
      </b>
      {value >= target && <Check size={14} />}
    </div>
  )
}
function FarmGoal({ g, open }: Pick<Actions, 'g' | 'open'>) {
  const c = g.campaign,
    meal = mealPlan(g, g.ration, g.dinner),
    net = balanceTonight(g, meal),
    normal = rationNeed(g, 'full')
  return (
    <>
      <p>连续 {STREAK} 夜都有余粮和多余的净水。每晚结算后的防御和精神也要达标。</p>
      <div className="goal-checks">
        <GoalCheck value={c.streak} target={STREAK} label="连续达标" />
        <GoalCheck value={g.guard} target={MIN_GUARD} label="防御" />
        <GoalCheck value={g.hero.mind} target={MIN_MIND} label="精神" />
      </div>
      {inCrisis(g) && (
        <div className="net-table">
          <span>净产出</span>
          <small>食物</small>
          <small>饮水</small>
          {!!g.stats.nights && (
            <>
              <span>上一夜</span>
              {[c.lastNet.food, c.lastNet.water].map((n, i) => (
                <b key={i} className={n > 0 ? 'good' : 'bad'}>
                  {signed(n)}
                </b>
              ))}
            </>
          )}
          <span>设施产出</span>
          <b>{meal.gain.food}</b>
          <b>{meal.gain.water}</b>
          <span>配给基准</span>
          <b>−{Math.max(normal.food, meal.need.food)}</b>
          <b>−{Math.max(normal.water, meal.need.water)}</b>
          <span>留种与交换</span>
          <b>−{c.retained}</b>
          <b>−{c.sharedWater}</b>
          <span>今晚预计</span>
          {[net.food, net.water].map((n, i) => (
            <b key={i} className={n > 0 ? 'good' : 'bad'}>
              {signed(n)}
            </b>
          ))}
        </div>
      )}
      <p className="hint">
        两项都需要有结余。食物扣除留种和交换用量，原水先用于灌溉与清洁，净水扣除邻里交换用量。按正常饭量和实际配给中较高的一项计算，囤货不计产出。
      </p>
      <button className="quiet" onClick={() => open({ kind: 'base', tab: 'workshop' })}>
        管理水源和菜地
        <ChevronRight size={15} />
      </button>
    </>
  )
}
function CityGoal({ g, open }: Pick<Actions, 'g' | 'open'>) {
  const names = { hp: '健康', mind: '精神', stamina: '体力', explored: '搜索房间' }
  return (
    <>
      <p>市立医院的医疗队正在寻找遗失的医生手稿和三件封存物资。把它们带回家，联系医疗队完成血清计划。</p>
      <div className="goal-checks city-checks">
        {(Object.keys(cityStats) as (keyof typeof cityStats)[]).map((k) => (
          <GoalCheck
            key={k}
            label={names[k]}
            value={k === 'explored' ? g.stats.explored : g.hero[k]}
            target={cityStats[k]}
          />
        ))}
      </div>
      <div className="goal-clues">
        {clueIds.map((k) => {
          const info = storySources[k],
            found = !!g.inventory[k]
          const places = g.world.sites.filter((s) => info.sites.includes(s.id))
          return (
            <div key={k} className={found ? 'found' : ''}>
              <b>
                {found && <Check size={14} />}
                {items[k].name}
              </b>
              {found ? (
                <span>已入库</span>
              ) : (
                places.map((s) => (
                  <button className="quiet" key={s.id} onClick={() => open({ kind: 'place', place: s.id })}>
                    {s.name} · {areasFor(g, s.id).find((z) => z.key === clueRooms[k][s.id])?.title}
                    <ChevronRight size={13} />
                  </button>
                ))
              )}
              {!found && <em>{info.chance}%</em>}
            </div>
          )
        })}
      </div>
      <p className="hint">概率按在对应分区成功搜索计算。一次最多找到一件线索。带回家后永久保留至本局结束。</p>
    </>
  )
}
export function Goals({ g, send, open }: Actions) {
  const city = routeGoal(g) === 'serum',
    ready = readyToFinish(g)
  const n = g.stats.nights
  const Icon = city ? FlaskConical : House
  return (
    <Modal
      title="生存目标"
      className="goals"
      eyebrow={regions[g.config.region].place + '　·　查看时暂停计时'}
      icon={Flag}
      close={() => open(null)}
      footer={
        <>
          <button className="btn" onClick={() => open(null)}>
            继续生存
          </button>
          <button className="btn primary" disabled={!ready} onClick={() => send({ type: 'complete' })}>
            {ready
              ? '完成「' + routeName(g) + '」'
              : n < SPECIAL_NIGHTS
                ? '还需守住 ' + (SPECIAL_NIGHTS - n) + ' 夜'
                : '尚有条件未满足'}
          </button>
        </>
      }
    >
      <div className="goal-time">
        <div>
          已守住 <strong>{n}</strong> 夜 <span>{RESCUE_NIGHTS} 夜</span>
        </div>
        <progress value={n} max={RESCUE_NIGHTS} />
      </div>
      <section>
        <h3>
          <Icon size={20} />
          {routeName(g)} {city ? '· 血清结局' : ''}
          <small>守满 {SPECIAL_NIGHTS} 夜后可选</small>
        </h3>
        {city ? <CityGoal g={g} open={open} /> : <FarmGoal g={g} open={open} />}
      </section>
      <section>
        <h3>
          <RadioTower size={20} />
          百日生还 <small>全地区</small>
        </h3>
        <p>守过第一百夜，救援车队就会抵达。即使已满足地区目标，也可以继续生存，等待救援。</p>
      </section>
    </Modal>
  )
}
