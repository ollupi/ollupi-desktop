import { GenerativeCard, type CardSchema } from '@ollupi/ui'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Markdown } from './src/views/common/Markdown'
import './src/styles.css'

function PromptBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="rounded-full bg-[#111111] px-4 py-2 text-[14px] font-medium text-[#FFFFFF] shadow-sm">
        {text}
      </div>
    </div>
  )
}

function PreviewApp() {
  const [lang, setLang] = useState<'zh' | 'en'>('en')
  const [people, setPeople] = useState(4)
  const [tipPct, setTipPct] = useState(20)
  const [darkerSunset, setDarkerSunset] = useState(false)
  const [tab, setTab] = useState<'gallery' | 'markdown'>('markdown')

  const sampleMarkdown = [
    '已为你核查今天早上的 3 个关注项：',
    '',
    '```ollupi-card',
    JSON.stringify(
      {
        id: 'live-digest',
        type: 'status_digest',
        payload: {
          status: 'attention',
          headline: '1 项降价，其余 2 项正常',
          timestamp: '今天 08:30',
          highlights: [
            { label: 'Sony WH-1000XM5', detail: '¥1,899 (-¥200)', tone: 'success' },
            { label: '东京经济舱机票', detail: '¥3,420 · 余票少', tone: 'warning' },
            { label: '竞品更新日志', detail: '24h 无更新', tone: 'default' },
          ],
        },
      },
      null,
      2,
    ),
    '```',
    '',
    '另外按你昨晚说的 4 人聚餐（$184 含 20% 小费）也顺手算好了：',
    '',
    '```ollupi-card',
    JSON.stringify(
      {
        id: 'live-split',
        type: 'metric',
        payload: {
          value: '$55.20',
          label: '每人（含 20% 小费）',
          visual: {
            kind: 'dinner_split',
            perPerson: '$55.20',
            subtitle: '每人（含 20% 小费）',
            people: 4,
            hasTip: true,
          },
        },
      },
      null,
      2,
    ),
    '```',
  ].join('\n')

  const [streamLen, setStreamLen] = useState(sampleMarkdown.length)
  const [streaming, setStreaming] = useState(false)

  useEffect(() => {
    if (!streaming) return
    const timer = window.setInterval(() => {
      setStreamLen((prev) => {
        if (prev >= sampleMarkdown.length) {
          setStreaming(false)
          return sampleMarkdown.length
        }
        return Math.min(sampleMarkdown.length, prev + 18)
      })
    }, 30)
    return () => window.clearInterval(timer)
  }, [streaming, sampleMarkdown.length])

  const startStream = () => {
    setStreamLen(0)
    setStreaming(true)
  }

  const subtotal = 184
  const total = subtotal * (1 + tipPct / 100)
  const perPerson = total / people

  const feed: Array<{ prompt: string; card: CardSchema }> = [
    {
      prompt: lang === 'zh' ? '东京到巴黎有多远' : 'how far is tokyo from paris',
      card: {
        id: 'route-tokyo-paris',
        type: 'metric',
        payload: {
          value: '9,712 km',
          label: '6,035 miles',
          visual: {
            kind: 'route_globe',
            distance: '9,712 km',
            subtitle: lang === 'zh' ? '6,035 英里 · 大圆航线' : '6,035 miles',
          },
        },
      },
    },
    {
      prompt:
        lang === 'zh'
          ? `$184 晚餐，${people} 个人${tipPct > 0 ? `，${tipPct}% 小费` : ''}`
          : `$184 dinner, ${people} people${tipPct > 0 ? `, ${tipPct}% tip` : ''}`,
      card: {
        id: 'dinner-split',
        type: 'metric',
        payload: {
          value: `$${perPerson.toFixed(2)}`,
          label: '',
          visual: {
            kind: 'dinner_split',
            perPerson: `$${perPerson.toFixed(2)}`,
            subtitle:
              lang === 'zh'
                ? tipPct > 0
                  ? `每人（含 ${tipPct}% 小费）`
                  : '每人'
                : tipPct > 0
                  ? 'each, with the tip'
                  : 'each',
            people,
            hasTip: tipPct > 0,
          },
        },
      },
    },
    {
      prompt: darkerSunset
        ? lang === 'zh'
          ? '日落橙，再深一点'
          : 'sunset orange, but darker'
        : lang === 'zh'
          ? '日落橙'
          : 'sunset orange',
      card: {
        id: 'sunset-swatch',
        type: 'metric',
        payload: {
          value: darkerSunset ? '#C33900' : '#FF6430',
          label: '',
          visual: {
            kind: 'swatch',
            hex: darkerSunset ? '#C33900' : '#FF6430',
            bgHex: darkerSunset ? '#C33900' : '#FF6430',
            sunHex: darkerSunset ? '#FF9E6D' : '#FFD0B5',
          },
        },
      },
    },
    {
      prompt: lang === 'zh' ? '早间巡检结果怎么样' : 'morning watch digest',
      card: {
        id: 'morning-digest',
        type: 'status_digest',
        payload: {
          status: 'attention',
          headline:
            lang === 'zh'
              ? '1 项降价，其余 2 项正常'
              : '1 price drop across 3 items',
          timestamp: lang === 'zh' ? '今天 08:30' : 'Today, 08:30',
          highlights: [
            {
              label: lang === 'zh' ? 'Sony WH-1000XM5' : 'Sony WH-1000XM5',
              detail: '¥1,899 (-¥200)',
              tone: 'success',
            },
            {
              label: lang === 'zh' ? '东京经济舱机票' : 'Tokyo Economy Flight',
              detail: lang === 'zh' ? '¥3,420 · 余票少' : '¥3,420 · low seats',
              tone: 'warning',
            },
            {
              label: lang === 'zh' ? '竞品更新日志' : 'Competitor Changelog',
              detail: lang === 'zh' ? '24h 无更新' : 'No update in 24h',
              tone: 'default',
            },
          ],
        },
      },
    },
    {
      prompt: lang === 'zh' ? '6人小团队选 Notion、Obsidian 还是飞书？' : 'Notion vs Obsidian vs Lark for 6 people?',
      card: {
        id: 'cloud-compare',
        type: 'comparison',
        payload: {
          verdict:
            lang === 'zh'
              ? '6 人小团队优先选 Notion'
              : 'Notion is the cleanest fit for 6 people',
          items: [
            { id: 'notion', name: 'Notion', recommended: true, badge: lang === 'zh' ? '推荐' : 'Pick' },
            { id: 'obsidian', name: 'Obsidian' },
            { id: 'feishu', name: lang === 'zh' ? '飞书' : 'Lark' },
          ],
          dimensions: [
            {
              label: lang === 'zh' ? '月费' : 'Monthly',
              values: { notion: '$60', obsidian: '$48', feishu: '¥0–300' },
            },
            {
              label: lang === 'zh' ? '本地离线' : 'Local-first',
              values: { notion: false, obsidian: true, feishu: false },
            },
            {
              label: lang === 'zh' ? '外部共享' : 'Sharing',
              values: {
                notion: lang === 'zh' ? '细粒度' : 'Granular',
                obsidian: lang === 'zh' ? '静态发布' : 'Publish',
                feishu: lang === 'zh' ? '企业管控' : 'Org-only',
              },
            },
          ],
        },
      },
    },
    {
      prompt: lang === 'zh' ? '周四发布节奏' : 'thursday release plan',
      card: {
        id: 'release-timeline',
        type: 'timeline',
        payload: {
          layout: 'horizontal',
          steps: [
            {
              timeOrStep: '10:00',
              title: lang === 'zh' ? '冻结分支' : 'Freeze Branch',
              note: lang === 'zh' ? '回归已通过' : 'Tests passed',
              state: 'done',
            },
            {
              timeOrStep: '14:00',
              title: lang === 'zh' ? '签名公证' : 'Sign & Notarize',
              note: lang === 'zh' ? '等待 Apple 公证' : 'Awaiting Apple',
              state: 'current',
            },
            {
              timeOrStep: '17:30',
              title: lang === 'zh' ? '发布日志' : 'Publish Notes',
              note: lang === 'zh' ? '同步用户群' : 'Notify users',
              state: 'upcoming',
            },
          ],
        },
      },
    },
    {
      prompt: lang === 'zh' ? '东京现在几点？' : 'what time is it in tokyo',
      card: {
        id: 'tokyo-clock',
        type: 'world_clock',
        payload: {
          primaryTime: '4:12 AM',
          primaryCity: 'Tokyo',
          subtitle: lang === 'zh' ? '明天 · 东京时间' : 'tomorrow, in Tokyo',
          hourAngle: 126,
          minuteAngle: 72,
          others: [
            { city: lang === 'zh' ? '上海' : 'Shanghai', time: '3:12 AM' },
            { city: lang === 'zh' ? '旧金山' : 'SF', time: '11:12 AM' },
          ],
        },
      },
    },
    {
      prompt: lang === 'zh' ? '本周每日请求量趋势' : 'weekly request trend',
      card: {
        id: 'weekly-chart',
        type: 'chart',
        payload: {
          kind: 'bar',
          headline: '+42% 周环比',
          subtitle: lang === 'zh' ? '周四达到本周峰值 1,420 次' : 'Peaked at 1,420 on Thu',
          points: [
            { label: 'Mon', value: 640 },
            { label: 'Tue', value: 820 },
            { label: 'Wed', value: 910 },
            { label: 'Thu', value: 1420, highlight: true },
            { label: 'Fri', value: 1180 },
          ],
        },
      },
    },
    {
      prompt: lang === 'zh' ? '推荐几家适合安静办公的咖啡馆' : 'quiet cafes to work from',
      card: {
        id: 'cafe-grid',
        type: 'entity_grid',
        payload: {
          headline: lang === 'zh' ? '精选 4 家安静办公去处' : '4 quiet spots nearby',
          items: [
            { title: 'Koffee Mameya', subtitle: lang === 'zh' ? '插座充足 · 安静' : 'Power outlets · Quiet', meta: '¥45 / 人', tag: lang === 'zh' ? '首选' : 'Top' },
            { title: 'Blue Bottle', subtitle: lang === 'zh' ? '采光好 · Wi-Fi 稳' : 'Bright · Fast Wi-Fi', meta: '¥42 / 人' },
            { title: 'Metal Hands', subtitle: lang === 'zh' ? '手冲稳定 · 桌大' : 'Large tables', meta: '¥38 / 人' },
            { title: 'Seesaw', subtitle: lang === 'zh' ? '开会方便' : 'Good for calls', meta: '¥35 / 人' },
          ],
        },
      },
    },
  ]

  return (
    <div className="min-h-screen bg-[#F3F4F6] px-4 py-8 text-[#111827]">
      <div className="mx-auto flex max-w-[490px] flex-col gap-6 rounded-[36px] bg-[#FFFFFF] p-6 shadow-[0_20px_60px_rgba(0,0,0,0.06)]">
        {/* Mode Switcher */}
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F6F6F5] px-3 py-2 text-[12px]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('markdown')}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                tab === 'markdown' ? 'bg-[#111111] text-[#FFFFFF]' : 'text-[#6B7280] hover:bg-[#000000]/5'
              }`}
            >
              真实 Markdown 管线
            </button>
            <button
              type="button"
              onClick={() => setTab('gallery')}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                tab === 'gallery' ? 'bg-[#111111] text-[#FFFFFF]' : 'text-[#6B7280] hover:bg-[#000000]/5'
              }`}
            >
              卡片画廊
            </button>
          </div>

          {tab === 'markdown' && (
            <button
              type="button"
              onClick={startStream}
              className="rounded-full bg-[#111111] px-3 py-1 font-medium text-[#FFFFFF] transition-opacity hover:opacity-85"
            >
              {streaming ? '流式输出中...' : '模拟流式输出'}
            </button>
          )}
        </div>

        {tab === 'markdown' ? (
          <div className="flex flex-col gap-4">
            <PromptBubble text="帮我看看今天早上的巡检，顺便把昨晚 $184 聚餐（4人，20%小费）算一下" />
            <div className="text-[15px] leading-relaxed text-[#111827]">
              <Markdown text={sampleMarkdown.slice(0, streamLen)} streaming={streaming} />
            </div>
          </div>
        ) : (
          <>
            {/* Interactive demo controls */}
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F6F6F5] px-3 py-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-1">
                {[2, 4, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPeople(n)}
                    className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                      people === n ? 'bg-[#111111] text-[#FFFFFF]' : 'text-[#6B7280] hover:bg-[#000000]/5'
                    }`}
                  >
                    {n} {lang === 'zh' ? '人' : 'ppl'}
                  </button>
                ))}
                {[0, 15, 20].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTipPct(t)}
                    className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                      tipPct === t ? 'bg-[#111111] text-[#FFFFFF]' : 'text-[#6B7280] hover:bg-[#000000]/5'
                    }`}
                  >
                    {t}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setDarkerSunset((v) => !v)}
                  className={`rounded-full px-2.5 py-1 font-medium text-[#FFFFFF] transition-colors ${
                    darkerSunset ? 'bg-[#C33900]' : 'bg-[#FF6430]'
                  }`}
                >
                  {darkerSunset ? '#C33900' : '#FF6430'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
                className="shrink-0 rounded-full bg-[#FFFFFF] px-2.5 py-1 font-semibold text-[#111111] shadow-xs"
              >
                {lang === 'zh' ? 'EN' : '中文'}
              </button>
            </div>

            {/* Feed */}
            <div className="flex flex-col gap-5">
              {feed.map((item) => (
                <div key={item.card.id} className="flex flex-col gap-2.5">
                  <PromptBubble text={item.prompt} />
                  <GenerativeCard card={item.card} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<PreviewApp />)
