import { useSyncExternalStore } from 'react'

const phone = window.matchMedia('(max-width: 760px)')
const listen = (listener: () => void) => { phone.addEventListener('change', listener); return () => phone.removeEventListener('change', listener) }
/** For drawings that need another arrangement on a narrow screen. Everything else is done in CSS. */
export const usePhone = () => useSyncExternalStore(listen, () => phone.matches)
