import { duration } from '../game/time'
import { useEffect, useRef, type MouseEvent } from 'react'
import { Bike, Check, CircleAlert, Footprints, House, MapPin, MapPinned, Route, Waypoints } from 'lucide-react'
import {
  energyCost,
  fmtMeters,
  journeyFor,
  keyZone,
  nearestRoad,
  routeMenu,
  strategyNames,
  zoneTitle,
  activeZone,
  type Journey,
  type Way,
} from '../game/navigation'
import { atlasFor, type Atlas, type Site } from '../game/map'
import { MH, MW, W, H } from '../game/land'
import { location, roadNames, type RoadKind } from '../game/roads'
import { inCrisis } from '../game/rules'
import type { Game } from '../game/state'
import { mapSurface } from '../art/town'
import { signed } from './common'

export function polyline(a: Atlas, nodes: number[]) {
  return nodes
    .map((n) => {
      const { x, y } = location(n, a)
      return Math.round(x) + ',' + Math.round(y)
    })
    .join(' ')
}
export function pointStyle(i: number, a: Atlas) {
  const { x, y } = location(i, a)
  return { left: (x / MW) * 100 + '%', top: (y / MH) * 100 + '%' }
}
export function Itinerary({
  a,
  path,
  day,
  cleared = false,
  showZones = false,
  travel = false,
  others = [],
}: {
  a: Atlas
  path?: Journey
  day: number
  cleared?: boolean
  showZones?: boolean
  travel?: boolean
  others?: Journey[]
}) {
  const d = path && polyline(a, path.nodes)
  return (
    <>
      <svg className="routes" viewBox={`0 0 ${MW} ${MH}`} preserveAspectRatio="none" aria-hidden>
        {showZones &&
          a.zones.map(
            (z) =>
              activeZone(z, day) &&
              !(cleared && z.type === 'debris') && (
                <circle
                  key={z.at}
                  {...{ cx: location(z.at, a).x, cy: location(z.at, a).y, r: z.radius * 15 }}
                  fill="#ef582b45"
                  stroke="#ff825d"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              )
          )}
        {others.map(
          (o) => o !== path && <polyline className="route-alt" points={polyline(a, o.nodes)} key={o.way.strategy} />
        )}
        {d && (
          <>
            <polyline className="route-shadow" points={d} />
            <polyline className="route-core" points={d} />
            <polyline className="route-flow" points={d} />
          </>
        )}
      </svg>
      {showZones &&
        a.zones.map(
          (z) =>
            activeZone(z, day) &&
            !(cleared && z.type === 'debris') && (
              <span
                key={z.at}
                title={zoneTitle(z, day)}
                aria-label={zoneTitle(z, day)}
                className={'risk-spot' + (travel && !path?.zones.includes(a.zones.indexOf(z)) ? ' dim' : '')}
                style={pointStyle(z.at, a)}
              >
                !
              </span>
            )
        )}
      {path && (
        <>
          <span className="path-dot start" style={pointStyle(path.nodes[0], a)}>
            {travel && <House size={13} />}
          </span>
          <span className="path-dot end" style={pointStyle(path.nodes.at(-1)!, a)}>
            {travel && <MapPin size={13} />}
          </span>
          {path.way.via != null && (
            <span className="path-dot via" style={pointStyle(path.way.via, a)}>
              <Waypoints size={14} />
            </span>
          )}
        </>
      )}
    </>
  )
}

export function RouteMap({ g, site, journey, set }: PlannerProps) {
  const chart = useRef<HTMLCanvasElement>(null)
  const post = inCrisis(g),
    a = atlasFor(g.world)
  const guard = Number(g.built.includes('boards')) + Number(g.built.includes('fence') || g.built.includes('wall'))
  useEffect(() => {
    let stop = false
    void mapSurface(g.world, post, guard).then((surface) => {
      if (!chart.current || stop) return
      const ctx = chart.current.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(surface, 0, 0, MW, MH)
    })
    return () => {
      stop = true
    }
  }, [a, post, guard])
  const routes = routeMenu(g, site, journey.way).options(site.gate)
  function point(e: MouseEvent<HTMLButtonElement>) {
    const b = e.currentTarget.getBoundingClientRect()
    const x = e.detail ? (e.clientX - b.left) / b.width : 0.5,
      y = e.detail ? (e.clientY - b.top) / b.height : 0.5
    const via = nearestRoad(a, x * W, y * H)
    if (via === site.gate || via === a.sites[0].gate || via === journey.way.via) set(routes[0].way)
    else set({ ...journey.way, strategy: 'via', via })
  }
  return (
    <div className="planner-picture">
      <button className={'traveller-map' + (post ? ' after' : '')} aria-label="在地图上指定途经点" onClick={point}>
        <canvas width={MW} height={MH} ref={chart} />
        <Itinerary a={a} path={journey} day={g.day} showZones cleared={g.home.cleared} travel others={routes} />
      </button>
      <div className="route-legend">
        <span>
          <House size={14} />家
        </span>
        <span>
          <MapPin size={14} />
          {site.name}
        </span>
        <span>
          <CircleAlert size={14} />
          路况
        </span>
        <span>
          <i />
          备选
        </span>
      </div>
      <div className="via-hint">
        <MapPinned size={15} />
        <span>{journey.way.via != null ? '已指定途经点，再点地图更改' : '点小地图选途经点，自动吸附到道路'}</span>
        {journey.way.via != null && <button onClick={() => set(routes[0].way)}>清除途经点</button>}
      </div>
    </div>
  )
}
interface PlannerProps {
  g: Game
  site: Site
  journey: Journey
  set: (v: Way) => void
}
export function Planner({ g, site, journey, set }: PlannerProps) {
  const a = atlasFor(g.world),
    post = inCrisis(g)
  const { bike, via, carrier } = journey.way
  const options = routeMenu(g, site, journey.way).options(site.gate)
  const list = via == null ? options : [...options, journey]
  const grounds = (Object.entries(journey.surface) as [RoadKind, number][])
    .filter(([k, n]) => n && k !== 'bridge' && k !== 'plank')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => roadNames[k])
    .join('、')
  const danger = keyZone(a, journey, g.day)
  const quietPreview = !post && journey.way.strategy === 'quiet'
  const backtrack = via != null && new Set(journey.nodes).size !== journey.nodes.length
  return (
    <div className="travel-plan">
      <div className="travel-heading">
        <h3>
          <Route size={18} />
          行进路线
        </h3>
        <div>
          <button
            aria-pressed={!bike && !carrier}
            onClick={() => set({ ...journey.way, bike: false, carrier: undefined })}
          >
            <Footprints size={14} />
            步行
          </button>
          <button
            aria-pressed={bike}
            disabled={!g.inventory.bike || !g.home.tire}
            onClick={() => set({ ...journey.way, bike: true, carrier: undefined })}
            title={!g.inventory.bike ? '需持有自行车' : '切换为骑行'}
          >
            <Bike size={16} />
            {g.inventory.bike ? (!g.home.tire ? '需补胎' : g.home.tire <= 2 ? '胎压低' : '骑行') : '无自行车'}
          </button>
          {!!g.inventory.T01 && (
            <button
              aria-pressed={carrier === 'cart'}
              onClick={() => set({ ...journey.way, bike: false, carrier: 'cart' })}
            >
              搬运车
            </button>
          )}
          {g.home.mounted.includes('T06') && (
            <button
              aria-pressed={carrier === 'trike'}
              disabled={!g.home.trike}
              onClick={() => set({ ...journey.way, bike: false, carrier: 'trike' })}
            >
              三轮车 {g.home.trike}
            </button>
          )}
        </div>
      </div>
      <div className="journey-options">
        <div className="route-head">
          <span>方案</span>
          <span>单程距离</span>
          <span>往返</span>
          <span>体力</span>
          {post && <span>遇袭修正</span>}
        </div>
        {list.map((p) => (
          <button
            key={p.way.strategy}
            aria-pressed={p === journey}
            aria-label={'选择' + strategyNames[p.way.strategy]}
            onClick={() => set(p.way)}
          >
            <span>
              {p === journey && <Check size={13} />}
              {strategyNames[p.way.strategy]}
            </span>
            <span>{fmtMeters(p.meters)}</span>
            <span>{duration(p.time)}</span>
            <span>{energyCost(g, p.energy)}</span>
            {post && (
              <span className={p.exposure > 5 ? 'bad' : p.exposure < 0 ? 'good' : ''}>{signed(p.exposure)}%</span>
            )}
          </button>
        ))}
      </div>
      <div className="road-facts">
        <span>
          {grounds || '过桥'} · {journey.bridges ? `过桥 ${journey.bridges} 次` : '不用过桥'}
        </span>
        <span className={journey.zones.length ? 'warn' : 'good'}>{danger}</span>
      </div>
      {(journey.push > 0 ||
        (post && journey.noise > 0) ||
        g.weather === 'rain' ||
        backtrack ||
        quietPreview ||
        list.length === 1) && (
        <p className="hint travel-info">
          {journey.push > 0 && '窄路推行 ' + fmtMeters(journey.push) + '。'}
          {post && journey.noise > 0 && '骑行噪声 +' + journey.noise + '。'}
          {g.weather === 'rain' && '雨天土路、小径和便桥更费时费力。'}
          {quietPreview && '灾前不会遇袭，低暴露路线供灾后参考。'}
          {backtrack && '此途经点需要折返，已计入耗时。'}
          {list.length === 1 && '仅一条推荐路线，可在小地图自选途经点。'}
        </p>
      )}
    </div>
  )
}
export function PlanPreview({ g, site, way, set }: { g: Game; site: Site; way?: Way; set: (way: Way) => void }) {
  const journey = journeyFor(g, site, way)
  return (
    <div className="plan-preview">
      <RouteMap {...{ g, site, journey, set }} />
      <Planner {...{ g, site, journey, set }} />
    </div>
  )
}
