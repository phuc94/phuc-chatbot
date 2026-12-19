'use client'

/**
 * The thinking effort and permission mode picked in the composer. Both are preferences of this browser.
 */

import { DEFAULT_PERMISSION_MODE, isPermissionMode, type PermissionMode } from '@phuc/shared/permissions'
import { DEFAULT_THINKING_EFFORT, isThinkingEffort, type ThinkingEffort } from '@phuc/shared/types'
import { useStoredChoice } from './use-stored-choice'

export const useThinkingEffort = () => useStoredChoice<ThinkingEffort>('thinking-effort', isThinkingEffort, DEFAULT_THINKING_EFFORT)

export const usePermissionMode = () => useStoredChoice<PermissionMode>('permission-mode', isPermissionMode, DEFAULT_PERMISSION_MODE)
