/**
 * Interim copy of `platform-sdk-react` `AudioBiblesClient` (YPE-6941 / PR #529).
 * Delete this folder when `@youversion/platform-core` publishes `AudioBiblesClient`.
 */
import {
  getHttpStatus,
  type ApiClient,
  type BibleBook,
  type BibleChapter,
  type Collection,
} from '@youversion/platform-core'
import * as z from 'zod/mini'

import {
  AudioBibleChapterIdSchema,
  AudioBibleChapterSchema,
  AudioBibleCollectionWireSchema,
  AudioBibleIdSchema,
  AudioBibleIndexSchema,
  AudioBibleSchema,
  GetAudioBiblesOptionsSchema,
  type AudioBible,
  type AudioBibleChapter,
  type AudioBibleIndex,
  type GetAudioBiblesOptions,
} from './schemas/audio-bible'
import { BibleBookIdSchema, BibleBookSchema } from './schemas/book'
import { BibleChapterSchema } from './schemas/chapter'
import { object } from './schemas/object'

export type { GetAudioBiblesOptions }

const AUDIO_BIBLES_PATH = '/v1-beta/audio-bibles'

const BookCollectionSchema = object({ data: z.array(BibleBookSchema) })
const ChapterCollectionSchema = object({ data: z.array(BibleChapterSchema) })

type AudioBiblesQuery = {
  bible_id?: number
  'language_ranges[]'?: string[]
  page_size?: number
  page_token?: string
}

/**
 * Client for the beta Audio Bibles API at `/v1-beta/audio-bibles`.
 *
 * Every call uses the app key on `ApiClient` and works signed out. The catalog
 * is scoped to the app, and the server applies licensing. When a token is
 * passed, it is sent as `Authorization: Bearer` for request telemetry only.
 *
 * Recording ids and page tokens are opaque: pass them back unchanged. An id is
 * issued by the listing that returned it and can differ in another listing.
 */
export class AudioBiblesClient {
  private client: ApiClient

  constructor(client: ApiClient) {
    this.client = client
  }

  async getAudioBibles(
    options: GetAudioBiblesOptions = {},
    lat?: string,
  ): Promise<Collection<AudioBible>> {
    const parsed = GetAudioBiblesOptionsSchema.parse(options)
    const query: AudioBiblesQuery = {}
    if (parsed.bible_id !== undefined) query.bible_id = parsed.bible_id
    if (parsed.language_ranges !== undefined) {
      query['language_ranges[]'] = [...parsed.language_ranges]
    }
    if (parsed.page_size !== undefined) query.page_size = parsed.page_size
    if (parsed.page_token != null) query.page_token = parsed.page_token

    const response = await this.client.getWithStatus<unknown>(
      AUDIO_BIBLES_PATH,
      query,
      telemetryHeaders(lat),
    )
    if (response.status === 204) {
      return { data: [], next_page_token: null }
    }
    const parsedPage = AudioBibleCollectionWireSchema.safeParse(response.data)
    if (!parsedPage.success) throw contractError(parsedPage.error)
    const page = parsedPage.data
    return {
      data: page.data,
      next_page_token: page.next_page_token || null,
      total_size: page.total_size,
    }
  }

  async getAudioBible(audioBibleId: string, lat?: string): Promise<AudioBible> {
    return this.getResource(AudioBibleSchema, audioBibleId, [], lat)
  }

  async getIndex(audioBibleId: string, lat?: string): Promise<AudioBibleIndex> {
    return this.getResource(AudioBibleIndexSchema, audioBibleId, ['index'], lat)
  }

  async getBooks(audioBibleId: string, lat?: string): Promise<BibleBook[]> {
    const books = await this.getResource(BookCollectionSchema, audioBibleId, ['books'], lat)
    return books.data as BibleBook[]
  }

  async getBook(audioBibleId: string, bookId: string, lat?: string): Promise<BibleBook> {
    const book = BibleBookIdSchema.parse(bookId)
    return this.getResource(BibleBookSchema, audioBibleId, ['books', book], lat) as Promise<BibleBook>
  }

  async getChapters(
    audioBibleId: string,
    bookId: string,
    lat?: string,
  ): Promise<BibleChapter[]> {
    const book = BibleBookIdSchema.parse(bookId)
    const path = ['books', book, 'chapters']
    const chapters = await this.getResource(ChapterCollectionSchema, audioBibleId, path, lat)
    return chapters.data
  }

  async getChapter(
    audioBibleId: string,
    bookId: string,
    chapterId: string,
    lat?: string,
  ): Promise<AudioBibleChapter | null> {
    const book = BibleBookIdSchema.parse(bookId)
    const chapter = AudioBibleChapterIdSchema.parse(chapterId)
    const path = ['books', book, 'chapters', chapter]
    return this.getResource(AudioBibleChapterSchema, audioBibleId, path, lat).catch(nullOnNotFound)
  }

  private async getResource<T>(
    schema: z.ZodMiniType<T>,
    audioBibleId: string,
    path: string[],
    lat?: string,
  ): Promise<T> {
    const id = AudioBibleIdSchema.parse(audioBibleId)
    const segments = [id, ...path].map(encodeURIComponent).join('/')
    const body = await this.client.get<unknown>(
      `${AUDIO_BIBLES_PATH}/${segments}`,
      undefined,
      telemetryHeaders(lat),
    )
    const parsed = schema.safeParse(body)
    if (!parsed.success) throw contractError(parsed.error)
    return parsed.data
  }
}

/** Expo: only an explicit caller token is sent; there is no web session global. */
function telemetryHeaders(lat?: string): { Authorization: string } | undefined {
  return lat ? { Authorization: `Bearer ${lat}` } : undefined
}

function contractError(error: z.core.$ZodError): Error {
  return new Error(`Unexpected audio Bibles API response: ${error.message}`)
}

function nullOnNotFound(error: Error): null {
  if (getHttpStatus(error) === 404) return null
  throw error
}