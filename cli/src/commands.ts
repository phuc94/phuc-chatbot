/**
 * The slash commands, and the suggestions shown while one is typed: `/` lists them all, `/ef` narrows to
 * /effort, and `/effort ` lists its levels.
 */
import { PERMISSION_MODE_DESCRIPTIONS, PERMISSION_MODES } from '@phuc/shared/permissions'
import { THINKING_EFFORT_LABELS, THINKING_EFFORTS } from '@phuc/shared/types'

export type Command = {
  name: string
  aliases?: string[]
  args?: string
  description: string
  /** Values offered after the name, such as the effort levels. */
  choices?: { value: string; description: string }[]
}

export const COMMANDS: Command[] = [
  { name: 'new', description: 'Start a new chat' },
  { name: 'threads', aliases: ['chats'], description: 'Pick a saved chat (d deletes)' },
  {
    name: 'effort',
    args: '[level]',
    description: 'Show or set the thinking effort',
    choices: THINKING_EFFORTS.map((value) => ({ value, description: THINKING_EFFORT_LABELS[value] })),
  },
  {
    name: 'mode',
    args: '[mode]',
    description: 'How file changes and commands are approved (Shift+Tab or Alt+M cycles)',
    choices: PERMISSION_MODES.map((value) => ({ value, description: PERMISSION_MODE_DESCRIPTIONS[value] })),
  },
  {
    name: 'workspace',
    aliases: ['cd'],
    args: '[dir]',
    description: 'Folder for files and commands',
    choices: [
      { value: '.', description: 'The folder you started in' },
      { value: 'default', description: 'Back to WORKSPACE_DIR' },
    ],
  },
  { name: 'basalt', description: 'Show or hide the live Basalt line' },
  { name: 'thinking', description: "Show or hide the model's thinking" },
  { name: 'stop', description: 'Stop the reply' },
  { name: 'help', aliases: ['?'], description: 'List the commands and keys' },
  { name: 'exit', aliases: ['quit', 'q'], description: 'Quit' },
]

export type Suggestion = {
  /** What Tab puts in the input. */
  completion: string
  label: string
  hint?: string
  description: string
}

/** Suggestions for what is typed so far, or none when it is not a command. */
export function suggest(input: string): Suggestion[] {
  if (!input.startsWith('/')) return []
  const space = input.indexOf(' ')
  if (space === -1) {
    const typed = input.slice(1).toLowerCase()
    return COMMANDS.filter((c) => [c.name, ...(c.aliases ?? [])].some((n) => n.startsWith(typed))).map((c) => ({
      completion: `/${c.name}${c.args ? ' ' : ''}`,
      label: `/${c.name}`,
      hint: c.args,
      description: c.description,
    }))
  }
  const name = input.slice(1, space).toLowerCase()
  const command = COMMANDS.find((c) => c.name === name || c.aliases?.includes(name))
  const typed = input.slice(space + 1)
  if (!command?.choices || typed.includes(' ')) return []
  return command.choices
    .filter((choice) => choice.value.startsWith(typed) && choice.value !== typed)
    .map((choice) => ({ completion: `/${command.name} ${choice.value}`, label: choice.value, description: choice.description }))
}

export const HELP = [
  ...COMMANDS.map((c) => `/${`${c.name}${c.args ? ` ${c.args}` : ''}`.padEnd(18)} ${c.description}`),
  '',
  'Keys: Enter send · Esc stop the reply · Shift+Tab or Alt+M permission mode · ↑ ↓ earlier messages · Tab complete · Ctrl+C quit',
].join('\n')
