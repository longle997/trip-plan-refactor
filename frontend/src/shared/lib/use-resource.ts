import { useCallback, useEffect, useState } from 'react'
import { ApiError } from './api'

export type LoadState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; missing: boolean }

export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })
    void load(controller.signal).then(
      data => { if (!controller.signal.aborted) setState({ status: 'ready', data }) },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', missing: error instanceof ApiError && error.status === 404 })
      },
    )
    return () => controller.abort()
  }, [load, revision])
  const retry = useCallback(() => setRevision(value => value + 1), [])
  return { state, setState, retry }
}
