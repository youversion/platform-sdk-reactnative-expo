import { useYouVersion } from '@youversion/platform-react-native-expo-core'
import type { BibleChapterPickerSelectData } from '../../types/bible-ui-types'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useLocale } from '../../i18n/locale-context'
import { catalogFromBooksBody } from '../../lib/bible-book-title'
import { versionMetaFromBody } from '../../lib/bible-version-abbreviation'
import { sameVersionFilters, type InternalVersionFilterProps } from '../../lib/version-filter-props'
import { isUsableBibleVersion, isVersionIdDecidablyUnusable } from '../../lib/version-usability'
import {
  booksFromCatalog,
  visibleChapterPickerBooks,
  type ChapterPickerBook,
  type ChapterPickerOrder,
} from './chapter-picker-model'

export type ChapterPickerLoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; books: readonly ChapterPickerBook[] }

export type ChapterPickerController = {
  loadState: ChapterPickerLoadState
  visibleBooks: readonly ChapterPickerBook[]
  query: string
  order: ChapterPickerOrder
  expandedBookId: string | null
  pendingChapterId: string | null
  setQuery: (query: string) => void
  setOrder: (order: ChapterPickerOrder) => void
  setExpandedBookId: (bookId: string | null) => void
  retry: () => void
  selectChapter: (book: string, chapter: string) => Promise<boolean>
}

export function useChapterPicker({
  book,
  versionId,
  onSelect,
}: {
  book: string
  versionId: number
  onSelect?: (data: BibleChapterPickerSelectData) => void | Promise<void>
}): ChapterPickerController {
  const { fetchBibleContent, permittedVersionIds, excludedVersionIds, permittedLanguageTags } =
    useYouVersion()
  const { lng } = useLocale()
  const incomingFilters: InternalVersionFilterProps = {
    permittedVersionIds,
    excludedVersionIds,
    permittedLanguageTags,
  }
  const [filters, setFilters] = useState(incomingFilters)
  const filtersMatch = sameVersionFilters(filters, incomingFilters)
  if (!filtersMatch) {
    setFilters(incomingFilters)
  }
  let activeFilters = filters
  if (!filtersMatch) {
    activeFilters = incomingFilters
  }
  const [loadState, setLoadState] = useState<ChapterPickerLoadState>({ status: 'loading' })
  if (!filtersMatch && loadState.status !== 'loading') {
    setLoadState({ status: 'loading' })
  }
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState<ChapterPickerOrder>('traditional')
  const [storedExpandedBookId, setExpandedBookId] = useState<string | null>(book)
  const [prevBook, setPrevBook] = useState(book)
  const [pendingChapterId, setPendingChapterId] = useState<string | null>(null)
  const selectionPendingRef = useRef(false)
  const loadedLanguageTagRef = useRef<string | null>(null)
  const [requestGeneration, setRequestGeneration] = useState(0)

  // Expand the book prop on this render. An effect would apply it a paint
  // later and could replace a book the user is opening.
  if (book !== prevBook) {
    setPrevBook(book)
    setExpandedBookId(book)
  }
  const expandedBookId = book !== prevBook ? book : storedExpandedBookId

  useEffect(() => {
    let cancelled = false
    setLoadState({ status: 'loading' })
    loadedLanguageTagRef.current = null

    const load = async () => {
      if (isVersionIdDecidablyUnusable(versionId, activeFilters)) {
        setLoadState({ status: 'error' })
        return
      }
      if (activeFilters.permittedLanguageTags !== undefined) {
        const versionResponse = await fetchBibleContent({ path: `/v1/bibles/${versionId}` })
        if (cancelled) return
        const { languageId } = versionMetaFromBody(versionResponse.body)
        loadedLanguageTagRef.current = languageId
        if (
          versionResponse.status !== 200 ||
          !isUsableBibleVersion(
            { id: versionId, languageTag: languageId ?? undefined },
            activeFilters,
          )
        ) {
          setLoadState({ status: 'error' })
          return
        }
      }

      const response = await fetchBibleContent({ path: `/v1/bibles/${versionId}/books` })
      if (cancelled) return
      if (response.status !== 200) {
        setLoadState({ status: 'error' })
        return
      }
      const catalog = catalogFromBooksBody(response.body)
      setLoadState(
        catalog === null
          ? { status: 'error' }
          : { status: 'ready', books: booksFromCatalog(catalog) },
      )
    }

    void load().catch(() => {
      if (!cancelled) setLoadState({ status: 'error' })
    })

    return () => {
      cancelled = true
    }
  }, [activeFilters, fetchBibleContent, requestGeneration, versionId])

  const visibleBooks = useMemo(
    () =>
      loadState.status === 'ready'
        ? visibleChapterPickerBooks(loadState.books, query, order, lng)
        : [],
    [lng, loadState, order, query],
  )

  const retry = useCallback(() => setRequestGeneration((generation) => generation + 1), [])
  const selectChapter = useCallback(
    async (selectedBook: string, selectedChapter: string) => {
      if (selectionPendingRef.current) return false
      if (!isSelectionAllowed(versionId, activeFilters, loadedLanguageTagRef.current)) return false
      selectionPendingRef.current = true
      setPendingChapterId(`${selectedBook}.${selectedChapter}`)
      try {
        await onSelect?.({ book: selectedBook, chapter: selectedChapter, versionId })
        return true
      } catch {
        return false
      } finally {
        selectionPendingRef.current = false
        setPendingChapterId(null)
      }
    },
    [activeFilters, onSelect, versionId],
  )

  return {
    loadState,
    visibleBooks,
    query,
    order,
    expandedBookId,
    pendingChapterId,
    setQuery,
    setOrder,
    setExpandedBookId,
    retry,
    selectChapter,
  }
}

function isSelectionAllowed(
  versionId: number,
  filters: InternalVersionFilterProps,
  languageTag: string | null,
): boolean {
  if (isVersionIdDecidablyUnusable(versionId, filters)) {
    return false
  }
  if (filters.permittedLanguageTags === undefined) {
    return true
  }
  if (languageTag === null) {
    return false
  }
  return isUsableBibleVersion({ id: versionId, languageTag }, filters)
}
