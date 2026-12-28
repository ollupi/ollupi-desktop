// System notifications and their switches in settings.

export const en = {
  approval: (tool: string) => `Waiting for your approval: ${tool}`,
  question: (question: string) => (question ? `Asks you: ${question}` : 'Has a question for you'),
  completed: 'Finished its turn',
  failed: (error: string) => (error ? `The turn failed: ${error}` : 'The turn failed'),

  settings: {
    waiting: 'Needs your attention',
    results: 'Turn results',
    dock: 'The Dock badge still counts conversations waiting for approval or an answer.',
    enabled: (count: number, total: number) => count ? `${count} of ${total} on` : 'All off',
    kinds: {
      approval: 'Approval requested',
      question: 'Answer needed',
      completed: 'Turn completed',
      failed: 'Turn failed',
    },
  },
}

export const zh: typeof en = {
  approval: (tool) => `等你审批：${tool}`,
  question: (question) => (question ? `向你提问：${question}` : '有问题要问你'),
  completed: '这一轮完成了',
  failed: (error) => (error ? `这一轮失败了：${error}` : '这一轮失败了'),

  settings: {
    waiting: '需要你处理',
    results: '执行结果',
    dock: '即使关闭通知，Dock 角标仍会显示等待审批或回答的会话数。',
    enabled: (count, total) => count ? `已开启 ${count} / ${total} 项` : '已全部关闭',
    kinds: {
      approval: '请求审批',
      question: '等待回答',
      completed: '本轮完成',
      failed: '本轮失败',
    },
  },
}
