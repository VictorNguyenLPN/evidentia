---
name: agent-testing-bot
description: 'Use for real bot-channel acceptance in Discord, Slack, Telegram, WeChat/Weixin, Lark/Feishu, QQ on macOS. Extends acceptance with native chat apps.'
---

# Evidentia Bot-Channel Verification

Use this only for a retained bot adapter or channel behavior explicitly targeted by the task. Read `../acceptance/SKILL.md` and `.agents/acceptance/PROJECT.md` for local targets, evidence and teardown. The Evidentia preset excludes some webhook routes; confirm the requested channel is enabled before running it. Do not enable all excluded channels for a smoke test.

Verify on a designated test account/channel with the intended Evidentia backend. Sending a real external message needs explicit authorization. Use a configured connector or supported API when available; the native guides below are optional macOS recipes, not Linux prerequisites. Missing channel tools or credentials leave that check blocked.

Record the sent input, observed reply and required rendered evidence in a local acceptance report. Upstream `lh acceptance` publication, an Electron install and a separate plan-approval gate are not required.

## Platforms

Each platform folder has an `index.md` (activation, navigation, send-message,
verification snippets) and a `test-<platform>-bot.sh` driver.

| Platform      | Guide                                    | Quick switcher |
| ------------- | ---------------------------------------- | -------------- |
| Discord       | [discord/index.md](./discord/index.md)   | `Cmd+K`        |
| Slack         | [slack/index.md](./slack/index.md)       | `Cmd+K`        |
| Telegram      | [telegram/index.md](./telegram/index.md) | `Cmd+F`        |
| WeChat / 微信 | [wechat/index.md](./wechat/index.md)     | `Cmd+F`        |
| Lark / 飞书   | [lark/index.md](./lark/index.md)         | `Cmd+K`        |
| QQ            | [qq/index.md](./qq/index.md)             | `Cmd+F`        |

## Shared driver contract

Every osascript platform script shares one interface:

```bash
./$PLATFORM/test-$PLATFORM-bot.sh $CHANNEL_OR_CONTACT $MESSAGE [$WAIT_SECONDS] [$SCREENSHOT_PATH]
```

The script activates the app, navigates to the channel/contact, sends the authorized test message, waits, and captures the result window through the inherited capture helper. Inspect the script and its target before use. The former iMessage Electron bridge guide is archived on `legacy` because its runtime was removed.

## osascript prerequisites

The osascript platforms drive real macOS apps (activate, keystroke, click, read
accessibility, screenshot). Read the generic skill's general macOS-automation
reference before a first bot run:
[../../acceptance/references/osascript.md](../../acceptance/references/osascript.md).
The target native app must already be running and logged in.

## Screen-recording gate (macOS-only)

Bot evidence is captured with OS-level `screencapture` (through
`capture-app-window.sh`), NOT CDP — so it comes out **entirely black** when macOS
Screen Recording (TCC) permission is missing OR the display is asleep / locked /
on a screensaver. Gate BEFORE any bot capture:

```bash
bash .agents/skills/acceptance/scripts/check-screen-recording.sh
```

Only exit 0 confirms both permission and a measured non-black frame. Missing
tools or an undetermined check must block capture, not count as a pass.

Keep the display awake for the whole capture session (`caffeinate -dimsu &`, kill
when done). Because this surface depends on OS capture and native macOS apps,
**bot channels are macOS-only — they do not run headless / in cloud.**
