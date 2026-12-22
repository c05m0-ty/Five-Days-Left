import { useState } from 'react'
import { BriefcaseBusiness, Check, ChevronRight, MapPin, PackageOpen, Timer, Zap } from 'lucide-react'
import { earned, jobPlan, shiftLimit, shiftsToday } from '../game/jobs'
import { items } from '../game/items'
import { energyCost, fmtMeters, type Way } from '../game/navigation'
import { timeText } from '../game/rules'
import type { Site } from '../game/world'
import { cash, Cost, Modal, Tabs, type Actions } from './common'
import { placeIcon } from './icons'

type Offer = NonNullable<ReturnType<typeof jobPlan>>
type Props = Actions & { site: Site; way?: Way }
type Sort = 'time' | 'pay' | 'familiar'
function Posting({ g, open, send, site, plan, small = false }: Props & { plan: Offer; small?: boolean }) {
  const Icon = placeIcon[site.id]
  const { id, job, journey, duration, effort, pay, level, block, experienced, weather } = plan
  const gifts = plan.gifts.map((k) => items[k].name)
  return (
    <article className={'posting' + (small ? ' compact-job' : '')}>
      <div className="job-title">
        <Icon size={21} />
        <div>
          <h3>
            {small ? '零工 · ' : site.name + ' · '}
            {job.name}
          </h3>
          <span>
            熟悉度 {level}/5{' '}
            <span className="job-rank">
              {Array.from({ length: 5 }, (_, n) => (
                <i key={n} className={n < level ? 'filled' : ''} />
              ))}
            </span>
          </span>
        </div>
        <strong>+{cash(pay)}</strong>
      </div>
      <div className="job-costs">
        <span>
          {g.visit ? (
            '往返已付'
          ) : (
            <>
              往返 <Cost time={journey.time} energy={energyCost(g, journey.energy)} />
            </>
          )}
        </span>
        <span>
          工作 <Cost time={duration} energy={effort} />
        </span>
      </div>
      <p className="job-gift">
        <PackageOpen size={16} />
        <span>
          有 {plan.chance}% 机会获赠一件{gifts.join('、').replace(/、([^、]*)$/, '或$1')}。
        </span>
      </p>
      {(experienced || weather || level > 0) && (
        <p className="job-bonus">
          {[experienced && '职业对口 +10%', weather && '天气补贴 +10%', level > 0 && '熟悉度 +' + level * 8 + '%']
            .filter(Boolean)
            .join('　')}
        </p>
      )}
      <div className="job-actions">
        {!small ? (
          <button className="quiet" onClick={() => open({ kind: 'place', place: id })}>
            <MapPin size={14} />
            {fmtMeters(journey.meters)} · 选路线
            <ChevronRight size={13} />
          </button>
        ) : (
          <button className="quiet" onClick={() => open(null)}>
            返回岗位
            <ChevronRight size={14} />
          </button>
        )}
        <button
          aria-label={'在' + site.name + '打工'}
          className="btn small gold"
          disabled={!!block}
          onClick={() =>
            g.visit ? send({ type: 'job', place: id, way: journey.way }) : open({ kind: 'place', place: id })
          }
        >
          {block || (
            <>
              {g.visit ? '接班' : '前往岗位'} <Cost time={plan.time} energy={plan.energy} />
            </>
          )}
        </button>
      </div>
    </article>
  )
}
export function LocalJob(props: Props) {
  const plan = jobPlan(props.g, props.site, props.way)
  return plan ? <Posting {...props} small plan={plan} /> : null
}
export function Jobs(props: Actions) {
  const { g, open } = props
  const [sort, order] = useState<Sort>('time')
  const shifts = shiftsToday(g)
  const rows = g.world.sites
    .flatMap((site) => {
      const plan = jobPlan(g, site)
      return plan ? [{ site, plan }] : []
    })
    .sort(
      ({ plan: a }, { plan: b }) =>
        Number(!!a.block) - Number(!!b.block) ||
        (sort === 'time' ? a.time - b.time : sort === 'pay' ? b.pay - a.pay : b.level - a.level)
    )
  return (
    <Modal
      title="打零工"
      icon={BriefcaseBusiness}
      size="lg"
      className="jobs"
      close={() => open(null)}
      eyebrow={
        <span className="shop-status">
          <Timer size={14} />
          {timeText(g.seconds)}
          <Zap size={14} />
          体力 {g.hero.stamina}
          <span>{cash(g.money)}</span>
        </span>
      }
    >
      <div className="jobs-top">
        <b>
          今日 {shifts.length} / {shiftLimit} 班
        </b>
        <span>累计收入 {cash(earned(g))}</span>
        <Tabs<Sort>
          value={sort}
          set={order}
          options={[
            { key: 'time', label: '用时短' },
            { key: 'pay', label: '报酬高' },
            { key: 'familiar', label: '熟悉度' },
          ]}
        />
      </div>
      <p className="hint">
        同地每天限一班。每班熟悉度 +1，之后工资 +8%、赠品概率 +9 个百分点、工时约减 2 分钟。灾后每级降低该地遇袭率 2
        个百分点。
      </p>
      {shifts.length > 0 && (
        <div className="job-record">
          {shifts.map((row) => (
            <span key={row.site}>
              <Check size={14} />
              {g.world.sites.find((s) => s.id === row.site)?.name} +{cash(row.pay)}
              {row.gift ? ' · ' + items[row.gift].name : ''}
            </span>
          ))}
        </div>
      )}
      <div className="jobs-grid">
        {rows.map(({ site, plan }) => (
          <Posting key={site.id} {...props} plan={plan} site={site} />
        ))}
      </div>
    </Modal>
  )
}
