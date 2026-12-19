# 6. Memory and storage

**Storage** is where chats are saved. **Memory** decides which saved messages the model sees.

| | File | Now |
| --- | --- | --- |
| Storage | `src/mastra/storage/storage.ts` | One local file, `mastra_db/mastra.db` |
| Memory | `src/mastra/memory/conversation-memory.ts` | The last 20 messages of the current chat |

The model itself remembers nothing. Mastra loads the recent messages from storage and sends them along with each new question.

## Threads and resources

- A **thread** is one conversation. The web app calls it a chat.
- A **resource** is the owner of threads. The web app uses `owner` for all of them, because it has one user.

Threads with another resource never appear in the web app. Chats made in Mastra Studio are an example.

The assistant cannot see one chat from another. A name you mention in one chat is unknown in the next.

## Remembering more

`lastMessages` in `conversation-memory.ts` counts questions and answers alike, so 20 is about ten exchanges. A higher number gives longer recall, but the model reads all of it for each reply, which makes replies start later.

Every agent that uses `conversationMemory` shares this setting. For an agent with different needs, create another file in `src/mastra/memory/` and use it in that agent.

Mastra has more kinds of memory, for example [working memory](https://mastra.ai/docs/memory/working-memory), which keeps facts about the user. Scoped to the resource, it would carry facts from one chat to the next.

## The database file

`DATABASE_URL` sets the location, `mastra_db/mastra.db` by default. The `mastra_db` folder is created at start. Next to `mastra.db` you may see `mastra.db-wal` and `mastra.db-shm`. They belong to the database and can hold the newest messages. Git ignores the whole `mastra_db` folder.

**Back up:** stop the servers, then copy the `mastra_db` folder.

**Start empty:** stop the servers, then move the `mastra.db*` files somewhere else. A new database is created at the next start.

The files are not encrypted. Anyone who can read them can read the chats.

## What is saved

- For each chat: id, title, owner and dates. The title is the start of the first question.
- For each message: the text, the model's thinking, and tool calls with their results.

Deleting a chat in the web app deletes the chat and its messages. There is no undo.

Next: [7. Model provider](07-model-provider.md)
