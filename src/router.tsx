import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'

const EVENT = 'poketracker:navigate'

export function navigate(path: string) {
  history.pushState(null, '', path)
  dispatchEvent(new Event(EVENT))
  scrollTo(0, 0)
}

function subscribe(onChange: () => void) {
  addEventListener('popstate', onChange)
  addEventListener(EVENT, onChange)
  return () => {
    removeEventListener('popstate', onChange)
    removeEventListener(EVENT, onChange)
  }
}

export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname)

export function Link({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const onClick = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigate(href)
  }
  return <a href={href} onClick={onClick} {...props} />
}
