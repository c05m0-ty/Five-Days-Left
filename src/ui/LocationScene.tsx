import { BriefcaseBusiness, Check, ChevronLeft, Footprints, MapPin, ScanEye, ShoppingBag } from 'lucide-react'
import { areaLocations } from '../art/location'
import { ItemIcon } from './icons'
import { areasFor, currentArea, matchingStock, surveyed } from '../game/areas'
import { inCrisis } from '../game/rules'
import { cluesHere, isShop, scoutCost } from '../game/economy'
import { items } from '../game/items'
import { duration } from '../game/time'
import { vacancies } from '../game/jobs'
import { Walkable } from './Actor'
import { ScenePin } from './HomeScene'
import type { Actions } from './common'

const scenes = import.meta.glob<string>('../assets/illustrations/{maps,zones}/**/*.png', {
  eager: true, query: '?url', import: 'default',
})
// Percentages in the venue artwork, in areasFor order.
const pins: Record<string, number[][]> = {
  villageSchool: [[32,19],[77,25],[19,59],[81,59]],
  kiosk: [[31,23],[69,23],[29,49],[70,49]],
  clinic: [[32,37],[72,33]],
  farm: [[20,31],[52,56],[77,24]],
  orchard: [[20,35],[53,58],[82,21]],
  woods: [[23,31],[56,64],[82,22]],
  cave: [[16,45],[50,56],[78,24]],
  market: [[32,26],[70,25],[27,56],[74,56]],
  housing: [[28,25],[75,25],[23,56],[77,59]],
  park: [[17,32],[47,60],[81,22]],
  hardware: [[24,32],[59,58],[74,21]],
  warehouse: [[16,28],[47,57],[79,21]],
  garage: [[23,31],[52,56],[80,23]],
  school: [[29,21],[78,22],[18,62],[84,62]],
  hospital: [[28,22],[78,22],[22,55],[79,55]],
  office: [[25,23],[73,23],[21,63],[79,62]],
  terminal: [[16,34],[57,56],[84,22]],
  university: [[17,20],[50,20],[82,20],[16,62],[50,62],[83,62]],
}

export function LocationScene({ g, open, send, paused, motion }: Actions & { paused: boolean; motion: boolean }) {
  const site = g.world.sites.find((s) => s.id === g.visit!.place)!
  const post = inCrisis(g),
    key = site.id
  const zones = areasFor(g, key),
    area = currentArea(g, key)
  const rural = g.config.region === 'rural'
  const venue = key === 'school' && site.large ? 'university'
    : rural && key === 'school' ? 'villageSchool'
    : rural && key === 'hospital' ? 'clinic'
    : rural && key === 'market' ? 'kiosk' : key
  const anchors = pins[venue] ?? areaLocations(zones.length)
  const artwork = area ? `zones/${venue}/${area.key}` : `maps/${venue}`
  const done = surveyed(g, site),
    cost = scoutCost(g, site)
  const shop = isShop(key) ? key : null
  return (
    <div
      className={'scene-frame venue' + (post ? ' after' : '') + (area ? ' closeup' : ' overview')}
      data-venue={key}
      data-zone={area?.key || 'map'}
    >
      <Walkable g={g} disabled={paused} motion={motion} initialX={area ? 30 : 50} minY={area ? 75 : 31}>
        <div className="room-art">
          <img className="room-props" src={scenes[`../assets/illustrations/${artwork}.png`]} alt="" draggable={false} />
        </div>
        <div className="room-dusk" />
        {!area ? (
          <>
            {zones.map((a, i) => {
              const [x, y] = anchors[i],
                isKnown = surveyed(g, site, a)
              return (
                <button
                  className={'zone-pin' + (isKnown ? ' known' : '')}
                  style={{ left: x + '%', top: y + '%' }}
                  key={a.key}
                  onClick={() => send({ type: 'enter', area: a.key })}
                  aria-label={'进入' + a.title}
                >
                  <span>
                    {isKnown ? <Check size={15} /> : <MapPin size={14} />}
                    {a.title}
                  </span>
                  <small>
                    {!post && a.job
                      ? '零工岗位'
                      : !post && a.counter
                        ? '采购柜台'
                        : isKnown
                          ? '已踩点'
                          : matchingStock(g, a)
                              .slice(0, 2)
                              .map((k) => items[k].name)
                              .join(' · ')}
                  </small>
                </button>
              )
            })}
            <span className="venue-note">
              <MapPin size={15} />
              {post ? '选择区域搜索，带回后才入库' : '进入具体区域，才能踩点或办理事务'}
            </span>
          </>
        ) : (
          <>
            <button className="back-zones" data-fixed onClick={() => send({ type: 'enter', area: null })}>
              <ChevronLeft size={16} />
              分区地图
            </button>
            <div className="venue-sign">{area.title}</div>
            {post ? (
              <ScenePin
                name={site.rooms ? '搜索这里' : '本站已搜空'}
                icon={Footprints}
                x={50}
                y={58}
                w={40}
                h={31}
                disabled={!site.rooms}
                emphasis
                onClick={() => open({ kind: 'searchZone' })}
              >
                <small> · {site.rooms} 处</small>
              </ScenePin>
            ) : (
              <>
                {area.counter && shop && (
                  <ScenePin
                    name="柜台采购"
                    icon={ShoppingBag}
                    x={52}
                    y={57}
                    w={40}
                    h={34}
                    emphasis
                    onClick={() => open({ kind: 'shop', shop, way: g.visit!.way })}
                  />
                )}
                {area.job && key !== 'home' && (
                  <ScenePin
                    name="打零工"
                    icon={BriefcaseBusiness}
                    x={50}
                    y={55}
                    w={38}
                    h={30}
                    emphasis
                    hint={vacancies[key].name}
                    onClick={() => open({ kind: 'localJob' })}
                  />
                )}
                <ScenePin
                  name={done ? '已踩点' : '在此踩点'}
                  icon={done ? Check : ScanEye}
                  x={area.counter || area.job ? 80 : 50}
                  y={area.counter || area.job ? 36 : 52}
                  w={25}
                  h={22}
                  onClick={() => send({ type: 'scout', place: site.id })}
                  disabled={done}
                  hint={'此区域踩点需 ' + duration(cost.time) + '、体力 ' + cost.energy}
                >
                  {!done && <small> · {duration(cost.time)}</small>}
                </ScenePin>
              </>
            )}
            <div className="zone-stash">
              <b>
                {done ? '已踩点 · ' : ''}
                {post ? '可能找到' : '观察到'}
              </b>
              {[...(post ? cluesHere(g, site.id, area.key) : []), ...matchingStock(g, area)].slice(0, 4).map((id) => (
                <span key={id}><ItemIcon id={id} size={18} /> {items[id].name}</span>
              ))}
              {!post && !done && <small>踩点消耗 {cost.energy} 体力</small>}
            </div>
          </>
        )}
      </Walkable>
    </div>
  )
}
