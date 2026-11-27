import { useEffect, useRef, useState } from 'react'
import { Upload, X } from 'lucide-react'
import defaultAvatar from '../assets/default-avatar.png'
import { useSession } from '../contexts'
import { safeUrl } from '../domain'
import { useAction } from '../hooks'
import { Field, Notice } from '../ui'

const DEFAULT_CROP = { x: 50, y: 50, zoom: 100 }
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_FILE_SIZE = 10 * 1024 * 1024
const OUTPUT_SIZE = 256

function avatarSource(profile) {
  if (/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(profile?.avatarImage || '')) {
    return { url: profile.avatarImage, local: true }
  }
  const url = safeUrl(profile?.avatarUrl)
  return url ? { url, local: false } : null
}

function placement(image, crop) {
  const scale = crop.zoom / Math.min(image.naturalWidth, image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  return { width, height, left: (100 - width) * crop.x / 100, top: (100 - height) * crop.y / 100 }
}

function cropImage(image, crop) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = OUTPUT_SIZE
  const { width, height, left, top } = placement(image, crop)
  const factor = OUTPUT_SIZE / 100
  canvas.getContext('2d').drawImage(image, left * factor, top * factor, width * factor, height * factor)
  return canvas.toDataURL('image/png')
}

function pictureStyle(image, crop) {
  return Object.fromEntries(Object.entries(placement(image, crop)).map(([key, value]) => [key, `${value}%`]))
}

export function ProfileAvatar({ profile }) {
  const source = avatarSource(profile)
  return <AvatarPicture key={source?.url} source={source} crop={profile?.avatarCrop || DEFAULT_CROP} />
}

function AvatarPicture({ source, crop }) {
  const [image, setImage] = useState(null)
  const [failed, setFailed] = useState(false)
  if (!source || failed) return <img className="avatar-default" src={defaultAvatar} alt="" />
  return <img className="avatar-crop-image" src={source.url} alt="" referrerPolicy="no-referrer"
    style={image ? pictureStyle(image, crop) : { visibility: 'hidden' }}
    onLoad={event => setImage(event.currentTarget)} onError={() => setFailed(true)} />
}

export function AvatarEditor({ profile, onClose }) {
  const { api, setAccount } = useSession()
  const [source, setSource] = useState(() => avatarSource(profile))
  const [url, setUrl] = useState(() => safeUrl(profile?.avatarUrl) || '')
  const [crop, setCrop] = useState(profile?.avatarCrop || DEFAULT_CROP)
  const [image, setImage] = useState(null)
  const [problem, setProblem] = useState(null)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dialog = useRef(null)
  const upload = useRef(null)
  const fileInput = useRef(null)
  const action = useAction()

  useEffect(() => {
    const modal = dialog.current
    if (!modal.open) modal.showModal()
    return () => {
      if (upload.current) URL.revokeObjectURL(upload.current)
    }
  }, [])

  function select(next) {
    if (upload.current && upload.current !== next.url) {
      URL.revokeObjectURL(upload.current)
      upload.current = null
    }
    setImage(null)
    setPreviewFailed(false)
    setSource(next)
    setCrop(DEFAULT_CROP)
    setProblem(null)
    action.clear()
  }

  function chooseFile(file) {
    if (!file || action.blocked) return
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_FILE_SIZE) {
      setProblem('Выберите PNG, JPEG, WebP или GIF размером до 10 МБ.')
      return
    }
    const previewUrl = URL.createObjectURL(file)
    select({ url: previewUrl, local: true })
    upload.current = previewUrl
    setUrl('')
  }

  function loadUrl() {
    const next = safeUrl(url.trim())
    if (!next) {
      setProblem('Укажите корректный URL изображения.')
      return
    }
    if (source?.url === next && image) {
      setProblem(null)
      return
    }
    select({ url: next, local: false })
  }

  function save(remove = false) {
    if (!remove && (!source || !image || (source.local ? url.trim() : safeUrl(url.trim()) !== source.url))) {
      setProblem('Сначала загрузите изображение для предпросмотра.')
      return
    }
    action.run(async () => {
      let body = {}
      if (!remove) body = source.local ? { image: cropImage(image, crop) } : { url: source.url, crop }
      const result = await api('/api/users/me/avatar', { method: 'PUT', body })
      setAccount(previous => previous
        ? { ...previous, profile: { ...previous.profile, avatarUrl: result.profile.avatarUrl,
          avatarImage: result.profile.avatarImage, avatarCrop: result.profile.avatarCrop } }
        : result)
      dialog.current?.close()
    })
  }

  return <dialog ref={dialog} className="avatar-dialog panel" aria-labelledby="avatar-editor-title" onClose={onClose}
    onCancel={event => { if (action.busy) event.preventDefault() }}
    onPaste={event => {
      const file = Array.from(event.clipboardData.files).find(item => item.type.startsWith('image/'))
      if (file) { event.preventDefault(); chooseFile(file) }
    }}>
    <div className="avatar-dialog-body stack">
      <header className="avatar-dialog-title">
        <h2 id="avatar-editor-title">Редактор аватара</h2>
        <button type="button" className="icon-button" aria-label="Закрыть редактор" disabled={action.busy}
          onClick={() => dialog.current.close()}><X size={19} /></button>
      </header>
      <div className="avatar-edit-tools">
        <div className="avatar-preview" aria-label="Предпросмотр аватара">
          {source && !previewFailed ? <img key={source.url} className="avatar-crop-image" src={source.url} alt=""
            referrerPolicy="no-referrer" style={image ? pictureStyle(image, crop) : { visibility: 'hidden' }}
            onLoad={event => setImage(event.currentTarget)} onError={() => {
              setImage(null)
              setPreviewFailed(true)
              setProblem('Изображение не удалось загрузить. Попробуйте другой адрес или файл.')
            }} /> : <img className="avatar-default" src={defaultAvatar} alt="" />}
        </div>
        {image ? <fieldset className="avatar-crop-controls" disabled={action.blocked}>
          {[['zoom', 'Масштаб', 100, 400], ['x', 'По горизонтали', 0, 100], ['y', 'По вертикали', 0, 100]]
            .map(([key, title, min, max]) => <label key={key}>{title}
              <input type="range" min={min} max={max} value={crop[key]}
                onChange={event => setCrop({ ...crop, [key]: Number(event.target.value) })} />
            </label>)}
        </fieldset> : <p className="muted">Добавьте изображение, чтобы выбрать видимую область.</p>}
      </div>
      <div className={`avatar-drop ${dragging ? 'avatar-drop--active' : ''}`} onDragOver={event => {
        event.preventDefault()
        setDragging(true)
      }} onDragLeave={() => setDragging(false)} onDrop={event => {
        event.preventDefault()
        setDragging(false)
        chooseFile(event.dataTransfer.files[0])
      }}>
        <input ref={fileInput} type="file" hidden accept={IMAGE_TYPES.join(',')} onChange={event => {
          chooseFile(event.target.files[0])
          event.target.value = ''
        }} />
        <button type="button" className="button button--secondary" disabled={action.blocked}
          onClick={() => fileInput.current.click()}><Upload size={17} /> Выбрать файл</button>
        <p className="muted">Перетащите изображение сюда или вставьте его из буфера обмена.</p>
      </div>
      <div className="avatar-url-row">
        <Field label="URL изображения" type="url" value={url} maxLength={2048} disabled={action.blocked}
          onChange={event => { setUrl(event.target.value); setProblem(null) }} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); loadUrl() }
          }} />
        <button type="button" className="button button--secondary" disabled={action.blocked || !url.trim()}
          onClick={loadUrl}>Загрузить</button>
      </div>
      <Notice tone="error">{problem || action.error}</Notice>
      <div className="actions">
        <button type="button" className="button button--primary" disabled={!image || !!problem || action.blocked}
          onClick={() => save()}>{action.busy ? 'Сохраняем…' : 'Сохранить аватар'}</button>
        {avatarSource(profile) && <button type="button" className="button button--quiet" disabled={action.blocked}
          onClick={() => save(true)}>Вернуть стандартный</button>}
      </div>
    </div>
  </dialog>
}
