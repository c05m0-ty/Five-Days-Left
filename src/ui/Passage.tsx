import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ChevronsRight, Map, Sunrise, Moon, Skull } from 'lucide-react'
import { calendar } from '../game/calendar'
import { dayText } from '../game/rules'
import { PREP_DAYS, regions, type Region } from '../game/world'
import { regionImage } from './Setup'

type Moment = 'travel' | 'opening' | 'night' | 'dawn' | 'outbreak'
type Scene = { kind: Moment; target?: string; day: number; region: Region }
const lengths: Record<Moment, number> = { travel: 960, opening: 1510, night: 760, dawn: 1060, outbreak: 1820 }
const captions = [
  '天亮了。先看看街口有没有动静。',
  '窗上的雾气散了，我还在这里。',
  '又一页日历被我收进抽屉。',
  '远处偶尔传来一两声汽笛。',
]
export function usePassage(motion: boolean) {
  const [scene, setScene] = useState<Scene | null>(null)
  const active = useRef<{ cover: number; end: number; apply: () => void } | null>(null)
  const clear = useCallback(() => {
    if (active.current) {
      clearTimeout(active.current.cover)
      clearTimeout(active.current.end)
    }
    active.current = null
  }, [])
  useEffect(() => clear, [clear])
  const skip = useCallback(() => {
    if (!active.current) return
    active.current.apply()
    clear()
    setScene(null)
  }, [clear])
  const play = useCallback(
    (next: Scene, change?: () => void) => {
      if (active.current) return
      if (!motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        change?.()
        return
      }
      setScene(next)
      const duration = lengths[next.kind]
      let applied = false
      const apply = () => {
        if (!applied) {
          applied = true
          change?.()
        }
      }
      active.current = {
        cover: window.setTimeout(apply, Math.round(duration * 0.23)),
        end: window.setTimeout(skip, duration),
        apply,
      }
    },
    [skip, motion]
  )
  return { scene, play, active, skip }
}
export function Passage({ scene, skip }: { scene: Scene; skip: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  const { day, kind, region } = scene
  const Icon = { travel: Map, opening: Map, dawn: Sunrise, night: Moon, outbreak: Skull }[kind]
  const dark = kind === 'outbreak' || day >= PREP_DAYS
  const intro = kind === 'opening',
    night = kind === 'night',
    alarm = kind === 'outbreak'
  const title = kind === 'travel' ? '前往' + scene.target : alarm ? '危机爆发' : night ? '夜幕降临' : dayText(day)
  const caption =
    kind === 'travel'
      ? '沿着规划的路线移动。返程已计入。'
      : alarm
        ? '远处的警报第一次响起。'
        : intro
          ? '我还有五天时间，改变上一次的结局。'
          : night
            ? dark
              ? '门已经锁好。希望今晚能守住。'
              : '把今天的收获记在本子上。'
            : !dark
              ? '窗外的街道还像往常一样。'
              : captions[day % captions.length]
  return (
    <dialog
      ref={ref}
      className={'passage ' + kind + (dark ? ' dark' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        skip()
      }}
      style={{ '--duration': lengths[kind] + 'ms' } as CSSProperties}
    >
      <button aria-label="跳过过场" onClick={skip}>
        <span className="passage-bg" style={regionImage(region)} />
        <span className="passage-tone" />
        <span className="passage-text">
          <span className="passage-date">
            <Icon size={20} />
            {regions[region].place}　/　{calendar(day)}
          </span>
          <strong>{title}</strong>
          <span>{caption}</span>
          {(intro || kind === 'travel') && (
            <span className="passage-loading">
              <i />
              {kind === 'travel' ? '正在移动' : '正在生成街区与道路'}
            </span>
          )}
        </span>
        <span className="skip">
          跳过
          <ChevronsRight size={15} />
        </span>
      </button>
    </dialog>
  )
}
