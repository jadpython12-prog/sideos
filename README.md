# SideOS

SideOS is a free, open-source Windows workspace that lives in your system tray. Press **Alt + Q** to slide it in from the left and access your everyday tools.

[Website](https://jadpython12-prog.github.io/sideos-web/) · [Downloads](https://github.com/jadpython12-prog/sideos/releases/latest) · [Feedback](https://github.com/jadpython12-prog/sideos/issues)

## Using SideOS

- **Alt + Q** shows or hides the sidebar.
- Select a tab to expand the main panel across the available screen.
- **Collapse** or **Esc** closes the main panel. Press **Esc** again to hide SideOS.
- **Hide** sends SideOS back to the tray. Use the tray menu to quit completely.

## Features

- Pin files and folders in Workspaces
- Organize workspace pins into named groups
- Launch apps and browse files and media
- Browse web pages in tabs
- Open Text Editor, Terminal, Virtual OS, Performance, Calculator and Windows Settings from the collapsible Tools group
- Slide-in panel with a dimmed desktop background

## Run from source

Install Node.js and npm, then run

```sh
npm ci
npm start
```

On Windows, compile the App Dock helper if `app-dock.exe` is missing.

```powershell
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /out:app-dock.exe app-dock.cs
npm run dist
```

The Windows installer is written to `dist/`. The latest published installer, when available, is linked above.

## License

SideOS is licensed under GPL-3.0-only. See [LICENSE](LICENSE).