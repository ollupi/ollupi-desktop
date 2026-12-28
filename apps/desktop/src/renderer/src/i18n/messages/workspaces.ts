export const en = {
  add: {
    title: 'Add workspace',
    description: 'Each environment checks out its own copy on first use.',
    source: 'Workspace source',
    repository: 'GitHub repository',
    githubRepository: 'GitHub URL (HTTPS or SSH)',
    localFolder: 'Local folder',
    chooseFolder: 'Choose folder…',
    changeFolder: 'Change folder…',
    localHint: 'Only on this Mac. Edits are saved directly to the original files.',
    localUnavailable: 'Connect to the server started by Desktop on this Mac to add a local folder.',
    add: 'Add workspace',
    linkRepository: 'Link repository',
  },
}

export const zh: typeof en = {
  add: {
    title: '添加工作区',
    description: '每个环境首次使用时会各自下载一份，未提交的改动只留在当前环境。',
    source: '工作区来源',
    repository: 'GitHub 仓库',
    githubRepository: '仓库地址（HTTPS 或 SSH）',
    localFolder: '本地文件夹',
    chooseFolder: '选择文件夹…',
    changeFolder: '更换文件夹…',
    localHint: '仅限这台 Mac。修改会直接写入原文件夹。',
    localUnavailable: '请连接 Desktop 在这台 Mac 上启动的本机服务，然后添加本地文件夹。',
    add: '添加工作区',
    linkRepository: '关联仓库',
  },
}
