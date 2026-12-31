# First Win runner

This program builds each prospect's "first win" with no one watching. It asks the website for a booked build, has EZ Coder build it in a sealed box on this machine, has a second, separate agent test it, and gives you a private link. It makes a public link only when you press reveal on the site, and deletes everything when you press close.

It must run on a machine that stays on. The plan is a Linux machine (or Windows with WSL2). A Mac works too.

## Set it up on Linux or WSL2

You need: Node 24, this repository, about 20 GB of free disk and 8 GB of memory. You do the `sudo` steps once.

**1. Windows only: turn on systemd in WSL.** In WSL, make sure `/etc/wsl.conf` has these two lines, then run `wsl --shutdown` in Windows and open WSL again.

```
[boot]
systemd=true
```

**2. Install Docker without root ("rootless").** If something escapes from Docker, it then has only your user's rights, not the whole machine's.

```bash
sudo apt-get install -y uidmap dbus-user-session curl
curl -fsSL https://get.docker.com | sudo sh
sudo systemctl disable --now docker.service docker.socket
dockerd-rootless-setuptool.sh install
sudo loginctl enable-linger "$USER"
docker context use rootless
```

**3. Turn on limits.** Without this, rootless Docker ignores the CPU limit.

```bash
sudo mkdir -p /etc/systemd/system/user@.service.d
printf '[Service]\nDelegate=cpu cpuset io memory pids\n' | sudo tee /etc/systemd/system/user@.service.d/delegate.conf
sudo systemctl daemon-reload
```

Restart the machine (WSL: `wsl --shutdown`).

**4. Get the code's packages and fill in the settings.** In the repository folder:

```bash
npm ci
cp scripts/first-win-runner/env.example scripts/first-win-runner/.env
chmod 600 scripts/first-win-runner/.env
nano scripts/first-win-runner/.env
```

Fill in the site address, the runner token (the same as on the site) and the Anthropic key. For links you can open from your other devices, set `FIRST_WIN_BIND_ADDRESS` to the answer of `tailscale ip -4`. On WSL, Tailscale has to run inside WSL for that.

**5. Build the boxes and check everything.** The first command takes 10 to 40 minutes, once.

```bash
npx tsx scripts/first-win-runner/cli.ts setup
npx tsx scripts/first-win-runner/cli.ts doctor
```

Do not start until doctor says "Everything is in place". Each line that starts with FIX says what to do.

**6. Start it.**

```bash
npx tsx scripts/first-win-runner/cli.ts start
```

Ctrl+C stops the program, not the builds. The next start picks them up.

**7. Optional: start by itself after a restart.** Save this as `~/.config/systemd/user/first-win-runner.service`, with your own two paths (`which npx` gives the second one):

```
[Unit]
Description=First Win runner
After=docker.service

[Service]
WorkingDirectory=/home/you/Prestyj-website
ExecStart=/home/you/.nvm/versions/node/v24.0.0/bin/npx tsx scripts/first-win-runner/cli.ts start
Environment=PATH=/home/you/.nvm/versions/node/v24.0.0/bin:/usr/local/bin:/usr/bin:/bin
Restart=always
RestartSec=30

[Install]
WantedBy=default.target
```

Then: `systemctl --user daemon-reload && systemctl --user enable --now first-win-runner`. Read its log with `journalctl --user -u first-win-runner -f`.

## Set it up on a Mac

Install and open Docker Desktop, then do steps 4, 5 and 6.

## Day to day

| You want to                                  | Do this                                                                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| See builds and their links on this machine   | `npx tsx scripts/first-win-runner/cli.ts status`                                                                                |
| Check the public link is ready before a call | `... cli.ts status` says WARM or "not warm yet". The log says it too.                                                           |
| Show the prospect                            | Press reveal on the site. If the address is warm, the public link is there about 5 seconds later.                               |
| Show the prospect when it is **not** warm    | Open the private link yourself and share your screen. Do not wait. The public link is sent to the site by itself once it works. |
| Remove a build                               | Press close on the site. The link, the app and the files are deleted here.                                                      |
| Remove a build the site no longer knows      | Stop the runner, then `... cli.ts cleanup <handle>`                                                                             |
| See time and cost                            | `~/.first-win-runner/history.jsonl` has one line per build, numbers only                                                        |
| Stop all building                            | Set `FIRST_WIN_BUILDS_ENABLED` to anything but `true` on the site                                                               |
| Update EZ Coder                              | Change `EZCODER_VERSION` in `sandbox.ts`, run `setup`, then `doctor`                                                            |

**How the public link works.** As soon as a build is ready, it gets a public address with a locked door in front of it. Until you press reveal, everyone who finds that address, even with the right passcode, sees an empty page that says "Not open yet". Reveal only unlocks the door. The runner checks every 30 seconds that the address answers from outside. This matters because Cloudflare can take more than 20 minutes to switch a new address on, so a build that gets ready just before a call may not be warm in time.

The link has the passcode in it, so whoever has the whole link can open the app after reveal. If the address dies or this machine restarts, the runner makes a new one and warms it again. If you had already pressed reveal, the site gets the new link. Look at the site for the current link right before a call. If your own Mac says it cannot find the address while the status says WARM, your Mac is remembering an old answer: use your phone's connection, or share your screen from the private link.

## What happens in a build

1. **Claim.** The files are downloaded and each one's checksum is compared. One mismatch ends the build.
2. **Build.** The brief becomes an EZ Coder Goal: the outcome, the pass checks, and seven rules needed to host the result. EZ Coder decides everything else.
3. **Independent test.** The finished app is started the way you will see it. A new agent tries every check. It has a browser, the pass checks, the app's address and its own untouched copies of the files the prospect sent, so it can confirm the numbers on screen are right. If no files were sent, the app uses sample data and has to say so on every screen. It never sees the code or what the builder said. Anything not clearly seen counts as failed.
4. **Repair.** If a check fails, EZ Coder gets the findings and tries again, twice at most, inside the same time and spending limits.
5. **Ready or failed.** Ready is only reported when every check passed. A failure says why in one plain sentence.

## How strangers' files are kept in their box

- **Nothing from this machine is inside.** Each build gets its own Docker volumes, networks and containers, all named `fw-<handle>-...`. No folder of this machine is shared with them.
- **No internet.** The box's only neighbour is `docker/gateway.mjs`, which allows the model API and reading public npm packages, and refuses the rest.
- **No key inside.** The gateway adds the key. The box holds a placeholder. The key does sit in the gateway container's settings, which anyone who can use Docker on this machine can read.
- **Limits.** Not root, no special rights, limited memory, CPU, processes, file size, time and money. The money limit is checked before each request is sent.
- **The finished app** runs in a second box with no internet and read-only files. It can use AI through its own copy of the gateway, which holds the key and stops at `FIRST_WIN_APP_BUDGET_USD`. Everyone who has the link shares that allowance.
- **Logs** hold a short code for each build, step names and numbers. No names, text, files, links or keys.

## Tests

```bash
# Quick, no Docker, no cost
npx vitest run --config scripts/first-win-runner/vitest.config.ts

# Safety, against real containers, no cost
FIRST_WIN_DOCKER_TESTS=1 npx vitest run --config scripts/first-win-runner/vitest.config.ts tests/safety.test.ts
```

For a full rehearsal with an invented prospect, run `npx tsx scripts/first-win-runner/tests/rehearsal.ts` in one window, and the runner in another with the address and token it prints. A rehearsal costs real money.
