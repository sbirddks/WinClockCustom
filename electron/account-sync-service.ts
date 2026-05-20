import type { AppSettings } from '../shared/app-types.js'

type SyncPushResult = {
  remoteFileId: string
}

type SyncPullResult = {
  remoteFileId: string
  settings: Partial<AppSettings>
}

type GitHubGistFile = {
  filename?: string
  content?: string
  raw_url?: string
}

type GitHubGistResponse = {
  id: string
  files?: Record<string, GitHubGistFile>
}

type GoogleDriveFile = {
  id: string
  name: string
}

type GoogleDriveListResponse = {
  files?: GoogleDriveFile[]
}

function createRemoteSettingsPayload(settings: AppSettings): string {
  const externalSettings = structuredClone(settings)

  externalSettings.accountSync = {
    ...externalSettings.accountSync,
    authToken: '',
    lastError: null,
  }

  return JSON.stringify(externalSettings, null, 2)
}

function parseRemoteSettingsPayload(payload: string): Partial<AppSettings> {
  return JSON.parse(payload) as Partial<AppSettings>
}

async function readErrorMessage(response: Response, fallbackMessage: string): Promise<string> {
  const responseText = await response.text()

  if (responseText.length === 0) {
    return fallbackMessage
  }

  try {
    const parsed = JSON.parse(responseText) as { error?: { message?: string }; message?: string }
    return parsed.error?.message ?? parsed.message ?? responseText
  } catch {
    return responseText
  }
}

async function githubRequest<T>(token: string, pathname: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)

  headers.set('Accept', 'application/vnd.github+json')
  headers.set('Authorization', `Bearer ${token}`)
  headers.set('Content-Type', 'application/json')
  headers.set('User-Agent', 'WinClockCustom')
  headers.set('X-GitHub-Api-Version', '2022-11-28')

  const response = await fetch(`https://api.github.com${pathname}`, {
    ...init,
    headers,
  })

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'GitHub 同步失敗。'))
  }

  return (await response.json()) as T
}

function getGitHubTargetFile(gist: GitHubGistResponse, filename: string): GitHubGistFile | null {
  if (!gist.files) {
    return null
  }

  return gist.files[filename] ?? Object.values(gist.files)[0] ?? null
}

async function pushToGitHub(settings: AppSettings): Promise<SyncPushResult> {
  const token = settings.accountSync.authToken.trim()

  if (token.length === 0) {
    throw new Error('GitHub 同步需要存取權杖。')
  }

  const content = createRemoteSettingsPayload(settings)
  const filename = settings.accountSync.filename

  if (settings.accountSync.remoteFileId) {
    const gist = await githubRequest<GitHubGistResponse>(token, `/gists/${settings.accountSync.remoteFileId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        description: 'WinClockCustom settings',
        files: {
          [filename]: {
            content,
          },
        },
      }),
    })

    return { remoteFileId: gist.id }
  }

  const gist = await githubRequest<GitHubGistResponse>(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({
      description: 'WinClockCustom settings',
      public: false,
      files: {
        [filename]: {
          content,
        },
      },
    }),
  })

  return { remoteFileId: gist.id }
}

async function pullFromGitHub(settings: AppSettings): Promise<SyncPullResult> {
  const token = settings.accountSync.authToken.trim()

  if (token.length === 0) {
    throw new Error('GitHub 同步需要存取權杖。')
  }

  if (!settings.accountSync.remoteFileId) {
    throw new Error('請先設定 GitHub 遠端檔案 ID。')
  }

  const gist = await githubRequest<GitHubGistResponse>(token, `/gists/${settings.accountSync.remoteFileId}`)
  const targetFile = getGitHubTargetFile(gist, settings.accountSync.filename)

  if (!targetFile?.content) {
    throw new Error('找不到可用的 GitHub 設定檔內容。')
  }

  return {
    remoteFileId: gist.id,
    settings: parseRemoteSettingsPayload(targetFile.content),
  }
}

async function googleRequest(input: string, token: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers)

  headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(input, {
    ...init,
    headers,
  })

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Google 同步失敗。'))
  }

  return response
}

async function googleJsonRequest<T>(input: string, token: string, init?: RequestInit): Promise<T> {
  const response = await googleRequest(input, token, init)
  return (await response.json()) as T
}

async function findGoogleDriveFile(token: string, filename: string): Promise<GoogleDriveFile | null> {
  const queryFilename = filename.replaceAll("'", String.raw`\'`)
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name='${queryFilename}' and trashed=false`,
    fields: 'files(id,name)',
    pageSize: '1',
  })
  const response = await googleJsonRequest<GoogleDriveListResponse>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, token)

  return response.files?.[0] ?? null
}

function createGoogleMultipartBody(filename: string, content: string): { body: string; boundary: string } {
  const boundary = `winclockcustom-${Date.now()}`
  const metadata = JSON.stringify({
    name: filename,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  })
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    content,
    `--${boundary}--`,
    '',
  ].join('\r\n')

  return { body, boundary }
}

async function uploadGoogleDriveSettings(
  token: string,
  filename: string,
  content: string,
  remoteFileId: string | null,
): Promise<SyncPushResult> {
  const { body, boundary } = createGoogleMultipartBody(filename, content)
  const requestUrl = remoteFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${remoteFileId}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart'
  const response = await googleJsonRequest<{ id: string }>(requestUrl, token, {
    method: remoteFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  })

  return { remoteFileId: response.id }
}

async function pushToGoogle(settings: AppSettings): Promise<SyncPushResult> {
  const token = settings.accountSync.authToken.trim()

  if (token.length === 0) {
    throw new Error('Google 同步需要存取權杖。')
  }

  const content = createRemoteSettingsPayload(settings)
  const filename = settings.accountSync.filename
  const existingRemoteFile = settings.accountSync.remoteFileId
    ? { id: settings.accountSync.remoteFileId, name: filename }
    : await findGoogleDriveFile(token, filename)

  return uploadGoogleDriveSettings(token, filename, content, existingRemoteFile?.id ?? null)
}

async function pullFromGoogle(settings: AppSettings): Promise<SyncPullResult> {
  const token = settings.accountSync.authToken.trim()

  if (token.length === 0) {
    throw new Error('Google 同步需要存取權杖。')
  }

  const remoteFile = settings.accountSync.remoteFileId
    ? { id: settings.accountSync.remoteFileId, name: settings.accountSync.filename }
    : await findGoogleDriveFile(token, settings.accountSync.filename)

  if (!remoteFile) {
    throw new Error('找不到 Google Drive 上的設定檔。')
  }

  const response = await googleRequest(`https://www.googleapis.com/drive/v3/files/${remoteFile.id}?alt=media`, token)
  const content = await response.text()

  return {
    remoteFileId: remoteFile.id,
    settings: parseRemoteSettingsPayload(content),
  }
}
 
export async function pushSettingsToProvider(settings: AppSettings): Promise<SyncPushResult> {
  switch (settings.accountSync.provider) {
    case 'github':
      return pushToGitHub(settings)
    case 'google':
      return pushToGoogle(settings)
    default:
      throw new Error('尚未支援的帳號同步 provider。')
  }
}

export async function pullSettingsFromProvider(settings: AppSettings): Promise<SyncPullResult> {
  switch (settings.accountSync.provider) {
    case 'github':
      return pullFromGitHub(settings)
    case 'google':
      return pullFromGoogle(settings)
    default:
      throw new Error('尚未支援的帳號同步 provider。')
  }
}
