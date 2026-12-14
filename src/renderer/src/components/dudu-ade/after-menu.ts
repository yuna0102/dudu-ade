/**
 * Runs an action once the open menu has closed and handed focus back. A dialog opened from inside a menu item
 * otherwise fights the menu's focus return and pointer lock, and its fields cannot be clicked.
 */
export const afterMenuCloses = (action: () => void): void => {
  window.setTimeout(() => requestAnimationFrame(action), 0)
}
