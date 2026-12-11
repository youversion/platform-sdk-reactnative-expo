import type { UseAudioBiblesResult } from '@youversion/platform-react-native-expo-core'

type ListAudioBibles = UseAudioBiblesResult['list']
type GetAudioChapter = UseAudioBiblesResult['getChapter']
type AudioBiblePageResult = Awaited<ReturnType<ListAudioBibles>>
type AudioChapterResult = Awaited<ReturnType<GetAudioChapter>>

/** The provider a card is reading from. Cards under one provider share a cache. */
export type AudioCatalogSource = {
  appKey: string
  apiHost: string
  installationId: string
}

type Generation<Value> = {
  epoch: number
  values: Map<string, Promise<Value>>
}

let pages: Generation<AudioBiblePageResult> = { epoch: 0, values: new Map() }
let chapters: Generation<AudioChapterResult> = { epoch: 0, values: new Map() }
let cacheEpoch = 0

function valuesFor<Value>(store: Generation<Value>): Map<string, Promise<Value>> {
  if (store.epoch === cacheEpoch) {
    return store.values
  }
  store.epoch = cacheEpoch
  store.values = new Map()
  return store.values
}

function remember<Value>(
  store: Map<string, Promise<Value>>,
  key: string,
  load: () => Promise<Value>,
  failed: (value: Value) => boolean,
): Promise<Value> {
  const cached = store.get(key)
  if (cached !== undefined) {
    return cached
  }

  const stored = load()
    .then((value) => {
      if (failed(value) && store.get(key) === stored) {
        store.delete(key)
      }
      return value
    })
    .catch((error) => {
      if (store.get(key) === stored) {
        store.delete(key)
      }
      throw error
    })
  store.set(key, stored)
  return stored
}

function providerKey(source: AudioCatalogSource): string {
  return JSON.stringify([source.appKey, source.apiHost, source.installationId])
}

/** One in-flight catalog page per provider, bible, and page token. Failures are not kept. */
export function loadCachedAudioBiblePage(
  source: AudioCatalogSource,
  list: ListAudioBibles,
  bibleId: number,
  pageSize: number,
  pageToken: string | undefined,
): Promise<AudioBiblePageResult> {
  const key = JSON.stringify([providerKey(source), bibleId, pageSize, pageToken ?? null])
  return remember(
    valuesFor(pages),
    key,
    () => list({ bible_id: bibleId, page_size: pageSize, page_token: pageToken }),
    (value) => !value.ok,
  )
}

/** One in-flight chapter per provider and recording chapter. Failures are not kept. */
export function loadCachedAudioChapter(
  source: AudioCatalogSource,
  getChapter: GetAudioChapter,
  audioBibleId: string,
  bookId: string,
  chapterId: string,
): Promise<AudioChapterResult> {
  const key = JSON.stringify([providerKey(source), audioBibleId, bookId, chapterId])
  return remember(
    valuesFor(chapters),
    key,
    () => getChapter(audioBibleId, bookId, chapterId),
    (value) => !value.ok,
  )
}

export function clearBibleAudioCatalogCache(): void {
  cacheEpoch += 1
}
