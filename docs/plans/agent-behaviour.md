# Plan: never lose a text or guess the next step with an agent (#153)

Findings 1 and 12 wait for pull request #149, which rewrites "Create an agent". They come in their own pull request.

1. **Server, chats.** A stop starts nothing. `DELETE /api/chats/:id/queue/:messageId` takes a waiting message back, `POST /api/chats/:id/queue` sends what waits, `GET /api/chats/search` finds chats by their words. Capital letter after "¿" and "¡".
2. **Page, chats.** The draft holds the skill too, and can get a text from outside the box. The box answers a single question. A waiting message can come back to the box. The card rests at its top. The Chat tab opens the chat that was open. A copy button on answers and code.
3. **Ways back.** A link may say where it comes from (`from`, kept in the browser's history), so a file and the agent settings go back to the chat.
4. **Agent page.** Settings save themselves, with a quiet "Saved" at each part. The tile says "Needs your answer". Long names take two lines, and a field says how many letters are left.
5. **Panel.** No `webrtc` line in the policy; the script still takes WebRTC away.

No open gap: two sub-agents read the issue, and its assumptions hold the decisions.
