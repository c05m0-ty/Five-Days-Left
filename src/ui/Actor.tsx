import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { equipped, infected, type Enemy } from '../game/combat'
import type { Game } from '../game/state'
import { clamp } from '../game/random'
import { tone } from '../audio'
import { cssVars } from './common'

// Pixel puppet, drawn at an integer grid. Arms, boots, hair, outerwear and pack use individual layers.
export function Actor({ g, foe }: { g: Game; foe?: Enemy }) {
  const face = g.hero.face
  const suit = equipped(g, 'suit'),
    bag = equipped(g, 'bag')
  const skin = foe ? '#919977' : '#f0b578'
  const shade = foe ? '#535f49' : '#c87853'
  const hair = foe ? '#393331' : ['#392a27', '#402630', '#4e3123', '#46282a', '#242531', '#38272d'][face]
  const coat = foe
    ? infected[foe].color
    : suit
      ? '#748178'
      : ['#ac6230', '#b3553e', '#5c766a', '#65838e', '#a07632', '#a34639'][face]
  const ink = '#251e22'
  const long = face % 2 && !foe
  return (
    <svg viewBox="0 0 32 50" aria-hidden className={'actor' + (foe ? ' foe' : '')} shapeRendering="crispEdges">
      <path fill="#16141885" d="M5 46h22v3H5zM2 47h28v1H2z" />
      <g className="actor-body">
        {[0, 1].map((i) => (
          <g key={i} className={'leg leg-' + i}>
            <path fill={ink} d={i ? 'M16 29h7v14h2v2h2v3H16z' : 'M9 28h7v16h3v4H8v-5h1z'} />
            <path fill={foe ? '#473f3b' : '#44525c'} d={i ? 'M17 31h5v11h-5z' : 'M10 31h5v11h-5z'} />
            <path fill="#5e6f73" d={i ? 'M20 33h2v5h-2z' : 'M12 33h3v3h-3z'} />
            <path fill="#8c5635" d={i ? 'M17 42h5v2h3v2h-8z' : 'M9 42h6v2h2v2H9z'} />
          </g>
        ))}
        <g className="torso">
          <path fill={ink} d="M10 17h13v3h2v9h-2v5H8V21h2z" />
          <g className="swing far-arm">
            <path fill={ink} d="M20 18h5v3h2v7h2v6h-7z" />
            <path fill={coat} d="M21 20h3v2h2v6h-4z" />
            <path fill={skin} d="M24 29h3v4h-3z" />
          </g>
          <path fill={coat} d="M11 18h9v2h3v10H10V20h1z" />
          <path fill="#100f1950" d="M10 24h9v6h-9z" />
          <path fill="#ebbc73" d="M19 21h1v9h-1z" />
          <path fill="#714730" d="M10 30h13v2H10z" />
          <path fill="#e6b55d" d="M18 30h3v2h-3z" />
          <path fill={foe ? '#7e372b' : '#d58645'} d="M11 17h11v3H11zM17 20h3v3h-2z" />
          {suit && !foe && (
            <>
              <path fill={ink} d="M11 21h6v8h-6zM20 21h4v8h-4z" />
              <path fill="#978860" d="M12 23h4v4h-4zM21 23h2v4h-2z" />
            </>
          )}
          {bag && !foe && (
            <>
              <path fill={ink} d="M4 18h7v15H2V21h2z" />
              <path fill="#90844e" d="M5 20h5v11H4v-7h1z" />
              <path fill="#514934" d="M4 25h5v2H4z" />
              <path fill="#e8bc67" d="M6 25h1v2H6z" />
            </>
          )}
          <g className="swing near-arm">
            <path fill={ink} d="M8 20h6v3h1v6h1v6H9v-2H7V22h1z" />
            <path fill={coat} d="M9 21h4v3h1v5H9z" />
            <path fill="#ffdd937a" d="M9 22h3v2H9z" />
            <path fill={skin} d="M10 30h4v4h-4z" />
            <path fill={shade} d="M10 33h3v1h-3z" />
          </g>
          <g className="head">
            {long && <path fill={hair} stroke={ink} d="M7 8h6v9h-2v5H6v-7h1z" />}
            <path fill={ink} d="M12 1h10v2h3v3h2v9h-2v3H12v-2H9v-3H7V6h2V3h3z" />
            <path fill={skin} d="M12 7h13v9h-3v1h-6v-2h-6v-4h2z" />
            <path fill={shade} d="M13 10h2v5h3v1h-4v-2h-3v-2h2zM23 13h2v1h-2z" />
            <path fill={hair} d="M12 2h9v2h3v2h2v3h-4V7h-2v2h-4v3h-2v-2h-4v2H8V7h2V4h2z" />
            <path fill={foe ? '#626346' : '#976042'} d="M12 4h8v1h-5v1h-4V5h1z" />
            <path fill={ink} d="M18 10h2v3h-2zM24 10h1v3h-1zM20 15h3v1h-3z" />
            <path fill={foe ? '#ff5a39' : '#fff1cf'} d="M18 10h1v1h-1zM24 10h1v1h-1z" />
            {foe && <path fill="#8e372b" d="M17 15h5v2h-3v2h-2zM20 2h4v3h-4zM14 23h3v4h-3z" />}
            {!foe && g.inventory.helmet && g.battle && (
              <path fill="#4c5552" stroke="#211e24" d="M7 9V5h3V2h13v2h3v6H12v5H7z" />
            )}
          </g>
        </g>
      </g>
    </svg>
  )
}

export function Walkable({
  g,
  disabled,
  children,
  minY = 76,
  minX = 7,
  maxX = 93,
  initialX = 50,
  motion = true,
}: {
  g: Game
  disabled: boolean
  children: ReactNode
  minY?: number
  minX?: number
  maxX?: number
  initialX?: number
  motion?: boolean
}) {
  const [pos, move] = useState({ x: initialX, y: 87, facing: 1, moving: false, ms: 0 })
  const timer = useRef(0)
  const at = useRef(pos)
  function walk(x: number, y: number, keyboard = false) {
    const old = at.current
    x = clamp(x, minX, maxX)
    y = clamp(y, minY, 96)
    const d = Math.hypot((x - old.x) * 1.5, y - old.y)
    if (d < 0.2) return
    const ms = motion ? (keyboard ? 120 : Math.round(clamp(d * 9, 150, 810))) : 0
    const next = { x, y, facing: x === old.x ? old.facing : x > old.x ? 1 : -1, moving: !!ms, ms }
    at.current = next
    move(next)
    if (!old.moving) tone('step')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      at.current = { ...at.current, moving: false }
      move(at.current)
    }, ms + 40)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (disabled) return
    function keys(e: KeyboardEvent) {
      if (
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        (e.target as Element)?.matches('input,select,textarea,[contenteditable]')
      )
        return
      const dx = Number(['KeyD', 'ArrowRight'].includes(e.code)) - Number(['KeyA', 'ArrowLeft'].includes(e.code))
      const dy = Number(['KeyS', 'ArrowDown'].includes(e.code)) - Number(['KeyW', 'ArrowUp'].includes(e.code))
      if (dx || dy) {
        e.preventDefault()
        walk(at.current.x + dx * (e.repeat ? 2 : 4), at.current.y + dy * (e.repeat ? 1 : 3), true)
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [disabled, minY, minX, maxX, motion])
  function aim(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || (e.target as Element).closest('[data-fixed]')) return
    const b = e.currentTarget.getBoundingClientRect()
    walk(((e.clientX - b.left) / b.width) * 100, ((e.clientY - b.top) / b.height) * 100)
  }
  return (
    <div className="walkable" onPointerDownCapture={aim}>
      {children}
      <div
        className={'walker' + (pos.moving ? ' walking' : '')}
        data-actor={g.hero.name}
        style={cssVars({
          left: pos.x + '%',
          top: pos.y + '%',
          '--face': pos.facing,
          '--depth': 0.94 + (pos.y - minY) * 0.005,
          '--walk': pos.ms + 'ms',
        })}
      >
        <Actor g={g} />
      </div>
    </div>
  )
}
