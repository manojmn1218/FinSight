export interface ToastItem {
  id: string;
  title: string;
  desc: string;
  type?: 'success' | 'info' | 'warning';
}

const TOAST_EVENT = 'finsight:toast';

/** Dispatch a toast notification into the global stacked ToastStack. */
export function pushToast(title: string, desc: string, type: ToastItem['type'] = 'success'): void {
  const detail: ToastItem = {
    id: `tst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    desc,
    type,
  };
  window.dispatchEvent(new CustomEvent<ToastItem>(TOAST_EVENT, { detail }));
}

export { TOAST_EVENT };
