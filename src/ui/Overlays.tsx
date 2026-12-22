import { Status } from './Dashboard'
import { Gear } from './FieldHud'
import { Combat } from './Combat'
import { LocalJob } from './Jobs'
import { Preparation } from './Preparation'
import { Jobs } from './Jobs'
import { Growth, type GrowthActions } from './Growth'
import { playTime, rewards } from '../game/growth'
import { Goals } from './Goals'
import { useState } from 'react'
import { BookOpenText, CirclePause, House, Keyboard, Play, Settings, TriangleAlert, Volume2, Wind } from 'lucide-react'
import { dayText, timeText } from '../game/rules'
import { regions, type Config } from '../game/world'
import type { Game } from '../game/state'
import type { Preferences } from '../game/storage'
import { Modal, Tabs, type Open, type Panel, type Send } from './common'
import { Shop, type Carts } from './Shop'
import { Base } from './Base'
import { Guide } from './Guide'
import { MapGuide } from './TownMap'
import { Expedition, Place, Sites, ZoneSearch } from './Explore'
import { Night, Report, Result } from './Survive'

interface Props extends GrowthActions {
  saved: Game | null
  g: Game | null
  panel: Panel | null
  open: Open
  send: Send
  toSetup: () => void
  options: Preferences
  setOptions: (p: Preferences) => void
  storageOk: boolean
  start: (c?: Config) => void
  config: Config
  changeSeed: (seed: number) => void
}
export function Overlays({
  saved,
  profile,
  upgrade,
  g,
  panel,
  open,
  send,
  toSetup,
  options,
  setOptions,
  storageOk,
  start,
  config,
  changeSeed,
}: Props) {
  // The parent keys this component by day, so drafts survive checking the warehouse
  // but are discarded at the next restock.
  const [carts, setCarts] = useState<Carts>({})
  const [delivery, setDelivery] = useState<Partial<Record<keyof Carts, boolean>>>({})
  const close = () => open(null)
  if (panel?.kind === 'growth' && !g)
    return <Growth profile={profile} upgrade={upgrade} initial={config.region} close={close} />
  if (panel?.kind === 'retire' && g)
    return (
      <Modal
        title="结算本局？"
        icon={TriangleAlert}
        size="sm"
        close={close}
        footer={
          <>
            <button className="btn" onClick={close}>
              取消
            </button>
            <button className="btn primary" onClick={() => send({ type: 'retire' })}>
              确认结算
            </button>
          </>
        }
      >
        <p className="copy">
          已游玩 {playTime(g.elapsed)}，本局可获得 {rewards(g).shards}{' '}
          枚碎片。结算后不能再继续这局，宝石仅在通关时发放。
        </p>
      </Modal>
    )
  if (panel?.kind === 'atlas')
    return <MapGuide config={g?.config ?? config} setup={!g} changeSeed={changeSeed} close={close} />
  if (panel?.kind === 'guide') return <Guide g={g} open={open} initial={panel.tab} />
  if (panel?.kind === 'settings')
    return (
      <Modal size="sm" title="游戏设置" icon={Settings} close={close}>
        <div className="stack">
          <button className="setting-row" onClick={() => setOptions({ ...options, sound: !options.sound })}>
            <Volume2 size={19} />
            游戏音效 <span className={'toggle' + (options.sound ? ' on' : '')} />
          </button>
          <button className="setting-row" onClick={() => setOptions({ ...options, motion: !options.motion })}>
            <Wind size={19} />
            地图与界面动画 <span className={'toggle' + (options.motion ? ' on' : '')} />
          </button>
          <div className="speed-setting">
            <b>每日计时速度</b>
            <Tabs
              options={[1, 2, 4].map((n) => ({ key: String(n), label: n + '×' }))}
              value={String(options.speed)}
              set={(n) => setOptions({ ...options, speed: Number(n) })}
            />
            <p>1× 时每天 20 分钟。加速只影响自然流逝，处理突发事件和回合战斗时停表。</p>
          </div>
          <p className="hint">
            <Keyboard size={15} />
            空格暂停 · 1–6 快捷行动 · H 生存手册 · Esc 返回
          </p>
          {g && (
            <button className="btn" onClick={toSetup}>
              <House size={16} />
              保存并返回开局
            </button>
          )}
          <button className="btn primary" onClick={close}>
            完成
          </button>
        </div>
      </Modal>
    )
  if (panel?.kind === 'pause' && g)
    return (
      <Modal
        size="sm"
        title="游戏暂停"
        icon={CirclePause}
        close={close}
        eyebrow={`${regions[g.config.region].place} · ${dayText(g.day)} · 现在 ${timeText(g.seconds)}`}
      >
        <div className="stack">
          <button className="btn primary" onClick={close}>
            <Play size={17} fill="currentColor" />
            继续生存
          </button>
          <button className="btn" onClick={() => open({ kind: 'guide' })}>
            <BookOpenText size={17} />
            生存手册
          </button>
          <button className="btn" onClick={() => open({ kind: 'settings' })}>
            <Settings size={17} />
            游戏设置
          </button>
          <button className="btn" onClick={toSetup}>
            <House size={17} />
            保存并返回开局
          </button>
          <button className="quiet" onClick={() => open({ kind: 'retire' })}>
            提前结算本局
          </button>
          <p className="hint">
            已游玩 {playTime(g.elapsed)} · 结算可得 {rewards(g).shards} 枚碎片
          </p>
          <p className="hint">
            {import.meta.env.MODE === 'review'
              ? '独立验收 · 刷新后进度重置。'
              : storageOk
                ? '进度已自动保存在当前浏览器。'
                : '当前浏览器无法自动存档。'}
          </p>
        </div>
      </Modal>
    )
  if (panel?.kind === 'newGame')
    return (
      <Modal
        title="开始新的一局？"
        size="sm"
        icon={TriangleAlert}
        close={close}
        footer={
          <>
            <button className="btn" onClick={close}>
              返回
            </button>
            <button className="btn primary" onClick={() => start(config)}>
              确认开局
            </button>
          </>
        }
      >
        <p className="copy">
          将结算上一次存档{saved && '，获得 ' + rewards(saved).shards + ' 枚碎片'}。确认后旧局无法继续。
        </p>
      </Modal>
    )
  if (!g) return null
  const actions = { g, open, send }
  if (g.report) return <Report {...actions} />
  if (g.end) return <Result profile={profile} g={g} toSetup={toSetup} retry={() => start(g.config)} />
  if (g.battle) return <Combat {...actions} />
  if (g.awaitingMeal && !g.event) return <Night {...actions} closing />
  if (g.trip) return <Expedition {...actions} />
  switch (panel?.kind) {
    case 'status':
      return (
        <Modal title="人物与住所" size="sm" className="status-modal" close={close}>
          <Status g={g} open={open} />
        </Modal>
      )
    case 'gear':
      return <Gear {...actions} />
    case 'searchZone':
      return g.visit ? <ZoneSearch {...actions} /> : null
    case 'localJob':
      return g.visit ? (
        <Modal title="本地岗位" close={close}>
          <LocalJob {...actions} site={g.world.sites.find((s) => s.id === g.visit!.place)!} way={g.visit.way} />
        </Modal>
      ) : null
    case 'prepare':
      return <Preparation {...actions} carts={carts} setCarts={setCarts} />
    case 'jobs':
      return <Jobs {...actions} />
    case 'goals':
      return <Goals {...actions} />
    case 'shop':
      return (
        <Shop
          {...actions}
          carts={carts}
          setCarts={setCarts}
          delivery={delivery}
          setDelivery={setDelivery}
          initial={panel.shop}
          initialWay={panel.way}
          initialBasket={panel.basket}
          query={panel.query}
        />
      )
    case 'base':
      return (
        <Base
          {...actions}
          initial={panel.tab}
          initialQuery={panel.query}
          startPlan={panel.plan}
          startSection={panel.section}
          startDevice={panel.device}
        />
      )
    case 'sites':
      return <Sites {...actions} />
    case 'closeDay':
    case 'ration':
      return <Night {...actions} closing={panel.kind === 'closeDay'} />
    case 'place':
      return <Place {...actions} site={g.world.sites.find((s) => s.id === panel.place)!} />
    default:
      return null
  }
}
