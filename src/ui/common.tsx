import type { DeviceId } from '../game/devices'
import type { PlanId } from '../game/items'
import type { SectionKey } from '../game/operations'
import { duration } from '../game/time'
import { createContext, useContext, useEffect, useRef, type ReactNode, type CSSProperties } from 'react'
import {
  AlertTriangle,
  Dices,
  Hammer,
  PackageCheck,
  ShoppingBag,
  Sparkles,
  Timer,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { classifyFeedback } from '../game/uiHelpers'
import { perks, type Hero, type PlaceId } from '../game/world'
import { type Action, type Game, type Shop } from '../game/state'
import type { Way } from '../game/navigation'
import { PixelIcon } from './icons'

export const ExitReviewContext = createContext<(() => void) | undefined>(undefined)
export type Panel =
  | { kind: 'shop'; shop: Shop | 'orders'; query?: string; way?: Way; basket?: boolean }
  | {
      kind: 'base'
      tab: 'inventory' | 'build' | 'rest' | 'workshop'
      query?: string
      section?: SectionKey
      device?: DeviceId
      plan?: PlanId
    }
  | { kind: 'place'; place: PlaceId }
  | { kind: 'guide'; tab?: 'play' | 'items' | 'log' }
  | { kind: 'status'; focus?: 'overview' | 'hp' | 'stamina' | 'mind' }
  | {
      kind:
        | 'gear'
        | 'localJob'
        | 'searchZone'
        | 'settings'
        | 'pause'
        | 'closeDay'
        | 'ration'
        | 'sites'
        | 'growth'
        | 'retire'
        | 'jobs'
        | 'prepare'
        | 'goals'
        | 'newGame'
        | 'atlas'
    }
export type Open = (p: Panel | null) => void
export type Send = (a: Action) => void
export interface Actions {
  g: Game
  send: Send
  open: Open
}
export const cash = (n: number) => '¥ ' + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
export const signed = (n: number) => (n >= 0 ? '+' + n : String(n))
export const IncidentContext = createContext<ReactNode>(null)
export const NoticeContext = createContext<Game['notice']>(null)
export function Notification() {
  const n = useContext(NoticeContext)
  if (!n) return null
  const fb = classifyFeedback(n.text, n.tone)
  const Icon =
    fb.kind === 'build'
      ? Hammer
      : fb.kind === 'trade'
        ? ShoppingBag
        : fb.kind === 'loot'
          ? PackageCheck
          : fb.kind === 'warn'
            ? AlertTriangle
            : Sparkles
  if (!fb.isRich) {
    return (
      <div className={'notification ' + n.tone} key={n.id} role="status">
        {n.text}
      </div>
    )
  }
  return (
    <div className={'notification rich ' + n.tone} key={n.id} role="status">
      <span className="notice-icon" aria-hidden="true">
        <Icon size={17} />
      </span>
      <span className="notice-body">
        <span className="notice-text">{n.text}</span>
        {fb.tags.length > 0 && (
          <span className="notice-tags">
            {fb.tags.map((tag) => (
              <em key={tag}>{tag}</em>
            ))}
          </span>
        )}
      </span>
    </div>
  )
}
export function Section({ title, right, icon: Icon }: { title: string; right?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="section-title">
      <h3>
        {Icon ? <Icon size={18} /> : <i />}
        {title}
      </h3>
      {right}
    </div>
  )
}
export function Cost({ time, energy }: { time: number; energy?: number }) {
  return (
    <span className="cost">
      <span className="cost-part">
        耗时 <Timer size={14} /> {duration(time)}
      </span>
      {!!energy && (
        <>
          <span className="cost-sep" aria-hidden="true">
            ·
          </span>
          <span className="cost-part">
            体力 <Zap size={14} /> −{energy}
          </span>
        </>
      )}
    </span>
  )
}

export function Portrait({ hero }: { hero: Hero }) {
  return (
    <div
      className="portrait"
      role="img"
      aria-label={hero.name + '头像'}
      style={{
        backgroundPosition: `${(hero.face % 3) * 50}% ${hero.face > 2 ? 100 : 0}%`,
      }}
    />
  )
}

export function HeroCard({
  hero,
  reroll,
  nutrition,
}: {
  hero: Hero
  reroll?: () => void
  nutrition?: Game['nutrition']
}) {
  const perk = perks[hero.perk]
  return (
    <div className={'hero-card' + (!reroll ? ' compact' : '')}>
      {reroll && (
        <Section
          title="幸存者"
          right={
            <button className="quiet dice-btn" onClick={reroll} aria-label="重新随机幸存者">
              <Dices size={17} />
              换一位
            </button>
          }
        />
      )}
      <div className="hero-info">
        <Portrait hero={hero} />
        <div className="hero-data">
          <div className="hero-name">
            <b>{hero.name}</b>
            <span>{hero.age} 岁</span>
            <i>{perk.name}</i>
          </div>
          <div className="perk-text">{perk.text}</div>
        </div>
      </div>
      <div className="status-bars">
        {(
          [
            ['hp', '健康', 'heart'],
            ['stamina', '体力', 'energy'],
            ['mind', '精神', 'mind'],
          ] as const
        ).map(([key, text, icon]) => (
          <div className={'status ' + key} key={key}>
            <PixelIcon name={icon} />
            <span>{text}</span>
            <div
              role="meter"
              aria-label={text}
              aria-valuemin={0}
              aria-valuemax={
                key === 'mind' ? nutrition?.maxMind || 100 : key === 'stamina' ? nutrition?.maxStamina || 100 : 100
              }
              aria-valuenow={hero[key]}
              className="meter"
            >
              <i style={{ width: hero[key] + '%' }} />
            </div>
            <span className="number">
              <b>{hero[key]}</b>
              <small>
                /{key === 'mind' ? nutrition?.maxMind || 100 : key === 'stamina' ? nutrition?.maxStamina || 100 : 100}
              </small>
            </span>
          </div>
        ))}
      </div>
      <div className="need-line">
        <span>每日需求</span>
        <span>
          <PixelIcon name="food" size={18} />
          食物 <b>{hero.food}</b> 份
        </span>
        <span>
          <PixelIcon name="water" size={18} />
          饮水 <b>2</b> 份
        </span>
      </div>
    </div>
  )
}

export function Modal({
  title,
  eyebrow,
  icon: Icon,
  children,
  footer,
  close,
  size = 'md',
  className = '',
}: {
  title: string
  eyebrow?: ReactNode
  icon?: LucideIcon
  children: ReactNode
  footer?: ReactNode
  close?: () => void
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const alert = useContext(IncidentContext)
  const exitReview = useContext(ExitReviewContext)
  useEffect(() => {
    const node = dialog.current!
    if (!node.open) node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      className={'modal ' + size + ' ' + className}
      aria-label={title}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return
        const box = e.currentTarget.getBoundingClientRect()
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close?.()
      }}
    >
      <header className="modal-heading">
        <div>
          <h2>
            {Icon && <Icon size={22} />}
            {title}
          </h2>
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        </div>
        <Notification />
        {!close && exitReview && (
          <button className="exit-review" type="button" onClick={exitReview}>
            退出片段
          </button>
        )}
        {close && (
          <button className="icon-btn" onClick={close} aria-label="关闭" title="关闭 (Esc)">
            <X size={20} />
          </button>
        )}
      </header>
      <div className="modal-body">{children}</div>
      {footer && <footer className="modal-actions">{footer}</footer>}
      {alert}
    </dialog>
  )
}

export function Tabs<K extends string>({
  options,
  value,
  set,
}: {
  options: { key: K; label: ReactNode; disabled?: boolean }[]
  value: K
  set: (k: K) => void
}) {
  return (
    <div className="tabs">
      {options.map((o) => (
        <button
          key={o.key}
          disabled={o.disabled}
          className={o.key === value ? 'active' : ''}
          onClick={() => set(o.key)}
          aria-pressed={o.key === value}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const cssVars = (values: Record<string, string | number>) => values as CSSProperties
