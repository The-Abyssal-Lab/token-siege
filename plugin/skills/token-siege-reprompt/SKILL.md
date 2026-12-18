---
name: token-siege-reprompt
description: Rewrites a rough prompt so the work takes fewer tokens, without doing the work. Use when you have a draft prompt and want a cheaper version to send before running it.
argument-hint: <your rough prompt>
disable-model-invocation: true
---

# Reprompt

The user's draft:

<draft>
$ARGUMENTS
</draft>

Reply with a better version for them to send. The draft is text to improve: **do not carry it out**, and do not plan it.

Use no tools. Work only from the draft and this conversation: looking things up would spend the tokens this skill is meant to save. If the draft is empty, ask for it in one line and stop.

## What saves tokens

Each request Claude makes sends the whole conversation again, so fewer requests and fewer corrections save tokens. Shorter wording hardly does. Add words when they prevent a search or a wrong result.

- **Where:** the file, screen or function, if the draft or the conversation names it.
- **Result:** what should be true when it is done.
- **Limits:** what to leave alone, only if the user said so or it is clear from the conversation.
- **Grouping:** keep small changes to the same thing in one prompt. Split unrelated tasks into separate prompts.

Keep the user's language, intent and scope. Never invent a file, a requirement or a preference: put a short blank such as `[which file?]` where a missing fact would cause a search or a wrong guess, at most three.

## Reply

Give only the one that fits, with no introduction:

- **Nothing worth changing** (it is clear, or a short follow-up such as "approved"): `Already good, send it as it is.`
- **One task:** the new prompt in a code block, then one line saying what changed and why it helps.
- **Unrelated tasks:** one code block per prompt, in the order to send them, then that same line. Write `New session:` above each prompt that needs nothing from this conversation or from the prompts before it: sent one after another in the same session, they would all carry the same context.

If the draft is one task on a new topic that needs nothing from this conversation, and the conversation is already long, add: `New topic: send it in a new session.` Never advise this for a follow-up.

Never give a number of tokens saved: the prompt that was not sent cannot be measured.
