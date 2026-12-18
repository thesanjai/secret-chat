import React, { useEffect, useRef, useState } from 'react'
import { Download, X, ChevronLeft, ChevronRight } from 'lucide-react'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export default function Viewer({ file, close }) {
  const dialog = useRef()
  const canvas = useRef()
  const [pdf, setPdf] = useState(null)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const downloadUrl = useRef(null)
  function download() {
    if (!downloadUrl.current) {
      downloadUrl.current = URL.createObjectURL(new Blob([file.bytes], { type: file.type }))
    }
    const link = document.createElement('a')
    link.href = downloadUrl.current
    link.download = file.name
    link.click()
  }
  const isText = file.type === 'text/plain'
  useEffect(() => {
    const modal = dialog.current
    modal.showModal()
    const hide = () => modal.classList.toggle('hiddenFile', document.hidden)
    const guard = (e) => {
      if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'c'].includes(e.key.toLowerCase()))
        e.preventDefault()
    }
    document.addEventListener('visibilitychange', hide)
    document.addEventListener('keydown', guard)
    let stopped = false,
      task
    async function load() {
      if (isText) return
      if (file.type === 'application/pdf') {
        const lib = await import('pdfjs-dist')
        if (stopped) return
        lib.GlobalWorkerOptions.workerSrc = worker
        task = lib.getDocument({
          data: new Uint8Array(file.bytes.slice(0)),
          isEvalSupported: false,
          maxImageSize: 16000000,
        })
        task.onPassword = () => setError('Password-protected PDFs cannot be previewed.')
        const doc = await task.promise
        if (!stopped) setPdf(doc)
      } else {
        const bitmap = await createImageBitmap(new Blob([file.bytes], { type: file.type }))
        if (!stopped) {
          const c = canvas.current
          const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height))
          c.width = bitmap.width * scale
          c.height = bitmap.height * scale
          c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height)
          setReady(true)
        }
        bitmap.close()
      }
    }
    load().catch(() => {
      if (!stopped) setError('This file could not be displayed.')
    })
    return () => {
      stopped = true
      if (downloadUrl.current) {
        URL.revokeObjectURL(downloadUrl.current)
        downloadUrl.current = null
      }
      task?.destroy()
      document.removeEventListener('visibilitychange', hide)
      document.removeEventListener('keydown', guard)
      modal.close()
    }
  }, [file])
  useEffect(() => {
    if (!pdf) return
    let cancelled = false,
      render
    async function paint() {
      setReady(false)
      const sheet = await pdf.getPage(page)
      if (cancelled) return
      const size = sheet.getViewport({ scale: 1 })
      const viewport = sheet.getViewport({ scale: 2000 / Math.max(size.width, size.height) })
      const c = canvas.current
      c.width = viewport.width
      c.height = viewport.height
      render = sheet.render({ canvasContext: c.getContext('2d'), viewport })
      await render.promise
      if (!cancelled) setReady(true)
    }
    paint().catch(() => {
      if (!cancelled) setError('This page could not be displayed.')
    })
    return () => {
      cancelled = true
      render?.cancel()
    }
  }, [pdf, page])
  return (
    <dialog
      className="viewer"
      aria-label="File preview"
      ref={dialog}
      onCancel={close}
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
    >
      <div className="viewerHead">
        <strong>{file.name}</strong>
        <button type="button" className="primary download" onClick={download}>
          <Download size={17} /> Download
        </button>
        <button aria-label="Close preview" onClick={close}>
          <X />
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : isText ? (
        <pre>{new TextDecoder().decode(file.bytes)}</pre>
      ) : (
        <>
          {!ready && <p>Opening preview…</p>}
          <canvas ref={canvas} hidden={!ready} />
        </>
      )}
      {pdf && pdf.numPages > 1 && (
        <div className="pages">
          <button
            aria-label="Previous page"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          {page} / {pdf.numPages}
          <button
            aria-label="Next page"
            disabled={page === pdf.numPages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      <small>Downloaded files stay on your device after you leave.</small>
    </dialog>
  )
}
