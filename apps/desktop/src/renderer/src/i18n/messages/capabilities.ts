// The capabilities screen: what the agent can do, from skills, MCP servers
// and the tools it has built in, worded for someone who does not write code.

export const en = {
  title: 'Capabilities',
  all: 'All agents',
  filter: 'Filter by agent',
  serverDetails: 'Connection and tools',
  skillCount: (n: number) => n === 1 ? '1 skill' : `${n} skills`,
  serverCount: (n: number) => n === 1 ? '1 server' : `${n} servers`,
  noTools: 'No built-in tools for this selection.',
  tabs: {
    skills: {
      label: 'Skills',
      description: 'Ollupi picks a skill when its description matches your task.',
    },
    mcp: {
      label: 'MCP',
      description: 'Connect external services and check their status here.',
    },
    tools: {
      label: 'Built-in tools',
      description: 'Expand a group to see tool names and what each tool can change.',
    },
  },
  /** The built-in tool groups, by the provider ollupi or this app names. */
  groups: {
    workspace: { name: 'Files and commands', about: 'Reads and edits the files in your workspace, and runs commands there.' },
    web: { name: 'Web', about: 'Opens a web address and reads what is there.' },
    browser: { name: 'Browser', about: 'Looks at pages, clicks and fills in forms in the built-in browser, where you can watch and take over.' },
    plan: { name: 'Plan', about: 'Writes a plan for work with several steps and keeps it up to date.' },
    user_input: { name: 'Asking you', about: 'Stops to ask you when a choice is yours.' },
    subagents: { name: 'Helpers', about: 'Hands part of the work to a helper that works alongside it.' },
    hub: { name: 'Super Agent', about: 'Hands work to your projects, follows it, and keeps your todos.' },
    memory: { name: 'Memory', about: 'Looks up and writes down what it knows about you.' },
    skills: { name: 'Skills', about: 'Opens a skill when it needs one.' },
    cron: { name: 'Scheduled tasks', about: 'Creates, pauses and deletes scheduled tasks.' },
    context: { name: 'Long output', about: 'Reads back output too long to keep in the conversation at once.' },
    tool_registry: { name: 'Finding tools', about: 'Looks up which tools there are.' },
    deferred_tools: { name: 'Loading tools', about: 'Loads a tool when it needs it, so the others take no room until then.' },
  },
  toolCount: (n: number) => (n === 1 ? '1 tool' : `${n} tools`),
  /** Under an agent given none of the profile's skills. */
  noSkills: 'No skills assigned to this agent.',
  /** Under an agent whose role keeps no MCP server's tools. */
  noMcp: 'No MCP servers available to this agent.',
}

export const zh: typeof en = {
  title: '能力',
  all: '全部 agent',
  filter: '按 agent 筛选',
  serverDetails: '连接信息与工具',
  skillCount: (n) => `${n} 个技能`,
  serverCount: (n) => `${n} 台服务器`,
  noTools: '当前范围没有内置工具。',
  tabs: {
    skills: {
      label: '技能',
      description: 'Ollupi 会根据技能简介，选择适合当前任务的做法。',
    },
    mcp: {
      label: 'MCP',
      description: '连接外部服务，查看连接状态和可用工具。',
    },
    tools: {
      label: '内置工具',
      description: '展开分组，查看工具在权限规则中的名称和可能产生的影响。',
    },
  },
  groups: {
    workspace: { name: '文件和命令', about: '读写你工作区里的文件，在那里运行命令。' },
    web: { name: '网页', about: '打开一个网址，读上面的内容。' },
    browser: { name: '浏览器', about: '在内置浏览器里看网页、点按钮、填表，你可以看着，也可以接手。' },
    plan: { name: '计划', about: '把多步骤的事列成计划，边做边更新。' },
    user_input: { name: '问你', about: '轮到你做决定时，停下来问你。' },
    subagents: { name: '帮手', about: '把一部分工作交给帮手，一起做。' },
    hub: { name: 'Super Agent', about: '把事情交给各个项目、跟进进展、管你的待办。' },
    memory: { name: '记忆', about: '查找和记下关于你的事。' },
    skills: { name: '技能', about: '需要时打开一个技能。' },
    cron: { name: '定时任务', about: '创建、暂停和删除定时任务。' },
    context: { name: '长输出', about: '回头读那些太长、没法一次放进对话的输出。' },
    tool_registry: { name: '找工具', about: '查有哪些工具。' },
    deferred_tools: { name: '载入工具', about: '用到一个工具时才把它载入，没用到的不占地方。' },
  },
  toolCount: (n) => `${n} 个工具`,
  noSkills: '这个 agent 还没有分配到技能。',
  noMcp: '这个 agent 没有可用的 MCP 服务器。',
}
