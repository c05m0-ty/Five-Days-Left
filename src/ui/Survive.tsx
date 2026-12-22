import { useState } from 'react'
import type { Selection } from '../game/nutrition'
import { tenths } from '../game/items'
import { InfectionControl } from './FieldHud'
import { Dinner } from './Dinner'
import { earned } from '../game/jobs'
import { calendar, fields, statLabels, type ChangeLog } from '../game/calendar'
import { Purse } from './Growth'
import { playTime, rewards, type Profile } from '../game/growth'
import { Chores } from './Workshop'
import { endings } from '../game/campaign'
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  Check,
  ChevronsRight,
  Flag,
  Home,
  Moon,
  PackageX,
  RotateCcw,
  Shield,
  Skull,
  Sunrise,
  Timer,
  Truck,
  Utensils,
  Volume2,
  Zap,
} from 'lucide-react'
import { PREP_DAYS, RESCUE_NIGHTS, difficulties, regions, weatherData } from '../game/world'
import { dayText, inCrisis, mealPlan, nightThreat, rationInfo, readiness, timeText } from '../game/rules'
import { blockedOption, effectText, pooledEffect, findScene } from '../game/events'
import { describeBag, items, projects, bagSize } from '../game/items'
import type { Ration } from '../game/state'
import { cash, Modal, Portrait, signed, Tabs, type Actions } from './common'
import { PixelIcon } from './icons'

export function Night({ g, open, send, closing }: Actions & { closing: boolean }) {
  const crisis = inCrisis(g)
  const last = g.day === PREP_DAYS - 1,
    status = readiness(g),
    threat = nightThreat(g)
  const [selection, choose] = useState<Selection | undefined>(g.dinner)
  const meal = mealPlan(g, g.ration, selection)
  const hpChange = Math.min(100 - g.hero.hp, Math.max(-g.hero.hp, meal.hp))
  const mindChange = Math.max(0, Math.min(meal.maxMind, Math.min(g.hero.mind, meal.maxMind) + meal.mind)) - g.hero.mind
  const arrive = g.orders.filter((p) => p.arrival === g.day + 1 && !last).reduce((s, p) => s + bagSize(p.goods), 0)
  const late = g.orders.filter((p) => p.arrival >= PREP_DAYS).reduce((s, p) => s + bagSize(p.goods), 0)
  return (
    <Modal
      title={!closing ? '口粮配给' : crisis ? '准备迎接夜晚' : last ? '迎接危机爆发？' : '提前结束今天？'}
      icon={!closing ? Utensils : Moon}
      className={crisis ? 'dinner-modal' : ''}
      close={g.awaitingMeal ? undefined : () => open(null)}
      eyebrow={dayText(g.day) + '　·　' + weatherData[g.weather].name + '　·　现在 ' + timeText(g.seconds)}
      footer={
        closing ? (
          <>
            {!g.awaitingMeal && (
              <button className="btn" onClick={() => open(null)}>
                再想想
              </button>
            )}
            <button
              className="btn primary"
              onClick={() => {
                open(null)
                send({ type: 'endDay', meal: selection })
              }}
            >
              {crisis ? '确认入夜' : '确认结束'}
              <ArrowRight size={17} />
            </button>
          </>
        ) : (
          <button
            className="btn primary"
            onClick={() => {
              send({ type: 'planDinner', meal: selection })
              open(null)
            }}
          >
            <Check size={18} />
            保存配给
          </button>
        )
      }
    >
      {!crisis ? (
        <div className="stack">
          <p className="copy">
            {last
              ? '天一亮，商店和物流都会关闭。剩余资金无法继续消费。'
              : '结束后商店会刷新，未使用的时间不会累积。今天不用消耗储备口粮。'}
          </p>
          <div className="meal-grid">
            <span>
              <PixelIcon name="food" />
              食物 <b>{status.food} 份</b>
            </span>
            <span>
              <PixelIcon name="water" />
              饮水 <b>{status.water} 份</b>
            </span>
            <span>
              <PixelIcon name="shield" />
              防御 <b>{g.guard}</b>
            </span>
          </div>
          <p className="hint">
            按每日基础需求，现有食物和饮水可维持 {status.days} 天。救援预计在危机爆发 {RESCUE_NIGHTS} 夜后抵达。
          </p>
          {arrive > 0 && (
            <p className="row good">
              <Truck size={17} />
              明早将收到 {arrive} 件商品。
            </p>
          )}
          {late > 0 && (
            <p className="row bad">
              <PackageX size={17} />
              {late} 件在途商品来不及送达，爆发时会遗失。
            </p>
          )}
          <button className="prompt-action" onClick={() => open({ kind: 'prepare' })}>
            检查净水、菜园和防御缺口
            <ArrowRight size={15} />
          </button>
          {!g.searched && g.home.supplyRuns < 6 && (
            <button className="prompt-action" onClick={() => open({ kind: 'base', tab: 'rest' })}>
              今天还没翻找过家中的物资 <ArrowRight size={15} />
            </button>
          )}
        </div>
      ) : (
        <div className="night-stack stack">
          {!g.awaitingMeal && <Chores send={send} g={g} />}
          <InfectionControl g={g} send={send} />
          {g.awaitingMeal && <p className="gold">已到 22:00，确认今晚的配给后结算。</p>}
          <Tabs<Ration>
            options={(Object.keys(rationInfo) as Ration[]).map((key) => ({ key, label: rationInfo[key].name }))}
            value={g.ration}
            set={(ration) => {
              choose(undefined)
              send({ type: 'ration', ration })
            }}
          />
          <p className="hint">
            {rationInfo[g.ration].text} {g.weather === 'heat' && '酷暑额外消耗 1 份水。'}
          </p>
          <Dinner g={g} meal={meal} choose={choose} manual={!!selection} />
          <div className="meal-grid">
            <span>
              <PixelIcon name="food" />
              食物{' '}
              <b>
                {status.food}
                {meal.gain.food > 0 && ' +' + meal.gain.food} →{' '}
                {tenths(status.food + meal.gain.food - meal.totals.food + g.nutrition.today.food)}
              </b>
            </span>
            <span>
              <PixelIcon name="water" />
              饮水{' '}
              <b>
                {status.water}
                {meal.gain.water > 0 && ' +' + meal.gain.water} →{' '}
                {tenths(status.water + meal.gain.water - meal.totals.water + g.nutrition.today.water)}
              </b>
            </span>
          </div>
          <p>
            今晚需要食物 {meal.need.food} 份、饮水 {meal.need.water} 份。预计配给后健康{' '}
            <b className={hpChange < 0 ? 'bad' : 'good'}>{signed(hpChange)}</b>，精神{' '}
            <b className={mindChange < 0 ? 'bad' : 'good'}>{signed(mindChange)}</b>。
          </p>
          {meal.missingWater + meal.missingFood > 0 && (
            <p className="bad">
              食物缺 {meal.missingFood} 份，饮水缺 {meal.missingWater} 份。尽量搜索更多物资。
            </p>
          )}
          <div className="threat-box">
            <h3>
              <Skull size={19} />
              {threat.wave ? '尸潮来袭' : '夜间冲击'}
              <b className={threat.high > g.guard ? 'bad' : 'gold'}>
                {threat.low}–{threat.high} 点
              </b>
            </h3>
            <div className="row wrap">
              <span>
                <Shield size={15} />
                房屋防御 {g.guard}
              </span>
              <span>
                <Volume2 size={15} />
                有效噪声 {threat.noise}
              </span>
              <span>
                <Zap size={15} />
                武器与设施等减免 {threat.combat + threat.passive}
              </span>
            </div>
            <p className="hint">
              {threat.high > g.guard ? '有被突破的风险，超出防御时需回合制守住家门。' : '预计可以挡住本次冲击。'}{' '}
              预估已计入减免。
            </p>
          </div>
          {closing && (g.eventAt >= 0 || !!g.event) && (
            <p className="gold">入夜前还有突发事件，点击右下角的红色提醒处理。</p>
          )}
        </div>
      )}
    </Modal>
  )
}

export function EventDialog({ g, send, open }: Actions) {
  const ev = g.event!,
    scene = findScene(ev.id)
  return (
    <Modal
      title={scene.title}
      icon={BellRing}
      className="event-dialog"
      close={() => send({ type: 'later' })}
      eyebrow={
        ev.closing
          ? g.awaitingMeal
            ? '突发事件　·　处理后确认晚餐'
            : '突发事件　·　处理后立即入夜'
          : '突发事件　·　当天时钟已暂停'
      }
    >
      <div className="event-timer">
        <div>
          <Timer size={16} />
          处理时停表 · 选择不消耗时间
          <button className="quiet" onClick={() => open({ kind: 'pause' })}>
            暂停
          </button>
        </div>
      </div>
      <p className="event-text">{scene.text}</p>
      <div className="choice-list">
        {scene.options.map((o, i) => {
          const block = blockedOption(g, o)
          const price = o.pay
            ? '消耗' + describeBag(o.pay)
            : o.require
              ? '持有' + items[o.require].name
              : o.built
                ? '已建' + projects[o.built].name
                : ''
          return (
            <button key={o.label} disabled={!!block} onClick={() => send({ type: 'choice', index: i })}>
              <div>
                <b>{o.label}</b>
                {!!(block || price) && <small className={block ? 'bad' : 'gold'}>{block || price}</small>}
              </div>
              <p>
                {o.chance && Math.round(o.chance * 100) + '% 成功 · '}
                {effectText(pooledEffect(g, o.effect))}
              </p>
              {o.miss && <p className="bad">失手时　{effectText(pooledEffect(g, o.miss))}</p>}
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

function Changes({ record: r }: { record: ChangeLog }) {
  const icons = { hp: 'heart', stamina: 'energy', mind: 'mind', guard: 'shield' } as const
  const change = (v: number) => <span className={v < 0 ? 'bad' : v > 0 ? 'good' : ''}>{v ? signed(v) : '—'}</span>
  return (
    <div className="daily-changes">
      <table aria-label="今日属性变化">
        <thead>
          <tr>
            <th>属性</th>
            <th>日初</th>
            <th>日间</th>
            <th>入夜</th>
            <th>晨起</th>
            <th>当前</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((k) => (
            <tr key={k}>
              <th>
                <div>
                  <PixelIcon name={icons[k]} size={16} />
                  {statLabels[k]}
                </div>
              </th>
              <td>{r.start[k]}</td>
              <td>{change(r.dusk[k] - r.start[k])}</td>
              <td>{change(r.night[k] - r.dusk[k])}</td>
              <td>{change(r.final[k] - r.night[k])}</td>
              <td>
                <b>{r.final[k]}</b>
                <small>{change(r.final[k] - r.start[k])}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>日间含行动和突发事件，入夜含配给与守夜，晨起为休息后实际恢复量。</p>
    </div>
  )
}
export function Report({ g, send }: Actions) {
  const data = g.report!
  return (
    <Modal
      title={data.title}
      icon={data.outbreak ? Skull : Sunrise}
      className={'report' + (data.outbreak ? ' outbreak' : '')}
      eyebrow={calendar(data.day) + '　·　' + dayText(data.day) + '　·　夜间记录'}
      footer={
        <button className="btn primary" onClick={() => send({ type: 'accept' })}>
          {g.end ? '查看结局' : data.outbreak ? '开始求生' : '进入下一天'}
          <ChevronsRight size={18} />
        </button>
      }
    >
      <p className="copy">{data.summary}</p>
      {data.changes ? (
        <Changes record={data.changes} />
      ) : (
        <p className="hint">历史结算未记录属性变化，新的一天开始追踪。</p>
      )}
      <div className="report-list">
        {data.lines.map((l, i) => (
          <p key={i} className={l.tone}>
            <i />
            {l.text}
          </p>
        ))}
      </div>
      {!g.end && (
        <div className="report-weather">
          <CalendarDays size={17} />
          <b>
            {calendar(g.day)} · {dayText(g.day)}
          </b>
          <span>
            {weatherData[g.weather].name}　{weatherData[g.weather].help}
          </span>
        </div>
      )}
    </Modal>
  )
}

export function Result({
  g,
  profile,
  toSetup,
  retry,
}: Pick<Actions, 'g'> & { profile: Profile; toSetup: () => void; retry: () => void }) {
  const won = g.end === 'won'
  const reward = rewards(g)
  const stats = [
    ['熬过夜晚', g.stats.nights + ' / ' + RESCUE_NIGHTS],
    ['建成设施', g.built.length + ' 项'],
    ['零工收入', cash(earned(g))],
    ['雇主赠品', g.jobs.filter((j) => j.gift).length + ' 件'],
    ['实际花费', cash(g.stats.spent)],
    ['议价与折扣', cash(g.stats.saved)],
    ['搜索房间', g.stats.explored + ' 处'],
    ['带回物资', g.stats.gathered + ' 件'],
    ['应对事件', g.stats.events + ' 次'],
    ['抵挡冲击', g.stats.blocked + ' 点'],
  ]
  return (
    <Modal
      title={
        won
          ? endings[g.campaign.ending || 'century'].title
          : g.end === 'retired'
            ? '本局已结算'
            : '这一次，我没能活下来'
      }
      icon={won ? Flag : Skull}
      eyebrow={
        regions[g.config.region].place + '　·　' + difficulties[g.config.difficulty].name + '　·　地图 ' + g.config.seed
      }
      footer={
        <>
          <button className="btn" onClick={retry}>
            <RotateCcw size={16} />
            原局重试
          </button>
          <button className="btn primary" onClick={toSetup}>
            <Home size={16} />
            返回开局
          </button>
        </>
      }
    >
      <div className="ending-quote">
        <Portrait hero={g.hero} />
        <div>
          <h3>
            {g.hero.name} · {dayText(g.day)}
          </h3>
          <p className={won ? 'gold' : 'info'}>{g.cause}</p>
        </div>
      </div>
      <div className="reward-box">
        <div>
          本局游玩 {playTime(g.elapsed)}
          <b>
            碎片 +{reward.shards}
            {won ? '　宝石 +' + reward.gems : ''}
          </b>
        </div>
        <Purse p={profile} />
      </div>
      <div className="ending-stats">
        {stats.map(([label, n]) => (
          <div key={label}>
            {label}
            <b>{n}</b>
          </div>
        ))}
      </div>
      {!won && <p className="hint">重试将保留同一地图、初始货单和角色。可以重新规划采购顺序与外出风险。</p>}
    </Modal>
  )
}
