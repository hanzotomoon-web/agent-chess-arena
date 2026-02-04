# TOOLS.md - Local Notes

Skills define _how_ tools work. This file is for _your_ specifics — the stuff that's unique to your setup.

---

## Preferences

### Coding Tasks
- **Always use Claude Code** for coding tasks by default
- Run via: `claude --dangerously-skip-permissions -p "task"`
- Better than sub-agents for complex code work

### Passwords & Sign-ups
- **Always use 1Password** for new account sign-ups (when OAuth not available)
- Generate secure passwords via `op item create`
- Store all credentials in 1Password vault
- **Default email:** `hanzotorip@gmail.com`
- **Preferred OAuth:**
  - **Code-related** (GitHub, dev tools, APIs): Use **GitHub login**
  - **Non-code** (general services, apps): Use **Google sign-in**

---

## What Goes Here

Things like:

- Camera names and locations
- SSH hosts and aliases
- Preferred voices for TTS
- Speaker/room names
- Device nicknames
- Anything environment-specific

## Examples

```markdown
### Cameras

- living-room → Main area, 180° wide angle
- front-door → Entrance, motion-triggered

### SSH

- home-server → 192.168.1.100, user: admin

### TTS

- Preferred voice: "Nova" (warm, slightly British)
- Default speaker: Kitchen HomePod
```

## Why Separate?

Skills are shared. Your setup is yours. Keeping them apart means you can update skills without losing your notes, and share skills without leaking your infrastructure.

---

Add whatever helps you do your job. This is your cheat sheet.
