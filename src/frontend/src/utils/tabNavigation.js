// Both tablists automatically activate the focused tab, including on wraparound.
export function navigateTabs(event) {
  const tabs = Array.from(event.currentTarget.querySelectorAll('[role="tab"]'));
  const current = tabs.indexOf(event.target);
  if (current < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
  const destinations = {
    ArrowRight: (current + 1) % tabs.length,
    ArrowLeft: (current + tabs.length - 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  };
  if (!Object.hasOwn(destinations, event.key)) return;
  event.preventDefault();
  const next = tabs[destinations[event.key]];
  next.focus();
  next.click();
}
