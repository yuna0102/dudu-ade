import { useAppStore } from '@/store'
import { FEATURE_TIP_IDS } from '../../../../shared/feature-tips'
import type { OnboardingState } from '../../../../shared/onboarding-state-types'

const ONBOARDING_REOPENED_EVENT = 'orca:onboarding-reopened'

export async function showOnboardingFromRenderer(): Promise<void> {
  const nextOnboarding = await window.api.onboarding.update({
    closedAt: null,
    outcome: null,
    lastCompletedStep: -1,
    // Manual reopening clears dismissal while preserving activation history.
    checklist: { dismissed: false }
  })
  window.dispatchEvent(
    new CustomEvent<OnboardingState>(ONBOARDING_REOPENED_EVENT, { detail: nextOnboarding })
  )
}

/** A first run starts with Dudu ADE's own guide, so the original questions count as answered. */
export function withoutFirstRunFlow(state: OnboardingState): OnboardingState {
  if (state.closedAt !== null) {
    return state
  }
  const closed = { closedAt: Date.now(), outcome: 'completed' as const }
  void window.api.onboarding.update({ ...closed, checklist: { dismissed: true } })
  const store = useAppStore.getState()
  void store.updateSettings({ theme: 'dark' })
  store.setSetupGuideSidebarDismissed(true)
  store.markFeatureTipsSeen([...FEATURE_TIP_IDS])
  return { ...state, ...closed, checklist: { ...state.checklist, dismissed: true } }
}

export function onOnboardingReopened(callback: (state: OnboardingState) => void): () => void {
  const listener = (event: Event): void => {
    callback((event as CustomEvent<OnboardingState>).detail)
  }
  window.addEventListener(ONBOARDING_REOPENED_EVENT, listener)
  return () => window.removeEventListener(ONBOARDING_REOPENED_EVENT, listener)
}
