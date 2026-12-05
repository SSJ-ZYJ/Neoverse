import { type LayoutHandoffHandle, type LayoutHandoffRect, reconcileLayoutHandoff } from '@neoverse-ui/motion';

const activeHandoffs = new WeakMap<HTMLElement, LayoutHandoffHandle>();

export function cancelLayoutHandoff(root: HTMLElement | null | undefined) {
  if (!root) return;
  activeHandoffs.get(root)?.cancel();
  activeHandoffs.delete(root);
}

export function playLayoutHandoff(root: HTMLElement, previous: ReadonlyMap<string, LayoutHandoffRect>) {
  cancelLayoutHandoff(root);
  const handoff = reconcileLayoutHandoff(root, previous);
  if (handoff.animations.length === 0) return;
  activeHandoffs.set(root, handoff);
  void handoff.finished.then(() => {
    if (activeHandoffs.get(root) === handoff) activeHandoffs.delete(root);
  });
}
