import { duration } from '../game/time'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import {
  Check,
  CloudFog,
  CloudRain,
  Dices,
  Eye,
  EyeOff,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Minus,
  Plus,
  Quote,
  Sun,
  ThermometerSun,
  TriangleAlert,
  X,
} from 'lucide-react'
import { mapSurface, renderMap } from '../art/town'
import { animateTown } from '../art/live'
import { clamp } from '../game/random'
import {
  regions,
  weatherData,
  placeInfo,
  generateHero,
  type Site,
  type World,
  type Config,
  type Weather,
  type PlaceId,
} from '../game/world'
import { atlasFor } from '../game/map'
import { W, H, profiles } from '../game/land'
import { routeMenu, routesFor, fmtMeters, strategyNames } from '../game/navigation'
import type { Game } from '../game/state'
import { Compass, placeIcon } from './icons'
import { cssVars, Modal } from './common'
import { Itinerary, pointStyle } from './Journey'

interface MapProps {
  world: World
  config: Config
  g: Game | null
  crisis: boolean
  weather: Weather
  motion: boolean
  guardLevel: number
  shuffle?: () => void
  choose: (s: Site) => void
  atlasInfo: () => void
}
const WeatherGlyph = { clear: Sun, rain: CloudRain, fog: CloudFog, heat: ThermometerSun }
const initialCamera = { scale: 1, dx: 0, dy: 0 }
interface Camera {
  scale: number
  dx: number
  dy: number
}
function frame(b: DOMRect, c: Camera) {
  const scale = clamp(c.scale, 1, 4)
  const x = (b.width * (scale - 1)) / 2,
    y = (b.height * (scale - 1)) / 2
  return { scale, dx: clamp(c.dx, -x, x), dy: clamp(c.dy, -y, y) }
}
function focused(b: DOMRect, prev: Camera, n: number, x = 0, y = 0) {
  const scale = clamp(n, 1, 4),
    ratio = scale / prev.scale
  return frame(b, { scale, dx: x + (prev.dx - x) * ratio, dy: y + (prev.dy - y) * ratio })
}

// Position labels in screen pixels. On compact screens two neighbouring entrances
// can be closer than the combined label widths. Keep the pins clickable and only
// collapse the names that cannot fit. Zooming restores the full text.
function pinLayout(sites: Site[], size: { w: number; h: number }, scale: number, crisis: boolean, setup: boolean) {
  const width = size.w * scale,
    height = size.h * scale
  const small = size.w < 500 && scale < 1.3,
    compact = size.w < 680
  const mobile = window.matchMedia('(max-width:760px), (max-aspect-ratio:1/1)').matches
  const used: { x: number; bottom: number; w: number; h: number }[] = []
  return sites.map((site) => {
    const x = ((site.left + site.w / 2) / W) * width,
      y = (site.top / H) * height
    const textWidth = Math.ceil(
      site.name.length * (mobile ? 11 : 16) +
        (mobile ? 34 : 45) +
        (site.id !== 'home' && (crisis || site.scouted) ? 24 : 0)
    )
    let best = Infinity,
      answer = { short: small, dx: 0, dy: 1 }
    for (const short of small ? [true] : [false, true]) {
      const w = short ? 30 : textWidth,
        h = short ? 28 : mobile ? 26 : 36
      const top = scale > 1 ? 4 : mobile ? 38 : 64
      const controlTop = height - (mobile ? 141 : !setup && window.innerWidth <= 970 ? 280 : 199)
      const margin = y > controlTop - 12 ? (mobile ? 40 : 66) : 5
      const limit = small && setup ? height - 81 : height - 5
      const bottom = clamp(y + 1, top + h, limit)
      const center = clamp(x, w / 2 + 5, width - margin - w / 2)
      for (const dx of [0, -8, 8, -16, 16, -24, 24, -34, 34])
        for (const dy of [0, -10, 10, 20, -20, 30, -30, 39, -39]) {
          const px = center + dx,
            py = bottom + dy
          if (px < w / 2 + 4 || px > width - w / 2 - margin + 0.1 || py < top + h || py > limit) continue
          const cost = Math.abs(px - x) + Math.abs(py - bottom) + (short && !small ? (compact ? 13 : 26) : 0)
          if (cost >= best) continue
          if (
            used.some((p) => Math.abs(p.x - px) < (p.w + w) / 2 + 3 && py > p.bottom - p.h - 7 && py - h < p.bottom + 7)
          )
            continue
          best = cost
          answer = { short, dx: px - x, dy: py - y }
        }
    }
    used.push({
      x: x + answer.dx,
      bottom: y + answer.dy,
      w: answer.short ? 30 : textWidth,
      h: answer.short ? 28 : mobile ? 26 : 36,
    })
    return answer
  })
}

export function MapGuide({
  config,
  changeSeed,
  setup,
  close,
}: {
  config: Config
  changeSeed: (seed: number) => void
  setup: boolean
  close: () => void
}) {
  const a = atlasFor(config)
  const [seed, setSeed] = useState(String(config.seed))
  const valid = /^\d{1,6}$/.test(seed)
  const paved = a.crossings.filter((c) => !c.foot).length
  return (
    <Modal
      icon={MapIcon}
      title={regions[config.region].place + ' · ' + profiles[a.profile][0]}
      close={close}
      eyebrow={regions[config.region].name + '　/　地图编号 ' + a.seed}
    >
      <div className="stack map-guide">
        <p>{profiles[a.profile][1]}</p>
        <div className="map-stats">
          <span>
            可选地标<b>{a.sites.length} 处</b>
          </span>
          <span>
            道路总长<b>{(a.roads.reduce((s, e) => s + e.meters, 0) / 1000).toFixed(1)} 千米</b>
          </span>
          <span>
            公路桥 / 便桥
            <b>
              {paved} / {a.crossings.length - paved} 座
            </b>
          </span>
        </div>
        <div className="map-key">
          <span>
            <i className="main" />
            主干道
          </span>
          <span>
            <i className="street" />
            支路
          </span>
          <span>
            <i className="track" />
            土路
          </span>
          <span>
            <i className="path" />
            小径
          </span>
        </div>
        <p className="hint">
          带标记的地块可进入。点击地点查看从家出发的真实路线，金线是当前路线，蓝线是备选。可用滚轮或加减按钮缩放，放大后拖动地图，点击缩略图定位。
        </p>
        <p className="hint">
          公路快但更容易暴露，林间和田边的小路较慢。持有自行车时可选骑行，窄径和便桥需推行。红色区域标记当天的拥堵、障碍或人群。出行前可在路线图上点选途经点，避开这些区域。
        </p>
        {setup && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (valid) {
                changeSeed(Number(seed))
                close()
              }
            }}
          >
            <label>
              指定地图编号
              <input
                aria-label="地图编号"
                inputMode="numeric"
                maxLength={6}
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
              />
            </label>
            <button className="btn primary" disabled={!valid} type="submit">
              载入地图
            </button>
            <p className="hint">
              {valid ? '同一地区和编号能复现地形与道路。人物可单独重抽。' : '请输入 0 至 999999 之间的整数。'}
            </p>
          </form>
        )}
      </div>
    </Modal>
  )
}

export function TownMap({
  world,
  config,
  g,
  crisis,
  weather,
  motion,
  guardLevel,
  shuffle,
  choose,
  atlasInfo,
}: MapProps) {
  const setup = !g,
    day = g?.day || 0
  const a = atlasFor(world)
  const base = useRef<HTMLCanvasElement>(null),
    live = useRef<HTMLCanvasElement>(null),
    thumb = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState<PlaceId | null>(null)
  const [previewId, setPreview] = useState<PlaceId | null>(null)
  const [pathIndex, setPathIndex] = useState(0)
  const [zones, toggleZones] = useState(false)
  const [markers, toggleMarkers] = useState(true)
  const [story, setStory] = useState(true)
  const [camera, setCamera] = useState(initialCamera)
  const [ready, setReady] = useState(false)
  const view = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null)
  const district = regions[config.region]
  const preview = setup ? world.sites.find((s) => s.id === previewId) : undefined
  const selected = preview || world.sites.find((s) => s.id === hover)
  const Weather = WeatherGlyph[weather]
  const paths =
    selected && selected.id !== 'home'
      ? (g ? routeMenu(g, selected) : routesFor(world, day, weather)).options(selected.gate)
      : []
  const path = paths[preview ? pathIndex : 0] || paths[0]
  const scale = camera.scale
  const zoomed = scale > 1,
    details = scale >= 1.45
  const previewEnergy = path ? Math.ceil(path.energy * (generateHero(config.heroSeed).perk === 'runner' ? 0.7 : 1)) : 0
  useEffect(() => {
    let cancelled = false
    void mapSurface(world, crisis, guardLevel).then((surface) => {
      if (cancelled || !base.current) return
      renderMap(base.current, surface)
      thumb.current?.getContext('2d')?.drawImage(base.current, 0, 0, 180, 128)
      setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [a, crisis, guardLevel])
  useEffect(() => {
    const canvas = live.current!
    if (!details || !motion) {
      canvas.width = 1
      canvas.height = 1
      return
    }
    return animateTown(canvas, world, config, crisis, weather, motion)
  }, [a, config.difficulty, crisis, weather, motion, details])
  useLayoutEffect(() => {
    setPreview(null)
    setHover(null)
    setPathIndex(0)
    setCamera(initialCamera)
    toggleMarkers(true)
    drag.current = null
  }, [a, setup])
  useLayoutEffect(() => {
    const v = view.current!
    const resize = new ResizeObserver(() => {
      const b = v.getBoundingClientRect()
      setSize({ w: b.width, h: b.height })
      setCamera((c) => frame(b, c))
    })
    resize.observe(v)
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || window.matchMedia('(pointer:coarse)').matches) return
      if ((e.target as Element).closest('.memory,.map-info,.map-controls')) return
      e.preventDefault()
      const b = v.getBoundingClientRect()
      setCamera((c) =>
        focused(
          b,
          c,
          c.scale * (e.deltaY > 0 ? 0.86 : 1.16),
          e.clientX - b.left - b.width / 2,
          e.clientY - b.top - b.height / 2
        )
      )
    }
    v.addEventListener('wheel', wheel, { passive: false })
    return () => {
      resize.disconnect()
      v.removeEventListener('wheel', wheel)
    }
  }, [])
  function begin(e: PointerEvent) {
    if (!zoomed || e.button !== 0 || (e.target as Element).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, dx: camera.dx, dy: camera.dy }
  }
  function pan(e: PointerEvent) {
    const p = drag.current
    if (p)
      setCamera(
        frame(view.current!.getBoundingClientRect(), { scale, dx: p.dx + e.clientX - p.x, dy: p.dy + e.clientY - p.y })
      )
  }
  function adjust(step: number) {
    setCamera(focused(view.current!.getBoundingClientRect(), camera, scale + step))
  }
  const locations = world.sites.map((s) => Number(s.scouted)).join('')
  const pins = useMemo(
    () => pinLayout(world.sites, size, scale, crisis, setup),
    [a, locations, size, scale, crisis, setup]
  )
  const tiny = size.w < 500
  const showCard = setup && (preview || (story && !zoomed))
  const limits = {
    x: ((size.w * (scale - 1)) / 2 - camera.dx) / (scale * (size.w || 1)),
    y: ((size.h * (scale - 1)) / 2 - camera.dy) / (scale * (size.h || 1)),
  }
  return (
    <div
      ref={view}
      className={
        'map-view' +
        (crisis ? ' crisis' : '') +
        (setup ? ' preview' : '') +
        (zoomed ? ' zoomed' : '') +
        (tiny ? ' thumb-sized' : '')
      }
    >
      <div
        className="map-stage"
        onPointerDown={begin}
        onPointerMove={pan}
        onPointerUp={() => {
          drag.current = null
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        style={{
          ...cssVars({ '--inverse': 1 / scale }),
          transform: `translate3d(${camera.dx}px, ${camera.dy}px, 0) scale(${scale})`,
        }}
      >
        <canvas ref={base} className={'terrain' + (ready ? ' ready' : '')} aria-hidden />
        <canvas ref={live} className="motion-layer" data-detail={details && motion} aria-hidden />
        <Itinerary
          a={a}
          path={path}
          day={day}
          showZones={zones}
          cleared={g?.home.cleared}
          others={preview ? paths : []}
        />
        {markers &&
          world.sites.map((s, i) => {
            const Icon = placeIcon[s.id]
            const home = s.id === 'home',
              empty = !home && crisis && !s.rooms
            const { short, dx, dy } = pins[i]
            return (
              <button
                className={
                  'map-site site-' +
                  s.id +
                  (home ? ' home-site' : '') +
                  (empty ? ' empty-site' : '') +
                  (previewId === s.id ? ' selected' : '')
                }
                key={s.id}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch' && !drag.current) setHover(s.id)
                }}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(s.id)}
                onBlur={() => setHover(null)}
                onClick={() => {
                  setHover(null)
                  if (setup) {
                    setPreview(s.id)
                    setPathIndex(0)
                  } else choose(s)
                }}
                style={{
                  left: (s.left / W) * 100 + '%',
                  top: (s.top / H) * 100 + '%',
                  width: (s.w / W) * 100 + '%',
                  height: (s.h / H) * 100 + '%',
                }}
                aria-label={(setup ? '预览' : '前往') + s.name}
              >
                <span
                  className={'marker' + (short ? ' icon-only' : '')}
                  style={{
                    top: dy / scale,
                    marginLeft: dx / scale,
                  }}
                >
                  <Icon size={16} />
                  <span>{s.name}</span>
                  {s.scouted && !crisis && <Check size={13} className="scouted" />}
                  {crisis && !home && <em>{empty ? '空' : s.rooms}</em>}
                  <i />
                </span>
                {(home || s.id === previewId || s.id === hover) && <span className="home-outline" />}
              </button>
            )
          })}
      </div>
      <div className="map-shade" />
      <div className="map-info">
        <button className="place-badge" onClick={atlasInfo} aria-label="地图详情" title="地图详情与编号">
          <MapPin size={17} />
          <b>{district.place}</b>
          <i />
          {profiles[world.profile][0]}
          <MapIcon size={15} />
        </button>
        {setup ? (
          <button onClick={shuffle} title="重新生成地图" className="map-dice" aria-label="重新生成地图">
            <Dices size={17} />
            <span>换地图</span>
          </button>
        ) : (
          <div className="weather" title={weatherData[weather].help}>
            <Weather size={17} />
            {weatherData[weather].name}
          </div>
        )}
        <button
          className="map-dice show-zones"
          aria-label="路况图层"
          aria-pressed={zones}
          title="查看当前拥堵与危险区域"
          onClick={() => toggleZones(!zones)}
        >
          <TriangleAlert size={16} />
          <span>路况</span>
        </button>
      </div>
      <Compass />
      <div className="map-controls">
        <button
          aria-label={markers ? '隐藏地标' : '显示地标'}
          title={markers ? '隐藏地标' : '显示地标'}
          onClick={() => {
            toggleMarkers(!markers)
            setPreview(null)
            setHover(null)
            setStory(false)
          }}
        >
          {markers ? <Eye size={19} /> : <EyeOff size={19} />}
        </button>
        <button onClick={() => adjust(0.5)} disabled={scale >= 4} title="放大地图" aria-label="放大地图">
          <Plus size={19} />
        </button>
        <button onClick={() => adjust(-0.5)} disabled={scale <= 1} title="缩小地图" aria-label="缩小地图">
          <Minus size={19} />
        </button>
        <button onClick={() => setCamera(initialCamera)} title="复位视角" aria-label="复位视角">
          <LocateFixed size={19} />
        </button>
      </div>
      <button
        className="map-mini"
        aria-label="缩略图定位"
        hidden={!zoomed || !!preview}
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect(),
            v = view.current!.getBoundingClientRect()
          const px = e.detail ? (e.clientX - b.left) / b.width : 0.5,
            py = e.detail ? (e.clientY - b.top) / b.height : 0.5
          setCamera(frame(v, { scale, dx: (0.5 - px) * v.width * scale, dy: (0.5 - py) * v.height * scale }))
        }}
      >
        <canvas width={180} height={128} ref={thumb} />
        <span
          style={{
            left: limits.x * 100 + '%',
            top: limits.y * 100 + '%',
            width: 100 / scale + '%',
            height: 100 / scale + '%',
          }}
        />
        <i style={pointStyle(a.sites[0].gate, a)} />
      </button>
      {showCard && (
        <div className={'memory' + (preview ? ' site-preview' : '')} aria-live="polite">
          {preview ? (
            <>
              <div className="memory-title">
                <MapPin size={15} />
                <b>{preview.name}</b>
                <span>{preview.distance ? preview.rooms + ' 处可搜' : '出生点'}</span>
                <button aria-label="关闭地点预览" onClick={() => setPreview(null)}>
                  <X size={17} />
                </button>
              </div>
              {path ? (
                <>
                  <p>
                    单程 {fmtMeters(path.meters)} · 往返 {duration(path.time)} · 体力 {previewEnergy}
                  </p>
                  <div className="preview-ways">
                    {paths.map((p, i) => (
                      <button key={p.way.strategy} aria-pressed={path === p} onClick={() => setPathIndex(i)}>
                        {strategyNames[p.way.strategy]}
                      </button>
                    ))}
                    {paths.length === 1 && <span>仅一条推荐路线</span>}
                  </div>
                </>
              ) : (
                <p>{placeInfo[preview.id].hint}</p>
              )}
            </>
          ) : (
            <>
              <div className="memory-title">
                <Quote size={15} fill="currentColor" />
                <b>重生手记</b>
                <span>#{a.seed}</span>
                <button aria-label="收起手记" onClick={() => setStory(false)}>
                  <X size={16} />
                </button>
              </div>
              <p>
                我回到了丧尸危机爆发前的第五天。
                <br />
                {tiny ? '上次我独自死在这里。这次，我要活下去。' : '上次我独自死在这里。这一次，我一定要活下去。'}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
