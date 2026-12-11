import type { UseAudioBiblesResult } from '@youversion/platform-react-native-expo-core'

type ListAudioBibles = UseAudioBiblesResult['list']
type GetAudioChapter = UseAudioBiblesResult['getChapter']
type AudioBiblePageResult = Awaited<ReturnType<ListAudioBibles>>
type AudioChapterResult = Awaited<ReturnType<GetAudioChapter>>

type Generation<Value> = {
  epoch: number
  values: Map<string, Promise<Value>>
}

const listStores = new WeakMap<ListAudioBibles, Generation<AudioBiblePageResult>>()
const chapterStores = new WeakMap<GetAudioChapter, Generation<AudioChapterResult>>()
let cacheEpoch = 0

function valuesFor<Key extends object, Value>(
  root: WeakMap<Key, Generation<Value>>,
  key: Key,
): Map<string, Promise<Value>> {
  const existing = root.get(key)
  if (existing !== undefined && existing.epoch === cacheEpoch) {
    return existing.values
  }
  const values = new Map<string, Promise<Value>>()
  root.set(key, { epoch: cacheEpoch, values })
  return values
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

function pageKey(bibleId: number, pageSize: number, pageToken: string | undefined): string {
  return JSON.stringify([bibleId, pageSize, pageToken ?? null])
}

function chapterKey(audioBibleId: string, bookId: string, chapterId: string): string {
  return JSON.stringify([audioBibleId, bookId, chapterId])
}

/** One in-flight catalog page per list function, bible, and page token. Failures are not kept. */
export function loadCachedAudioBiblePage(
  list: ListAudioBibles,
  bibleId: number,
  pageSize: number,
  pageToken: string | undefined,
): Promise<AudioBiblePageResult> {
  const store = valuesFor(listStores, list)
  return remember(
    store,
    pageKey(bibleId, pageSize, pageToken),
    () => list({ bible_id: bibleId, page_size: pageSize, page_token: pageToken }),
    (value) => !value.ok,
  )
}

/** One in-flight chapter per getChapter function and recording chapter. Failures are not kept. */
export function loadCachedAudioChapter(
  getChapter: GetAudioChapter,
  audioBibleId: string,
  bookId: string,
  chapterId: string,
): Promise<AudioChapterResult> {
  const store = valuesFor(chapterStores, getChapter)
  return remember(
    store,
    chapterKey(audioBibleId, bookId, chapterId),
    () => getChapter(audioBibleId, bookId, chapterId),
    (value) => !value.ok,
  )
}

export function clearBibleAudioCatalogCache(): void {
  cacheEpoch += 1
}
