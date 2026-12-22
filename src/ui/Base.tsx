import { guardPercent } from '../game/defense'
import { branches, buildBlock, recipe, requires, integrity, serviceable } from '../game/construction'
import { bestBefore } from '../game/nutrition'
import { condition, shelfLife } from '../game/homestead'
import { equipped } from '../game/combat'
import { InfectionControl } from './FieldHud'
import { duration } from '../game/time'
import { Workshop } from './Workshop'
import { groupKey, type SectionKey } from '../game/operations'
import { devices, isDevice, type DeviceId } from '../game/devices'
import { onSite } from '../game/homestead'
import { useState } from 'react'
import {
  ArrowUpRight,
  BatteryCharging,
  BedDouble,
  Check,
  Droplets,
  Hammer,
  House,
  PackageSearch,
  Search,
  Shield,
  ShoppingCart,
  Timer,
  Warehouse,
  Wrench,
  Zap,
} from 'lucide-react'
import { entries, items, planIds, projects, physicalUnit, describeBag, type ItemId, type PlanId } from '../game/items'
import {
  workCost,
  has,
  inCrisis,
  isActive,
  itemHealth,
  maxGuard,
  powered,
  repairAmounts,
  restGain,
  restLimit,
  supply,
  timeText,
} from '../game/rules'
import { shopIds, type Game } from '../game/state'
import { PREP_DAYS } from '../game/world'
import { Cost, Modal, Tabs, type Actions } from './common'
import { ItemBrowser } from './ItemBrowser'
import { PixelIcon } from './icons'
type BaseTab = 'inventory' | 'build' | 'rest' | 'workshop'
type PlanTab = 'all' | 'ready' | 'defense' | 'utility' | 'done'

function source(g: Game, id: ItemId) {
  return shopIds.find((k) => g.shops[k].offers.some((o) => o.id === id && o.count && o.wait + g.day < PREP_DAYS))
}

function Construction({ g, open, send, startPlan }: Actions & { startPlan?: PlanId }) {
  const [target, focus] = useState<PlanId | null>(startPlan || null)
  const [filter, setFilter] = useState<PlanTab>('all')
  const can = (k: PlanId) => !buildBlock(g, k)
  const score = (k: PlanId) => (has(g, k) ? 2 : can(k) ? 0 : 1)
  const list = planIds
    .filter((k) => {
      if (target) return k === target
      if (filter === 'done') return has(g, k)
      if (filter === 'ready') return can(k)
      if (filter === 'defense') return !!projects[k].guard
      if (filter === 'utility') return !projects[k].guard
      return true
    })
    .sort((a, b) => score(a) - score(b))
  const post = inCrisis(g)
  const missingHp = maxGuard(g) - g.guard
  const repairs = (Object.keys(repairAmounts) as ItemId[]).filter((id) => g.inventory[id])
  const repairTime = workCost(g, 'repair').time
  return (
    <div className="construction">
      {missingHp > 0 && (
        <div className="repair-strip">
          <div className="row">
            <Wrench size={16} />
            <b>修缮房屋</b>
            <span>缺损 {missingHp} 点</span>
            <Cost time={repairTime} energy={5} />
          </div>
          {repairs.length ? (
            <div className="row wrap">
              {repairs.map((id) => (
                <button
                  key={id}
                  className="btn small"
                  disabled={workCost(g, 'repair', id).time > g.seconds || g.hero.stamina < 5}
                  onClick={() => send({ type: 'repair', item: id })}
                >
                  {items[id].name} ×1 · {duration(workCost(g, 'repair', id).time)}{' '}
                  <b className="good">+{Math.min(repairAmounts[id]!, missingHp)}</b>
                </button>
              ))}
            </div>
          ) : (
            <p className="hint">需要木板、砖块、胶带或钢板。五金店可能有。</p>
          )}
        </div>
      )}
      <div className="build-tree" aria-label="施工路线">
        {branches.map((branch) => (
          <div className="build-branch" key={branch.name}>
            <b>{branch.name}</b>
            {branch.levels.map((level, i) => (
              <div key={i} className="build-tier">
                {level.map((id) => (
                  <button
                    key={id}
                    className={
                      has(g, id)
                        ? 'done'
                        : requires[id] && !has(g, requires[id]!)
                          ? 'locked'
                          : can(id)
                            ? 'available'
                            : ''
                    }
                    aria-pressed={id === target}
                    onClick={() => {
                      focus(target === id ? null : id)
                      setFilter('all')
                    }}
                    title={buildBlock(g, id) || '材料齐全'}
                  >
                    {has(g, id) ? <Check size={13} /> : <small>{i + 1}</small>}
                    {projects[id].name}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="plan-tools">
        <div className="categories">
          {(
            [
              ['all', '全部'],
              ['ready', '可建 ' + planIds.filter(can).length],
              ['defense', '防御'],
              ['utility', '生活'],
              ['done', '已建 ' + g.built.length],
            ] as const
          ).map(([key, label]) => (
            <button
              aria-pressed={!target && filter === key}
              key={key}
              onClick={() => {
                focus(null)
                setFilter(key)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span className={'power ' + (powered(g) ? 'good' : '')}>
          <BatteryCharging size={15} />
          {powered(g) ? '已供电' : '无备用电源'}
        </span>
      </div>
      <p className="hint">
        {post ? '工坊可切换施工工具。' : '点击缺少的材料可跳到有货的商店。'} 监控、电台每晚各需 1 格。
      </p>
      <div className="item-grid plan-grid">
        {list.map((k) => {
          const plan = projects[k],
            done = has(g, k),
            ready = can(k)
          const { need, swaps } = recipe(g, k)
          const prior = requires[k]
          const locked = prior && !has(g, prior)
          const n = integrity(g, k)
          const { time, energy, by, noise } = workCost(g, k)
          const enough = g.seconds >= time && g.hero.stamina >= energy
          return (
            <article
              key={k}
              data-project={k}
              className={'item-card project' + (ready ? ' ready' : '') + (done ? ' installed' : '')}
            >
              <div className="item-title">
                <b>{plan.name}</b>
                {!!plan.guard && (
                  <span className="def">
                    <Shield size={15} />
                    防御 +{plan.guard}
                  </span>
                )}
                {plan.powered && (
                  <span className={(done ? isActive(g, k) : powered(g)) ? 'good' : 'bad'}>
                    <Zap size={14} />
                    {done && n === 0 ? '需维修' : (done ? isActive(g, k) : powered(g)) ? '有电' : '需供电'}
                  </span>
                )}
              </div>
              <p>{plan.desc}</p>
              {!done && prior && (
                <p className={locked ? 'gold' : 'good'}>
                  前置 · {projects[prior].name}
                  {locked ? '（未建）' : ' ✓'}
                </p>
              )}
              {done ? (
                <div className="installed-label">
                  <Check size={16} />
                  已建成 · 耐久 {n}%{' '}
                  {n === 0 ? (
                    <span className="bad">已停用</span>
                  ) : (
                    !isActive(g, k) && <span className="bad">尚未通电</span>
                  )}
                  {!!plan.guard && guardPercent(g, k) < 100 && <span>在上方修缮房屋可恢复防线耐久</span>}
                  {serviceable(g, k) && n < 100 && (
                    <button
                      className="btn small"
                      disabled={!g.inventory.parts || repairTime > g.seconds || g.hero.stamina < 5}
                      onClick={() => send({ type: 'maintain', plan: k })}
                    >
                      保养 · 零件 ×1 <Cost time={repairTime} energy={5} />
                    </button>
                  )}
                  {k === 'filter' && n < 30 && <span>在设施管理中更换滤芯</span>}
                  {(k === 'bed' || k === 'curtains') && condition(g, k === 'bed' ? 'blanket' : 'cloth') < 100 && (
                    <span>在设施管理的居家页缝补</span>
                  )}
                </div>
              ) : (
                <>
                  {swaps.map((s) => (
                    <p key={s.from} className="swap">
                      本局用 {describeBag(s.to)} 替代{items[s.from].name}
                    </p>
                  ))}
                  <div className="recipe">
                    {entries(need).map(([id, n]) => {
                      const owned = g.inventory[id] || 0,
                        missing = owned < n
                      const store = missing && !post ? source(g, id) : null
                      return (
                        <button
                          key={id}
                          className={missing ? 'short' : ''}
                          title={
                            missing && !g.pool.includes(id)
                              ? '本局未入池'
                              : store
                                ? '去采购'
                                : missing
                                  ? '暂时无货'
                                  : '材料足够'
                          }
                          disabled={!store}
                          onClick={() => {
                            if (store) open({ kind: 'shop', shop: store, query: items[id].name })
                          }}
                        >
                          {items[id].name}{' '}
                          {missing && !g.pool.includes(id) ? '未入池' : owned + '/' + n + physicalUnit(id)}
                          {store && <ArrowUpRight size={13} />}
                        </button>
                      )
                    })}
                  </div>
                  <div className="item-foot">
                    <span className="hint">
                      {by}
                      {!!noise && ' · 噪声 +' + noise}
                    </span>
                    <Cost time={time} energy={energy} />
                    <button
                      className={'btn small' + (ready ? ' primary' : '')}
                      disabled={!ready || !enough}
                      onClick={() => send({ type: 'build', plan: k })}
                      aria-label={'建造' + plan.name}
                    >
                      {locked
                        ? '前置未建'
                        : !ready
                          ? '缺材料'
                          : !enough
                            ? g.seconds < time
                              ? '时间不足'
                              : '体力不足'
                            : '立即建造'}
                    </button>
                  </div>
                </>
              )}
            </article>
          )
        })}
      </div>
      {!list.length && (
        <div className="empty">
          <Hammer size={24} />
          <b>{filter === 'done' ? '还未建造任何设施' : '当前没有符合条件的工程'}</b>
          <button className="btn small" onClick={() => setFilter('all')}>
            查看全部
          </button>
        </div>
      )}
    </div>
  )
}

function Rest({ g, send, open }: Actions) {
  const gain = restGain(g),
    post = inCrisis(g),
    restTime = post ? 50 : 65
  return (
    <div className="rest-actions">
      <article>
        <Search />
        <div>
          <h3>翻找家中物品</h3>
          <p>
            每天可翻找一次，找到 {post ? '1' : '2'} 件物资。家中还剩 {6 - g.home.supplyRuns} 处。
          </p>
          <Cost time={35} energy={8} />
        </div>
        <button
          className="btn"
          disabled={g.home.supplyRuns >= 6 || g.searched || g.seconds < 35 || g.hero.stamina < 8}
          onClick={() => send({ type: 'search' })}
        >
          {g.home.supplyRuns >= 6 ? '已找遍全屋' : g.searched ? '今日已翻找' : '开始翻找'}
        </button>
      </article>
      <article>
        <BedDouble />
        <div>
          <h3>小睡片刻</h3>
          <p>
            体力 +{gain.stamina}，精神 +{gain.mind}
            {!!gain.hp && '，健康 +' + gain.hp}。今天还可休息 {restLimit - g.rests} 次。
          </p>
          <Cost time={restTime} />
        </div>
        <button
          className="btn"
          disabled={g.rests >= restLimit || g.seconds < restTime}
          onClick={() => send({ type: 'rest' })}
        >
          {g.rests >= restLimit ? '今天已休息' : '休息'}
        </button>
      </article>
      {!post && (
        <article>
          <Droplets />
          <div>
            <h3>用折叠桶蓄水</h3>
            <p>在停水前每天储备 3 份饮水，不消耗水桶。</p>
            <Cost time={25} energy={4} />
          </div>
          <button
            className="btn"
            disabled={!g.inventory.bucket || g.filled || g.seconds < 25 || g.hero.stamina < 4}
            onClick={() => send({ type: 'fill' })}
          >
            {!g.inventory.bucket ? '缺折叠水桶' : g.filled ? '今日已蓄水' : '蓄水'}
          </button>
        </article>
      )}
      <article>
        <PackageSearch />
        <div>
          <h3>照顾自己</h3>
          <p>去仓库使用食物、药品或娱乐用品。入夜时可自行选择配给。</p>
        </div>
        <button className="btn" onClick={() => open({ kind: 'base', tab: 'inventory' })}>
          打开仓库
        </button>
      </article>
    </div>
  )
}

export function Base({
  g,
  open,
  send,
  initial,
  initialQuery,
  startSection,
  startDevice,
  startPlan,
}: Actions & {
  initial: BaseTab
  initialQuery?: string
  startSection?: SectionKey
  startDevice?: DeviceId
  startPlan?: PlanId
}) {
  const [tab, switchTo] = useState(initial)
  const [target, setTarget] = useState(startDevice)
  const [section, setSection] = useState<SectionKey>(startSection || 'water')
  const setTab = (next: BaseTab) => {
    switchTo(next)
    document.querySelector('.base-modal .modal-body')?.scrollTo({ top: 0 })
  }
  const post = inCrisis(g)
  const actionLabel = (id: ItemId) =>
    items[id].hp ? '治疗' : items[id].food ? '即食' : items[id].water ? '即饮' : '使用'
  const bag = Array.from(
    new Set([...Object.keys(g.nutrition.open), ...entries(g.inventory).map(([id]) => id)] as ItemId[])
  )
  return (
    <Modal
      size="lg"
      className="base-modal"
      title="我的家"
      icon={House}
      close={() => open(null)}
      eyebrow={
        <span className="shop-status">
          <Timer size={14} />
          {timeText(g.seconds)}
          <span>健康 {g.hero.hp}</span>
          <span>体力 {g.hero.stamina}</span>
          <span>精神 {g.hero.mind}</span>
        </span>
      }
    >
      <Tabs<BaseTab>
        value={tab}
        set={setTab}
        options={[
          {
            key: 'inventory',
            label: (
              <>
                <Warehouse size={16} />
                物资仓库
              </>
            ),
          },
          {
            key: 'build',
            label: (
              <>
                <Hammer size={16} />
                房屋加固
              </>
            ),
          },
          {
            key: 'workshop',
            label: (
              <>
                <Wrench size={16} />
                设施管理
              </>
            ),
          },
          {
            key: 'rest',
            label: (
              <>
                <BedDouble size={16} />
                居家休整
              </>
            ),
          },
        ]}
      />
      <div className="base-counts">
        <span>
          <PixelIcon name="food" />
          食物 <b>{supply(g, 'food')}</b> 份
        </span>
        <span>
          <PixelIcon name="water" />
          饮水 <b>{supply(g, 'water')}</b> 份
        </span>
        <span>
          <PixelIcon name="shield" />
          防御{' '}
          <b>
            {g.guard}/{maxGuard(g)}
          </b>
        </span>
        {post ? (
          <button className="quiet" onClick={() => open({ kind: 'ration' })}>
            调整配给
          </button>
        ) : (
          <button className="quiet" onClick={() => open({ kind: 'shop', shop: 'online' })}>
            <ShoppingCart size={15} />
            去采购
          </button>
        )}
      </div>
      {tab === 'inventory' && (
        <>
          <InfectionControl g={g} send={send} />
          <p className="hint inventory-hint">
            每次最多吃喝 1 份，最后不足一份时按比例恢复。整包装与开封品保质期分别计算。
            {g.loose.food + g.loose.water > 0 && `散装余量：食物 ${g.loose.food}、水 ${g.loose.water} 份。`}
          </p>
          <ItemBrowser
            game={g}
            region={g.config.region}
            ids={bag}
            initialQuery={initialQuery}
            owned={(id) => g.inventory[id] || 0}
            limit={8}
            end={(id) => {
              const item = items[id]
              if (isDevice(id))
                return (
                  <span className="hint">
                    {id} · {onSite(g, id) ? '已安装' : devices[id].slots >= 0 ? '需安装' : '随身工具'}
                  </span>
                )
              const opened = g.nutrition.open[id]
              if (shelfLife(id))
                return (
                  <span className="hint">
                    {opened ? '开封余 ' + opened.amount + ' 份 · ' : ''}最早剩 {bestBefore(g, id)} 天
                  </span>
                )
              if (item.power || item.armor || item.slots)
                return (
                  <span className="hint">
                    耐久 {condition(g, id)}%{equipped(g, 'suit') === id || equipped(g, 'bag') === id ? ' · 已装备' : ''}
                  </span>
                )
              if (item.rare) return <span className="gold">剧情物资 · 已保存</span>
              return (
                <span className="hint">
                  {item.hp
                    ? '实际治疗 +' + itemHealth(g, id)
                    : item.power
                      ? '探索时可选，守夜自动装备'
                      : item.food || item.water
                        ? '可留作夜间配给'
                        : item.mind
                          ? '一次性消耗'
                          : planIds.some((k) => projects[k].need[id])
                            ? '施工材料'
                            : '携带生效'}
                </span>
              )
            }}
            action={(id) => {
              const item = items[id],
                h = g.hero
              if (isDevice(id))
                return (
                  <button
                    className="btn small"
                    onClick={() => {
                      setTarget(id)
                      setSection(groupKey[id[0]])
                      setTab('workshop')
                    }}
                  >
                    管理设备
                  </button>
                )
              if (item.armor || item.slots || item.power)
                return (
                  <button className="btn small" onClick={() => open({ kind: 'gear' })}>
                    随身装备
                  </button>
                )
              if (id === 'alcohol' || id === 'antibiotics') return <span className="hint">感染后可处置</span>
              if (item.hp || item.mind || item.stamina)
                return (
                  <button
                    className="btn small"
                    onClick={() => send({ type: 'use', item: id })}
                    aria-label={'使用' + item.name}
                    disabled={
                      !(
                        item.water ||
                        item.food ||
                        (item.hp && h.hp < 100) ||
                        (item.stamina && h.stamina < g.nutrition.maxStamina) ||
                        (item.mind && h.mind < g.nutrition.maxMind)
                      )
                    }
                  >
                    {actionLabel(id)}
                  </button>
                )
              if (planIds.some((k) => projects[k].need[id]))
                return (
                  <button className="btn small" onClick={() => setTab('build')}>
                    去施工
                  </button>
                )
              return null
            }}
          />
        </>
      )}
      {tab === 'workshop' && (
        <Workshop {...{ g, open, send }} initial={section} target={target} build={() => setTab('build')} />
      )}
      {tab === 'build' && <Construction {...{ g, open, send, startPlan }} />}
      {tab === 'rest' && (
        <Rest
          {...{
            g,
            open: (next) => {
              if (next?.kind === 'base') setTab(next.tab)
              else open(next)
            },
            send,
          }}
        />
      )}
    </Modal>
  )
}
