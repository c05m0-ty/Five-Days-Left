import type { Scene } from './events'
import { active } from './homestead'

export const longStories: Scene[] = [
  {
    id: 'footsteps',
    title: '两短一长',
    text: '门外有人按约好的节奏敲门。爬上台阶的脚步却多了一双。',
    earliest: 4,
    options: [
      {
        label: '借感应灯认清来人',
        require: 'S03',
        effect: { mind: 6, noise: 2, loot: { cookies: 1 }, contact: true },
        result: '灯亮了，是隔壁父女。他们给我留了份干粮。',
      },
      {
        label: '从门缝下递出字条',
        effect: { energy: -5, noise: 1, contact: true },
        result: '字条原路送了回来，上面写着下一次交换的时间。',
      },
      { label: '等脚步走远', effect: { mind: -3 }, result: '天亮时，门外只剩一排泥印。' },
    ],
  },
  {
    id: 'stair',
    title: '谁动了门口的绳子',
    text: '我出门前绑好的记号松开了。墙边多了一排拖拽的痕迹。',
    earliest: 7,
    options: [
      {
        label: '回看门口的录像',
        require: 'S06',
        effect: { mind: 6, guard: 6 },
        result: '原来楼上的人把一张桌子推到了门前，帮我挡了挡。',
      },
      {
        label: '小心地查看墙角',
        chance: 0.65,
        effect: { energy: -10, loot: { tape: 1, wood: 1 } },
        miss: { hp: -5, noise: 4, energy: -10 },
        result: '捡到几件散落的工具和木料。',
        failed: '锈钉划伤了手，身后的门也重重合上了。',
      },
      { label: '换个地方做记号', effect: { energy: -4, mind: -1 }, result: '这次我把记号藏得更深了一点。' },
    ],
  },
  {
    id: 'pests',
    title: '箱盖下的窸窣声',
    text: '堆肥箱边飞起一群小虫。新叶上已经有了细小的缺口。',
    weight: 3,
    when: (g) => active(g, 'A05') && g.home.residue > 1,
    options: [
      {
        label: '清理边角，重新盖紧',
        effect: { energy: -12, soil: -2 },
        result: '箱子重新封好，最外面的几株菜也保住了。',
      },
      { label: '用胶带补好松动的箱盖', pay: { tape: 1 }, effect: { soil: -3, mind: 2 }, result: '总算安静下来了。' },
      { label: '先顾屋里', effect: { soil: 4, mind: -3 }, result: '叶子又少了一圈，该给菜地松土了。' },
    ],
  },
  {
    id: 'truck',
    title: '巷口的废车',
    text: '旧货车横在街边，车斗内放着几块完好的隔板。附近还有零星的游荡者。',
    earliest: 10,
    options: [
      {
        label: '用绞盘把隔板拖回来',
        require: 'M05',
        pay: { rope: 1 },
        effect: { loot: { wood: 3 }, noise: 3, energy: -6 },
        result: '不用走进车斗就拉回了三块板。',
      },
      {
        label: '趁四下无人搬一块',
        chance: 0.78,
        effect: { loot: { wood: 1 }, energy: -9 },
        miss: { hp: -6, noise: 4, energy: -9 },
        result: '抱着板子跑回家时，手心全是汗。',
        failed: '躲闪时被碎玻璃擦伤。',
      },
      { label: '等它们散开', effect: { mind: 2 }, result: '天黑了，巷子里终于没了动静。' },
    ],
  },
  {
    id: 'rooftop',
    regions: ['city', 'suburb'],
    earliest: 13,
    weather: ['clear', 'heat'],
    title: '楼顶的白布',
    text: '对面楼顶飘着一块布，有人正试着让我注意到布上的字。',
    options: [
      {
        label: '用望远镜看清留言',
        require: 'S04',
        effect: { mind: 5, contact: true, favor: { seeds: 1 } },
        result: '他们在找愿意种菜的人。明早会有人把种子放在楼下。',
      },
      { label: '晃动镜子回应', effect: { noise: 2, contact: true, mind: 3 }, result: '有人朝这里挥了挥手。' },
      { label: '退到窗帘后面', effect: { noise: -2 }, result: '我记住了那扇窗。' },
    ],
  },
  {
    id: 'flood',
    regions: ['rural', 'suburb'],
    earliest: 12,
    weather: ['rain'],
    title: '淹到门槛的雨',
    text: '屋外排水沟已经漫了，门框下面开始渗水。工具箱搁在最里面。',
    options: [
      {
        label: '借工兵铲疏通水沟',
        require: 'shovel',
        effect: { energy: -8, guard: 7, noise: 2 },
        result: '雨水沿着沟渠流走。',
      },
      {
        label: '用旧毛毯堵住门缝',
        pay: { blanket: 1 },
        effect: { guard: 4, energy: -4 },
        result: '今晚不用踩着积水睡觉了。',
      },
      { label: '先把家当搬到高处', effect: { guard: -5, energy: -5 }, result: '东西都在，只是门框有些松动。' },
    ],
  },
  {
    id: 'almanac',
    title: '日历的背面',
    earliest: 25,
    text: '日历快翻到底了。一张纸背后印着去年秋游的合影，照片里的每个人都笑得很开心。',
    options: [
      {
        label: '翻一会儿旧书',
        require: 'book',
        effect: { mind: 10 },
        result: '从前划过的那一句话，如今读起来像是在写我自己。',
      },
      { label: '记下这一路的见闻', effect: { energy: -5, mind: 6 }, result: '纸上写满了名字，我还没有忘记他们。' },
      { label: '把日历翻过去', effect: { mind: 1 }, result: '又是平安的一天。' },
    ],
  },
  {
    id: 'lateBeacon',
    title: '收音机里的倒数',
    earliest: 51,
    text: '远处广播站的信号断断续续。手表和广播报出的时间已经差了三分钟。',
    options: [
      {
        label: '守着电台抄下补给时刻',
        built: 'radio',
        effect: { energy: -5, favor: { filter: 1, cookies: 2 } },
        result: '接应人员确认了地址。补给会在明早送到。',
      },
      {
        label: '花体力爬上高处听清信号',
        effect: { energy: -12, mind: 5, noise: 2, contact: true },
        result: '救援车队还在路上。他们没放弃这里。',
      },
      { label: '给表重新对时', effect: { mind: 2 }, result: '指针又开始一格一格地走。' },
    ],
  },
]
