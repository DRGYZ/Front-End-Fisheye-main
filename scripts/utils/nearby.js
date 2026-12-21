// Cards can be detached and reinserted by filters. Start each load once,
// only after the target is actually near the viewport.
const pending = new WeakMap();
const nearby = typeof IntersectionObserver === 'undefined' ? null :
  new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      nearby.unobserve(target);
      pending.get(target)?.();
      pending.delete(target);
    }
  }, { rootMargin: '300px 0px' });

export function whenNearby(target, load) {
  if (!nearby) return load();
  pending.set(target, load);
  nearby.observe(target);
}
