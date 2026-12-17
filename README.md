<p align="center">
  <img src="orb.svg" width="72" alt="">
</p>

<h1 align="center">Orbstat</h1>

<p align="center">
  A real-time NVIDIA GPU dashboard for Linux.<br>
  One fluid orb per GPU, with live process details and an hour of utilization history.
</p>

<p align="center">
  <img alt="Platform: Linux" src="https://img.shields.io/badge/Linux-181C24?style=flat-square&logo=linux&logoColor=white">
  <img alt="Python 3.9 or newer" src="https://img.shields.io/badge/Python-3.9%2B-478BDF?style=flat-square&logo=python&logoColor=white&labelColor=181C24">
  <img alt="NVIDIA NVML" src="https://img.shields.io/badge/NVIDIA-NVML-76B900?style=flat-square&logo=nvidia&logoColor=white&labelColor=181C24">
  <img alt="One sample per second" src="https://img.shields.io/badge/Sampling-1%20Hz-30D5C8?style=flat-square&labelColor=181C24">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#remote-access">Remote access</a> ·
  <a href="#reading-the-dashboard">Dashboard guide</a> ·
  <a href="#development">Development</a>
</p>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/light.png">
  <img src="docs/preview.png" alt="Orbstat showing four GPU orbs, utilization history, and running processes with sample data">
</picture>

<p align="center">
  <a href="docs/preview.png">Dark theme</a> ·
  <a href="docs/light.png">Light theme</a> ·
  <a href="dist/Orbstat-demo.html">Offline demo</a>
</p>

**Try it without a GPU.** Download the [standalone demo](dist/Orbstat-demo.html) and open it in a browser. The demo and screenshots use simulated data. The live dashboard reads directly from the NVIDIA driver.

## Quick start

On the GPU server, check that `nvidia-smi` lists your devices. You need Linux, Python 3.9 or newer with `venv`, and an NVIDIA driver with NVML.

From the repository root, run these commands. The frontend needs no build step.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py
```

Open [Orbstat on localhost](http://127.0.0.1:8765/). To choose another port, pass `--port 9000` to `server.py`. If your Python environment already has `nvidia-ml-py`, you can run `python3 server.py` directly.

## Remote access

Run this command **on your laptop or workstation**, replacing `user@server` with your SSH destination.

```sh
ssh -N -L 8765:127.0.0.1:8765 user@server
```

Keep the tunnel open and visit [http://127.0.0.1:8765/](http://127.0.0.1:8765/).

> [!IMPORTANT]
> Orbstat listens on the server's loopback interface and has no built-in authentication. Other users on the same host may be able to see usernames, process names, and GPU usage.

### Run in the background

On systems with a systemd user session, use this command in place of the foreground server command.

```sh
systemd-run --user --unit=orbstat --collect --working-directory="$PWD" \
  "$PWD/.venv/bin/python" "$PWD/server.py"
```

Check the service with `systemctl --user status orbstat` or stop it with `systemctl --user stop orbstat`. This transient service does not start automatically after a reboot.

## Reading the dashboard

A high liquid level with a short outer ring means the GPU has memory allocated but is doing little work. Check the process table to see who holds that memory.

| Visual | What it shows |
| --- | --- |
| Outer ring and center number | Current GPU utilization |
| Liquid level | Fraction of GPU memory in use |
| Wave speed and height | Activity level |
| Red glow | Temperature at or above 85°C, a visual warning only |

- **Overview** displays up to four GPUs per page. Switch to list view for a compact comparison. On small screens, use the tabs to switch between views.
- **Utilization** shows the last 5 minutes, 15 minutes, or hour. Click a legend entry to toggle a GPU and hover over the chart to inspect a sample.
- **Processes** lists compute and graphics workloads by GPU, PID, user, process name, and memory usage. Filter by GPU to investigate a busy device.
- **Live** pauses or resumes browser updates. Choose a refresh interval of 1, 2, 5, or 10 seconds. Settings include English and Simplified Chinese labels and an animation toggle.

### How sampling works

One Python thread samples all GPUs once per second, regardless of how many browsers are connected. The server keeps up to one hour of utilization samples in memory. Pausing or closing a tab leaves sampling active. Restarting the service or changing the GPU set clears the history.

Orbstat merges compute and graphics entries with the same PID on the same GPU. It reads usernames and process names from Linux `/proc`. Permissions, PID namespaces, and processes exiting between samples can leave fields unavailable, shown as `—`. Device memory reported by the driver can differ from the sum of process allocations.

## Development

The server serves the frontend directly from source. Refresh your browser after editing `index.html`, `style.css`, `app.js`, or `orbs.js`.

```sh
.venv/bin/python -m unittest -v
.venv/bin/python bundle.py
```

The tests use mocked readings and require no GPU. The bundler writes [the single-file frontend](dist/Orbstat.html), which still needs the live API. Open it at [the bundled dashboard URL](http://127.0.0.1:8765/dist/Orbstat.html) while the server is running.

### Fonts

Orbstat includes [Geist](fonts/LICENSE), [Geist Mono](fonts/LICENSE-geist-mono), and [Space Grotesk](fonts/LICENSE-space-grotesk) under the SIL Open Font License 1.1.
