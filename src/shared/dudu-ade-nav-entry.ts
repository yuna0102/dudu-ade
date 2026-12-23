/** A Dudu ADE panel as one stop in the app's back and forward history. */
export type DuduPanelNavEntry = {
  kind: 'dudu-panel'
  panel: 'board' | 'assets' | 'voice' | 'agents'
  agentsTab: 'dashboard' | 'instructions' | 'skills' | 'connections'
}
