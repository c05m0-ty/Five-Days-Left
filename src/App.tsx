import { HomeScene, SceneSounds } from './ui/HomeScene'
import { LocationScene } from './ui/LocationScene'
import { Incident, CompactLog, Rail, SceneBar, LocationEnd, ReturnControls } from './ui/FieldHud'
import { EventDialog } from './ui/Survive'
import type { Room } from './art/interior'
import { IncidentContext, ExitReviewContext } from './ui/common'
import { Passage, usePassage } from './ui/Passage'
import { purchase, settleProfile, type Profile, type Tree, type Skill } from './game/growth'
import { loadProfile, storeProfile } from './game/profileStorage'
import { classifyFeedback } from './game/uiHelpers'
import { useCallback, useLayoutEffect, useEffect, useRef, useState } from 'react'
import { advance, createGame } from './game/engine'
import type { Action, Game } from './game/state'
import { type Config, type Site } from './game/world'
import { inCrisis } from './game/rules'
import { freshSeed } from './game/random'
import { loadOptions, loadSave, storeOptions, storeSave } from './game/storage'
import { Setup } from './ui/Setup'
import { Header, Dock } from './ui/Dashboard'
import { prepareMap } from './art/town'
import { TownMap } from './ui/TownMap'
import { Notification, NoticeContext, type Panel } from './ui/common'
import { Overlays } from './ui/Overlays'
import { enableSound, tone } from './audio'

const freezePanels = new Set<Panel['kind']>([
  'status',
  'ration',
  'pause',
  'settings',
  'guide',
  'newGame',
  'closeDay',
  'goals',
  'prepare',
  'atlas',
])
const fresh = (): Config => ({ region: 'suburb', difficulty: 'normal', seed: freshSeed(), heroSeed: freshSeed() })
export function App({ checkpoint, leave }: { checkpoint?: Game; leave?: () => void } = {}) {
  const [config, setConfig] = useState(fresh)
  const [options, setOptions] = useState(loadOptions)
  const [profile, setProfile] = useState(loadProfile)
  const balance = useRef(profile)
  const [profileOk, setProfileOk] = useState(true)
  function persist(next: Profile) {
    if (next === balance.current) return true
    balance.current = next
    setProfile(next)
    const ok = storeProfile(next)
    setProfileOk(ok)
    return ok
  }
  function upgrade(tree: Tree, id: Skill) {
    persist(purchase(balance.current, tree, id))
  }
  const { scene, play, active: passing, skip } = usePassage(options.motion)
  const [saved, setSaved] = useState(loadSave)
  const [g, setGame] = useState<Game | null>(checkpoint ?? null)
  const [room, setRoom] = useState<Room>('living')
  const [pins, togglePins] = useState(true)
  const [mapShown, setMap] = useState(false)
  const map = mapShown && !g?.visit
  const [panel, show] = useState<Panel | null>(null)
  // Keep the current shop, filters or expedition mounted beneath the pause menu.
  const [menu, setMenu] = useState<Panel | null>(null)
  const [storageOk, setStorageOk] = useState(true)
  const [flash, setFlash] = useState<Game['notice']>(null)
  const last = useRef<Game | null>(null)
  const crisis = g ? inCrisis(g) : false
  const guardLevel = g
    ? Number(g.built.includes('boards')) + Number(g.built.includes('fence') || g.built.includes('wall'))
    : 0
  useEffect(() => {
    if (!g || g.end) return
    return prepareMap(g.world, crisis, guardLevel)
  }, [g?.world.seed, g?.world.region, crisis, guardLevel, !!g?.end])
  const frozen =
    !!g?.battle ||
    !!g?.event?.reviewing ||
    !!g?.event?.closing ||
    !!g?.awaitingMeal ||
    !!scene ||
    !g ||
    !!g.end ||
    !!g.report ||
    !!menu ||
    !!(panel && freezePanels.has(panel.kind))
  function open(next: Panel | null) {
    if (passing.current) return
    if (next) setFlash(null)
    if (next?.kind === 'pause' || menu) {
      setMenu(next || (menu?.kind !== 'pause' ? { kind: 'pause' } : null))
    } else show(next)
  }
  const send = useCallback(
    (a: Action) => {
      if (passing.current) return
      const current = last.current
      const dispatch = () => setGame((cur) => (cur ? advance(cur, a) : null))
      if (a.type === 'arrive' && current && !current.visit) {
        const target = current.world.sites.find((s) => s.id === a.place)
        if (!target) return
        tone('travel')
        play({ kind: 'travel', target: target.name, region: current.config.region, day: current.day }, dispatch)
        return
      }
      if (a.type === 'accept' && current?.report && !current.end) {
        play(
          { kind: current.report.outbreak ? 'outbreak' : 'dawn', region: current.config.region, day: current.day },
          dispatch
        )
      } else dispatch()
    },
    [play, passing]
  )
  const lastReport = useRef('')
  useLayoutEffect(() => {
    if (!g?.report) return
    const key = g.runId + '-' + g.report.day
    if (lastReport.current === key) return
    lastReport.current = key
    play({ kind: 'night', region: g.config.region, day: g.report.day })
  }, [g?.runId, g?.report, play])
  function start(c = config) {
    if (passing.current) return
    play({ kind: 'opening', day: 0, region: c.region }, () => {
      setConfig(c)
      setRoom('living')
      setMap(false)
      togglePins(true)
      if (saved && !g) persist(settleProfile(balance.current, advance(saved, { type: 'retire' })))
      setGame(createGame(c, balance.current))
      setSaved(null)
      setMenu(null)
      setFlash(null)
      show(null)
      tone('start')
    })
  }
  function toSetup() {
    if (g) storeSave(g)
    setSaved(g && !g.end ? g : null)
    setGame(null)
    setMenu(null)
    setConfig(fresh())
    show(null)
    setFlash(null)
  }
  function resume() {
    if (!saved) return
    lastNotice.current = saved.notice?.id ?? 0
    setRoom('living')
    setMap(false)
    setGame(saved)
    setConfig(saved.config)
    setMenu(saved.report ? null : { kind: 'pause' })
  }
  function choose(s: Site) {
    if (s.id === 'home') {
      setMap(false)
      setRoom('living')
    } else open({ kind: 'place', place: s.id })
  }
  useEffect(() => {
    // On a phone the dock can extend below the scene.
    // Leave each new day at home, rather than the previous button's position.
    if (!g?.report) window.scrollTo(0, 0)
  }, [g?.day, g?.report?.day])
  useEffect(() => {
    storeOptions(options)
    enableSound(options.sound)
  }, [options])
  useEffect(() => {
    const sound = (e: MouseEvent) => {
      if ((e.target as Element)?.closest?.('button:not(:disabled)')) tone()
    }
    document.addEventListener('click', sound)
    return () => document.removeEventListener('click', sound)
  }, [])
  useEffect(() => {
    if (frozen) return
    let lastTime = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      if (document.hidden) {
        lastTime = now
        return
      }
      const steps = Math.floor((now - lastTime) / 1000)
      if (steps > 0) {
        lastTime += steps * 1000
        send({ type: 'tick', seconds: steps * options.speed, realSeconds: steps })
      }
    }, 150)
    return () => clearInterval(timer)
  }, [frozen, options.speed, send])

  useLayoutEffect(() => {
    const previous = last.current
    last.current = g
    if (g) {
      // Keep action saves immediate. Natural clock-only writes are coalesced; pagehide also flushes.
      if (
        previous &&
        previous.world === g.world &&
        !g.end &&
        !g.report &&
        previous !== g &&
        g.elapsed !== previous.elapsed &&
        Math.floor(previous.elapsed / 5) === Math.floor(g.elapsed / 5)
      )
        return
      if (g.end) persist(settleProfile(balance.current, g))
      setStorageOk(storeSave(g))
    }
  }, [g])
  useEffect(() => {
    const save = () => {
      if (last.current) storeSave(last.current)
    }
    const visibility = () => {
      const now = last.current
      if (document.hidden && now && !frozen) {
        save()
        setMenu({ kind: 'pause' })
        setFlash(null)
      }
    }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [frozen])

  const lastNotice = useRef(0)
  useEffect(() => {
    if (!g) {
      lastNotice.current = 0
      return
    }
    if (!g.notice || g.notice.id === lastNotice.current) return
    lastNotice.current = g.notice.id
    setFlash(g.notice)
    if (g.notice.tone === 'bad' || g.notice.tone === 'good') tone(g.notice.tone)
    const fb = classifyFeedback(g.notice.text, g.notice.tone, options.speed)
    const timeout = window.setTimeout(() => setFlash(null), fb.durationMs)
    return () => clearTimeout(timeout)
  }, [g?.notice?.id, options.speed])
  useEffect(() => {
    if (g?.visit) {
      show(null)
      setMap(false)
    }
  }, [g?.visit?.place])
  useEffect(() => {
    if (g?.report || g?.end || g?.trip || g?.battle || g?.awaitingMeal || g?.event?.closing) {
      show(null)
      setFlash(null)
      if (g?.report || g?.end) setMenu(null)
      if (g?.report) tone(g.report.outbreak ? 'night' : 'dawn')
    }
  }, [g?.report?.day, g?.end, g?.trip?.place, g?.battle?.place, g?.awaitingMeal, g?.event?.closing])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (passing.current) return
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        (e.target as Element)?.matches?.('input,select,textarea,[contenteditable]')
      )
        return
      if (e.code === 'Space' && g && (!frozen || menu?.kind === 'pause')) {
        e.preventDefault()
        setMenu(menu ? null : { kind: 'pause' })
        setFlash(null)
        return
      }
      if (
        panel ||
        menu ||
        g?.event?.reviewing ||
        g?.event?.closing ||
        g?.report ||
        g?.trip ||
        g?.battle ||
        g?.awaitingMeal ||
        g?.end
      )
        return
      if (g && !g.visit && e.code === 'KeyM') {
        setMap((prev) => !prev)
        return
      }
      if (e.key.toLowerCase() === 'h') show({ kind: 'guide' })
      if (g && /^[1-6]$/.test(e.key)) document.querySelector<HTMLButtonElement>(`[data-hotkey="${e.key}"]`)?.click()
      if (g && e.key === 'Escape') {
        e.preventDefault()
        setMenu({ kind: 'pause' })
        setFlash(null)
      }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  }, [g, panel, menu, frozen])
  const active = g?.config ?? config
  const changeSeed = (seed: number) => setConfig({ ...config, seed })
  const overlayProps = {
    g,
    saved,
    profile,
    upgrade,
    open,
    send,
    toSetup,
    options,
    setOptions,
    storageOk,
    start,
    config,
    changeSeed,
  }
  const alert =
    g && !menu && g.event && !scene && !g.battle && !g.event.reviewing ? <Incident g={g} send={send} /> : null
  const obstructed = !!(
    panel ||
    menu ||
    g?.end ||
    g?.report ||
    g?.trip ||
    g?.battle ||
    g?.event?.reviewing ||
    g?.awaitingMeal ||
    scene
  )
  return (
    <ExitReviewContext.Provider value={leave}>
      <NoticeContext.Provider value={flash}>
        <div className={'app' + (!options.motion ? ' no-motion' : '') + (g ? ' running' : ' setup')}>
          <Header
            leave={leave}
            profile={profile}
            game={g}
            config={active}
            options={options}
            setOptions={setOptions}
            open={open}
            paused={!!g && frozen}
          />
          {g ? (
            <main
              className={
                'game-main' + (crisis ? ' outbreak' : '') + (pins ? '' : ' pins-off') + (obstructed ? ' obscured' : '')
              }
            >
              <SceneSounds g={g} muted={!options.sound} />
              <SceneBar {...{ g, map, room, setRoom, pins, send }} toggle={() => togglePins(!pins)} />
              <div className={'scene-body' + (map ? ' world-active' : '')}>
                <Rail g={g} open={open} />
                <section className="stage-fill" aria-label={map ? '街区地图' : g.visit ? '地点场景' : '住所场景'}>
                  {map ? (
                    <div className="map-area">
                      <TownMap
                        world={g.world}
                        config={active}
                        g={g}
                        crisis={crisis}
                        weather={g.weather}
                        motion={options.motion && !obstructed && !frozen}
                        guardLevel={guardLevel}
                        atlasInfo={() => open({ kind: 'atlas' })}
                        choose={choose}
                      />
                    </div>
                  ) : g.visit ? (
                    <LocationScene
                      key={g.visit.place + (g.visit.area || '')}
                      {...{ g, open, send }}
                      motion={options.motion}
                      paused={obstructed}
                    />
                  ) : (
                    <HomeScene
                      key={room + g.runId}
                      {...{ g, open, send, room }}
                      paused={obstructed}
                      motion={options.motion}
                      showMap={() => setMap(true)}
                    />
                  )}
                  {!obstructed && <Notification />}
                </section>
                <Rail g={g} open={open} right />
                {g.infection && !obstructed && (
                  <button className="infection-alert" onClick={() => open({ kind: 'gear' })}>
                    感染待处置 · 查看伤口
                  </button>
                )}
                {!panel && !g.trip && alert}
              </div>
              <div className="scene-dock">
                <LocationEnd {...{ g, open, send, map, setMap }} />
                {g.visit ? <ReturnControls {...{ g, open, send }} /> : <Dock g={g} open={open} />}
              </div>
              {!map && <CompactLog g={g} open={open} />}
            </main>
          ) : (
            <Setup
              profile={profile}
              config={config}
              setConfig={setConfig}
              start={() => start()}
              saved={saved}
              resume={resume}
              open={open}
            />
          )}
          {(!storageOk || !profileOk) && (
            <span role="alert" className="save-error">
              {!profileOk ? '局外成长未能写入浏览器，仅本窗口有效。' : '当前浏览器无法保存本局，请勿关闭此页。'}
            </span>
          )}
          {(!scene || scene.kind === 'travel') && (
            <>
              <IncidentContext.Provider value={alert}>
                <Overlays key={g?.day ?? 'setup'} {...overlayProps} panel={panel} />
              </IncidentContext.Provider>
              {g?.event?.reviewing && !g.battle && <EventDialog {...{ g, open, send }} />}
              {menu && <Overlays {...overlayProps} panel={menu} />}
            </>
          )}
          {scene && <Passage scene={scene} skip={skip} />}
        </div>
      </NoticeContext.Provider>
    </ExitReviewContext.Provider>
  )
}
