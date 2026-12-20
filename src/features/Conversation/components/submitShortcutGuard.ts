/**
 * Typing surfaces and controls keep their own keyboard behavior inside an approval card.
 */
export const isSubmitShortcutBlockedByTarget = (target: HTMLElement | null): boolean => {
  if (!target) return false;

  return (
    target.isContentEditable ||
    !!target.closest?.(
      'input, textarea, button, a, select, summary, [role="button"], [role="menuitem"], [role="option"], [role="tab"]',
    )
  );
};
