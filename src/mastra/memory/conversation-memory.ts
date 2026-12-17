/**
 * What an agent remembers: the recent messages of the current conversation (a "thread").
 *
 * There is no storage setting here on purpose. Memory uses the storage of the Mastra instance it is
 * registered on (storage/storage.ts). See docs/06-memory-and-storage.md.
 */
import { Memory } from '@mastra/memory'

export const conversationMemory = new Memory({
  options: {
    // Counts every stored message, questions and answers alike. More gives longer recall but slower replies.
    lastMessages: 20,
  },
})
