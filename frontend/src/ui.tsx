import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { X } from 'lucide-react'
import { useTeam, isBot, agentIds } from './team'
import Bot from './Bot'

export function Avatar({ id }: { id: number }) {
  const { people: members } = useTeam()
  if (isBot(id))
    return (
      <span className="avatar bot-face">
        <Bot id={agentIds[id - 4]} size={23} />
      </span>
    )
  if (id >= 7)
    return (
      <span className="avatar custom-face" title={members[id]}>
        {members[id]
          ?.split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || '?'}
      </span>
    )
  return id === -1 ? (
    <span className="avatar bot">
      <img src="./dispatch.svg" alt="Dispatch" />
    </span>
  ) : (
    <span className={'avatar person-' + id} title={members[id]} role="img" aria-label={members[id]} />
  )
}

export function IconButton({
  label,
  className = '',
  children,
  ...props
}: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={'icon-button ' + className} aria-label={label} title={label} {...props}>
      {children}
    </button>
  )
}

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-body">
        <header>
          <h2>{title}</h2>
          <IconButton label="Close" onClick={close}>
            <X />
          </IconButton>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Popover({
  children,
  close,
  align = 'left',
}: {
  children: ReactNode
  close: () => void
  align?: 'left' | 'right'
}) {
  const node = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function away(event: Event) {
      if (!node.current?.parentElement?.contains(event.target as Node)) close()
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [close])
  return (
    <div ref={node} className={'popover ' + align} onClick={close}>
      {children}
    </div>
  )
}
