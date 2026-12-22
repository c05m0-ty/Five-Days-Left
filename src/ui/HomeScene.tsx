import { cue } from '../art/feedback'
import { groupKey, type SectionKey } from '../game/operations'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  Armchair,
  Backpack,
  BedDouble,
  BookOpenText,
  Boxes,
  ChevronDown,
  ClipboardList,
  CookingPot,
  DoorOpen,
  Droplets,
  Fence,
  Flower2,
  Hammer,
  Laptop,
  Radio,
  Refrigerator,
  Shield,
  Shirt,
  ShoppingCart,
  Sprout,
  Warehouse,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import {
  anchors,
  garagePreview,
  drawInterior,
  outsideCount,
  placements,
  rooms,
  roomTitle,
  type Room,
} from '../art/interior'
import { type PlanId, projects, items } from '../game/items'
import { condition } from '../game/homestead'
import { integrity } from '../game/construction'
import { inCrisis, supply } from '../game/rules'
import { findScene } from '../game/events'
import { clockSeconds } from '../game/time'
import { tone } from '../audio'
import { Walkable } from './Actor'
import { cssVars, type Actions, type Panel } from './common'
import type { Game } from '../game/state'

const glyphs = { living: Armchair, kitchen: CookingPot, studio: BedDouble, yard: Sprout }
export function RoomTabs({ g, room, setRoom }: { g: Game; room: Room; setRoom: (r: Room) => void }) {
  return (
    <nav className="room-tabs" aria-label="切换房间">
      {rooms.map((k) => {
        const Icon = glyphs[k]
        return (
          <button
            key={k}
            aria-pressed={room === k}
            onClick={() => {
              setRoom(k)
              tone('step')
            }}
          >
            <Icon size={16} />
            {roomTitle(k, g.config.region)}
          </button>
        )
      })}
    </nav>
  )
}
export function ScenePin({
  name,
  icon: Icon,
  x,
  y,
  w = 12,
  h = 16,
  onClick,
  hint,
  children,
  emphasis = false,
  disabled = false,
}: {
  name: string
  icon: LucideIcon
  x: number
  y: number
  w?: number
  h?: number
  onClick: () => void
  hint?: string
  children?: ReactNode
  emphasis?: boolean
  disabled?: boolean
}) {
  return (
    <button
      className={'scene-pin' + (emphasis ? ' important' : '')}
      type="button"
      title={hint || name}
      aria-label={name}
      onClick={onClick}
      disabled={disabled}
      style={{ left: x + '%', top: y + '%', width: w + '%', height: h + '%' }}
    >
      <span className="pin-chip">
        <Icon size={15} />
        <b>{name}</b>
        {children}
      </span>
      <i className="pin-joint" />
    </button>
  )
}
type Props = Actions & { room: Room; showMap: () => void; motion: boolean; paused: boolean }
export function HomeScene({ g, open, send, showMap, room, motion, paused }: Props) {
  const region = g.config.region,
    idx = rooms.indexOf(room),
    post = inCrisis(g)
  const garage = g.home.garage ? garagePreview[region] : null
  const a = anchors[region],
    loc = placements(region)
  const canvas = useRef<HTMLCanvasElement>(null)
  // The immutable reducer preserves world/home identities on ordinary ticks. A paused
  // dialog or the ticking clock should not repaint inventory props every frame.
  useLayoutEffect(() => {
    const c = canvas.current!.getContext('2d')!
    c.imageSmoothingEnabled = false
    drawInterior(c, g, room)
  }, [g.home, g.built, g.inventory, g.weather, g.gear, g.noise, g.event?.id, g.day, room])
  const hunger = supply(g, 'food'),
    water = supply(g, 'water')
  const pin = (
    label: string,
    Icon: LucideIcon,
    x: number,
    y: number,
    action: Panel | (() => void),
    hint?: string,
    w?: number,
    h?: number
  ) => (
    <ScenePin
      name={label}
      icon={Icon}
      x={x}
      y={y}
      w={w}
      h={h}
      onClick={() => (typeof action === 'function' ? action() : open(action))}
      hint={hint}
    />
  )
  const base = (tab: 'build' | 'inventory' | 'rest' | 'workshop', query?: string, section?: SectionKey): Panel => ({
    kind: 'base',
    tab,
    query,
    section,
  })
  const event = g.event?.id
  const effects = event ? cue(event).effect : null
  const hour = clockSeconds(g.seconds) / 3600
  const dark = g.battle?.place === 'home' ? 0.56 : Math.max(0, Math.min(0.5, (hour - 16) / 12))
  const equipment = g.home.mounted.filter(
    (k) =>
      ({ P: 'studio', M: 'studio', F: 'kitchen', W: 'yard', A: 'yard', S: 'living', H: 'studio', T: 'yard' })[k[0]] ===
      room
  )
  const [details, inspect] = useState(
    () => equipment.length < 5 && !window.matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)').matches
  )
  return (
    <div
      className={
        'scene-frame interior ' + room + ' ' + region + (post ? ' after' : '') + (effects ? ' event-' + effects : '')
      }
      data-room={room}
      data-region={region}
      data-threat={outsideCount(g)}
      style={cssVars({
        '--dusk': dark,
        '--window-x': (a.window[0] + a.window[2] * 0.76) / 3.84 + '%',
        '--door-x': a.door[0] / 3.84 + '%',
        '--door-y': a.door[1] / 2.56 + '%',
        '--door-w': a.door[2] / 3.84 + '%',
        '--door-h': a.door[3] / 2.56 + '%',
        '--garden-x': a.plot / 3.84 + '%',
      })}
    >
      <Walkable
        g={g}
        disabled={paused}
        motion={motion}
        minY={room === 'studio' ? 82 : room === 'kitchen' ? 79 : room === 'living' ? 76 : 72}
        minX={room === 'studio' ? 26 : room === 'yard' ? (region === 'city' ? 18 : 36) : 5}
        maxX={room === 'yard' && !post ? 78 : 94}
        initialX={room === 'studio' ? 55 : room === 'living' ? 57 : 50}
      >
        <div className="room-art" aria-hidden>
          <div
            className={'room-sheet sheet-' + region}
            style={{
              backgroundPosition: (idx % 2 ? '100%' : '0%') + ' ' + (idx >= 2 ? '100%' : '0%'),
            }}
          />
          <canvas ref={canvas} width={384} height={256} className="room-props" />
        </div>
        <div className="room-dusk" aria-hidden />
        <span className="room-atmosphere" data-weather={g.weather} />
        {(room === 'living' || room === 'studio') &&
          (g.weather === 'rain' || g.weather === 'fog' || g.weather === 'heat') && (
            <span
              className={`window-${g.weather}-overlay`}
              aria-hidden
              style={
                room === 'living'
                  ? {
                      left: a.window[0] / 3.84 + '%',
                      top: a.window[1] / 2.56 + '%',
                      width: a.window[2] / 3.84 + '%',
                      height: a.window[3] / 2.56 + '%',
                    }
                  : {
                      left: a.bedWindow / 3.84 + '%',
                      top: (46 / 256) * 100 + '%',
                      width: (66 / 384) * 100 + '%',
                      height: (60 / 256) * 100 + '%',
                    }
              }
            />
          )}
        {effects && (
          <span className={'room-effect ' + effects} aria-hidden title={findScene(event!).title}>
            <i />
            <i />
            <i />
          </span>
        )}
        {room === 'living' ? (
          <>
            {pin('出门', DoorOpen, (a.door[0] + a.door[2] / 2) / 3.84, 48, showMap, '查看街区道路与周边地点', 16, 45)}
            {pin(
              post ? '窗外 ' + outsideCount(g) : '查看窗外',
              Shield,
              (a.window[0] + a.window[2] / 2) / 3.84,
              21,
              { kind: 'status' },
              post ? '查看夜间威胁与当前防线' : '查看住所储备、行动记录和生存目标',
              25,
              17
            )}
            {pin('沙发小憩', Armchair, 38, 57, base('rest'), '休息、翻找物资或蓄水', 23, 22)}
            {pin(
              post ? '生存目标' : '电脑桌',
              post ? ClipboardList : Laptop,
              a.desk / 3.84,
              43,
              post ? { kind: 'goals' } : { kind: 'shop', shop: 'online' },
              post ? '查看生存目标' : '使用电脑网购下单',
              18,
              23
            )}
            {pin('储物架', Boxes, 92, 30, base('inventory'), '查看物资仓库', 13, 31)}
          </>
        ) : room === 'kitchen' ? (
          <>
            {pin(
              '冰箱',
              Refrigerator,
              (a.fridge[0] + a.fridge[2] / 2) / 3.84,
              43,
              base('inventory', '饮水'),
              '饮水 ' + water + ' 份',
              15,
              53
            )}
            {pin(
              post ? '净水' : '蓄水',
              Droplets,
              40,
              46,
              post ? base('workshop', undefined, 'water') : base('rest'),
              '管理蓄水容器和水源',
              17,
              18
            )}
            {pin(
              post ? '准备晚餐' : '检查灶台',
              CookingPot,
              68,
              40,
              post ? { kind: 'ration' } : base('workshop', undefined, 'kitchen'),
              '按份选餐或管理食物保藏',
              20,
              18
            )}
            {pin('食品架', Warehouse, 90, 30, base('inventory', '食物'), '食物 ' + hunger + ' 份', 17, 36)}
            <span className="stock-caption" style={{ left: '10%' }}>
              水 {water} 份
            </span>
            <span className="stock-caption" style={{ left: '90%' }}>
              粮 {hunger} 份
            </span>
          </>
        ) : room === 'studio' ? (
          <>
            {pin('床铺', BedDouble, 12, 60, base('rest'), '短暂休息', 20, 24)}
            {pin('衣柜', Shirt, region === 'suburb' ? 39 : 31, 40, { kind: 'gear' }, '穿戴护具和背包', 14, 36)}
            {pin('工作台', Hammer, 80, 39, base('build'), '查看分阶段施工图', 25, 30)}
            {pin('工具箱', Wrench, 87, 62, base('workshop', undefined, 'tools'), '检修工具与设备', 18, 12)}
            {pin('日记', BookOpenText, 55, 23, { kind: 'guide', tab: 'log' }, '查看行动记录')}
          </>
        ) : (
          <>
            {pin(
              '菜地',
              Flower2,
              region === 'suburb' ? 22 : 12,
              67,
              base('workshop', undefined, 'garden'),
              g.home.beds.length + ' 个种植位',
              22,
              23
            )}
            {pin(region === 'city' ? '护栏' : '院墙', Fence, 43, 44, base('build'), '建设围栏与防御', 22, 25)}
            {pin(
              g.home.garage ? '车库' : '工具角',
              Wrench,
              garage ? (garage[0] + garage[2] / 2) / 3.84 : 81,
              garage ? (garage[1] + garage[3] * 0.48) / 2.56 : 32,
              base('workshop', undefined, g.home.garage ? 'transport' : 'power'),
              g.home.garage ? '管理运输与载具' : '管理设施与电力',
              20,
              19
            )}
            {pin('水槽', Droplets, 88, 61, base('workshop', undefined, 'water'), '查看水源与净化情况', 22, 17)}
          </>
        )}
        {g.built
          .filter((k) => loc[k].room === room)
          .map((id) => {
            const pt = loc[id],
              n = integrity(g, id),
              name = projects[id].name
            return (
              <button
                data-plan={id}
                key={id}
                className={'durability' + (n < 40 ? ' worn' : '')}
                style={{ left: pt.x / 3.84 + '%', top: pt.y / 2.56 + '%' }}
                aria-label={name + ' · 耐久 ' + n + '%'}
                title={name + ' · 耐久 ' + n + '%'}
                onClick={() => open({ kind: 'base', tab: 'build', plan: id as PlanId })}
              >
                <i style={{ width: n + '%' }} />
                <span>{n}%</span>
              </button>
            )
          })}
        {!!equipment.length && (
          <div className="mounted" data-fixed>
            <button onClick={() => inspect(!details)} aria-expanded={details}>
              <Radio size={14} /> 已安装 {equipment.length}
              <ChevronDown size={14} aria-hidden className="fold-marker" />
            </button>
            {details &&
              equipment.map((k) => (
                <button
                  key={k}
                  title={items[k].name}
                  onClick={() => open({ kind: 'base', tab: 'workshop', section: groupKey[k[0]], device: k })}
                >
                  <Wrench size={12} />
                  <span>{items[k].name}</span>
                  <b>{condition(g, k)}%</b>
                </button>
              ))}
          </div>
        )}
        <span data-fixed className="move-hint">
          <i />
          点击地面移动　·　WASD
        </span>
        {room === 'living' && (
          <button
            className="kit-hook"
            title="查看随身装备"
            onClick={() => open({ kind: 'gear' })}
            aria-label="随身装备"
            style={{ left: a.coat / 3.84 + '%' }}
          >
            <Backpack size={16} />
          </button>
        )}
        {room === 'living' && !post && !!g.orders.length && (
          <button className="order-tag" onClick={() => open({ kind: 'shop', shop: 'orders' })}>
            <ShoppingCart size={14} /> 在途 {g.orders.length}
          </button>
        )}
        {room === 'kitchen' && !post && !g.filled && g.inventory.bucket && (
          <button className="fill-tag" onClick={() => send({ type: 'fill' })}>
            接满水桶
          </button>
        )}
      </Walkable>
    </div>
  )
}
export function SceneSounds({ g, muted }: { g: Game; muted: boolean }) {
  useEffect(() => {
    if (!g.event || muted) return
    tone(cue(g.event.id).sound)
  }, [g.event?.id, muted])
  return null
}
