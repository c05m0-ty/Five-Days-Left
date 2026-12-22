import { sortPerishables } from '../game/uiHelpers'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  BatteryCharging,
  Bike,
  Carrot,
  ChevronRight,
  Droplets,
  Eye,
  Hammer,
  House,
  Utensils,
  Warehouse,
  Zap,
} from 'lucide-react'
import { deviceIds, devices, type DeviceId } from '../game/devices'
import {
  active,
  powerReadout,
  condition,
  energyLeft,
  farmPlan,
  irrigationNeed,
  nightLoads,
  onSite,
  property,
  purifyRate,
  drinkingCapacity,
  rawCapacity,
  space,
} from '../game/homestead'
import { dailyChores, groupKey, operations, sections, type Operation, type SectionKey } from '../game/operations'
import { describeBag, entries, items } from '../game/items'
import { inCrisis } from '../game/rules'
import type { Game } from '../game/state'
import { Cost, type Actions, type Send } from './common'
import { ItemIcon } from './icons'

const icons = {
  water: Droplets,
  garden: Carrot,
  power: BatteryCharging,
  kitchen: Utensils,
  security: Eye,
  tools: Hammer,
  transport: Bike,
  comfort: House,
}
const keys = Object.keys(sections) as SectionKey[]
function Summary({ g, tab }: { g: Game; tab: SectionKey }) {
  const b = g.home,
    plan = farmPlan(g),
    power = nightLoads(g),
    lot = property(g.config)
  const meter = powerReadout(g)
  switch (tab) {
    case 'water':
      return (
        <>
          <strong>
            原水 {b.raw} / {rawCapacity(g)} 份　滤芯余量 {b.cartridge}　每晚最多净化 {purifyRate(g)} 份
          </strong>
          <p>
            散装饮水 {g.loose.water} / {drinkingCapacity(g)}{' '}
            份。多余的净水可在「侦察值守」换取物资，入夜后超出容量的水会送给邻里。
          </p>
          <p>
            {b.source ? (lot.well ? '已发现水井。' : '已找到公园取水点。') : '先勘查水源。'}
            {g.built.includes('filter') || onSite(g, 'W06')
              ? '净化在入夜时自动执行。'
              : '原水不能直接饮用，需建净水站或安装重力滤水器。'}
          </p>
          <p>
            今晚预计收雨 {plan.rainIn} 份，清洁用水 {plan.wash} 份，自动灌溉 {plan.auto ? plan.cost : 0} 份，净化{' '}
            {plan.water} 份。沉淀原水 {b.clearRaw} 份。
          </p>
        </>
      )
    case 'garden':
      return (
        <>
          <strong>
            种植位 {b.beds.length} / {lot.maxBeds}　
            {b.watered
              ? '今日已浇水'
              : g.weather === 'rain'
                ? '雨水灌溉'
                : plan.auto
                  ? '定时灌溉'
                  : '浇灌需要 ' + irrigationNeed(g) + ' 份原水'}
          </strong>
          <p>
            {g.built.includes('garden')
              ? '每块地可收 15 茬，缺水停产。剩余收成 ' + (b.beds.join(' / ') || '需补种') + '。'
              : '先在「房屋加固」建造阳台菜园。'}
            {b.checkedSoil || active(g, 'A02')
              ? '土壤' + (b.soil >= 7 ? '需轮作' : '正常') + '，' + (plan.growing ? '水分足够。' : '地块偏干。')
              : ''}
          </p>
          <p>
            堆肥残余 {b.residue} / 4　增产剩 {b.compost} 天　定时器剩 {b.timer} 次
          </p>
        </>
      )
    case 'power':
      return (
        <>
          <strong>{inCrisis(g) ? '停电 · 可用储能 ' + energyLeft(g) + ' 格' : '市电正常 · 储能设备请提前充电'}</strong>
          <p>
            储能电源 {b.charge.portable}　蓄电池 {b.charge.bank}　移动电源 {b.charge.pack}　手摇 {b.charge.hand}
            　临时发电 {b.charge.motor}
          </p>
          <p>
            夜间按以下顺序供电。{!power.list.length && '当前没有持续用电设备。'}
            {power.list.map((row) => (
              <span key={row.id} className={row.running ? 'good' : 'bad'}>
                {row.name} {meter ? row.cost + ' 格 ' : ''}
                {row.running ? '可用' : '停机'}　
              </span>
            ))}
          </p>
          {meter && (
            <p>
              电量计 · 每夜 {meter.demand} 格。
              {meter.grid ? '当前由市电供给。' : '不补电时，可让全部已启用设备运行 ' + meter.nights + ' 个完整夜晚。'}
            </p>
          )}
          <p>移动电源和手摇电仅供低压设备。交流电器需要户外储能电源、燃油发电机，或蓄电池和逆变器。</p>
        </>
      )
    case 'kitchen': {
      const sorted = sortPerishables(
        Object.entries(b.fresh)
          .filter(([id]) => g.inventory[id as keyof typeof g.inventory])
          .map(([id, days]) => ({ id: id as keyof typeof items, days: days || [] }))
      )
      return (
        <>
          <strong>
            干粮与密封口粮 {b.sealed} 份　已开封纹路袋余 {b.bags} 只
          </strong>
          <p>保温 {b.cold} 天。灾后生鲜会变质，按剩余天数升序排列，先用临期品，再拆耐储藏食品。</p>
          {sorted.length ? (
            <div className="perishable-list" aria-label="易腐食品保质期排序">
              {sorted.map(({ entry, minDays }) => (
                <span
                  key={entry.id}
                  className={'perishable-chip' + (minDays <= 1 ? ' urgent' : minDays <= 2 ? ' warn' : '')}
                >
                  <b>{items[entry.id].name}</b>
                  <span>{minDays <= 1 ? '临期 1天' : `剩 ${minDays} 天`}</span>
                </span>
              ))}
            </div>
          ) : (
            <p>没有易腐食品。</p>
          )}
        </>
      )
    }
    case 'security':
      return (
        <>
          <strong>
            {b.contact ? '已结识邻居' : '未结识邻居'}　门磁剩 {b.alarm} 夜　离线导航 {b.navigation} 天
          </strong>
          {inCrisis(g) && (
            <p>
              邻里交换 · 散装净水 {g.loose.water} 份。{g.campaign.traded ? '本轮已换过物资。' : '本轮还可交换一次。'}
            </p>
          )}
          <p>
            已记录 {b.visited.length} 处地点。
            {Object.keys(b.intel).length
              ? '今日侦察　' +
                g.world.sites
                  .filter((s) => b.intel[s.id])
                  .map((s) => s.name + ' −' + b.intel[s.id] + '%')
                  .join('、')
              : '可用望远镜或对讲机获取路况。'}
          </p>
          {b.recordings.length > 0 && (
            <details>
              <summary>门口录像 · 最近 {b.recordings.length} 段</summary>
              {b.recordings.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </details>
          )}
        </>
      )
    case 'tools':
      return (
        <>
          <strong>
            施工工具 · {b.workMode === 'hand' ? '手工' : b.workMode === 'drill' ? '电钻优先' : '铆接优先'}
          </strong>
          <p>
            每道工序只用一种工具。耗材用尽或型号不合时改用手工。{g.inventory.M01 ? '电钻剩 ' + b.drill + ' 次。' : ''}
            {g.inventory.M06 ? '铆钉剩 ' + b.rivets + ' 组。' : ''}
          </p>
          <p>
            {Object.keys(b.wear)
              .filter((id) => condition(g, id as keyof typeof items) < 100)
              .map((id) => items[id as keyof typeof items].name + ' ' + condition(g, id as keyof typeof items) + '%')
              .join(' · ') || '目前没有损耗。'}
          </p>
        </>
      )
    case 'transport':
      return (
        <>
          <strong>
            {b.garage ? '私人车库' : lot.parking ? '院内停车位' : '无室外车位'}　
            {g.inventory.bike ? '胎压 ' + b.tire + ' / 6' : '没有自行车'}　
            {onSite(g, 'T06') ? '三轮车余 ' + b.trike + ' 趟' : ''}
          </strong>
          <p>
            默认{b.haul === 'auto' ? '步行或骑行' : b.haul === 'cart' ? '折叠搬运车' : '电动三轮车'}
            。可在出行前换车，选择途经点避开便桥。轮胎慢漏气后速度下降，破损时需先修补。
          </p>
        </>
      )
    case 'comfort':
      return (
        <>
          <strong>
            遮光 {b.curtain} / 2 面　清洁间隔 {b.dirty} / 4 夜　营地灯可用 {b.lantern} 夜
          </strong>
          <p>每天清洁要用 1 份原水。应急坐便器可节水，需定期换袋。注意开灯引来的动静和高温给精神带来的压力。</p>
        </>
      )
  }
}
function ActionRow({ op, send }: { op: Operation; send: Send }) {
  return (
    <div className="op-row">
      <div>
        <strong>{op.label}</strong>
        <span>{op.detail}</span>
        <div className="op-meta">
          {!!op.time && <Cost time={op.time} energy={op.energy} />}
          {op.watts > 0 && (
            <span>
              <Zap size={13} />
              {op.watts} 格
            </span>
          )}
          {op.noise > 0 && <span>噪声 +{op.noise}</span>}
          {entries(op.need).length > 0 && <span>{describeBag(op.need)}</span>}
        </div>
        {op.blocked && <small>{op.blocked}</small>}
      </div>
      <button
        className={'btn small' + (!op.code.startsWith('remove:') ? ' gold' : '')}
        disabled={!!op.blocked}
        aria-label={op.label + (op.device ? devices[op.device].name : '')}
        onClick={() => send({ type: 'operate', code: op.code })}
      >
        {['安装', '收起', '暂停运行', '恢复运行'].includes(op.label) ? op.label : '执行'}
        <ChevronRight size={14} />
      </button>
    </div>
  )
}
export function Chores({ g, send }: Pick<Actions, 'g' | 'send'>) {
  if (!inCrisis(g) || !g.home.source) return null
  const summary = dailyChores(g)
  if (!summary.actions.length) return null
  return (
    <div className="chores-box">
      <div>
        <b>{summary.actions.join(' · ')}</b>
        <span>
          完成后预计产粮 {summary.preview.food} 份、净水 {summary.preview.water} 份
        </span>
        <span>
          <Cost time={summary.time} energy={summary.energy} />
          {!!summary.noise && '　噪声 +' + summary.noise}
        </span>
      </div>
      <button className="btn small" onClick={() => send({ type: 'operate', code: 'routine' })}>
        日常打理
      </button>
    </div>
  )
}
export function Workshop({
  g,
  send,
  open,
  initial,
  target,
  build,
}: Actions & { initial: SectionKey; target?: DeviceId; build: () => void }) {
  const [tab, set] = useState(initial)
  const activeCard = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (target) activeCard.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [target])
  const [shelved, show] = useState(false)
  const place = space(g),
    plan = farmPlan(g),
    post = inCrisis(g)
  const available = operations(g).filter((o) => o.key === tab)
  const ids = deviceIds.filter((id) => groupKey[id[0]] === tab)
  const owned = ids.filter((id) => g.inventory[id])
  return (
    <div className="workshop">
      <div className="systems">
        <span>
          <Warehouse size={16} />
          占地{' '}
          <b>
            {place.used}/{place.max}
          </b>
        </span>
        <span>
          <BatteryCharging size={16} />
          储电 <b>{energyLeft(g)} 格</b>
        </span>
        <span>
          <Droplets size={16} />
          原水 <b>{g.home.raw} 份</b>
        </span>
        <span>
          <Carrot size={16} />
          {post ? '今晚' : '预计'}产出{' '}
          <b>
            食物 {plan.food} · 水 {plan.water}
          </b>
        </span>
      </div>
      <div className="work-layout">
        <nav aria-label="设施分区">
          {keys.map((k) => {
            const Icon = icons[k]
            const count = deviceIds.filter((id) => groupKey[id[0]] === k && g.inventory[id]).length
            return (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => {
                  set(k)
                  show(false)
                }}
              >
                <Icon size={17} />
                {sections[k]}
                {count > 0 && <b>{count}</b>}
              </button>
            )
          })}
        </nav>
        <section>
          {(tab === 'water' || tab === 'garden') && <Chores g={g} send={send} />}
          <div className="op-summary">
            <Summary g={g} tab={tab} />
            {['water', 'garden', 'power', 'kitchen', 'security'].includes(tab) && (
              <button className="quiet" onClick={build}>
                查看基础工程 <ChevronRight size={14} />
              </button>
            )}
          </div>
          {available
            .filter((o) => !o.device || !owned.includes(o.device))
            .map((op) => (
              <ActionRow key={op.code} op={op} send={send} />
            ))}
          {owned.map((id) => {
            const d = devices[id],
              actions = available.filter((o) => o.device === id)
            const operating = active(g, id),
              fixed = onSite(g, id)
            return (
              <article
                key={id}
                data-device={id}
                ref={id === target ? activeCard : undefined}
                className={id === target ? 'device-card selected-device' : 'device-card'}
              >
                <div>
                  <ItemIcon id={id} />
                  <h3>{d.name}</h3>
                  <small>{id}</small>
                  <span className={operating ? 'good' : 'gold'}>
                    {fixed ? (operating ? '已安装' : '已停机') : d.slots < 0 ? '随身' : '待安装'}
                  </span>
                </div>
                <p>{d.effect}</p>
                {actions.map((op) => (
                  <ActionRow key={op.code} op={op} send={send} />
                ))}
                {!actions.length && <p className="hint">{d.condition}</p>}
              </article>
            )
          })}
          <button className="op-more" onClick={() => show(!shelved)} aria-expanded={shelved}>
            {shelved ? '收起' : '查看'}未持有设备与获取线索 <span>{ids.length - owned.length}</span>
          </button>
          {shelved &&
            ids
              .filter((id) => !owned.includes(id))
              .map((id) => {
                const d = devices[id],
                  included = g.pool.includes(id)
                const vendor = [d.store, 'online' as const].find((k) =>
                  g.shops[k].offers.some((o) => o.id === id && o.count > 0)
                )
                return (
                  <div key={id} className="op-row">
                    <div>
                      <strong>{d.name}</strong>
                      <span>{d.effect}</span>
                      <small>
                        {!included
                          ? '本局未入池'
                          : post
                            ? '搜寻　' + d.search
                            : '可在' + (d.store === 'market' ? '市场' : '五金店') + '或网购寻找'}
                      </small>
                    </div>
                    {!post && vendor && (
                      <button className="btn small" onClick={() => open({ kind: 'shop', shop: vendor, query: d.name })}>
                        去采购
                      </button>
                    )}
                  </div>
                )
              })}
        </section>
      </div>
    </div>
  )
}
